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

/** Filas de la pantalla del mercado: lo que se encuentra al leer su HTML. */
let filasDelMercado = [];
globalThis.DOMParser = class { parseFromString() { return { querySelectorAll: () => filasDelMercado }; } };
const filaDeMercado = ({ id, precio, dueno = '0', fin, puja }) => ({
  getAttribute: (k) => ({ 'data-price': String(precio), 'data-owner': dueno, 'data-ends': String(fin / 1000) })[k] ?? null,
  querySelector: (s) => (s === '[data-id_player]' ? { getAttribute: () => id } : /btn--accent/.test(s) && puja ? { textContent: puja } : null),
});

const { estado, margen, miPuja, ajustes } = await import('../src/nucleo/estado.js');
const { guardarJugador, guardarPlantilla, guardarSesion, procesar } = await import('../src/nucleo/ingesta.js');
const { cargar, crearCopia, elegirLiga, guardarAhora, importar } = await import('../src/nucleo/almacen.js');
const { bajaDe, beneficioDe, blindajeSabido, cambiosDeLiga, cambiosPropios, compraPropia, costeDeClausula, esFavorito, fichajesParaPuntuar, fichasPendientes, loQueSuma, misFavoritos, misPujas, movimientoDe, planesDeHoy, pujaPara, pujaPropia, rivalDe, salidaDe, sobreprecioDe, sumaDe, valorAlMoverse, valorDe } = await import('../src/nucleo/consultas.js');
const { actualizar, dejarDeEscuchar, escuchar, pedir, pedirMercado, tarea } = await import('../src/nucleo/red.js');
const { enMercado, guardarMercado } = await import('../src/nucleo/mercado.js');
const { antesDeLeer, marcarVistas, novedades, porVer, trasLeer } = await import('../src/nucleo/novedades.js');
const { actualizarSiToca, tocaActualizar, ultimoMercado } = await import('../src/nucleo/automatico.js');
const { lecturas } = await import('../src/nucleo/almacen.js');
const { fechaLocal } = await import('../src/dominio/texto.js');
const { CONFIG } = await import('../src/config.js');

beforeEach(() => {
  caja.clear();
  pedidas.length = 0;
  filasDelMercado = [];
  estado.jugadores.clear();
  Object.assign(estado, { saldos: {}, historial: {}, transacciones: {}, jornada: null, saldo: { actual: null, futuro: null, pujaMax: null } });
  estado.novedades = { base: null, previa: null, pujas: {}, vistas: 0, firma: '' };
  estado.clasificacion = {};
  Object.assign(estado.yo, { id: null, valorEquipo: null, plantilla: [] });
  Object.assign(estado.liga, { id: null, nombre: null, codigoDeuda: null, limiteVentas: null, cierreHoras: null });
  ajustes.margen = 'auto';
  ajustes.intocables = [];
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
  assert.deepEqual(estado.jornada, { numero: 19, inicio: (s + 500) * 1000, partidos: [] });
});

/** Un partido: [equipo en casa, equipo fuera], y dentro de cuántos días. */
const partido = ([id_home, id_away], dias) => ({ id_home, id_away, date: { ts: Math.floor(Date.now() / 1000 + dias * 86400) } });
test('el calendario: cinco jornadas, y un partido adelantado o aplazado no cambia cuándo empieza la suya', () => {
  const jornada = (dias, mas = {}) => [[1, 2], [3, 4], [5, 6]].map((p, i) => partido(p, mas[i] ?? dias + i));
  procesar('ajax/sw/competition', 200, { data: { games: {
    17: jornada(-9, { 2: 12 }), 18: jornada(2, { 0: -20 }), 19: jornada(9), 20: jornada(16), 21: jornada(23), 22: jornada(30), 23: jornada(37),
  } } });
  const { numero, inicio, partidos } = estado.jornada;
  assert.equal(numero, 18, 'la 17 ya se jugó, aunque le quede uno aplazado');
  assert.equal(Math.round((inicio - Date.now()) / 864e5), 3, 'el que se adelantó no cuenta');
  assert.equal(partidos.length, 2 + 3 * 4, 'el que ya se ha jugado, tampoco');
  assert.deepEqual(partidos[0], [3, 4]);
});

test('los puntos cuentan los cinco próximos rivales, y sin calendario son normales', () => {
  estado.yo.id = '1';
  estado.clasificacion = { barcelona: { pos: 1, jugados: 17 }, levante: { pos: 18, jugados: 17 } };
  const plantilla = [1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4].map((position, i) => ({ id: 100 + i, name: 'Mio ' + i, position, value: 5e6, points: 68, avg: 4, id_uc: 1, team_id: 14 }));
  plantilla.forEach((p) => guardarJugador(p));
  guardarPlantilla(plantilla.map((p) => p.id));
  guardarJugador({ id: 9, name: 'Nuevo', position: 2, value: 10e6, points: 136, avg: 8, id_uc: 2, uc_name: 'Ana', team_id: 11, clause: 15e6 });
  estado.jugadores.get('9').teamId = 1; // Athletic
  const suma = () => { estado.version++; return loQueSuma(estado.jugadores.get('9'))?.suma ?? 0; };
  const normal = suma();
  const contra = (rival, casa) => { estado.jornada = { numero: 18, inicio: Date.now() + 1e6, partidos: Array.from({ length: 5 }, () => (casa ? [1, rival] : [rival, 1])) }; return suma(); };
  assert.ok(normal > 1);
  assert.equal(contra(3, false), 0, 'con cinco partidos contra el primero no mejora a los tuyos');
  assert.ok(contra(12, true) > normal, 'y en casa contra los de abajo');
  estado.jornada = { numero: 18, inicio: Date.now() + 1e6 };
  assert.equal(suma(), normal, 'el calendario que guardaba la 1.1 no trae los partidos');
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
  const llega = (url, json, cuerpo = '') => { const x = new Xhr(); x.status = 200; x.responseText = JSON.stringify(json); x.oir = () => {}; x.open('POST', url); x.send(cuerpo); };
  const progresion = { gameweeks: ['J17', 'J23'], users: [{ user: { id_uc: 1 }, progression: { 17: 1, 23: 1 } }] };
  estado.progresion = null;
  llega('views/ajax/progression.twig', { data: { progression: progresion } });
  assert.equal(estado.progresion, null);
  llega('ajax/sw/progression', { data: { progression: progresion } });
  assert.deepEqual(estado.progresion, progresion);
  // La estrella de favoritos: la de un jugador, no la de un equipo con el mismo número, y solo si Mister la acepta.
  guardarJugador({ id: 9, name: 'X', fav: 0 });
  const estrella = (cuerpo, json) => { llega('ajax/favorite', json, cuerpo); return estado.jugadores.get('9').favorito; };
  assert.equal(estrella('id=9&action=add&type=team', { status: 'ok', action: 'add' }), false);
  assert.equal(estrella('id=9&action=add&type=player', { status: 'error' }), false);
  assert.equal(estrella('id=9&action=add&type=player', { status: 'ok', action: 'add' }), true);
  assert.equal(estrella('type=player&action=remove&id=9', { status: 'ok', action: 'remove' }), false);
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
  // Al volver se sabe quién eres antes de que la página lo diga.
  elegirLiga(10);
  cargar();
  assert.deepEqual([estado.yo.id, estado.yo.plantilla], ['1', ['1', '2']]);
  elegirLiga(10);
});

test('una copia más nueva puede dejar libre a un jugador; una vieja no le devuelve dueño', () => {
  estado.jugadores.set('9', { id: '9', name: 'X', dueno: { id: '1' }, visto: 1000 });
  importar({ format: 3, generatedAt: new Date(5000).toISOString(), players: { 9: { name: 'X', dueno: null, visto: 5000 } } });
  assert.equal(estado.jugadores.get('9').dueno, null);
  importar({ format: 3, generatedAt: new Date(2000).toISOString(), players: { 9: { name: 'X', dueno: { id: '1' }, visto: 2000 } } });
  assert.equal(estado.jugadores.get('9').dueno, null);
});

test('cambios de valor de los tuyos: del que más sube al que más baja, y al final los que no se saben', () => {
  const dia = (n) => fechaLocal(Date.now() - n * 864e5);
  const pon = (id, value, serie) => {
    estado.jugadores.set(id, { id, name: 'J' + id, position: 3, value, valorVisto: Date.now() });
    estado.historial[id] = { n: 'J' + id, s: serie.map(([n, v]) => [dia(n), v]) };
  };
  pon('1', 5e6, [[7, 6e6], [1, 4.9e6], [0, 5e6]]);
  pon('2', 9e6, [[7, 8e6], [1, 9.2e6], [0, 9e6]]);
  pon('3', 2e6, [[0, 2e6]]);
  pon('4', 3e6, [[7, 3e6], [1, 2.5e6], [0, 3e6]]);
  pon('5', 1e6, [[7, 1e6], [1, 1e6], [0, 9e6]]); // de otro
  estado.yo.plantilla = ['3', '2', '1', '4'];
  const ver = (dias) => cambiosPropios(dias).map((x) => [x.jugador.id, x.cambio && Math.round(x.cambio.cambio / 1000)]);
  assert.deepEqual(ver(1), [['4', 500], ['1', 100], ['2', -200], ['3', null]]);
  assert.deepEqual(ver(7), [['2', 1000], ['4', 0], ['1', -1000], ['3', null]]);
});

test('cambio de valor de cada plantilla: suma los jugadores de hoy y dice de cuántos se sabe', () => {
  const dia = (n) => fechaLocal(Date.now() - n * 864e5);
  const pon = (id, dueno, value, serie) => {
    estado.jugadores.set(id, { id, name: 'J' + id, position: 3, value, valorVisto: Date.now(), dueno: dueno && { id: dueno } });
    estado.historial[id] = { n: 'J' + id, s: [...serie, [0, value]].map(([n, v]) => [dia(n), v]) };
  };
  estado.yo.id = '1';
  estado.yo.plantilla = ['10', '11'];
  estado.saldos = { 1: { nombre: 'Yo' }, 2: { nombre: 'Ana' }, 3: { nombre: 'Leo' } };
  pon('10', '1', 5e6, [[7, 4e6], [1, 4.9e6]]);
  pon('11', null, 5e6, [[7, 5e6], [1, 5e6]]); // recién comprado: aún no figura como tuyo
  pon('12', '1', 9e6, [[1, 1e6]]); // ya vendido
  pon('20', '2', 8e6, [[1, 7.5e6]]);
  pon('21', '2', 2e6, [[7, 1e6], [1, 1.9e6]]);
  pon('30', '3', 1e6, []);
  pon('40', null, 9e6, [[1, 1e6]]); // libre
  const ver = (dias) => cambiosDeLiga(dias).map((x) => [x.nombre, x.valor / 1e6, `${x.sabidos}/${x.jugadores}`, x.cambio && Math.round(x.cambio.cambio / 1000)]);
  assert.deepEqual(ver(1), [['Ana', 10, '2/2', 600], ['Yo', 10, '2/2', 100], ['Leo', 1, '0/1', null]]);
  assert.deepEqual(ver(7), [['Yo', 10, '2/2', 1000], ['Ana', 10, '1/2', 1000], ['Leo', 1, '0/1', null]]);
  assert.ok(Math.abs(cambiosDeLiga(1)[0].cambio.pct - (0.6 / 9.4) * 100) < 1e-9);
  assert.equal(cambiosDeLiga(1)[1].mio, true);
});

test('actualización automática: cuándo toca', () => {
  const a = (h, m = 0, dia = 10) => new Date(2026, 11, dia, h, m).getTime();
  const toca = (ahora, completa, intento = completa) => tocaActualizar({ ahora, completa, intento });
  assert.equal(ultimoMercado(a(12)), a(5, 20));
  assert.equal(ultimoMercado(a(3)), a(5, 20, 9));
  assert.equal(toca(a(12), undefined), true); // nunca se ha leído
  assert.equal(toca(a(12), a(10)), false);
  assert.equal(toca(a(18), a(10)), true); // más de seis horas
  assert.equal(toca(a(7), a(3)), true); // ha cambiado el mercado por medio
  assert.equal(toca(a(4), a(1)), false);
  assert.equal(toca(a(18), a(10), a(17, 30)), false); // falló hace media hora: no insiste
  assert.equal(toca(a(19), a(10), a(17, 30)), true);
});

test('una lectura a medias no cuenta como completa', async () => {
  const pausa = CONFIG.pausaMs;
  CONFIG.pausaMs = 0;
  const ajax = window.$.ajax;
  try {
    window.$.ajax = (o) => setTimeout(() => o.error({ status: 500 }));
    await actualizar();
    assert.equal(tarea.activa, false);
    assert.match(tarea.error, /500/);
    assert.ok(lecturas().intento > 0);
    assert.equal(lecturas().completa, undefined);
    window.$.ajax = ajax;
    await actualizar();
    assert.ok(lecturas().completa > 0);
    assert.equal(tarea.error, null);
  } finally {
    window.$.ajax = ajax;
    CONFIG.pausaMs = pausa;
  }
});

test('una consulta que falla se repite una vez; sin la lista entera, la lectura no es completa', async () => {
  const { ajax } = window.$;
  const pausa = CONFIG.pausaMs;
  CONFIG.pausaMs = 0;
  // Dos páginas: la primera, llena.
  const lista = (n) => ({ data: { players: Array.from({ length: n ? 3 : 50 }, (_, i) => ({ id: n + i + 1, name: 'J' + (n + i + 1), value: 1e6, id_uc: 9, uc_name: 'Ana' })) } });
  let fallos;
  window.$.ajax = (o) => {
    pedidas.push(o);
    if (o.data?.offset === 50 && fallos-- > 0) return setTimeout(() => o.error({ status: 500 }));
    const json = o.data?.offset == null || o.data.filters.stealable ? { data: {} } : lista(o.data.offset);
    procesar(o.url, 200, json, { metodo: 'POST' });
    return setTimeout(() => o.success(json));
  };
  const segunda = () => pedidas.filter((o) => o.data?.offset === 50).length;
  try {
    estado.yo.id = '1';
    fallos = 2;
    await actualizar();
    assert.deepEqual([segunda(), lecturas().completa, estado.novedades.previa], [2, undefined, null]);
    assert.equal(tarea.error, 'Mister ha respondido 500');
    fallos = 1;
    await actualizar();
    assert.deepEqual([segunda(), tarea.error, estado.jugadores.size], [4, null, 53]);
    assert.ok(lecturas().completa > 0);
    assert.equal(Object.keys(estado.novedades.previa.j).length, 53);
  } finally {
    window.$.ajax = ajax;
    CONFIG.pausaMs = pausa;
  }
});

test('la puja que ya tienes por un jugador no se cuenta dos veces', () => {
  Object.assign(estado.saldo, { actual: 28e6, futuro: 6e6, pujaMax: 47e6 });
  const conPuja = { id: 42, name: 'X', value: 11e6, bid: { isActive: 1, amount: 11_100_000 } };
  guardarJugador(conPuja);
  assert.equal(pujaPropia(estado.jugadores.get('42')), 11_100_000);
  guardarJugador({ id: 42, bid: { isActive: 0, amount: null } });
  assert.equal(pujaPropia(estado.jugadores.get('42')), 0);
  // Leída antes de resolverse: ya no queda nada comprometido.
  guardarJugador(conPuja);
  estado.saldo.futuro = 28e6;
  assert.equal(pujaPropia(estado.jugadores.get('42')), 0);
});

test('cada actualización valora unos cuantos traspasos antiguos y no los vuelve a pedir', async () => {
  const pausa = CONFIG.pausaMs;
  CONFIG.pausaMs = 0;
  const cuando = Date.parse('2026-08-10T12:00:00');
  for (let i = 1; i <= CONFIG.fichasPorLectura + 3; i++) {
    estado.transacciones[i] = { playerId: String(i), playerName: 'J' + i, price: 3e6, esClausula: true, fromName: 'Ana', toName: 'Leo', ts: cuando + i };
  }
  responder = (o) => {
    const { id } = o.data || {};
    if (!id) return { data: {} };
    const json = { data: {
      player: { id, name: 'J' + id, value: 2e6 },
      owners: { 0: { date: '11 ago 2026', from: 'Ana', to: 'Leo', price: 3e6, type: 'clause' } },
      values_chart: { points: [{ date: '8 ago 2026', value: 1.6e6 }, { date: '11 ago 2026', value: 2e6 }] },
    } };
    procesar(o.url, 200, json, { metodo: 'POST' });
    return json;
  };
  const fichas = () => pedidas.filter((o) => o.data?.id).length;
  await actualizar();
  assert.equal(fichas(), CONFIG.fichasPorLectura);
  const valorados = Object.values(estado.transacciones).filter((t) => t.valor);
  assert.deepEqual([valorados.length, valorados[0].valor, valorados[0].impulso, valorados[0].exacta], [CONFIG.fichasPorLectura, 2e6, 0.25, true]);
  await actualizar();
  assert.equal(fichas(), CONFIG.fichasPorLectura + 3);
  await actualizar();
  assert.equal(fichas(), CONFIG.fichasPorLectura + 3);
  assert.equal(Object.keys(estado.transacciones).length, CONFIG.fichasPorLectura + 3);
  CONFIG.pausaMs = pausa;
  responder = () => ({ data: {} });
});

test('se lee la ficha de quien cambia de dueño, y una sola vez', () => {
  const lista = (id, dueno) => guardarJugador({ id, name: 'J' + id, value: 1e6 * id, id_uc: dueno, uc_name: dueno && 'M' + dueno });
  const completa = (id) => guardarJugador({ id }, { values_chart: { points: [{ date: '1 ene 2026', value: 1e6 }] } });
  lista(1, 5); lista(2, 5); lista(3, null);
  assert.deepEqual(fichasPendientes(), ['2', '1']);
  completa(1); completa(2); completa(3);
  assert.deepEqual(fichasPendientes(), []);
  lista(1, 6); lista(2, null); lista(3, null);
  assert.deepEqual(fichasPendientes(), ['2', '1']); // cambia de mánager, y vendido a Mister
  completa(1); completa(2);
  assert.deepEqual(fichasPendientes(), []);
});

test('el mercado se lee de su pantalla: quien ya no sale deja de estar en venta', async () => {
  const fin = Math.ceil(Date.now() / 1000) * 1000 + 36e5;
  guardarJugador({ id: 1, name: 'Libre', value: 5e6 });
  guardarJugador({ id: 2, name: 'De otro', value: 8e6 });
  guardarJugador({ id: 3, name: 'Ya vendido', value: 3e6, market: { id: 9, price: 3e6 } });
  filasDelMercado = [filaDeMercado({ id: '1', precio: 4.9e6, fin, puja: '5.140.220' }), filaDeMercado({ id: '2', precio: 8e6, dueno: '77', fin })];
  await pedirMercado();
  const j = (id) => estado.jugadores.get(id);
  assert.deepEqual([pedidas[0].url, pedidas[0].type, pedidas[0].data], ['/market', 'POST', undefined]);
  assert.deepEqual([j('1').salida, j('1').cierre, j('1').puja], [4.9e6, fin, 5140220]);
  assert.deepEqual(['1', '2', '3'].map((id) => enMercado(j(id))), [true, true, false]);
  assert.equal(enMercado(j('1'), fin + 1), false);
  // Si llega otra página (la de entrar, por ejemplo), no se vacía lo que se sabía.
  filasDelMercado = [];
  assert.equal(guardarMercado(new DOMParser().parseFromString('')), 0);
  assert.equal(enMercado(j('1')), true);
});

test('a quién fichar hoy: los que se pueden conseguir, y a quién vender para pagarlos', () => {
  const fin = Math.ceil(Date.now() / 1000) * 1000 + 36e5;
  estado.yo.id = '1';
  // Un once de 4-3-3 y dos suplentes: el portero 20 y el defensa 21, los más baratos.
  const mios = [1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 4].map((position, i) => ({ id: i + 1, position, avg: 4 }));
  mios.push({ id: 20, position: 1, avg: 3, value: 7e6 }, { id: 21, position: 2, avg: 3, value: 6e6 });
  for (const j of mios) guardarJugador({ name: 'J' + j.id, value: 10e6, points: 60, id_uc: 1, ...j });
  guardarPlantilla(mios.map((j) => j.id));
  const de = (id, mas) => guardarJugador({ id, name: 'J' + id, position: 4, avg: 9, points: 135, value: 20e6, id_uc: 2, uc_name: 'Ana', clause: 30e6, ...mas });
  de(50); // cláusula
  de(51, { shield: '3 horas' });
  de(52, { status: 'injury' });
  de(53, { id_uc: null, clause: null }); // libre, en el mercado
  de(54, { id_uc: null, clause: null }); // libre, sin salir al mercado
  de(55, { clause: 90e6 }); // lo vende su dueño
  filasDelMercado = [filaDeMercado({ id: '53', precio: 20e6, fin }), filaDeMercado({ id: '55', precio: 20e6, dueno: '2', fin })];
  guardarMercado(new DOMParser().parseFromString(''));
  Object.assign(estado.saldo, { actual: 25e6, futuro: 25e6, pujaMax: 60e6 });
  estado.version++;
  const ver = () => Object.fromEntries(fichajesParaPuntuar().map((c) => [c.jugador.id, [c.via, c.precio, c.ventas?.map((j) => j.id)]]));
  const r = ver();
  assert.deepEqual(Object.keys(r).sort(), ['50', '53', '55']);
  assert.deepEqual([r[50], r[55]], [['clausula', 30e6, ['21']], ['oferta', 21e6, []]]);
  assert.deepEqual([r[53][0], r[53][1] > 20e6], ['mercado', true]);
  // Marcado como «no vender»: se propone a otro.
  ajustes.intocables = ['21'];
  assert.deepEqual(ver()[50][2], ['20']);
  // Con las cláusulas cerradas, solo los que están en venta.
  estado.jornada = { numero: 3, inicio: Date.now() + 36e5 };
  estado.version++;
  assert.deepEqual(Object.keys(ver()).sort(), ['53', '55']);
  assert.ok(sumaDe('55') > 0);
  // Mientras no se haya leído tu plantilla, ni eso: no hay once que mejorar.
  guardarPlantilla([]);
  estado.version++;
  assert.deepEqual([ver(), sumaDe('55')], [{}, null]);
});

test('novedades: desde la última vez que se vieron, aunque se cierre Mister entre medias', (t) => {
  let hora = Date.parse('2026-12-20T09:00:00');
  t.mock.method(Date, 'now', () => hora);
  Object.assign(estado.yo, { id: '1', plantilla: ['10'] });
  const de = (id, dueno, mas) => guardarJugador({ id, name: 'J' + id, value: 10e6, id_uc: dueno, uc_name: 'M' + dueno, clause: 15e6, ...mas });
  const leer = (horas, cambios = () => {}) => { hora += horas * 36e5; antesDeLeer(); cambios(); trasLeer(); };
  const tipos = () => { const n = novedades(); return [...n.tuyas, ...n.liga].map((x) => x.tipo + x.id); };

  assert.equal(novedades(), null);
  de(10, 1); de(20, 2); de(30, null); de(40, 2);
  leer(0);
  const primera = hora;
  assert.deepEqual([tipos(), porVer()], [[], false]);

  // Pujas después de la primera lectura; por la mañana se lo ha llevado otro.
  hora += 36e5;
  estado.jugadores.get('30').puja = 6e6;
  leer(20, () => { de(30, 2); estado.jugadores.get('30').puja = null; de(20, 2, { clause: 20e6 }); });
  assert.deepEqual([tipos(), porVer(), novedades().tuyas[0].puja], [['puja30', 'clausula20'], true, 6e6]);

  // Mientras no se vean, se acumulan.
  leer(10, () => de(40, 3));
  assert.deepEqual(tipos(), ['puja30', 'fichaje40', 'clausula20']);
  marcarVistas();
  assert.equal(porVer(), false);

  // Vistas hace poco: siguen ahí, y no avisan otra vez.
  leer(1);
  assert.deepEqual([tipos().length, porVer(), novedades().desde], [3, false, primera]);

  // Más tarde, y tras cerrar y volver a abrir, solo sale lo nuevo.
  const ultima = hora;
  guardarAhora();
  estado.novedades = { base: null, previa: null, pujas: {}, vistas: 0, firma: '' };
  cargar();
  leer(8, () => de(20, null));
  assert.deepEqual([tipos(), porVer(), novedades().desde, estado.novedades.pujas], [['venta20'], true, ultima, {}]);
});

test('novedades: lo pagado de más, el beneficio y el coste de las cláusulas', (t) => {
  const hora = Date.parse('2026-12-20T12:00:00');
  t.mock.method(Date, 'now', () => hora);
  Object.assign(estado.yo, { id: '1', plantilla: ['10'] });
  const puntos = [['17 dic 2026', 4e6], ['18 dic 2026', 5e6], ['19 dic 2026', 6e6]].map(([date, value]) => ({ date, value }));
  const mov = (date, from, to, price, type = 'market') => ({ date, from: 'M' + from, to: 'M' + to, id_uc_from: from, id_uc_to: to, price, type });
  const mister = (o) => ({ ...o, ...(o.id_uc_from ? {} : { from: 'Mister' }), ...(o.id_uc_to ? {} : { to: 'Mister' }) });
  const ficha = (id, dueno, clause, ...owners) => guardarJugador({ id, name: 'J' + id, value: 6e6, id_uc: dueno, uc_name: 'M' + dueno, clause }, { values_chart: { points: puntos }, owners: owners.map(mister) });

  // Lo tenía 2, lo vendió y lo ha fichado 3: el movimiento es de Mister, no de 2.
  ficha(20, 3, 9e6, mov('1 dic 2026', null, 2, 3e6), mov('18 dic 2026', 2, null, 5.1e6), mov('19 dic 2026', null, 3, 6e6));
  const desde = Date.parse('2026-12-18T00:00:00');
  const compra = movimientoDe('20', '3', desde);
  assert.equal(compra.fromName, 'Mister');
  assert.deepEqual(sobreprecioDe(compra), { valor: 5e6, extra: 1e6, pct: 20 });
  // La venta del día 18 se mira con el valor del 18, no con el del 17.
  assert.equal(valorAlMoverse(movimientoDe('20', undefined, desde)), 5e6);
  assert.equal(valorAlMoverse({ playerId: '999', ts: hora, toName: 'Mister' }), null);
  assert.equal(Math.round(beneficioDe(movimientoDe('20', undefined, desde)).total), 2.1e6);

  // Comprado por 8 M, más de lo que vale: la cláusula va sobre los 8 M.
  ficha(30, 2, 20e6, mov('10 dic 2026', null, 2, 8e6));
  const n = { tipo: 'clausula', id: '30', de: '2', antes: 12e6, ahora: 20e6, valores: [6e6, 6e6] };
  assert.deepEqual(costeDeClausula(n), { coste: 3.2e6 });
  // De quien no se ha leído la historia no se inventa.
  guardarJugador({ id: 40, name: 'J40', value: 6e6, id_uc: '2', uc_name: 'M2', clause: 12e6 });
  assert.equal(costeDeClausula({ ...n, id: '40', antes: 9e6, ahora: 12e6 }), null);
});

test('tu compra: la última, la inicial y la que aún no se sabe', () => {
  Object.assign(estado.yo, { id: '1', nombre: 'Yo', plantilla: ['80', '81', '82'] });
  const de = (id, mas) => { guardarJugador({ id, name: 'J' + id, value: 6e6, id_uc: '1', uc_name: 'Yo' }); Object.assign(estado.jugadores.get(String(id)), mas); return estado.jugadores.get(String(id)); };
  const t = (dia, precio, mas) => ({ ts: Date.parse(`2026-12-${dia}T12:00:00`), playerId: '80', price: precio, fromName: 'Mister', toName: 'Yo', toId: '1', ...mas });
  // La de su dueño anterior no cuenta, aunque Mister aún diga esa.
  const j = de(80, { compra: 9e6, historia: '2' });
  assert.equal(compraPropia(j), null);
  estado.transacciones = { a: t('01', 4e6), b: t('20', 5e6), c: t('10', 9e6, { toName: 'Ana', toId: '2' }) };
  assert.deepEqual(compraPropia(j), { precio: 5e6, ts: t('20').ts, cambio: 1e6, pct: 20 });
  assert.deepEqual(compraPropia(de(81, { historia: '1' })), { precio: null });
  assert.equal(compraPropia(de(82, {})), null);
  estado.yo.plantilla = [];
  assert.equal(compraPropia(j), null);
});

test('de una venta sin su compra se lee la ficha, una sola vez', () => {
  guardarJugador({ id: 70, name: 'J70', value: 5e6, id_uc: null });
  const venta = { ts: Date.now(), playerId: '70', playerName: 'J70', price: 5e6, fromName: 'Ana', toName: 'Mister' };
  estado.transacciones = { v: venta };
  assert.deepEqual(fichasPendientes(), ['70']);
  estado.transacciones.c = { ...venta, ts: venta.ts - 864e5, price: 4e6, fromName: 'Mister', toName: 'Ana', valor: 4e6, impulso: 0 };
  assert.deepEqual(fichasPendientes(), []);
  estado.transacciones = { v: { ...venta, mirada: true } };
  assert.deepEqual(fichasPendientes(), []);
});

test('sin valor en Mister ni en FutbolFantasy, no se rompe nada', () => {
  guardarJugador({ id: 60, name: 'Desconocido', id_uc: null });
  estado.externo.generado = Date.now();
  assert.equal(valorDe(estado.jugadores.get('60')), undefined);
  estado.externo.generado = null;
});

test('tus favoritos de Mister: avisa de lo que les pase, y no salen en la copia', (t) => {
  let hora = Date.parse('2026-12-20T09:00:00');
  t.mock.method(Date, 'now', () => hora);
  Object.assign(estado.yo, { id: '1', plantilla: ['10'] });
  estado.saldo = { actual: 20e6, futuro: 20e6, pujaMax: 20e6 };
  const de = (id, dueno, mas) => guardarJugador({ id, name: 'J' + id, value: 10e6, id_uc: dueno, uc_name: 'M' + dueno, clause: 15e6, ...mas });
  const leer = (horas, cambios = () => {}) => { hora += horas * 36e5; antesDeLeer(); cambios(); trasLeer(); };
  const tuyas = () => novedades().tuyas.map((x) => x.tipo + x.id);
  const favoritos = () => misFavoritos().map((j) => j.id);
  const alMercado = (id) => Object.assign(estado.jugadores.get(id), { enVenta: true, salida: 9e6, cierre: hora + 30 * 36e5 });

  de(10, 1, { fav: 1 }); de(20, 2, { clause: 30e6, fav: 1 }); de(30, null, { fav: 1 }); de(40, 2, { fav: 1 }); de(50, 2, { fav: 0 });
  alMercado('40');
  leer(0);
  leer(5, () => de(50, 2, { clause: 25e6 }));
  marcarVistas();
  assert.deepEqual([tuyas(), novedades().liga.length, favoritos(), esFavorito(10)], [[], 1, ['20', '30', '40'], false]);
  // Al marcar a otro, lo suyo que ya habías visto sube con lo tuyo, sin avisar otra vez.
  de(50, 2, { clause: 25e6, isFavorite: 1 });
  assert.deepEqual([tuyas(), porVer()], [['clausula50'], false]);
  de(50, 2, { clause: 25e6, isFavorite: 0 });
  assert.deepEqual([tuyas(), porVer()], [[], false]);

  leer(1, () => { de(20, 2, { clause: 18e6 }); alMercado('30'); });
  assert.deepEqual([tuyas(), porVer()], [['mercado30', 'alcance20', 'clausula20'], true]);
  // Blindado no se puede pagar.
  leer(1, () => guardarJugador({ id: 20, clause: { value: 18e6, floor: 10e6, multiplier: 1.8, shield: '20 horas' } }));
  assert.deepEqual(tuyas(), ['mercado30', 'clausula20']);
  // Una vez vistas, que desaparezca alguna no es novedad.
  marcarVistas();
  de(30, null, { fav: 0 });
  assert.deepEqual([tuyas(), porVer()], [['clausula20'], false]);
  de(30, null, { fav: 1 });

  estado.jugadores.get('30').puja = 9.5e6;
  const copia = JSON.stringify(crearCopia());
  assert.ok(!/favorito|novedades|"puja"|9500000/.test(copia), 'la copia es pública');
  guardarAhora();
  estado.jugadores.clear();
  cargar();
  Object.assign(estado.yo, { id: '1', plantilla: ['10'] });
  assert.deepEqual([favoritos(), estado.jugadores.get('30').puja], [['20', '30', '40'], 9.5e6]);

  // Lo que le pase desde que es tuyo ya sale como tuyo.
  estado.yo.plantilla = ['10', '30'];
  leer(4, () => de(30, 1));
  assert.deepEqual([favoritos(), tuyas()[0]], [['20', '40'], 'ganado30']);
});

test('al leer se sabe quién está blindado, mirando solo la ficha de los que Mister no da por robables', async () => {
  const pausa = CONFIG.pausaMs;
  CONFIG.pausaMs = 0;
  // Tu equipo, y cuatro delanteros mucho mejores de Ana: el 50, el que más conviene, está blindado; el 51 nunca ha cambiado de dueño.
  const mios = [1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4].map((position, i) => ({ id: i + 1, position, avg: 4, points: 60, value: 9e6, id_uc: 1 }));
  const suyos = [50, 51, 52, 53].map((id, i) => ({ id, position: 4, avg: 12 - i, points: 15 * (12 - i), value: 20e6, id_uc: 2, uc_name: 'Ana', clause: 30e6 }));
  const lista = [...mios, ...suyos, { id: 60, position: 3, avg: 2, points: 30, value: 2e6, id_uc: null }].map((j) => ({ name: 'J' + j.id, shield: 0, ...j }));
  let robables = lista.filter((j) => [52, 53].includes(j.id));
  responder = (o) => {
    const { id_player: id, offset, filters } = o.data || {};
    const json = offset === 0 ? { data: { players: filters.stealable ? robables : lista } } : !id ? { data: {} }
      : { data: { player: { ...lista.find((j) => String(j.id) === String(id)), clause: { value: 30e6, floor: 20e6, multiplier: 1.5, shield: String(id) === '50' ? '9 horas' : 0 } } } };
    procesar(o.url, 200, json, { metodo: 'POST' });
    return json;
  };
  const leer = async () => {
    pedidas.length = 0;
    await actualizar();
    return pedidas.map((o) => String(o.data?.id_player)).filter((id) => id >= 50);
  };
  const j = (id) => estado.jugadores.get(String(id));
  try {
    estado.yo.id = '1';
    Object.assign(estado.saldo, { actual: 40e6, futuro: 40e6, pujaMax: 60e6 });
    assert.deepEqual(await leer(), ['50', '51']);
    assert.equal(estado.yo.valorEquipo, 14 * 9e6, 'aunque los saldos no lo digan');
    assert.deepEqual([50, 51, 52, 53].map((id) => blindajeSabido(j(id), 1)), [true, true, true, true]);
    assert.deepEqual([50, 51, 52, 53].map((id) => estado.novedades.previa.s[id][1]), [0, 1, 1, 1], 'se sabe antes de comparar');
    const propuestos = new Set(planesDeHoy().flatMap((p) => p.fichajes.map((c) => c.jugador.id)));
    assert.ok(propuestos.has('51') && !propuestos.has('50'));
    assert.deepEqual(await leer(), ['51'], 'del 50 ya se sabe hasta cuándo');
    // Si Mister no hiciera caso del filtro, saldrían todos: eso no dice nada de nadie.
    robables = lista;
    j(52).escudoVisto = 5;
    assert.deepEqual([await leer(), j(52).escudoVisto, j(50).blindaje > Date.now()], [[], 5, true]);
  } finally {
    CONFIG.pausaMs = pausa;
    responder = () => ({ data: {} });
  }
});

test('al estrenar versión se lee todo una vez, aunque los datos sean recientes', async () => {
  const pausa = CONFIG.pausaMs;
  CONFIG.pausaMs = 0;
  globalThis.document = { hidden: false };
  try {
    caja.set('mistertools_lecturas', JSON.stringify({ completa: Date.now(), intento: Date.now() }));
    assert.equal(actualizarSiToca(), true);
    while (tarea.activa) await new Promise((r) => setTimeout(r, 5));
    assert.equal(lecturas().version, CONFIG.version);
    // Aunque el navegador no guarde nada, no se insiste.
    caja.clear();
    assert.equal(actualizarSiToca(), false);
  } finally {
    CONFIG.pausaMs = pausa;
    delete globalThis.document;
  }
});

test('tus pujas sin resolver, y el plan cuenta con subir la que se queda corta', () => {
  const fin = Math.ceil(Date.now() / 1000) * 1000 + 36e5;
  estado.yo.id = '1';
  const mios = [1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4].map((position, i) => ({ id: i + 1, name: 'J' + i, position, avg: 4, points: 60, value: 9e6, id_uc: 1 }));
  mios.forEach((j) => guardarJugador(j));
  guardarPlantilla(mios.map((j) => j.id));
  for (const id of [60, 61, 62]) guardarJugador({ id, name: 'J' + id, position: 4, avg: 12, points: 180, value: 10e6, id_uc: null });
  filasDelMercado = [
    filaDeMercado({ id: '60', precio: 10e6, fin: fin + 36e5, puja: '10.100.000' }), filaDeMercado({ id: '61', precio: 10e6, fin, puja: '14.000.000' }), filaDeMercado({ id: '62', precio: 10e6, fin }),
  ];
  guardarMercado(new DOMParser().parseFromString(''));
  Object.assign(estado.saldo, { actual: 60e6, futuro: 60e6 - 24.1e6, pujaMax: 60e6 });
  estado.version++;
  assert.deepEqual(misPujas().map((p) => [p.jugador.id, p.importe, p.corta]), [['61', 14e6, false], ['60', 10.1e6, true]]);
  const precio = (id) => planesDeHoy().flatMap((p) => p.fichajes).find((c) => c.jugador.id === id)?.precio;
  assert.equal(precio('60'), pujaPara(estado.jugadores.get('60')).recomendada.importe);
  assert.equal(precio('61'), 14e6);
  // Ya resueltas, el dinero vuelve y dejan de contar.
  estado.saldo.futuro = 60e6;
  estado.version++;
  assert.deepEqual(misPujas(), []);
});

test('el historial se guarda comprimido, y el de la 1.0 se sigue leyendo', () => {
  caja.set('mistertools_history', JSON.stringify({ 7: { n: 'Ana', s: [['2026-12-01', 5e6], ['2026-12-03', 6e6]] } }));
  caja.set('mistertools_squad', '["7"]');
  caja.set('mistertools_players', '{"7":{"name":"Ana","value":6000000}}');
  cargar();
  const antes = structuredClone(estado.historial);
  assert.deepEqual(antes[7], { n: 'Ana', s: [['2026-12-01', 5e6], ['2026-12-03', 6e6]] });
  assert.equal(estado.yo.valorEquipo, 6e6); // sin esperar a leerlo otra vez
  guardarAhora();
  assert.equal(caja.get('mistertools_history'), '{"7":{"n":"Ana","d":"2026-12-01","v":[5000,0,6000]}}');
  cargar();
  assert.deepEqual(estado.historial, antes);
});

test('se guarda cualquier cambio, aunque no cambie la longitud ni esté al final', () => {
  for (let id = 1; id < 9; id++) guardarJugador({ id, name: 'Jugador ' + id, value: 5e6 });
  guardarAhora();
  estado.jugadores.get('2').value = 6e6;
  guardarAhora();
  assert.equal(JSON.parse(localStorage.getItem(CONFIG.prefijo + 'players'))['2'].value, 6e6);
});

test('la puja se calcula sobre el precio de salida mientras está en el mercado', () => {
  guardarJugador({ id: 4, name: 'X', value: 11e6, market: { id: 1, price: 10.5e6 } });
  assert.equal(salidaDe(estado.jugadores.get('4')), 10.5e6);
  guardarJugador({ id: 4, market: null });
  assert.equal(salidaDe(estado.jugadores.get('4')), 11e6);
});
