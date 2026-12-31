/** Cláusulas: mínimo, reembolso al bajarlas y coste de subirlas. */
import { REGLAS } from '../config.js';

export function valorClausula(j) {
  const c = j?.clause;
  if (!c) return null;
  if (c.value != null) return c.value;
  return c.floor != null && c.multiplier != null ? c.floor * c.multiplier : null;
}

const DURACION = [[/(\d+)\s*(?:mes|month)/i, 720], [/(\d+)\s*(?:sem|set|week)/i, 168], [/(\d+)\s*d/i, 24], [/(\d+)\s*h/i, 1], [/(\d+)\s*min/i, 1 / 60]];
/**
 * Fin del blindaje en ms, o null. Mister dice cuánto queda ("15 horas 53
 * minutos"), así que solo vale contado desde el momento en que se lee.
 */
export function finBlindaje(escudo, ahora = Date.now()) {
  if (!escudo || escudo === '0') return null;
  const n = Number(escudo);
  if (n > 1e9) return n < 1e12 ? n * 1000 : n;
  const horas = DURACION.reduce((a, [re, h]) => a + (Number(String(escudo).match(re)?.[1]) || 0) * h, 0);
  return ahora + (horas || 24) * 36e5;
}
/** Mientras dura el blindaje nadie puede pagar la cláusula. */
export const estaBlindado = (j, ahora = Date.now()) => (j?.blindaje || 0) > ahora;

/**
 * Base de la cláusula = el mayor entre precio de compra, valor actual y el
 * suelo. Mister la da en `clause.floor`; si no se tiene, se usa la última compra.
 */
export function baseClausula(j, compra = null) {
  const conocida = j?.clause?.floor ?? compra ?? 0;
  return Math.max(conocida, j?.value || 0, REGLAS.baseMinima);
}

/** @returns {{actual, minima, reembolso, multiplicador}|null} */
export function infoClausula(j, compra = null) {
  const actual = valorClausula(j);
  if (actual == null || !j?.value) return null;
  const base = baseClausula(j, compra);
  const minima = Math.round(base * REGLAS.multiplicadorMinimo);
  const margen = actual - minima;
  // Unos euros de diferencia son redondeos, no una rebaja posible.
  const reembolso = margen > 1000 ? Math.round(margen * REGLAS.reembolso) : 0;
  return { actual, minima, reembolso, base, multiplicador: actual / base };
}

/**
 * Lo que le ha costado a su dueño pasar la cláusula de `antes` a `ahora`, o lo
 * que ha recuperado al bajarla: { coste } o { devuelto }. null si no cuadra con
 * los tramos de Mister, que es señal de que falta saber por cuánto lo compró.
 */
export function costeDelCambio({ antes, ahora, valores: [v0, v1] }, compra = null) {
  const tramosDe = (clausula, valor) => {
    const x = clausula / baseClausula({ value: valor }, compra) / REGLAS.tramo;
    // El valor y la cláusula pueden ser de momentos algo distintos.
    return Math.abs(x - Math.round(x)) <= 0.2 ? Math.round(x) : null;
  };
  const [de, a] = [tramosDe(antes, v0), tramosDe(ahora, v1)];
  if (de == null || a == null || de === a) return null;
  const base = baseClausula({ value: v1 }, compra);
  return a > de ? { coste: Math.round((a - de) * base * REGLAS.costeTramo) }
    : { devuelto: Math.round((de - a) * REGLAS.tramo * base * REGLAS.reembolso) };
}

/** Coste y tramos para que la cláusula supere `limite`. */
export function subirPorEncimaDe(j, limite, compra = null) {
  const c = infoClausula(j, compra);
  if (!c) return null;
  const paso = c.base * REGLAS.tramo;
  const tramos = c.actual > limite ? 0 : Math.floor((limite - c.actual) / paso) + 1;
  // Mister no deja pasar de ×4: si ni así basta, no se puede proteger.
  if (tramos && c.multiplicador + tramos * REGLAS.tramo > REGLAS.multiplicadorMaximo + 0.01) return null;
  return { tramos, nueva: c.actual + tramos * paso, coste: Math.round(tramos * c.base * REGLAS.costeTramo) };
}
