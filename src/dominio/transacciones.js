/**
 * Compras, ventas y clausulazos leídos del feed.
 * Registro: { ts, playerId, playerName, price, esClausula, fromId, fromName, toId, toName }
 * y, si se saben:
 *   valor    lo que valía el jugador al hacerse; en una puja, su precio de salida
 *   impulso  lo que había cambiado su valor en los tres días anteriores (0,05 = +5 %)
 *   exacta   la fecha viene de la ficha del jugador, no del feed
 *   mirada   ya se ha buscado en su ficha: no hay que volver a pedirla
 */
import { fechaDeTexto, fechaLocal, normalizar } from './texto.js';

const quien = (id, nombre) => normalizar(nombre) || String(id || '?');
const esMister = (nombre) => normalizar(nombre) === 'mister';
const DIA = 864e5;
/** ¿Es el mismo mánager? Manda el id, si se sabe de los dos: el nombre se puede cambiar. */
const mismo = (idA, a, idB, b) => (idA && idB ? String(idA) === String(idB) : normalizar(a) === normalizar(b));

/** Se lo lleva un mánager: pujando a Mister, por cláusula o de otro mánager. */
export const esFichaje = (t) => !!t.toName && !esMister(t.toName);
/** Alguien se lo lleva pujando a Mister. */
export const esFichajeLibre = (t) => !t.esClausula && esMister(t.fromName) && esFichaje(t);

/**
 * Identidad de una transacción. NO incluye la fecha: el feed solo dice "hace
 * 5 d", y al releerlo otro día la misma venta salía con otra fecha y se
 * guardaba repetida. El importe exacto ya la distingue.
 * Va por nombre porque el id del mánager no siempre aparece en la tarjeta.
 */
export const claveTx = (t) => [
  t.playerId || normalizar(t.playerName), quien(t.fromId, t.fromName), quien(t.toId, t.toName),
  t.price, t.esClausula ? 'C' : 'T',
].join('|');

/** Junta dos lecturas de lo mismo. */
const juntar = (a, b) => ({
  playerId: a.playerId || b.playerId || null,
  playerName: a.playerName || b.playerName || null,
  price: a.price,
  esClausula: a.esClausula,
  fromId: a.fromId || b.fromId || null,
  fromName: a.fromName || b.fromName || null,
  toId: a.toId || b.toId || null,
  toName: a.toName || b.toName || null,
  // Manda la fecha de la ficha. El feed redondea la antigüedad hacia abajo: de
  // dos lecturas suyas, la más antigua es la más exacta.
  ts: a.exacta ? a.ts : b.exacta ? b.ts : Math.min(a.ts || Infinity, b.ts || Infinity),
  ...Object.fromEntries(['valor', 'impulso', 'exacta', 'mirada'].map((k) => [k, a[k] ?? b[k]]).filter(([, v]) => v != null)),
});

/** Añade a `mapa` y dice si era nueva. */
export function anotar(mapa, tx) {
  if (!tx || tx.price == null) return false;
  // Hay tarjetas del feed que repiten el mismo enlace en los dos lados: no se sabe de quién es.
  if (tx.fromId && tx.fromId === tx.toId) tx = { ...tx, fromId: null, toId: null };
  const k = claveTx(tx);
  const previa = mapa[k];
  mapa[k] = juntar(tx, previa || tx);
  return !previa;
}

/**
 * Valor e impulso del jugador al hacerse el movimiento, o null.
 *  - Puja: el precio de salida, que es lo que valía al salir al mercado, dos
 *    días antes de resolverse. No se puede ofrecer menos: medido en 145 fichajes
 *    reales, ninguno baja de ahí y muchos lo pagan justo.
 *  - Venta o cláusula: el valor de ese día.
 */
function alHacerse(t, serie) {
  const puja = esFichajeLibre(t);
  // La fecha del feed está redondeada: puede bailar un día.
  const dias = puja ? [-2, -1] : t.exacta ? [0] : [0, -1, 1];
  const valorEn = (d) => serie.get(fechaLocal(t.ts + d * DIA));
  const hay = dias.filter(valorEn);
  const dia = (puja ? hay.find((d) => valorEn(d) === t.price) ?? hay.find((d) => valorEn(d) <= t.price) : null) ?? hay[0];
  if (dia == null) return null;
  const antes = valorEn(dia - 3);
  return { valor: valorEn(dia), ...(antes ? { impulso: Math.round((valorEn(dia) / antes - 1) * 1000) / 1000 } : {}) };
}

/** Completa valor e impulso en los movimientos que no los tienen. `serieDe(id)` -> [[fecha, valor]]. */
export function ponerValores(mapa, serieDe) {
  const series = new Map();
  let n = 0;
  for (const t of Object.values(mapa)) {
    if (!t.playerId || !t.ts || (t.valor && t.impulso != null)) continue;
    if (!series.has(t.playerId)) series.set(t.playerId, new Map(serieDe(t.playerId) || []));
    const r = alHacerse(t, series.get(t.playerId));
    if (!r || (t.valor && r.impulso == null)) continue;
    Object.assign(t, r);
    n++;
  }
  return n;
}

/**
 * Traspasos de un jugador según su ficha: traen la fecha exacta y también los
 * que nunca han pasado por el feed. Devuelve cuántos eran nuevos.
 * @param {{date, from, to, price, type, id_uc_from, id_uc_to}[]} traspasos
 * @param {[string, number][]} serie  valores de la gráfica de la ficha
 */
export function anotarTraspasos(mapa, { id, nombre }, traspasos, serie) {
  const esSuyo = (t) => (t.playerId ? String(t.playerId) === String(id) : normalizar(t.playerName) === normalizar(nombre));
  let n = 0;
  for (const o of traspasos) {
    const fecha = fechaDeTexto(o.date);
    if (!fecha || !(o.price > 0)) continue;
    const tx = {
      ts: Date.parse(fecha + 'T12:00:00'), exacta: true, playerId: String(id), playerName: nombre || null,
      price: Number(o.price), esClausula: o.type === 'clause',
      fromId: o.id_uc_from ? String(o.id_uc_from) : null, fromName: o.from || null,
      toId: o.id_uc_to ? String(o.id_uc_to) : null, toName: o.to || null,
    };
    // El mismo leído en el feed, aunque un mánager se haya cambiado el nombre.
    const previo = Object.entries(mapa).find(([, t]) => esSuyo(t) && t.price === tx.price && !!t.esClausula === tx.esClausula
      && Math.abs(t.ts - tx.ts) < 40 * DIA && mismo(t.fromId, t.fromName, tx.fromId, tx.fromName) && mismo(t.toId, t.toName, tx.toId, tx.toName));
    if (previo) {
      const [k, t] = previo;
      delete mapa[k];
      Object.assign(tx, { fromName: t.fromName || tx.fromName, toName: t.toName || tx.toName, valor: t.valor, impulso: t.impulso });
    }
    if (anotar(mapa, tx) && !previo) n++;
  }
  // Con la fecha exacta, el valor puede ser el de otro día: se mira otra vez.
  const valores = new Map(serie || []);
  for (const t of Object.values(mapa)) if (esSuyo(t)) Object.assign(t, alHacerse(t, valores), { mirada: true });
  return n;
}

/** Ids de jugadores con clausulazos o pujas sin valorar, de lo más reciente a lo más antiguo. */
export function sinValorar(mapa) {
  const l = Object.values(mapa).filter((t) => !t.mirada && t.playerId && (!t.valor || t.impulso == null)).sort((a, b) => b.ts - a.ts);
  const ids = (f) => [...new Set(l.filter(f).map((t) => String(t.playerId)))];
  return { clausulazos: ids((t) => t.esClausula), fichajes: ids(esFichajeLibre) };
}
/** Su ficha ya no se puede leer: para no volver a pedirla cada vez. */
export function darPorMirado(mapa, id) {
  for (const t of Object.values(mapa)) if (String(t.playerId) === String(id)) t.mirada = true;
}

/** Limpia un registro guardado (con claves antiguas y repetidos). */
export function depurar(registro) {
  const limpio = {};
  for (const t of Object.values(registro || {})) anotar(limpio, t);
  return limpio;
}

/** Último precio pagado por un jugador. */
export function ultimaCompra(mapa, playerId) {
  let u = null;
  for (const t of Object.values(mapa)) {
    if (String(t.playerId) === String(playerId) && !esMister(t.toName) && (!u || t.ts > u.ts)) u = t;
  }
  return u;
}

/** Beneficio de una venta, contra la última compra del mismo mánager: puede haberlo tenido más de una vez. */
export function beneficio(mapa, venta) {
  if (!venta || !venta.playerId || venta.price == null || !venta.fromName || esMister(venta.fromName)) return null;
  let compra = null;
  for (const t of Object.values(mapa)) {
    if (t === venta || t.playerId !== venta.playerId || t.price == null) continue;
    if (!mismo(t.toId, t.toName, venta.fromId, venta.fromName) || t.ts > venta.ts) continue;
    if (!compra || t.ts > compra.ts) compra = t;
  }
  if (!compra) return null;
  const total = venta.price - compra.price;
  return {
    venta, compra, total,
    pct: compra.price ? (total / compra.price) * 100 : null,
    dias: Math.max(0, Math.round((venta.ts - compra.ts) / 864e5)),
  };
}

export function ventasPorManager(mapa) {
  const r = new Map();
  for (const t of Object.values(mapa)) {
    const b = beneficio(mapa, t);
    if (!b) continue;
    const k = quien(t.fromId, t.fromName);
    if (!r.has(k)) r.set(k, { nombre: t.fromName, ventas: [], total: 0 });
    r.get(k).ventas.push(b);
    r.get(k).total += b.total;
  }
  for (const m of r.values()) m.ventas.sort((a, b) => b.venta.ts - a.venta.ts);
  return [...r.values()].sort((a, b) => b.total - a.total);
}

export function clausulazosPorManager(mapa) {
  const r = new Map();
  const de = (id, nombre) => {
    if (!nombre && !id) return null;
    const k = quien(id, nombre);
    if (!r.has(k)) r.set(k, { id: id || null, nombre: nombre || id, recibidos: [], hechos: [] });
    const m = r.get(k);
    m.id ||= id || null;
    return m;
  };
  for (const t of Object.values(mapa)) {
    if (!t.esClausula) continue;
    de(t.fromId, t.fromName)?.recibidos.push(t);
    de(t.toId, t.toName)?.hechos.push(t);
  }
  for (const m of r.values()) for (const l of [m.recibidos, m.hechos]) l.sort((a, b) => b.ts - a.ts);
  const n = (m) => m.recibidos.length + m.hechos.length;
  return [...r.values()].sort((a, b) => n(b) - n(a));
}
