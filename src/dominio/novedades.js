/**
 * Qué ha cambiado en la liga entre dos lecturas. Funciones puras.
 *
 * Foto: { ts, j: { id: 0 | [dueño, cláusula, valor, baja] } }
 *   0 = libre. `baja` solo se apunta de los tuyos: '' si está disponible, el
 *   tipo de baja si no, y null si no se sabe.
 */

/** Más que esto no lo explica el valor del jugador: la ha subido o bajado su dueño. */
const SUBIDA = 1.1;
const BAJADA = 0.93;

/** Una cláusula sigue sola al valor. El paso más pequeño que puede dar su dueño es de un 14 %. */
function cambioDeClausula([, antes, v0], [, ahora, v1]) {
  if (!antes || !ahora || !v0 || !v1) return null;
  const k = ahora / antes;
  const solo = v1 / v0;
  return k > SUBIDA * Math.max(1, solo) || k < BAJADA * Math.min(1, solo) ? { antes, ahora } : null;
}

/** Lo que te afecta, de más a menos importante, y después lo del resto de la liga. */
const ORDEN = ['perdido', 'ganado', 'puja', 'baja', 'alta', 'fichaje', 'venta', 'clausula'];
export const TE_AFECTAN = new Set(['perdido', 'ganado', 'puja', 'baja', 'alta']);

/**
 * @param {object} antes  foto
 * @param {object} ahora  foto
 * @param {{yo: string, pujas?: Record<string, number>}} o  `pujas`: lo que habías pujado por cada uno
 * @returns {{tipo, id, ...}[]}
 *   perdido   era tuyo y ahora es de `a`
 *   ganado    ahora es tuyo; antes, de `de` (null si estaba libre)
 *   puja      pujaste `puja` por él y se lo ha llevado `a`
 *   baja      uno tuyo que ya no está disponible, por `que`
 *   alta      uno tuyo que vuelve a estar disponible
 *   fichaje, venta   ha pasado de `de` a `a`; sin `a`, está libre
 *   clausula  su dueño, `de`, la ha cambiado de `antes` a `ahora`
 */
export function comparar(antes, ahora, { yo, pujas = {} }) {
  const r = [];
  const mio = (dueno) => !!dueno && dueno === yo;
  for (const [id, x] of Object.entries(ahora.j)) {
    // De quien no se sabía nada no se puede decir que haya cambiado.
    if (antes.j[id] === undefined) continue;
    const era = antes.j[id] || [null];
    const es = x || [null];
    const [de] = era;
    const [a] = es;
    if (de !== a) {
      if (mio(a)) r.push({ tipo: 'ganado', id, de, puja: pujas[id] || null });
      else if (mio(de)) { if (a) r.push({ tipo: 'perdido', id, a }); } // si está libre, lo has vendido tú
      else if (a && pujas[id]) r.push({ tipo: 'puja', id, a, puja: pujas[id] });
      else r.push(a ? { tipo: 'fichaje', id, de, a } : { tipo: 'venta', id, de });
    } else if (mio(a)) {
      if (era[3] != null && es[3] != null && era[3] !== es[3]) r.push(es[3] ? { tipo: 'baja', id, que: es[3] } : { tipo: 'alta', id });
    } else if (a) {
      const c = cambioDeClausula(era, es);
      if (c) r.push({ tipo: 'clausula', id, de, ...c });
    }
  }
  const valor = (n) => (ahora.j[n.id] || antes.j[n.id] || [])[2] || 0;
  return r.sort((m, n) => ORDEN.indexOf(m.tipo) - ORDEN.indexOf(n.tipo) || valor(n) - valor(m));
}

/** Cuánto ha cambiado el valor de los que eran y siguen siendo tuyos: { total, sube, baja }, con { id, cambio }. */
export function cambioDeValor(antes, ahora, yo) {
  const l = Object.entries(ahora.j)
    .filter(([id, x]) => x && x[0] === yo && antes.j[id]?.[0] === yo && x[2] && antes.j[id][2])
    .map(([id, x]) => ({ id, cambio: x[2] - antes.j[id][2] })).sort((a, b) => b.cambio - a.cambio);
  const total = l.reduce((s, x) => s + x.cambio, 0);
  const [mas, menos] = [l[0], l[l.length - 1]];
  return { total, sube: mas?.cambio > 0 ? mas : null, baja: menos?.cambio < 0 ? menos : null };
}
