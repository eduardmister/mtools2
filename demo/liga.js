/** Liga inventada para la réplica local. Los mánagers no existen; los jugadores salen de externo.json. */
import { readFileSync } from 'node:fs';
import { EQUIPOS } from '../src/dominio/equipos.js';
import { normalizar } from '../src/dominio/texto.js';

const YO = '100';
const MANAGERS = [
  [YO, 'Álex', 11_927_417, 1090], ['101', 'Carlos', 681_581, 1044], ['102', 'Noa', 25_674_673, 1012], ['103', 'Bruno', 8_833_509, 988],
  ['104', 'ᴍᴀʀᴛᴀ ⚜️', 91_650, 951], ['105', 'Los de siempre <b>FC</b>', 17_818_349, 902], ['106', 'Iker', -3_817_752, 870], ['107', 'Paula', 6_267_732, 815],
].map(([id, name, balance, points]) => ({ id, name, balance, points }));

/** Plantilla de la especificación: [nombre, posición, base de la cláusula, multiplicador, media, en venta, clave en FutbolFantasy] */
const MIOS = [
  ['I. Radu', 1, 8_675_000, 2, 4.6, 0, 'radu'], ['A. Grimaldo', 2, 24_382_500, 1.5, 7.5, 0, 'grimaldo'], ['D. Vivian', 2, 5_356_000, 3.5, 7.7, 0, 'vivian'],
  ['G. Suazo', 2, 11_162_000, 2.5, 5.7, 0, 'suazo'], ['G. Martín', 2, 13_886_000, 1.5, 6.1, 0, 'gerard martin'], ['V. Rosier', 2, 4_160_000, 2, 4.2, 0, 'rosier'],
  ['A. Baena', 3, 17_791_150, 1.5, 6.9, 1, 'baena'], ['I. Vicente', 3, 14_909_000, 2, 6.5, 0, 'inigo vicente'], ['J. de Frutos', 3, 10_575_000, 2, 5.4, 1, 'frutos'],
  ['L. Sučić', 3, 14_579_000, 2, 6.6, 0, 'sucic'], ['M. Prati', 3, 666_667, 3.5, 3.1, 0, 'prati'], ['M. Gómez', 3, 2_423_000, 2, 5, 0, 'moi gomez'],
  ['Y. Fofana', 3, 10_927_000, 2, 6, 1, 'fofana'], ['E. Ünal', 4, 4_897_000, 1.5, 3.7, 0, 'unal'], ['K. Mbappé', 4, 31_200_000, 3, 10.2, 0, 'mbappe'],
  ['P. Ratkov', 4, 1_000_000, 4, 4.1, 0, 'ratkov'],
];

let semilla = 7;
const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; };
const mayusculas = (t) => t.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());

const externo = Object.values(JSON.parse(readFileSync(new URL('../externo.json', import.meta.url), 'utf8')).porNombre);
/** Histórico inventado de 60 días que acaba en el valor real de cada jugador. */
export const historico = (() => {
  const fechas = Array.from({ length: 60 }, (_, i) => new Date(Date.now() - (59 - i) * 864e5).toLocaleDateString('sv-SE'));
  const valores = {};
  for (const e of externo) {
    const v = [e.valor, e.valor - (e.cambio || 0)];
    let paso = (e.cambio || 0) || e.valor * 0.002;
    while (v.length < fechas.length) {
      paso = paso * 0.9 + (azar() - 0.5) * e.valor * 0.012;
      v.push(Math.max(150_000, v[v.length - 1] - paso));
    }
    valores[e.slug] = v.reverse().map((x) => Math.round(x / 1000));
  }
  return { format: 1, unidad: 'miles', fechas, valores };
})();
const idEquipo = (slug) => Number(Object.entries(EQUIPOS).find(([, e]) => { const a = normalizar(e.nombre), b = normalizar(slug); return a.startsWith(b) || b.startsWith(a); })?.[0]) || null;

const BAJAS = {
  baja: { category: 'injury', description: 'Lesión muscular', duration: 'Baja esta jornada' },
  duda: { category: 'doubt', description: 'Molestias', duration: 'Duda esta jornada' },
  sancion: { category: 'five', description: 'Acumulación de tarjetas', duration: 'Baja esta jornada' },
};
const crear = (id, e, o) => {
  const valor = e?.valor || o.base || 500_000;
  const base = Math.max(o.base || 0, valor, 666_667);
  return {
    id: String(id), name: o.name || mayusculas(e.nombreNorm), position: o.position, id_team: idEquipo(e?.equipo) || 1, value: valor, previousValue: valor - (e?.cambio || 0),
    points: Math.round((o.avg || 5) * 17), avg: o.avg ?? e?.media ?? 0, clause: { floor: base, multiplier: o.mult, value: Math.round(base * o.mult), percentage: (o.mult - 1) * 100 },
    owner: o.owner, market: { id: o.venta ? id : null, price: valor - 2 * (e?.cambio || 0) }, clausesRank: o.rank ?? null, injury: BAJAS[e?.sancionado ? 'sancion' : e?.lesion] || [], slug: e?.slug || 'jugador',
  };
};

export const jugadores = MIOS.map(([name, position, base, mult, avg, venta, clave], i) =>
  crear(1001 + i, externo.find((e) => e.nombreNorm.split(' ').join(' ').includes(clave)), { name, position, base, mult, avg, venta, owner: YO, rank: i % 4 === 1 ? 5 + i : null }));
const usados = new Set(jugadores.map((j) => j.slug));
externo.filter((e) => !usados.has(e.slug) && e.valor > 900_000).sort((a, b) => b.valor - a.valor).slice(0, 130).forEach((e, i) => {
  const libre = i % 6 === 5;
  const lamine = e.slug === 'lamine-yamal';
  jugadores.push(crear(2001 + i, e, {
    position: lamine ? 4 : 1 + (i % 4), mult: lamine ? 2 : [1.5, 1.5, 2, 2.5][i % 4], base: lamine ? 40_000_088 : 0,
    owner: lamine ? '101' : libre ? null : MANAGERS[1 + (i % 7)].id, venta: libre || i % 9 === 0, rank: i < 40 ? i + 1 : null,
  }));
  jugadores[jugadores.length - 1].fav = i % 13 === 2 ? 1 : 0;
});

const DIA = 86400;
const ahora = Math.floor(Date.now() / 1000);
export const plantillaDe = (id) => jugadores.filter((j) => j.owner === id);
export const valorDe = (id) => plantillaDe(id).reduce((a, j) => a + j.value, 0);
const saldo = (m) => ({ id: m.id, name: m.name, balance: m.balance, value: valorDe(m.id), maxDebt: Math.round(m.balance + valorDe(m.id) / 4) });
export const managers = MANAGERS.map((m) => ({ ...saldo(m), points: m.points, jugadores: plantillaDe(m.id).length }));

const buscar = (n) => jugadores.find((j) => normalizar(j.name).includes(n));
const mov = (jugador, de, a, price, dias, date, clausula) => ({ jugador, de, a, price, dias, date, clausula });
const nombre = Object.fromEntries(MANAGERS.map((m) => [m.id, m.name]));
const conNombres = (m) => ({ ...m, deNombre: nombre[m.de] || 'Mister', aNombre: nombre[m.a] || 'Mister' });
const [robado, vendido, mio] = [jugadores[20], ...jugadores.filter((j) => !j.owner)];
robado.owner = '102';
export const feed = [
  mov(buscar('lamine'), '102', '101', 80_000_176, 0, '3 h', true),
  mov(mio, YO, null, 17_337_870, 1, '1 d'),
  mov(robado, '103', '102', 31_250_000, 2, '2 d', true),
  mov(vendido, '104', null, 9_810_000, 4, '4 d'),
  mov(robado, null, '103', 18_400_000, 15, '2 sem'),
  mov(vendido, null, '104', 11_200_000, 22, '3 sem'),
  mov(mio, null, YO, 14_791_150, 31, '1 mes'),
].map(conNombres);

const duenoDe = (id) => (id ? { id, name: nombre[id] } : null);
const ULTIMO = historico.fechas.length - 1;
const fechaMister = (i) => new Date(historico.fechas[i]).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const serie = (j) => (historico.valores[j.slug] || []).map((x, i) => ({ date: fechaMister(i), value: x * 1000 })).filter((p) => p.value);

/**
 * Traspasos de un jugador, como los da su ficha. Los que no salen en el feed son
 * inventados: llegan de Mister por algo más que su precio de salida, y a uno de
 * cada cuatro se lo ha llevado luego otro pagando su cláusula. Unos pocos siguen
 * con el mánager al que le tocaron al empezar.
 */
function movimientos(j) {
  const hace = (dias) => (historico.valores[j.slug]?.[ULTIMO - dias] || 0) * 1000;
  let l = feed.filter((m) => m.jugador === j);
  const n = Number(j.id);
  if (!l.length && j.owner && n % 23) {
    const dias = 12 + ((n * 7) % 40);
    const prima = 1 + ((n * 13) % 10) / 60 + 2 * Math.max(0, hace(dias + 2) / hace(dias + 5) - 1);
    const antes = n % 4 ? j.owner : MANAGERS.find((m) => m.id !== j.owner && m.id !== YO).id;
    l = [mov(j, null, antes, Math.round(hace(dias + 2) * prima), dias)];
    if (antes !== j.owner) l.push(mov(j, antes, j.owner, Math.round(hace(1 + (n % 11)) * 1.5), 1 + (n % 11), '', true));
  }
  return l;
}
const traspasos = (j) => Object.fromEntries(movimientos(j).map(conNombres).map((m, i) => [i, {
  date: fechaMister(ULTIMO - m.dias), from: m.deNombre, to: m.aNombre, id_uc_from: m.de, id_uc_to: m.a, price: m.price, type: m.clausula ? 'clause' : 'market',
}]));
/** Recién llegado a su dueño. Mister solo lo dice en su ficha. */
const blindado = (j) => !!j.owner && movimientos(j).some((m) => m.a === j.owner && m.dias <= 1);
const ficha = (id) => {
  const j = jugadores.find((x) => x.id === String(id));
  if (!j) return null;
  const ultimo = movimientos(j).sort((a, b) => a.dias - b.dias)[0];
  return {
    ...j, owner: duenoDe(j.owner), clausesRanking: j.clausesRank, isFavorite: j.fav || 0, clause: { ...j.clause, shield: blindado(j) ? '20 horas' : 0 },
    transfer: !j.owner ? null : ultimo ? { price: j.clause.floor, date: fechaMister(ULTIMO - ultimo.dias) } : { price: 0, date: false },
  };
};

/** Jornadas 18 a 26, una por semana: la 19 empieza dentro de dos días. Un partido de la 23 ya se ha jugado. */
const calendario = (() => {
  const equipos = Object.keys(EQUIPOS).map(Number);
  const [fijo, ...rueda] = equipos;
  return Object.fromEntries(Array.from({ length: 9 }, (_, i) => {
    const gira = [...rueda.slice(i), ...rueda.slice(0, i)];
    const orden = [fijo, ...gira];
    return [18 + i, orden.slice(0, 10).map((e, k) => {
      const par = [e, orden[19 - k]];
      const [id_home, id_away] = (i + k) % 2 ? par : par.reverse();
      return { id_home, id_away, gameweek: 18 + i, date: { ts: i === 5 && k === 0 ? ahora - 10 * DIA : ahora + (7 * i - 5) * DIA + 11000 + Math.floor(k / 4) * DIA } };
    })];
  }));
})();

/** Respuestas de /ajax/, con la misma forma que las de Mister. */
export const ajax = {
  'player-community-info': ({ id_player: id }) => { const player = ficha(id); return player && { player }; },
  'sw/users-balances': () => ({ balances: MANAGERS.map(saldo) }),
  'sw/players': ({ offset, id, 'filters[stealable]': robables }) => {
    if (id) {
      const player = ficha(id);
      const points = player && serie(player);
      const extremo = (f) => points.reduce((a, b) => (f(b.value, a.value) ? b : a), points[0]);
      return player && { player, owners: traspasos(jugadores.find((j) => j.id === id)), values_chart: { points, max: extremo((x, y) => x > y), min: extremo((x, y) => x < y) } };
    }
    const n = Number(offset) || 0;
    const sale = (j) => !robables || (j.owner && j.owner !== YO && movimientos(j).length > 0 && !blindado(j));
    return { players: jugadores.filter(sale).sort((a, b) => b.value - a.value).slice(n, n + 50).map(({ clause, owner, market, injury, previousValue, ...j }) => ({
      ...j, clause: clause.value, shield: 0, id_uc: owner, uc_name: nombre[owner] ?? null, is_mine: owner === YO ? 1 : 0, id_market: null,
      prev_value: previousValue, status: injury.category ?? null, match_info: { is_home: j.id % 2 === 0, rival_team_id: j.id_team === 2 ? 14 : 2 },
    })) };
  },
  'sw/competition': () => ({ games: calendario }),
  /** La estrella de la ficha. Responde sin `data`, como Mister. */
  favorite: ({ id, action }) => { jugadores.find((j) => j.id === id).fav = action === 'add' ? 1 : 0; return { action }; },
  'sw/standings': () => {
    // Como en la liga de verdad: 17 jornadas y un partido adelantado de la 23.
    const n = 18;
    const jornada = (i) => (i === n ? 23 : i);
    const orden = MANAGERS.map((m) => ({ m, f: 0 }));
    const progresion = Object.fromEntries(MANAGERS.map((m) => [m.id, {}]));
    for (let i = 1; i <= n; i++) {
      orden.forEach((o, k) => { o.f += 8 - k * (i / n) + azar() * 9; });
      [...orden].sort((a, b) => b.f - a.f).forEach((o, k) => { progresion[o.m.id][jornada(i)] = k + 1; });
    }
    MANAGERS.forEach((m, k) => { progresion[m.id][jornada(n)] = k + 1; });
    return { progression: { users: MANAGERS.map((m) => ({ user: { id_uc: m.id, name: m.name, total_points: m.points }, progression: progresion[m.id] })), gameweeks: Array.from({ length: n }, (_, i) => 'J' + jornada(i + 1)) } };
  },
};
/** Tu puja por un jugador libre: Mister la descuenta del saldo futuro y de la puja máxima. */
const deseado = jugadores.filter((j) => !j.owner && j.market.id)[4];
export const puja = { id: deseado.id, importe: Math.round(deseado.market.price * 1.03) };
export const inicial = () => ({
  yo: YO, managers, jugadores, feed, ahora, puja,
  balance: { current: MANAGERS[0].balance, future: MANAGERS[0].balance - puja.importe, maxDebt: saldo(MANAGERS[0]).maxDebt - puja.importe },
});
