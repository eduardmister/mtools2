/**
 * Novedades desde la última vez que las miraste. Se comparan dos lecturas
 * completas de Mister: la última y la que había cuando viste las anteriores.
 */
import { valorClausula } from '../dominio/clausulas.js';
import { cambioDeValor, comparar, teAfecta } from '../dominio/novedades.js';
import { alcanzasClausula, bajaDe, externoDe, misFavoritos, valorDe } from './consultas.js';
import { cambio, estado } from './estado.js';
import { enMercado } from './mercado.js';

/** Las que ya has visto se quedan un rato, por si vuelves a abrir el panel. */
const SE_QUEDAN = 3 * 36e5;

/** Su baja de hoy. Sin los datos de FutbolFantasy no se sabría si es nueva: null. */
function bajaDeHoy(j) {
  if (!estado.externo.indice) return null;
  const b = bajaDe(j, externoDe(j));
  return b && !b.suave ? b.tipo : '';
}
/** Lo que se necesita recordar de la liga para saber después qué ha cambiado. */
function foto() {
  const mios = new Set(estado.yo.plantilla);
  const j = {};
  const s = {};
  for (const x of estado.jugadores.values()) {
    if (x.dueno === undefined) continue;
    const mio = mios.has(x.id);
    j[x.id] = x.dueno?.id ? [x.dueno.id, valorClausula(x), valorDe(x) ?? null, mio ? bajaDeHoy(x) : null] : 0;
    // De todos, y no solo de tus favoritos: puedes marcar a uno en cualquier momento.
    if (!mio) s[x.id] = [enMercado(x) ? 1 : 0, alcanzasClausula(x) ? 1 : 0, bajaDeHoy(x)];
  }
  return { ts: Date.now(), j, s };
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
  const lista = comparar(base, previa, { yo: estado.yo.id, pujas: importes, favoritos: misFavoritos().map((j) => j.id) });
  return {
    desde: base.ts, hasta: previa.ts, valor: cambioDeValor(base, previa, estado.yo.id),
    tuyas: lista.filter(teAfecta), liga: lista.filter((x) => !teAfecta(x)),
  };
}
/** Con qué se reconoce cada una, para saber si ya la has visto. */
function firmas() {
  const n = novedades();
  return n ? [...n.tuyas, ...n.liga].map((x) => `${x.tipo}${x.id}${x.que || x.ahora || ''}`) : [];
}
/** ¿Hay alguna que no hayas visto? */
export function porVer() {
  const vistas = estado.novedades.firma.split(',');
  return firmas().some((x) => !vistas.includes(x));
}
export function marcarVistas() {
  if (!porVer()) return;
  Object.assign(estado.novedades, { vistas: Date.now(), firma: firmas().join() });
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
