/**
 * Novedades desde la última vez que las miraste. Se comparan dos lecturas
 * completas de Mister: la última y la que había cuando viste las anteriores.
 */
import { valorClausula } from '../dominio/clausulas.js';
import { TE_AFECTAN, cambioDeValor, comparar } from '../dominio/novedades.js';
import { bajaDe, externoDe, valorDe } from './consultas.js';
import { cambio, estado } from './estado.js';

/** Las que ya has visto se quedan un rato, por si vuelves a abrir el panel. */
const SE_QUEDAN = 3 * 36e5;

/** Lo que se necesita recordar de la liga para saber después qué ha cambiado. */
function foto() {
  const mios = new Set(estado.yo.plantilla);
  // Sin los datos de FutbolFantasy no se sabría si una baja es nueva.
  const baja = (j) => {
    if (!mios.has(j.id) || !estado.externo.indice) return null;
    const b = bajaDe(j, externoDe(j));
    return b && !b.suave ? b.tipo : '';
  };
  const j = {};
  for (const x of estado.jugadores.values()) {
    if (x.dueno === undefined) continue;
    j[x.id] = x.dueno?.id ? [x.dueno.id, valorClausula(x), valorDe(x) ?? null, baja(x)] : 0;
  }
  return { ts: Date.now(), j };
}

/** Se resuelven entre dos lecturas: hay que apuntarlas mientras se ven. id -> [importe, cuándo]. */
function apuntarPujas() {
  for (const j of estado.jugadores.values()) if (j.puja > 0) estado.novedades.pujas[j.id] = [j.puja, Date.now()];
}

/** Todo lo que ha cambiado, o null si aún no hay con qué comparar. */
export function novedades() {
  const { base, previa, pujas } = estado.novedades;
  if (!base || !previa || !estado.yo.id) return null;
  const importes = Object.fromEntries(Object.entries(pujas).map(([id, [importe]]) => [id, importe]));
  const lista = comparar(base, previa, { yo: estado.yo.id, pujas: importes });
  return {
    desde: base.ts, hasta: previa.ts, valor: cambioDeValor(base, previa, estado.yo.id),
    tuyas: lista.filter((x) => TE_AFECTAN.has(x.tipo)), liga: lista.filter((x) => !TE_AFECTAN.has(x.tipo)),
  };
}
const firmaDe = (n) => (n ? [...n.tuyas, ...n.liga].map((x) => `${x.tipo}${x.id}${x.que || x.ahora || ''}`).join() : '');

/** ¿Hay alguna que no hayas visto? */
export function porVer() {
  const firma = firmaDe(novedades());
  return !!firma && firma !== estado.novedades.firma;
}
export function marcarVistas() {
  if (!porVer()) return;
  Object.assign(estado.novedades, { vistas: Date.now(), firma: firmaDe(novedades()) });
  cambio();
}

/** Antes de leer: las pujas que veías hasta ahora pueden estar ya resueltas. */
export const antesDeLeer = apuntarPujas;
/** Al acabar una lectura completa. */
export function trasLeer() {
  const n = estado.novedades;
  if (n.previa && !porVer() && Date.now() - n.vistas > SE_QUEDAN) {
    n.base = n.previa;
    // Las que ya se habían resuelto entonces, fuera.
    for (const [id, [, visto]] of Object.entries(n.pujas)) if (visto < n.previa.ts) delete n.pujas[id];
  }
  n.previa = foto();
  n.base ||= n.previa;
  apuntarPujas();
}
