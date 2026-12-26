/**
 * Compras, ventas y clausulazos leídos del feed.
 * Registro: { ts, playerId, playerName, price, esClausula, fromId, fromName, toId, toName }
 */
import { normalizar } from './texto.js';

const quien = (id, nombre) => normalizar(nombre) || String(id || '?');
const esMister = (nombre) => normalizar(nombre) === 'mister';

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
  // El feed redondea la antigüedad hacia abajo: la más antigua es la más exacta.
  ts: Math.min(a.ts || Infinity, b.ts || Infinity),
});

/** Añade a `mapa` y dice si era nueva. */
export function anotar(mapa, tx) {
  if (!tx || tx.price == null) return false;
  const k = claveTx(tx);
  const previa = mapa[k];
  mapa[k] = juntar(tx, previa || tx);
  return !previa;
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

/** Beneficio de una venta: la busca con la compra anterior del mismo mánager. */
export function beneficio(mapa, venta) {
  if (!venta || !venta.playerId || venta.price == null || !venta.fromName || esMister(venta.fromName)) return null;
  const vendedor = quien(venta.fromId, venta.fromName);
  let compra = null;
  for (const t of Object.values(mapa)) {
    if (t === venta || t.playerId !== venta.playerId || t.price == null) continue;
    if (quien(t.toId, t.toName) !== vendedor || t.ts > venta.ts) continue;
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
