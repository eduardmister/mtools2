/**
 * Convierte las respuestas de Mister en datos propios. No asume que una
 * respuesta traiga todos los campos: cada bloque se lee solo si está.
 */
import { CONFIG } from '../config.js';
import { estaBlindado, finBlindaje } from '../dominio/clausulas.js';
import { diasEntre, fechaDeTexto, fechaLocal } from '../dominio/texto.js';
import { anotarTraspasos } from '../dominio/transacciones.js';
import { unirSeries } from '../dominio/valores.js';
import { anotarRegistro, cambio, estado } from './estado.js';

const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const primero = (...v) => v.find((x) => x != null) ?? null;

/** Apunta valores en el historial de un jugador. */
export function apuntarValores(id, nombre, serie) {
  const h = (estado.historial[id] ||= { n: nombre, s: [] });
  if (nombre) h.n = nombre;
  h.s = unirSeries([h.s, serie], CONFIG.diasHistorico);
}

/** owner puede venir como id o como objeto. */
function leerDueno(o) {
  if (o == null || o === '' || o === 0 || o === '0') return null;
  if (typeof o !== 'object') return { id: String(o), nombre: null };
  const id = primero(o.id_uc, o.id, o.id_user);
  return id || o.name ? { id: id ? String(id) : null, nombre: o.name || null } : null;
}

/** Cómo llama Mister a cada baja -> tipo propio. */
const PARTES = { injury: 'lesion', doubt: 'duda', five: 'sancion', red: 'sancion' };
/**
 * Baja de un jugador: { tipo, detalle } | null (disponible) | undefined (no se
 * sabe). La ficha trae el parte entero (`injury`); las listas, solo el estado.
 */
export function leerParte(p, previo = null) {
  const parte = p.injury && typeof p.injury === 'object' && !Array.isArray(p.injury) ? p.injury : null;
  const estadoMister = parte?.category || p.status || (Number(p.injury) ? 'injury' : null);
  if (!estadoMister) return 'injury' in p || 'status' in p ? null : undefined;
  const tipo = PARTES[estadoMister] || 'lesion';
  const detalle = [parte?.description, parte?.duration].filter(Boolean).join(' · ');
  return { tipo, detalle: detalle || (previo?.tipo === tipo ? previo.detalle : '') };
}

const resumirTemporadas = (h) =>
  h?.map(({ season, points, avg, id_team }) => ({ season, points, avg: num(avg), id_team }));

/**
 * Guarda un jugador visto en Mister ahora mismo.
 * @param {object} p  jugador tal como viene de Mister
 * @param {object} mas  datos que vienen al lado (gráfica, historial de puntos...)
 */
export function guardarJugador(p, mas = {}) {
  if (!p || p.id == null) return;
  const id = String(p.id);
  const j = estado.jugadores.get(id) || { id };
  const poner = (k, v) => { if (v !== undefined && v !== null) j[k] = v; };

  poner('name', p.name);
  poner('position', num(p.position));
  poner('value', num(p.value));
  poner('points', num(p.points));
  poner('avg', num(p.avg));
  poner('teamId', num(primero(p.team_id, p.teamId, p.id_team, p.team?.id)));
  poner('clausesRanking', num(primero(p.clausesRanking, p.clausesRank)));
  poner('pointsHistory', resumirTemporadas(mas.points_history || p.points_history));
  if (p.clause != null && typeof p.clause === 'object') j.clause = p.clause;
  // Las listas solo dan el importe: si no ha cambiado, se conserva el detalle.
  else if (num(p.clause) != null && j.clause?.value !== num(p.clause)) j.clause = { value: num(p.clause) };
  const parte = leerParte(p, j.parte);
  if (parte !== undefined) j.parte = parte;
  // Mister manda siempre `market`; si no está en venta, viene sin id.
  if ('market' in p) {
    j.enVenta = p.market?.id != null;
    j.salida = j.enVenta ? num(p.market.price) : null;
  }
  if ('bid' in p) j.puja = p.bid?.isActive ? num(p.bid.amount) : null;
  // Las listas ponen siempre 0: solo la ficha sabe si no está blindado.
  const escudo = p.clause?.shield ?? (p.shield || undefined);
  if (escudo !== undefined) j.blindaje = finBlindaje(escudo);
  if (p.clause?.shield !== undefined) j.escudoVisto = Date.now();
  const favorito = primero(p.fav, p.isFavorite);
  if (favorito != null) j.favorito = !!Number(favorito);
  if (p.match_info?.rival_team_id) {
    j.partido = { rival: Number(p.match_info.rival_team_id), local: !!p.match_info.is_home, jornada: estado.jornada?.numero ?? null };
  }
  if (p.transfer?.price) j.compra = num(p.transfer.price);
  if ('owner' in p) j.dueno = leerDueno(p.owner);
  else if ('id_uc' in p) j.dueno = leerDueno(p.id_uc ? { id: p.id_uc, name: p.uc_name } : null);
  if (p.is_mine && p.id_uc) estado.yo.id ||= String(p.id_uc);

  j.visto = Date.now();
  if (num(p.value)) j.valorVisto = j.visto;
  estado.jugadores.set(id, j);

  // Valores: hoy, ayer y la gráfica del último año.
  const hoy = fechaLocal();
  const serie = [];
  const g = mas.values_chart || p.values_chart;
  const grafica = (g?.points || []).map((pt) => [fechaDeTexto(pt.date), pt.value]).filter(([f]) => f);
  serie.push(...grafica.filter(([f]) => diasEntre(f, hoy) < CONFIG.diasHistorico));
  // Los traspasos se valoran con la gráfica entera, que llega al principio de la temporada.
  const traspasos = Object.values(mas.owners || {}).filter((o) => o?.price);
  if (grafica.length) {
    anotarTraspasos(estado.transacciones, { id, nombre: j.name }, traspasos, grafica);
    // Mientras no cambie de dueño, sus traspasos ya se saben todos.
    j.historia = j.dueno?.id || 'libre';
  }
  if (g?.max && g?.min) j.rango = { max: g.max.value, min: g.min.value };
  const ayer = num(primero(p.previousValue, p.prev_value));
  if (ayer && j.value) serie.push([fechaLocal(Date.now() - 864e5), ayer]);
  if (j.value) serie.push([hoy, j.value]);
  if (serie.length) apuntarValores(id, j.name, serie);
}

/**
 * Los que salen con el filtro «robables» de la búsqueda de Mister no están blindados.
 * Fuera quedan los blindados y los que nunca han cambiado de dueño.
 * @param {Set<string>} ids
 * @returns {string[]} de quién hay que mirar la ficha para saberlo; primero, los que hace más que no se miran
 */
export function apuntarRobables(ids) {
  const otros = [...estado.jugadores.values()].filter((j) => j.dueno?.id && j.dueno.id !== estado.yo.id);
  const robables = otros.filter((j) => ids.has(j.id));
  // Si Mister no hiciera caso del filtro, saldrían también los libres y los tuyos.
  if (!robables.length || robables.length < ids.size) return [];
  for (const j of robables) Object.assign(j, { blindaje: null, escudoVisto: Date.now() });
  cambio();
  return otros.filter((j) => !ids.has(j.id) && !estaBlindado(j)).sort((a, b) => (a.escudoVisto || 0) - (b.escudoVisto || 0)).map((j) => j.id);
}

export function guardarSaldo(id, { nombre, saldo, pujaMax, valor }) {
  if (!id || (saldo == null && pujaMax == null)) return;
  const previo = estado.saldos[id] || {};
  estado.saldos[id] = {
    nombre: nombre || previo.nombre || null,
    saldo: saldo ?? previo.saldo ?? null,
    pujaMax: pujaMax ?? previo.pujaMax ?? null,
    valor: valor ?? previo.valor ?? null,
    visto: Date.now(),
  };
  if (String(id) === estado.yo.id) {
    if (saldo != null) estado.saldo.actual = saldo;
    if (valor != null) estado.yo.valorEquipo = valor;
    // La puja máxima de aquí no descuenta las pujas pendientes; la del propio
    // Mister (guardarMiSaldo) sí, así que solo se usa si no hay otra.
    estado.saldo.pujaMax ??= pujaMax ?? null;
  }
}

export function guardarMiSaldo(b) {
  if (!b || b.maxDebt == null) return false;
  const { actual, futuro, pujaMax } = estado.saldo;
  const nuevo = { actual: num(b.current) ?? actual, futuro: num(b.future) ?? futuro, pujaMax: num(b.maxDebt) };
  estado.saldo = nuevo;
  return nuevo.actual !== actual || nuevo.futuro !== futuro || nuevo.pujaMax !== pujaMax;
}

export function guardarPlantilla(ids) {
  estado.yo.plantilla = [...new Set(ids.map(String))];
}
/** El valor del equipo es la suma de los tuyos, si se sabe de todos. */
export function sumarPlantilla() {
  const valores = estado.yo.plantilla.map((id) => estado.jugadores.get(id)?.value);
  if (valores.length && valores.every(Boolean)) estado.yo.valorEquipo = valores.reduce((a, b) => a + b, 0);
}

function leerLigas(ligas) {
  const lista = Object.values(ligas || {}).filter(Boolean);
  if (!lista.length) return;
  const activa =
    lista.find((c) => estado.yo.id && String(c.id_uc) === estado.yo.id) ||
    lista.find((c) => c.selected || c.active || c.current) ||
    (estado.liga.id && lista.find((c) => String(c.id) === String(estado.liga.id))) ||
    lista.find((c) => c.mode === 'private') || lista[0];
  Object.assign(estado.liga, { id: activa.id, nombre: activa.name });
  if (activa.max_debt != null) estado.liga.codigoDeuda = num(activa.max_debt);
  if (activa.id_uc) estado.yo.id ||= String(activa.id_uc);
  if (activa.balance != null) estado.saldo.actual ??= num(activa.balance);
}

/** Lo que la página ya sabe de quien ha entrado: su mánager y su liga activa. */
export function guardarSesion(u) {
  if (!u?.id_uc) return;
  estado.yo.id = String(u.id_uc);
  estado.yo.nombre = u.uc_name || estado.yo.nombre;
  if (u.id_community) estado.liga.id = u.id_community;
  leerLigas(u.communities);
  if (u.balance && typeof u.balance === 'object') guardarMiSaldo(u.balance);
}

/** Jornadas del calendario que se guardan: las que cuentan para valorar a un jugador. */
const PROXIMAS = 5;
/** Los partidos de una jornada se juegan en unos días; uno aplazado o adelantado, a semanas del resto. */
const SUELTO = 5 * 864e5;
/** Cuándo empieza la próxima jornada, y los partidos de esa y las siguientes: [en casa, fuera]. */
function leerCompeticion({ games }) {
  const ahora = Date.now();
  const cuando = (g) => (num(g?.date?.ts ?? g?.ts) || 0) * 1000;
  const jornadas = Object.entries(games).map(([numero, l]) => {
    const partidos = Object.values(l || {});
    const horas = partidos.map(cuando).filter(Boolean).sort((a, b) => a - b);
    const normal = horas[Math.floor(horas.length / 2)];
    return {
      numero: num(numero), inicio: horas.find((t) => normal - t < SUELTO),
      partidos: partidos.filter((g) => cuando(g) > ahora && g.id_home && g.id_away).map((g) => [Number(g.id_home), Number(g.id_away)]),
    };
  }).filter((x) => x.inicio > ahora).sort((a, b) => a.inicio - b.inicio);
  if (jornadas.length) estado.jornada = { ...jornadas[0], partidos: jornadas.slice(0, PROXIMAS).flatMap((x) => x.partidos) };
}

/** Nombres de campo que nunca se guardan ni se enseñan en el diagnóstico. */
const SENSIBLE = /token|auth|cookie|password|secret|session|jwt|access|refresh/i;

/**
 * @param {string} url
 * @param {number} status
 * @param {object} json
 * @param {{metodo?: string, idJugador?: string}} peticion
 */
export function procesar(url, status, json, { metodo = 'GET', idJugador = null } = {}) {
  // Las rutas relativas se resolverían contra la pantalla abierta.
  const ruta = '/' + (String(url).match(/(?:^|\/)(ajax\/[^?#]*)/)?.[1] ?? url);
  // La estrella de la ficha la tocas tú, en Mister: aquí solo se ve si lo ha puesto o quitado.
  const marcado = ruta === '/ajax/favorite' && json?.status === 'ok' && estado.jugadores.get(idJugador);
  if (marcado) { marcado.favorito = json.action === 'add'; cambio(); }

  const d = json?.data;
  if (!d || typeof d !== 'object') return;

  if (d.progression?.users?.length) estado.progresion = d.progression;
  guardarMiSaldo(d.balance && typeof d.balance === 'object' ? d.balance : d.maxDebt != null && d.current != null ? d : null);
  if (d.communities) leerLigas(d.communities);
  if (d.community && typeof d.community === 'object') {
    const c = d.community;
    if (c.sale_limit != null) estado.liga.limiteVentas = num(c.sale_limit);
    if (c.clauses_gameweek != null) estado.liga.cierreHoras = num(c.clauses_gameweek) * 24;
    if (c.max_debt != null && c.sale_limit != null) estado.liga.codigoDeuda = num(c.max_debt);
  }
  if (Array.isArray(d.team_now)) {
    d.team_now.forEach((p) => guardarJugador(p));
    const id = d.id != null ? String(d.id) : null;
    const valor = num(d.value?.value ?? d.value);
    if (id && id === estado.yo.id) {
      if (valor) estado.yo.valorEquipo = valor;
      if (d.team_now.length) guardarPlantilla(d.team_now.map((p) => p.id));
    }
    if (id) estado.managers.set(id, { ...estado.managers.get(id), id, nombre: d.userInfo?.name || estado.managers.get(id)?.nombre || null, valor });
  }
  if (d.player) guardarJugador({ ...d.player, values_chart: d.values_chart }, d);
  else if (d.clause && d.value != null && (d.id != null || idJugador)) guardarJugador({ ...d, id: idJugador ?? d.id });
  if (Array.isArray(d.players)) d.players.forEach((p) => guardarJugador(p));

  const saldos = d.balances || (/users-balances$/.test(ruta) ? d : null);
  for (const b of Object.values(saldos || {})) {
    if (b && typeof b === 'object') {
      guardarSaldo(String(primero(b.id, b.id_uc, b.user_id) ?? ''), {
        nombre: b.name, saldo: num(primero(b.balance, b.current)), pujaMax: num(primero(b.maxDebt, b.max_debt)), valor: num(b.value),
      });
    }
  }
  if (d.games && typeof d.games === 'object') leerCompeticion(d);

  const campos = Object.keys(d).filter((k) => !SENSIBLE.test(k)).slice(0, 40);
  const firma = metodo + ruta + campos.join();
  estado.peticiones = [{ metodo, ruta, status, t: Date.now(), campos, firma }, ...estado.peticiones.filter((p) => p.firma !== firma)].slice(0, 60);
  anotarRegistro(`${metodo} ${ruta}`);
  cambio();
}
