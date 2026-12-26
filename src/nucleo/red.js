/**
 * Tráfico con Mister.
 *  - Escucha: lee las respuestas que la web ya pide por su cuenta.
 *  - Consulta: `pedir` solo admite las rutas de lectura de PERMITIDAS. No hay
 *    forma de pujar, vender ni tocar cláusulas desde aquí.
 */
import { CONFIG } from '../config.js';
import { estado, fallo } from './estado.js';
import { guardarPlantilla, procesar } from './ingesta.js';

const PERMITIDAS = new Set([
  'player-community-info', 'sw/users-balances', 'sw/competition', 'sw/players',
]);

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
/** La web pide casi todo con rutas relativas: "ajax/sw/players", sin barra delante. */
const esAjax = (url) => /^(?:https?:\/\/[^/]+)?\/?ajax\//.test(String(url));

/** Id de jugador del cuerpo de una petición, para saber de quién es la respuesta. */
function idEnCuerpo(cuerpo) {
  if (typeof cuerpo === 'string') return cuerpo.match(/(?:^|[&"{,])id_player"?[=:]"?(\d+)/)?.[1] || null;
  if (cuerpo instanceof FormData || cuerpo instanceof URLSearchParams) return cuerpo.get('id_player');
  return null;
}
function leer(url, status, json, peticion) {
  try { procesar(url, status, json, peticion); } catch (e) { fallo('la respuesta de ' + url, e); }
}

let deshacer = [];

export function escuchar() {
  let activo = true;
  /** Sustituye obj[k]; al terminar solo restaura si nadie lo ha envuelto después. */
  const envolver = (obj, k, crear) => {
    const original = obj[k];
    const nuevo = crear(original);
    obj[k] = nuevo;
    deshacer.push(() => { if (obj[k] === nuevo) obj[k] = original; });
  };
  deshacer.push(() => { activo = false; });

  if (window.fetch) {
    envolver(window, 'fetch', (original) => function (entrada, opciones) {
      const promesa = original.apply(this, arguments);
      const url = typeof entrada === 'string' ? entrada : entrada?.url || String(entrada);
      if (activo && esAjax(url)) {
        promesa.then((r) => {
          if (!(r.headers.get('content-type') || '').includes('json')) return null;
          return r.clone().json().then((json) =>
            leer(url, r.status, json, { metodo: opciones?.method || entrada?.method || 'GET', idJugador: idEnCuerpo(opciones?.body) }));
        }).catch(() => {});
      }
      return promesa;
    });
  }

  const xhr = window.XMLHttpRequest?.prototype;
  if (xhr) {
    const datos = new WeakMap();
    envolver(xhr, 'open', (original) => function (metodo, url) {
      datos.set(this, { metodo, url: String(url) });
      return original.apply(this, arguments);
    });
    envolver(xhr, 'send', (original) => function (cuerpo) {
      const d = datos.get(this);
      if (activo && d && esAjax(d.url)) {
        this.addEventListener('load', () => {
          if (!(this.getResponseHeader('content-type') || '').includes('json')) return;
          let json;
          try { json = this.responseType === 'json' ? this.response : JSON.parse(this.responseText); } catch { return; }
          leer(d.url, this.status, json, { metodo: d.metodo, idJugador: idEnCuerpo(cuerpo) });
        });
      }
      return original.apply(this, arguments);
    });
  }

  // La web cambia de página sin recargar.
  return {
    alNavegar(f) {
      for (const k of ['pushState', 'replaceState']) {
        envolver(window.history, k, (original) => function () {
          const r = original.apply(this, arguments);
          if (activo) f();
          return r;
        });
      }
      for (const ev of ['popstate', 'hashchange']) {
        window.addEventListener(ev, f);
        deshacer.push(() => window.removeEventListener(ev, f));
      }
    },
  };
}

export function dejarDeEscuchar() {
  deshacer.reverse().forEach((f) => f());
  deshacer = [];
}

/** Consulta de solo lectura con el $.ajax de la página, que ya lleva la sesión. */
export async function pedir(ruta, datos) {
  if (!PERMITIDAS.has(ruta)) throw new Error('Ruta no permitida: ' + ruta);
  const $ = window.jQuery || window.$;
  if (!$?.ajax) throw new Error('la página no ofrece su cliente de datos');
  return new Promise((ok, mal) => {
    $.ajax({
      url: '/ajax/' + ruta, type: 'POST', data: datos, dataType: 'json',
      success: ok,
      error: (x) => mal(new Error(x?.status ? 'Mister ha respondido ' + x.status : 'sin conexión')),
    });
  });
}

export const pedirJugador = (id) => pedir('player-community-info', { id_player: id });
export const pedirCalendario = () => pedir('sw/competition', { post: 'competition' });
export const pedirSaldos = () => pedir('sw/users-balances', { post: 'users-balances' });

/** Actualización completa que lanza el usuario con un botón. */
export const tarea = { activa: false, hechas: 0, total: 0, error: null, terminada: null };
const POR_PAGINA = 50;

export async function actualizar(alAvanzar = () => {}) {
  if (tarea.activa) return;
  const ficha = (id) => () => pedirJugador(id);
  /** Lista de la liga por páginas: dueño y cláusula de todos los jugadores. */
  const vistos = new Set();
  const pagina = (n) => async () => {
    const r = await pedir('sw/players', { post: 'players', filters: { position: 0 }, offset: n * POR_PAGINA, order: 3, name: '' });
    const ids = (r?.data?.players || []).map((p) => String(p.id));
    const nuevos = ids.filter((id) => !vistos.has(id));
    nuevos.forEach((id) => vistos.add(id));
    if (nuevos.length === POR_PAGINA && n < 14) return cola.unshift(pagina(n + 1));
    // Con la lista entera se sabe la plantilla exacta, sin los que ya se vendieron.
    const mios = [...vistos].filter((id) => estado.yo.id && estado.jugadores.get(id)?.dueno?.id === estado.yo.id);
    if (mios.length >= 5) {
      const antes = new Set(estado.yo.plantilla);
      guardarPlantilla(mios);
      cola.push(...mios.filter((id) => !antes.has(id)).map(ficha));
    }
  };
  const cola = [pedirSaldos, pedirCalendario, pagina(0), ...estado.yo.plantilla.map(ficha)];

  Object.assign(tarea, { activa: true, hechas: 0, total: cola.length, error: null });
  alAvanzar();
  let seguidos = 0;
  while (cola.length && tarea.activa && seguidos < 3) {
    try {
      await cola.shift()();
      seguidos = 0;
    } catch (e) {
      tarea.error = e.message;
      seguidos++;
    }
    tarea.hechas++;
    tarea.total = tarea.hechas + cola.length;
    alAvanzar();
    if (cola.length) await dormir(CONFIG.pausaMs);
  }
  const entera = tarea.activa && seguidos < 3;
  Object.assign(tarea, { activa: false, terminada: entera ? Date.now() : tarea.terminada });
  alAvanzar();
}
export const cancelar = () => { tarea.activa = false; };
