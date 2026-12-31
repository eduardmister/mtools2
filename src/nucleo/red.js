/**
 * Tráfico con Mister.
 *  - Escucha: lee las respuestas que la web ya pide por su cuenta.
 *  - Consulta: `pedir` solo admite las rutas de lectura de PERMITIDAS, y
 *    `pedirMercado` carga la pantalla «Mercado» como hace la web al tocar su
 *    enlace. No hay forma de pujar, vender ni tocar cláusulas desde aquí.
 */
import { CONFIG } from '../config.js';
import { darPorMirado } from '../dominio/transacciones.js';
import { cambioEn } from '../dominio/valores.js';
import { apuntarLectura } from './almacen.js';
import { completarValores, fichasPendientes } from './consultas.js';
import { anotarRegistro, cambio, estado, fallo } from './estado.js';
import { apuntarRobables, guardarPlantilla, procesar, sumarPlantilla } from './ingesta.js';
import { guardarMercado } from './mercado.js';
import { antesDeLeer, trasLeer } from './novedades.js';

const PERMITIDAS = new Set([
  'player-community-info', 'sw/users-balances', 'sw/competition', 'sw/players',
]);

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
/** La web pide casi todo con rutas relativas: "ajax/sw/players", sin barra delante. */
const esAjax = (url) => /^(?:https?:\/\/[^/]+)?\/?ajax\//.test(String(url));

/** Id de jugador del cuerpo de una petición, para saber de quién es la respuesta. */
function idEnCuerpo(cuerpo) {
  if (typeof cuerpo === 'string') {
    // La estrella de favoritos manda «id=9&action=add&type=player».
    const id = cuerpo.match(/(?:^|[&"{,])id_player"?[=:]"?(\d+)/) || (/(?:^|&)type=player(?:&|$)/.test(cuerpo) && cuerpo.match(/(?:^|&)id=(\d+)/));
    return id ? id[1] : null;
  }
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

/** Con el $.ajax de la página, que ya lleva la sesión. */
async function preguntar(opciones) {
  const $ = window.jQuery || window.$;
  if (!$?.ajax) throw new Error('la página no ofrece su cliente de datos');
  return new Promise((ok, mal) => {
    $.ajax({
      type: 'POST', ...opciones,
      // La respuesta la guarda `escuchar`, que puede enterarse después: se le deja acabar.
      success: (r) => setTimeout(ok, 0, r),
      error: (x) => mal(new Error(x?.status ? 'Mister ha respondido ' + x.status : 'sin conexión')),
    });
  });
}

/** Consulta de solo lectura. */
export async function pedir(ruta, datos) {
  if (!PERMITIDAS.has(ruta)) throw new Error('Ruta no permitida: ' + ruta);
  return preguntar({ url: '/ajax/' + ruta, data: datos, dataType: 'json' });
}
/** Los que están hoy en el mercado. No sale en las consultas: solo en su pantalla. */
export async function pedirMercado() {
  const html = await preguntar({ url: '/market', dataType: 'html', headers: { 'Partial-Request': true } });
  const n = guardarMercado(new DOMParser().parseFromString(html, 'text/html'));
  anotarRegistro(n ? `Mercado: ${n} jugadores` : 'La pantalla del mercado no traía jugadores');
  cambio();
}

export const pedirJugador = (id) => pedir('player-community-info', { id_player: id });
/** Ficha completa: añade la gráfica de valores y todos sus traspasos en la liga. */
export const pedirFicha = (id) => pedir('sw/players', { post: 'players', id, comments: 0 });
export const pedirCalendario = () => pedir('sw/competition', { post: 'competition' });
export const pedirSaldos = () => pedir('sw/users-balances', { post: 'users-balances' });

/** Actualización completa: la lanza el usuario con un botón, o automatico.js si los datos son viejos. */
export const tarea = { activa: false, hechas: 0, total: 0, error: null, terminada: null };
const POR_PAGINA = 50;

export async function actualizar(alAvanzar = () => {}) {
  if (tarea.activa) return;
  /**
   * La ficha completa pesa más: solo si faltan sus traspasos o no se sabe cómo
   * ha cambiado su valor. Se mira al ir a pedirla, con la lista ya leída.
   */
  const ficha = (id) => () => {
    const j = estado.jugadores.get(id);
    const leida = !!j?.historia && j.historia === j.dueno?.id;
    return leida && cambioEn(estado.historial[id]?.s, 3) ? pedirJugador(id) : pedirFicha(id);
  };
  /** Que Mister no dé la ficha de uno no estropea la lectura. */
  const siSePuede = (f) => async () => { try { await f(); } catch (e) { if (!/ha respondido/.test(e.message)) throw e; } };
  /** La búsqueda de Mister, por páginas y con sus filtros. Al acabar, `seguir` con todos los ids. */
  const lista = (filtros, seguir, n = 0, vistos = new Set()) => async () => {
    const r = await pedir('sw/players', { post: 'players', filters: { position: 0, ...filtros }, offset: n * POR_PAGINA, order: 3, name: '' });
    const ids = (r?.data?.players || []).map((p) => String(p.id));
    const hayMas = ids.length === POR_PAGINA && ids.some((id) => !vistos.has(id)) && n < 14;
    ids.forEach((id) => vistos.add(id));
    if (hayMas) cola.unshift(lista(filtros, seguir, n + 1, vistos));
    else seguir(vistos);
  };
  let listaEntera = false;
  /** Dueño y cláusula de todos los jugadores, y quiénes son tus favoritos. */
  const conTodos = (ids) => {
    listaEntera = true;
    // Con la lista entera se sabe la plantilla exacta, sin los que ya se vendieron.
    const mios = [...ids].filter((id) => estado.yo.id && estado.jugadores.get(id)?.dueno?.id === estado.yo.id);
    if (mios.length >= 5) {
      const antes = new Set(estado.yo.plantilla);
      guardarPlantilla(mios);
      sumarPlantilla();
      cola.push(...mios.filter((id) => !antes.has(id)).map(ficha));
    }
    cola.unshift(lista({ stealable: 1 }, conRobables), comparar);
  };
  /** De los que no salen, solo su ficha dice si están blindados y hasta cuándo. */
  const conRobables = (ids) =>
    cola.unshift(...apuntarRobables(ids).slice(0, CONFIG.blindajesPorLectura).map((id) => siSePuede(() => pedirJugador(id))));
  /** Ya se puede comparar con la visita anterior: lo que falta solo añade detalles. */
  const comparar = async () => { completarValores(); trasLeer(); cola.push(...historia()); };
  /**
   * Traspasos de la liga con su fecha y lo que valía cada jugador entonces: unas
   * pocas fichas cada vez. Tras la primera vuelta, solo los que cambian de dueño.
   */
  const historia = () => fichasPendientes().filter((id) => !estado.yo.plantilla.includes(id)).slice(0, CONFIG.fichasPorLectura).map((id) => async () => {
    await siSePuede(() => pedirFicha(id))();
    // Aunque Mister no la dé, no se vuelve a pedir hasta que cambie de dueño.
    darPorMirado(estado.transacciones, id);
    const j = estado.jugadores.get(id);
    if (j) j.historia = j.dueno?.id || 'libre';
  });
  const cola = [pedirSaldos, pedirCalendario, pedirMercado, lista({}, conTodos), ...estado.yo.plantilla.map(ficha)];

  apuntarLectura('intento');
  antesDeLeer();
  Object.assign(tarea, { activa: true, hechas: 0, total: cola.length, error: null });
  alAvanzar();
  let fallidas = 0;
  while (cola.length && tarea.activa && fallidas < 3) {
    const paso = cola.shift();
    try {
      // En el móvil la conexión falla a ratos: cada consulta se intenta dos veces.
      await paso().catch(() => dormir(CONFIG.pausaMs * 2).then(() => tarea.activa && paso()));
      fallidas = 0;
    } catch (e) {
      tarea.error = e.message;
      fallidas++;
    }
    tarea.hechas++;
    tarea.total = tarea.hechas + cola.length;
    alAvanzar();
    if (cola.length) await dormir(CONFIG.pausaMs);
  }
  const entera = tarea.activa && fallidas < 3 && listaEntera;
  if (entera) apuntarLectura('completa');
  Object.assign(tarea, { activa: false, terminada: entera ? Date.now() : tarea.terminada });
  alAvanzar();
  cambio();
}
export const cancelar = () => { tarea.activa = false; };
