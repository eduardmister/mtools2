import assert from 'node:assert/strict';
import { test } from 'node:test';
import { margenDeDeuda } from '../src/config.js';
import { infoClausula, subirPorEncimaDe, finBlindaje } from '../src/dominio/clausulas.js';
import { crearIndice, emparejar, proximoRival } from '../src/dominio/externo.js';
import { alAlcance, hayOnce, planificar, pujaTrasCobrar } from '../src/dominio/planificador.js';
import { corto, euros, fechaDeTexto, instanteDelFeed, leerEuros, normalizar } from '../src/dominio/texto.js';
import { anotar, beneficio, depurar, ventasPorManager } from '../src/dominio/transacciones.js';
import { alDia, amortizacion, cambioEn, racha, unirSeries } from '../src/dominio/valores.js';

/* Plantilla real del 19/12/2026 (mister-planificador-fichajes.md, apartado 4). */
const fila = ([nombre, position, value, clausula, compra, avg, enVenta]) => ({
  id: nombre, name: nombre, position, value, avg, enVenta: !!enVenta,
  clause: { value: clausula, floor: Math.max(compra, value, 1e6 / 1.5) },
});
const PLANTILLA = [
  ['Radu', 1, 8675000, 17350000, 8000000, 4.6],
  ['Grimaldo', 2, 16557000, 36573750, 24382500, 7.5],
  ['Vivian', 2, 5356000, 18746000, 3806890, 7.7],
  ['Suazo', 2, 11162000, 27905000, 1002080, 5.7],
  ['G. Martín', 2, 13886000, 20829000, 11781760, 6.1],
  ['Rosier', 2, 4160000, 8320000, 2709550, 4.2],
  ['Baena', 3, 17513000, 26686725, 17791150, 6.9, true],
  ['Vicente', 3, 14909000, 29818000, 11822265, 6.5],
  ['De Frutos', 3, 10575000, 21150000, 6175430, 5.4, true],
  ['Sučić', 3, 14579000, 29158000, 6124180, 6.6],
  ['Prati', 3, 236000, 2333333, 198000, 3.1],
  ['Moi Gómez', 3, 2423000, 4846000, 2241810, 5.0],
  ['Fofana', 3, 10927000, 21854000, 6959920, 6.0, true],
  ['Ünal', 4, 4897000, 7345500, 4857870, 3.7],
  ['Mbappé', 4, 25359000, 93600000, 31200000, 10.2],
  ['Ratkov', 4, 606000, 4000000, 1000000, 4.1],
].map(fila);
const j = (n) => PLANTILLA.find((x) => x.name === n);
const LAMINE = { id: 'Lamine', position: 4, value: 24982000, precio: 80000176 };
const CASO = { objetivo: LAMINE, saldo: 11927417, pujaMax: 52382417, margen: 0.25, plantilla: PLANTILLA };

test('reembolso y mínimo de cláusula, contra la tabla real', () => {
  const esperado = {
    Radu: 867500, Grimaldo: 0, Vivian: 2142400, Suazo: 2232400, 'G. Martín': 0, Rosier: 416000, Baena: 0,
    Vicente: 1490900, 'De Frutos': 1057500, 'Sučić': 1457900, Prati: 266667, 'Moi Gómez': 242300,
    Fofana: 1092700, 'Ünal': 0, 'Mbappé': 9360000, Ratkov: 500000,
  };
  for (const [n, r] of Object.entries(esperado)) assert.equal(infoClausula(j(n)).reembolso, r, n);
  assert.equal(infoClausula(j('Prati')).minima, 1000000);
});

test('coste de subir la cláusula de Mbappé: 6,24 M por tramo', () => {
  assert.deepEqual(subirPorEncimaDe(j('Mbappé'), 100e6), { tramos: 1, nueva: 109200000, coste: 6240000 });
  assert.deepEqual(subirPorEncimaDe(j('Mbappé'), 114569457), { tramos: 2, nueva: 124800000, coste: 12480000 });
  assert.equal(subirPorEncimaDe(j('Mbappé'), 50e6).tramos, 0);
});

test('fichar a Lamine vendiendo a Baena, Fofana y De Frutos (escenario A)', () => {
  const intocables = new Set(PLANTILLA.map((x) => x.id).filter((n) => !['Baena', 'Fofana', 'De Frutos'].includes(n)));
  const p = planificar({ ...CASO, intocables });
  assert.equal(p.falta, 27617759);
  assert.equal(p.opciones.length, 1);
  const [a] = p.opciones;
  assert.deepEqual([a.pujaMax, a.saldoFinal, a.reembolso, a.once, a.retirar], [81843117, -28858309, 2150200, true, 0]);
  assert.ok(Math.abs(a.paraCuadrar * 0.95 - 28858309) < 1);
});

test('las opciones llegan, respetan el límite de ventas y dejan un once', () => {
  const p = planificar(CASO);
  assert.ok(p.opciones.length >= 2);
  for (const o of p.opciones) {
    assert.ok(o.llega && o.once && o.ventas.length <= 3);
    assert.ok(!o.ventas.some((v) => v.id === 'Radu'), 'no vende al único portero');
  }
});

test('sin preferencias, propone a los que ya están en venta antes que a la estrella', () => {
  const [primera] = planificar(CASO).opciones;
  assert.ok(!primera.ventas.some((v) => v.id === 'Mbappé'));
  assert.deepEqual(primera.ventas.map((v) => v.id).sort(), ['Baena', 'De Frutos', 'Fofana']);
});

test('si no se llega, enseña lo más cerca que se queda', () => {
  const p = planificar({ ...CASO, objetivo: { ...LAMINE, precio: 200e6 } });
  assert.equal(p.opciones.length, 0);
  assert.ok(p.mejorIntento.margen < 0);
});

test('con margen de sobra no propone ventas; con liga sin límite, tampoco', () => {
  assert.equal(planificar({ ...CASO, objetivo: { ...LAMINE, precio: 50e6 } }).directo.margen, 2382417);
  assert.equal(planificar({ ...CASO, margen: Infinity }).directo.llega, true);
});

test('contraataque: con 80 M, el dueño llega a Mbappé', () => {
  const cap = pujaTrasCobrar({ pujaMax: 35028581, pago: 80000176, valorJugador: 24982000, margen: 0.25 });
  assert.equal(cap, 108783257);
  const x = alAlcance([j('Mbappé')], cap)[0];
  assert.deepEqual([x.clausula, x.proteger.tramos], [93600000, 1]);
});

test('margen de deuda según el código de la liga', () => {
  assert.deepEqual([0, 2, 4, 7, undefined].map(margenDeDeuda), [0, 0.5, 0.25, Infinity, 0.25]);
});

test('onces', () => {
  assert.equal(hayOnce(PLANTILLA), true);
  assert.equal(hayOnce(PLANTILLA.filter((x) => x.position !== 1)), false);
});

/* ---- Transacciones ---- */
const DIA = 864e5;
const T0 = Date.parse('2026-12-01T12:00:00Z');
const tx = (o) => ({ playerId: '1', playerName: 'X', esClausula: false, fromId: null, toId: null, ...o });

test('la misma venta leída en días distintos se guarda una sola vez', () => {
  const m = {};
  const venta = { fromName: 'Eduard', toName: 'Mister', price: 5e6 };
  assert.equal(anotar(m, tx({ ...venta, ts: T0 + 20 * 36e5 })), true);
  assert.equal(anotar(m, tx({ ...venta, ts: T0 + 3e6, fromId: '99' })), false);
  assert.deepEqual(Object.values(m).map((t) => [t.ts, t.fromId]), [[T0 + 3e6, '99']]);
});

test('beneficio: busca la compra anterior del mismo mánager', () => {
  const m = depurar({
    a: tx({ fromName: 'Mister', toName: 'ᴊᴏʀɢᴇ', price: 4e6, ts: T0 }),
    b: tx({ fromName: 'Jorge', toName: 'Mister', price: 6e6, ts: T0 + 10 * DIA }),
    c: tx({ fromName: 'Mister', toName: 'Manu', price: 1e6, ts: T0 + 11 * DIA }),
    repetida: tx({ fromName: 'Jorge', toName: 'Mister', price: 6e6, ts: T0 + 11 * DIA }),
  });
  assert.equal(Object.keys(m).length, 3);
  const [v] = ventasPorManager(m);
  assert.deepEqual([v.total, v.ventas.length, v.ventas[0].pct, v.ventas[0].dias], [2e6, 1, 50, 10]);
  assert.equal(beneficio(m, tx({ fromName: 'Mister', toName: 'Y', price: 1, ts: T0 })), null);
});

/* ---- Valores ---- */
const dias = (desde, vs) => vs.map((v, i) => [new Date(Date.parse(desde) + i * DIA).toISOString().slice(0, 10), v]);

test('los cambios se miden por fecha, no por número de registros', () => {
  const s = [['2026-12-01', 100], ['2026-12-19', 180], ['2026-12-20', 200]];
  assert.equal(cambioEn(s, 1).cambio, 20);
  assert.equal(cambioEn(s, 7), null, 'no hay dato de hace una semana');
  assert.equal(cambioEn(s, 18).cambio, 100);
});

test('racha, amortización y datos viejos', () => {
  const s = dias('2026-12-10', [100, 90, 95, 100, 110, 120, 130, 140]);
  assert.equal(racha(s), 6);
  assert.equal(racha(dias('2026-12-10', [5, 4, 3])), -2);
  assert.equal(amortizacion(200, 140, s).dias, 11);
  assert.equal(amortizacion(100, 140, s).dias, 0);
  assert.equal(alDia(s, '2026-12-18'), true);
  assert.equal(alDia(s, '2026-12-26'), false);
  assert.deepEqual(unirSeries([[['2026-12-01', 1]], [['2026-12-01', 2], ['2026-11-01', 3]]]), [['2026-11-01', 3], ['2026-12-01', 2]]);
});

/* ---- Textos ---- */
test('importes', () => {
  assert.equal(euros(-28858309), '−28.858.309 €');
  assert.equal(euros(1234), '1.234 €');
  assert.deepEqual([12345678, 91000, 999600, -5e6, null].map(corto), ['12,3 M', '91 K', '1,0 M', '−5,0 M', '—']);
  assert.equal(leerEuros('€ 161.820.000 · 558.000 ↑'), 161820000);
  assert.equal(leerEuros('€ 850'), 850);
  assert.equal(leerEuros('12 jugadores'), null);
});

test('nombres con versalitas, acentos y letras raras', () => {
  assert.equal(normalizar('ᴍᴀʀᴛᴀ ⚜️'), 'marta');
  assert.equal(normalizar('Ionuț Radu'), 'ionut radu');
  assert.equal(normalizar('Alexander Sørloth'), 'alexander sorloth');
});

test('antigüedad de las tarjetas del feed', () => {
  const hace = (t) => (T0 - instanteDelFeed(t, T0)) / DIA;
  assert.deepEqual(['5 d', '12 h', '2 sem', '1 mes', '30 m'].map(hace), [5, 0.5, 14, 30, 30 / 1440]);
  assert.equal(new Date(instanteDelFeed('19 nov', T0)).getDate(), 19);
  assert.equal(new Date(instanteDelFeed('19 dic', T0)).getFullYear(), 2025);
  assert.equal(fechaDeTexto('3 ago 2026'), '2026-08-03');
});

/* ---- FutbolFantasy ---- */
const indice = crearIndice({
  'nico williams': { equipo: 'athletic', corto: 'nico williams', n: 1 },
  'inaki williams': { equipo: 'athletic', corto: 'i williams', n: 2 },
  'gabriel suazo': { equipo: 'sevilla', corto: 'suazo', n: 3 },
  'pedri gonzalez': { equipo: 'barcelona', corto: 'pedri', n: 4 },
  'javi lopez': { equipo: 'real-sociedad', corto: 'javi lopez', n: 5 },
  'jose lopez': { equipo: 'betis', corto: 'jose lopez', n: 6 },
});
test('empareja nombres sin confundir a dos jugadores', () => {
  const n = (nombre, pista) => emparejar(indice, nombre, pista)?.n ?? null;
  assert.equal(n('Iñaki Williams'), 2);
  assert.equal(n('N. Williams'), 1);
  assert.equal(n('G. Suazo'), 3);
  assert.equal(n('Pedri'), 4);
  assert.equal(n('J. López'), null, 'hay dos: mejor nada que otro jugador');
  assert.equal(n('J. López', { equipoId: 4 }), 6);
  assert.equal(n('A. Williams'), null, 'la inicial no coincide con ninguno');
});

test('próximo rival: dificultad y campo desconocido', () => {
  const tabla = { sevilla: { pos: 5, jugados: 18 } };
  assert.equal(proximoRival({ rival: 'BET', local: true, dificultad: 2 }).texto, 'fácil');
  assert.equal(proximoRival({ rival: 'SEV', local: null }, tabla).tono, 'neg');
  assert.equal(proximoRival({ rival: 'SEV', local: null }, tabla).local, null);
  assert.equal(proximoRival({}), null);
});

test('a un jugador blindado no se lo pueden llevar', () => {
  const j = { id: '1', value: 1e6, clause: { value: 2e6 } };
  const ahora = Date.now();
  const horas = (texto) => (finBlindaje(texto, ahora) - ahora) / 36e5;
  assert.equal(horas('15 horas 53 minutos').toFixed(2), '15.88');
  assert.equal(horas('13 días 4 horas'), 316);
  assert.equal(horas('2 semanas'), 336);
  assert.deepEqual([finBlindaje(0), finBlindaje(null), finBlindaje(1798430400)], [null, null, 1798430400000]);
  assert.equal(alAlcance([j], 5e6).length, 1);
  assert.equal(alAlcance([{ ...j, blindaje: ahora + 1000e3 }], 5e6).length, 0);
  assert.equal(alAlcance([{ ...j, blindaje: ahora - 1000 }], 5e6).length, 1);
});
