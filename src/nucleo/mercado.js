/** Mercado de hoy: quién está en venta, por cuánto y hasta cuándo. */
import { estado } from './estado.js';

export const FILA = 'li[data-price]';
const entero = (el, attr) => parseInt(el.getAttribute(attr), 10) || null;

/** Lo que dice una fila de la pantalla «Mercado» de Mister. */
export function leerFilaDeMercado(li) {
  const id = li.querySelector('[data-id_player]')?.getAttribute('data-id_player');
  if (!id) return null;
  const dueno = li.getAttribute('data-owner')?.trim();
  const fin = entero(li, 'data-ends');
  // El botón verde de pujar lleva escrita tu puja.
  const puja = li.querySelector('.btn-bid.btn--accent[data-popup="bid"]');
  return {
    id, precio: entero(li, 'data-price'), dueno: dueno && dueno !== '0' ? dueno : null,
    fin: fin && (fin < 1e12 ? fin * 1000 : fin), puja: puja ? parseInt(puja.textContent.replace(/\D/g, ''), 10) || null : null,
  };
}

function poner(j, f) {
  Object.assign(j, { enVenta: true, salida: f.precio, cierre: f.fin, puja: f.puja });
  if ((j.dueno?.id ?? null) !== f.dueno || j.dueno === undefined) j.dueno = f.dueno ? { id: f.dueno, nombre: null } : null;
}
/** Apunta una fila suelta de la pantalla. */
export function apuntarEnVenta(f) {
  const j = f && estado.jugadores.get(f.id);
  if (j) poner(j, f);
}

/** Guarda el mercado entero: quien no aparece ya no está en venta. Devuelve cuántos hay. */
export function guardarMercado(raiz) {
  const filas = new Map([...raiz.querySelectorAll(FILA)].map(leerFilaDeMercado).filter(Boolean).map((f) => [f.id, f]));
  // Siempre hay jugadores libres: si no sale ninguno, es que no era la pantalla.
  if (!filas.size) return 0;
  for (const id of filas.keys()) if (!estado.jugadores.has(id)) estado.jugadores.set(id, { id });
  for (const [id, j] of estado.jugadores) {
    if (filas.has(id)) poner(j, filas.get(id));
    else if (j.enVenta || j.salida || j.puja || j.cierre) Object.assign(j, { enVenta: false, salida: null, cierre: null, puja: null });
  }
  return filas.size;
}

/** ¿Se puede pujar por él ahora mismo? */
export const enMercado = (j, ahora = Date.now()) => j.enVenta !== false && !!j.salida && j.cierre > ahora;
