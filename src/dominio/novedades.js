/**
 * Qué ha cambiado en la liga entre dos lecturas. Funciones puras.
 *
 * Foto: { ts, j: { id: 0 | [dueño, cláusula, valor, baja] }, s: { id: [en el mercado, te llega, baja] } }
 *   0 = libre. `baja` es '' si está disponible, el tipo de baja si no, y null si
 *   no se sabe; en `j` solo se apunta la de los tuyos. `s` es de los demás: si está
 *   en venta y si puedes pagar su cláusula (1 o 0). Solo se usa la de tus favoritos.
 */

/** Más que esto no lo explica el valor del jugador: la ha subido o bajado su dueño. */
const SUBIDA = 1.1;
const BAJADA = 0.93;

/** Una cláusula sigue sola al valor. El paso más pequeño que puede dar su dueño es de un 14 %. */
function cambioDeClausula([, antes, v0], [, ahora, v1]) {
  if (!antes || !ahora || !v0 || !v1) return null;
  const k = ahora / antes;
  const solo = v1 / v0;
  return k > SUBIDA * Math.max(1, solo) || k < BAJADA * Math.min(1, solo) ? { antes, ahora, valores: [v0, v1] } : null;
}

/** De más a menos importante. */
const ORDEN = ['perdido', 'ganado', 'puja', 'mercado', 'alcance', 'baja', 'alta', 'fichaje', 'venta', 'clausula'];
const TE_AFECTAN = new Set(['perdido', 'ganado', 'puja', 'baja', 'alta']);
/** Lo tuyo y lo de tus favoritos; lo demás es del resto de la liga. */
export const teAfecta = (n) => !!n.favorito || TE_AFECTAN.has(n.tipo);

/**
 * @param {object} antes  foto
 * @param {object} ahora  foto
 * @param {{yo: string, pujas?: Record<string, number>, favoritos?: string[]}} o  `pujas`: lo que habías pujado por cada uno
 * @returns {{tipo, id, favorito?, ...}[]}  primero lo tuyo y luego lo de tus favoritos, que llevan `favorito`
 *   perdido   era tuyo y ahora es de `a`
 *   ganado    ahora es tuyo; antes, de `de` (null si estaba libre)
 *   puja      pujaste `puja` por él y se lo ha llevado `a`
 *   baja      uno tuyo, o favorito, que ya no está disponible, por `que`
 *   alta      uno tuyo, o favorito, que vuelve a estar disponible
 *   mercado   un favorito ha salido al mercado
 *   alcance   ya puedes pagar la cláusula de un favorito
 *   fichaje, venta   ha pasado de `de` a `a`; sin `a`, está libre
 *   clausula  su dueño, `de`, la ha cambiado de `antes` a `ahora`; `valores`, lo que valía en cada momento
 */
export function comparar(antes, ahora, { yo, pujas = {}, favoritos = [] }) {
  const r = [];
  const anotarBaja = (id, era, es) => {
    if (era != null && es != null && era !== es) r.push(es ? { tipo: 'baja', id, que: es } : { tipo: 'alta', id });
  };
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
      anotarBaja(id, era[3], es[3]);
    } else if (a) {
      const c = cambioDeClausula(era, es);
      if (c) r.push({ tipo: 'clausula', id, de, ...c });
    }
  }
  for (const id of favoritos) {
    const era = antes.s?.[id];
    const es = ahora.s?.[id];
    if (!era || !es || mio((ahora.j[id] || [])[0])) continue;
    if (!era[0] && es[0]) r.push({ tipo: 'mercado', id });
    if (!era[1] && es[1]) r.push({ tipo: 'alcance', id });
    anotarBaja(id, era[2], es[2]);
  }
  for (const n of r) if (favoritos.includes(n.id)) n.favorito = true;
  const valor = (n) => (ahora.j[n.id] || antes.j[n.id] || [])[2] || 0;
  return r.sort((m, n) => !!m.favorito - !!n.favorito || ORDEN.indexOf(m.tipo) - ORDEN.indexOf(n.tipo) || valor(n) - valor(m));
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
