import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

/* Lo mínimo del navegador que usa el núcleo. */
const caja = new Map();
globalThis.localStorage = {
  getItem: (k) => caja.get(k) ?? null, setItem: (k, v) => caja.set(k, String(v)), removeItem: (k) => caja.delete(k),
};
globalThis.location = new URL('https://mister.mundodeportivo.com/team');
const pedidas = [];
let responder = () => ({ data: {} });
globalThis.window = {
  $: { ajax: (o) => { pedidas.push(o); setTimeout(() => o.success(responder(o))); } },
};

const { estado, margen, miPuja, ajustes } = await import('../src/nucleo/estado.js');
const { guardarJugador, guardarPlantilla, guardarSesion, procesar } = await import('../src/nucleo/ingesta.js');
const { cargar, crearCopia, elegirLiga, guardarAhora, importar } = await import('../src/nucleo/almacen.js');
const { bajaDe, rivalDe, valorDe } = await import('../src/nucleo/consultas.js');
const { dejarDeEscuchar, escuchar, pedir } = await import('../src/nucleo/red.js');

beforeEach(() => {
  caja.clear();
  pedidas.length = 0;
  estado.jugadores.clear();
  Object.assign(estado, { saldos: {}, historial: {}, transacciones: {}, jornada: null, saldo: { actual: null, futuro: null, pujaMax: null } });
  Object.assign(estado.yo, { id: null, valorEquipo: null, plantilla: [] });
  Object.assign(estado.liga, { id: null, nombre: null, codigoDeuda: null, limiteVentas: null, cierreHoras: null });
  ajustes.margen = 'auto';
});

test('solo se pueden pedir rutas de lectura', async () => {
  for (const r of ['action/change', 'player/bid', 'market/sell', 'sw/admin', '../action/change', 'player-community-info/../x']) {
    await assert.rejects(pedir(r, {}), /no permitida/, r);
  }
  assert.equal(pedidas.length, 0);
  await pedir('player-community-info', { id_player: 7 });
  assert.equal(pedidas[0].url, '/ajax/player-community-info');
});

test('lee la ficha de un jugador', () => {
  procesar('/ajax/player-community-info', 200, { data: { player: {
    id: 9, name: 'K. Mbappé', position: 4, value: 25359000, previousValue: 25300000, owner: { id: 12, name: 'Ana' },
    clause: { floor: 31200000, multiplier: 3, value: 93600000 }, transfer: { price: 31200000 }, market: null, injury: 0,
  } } });
  const j = estado.jugadores.get('9');
  assert.deepEqual([j.value, j.clause.value, j.dueno, j.compra, j.enVenta], [25359000, 93600000, { id: '12', nombre: 'Ana' }, 31200000, false]);
  assert.equal(estado.historial['9'].s.length, 2);
});

test('la lista de la liga no borra el detalle de una cláusula que no ha cambiado', () => {
  guardarJugador({ id: 9, name: 'X', value: 10e6, clause: { floor: 20e6, multiplier: 1.5, value: 30e6 } });
  guardarJugador({ id: 9, clause: 30e6, id_uc: 5, uc_name: 'Ana' });
  assert.equal(estado.jugadores.get('9').clause.floor, 20e6);
  guardarJugador({ id: 9, clause: 40e6 });
  assert.deepEqual(estado.jugadores.get('9').clause, { value: 40e6 });
});

test('la plantilla propia encoge al vender, y la de otro no se toma por propia', () => {
  estado.yo.id = '1';
  guardarPlantilla([1, 2, 3]);
  const equipo = (id, ids) => procesar('/ajax/sw/users', 200, { data: { id, value: 5e6, team_now: ids.map((x) => ({ id: x, name: 'J' + x, value: 1e6 })) } });
  equipo(1, [1, 2]);
  assert.deepEqual(estado.yo.plantilla, ['1', '2']);
  equipo(2, [7, 8, 9]);
  assert.deepEqual(estado.yo.plantilla, ['1', '2']);
});

test('saldos, margen de la liga y puja máxima', () => {
  estado.yo.id = '1';
  procesar('/ajax/sw/users-balances', 200, { data: { balances: [
    { id: 1, name: 'Yo', balance: 11927417, value: 161820000, maxDebt: 52382417 }, { id: 2, name: 'Otro', balance: -5, value: 1, maxDebt: 0 },
  ] } });
  assert.deepEqual(miPuja(), { valor: 52382417, estimada: false });
  assert.equal(estado.saldos['2'].saldo, -5);
  estado.saldo.pujaMax = null;
  assert.equal(margen(), 0.25);
  assert.equal(miPuja().valor, 52382417);
  ajustes.margen = '0';
  assert.equal(miPuja().valor, 11927417, 'el 0 % es 0 %, no 100 %');
});

test('una copia vieja no pisa lo que se acaba de leer', () => {
  guardarJugador({ id: 9, name: 'X', value: 10e6, clause: { floor: 10e6, multiplier: 1.5, value: 15e6 } });
  importar({ format: 2, generatedAt: '2026-10-20T13:17:50Z', players: {
    9: { name: 'X', value: 6e6, clause: { value: 9e6 } }, 10: { name: 'Y', value: 3e6, position: 2 },
  }, rivalBalances: { 2: { name: 'Ana', saldo: 5, maxBid: 9 } } });
  assert.equal(estado.jugadores.get('9').value, 10e6);
  assert.equal(estado.jugadores.get('9').clause.value, 15e6);
  assert.equal(estado.jugadores.get('10').value, 3e6);
  assert.deepEqual([estado.saldos['2'].nombre, estado.saldos['2'].pujaMax], ['Ana', 9]);
  assert.throws(() => importar({ hola: 1 }), /no es una copia/);
});

test('los clausulazos de 0.x, guardados aparte y sin marca, no se repiten', () => {
  const t = { ts: 1, playerId: '9', price: 5, fromName: 'A', toName: 'B' };
  importar({ format: 2, players: {}, transfers: { x: { ...t, esClausula: true } }, clauses: { x: t } });
  assert.equal(Object.keys(estado.transacciones).length, 1);
});

test('guardar, cargar e importar la propia copia no pierde ni duplica nada', () => {
  guardarJugador({ id: 9, name: 'X', value: 10e6, clause: { floor: 10e6, multiplier: 1.5, value: 15e6 } });
  estado.transacciones = { a: { ts: 1, playerId: '9', price: 5, fromName: 'A', toName: 'B' } };
  guardarPlantilla([9]);
  guardarAhora();
  const copia = JSON.parse(JSON.stringify(crearCopia()));
  estado.jugadores.clear();
  estado.yo.plantilla = [];
  cargar();
  importar(copia);
  assert.equal(valorDe(estado.jugadores.get('9'), null), 10e6);
  assert.deepEqual(estado.yo.plantilla, ['9']);
  assert.equal(Object.keys(estado.transacciones).length, 1);
});

test('la próxima jornada es la primera que no ha empezado', () => {
  const s = Math.floor(Date.now() / 1000);
  procesar('/ajax/sw/competition', 200, { data: { games: { 18: [{ date: { ts: s - 99 } }], 19: [{ date: { ts: s + 900 } }, { date: { ts: s + 500 } }], 20: [{ date: { ts: s + 9999 } }] } } });
  assert.deepEqual(estado.jornada, { numero: 19, inicio: (s + 500) * 1000 });
});

/* ---- Respuestas con la forma exacta de la web (diciembre de 2026) ---- */
test('la ficha real: market sin id no es estar en venta, y la baja dice cuál es', () => {
  const ficha = (id, mas) => procesar('ajax/sw/players', 200, { data: { id, player: {
    id, name: 'J' + id, value: 9213000, previousValue: 9113000, owner: { id: 1, name: 'Yo' }, injury: [], status: null,
    clause: { floor: 9213000, multiplier: 2, value: 18426000, shield: 0 }, market: { id: null, isPublic: null, loanable: null, price: 9213000 }, ...mas,
  } } });
  ficha(1, {});
  ficha(2, { market: { id: 20252912002, isPublic: 1, loanable: 0, price: 2700000 }, status: 'doubt', injury: { category: 'doubt', description: 'Bíceps femoral', duration: 'Duda esta jornada' } });
  ficha(3, { status: 'five', injury: { category: 'five', description: 'Acumulación de tarjetas', duration: 'Baja esta jornada' } });
  const j = (id) => estado.jugadores.get(String(id));
  assert.deepEqual([j(1).enVenta, j(2).enVenta], [false, true]);
  assert.equal(bajaDe(j(1), null), null);
  assert.deepEqual([bajaDe(j(2), null).texto, bajaDe(j(2), null).detalle], ['Duda', 'Bíceps femoral · Duda esta jornada']);
  assert.equal(bajaDe(j(3), null).texto, 'Sancionado');
});

test('la lista real da valor de ayer, estado, dueño y rival de toda la liga', () => {
  estado.jornada = { numero: 18, inicio: Date.now() + 1e6 };
  procesar('/ajax/sw/players', 200, { data: { players: [
    { id: 5, name: 'Libre', value: 20643000, prev_value: 20615000, clause: 20643000, id_uc: null, uc_name: null, status: null, id_team: 3, is_mine: 0, shield: 0, match_info: { is_home: false, rival_team_id: 8 } },
    { id: 6, name: 'Mío', value: 1e6, prev_value: 1e6, clause: 2e6, id_uc: 77, uc_name: 'Yo', status: 'injury', id_team: 3, is_mine: 1, shield: 0 },
  ] } });
  const libre = estado.jugadores.get('5');
  assert.equal(libre.dueno, null);
  assert.deepEqual(estado.historial['5'].s.map((x) => x[1]), [20615000, 20643000]);
  const r = rivalDe(libre, null);
  assert.deepEqual([r.codigo, r.local], ['ESP', false]);
  estado.jornada = { numero: 19, inicio: Date.now() + 1e6 };
  assert.equal(rivalDe(libre, null), null, 'el rival de la jornada pasada no vale');
  assert.equal(estado.yo.id, '77');
  assert.equal(bajaDe(estado.jugadores.get('6'), null).texto, 'Lesionado');
});

test('escucha las rutas relativas que usa la web, y no las plantillas', async () => {
  class Xhr {
    open() {}
    send() { this.oir(); }
    addEventListener(_, f) { this.oir = f; }
    getResponseHeader() { return 'application/json'; }
  }
  Object.assign(globalThis.window, { XMLHttpRequest: Xhr, history: {}, addEventListener() {}, removeEventListener() {} });
  globalThis.XMLHttpRequest = Xhr;
  escuchar();
  const llega = (url, data) => { const x = new Xhr(); x.status = 200; x.responseText = JSON.stringify({ data }); x.oir = () => {}; x.open('POST', url); x.send(''); };
  const progresion = { gameweeks: ['J17', 'J23'], users: [{ user: { id_uc: 1 }, progression: { 17: 1, 23: 1 } }] };
  estado.progresion = null;
  llega('views/ajax/progression.twig', { progression: progresion });
  assert.equal(estado.progresion, null);
  llega('ajax/sw/progression', { progression: progresion });
  assert.deepEqual(estado.progresion, progresion);
  dejarDeEscuchar();
});

test('cada liga guarda lo suyo y no acepta la copia de otra', () => {
  const entrar = (id, yo) => {
    estado.jugadores.clear();
    Object.assign(estado, { saldos: {}, transacciones: {} });
    Object.assign(estado.liga, { id: null, nombre: null });
    elegirLiga(id);
    cargar();
    guardarSesion({ id_uc: yo, id_community: id, uc_name: 'Yo', communities: { a: { id, name: 'Liga ' + id, id_uc: yo, max_debt: 4 } } });
  };
  entrar(10, 1);
  guardarPlantilla([1, 2]);
  guardarAhora();
  const copia = { ...crearCopia() };
  assert.equal(margen(), 0.25);
  entrar(20, 9);
  assert.deepEqual([estado.yo.id, estado.yo.plantilla, estado.liga.nombre], ['9', [], 'Liga 20']);
  assert.throws(() => importar(copia), /otra liga/);
  guardarPlantilla([5]);
  guardarAhora();
  entrar(10, 1);
  assert.deepEqual(estado.yo.plantilla, ['1', '2']);
  elegirLiga(10);
});

test('una copia más nueva puede dejar libre a un jugador; una vieja no le devuelve dueño', () => {
  estado.jugadores.set('9', { id: '9', name: 'X', dueno: { id: '1' }, visto: 1000 });
  importar({ format: 3, generatedAt: new Date(5000).toISOString(), players: { 9: { name: 'X', dueno: null, visto: 5000 } } });
  assert.equal(estado.jugadores.get('9').dueno, null);
  importar({ format: 3, generatedAt: new Date(2000).toISOString(), players: { 9: { name: 'X', dueno: { id: '1' }, visto: 2000 } } });
  assert.equal(estado.jugadores.get('9').dueno, null);
});
