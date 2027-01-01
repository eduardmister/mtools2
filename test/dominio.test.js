import assert from 'node:assert/strict';
import { test } from 'node:test';
import { margenDeDeuda } from '../src/config.js';
import { costeDelCambio, infoClausula, subirPorEncimaDe, finBlindaje } from '../src/dominio/clausulas.js';
import { crearIndice, emparejar, proximoRival } from '../src/dominio/externo.js';
import { compensa, paraElOnce, paraGanar, ventasParaReunir } from '../src/dominio/fichajes.js';
import { factorRival, mediaEsperada, mejorOnce, puntosEsperados, puntosQueAporta } from '../src/dominio/once.js';
import { exposicion, modeloDeRiesgo, nivelDeRiesgo, seleccionInicial, subidas } from '../src/dominio/proteccion.js';
import { primas, primasPorManager, recomendarPuja } from '../src/dominio/pujas.js';
import { cambioDeValor, comparar, teAfecta } from '../src/dominio/novedades.js';
import { alAlcance, hayOnce, planificar, pujaTrasCobrar } from '../src/dominio/planificador.js';
import { prever, tendencia } from '../src/dominio/prevision.js';
import { aconsejarOferta } from '../src/dominio/ofertas.js';
import { cifrasDistintas, corto, enumerar, euros, fechaDeTexto, instanteDelFeed, leerEuros, leerValorDeEquipo, normalizar } from '../src/dominio/texto.js';
import { anotar, anotarTraspasos, beneficio, darPorMirado, depurar, esFichaje, esFichajeLibre, ponerValores, sinValorar, ventasPorManager } from '../src/dominio/transacciones.js';
import { alDia, amortizacion, cambioEn, comprimir, descomprimir, impulso, racha, unirSeries } from '../src/dominio/valores.js';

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
    a: tx({ fromName: 'Mister', toName: 'ᴍᴀʀᴛᴀ', price: 4e6, ts: T0 }),
    b: tx({ fromName: 'Marta', toName: 'Mister', price: 6e6, ts: T0 + 10 * DIA }),
    c: tx({ fromName: 'Mister', toName: 'Manu', price: 1e6, ts: T0 + 11 * DIA }),
    repetida: tx({ fromName: 'Marta', toName: 'Mister', price: 6e6, ts: T0 + 11 * DIA }),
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
  assert.deepEqual([12345678, 91000, 999600, -5e6, 13, 0, null].map(corto), ['12,3 M', '91 K', '1,0 M', '−5,0 M', '13 €', '0', '—']);
  assert.equal(leerEuros('€ 161.820.000 · 558.000 ↑'), 161820000);
  assert.equal(leerEuros('€ 850'), 850);
  assert.equal(leerEuros('12 jugadores'), null);
});

test('en "Jornada", la clasificación enseña el valor del once y no el del equipo', () => {
  assert.equal(leerValorDeEquipo('18 jugadores\n      · € 150.000.000'), 150e6);
  assert.equal(leerValorDeEquipo('6 / 11\n   Jugadores · € 120.000.000'), null);
  assert.equal(leerValorDeEquipo('11/11 Jugadores · € 120.000.000'), null);
  assert.equal(leerValorDeEquipo(undefined), null);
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

/* ---- Cuánto pujar ---- */
const enero = (d) => `2026-01-${String(d).padStart(2, '0')}`;
const el = (d) => Date.parse(enero(d) + 'T12:00:00');

test('un mismo id en los dos lados no es de fiar', () => {
  const m = {};
  anotar(m, tx({ fromId: '9', fromName: 'Ana', toId: '9', toName: 'Leo', ts: 1, price: 5 }));
  anotar(m, tx({ fromId: '3', fromName: 'Ana', toId: '9', toName: 'Leo', ts: 1, price: 5 }));
  assert.deepEqual(Object.values(m).map((t) => [t.fromId, t.toId]), [['3', '9']]);
});

test('una puja se compara con el precio de salida; lo demás, con el valor del día', () => {
  const serie = [[enero(5), 4e6], [enero(7), 4.8e6], [enero(8), 5e6], [enero(9), 5.5e6], [enero(10), 6e6]];
  const valorado = (o, s = serie) => {
    const m = depurar({ a: tx({ ts: el(10), price: 9e6, ...o }) });
    ponerValores(m, () => s);
    const [t] = Object.values(m);
    return [t.valor, t.impulso];
  };
  const libre = { fromName: 'Mister', toName: 'Marta' };
  assert.deepEqual(valorado(libre), [5e6, 0.25]);
  assert.deepEqual(valorado({ fromName: 'Marta', toName: 'Mister' }), [6e6, 0.25]);
  assert.deepEqual(valorado({ fromName: 'Marta', toName: 'Ana', esClausula: true }), [6e6, 0.25]);
  // La fecha del feed baila un día: si paga justo la salida, se sabe cuál era.
  assert.equal(valorado({ ...libre, price: 5.5e6 })[0], 5.5e6);
  // Y nadie puede ofrecer menos.
  assert.equal(valorado({ ...libre, price: 4.2e6 }, [[enero(8), 5e6], [enero(9), 4e6]])[0], 4e6);

  // Releer el movimiento no pierde el valor, ni lo da por nuevo.
  const m = depurar({ a: tx({ ts: el(10), price: 9e6, ...libre }) });
  ponerValores(m, () => serie);
  assert.equal(anotar(m, tx({ ts: el(11), price: 9e6, ...libre })), false);
  assert.equal(Object.values(m)[0].valor, 5e6);
});

test('la ficha de un jugador corrige las fechas del feed y añade lo que faltaba', () => {
  const m = depurar({
    feed: tx({ playerId: '7', playerName: 'X', ts: el(11), price: 4e6, fromId: '1', fromName: 'Nombre viejo', toId: '2', toName: 'Ana', esClausula: true }),
    otro: tx({ playerId: '8', ts: el(11), price: 4e6, fromName: 'Mister', toName: 'Ana' }),
  });
  const ficha = [
    { date: '10 ene 2026', from: 'Nombre nuevo', to: 'Ana', id_uc_from: 1, id_uc_to: 2, price: 4e6, type: 'clause' },
    { date: '5 ene 2026', from: 'Mister', to: 'Nombre nuevo', id_uc_from: 0, id_uc_to: 1, price: 2.2e6, type: 'normal' },
    { date: 'ayer', from: 'Mister', to: 'Leo', price: 1 },
  ];
  const serie = [['2025-12-31', 1.6e6], [enero(3), 2e6], [enero(4), 2.05e6], [enero(7), 2.1e6], [enero(10), 2.6e6]];
  assert.equal(anotarTraspasos(m, { id: 7, nombre: 'X' }, ficha, serie), 1);
  const suyos = Object.values(m).filter((t) => t.playerId === '7').sort((a, b) => a.ts - b.ts);
  assert.deepEqual(suyos.map((t) => [t.ts, t.valor, t.impulso]), [[el(5), 2e6, 0.25], [el(10), 2.6e6, 0.238]]);
  // Leerla otra vez no repite nada, y el feed ya no puede estropear la fecha.
  assert.equal(anotarTraspasos(m, { id: 7, nombre: 'X' }, ficha, serie), 0);
  anotar(m, tx({ playerId: '7', ts: el(2), price: 2.2e6, fromName: 'Mister', toName: 'Nombre nuevo' }));
  assert.equal(Object.keys(m).length, 3);
  assert.equal(Object.values(m).find((t) => t.price === 2.2e6).ts, el(5));
  assert.deepEqual(sinValorar(m), { clausulazos: [], fichajes: ['8'] });
  darPorMirado(m, '8');
  assert.deepEqual(sinValorar(m), { clausulazos: [], fichajes: [] });
});

test('sin valorar: clausulazos y pujas; las ventas no hacen falta', () => {
  assert.deepEqual(sinValorar(depurar({
    a: tx({ playerId: '1', ts: el(9), price: 1, fromName: 'Mister', toName: 'Ana' }),
    b: tx({ playerId: '2', ts: el(8), price: 1, fromName: 'Leo', toName: 'Ana', esClausula: true }),
    c: tx({ playerId: '3', ts: el(9), price: 1, fromName: 'Ana', toName: 'Mister' }),
    d: tx({ playerId: '4', ts: el(9), price: 1, fromName: 'Mister', toName: 'Ana', valor: 1, impulso: 0 }),
    e: tx({ playerId: '5', ts: el(10), price: 1, fromName: 'Mister', toName: 'Ana' }),
  })), { clausulazos: ['2'], fichajes: ['5', '1'] });
});

const FICHAJES = Object.fromEntries(Array.from({ length: 80 }, (_, i) => {
  const vuela = i >= 40;
  return [i, {
    playerId: String(i), price: Math.round(10e6 * (vuela ? 1.2 : 1) * (1 + (i % 40) / 400)), valor: 10e6, impulso: vuela ? 0.15 : 0,
    fromName: 'Mister', toName: i % 2 ? 'Ana' : 'Leo', esClausula: false,
  }];
}));

test('la muestra de pujas solo tiene fichajes a Mister', () => {
  assert.equal(primas(FICHAJES).length, 80);
  const otros = {
    venta: { price: 5e6, valor: 5e6, fromName: 'Ana', toName: 'Mister' },
    entreManagers: { price: 5e6, valor: 5e6, fromName: 'Ana', toName: 'Leo' },
    clausulazo: { price: 9e6, valor: 5e6, fromName: 'Mister', toName: 'Leo', esClausula: true },
    sinValor: { price: 5e6, fromName: 'Mister', toName: 'Leo' },
    malFechado: { price: 5e6, valor: 5.5e6, fromName: 'Mister', toName: 'Leo' },
  };
  assert.equal(primas(otros).length, 0);
  assert.equal(primasPorManager(FICHAJES).get('ana').n, 40);
});

test('puja recomendada: sube con el nivel, con el impulso, y nunca baja del valor', () => {
  const muestra = primas(FICHAJES);
  const quieto = recomendarPuja({ valor: 10e6, impulso: 0, muestra, rivales: [50e6, 10.2e6] });
  const vuela = recomendarPuja({ valor: 10e6, impulso: 0.15, muestra, rivales: [50e6, 10.2e6] });
  for (const r of [quieto, vuela]) {
    const importes = r.opciones.map((o) => o.importe);
    assert.deepEqual(importes, [...importes].sort((a, b) => a - b));
    const s = r.superaA(r.recomendada.importe);
    assert.ok(s >= 70 && s <= 80, String(s));
  }
  assert.ok(quieto.recomendada.importe < 10.8e6 && vuela.recomendada.importe > 12e6);
  assert.deepEqual([quieto.superaA(9e6), quieto.superaA(20e6), vuela.recomendada.llegan], [0, 100, 1]);
  const justa = recomendarPuja({ valor: 10e6, muestra: Array.from({ length: 20 }, () => ({ valor: 10e6, prima: 1, impulso: 0 })) });
  assert.deepEqual(justa.opciones.map((o) => o.importe), [10e6]);
});

test('no hace falta pujar más que lo que puede pagar el rival más rico', () => {
  const muestra = primas(FICHAJES);
  const r = recomendarPuja({ valor: 10e6, impulso: 0.15, muestra, rivales: [10_050_000, 3e6] });
  assert.deepEqual([r.recomendada.importe, r.recomendada.llegan], [10_050_001, 0]);
  // Sin saber el saldo de alguno no se puede asegurar.
  assert.ok(recomendarPuja({ valor: 10e6, impulso: 0.15, muestra, rivales: [10_050_000, Infinity] }).recomendada.importe > 11e6);
});

test('con pocos fichajes se usa la referencia y se dice', () => {
  const pocos = primas(FICHAJES).slice(0, 5);
  const r = recomendarPuja({ valor: 2e6, impulso: 0, muestra: pocos });
  assert.deepEqual([r.n, r.superaA(3e6), r.recomendada.importe], [0, null, 2_200_000]);
  assert.equal(recomendarPuja({ valor: 2e6, impulso: 0.2, muestra: pocos }).recomendada.importe, 3_300_000);
  assert.equal(recomendarPuja({ valor: null, muestra: [] }), null);
});

test('previsión de valor: sigue la tendencia de hoy, y a más plazo más margen', () => {
  const p = (hoy, dias) => prever(10e6, hoy, dias).pct;
  assert.equal(p(0.98), 5.4);
  assert.ok(p(1.3) > 5.4 && p(1.3) < 10.4);
  for (const dias of [7, 14]) {
    for (let x = -12; x < 20; x += 0.25) {
      const { bajo, pct, alto } = prever(10e6, x, dias);
      assert.ok(bajo < pct && pct < alto, `${x} % a ${dias} días`);
      if (x < 4 || x > 6.5) assert.ok(p(x + 0.25, dias) >= pct, `no baja al subir más: ${x} % a ${dias} días`);
    }
  }
  // Fuera de lo medido se queda en el extremo: no se inventa subidas del 200 %.
  assert.equal(p(40), p(15));
  assert.equal(p(-30), p(-8.9));
  assert.deepEqual([null, undefined, NaN].map((x) => prever(10e6, x)), [null, null, null]);
  assert.deepEqual([p(1), p(0.1), p(-1)].map(tendencia), ['sube', 'estable', 'baja']);
  // Los baratos: nadie baja de 160.000, y tan cerca del mínimo no se puede prever.
  const { bajo, pct, alto } = prever(320_000, -12);
  assert.deepEqual([bajo, pct, Math.round(alto)], [-50, -48.9, -37]);
  assert.deepEqual([prever(250_000, 5), prever(null, 5)], [null, null]);
});

test('impulso: cambio de valor en tres días, solo con datos de hoy', () => {
  const dias = (n) => new Date(Date.now() - n * DIA).toLocaleDateString('sv-SE');
  assert.equal(Math.round(impulso([[dias(3), 100], [dias(1), 105], [dias(0), 110]]) * 100), 10);
  assert.equal(impulso([[dias(12), 100], [dias(9), 110]]), null);
  assert.equal(impulso([[dias(0), 100]]), null);
});

/* ---- Mejor once ---- */
test('puntos esperados: las bajas no suman y la titularidad manda', () => {
  assert.equal(puntosEsperados({ media: 8, titularidad: 90, baja: 'lesion' }), 0);
  assert.equal(puntosEsperados({ media: 8, titularidad: 90, baja: 'sancion' }), 0);
  assert.equal(puntosEsperados({ media: 10, titularidad: 50, rival: { nivel: 3 } }), 5);
  const peor = { pos: 1, local: false };
  const mejor = { pos: 20, local: true };
  assert.ok(puntosEsperados({ media: 5, titularidad: 90, rival: peor, posicion: 4 }) > puntosEsperados({ media: 5, titularidad: 50, rival: mejor, posicion: 4 }));
  assert.ok(puntosEsperados({ media: 5, baja: 'duda' }) < puntosEsperados({ media: 5 }));
  assert.equal(puntosEsperados({ media: null, titularidad: 90 }), 0);
});

test('con pocos partidos la media se acerca a la de su puesto', () => {
  const e = (media, partidos) => mediaEsperada({ media, partidos, posicion: 2 });
  assert.equal(e(7.3, null), 7.3); // sin saber cuántos ha jugado, la suya
  assert.ok(e(7.3, 4) < 5.3 && e(7.3, 17) > 6);
  assert.ok(e(2, 15) > 2 && e(2, 15) < 3.2);
  assert.equal(e(0, 0), 4.3);
  // El de 4 partidos deja de pasar por delante del que lleva toda la temporada.
  const puntos = (media, partidos) => puntosEsperados({ media, partidos, titularidad: 80, posicion: 2 });
  assert.ok(puntos(7.3, 4) < puntos(6.2, 17));
});

test('el rival pesa si es de los tres primeros, y más en defensa que en ataque', () => {
  const contra = (pos, posicion) => factorRival({ pos, local: null }, posicion);
  assert.ok(contra(1, 2) < contra(1, 3) && contra(1, 3) < contra(1, 4));
  assert.ok(contra(15, 2) > contra(1, 2));
  assert.ok(factorRival({ pos: 10, local: true }, 3) > factorRival({ pos: 10, local: false }, 3));
  assert.deepEqual([factorRival(null, 2), factorRival({ pos: null, nivel: 3, local: null }, 2)], [1, 1]);
  assert.ok(factorRival({ pos: null, nivel: 5, local: null }, 2) < 1);
});

test('lo que aporta cada uno: el suplente nada; el único portero, lo suyo', () => {
  const a = puntosQueAporta(PLANTILLA, (x) => x.avg);
  assert.equal(a.get('Prati'), 0);
  assert.equal(a.get('Radu'), 4.6);
  assert.equal(Math.max(...a.values()), a.get('Mbappé'));
});

test('mejor once: elige sistema, capitán y cambios', () => {
  const puntos = (x) => (x.id === 'Baena' ? 0 : x.avg);
  const r = mejorOnce(PLANTILLA, puntos);
  assert.equal(r.once.length, 11);
  assert.equal(r.once.filter((x) => x.jugador.position === 1).length, 1);
  assert.equal(r.capitan.id, 'Mbappé');
  assert.ok(!r.once.some((x) => x.id === 'Baena'));
  assert.equal(r.diferencia, null); // no se sabe qué once hay puesto

  // Ningún otro sistema da más.
  const deLinea = (p) => PLANTILLA.filter((x) => x.position === p).map(puntos).sort((a, b) => b - a);
  const suma = (l, n) => l.slice(0, n).reduce((a, b) => a + b, 0);
  for (const [d, m, a] of [[3, 4, 3], [4, 3, 3], [4, 4, 2], [4, 5, 1], [5, 3, 2], [5, 4, 1], [3, 5, 2]]) {
    assert.ok(r.total >= deLinea(1)[0] + suma(deLinea(2), d) + suma(deLinea(3), m) + suma(deLinea(4), a) - 1e-9);
  }

  const puesto = r.once.map((x) => (x.id === 'Fofana' ? 'Baena' : x.id));
  const c = mejorOnce(PLANTILLA, puntos, puesto);
  assert.deepEqual([c.entran.map((x) => x.id), c.salen.map((x) => x.id), Math.round(c.diferencia * 10)], [['Fofana'], ['Baena'], 60]);
  assert.equal(mejorOnce(PLANTILLA.filter((x) => x.position !== 1), puntos), null);
});

test('a quién fichar: cuenta lo que mejora tu once, no lo bueno que es', () => {
  const puntos = (x) => x.avg;
  const nuevo = (id, position, avg) => ({ id, name: id, position, avg });
  const c = (jugador, precio) => ({ jugador, precio, via: 'clausula' });
  const r = paraElOnce(PLANTILLA, [
    c(nuevo('Portero', 1, 6.6), 9e6), // releva a Radu (4,6)
    c(nuevo('Suplente', 3, 4), 1e6), // no jugaría
    c(nuevo('Delantero', 4, 7.1), 20e6), // cambia el sistema: sale un medio (5,4)
    c(nuevo('Otro portero', 1, 6.6), 5e6),
  ], puntos);
  assert.deepEqual(r.map((x) => x.jugador.id), ['Otro portero', 'Portero', 'Delantero']); // a igualdad, antes el barato
  assert.deepEqual(r.map((x) => [x.fuera.id, x.suma.toFixed(1)]), [['Radu', '2.0'], ['Radu', '2.0'], ['De Frutos', '1.7']]);
  // Sin portero no hay once: se cuenta lo que hace cada uno.
  const sinPortero = paraElOnce(PLANTILLA.slice(1), [c(nuevo('Medio', 3, 5), 1e6), c(nuevo('Portero', 1, 4), 1e6)], puntos);
  assert.deepEqual(sinPortero.map((x) => [x.jugador.id, x.suma]), [['Medio', 5], ['Portero', 4]]);
});

const PLAN = { plantilla: PLANTILLA, puntosDe: (x) => x.avg, ingresoDe: (x) => x.value };
test('ventas para reunir dinero: las que menos se notan en el once y, a igualdad, por lo justo', () => {
  const ventas = (o) => { const r = ventasParaReunir({ ...PLAN, ...o }); return r && [r.ventas.map((x) => x.id).sort(), r.total.toFixed(1)]; };
  assert.deepEqual(ventas({ falta: 0 }), [[], '73.2']);
  assert.deepEqual(ventas({ falta: 4e6 }), [['Rosier'], '73.2']); // también valdría Ünal, que deja de más
  assert.deepEqual(ventas({ falta: 9e6 }), [['Rosier', 'Ünal'], '73.2']); // dos suplentes, antes que un titular
  assert.deepEqual(ventas({ falta: 9e6, sePuede: (x) => x.id !== 'Rosier' }), [['De Frutos'], '72.8']);
  assert.deepEqual(ventas({ falta: 9e6, limite: 1 }), [['De Frutos'], '72.8']);
  assert.equal(ventas({ falta: 90e6 }), null);
  assert.equal(ventas({ falta: 5e6, sePuede: (x) => x.id === 'Radu' }), null); // sin portero no hay once
});

test('a quién fichar: descuenta a quién hay que vender para pagarlo', () => {
  const c = (id, avg, precio, mas) => ({ jugador: { id, name: id, position: 4, avg }, precio, via: 'clausula', ...mas });
  const { puntosDe, ingresoDe } = PLAN;
  const r = paraElOnce(PLANTILLA, [c('Estrella', 9, 60e6), c('Bueno', 7.1, 20e6), c('Pujado', 7, 20e6, { propia: 15e6 }), c('Imposible', 12, 200e6)], puntosDe, { saldo: 5e6, ingresoDe });
  const de = (id) => r.find((x) => x.jugador.id === id);
  // El medio al que quita el sitio ya se puede vender sin que se note.
  assert.deepEqual([de('Bueno').ventas.map((x) => x.id).sort(), de('Bueno').neto.toFixed(1)], [['De Frutos', 'Ünal'], '1.7']);
  assert.deepEqual(de('Pujado').ventas, []); // lo que ya tiene en la puja no falta
  assert.deepEqual([de('Imposible').ventas, compensa(de('Imposible')), compensa(de('Estrella'))], [null, false, false]);
  assert.ok(de('Estrella').suma > de('Bueno').suma && de('Estrella').neto < 0);
  assert.deepEqual(r.map((x) => x.jugador.id), ['Bueno', 'Pujado', 'Estrella', 'Imposible']);
});

test('ganar dinero: solo los que valdrán más de lo que cuestan', () => {
  const c = (id, value, precio) => ({ jugador: { id, value }, precio, via: 'mercado' });
  const hoy = { A: 1.73, B: 1.73, C: -1, D: null };
  const r = paraGanar([c('A', 10e6, 10.5e6), c('B', 10e6, 12e6), c('C', 5e6, 5e6), c('D', 5e6, 1e6)],
    (j) => prever(j.value, hoy[j.id]));
  assert.deepEqual(r.map((x) => [x.jugador.id, Math.round(x.valdra), Math.round(x.gana)]), [['A', 11_040_000, 540_000]]);
});

test('el historial comprimido vuelve igual, con sus huecos y el cambio de hora', () => {
  const serie = [['2026-10-23', 160_000], ['2026-10-24', 161_000], ['2026-10-26', 8_588_000], ['2026-11-02', 8_651_123]];
  const c = comprimir(serie);
  assert.deepEqual([c.d, c.v], ['2026-10-23', [160, 161, 0, 8588, 0, 0, 0, 0, 0, 0, 8651.123]]);
  assert.deepEqual(descomprimir(JSON.parse(JSON.stringify(c))), serie);
  assert.deepEqual(descomprimir(comprimir([])), []);
});

test('enumerar: con «e» delante de i', () => {
  assert.deepEqual([[], ['Ana'], ['Ana', 'Leo'], ['Ana', 'Leo', 'Íñigo'], ['Ana', 'Ionuț']].map(enumerar), ['', 'Ana', 'Ana y Leo', 'Ana, Leo e Íñigo', 'Ana y Ionuț']);
});

test('lo que cuesta cambiar una cláusula', () => {
  // Comprado por 10 M: cada tramo son 5 M más de cláusula y cuesta 2 M.
  const c = (antes, ahora, valores = [8e6, 8e6], compra = 10e6) => costeDelCambio({ antes, ahora, valores }, compra);
  assert.deepEqual([c(15e6, 20e6), c(15e6, 40e6), c(30e6, 20e6)], [{ coste: 2e6 }, { coste: 10e6 }, { devuelto: 2e6 }]);
  // Sin compra cuenta el valor, y nunca menos de 666.667 €.
  assert.deepEqual([c(15e6, 20e6, [10e6, 10e6], null), c(1e6, 2e6, [0.3e6, 0.3e6], null)], [{ coste: 2e6 }, { coste: 400000 }]);
  // El valor también la ha movido: de ×1,5 de 10 M a ×2 de 12 M es un solo tramo.
  assert.deepEqual(c(15e6, 24e6, [10e6, 12e6], null), { coste: 2.4e6 });
  // No cuadra con ningún tramo: falta saber por cuánto lo compró.
  assert.equal(c(15e6, 20e6, [8e6, 8e6], null), null);
});

test('beneficio: con quien lo ha tenido más de una vez, cuenta su última compra', () => {
  const m = {};
  const de = (dias, fromName, toName, price, ids = {}) => { const t = tx({ ts: T0 + dias * DIA, fromName, toName, price, ...ids }); anotar(m, t); return Object.values(m).find((x) => x.price === price); };
  de(0, 'Mister', 'Ana', 5e6);
  const primera = de(3, 'Ana', 'Mister', 6e6);
  de(5, 'Mister', 'Ana', 8e6, { toId: '2' });
  // Se ha cambiado el nombre: es la misma por su id.
  const segunda = de(9, 'Ana la de antes', 'Mister', 7e6, { fromId: '2' });
  assert.deepEqual([primera, segunda].map((v) => { const b = beneficio(m, v); return [b.total, b.dias]; }), [[1e6, 3], [-1e6, 4]]);
});

test('novedades: quién cambia de manos, quién cae y qué cláusulas suben', () => {
  const [YO, ANA, IKER] = ['1', '2', '3'];
  const antes = { ts: 1, j: {
    mio: [YO, 15e6, 10e6, ''], robado: [YO, 15e6, 10e6, ''], vendido: [YO, 15e6, 10e6, ''], curado: [YO, 9e6, 6e6, 'lesion'], sinDato: [YO, 9e6, 6e6, null],
    pujado: 0, ganado: 0, fichado: 0, comprado: [ANA, 15e6, 10e6, null], suelto: [ANA, 3e6, 2e6, null], igual: 0,
    subida: [ANA, 15e6, 10e6, null], bajada: [ANA, 20e6, 10e6, null], sigueAlValor: [ANA, 15e6, 10e6, null], caeConElValor: [IKER, 15e6, 10e6, null],
  } };
  const ahora = { ts: 2, j: {
    mio: [YO, 15e6, 10.4e6, 'duda'], robado: [ANA, 16e6, 10e6, null], vendido: 0, curado: [YO, 9e6, 5.9e6, ''], sinDato: [YO, 9e6, 6e6, 'lesion'],
    pujado: [IKER, 9e6, 6e6, null], ganado: [YO, 9e6, 6e6, ''], fichado: [ANA, 9e6, 6e6, null], comprado: [IKER, 15e6, 10e6, null], suelto: 0, igual: 0,
    subida: [ANA, 20e6, 10e6, null], bajada: [ANA, 15e6, 10e6, null], sigueAlValor: [ANA, 18e6, 12e6, null], caeConElValor: [IKER, 12e6, 8e6, null],
    nuevo: [ANA, 9e6, 6e6, null], // no se sabía nada de él: no es noticia
  } };
  const r = comparar(antes, ahora, { yo: YO, pujas: { pujado: 5e6, ganado: 7e6 } });
  assert.deepEqual(r.map((x) => `${x.tipo} ${x.id}`), [
    'perdido robado', 'ganado ganado', 'puja pujado', 'baja mio', 'alta curado', 'fichaje comprado', 'fichaje fichado', 'venta suelto', 'clausula subida', 'clausula bajada',
  ]);
  const de = (id) => r.find((x) => x.id === id);
  assert.deepEqual(de('pujado'), { tipo: 'puja', id: 'pujado', a: IKER, puja: 5e6 });
  assert.deepEqual([de('comprado').de, de('comprado').a, de('fichado').de], [ANA, IKER, null]);
  assert.deepEqual([de('subida').antes, de('subida').ahora, de('mio').que], [15e6, 20e6, 'duda']);
  assert.deepEqual(cambioDeValor(antes, ahora, YO), { total: 0.3e6, sube: { id: 'mio', cambio: 0.4e6 }, baja: { id: 'curado', cambio: -0.1e6 } });
  // Sin saber quién eres, los libres no pasan a ser tuyos.
  assert.ok(comparar(antes, ahora, { yo: null }).every((x) => !['ganado', 'perdido', 'baja', 'alta'].includes(x.tipo)));
});

test('novedades: de tus favoritos se dice todo, y va con lo tuyo', () => {
  const [YO, ANA, IKER] = ['1', '2', '3'];
  const de = (dueno, clausula = 15e6) => [dueno, clausula, 10e6, null];
  const antes = { ts: 1, j: { mio: de(YO), sale: 0, puesto: de(ANA), cabe: de(ANA), cae: de(ANA), vuelve: 0, sube: de(ANA), cambia: de(ANA), sigue: 0, otro: de(ANA), comprado: 0 },
    s: { sale: [0, 0, ''], puesto: [0, 0, ''], cabe: [0, 0, ''], cae: [1, 1, ''], vuelve: [0, 0, 'lesion'], sube: [0, 1, null], cambia: [0, 0, ''], sigue: [1, 1, 'duda'], comprado: [1, 0, ''] } };
  const ahora = { ts: 2, j: { ...antes.j, cambia: de(IKER), sube: de(ANA, 30e6), otro: de(ANA, 30e6), comprado: de(YO) },
    s: { sale: [1, 0, ''], puesto: [1, 1, ''], cabe: [0, 1, ''], cae: [0, 0, 'lesion'], vuelve: [0, 0, ''], sube: [0, 0, 'duda'], cambia: [0, 0, ''], sigue: [1, 1, 'duda'], comprado: [0, 0, 'lesion'], nuevo: [1, 1, 'lesion'] } };
  const favoritos = ['sale', 'puesto', 'cabe', 'cae', 'vuelve', 'sube', 'cambia', 'sigue', 'nuevo'];
  const ver = (a, b, l = favoritos) => comparar(a, b, { yo: YO, favoritos: l }).filter(teAfecta).map((x) => `${x.tipo} ${x.id}${x.favorito ? ' *' : ''}`);
  assert.deepEqual(ver(antes, ahora), [
    'ganado comprado', 'mercado puesto *', 'mercado sale *', 'alcance puesto *', 'alcance cabe *', 'baja cae *', 'alta vuelve *', 'fichaje cambia *', 'clausula sube *',
  ], 'salir del mercado o dejar de llegar no es noticia, ni una baja que ya no se sabía');
  assert.deepEqual(ver(antes, ahora, []), ['ganado comprado']);
  // Las fotos de la 1.1 no decían quién estaba en venta: nada nuevo hasta la siguiente.
  assert.deepEqual(ver({ ts: 1, j: antes.j }, ahora), ['ganado comprado', 'fichaje cambia *', 'clausula sube *']);
});

test('mejor once: a igualdad de puntos no propone cambios', () => {
  const iguales = PLANTILLA.map((x) => ({ ...x, id: x.name }));
  const puesto = ['Radu', 'Rosier', 'Suazo', 'Vivian', 'Prati', 'Moi Gómez', 'Fofana', 'Sučić', 'Ünal', 'Mbappé', 'Ratkov'];
  const r = mejorOnce(iguales, () => 5, puesto);
  assert.deepEqual([r.entran.length, r.salen.length, r.diferencia], [0, 0, 0]);
});

/* ---- Plan de protección ---- */
/** 120 jugadores con dueño: de todos los precios, unos subiendo y otros no. */
const EXPUESTOS = Array.from({ length: 120 }, (_, i) => ({ valor: [0.6e6, 2e6, 6e6, 9e6, 15e6][i % 5], impulso: [-0.03, 0, 0.02, 0.1][i % 4], parte: 1 }));
/** `n` clausulazos repartidos en los últimos `dias`. */
const clausulazos = (n, dias = 40, x = {}) => Array.from({ length: n }, (_, i) =>
  ({ playerId: String(i), playerName: 'J' + i, ts: Date.now() - (i / n) * dias * DIA, esClausula: true, price: 30e6, ...x }));

test('riesgo: se llevan a los baratos que suben y a las estrellas, si pueden pagarlas', () => {
  const modelo = modeloDeRiesgo(clausulazos(15), EXPUESTOS);
  const p = (valor, impulso, parte = 1) => modelo.alMes({ valor, impulso, parte });
  assert.equal(modelo.propio, false); // sin saber lo que valían, se usa la referencia
  assert.ok(p(1e6, 0.12) > 2 * p(1e6, 0));
  assert.ok(p(15e6, 0.01) > 2 * p(8e6, 0.01));
  assert.ok(p(1e6, 0.12, 0.5) < p(1e6, 0.12));
  assert.equal(p(1e6, 0.12, 0), 0);
  const nose = p(1e6, null);
  assert.ok(nose > p(1e6, 0) && nose < p(1e6, 0.12));
});

test('riesgo: entre todos suman los que cabe esperar al ritmo de la liga', () => {
  const suma = (n) => {
    const m = modeloDeRiesgo(clausulazos(n), EXPUESTOS);
    return EXPUESTOS.reduce((a, x) => a - Math.log(1 - m.alMes(x)), 0) / ((n + 0.5) * (30 / 45));
  };
  for (const n of [0, 3, 20]) assert.ok(Math.abs(suma(n) - 1) < 1e-9, `${n}: ${suma(n)}`);
  const caso = { valor: 0.6e6, impulso: 0.1, parte: 1 };
  const con = (n, l = EXPUESTOS, o = {}) => modeloDeRiesgo(clausulazos(n), l, o).alMes(caso);
  assert.deepEqual([nivelDeRiesgo(con(1)), nivelDeRiesgo(con(20))], ['muy bajo', 'alto']);
  // Si solo se conoce a unos pocos, no se les carga todo a ellos.
  assert.ok(con(20, EXPUESTOS.slice(0, 4), { conDueno: 120 }) < 0.4);
  assert.ok(con(20, []) <= 1);
});

test('riesgo: con el historial a medio leer se supone el ritmo normal', () => {
  const alMes = (n, faltan, mirada) => modeloDeRiesgo(clausulazos(n, 40, { mirada }), EXPUESTOS, { faltan }).alMes({ valor: 0.6e6, impulso: 0.1, parte: 1 });
  assert.ok(alMes(1, 100, true) > 4 * alMes(1, 0, true));
  // Si el feed ya ha enseñado más de lo normal, vale lo del feed.
  assert.equal(alMes(20, 100, false), alMes(20, 0, false));
});

test('riesgo: con datos de la liga mandan los suyos, sobre todo los recientes', () => {
  const suyos = clausulazos(12, 40, { valor: 9e6, impulso: 0 });
  const m = modeloDeRiesgo(suyos, EXPUESTOS);
  const medio = { valor: 9e6, impulso: 0, parte: 1 };
  const barato = { valor: 0.6e6, impulso: 0.1, parte: 1 };
  assert.deepEqual([m.propio, m.vistos, m.recientes, +m.maximo.toFixed(2)], [true, 12, 12, 3.33]);
  assert.ok(m.alMes(medio) > 5 * m.alMes(barato));
  const nombres = (x) => m.parecidos(x).map((t) => t.playerName);
  assert.deepEqual([nombres(medio), nombres({ ...medio, id: '0' }), nombres(barato)], [['J0', 'J1'], ['J1', 'J2'], []]);

  const deVerano = clausulazos(12, 40, { valor: 0.6e6, impulso: 0.1 }).map((x) => ({ ...x, ts: x.ts - 180 * DIA }));
  const dos = modeloDeRiesgo([...suyos, ...deVerano], EXPUESTOS);
  assert.deepEqual([dos.vistos, dos.recientes], [24, 12]);
  assert.ok(dos.alMes(medio) > 2 * dos.alMes(barato));
});

test('subidas de cláusula: hasta ×4 y al precio de Mister', () => {
  assert.deepEqual(subidas(j('Mbappé')), [
    { tramos: 1, nueva: 109200000, coste: 6240000 }, { tramos: 2, nueva: 124800000, coste: 12480000 },
  ]);
  assert.equal(subirPorEncimaDe(j('Mbappé'), 130e6), null);
});

test('plan de protección: solo quien está al alcance, y sin pasarse del saldo', () => {
  const dolor = new Map(PLANTILLA.map((x) => [x.id, x.avg / 2]));
  const riesgoDe = ({ impulso, parte }) => (impulso > 0.05 ? 0.4 : 0.05) * parte;
  const caso = { plantilla: PLANTILLA, rivales: [40e6, 22e6], riesgoDe, dolor, impulsoDe: () => 0.15 };
  const l = exposicion(caso);
  const de = (id) => l.find((x) => x.id === id);
  assert.ok(!de('Mbappé')); // 93,6 M: no llega nadie
  assert.deepEqual([de('Grimaldo').llegan, de('G. Martín').llegan], [1, 2]);
  // Subirla solo sirve si dejan de llegar: 27,8 y 34,7 M aún las paga uno; 41,7 M, ninguno.
  assert.deepEqual([de('G. Martín').riesgo, de('G. Martín').propuesta.tramos, de('G. Martín').propuesta.riesgo], [0.4, 3, 0]);
  assert.equal(exposicion({ ...caso, plantilla: PLANTILLA.map((x) => ({ ...x, blindaje: Date.now() + 1e6 })) }).length, 0);
  assert.equal(exposicion({ ...caso, rivales: [] }).length, 0);

  for (const saldo of [0, 3e6, 8e6, 100e6]) {
    const s = seleccionInicial(l, saldo);
    const coste = l.filter((x) => s.has(x.id)).reduce((a, x) => a + x.propuesta.coste, 0);
    assert.ok(coste <= saldo && s.size <= 3, `saldo ${saldo}: ${coste}`);
  }
  assert.ok(seleccionInicial(l, 100e6).size > 0);
  assert.equal(seleccionInicial(l, -5e6).size, 0);
  // Si hay poco riesgo, o no se notaría en el once, no se propone gastar.
  assert.equal(seleccionInicial(exposicion({ ...caso, impulsoDe: () => 0 }), 100e6).size, 0);
  assert.equal(seleccionInicial(exposicion({ ...caso, dolor: new Map() }), 100e6).size, 0);
  // Tampoco si ni al máximo dejarían de llegar.
  const ricos = exposicion({ ...caso, rivales: [900e6, 900e6] });
  assert.ok(ricos.every((x) => x.propuesta === null) && ricos.some((x) => x.opciones.length));
  assert.equal(seleccionInicial(ricos, 100e6).size, 0);
});

test('cifras distintas: alineadas por la derecha, con el sentido del cambio', () => {
  const partes = (de, a) => cifrasDistintas(euros(de), euros(a)).partes;
  assert.deepEqual(partes(1200, 1350), [{ texto: '1.' }, { texto: '3', antes: '2' }, { texto: '5', antes: '0' }, { texto: '0 €' }]);
  // Con una cifra más, las de siempre siguen en su sitio.
  assert.deepEqual(partes(200, 1200), [{ texto: '1', antes: '' }, { texto: '.', antes: '' }, { texto: '200 €' }]);
  assert.equal(cifrasDistintas(euros(-500), euros(-200)).sube, true);
  assert.equal(cifrasDistintas(euros(100), euros(-900)).sube, false);
  assert.equal(partes(null, 5), null);
  assert.equal(partes(5, Infinity), null);
  assert.equal(partes(1350, 1200).map((p) => p.texto).join(''), euros(1200));
});

test('fichaje: pujando, por cláusula o de otro mánager, pero no una venta a Mister', () => {
  const t = (fromName, toName, esClausula = false) => ({ fromName, toName, esClausula });
  const casos = [t('Mister', 'Ana'), t('Luis', 'Ana', true), t('Luis', 'Ana'), t('Ana', 'Mister'), t('Ana', null)];
  assert.deepEqual(casos.map(esFichaje), [true, true, true, false, false]);
  assert.deepEqual(casos.map(esFichajeLibre), [true, false, false, false, false]);
});

test('ofertas: aceptar o esperar', () => {
  const de = (oferta, hoy, semana) => { const c = aconsejarOferta({ oferta, valor: 10e6, hoy, semana }); return [c.acepta, c.motivo, c.extra]; };
  // Sube: en una semana valdría más de lo que dan, salvo que den aún más.
  assert.deepEqual(de(9.8e6, 1, 5.4), [false, 'semana', 740000]);
  assert.deepEqual(de(10.5e6, 0.5, 2.4), [true, 'bien', -260000]);
  // Baja: la oferta por encima de su valor se coge; la mala espera a la siguiente.
  assert.deepEqual(de(10.2e6, -1, -6.4), [true, 'baja', -300000]);
  assert.deepEqual(de(9.5e6, -1, -6.4), [false, 'proxima', 400000]);
  // Por medio punto no se espera, y si no hay previsión se compara con su valor.
  assert.deepEqual(de(9.96e6, 0, 0.1), [true, 'bien', 50000]);
  assert.deepEqual(de(9.6e6, null, null), [false, 'proxima', 400000]);
  assert.equal(aconsejarOferta({ oferta: 5e6, valor: null }), null);
  assert.equal(aconsejarOferta({ oferta: null, valor: 5e6 }), null);
});
