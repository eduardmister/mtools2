/** Preguntas habituales sobre el estado: cruzan Mister, FutbolFantasy e historial. */
import { REGLAS } from '../config.js';
import { costeDelCambio, estaBlindado, valorClausula } from '../dominio/clausulas.js';
import { equipoPorId } from '../dominio/equipos.js';
import { emparejar, proximoRival } from '../dominio/externo.js';
import { paraElOnce, paraGanar, ventasParaReunir } from '../dominio/fichajes.js';
import { factorRival, mejorOnce, puntosEsperados, puntosQueAporta } from '../dominio/once.js';
import { mejoresPlanes, pasosDelPlan } from '../dominio/plan.js';
import { prever, tendencia } from '../dominio/prevision.js';
import { modeloDeRiesgo } from '../dominio/proteccion.js';
import { primas, primasPorManager, recomendarPuja, valorarPuja } from '../dominio/pujas.js';
import { fechaLocal, normalizar } from '../dominio/texto.js';
import { beneficio, esFichaje, ponerValores, sinValorar, ultimaCompra } from '../dominio/transacciones.js';
import { alDia, cambioEn, impulso, unirSeries } from '../dominio/valores.js';
import { ajustes, cierreHoras, estado, limiteVentas, margen, miPuja } from './estado.js';
import { enMercado } from './mercado.js';

const HORA = 36e5;
export const POSICION = { 1: 'POR', 2: 'DF', 3: 'MC', 4: 'DL' };

/** ¿Se ha leído de Mister hace menos de `horas`? */
export const reciente = (x, horas = 30) => !!x?.visto && Date.now() - x.visto < horas * HORA;

let memoria = { version: -1, m: new Map() };
function recordar(k, f) {
  if (memoria.version !== estado.version) memoria = { version: estado.version, m: new Map() };
  if (!memoria.m.has(k)) memoria.m.set(k, f());
  return memoria.m.get(k);
}

/** Ficha de FutbolFantasy de un jugador de Mister, o null. */
export const fichaExterna = (nombre, { equipoId, valor } = {}) =>
  recordar(`ext|${nombre}|${equipoId}|${valor}`, () => emparejar(estado.externo.indice, nombre, { equipoId, valor }));
export const externoDe = (j) => fichaExterna(j.name, { equipoId: j.teamId, valor: j.value });

/** Próximo rival: el de Mister si es de la jornada que viene; si no, el de FutbolFantasy. */
export function rivalDe(j, ext) {
  const p = j?.partido;
  const codigo = p && p.jornada != null && p.jornada === estado.jornada?.numero ? equipoPorId(p.rival)?.codigo : null;
  if (!codigo) return proximoRival(ext, estado.clasificacion);
  return proximoRival({ rival: codigo, local: p.local, dificultad: ext?.rival === codigo ? ext.dificultad : null }, estado.clasificacion);
}

/** Valor de mercado más reciente que se conoce. */
export function valorDe(j, ext = externoDe(j)) {
  const delDia = (ms) => fechaLocal(ms || 0) === fechaLocal();
  if (j.value && (delDia(j.valorVisto) || !ext?.valor)) return j.value;
  return (estado.externo.generado || 0) > (j.valorVisto || 0) ? ext?.valor : j.value || ext?.valor;
}

/** Serie de valores: histórico del scraper + lo leído en este navegador. */
export function serieDe(id, ext) {
  return recordar(`serie|${id}|${ext?.slug}`, () => {
    const miles = (ext && estado.historico.valores?.[ext.slug]) || [];
    const remota = miles.map((v, i) => [estado.historico.fechas[i], v ? v * 1000 : null]);
    return unirSeries([remota, estado.historial[id]?.s]);
  });
}

/** Cambio de valor respecto a ayer: { cambio, pct } o null si no se sabe. */
export function variacionHoy(id, valor, ext) {
  // FutbolFantasy da la variación del valor que publica: vale si es el mismo.
  if (ext?.cambio != null && ext.valor && (!valor || ext.valor === valor)) {
    const antes = ext.valor - ext.cambio;
    return antes > 0 ? { cambio: ext.cambio, pct: (ext.cambio / antes) * 100 } : null;
  }
  const serie = serieDe(id, ext);
  return alDia(serie) ? cambioEn(serie, 1) : null;
}

/**
 * Lo que ya has pujado (u ofrecido) por él, o 0. Mister lo descuenta del saldo
 * futuro y de la puja máxima, así que para volver a pujar hay que sumarlo.
 */
export function pujaPropia(j) {
  const { actual, futuro } = estado.saldo;
  const enPujas = actual != null && futuro != null ? actual - futuro : 0;
  // Si no cabe en lo que tienes en pujas, es una ya resuelta o retirada.
  return j?.puja > 0 && j.puja <= enPujas ? j.puja : 0;
}

/** Cómo llegó un jugador a manos de `a` (id, o nada si volvió a Mister) desde `desde`, o null si no se ha leído. */
export function movimientoDe(id, a, desde) {
  // La ficha solo da el día: cuenta también el de la fecha.
  const suyos = Object.values(estado.transacciones).filter((t) => String(t.playerId) === String(id) && t.ts > desde - 24 * HORA)
    .sort((x, y) => y.ts - x.ts);
  // El feed no siempre trae el id: entonces, por el nombre.
  const nombre = a ? normalizar(estado.managers.get(a)?.nombre || estado.saldos[a]?.nombre) : 'mister';
  return suyos.find((t) => (a && t.toId ? t.toId === a : !!nombre && normalizar(t.toName) === nombre)) || null;
}

export const compraDe = (j) => j?.compra ?? ultimaCompra(estado.transacciones, j?.id)?.price ?? null;

/** Lo que valía al hacerse un movimiento: el día antes si es un fichaje, y el mismo día si es una venta a Mister. O null. */
export function valorAlMoverse(t) {
  const j = estado.jugadores.get(String(t.playerId));
  const serie = serieDe(t.playerId, j?.name ? externoDe(j) : null);
  const dia = fechaLocal(t.ts - (esFichaje(t) ? 24 * HORA : 0));
  return serie.find(([f]) => f === dia)?.[1] || t.valor || null;
}
/** Lo que se ha pagado de más (o de menos) sobre lo que valía el día antes: { valor, extra, pct }, o null si no se sabe. */
export function sobreprecioDe(t) {
  const valor = valorAlMoverse(t);
  return valor ? { valor, extra: t.price - valor, pct: ((t.price - valor) / valor) * 100 } : null;
}
export const beneficioDe = (venta) => beneficio(estado.transacciones, venta);
/** Lo que ha costado cambiar una cláusula (una novedad de ese tipo), o null si no se sabe. */
export function costeDeClausula(n) {
  const j = estado.jugadores.get(n.id);
  const compra = compraDe(j);
  // Sin su historia no se sabe si no costó nada o si falta por leer.
  return compra || (j?.historia && j.historia === j.dueno?.id) ? costeDelCambio(n, compra) : null;
}

export function duenoDe(j) {
  if (!j?.dueno) return null;
  const { id, nombre } = j.dueno;
  return { id, nombre: nombre || estado.managers.get(id)?.nombre || estado.saldos[id]?.nombre || null };
}

/** Tus favoritos de Mister (la estrella de la ficha de un jugador), sin contar los que ya son tuyos. */
export const esFavorito = (id) => !!estado.jugadores.get(String(id))?.favorito && !estado.yo.plantilla.includes(String(id));
export const misFavoritos = () => [...estado.jugadores.values()].filter((j) => j.name && esFavorito(j.id));

/** Plantilla propia con el valor al día. */
export const miPlantilla = () =>
  estado.yo.plantilla.map((id) => estado.jugadores.get(id)).filter((j) => j?.name)
    .map((j) => ({ ...j, value: valorDe(j) }));

/** Lo que ha cambiado el valor de un jugador en los últimos `dias`: { cambio, pct }, o null si no se sabe. */
function cambioDeValor(j, dias) {
  const ext = externoDe(j);
  if (dias === 1) return variacionHoy(j.id, valorDe(j, ext), ext);
  const serie = serieDe(j.id, ext);
  return alDia(serie) ? cambioEn(serie, dias) : null;
}
/** Del que más sube al que más baja; al final, los que no se sabe. */
const porCambio = (a, b) => !a.cambio - !b.cambio || (a.cambio ? b.cambio.cambio - a.cambio.cambio : 0);
/**
 * Lo que ha cambiado el valor de cada jugador tuyo en los últimos `dias`, del que
 * más sube al que más baja: { jugador, cambio: { cambio, pct } }. Sin `cambio`, y
 * al final, los que no se sabe lo que valían entonces.
 */
export const cambiosPropios = (dias = 1) => miPlantilla().map((jugador) => ({ jugador, cambio: cambioDeValor(jugador, dias) })).sort(porCambio);
/**
 * Lo mismo con las plantillas de la liga, sumando los jugadores que tiene hoy cada
 * mánager: { id, nombre, mio, valor, jugadores, sabidos, cambio: { cambio, pct } }.
 * `sabidos` = de cuántos se conoce el cambio; los demás no se suman.
 */
export const cambiosDeLiga = (dias = 1) => recordar('cambiosDeLiga|' + dias, () => {
  const equipos = new Map();
  const propios = new Set(estado.yo.plantilla);
  for (const j of estado.jugadores.values()) {
    const mio = propios.has(String(j.id));
    // Uno que figura como tuyo y no está en tu plantilla ya se ha vendido.
    if (!j.name || (!mio && (!j.dueno?.id || j.dueno.id === estado.yo.id))) continue;
    const id = mio ? estado.yo.id || 'yo' : j.dueno.id;
    if (!equipos.has(id)) equipos.set(id, { id, nombre: estado.managers.get(id)?.nombre || estado.saldos[id]?.nombre || (mio ? estado.yo.nombre : j.dueno.nombre) || null, mio, valor: 0, jugadores: 0, sabidos: 0, suma: 0, antes: 0 });
    const e = equipos.get(id);
    const valor = valorDe(j) || 0;
    const c = cambioDeValor(j, dias);
    e.valor += valor;
    e.jugadores++;
    if (!c) continue;
    e.sabidos++;
    e.suma += c.cambio;
    e.antes += valor - c.cambio;
  }
  return [...equipos.values()].map(({ suma, antes, ...e }) => ({ ...e, cambio: e.sabidos ? { cambio: suma, pct: antes > 0 ? (suma / antes) * 100 : 0 } : null })).sort(porCambio);
});

/** Apunta en cada movimiento lo que valía el jugador ese día. Devuelve cuántos ha completado. */
export const completarValores = () => ponerValores(estado.transacciones, (id) => {
  const j = estado.jugadores.get(String(id));
  return serieDe(id, j?.name ? externoDe(j) : null);
});

/**
 * Jugadores cuya ficha completa falta por leer, por orden: los que tienen dueño
 * y nunca se han leído o han cambiado de manos (dicen lo que ha pasado hace
 * poco), las ventas de las que no se sabe la compra, los clausulazos sin valorar
 * y el resto de fichajes. Así el historial de la liga se completa solo, sin tener
 * que abrir el feed.
 */
export function fichasPendientes() {
  const { clausulazos, fichajes } = sinValorar(estado.transacciones);
  const cambiados = [...estado.jugadores.values()]
    .filter((j) => (j.dueno?.id || j.historia) && j.historia !== (j.dueno?.id || 'libre')).sort((a, b) => (b.value || 0) - (a.value || 0)).map((j) => String(j.id));
  const ventas = Object.values(estado.transacciones)
    .filter((t) => t.playerId && !t.mirada && normalizar(t.toName) === 'mister' && !beneficioDe(t)).sort((a, b) => b.ts - a.ts).map((t) => String(t.playerId));
  return [...new Set([...cambiados, ...ventas, ...clausulazos, ...fichajes])];
}

/** ¿Se conoce su evolución de las últimas semanas? Si no, la da su ficha completa. */
export function hayCurva(j) {
  const serie = serieDe(j.id, externoDe(j));
  return alDia(serie) && serie.length >= 30;
}
/**
 * Lo que ha cambiado su valor en tres días (0,05 = +5 %), o null. Si solo se
 * conoce lo de hoy, el triple: medido en Mister, se equivoca en menos de un punto.
 */
export function impulsoDe(j) {
  const ext = externoDe(j);
  const hoy = () => variacionHoy(j.id, valorDe(j, ext), ext);
  return impulso(serieDe(j.id, ext)) ?? (hoy() ? (hoy().pct * 3) / 100 : null);
}
/** Cómo cambiará su valor: { valor, hoy, pct, bajo, alto } (en %), o null si no se puede saber. */
export function preverValor(j, dias = 7) {
  const ext = externoDe(j);
  const valor = valorDe(j, ext);
  return prever(valor, variacionHoy(j.id, valor, ext)?.pct, dias);
}
/** Lo que ganará o perderá de valor cada jugador tuyo en 7 días: { jugador, prevision, cambia (€), tendencia }. */
export const previsionPropia = () => miPlantilla().map((jugador) => {
  const prevision = preverValor(jugador);
  return { jugador, prevision, cambia: prevision && (prevision.valor * prevision.pct) / 100, tendencia: prevision && tendencia(prevision.pct) };
});
/** Puja máxima de cada rival. Si no se sabe la de alguno, se cuenta como que llega a todo. */
export const pujasRivales = () => rivales().map((r) => r.pujaMax ?? Infinity);
/** Precio de salida, si está en el mercado; si no, lo que vale. */
export const salidaDe = (j) => (j.enVenta !== false && j.salida) || valorDe(j);
export const pujaPara = (j) => recomendarPuja({
  valor: salidaDe(j), impulso: impulsoDe(j), muestra: recordar('primas', () => primas(estado.transacciones)), rivales: pujasRivales(),
});
export const primaDe = (nombre) => recordar('primasPorManager', () => primasPorManager(estado.transacciones)).get(normalizar(nombre)) || null;

/** Lo has fichado (o pagado su cláusula) tú. */
function esCompraMia(t) {
  const { id, nombre } = estado.yo;
  const yo = normalizar(nombre || estado.saldos[id]?.nombre);
  return t.toId ? t.toId === id : !!yo && normalizar(t.toName) === yo;
}
/**
 * Lo que pagaste por uno de los tuyos y lo que ha cambiado su valor desde entonces:
 * { precio, ts, cambio, pct }. `precio` es null si te tocó en el equipo inicial.
 * null si no es tuyo o aún no se sabe.
 */
export function compraPropia(j, valor = valorDe(j)) {
  if (!estado.yo.plantilla.includes(String(j.id))) return null;
  // Manda tu última compra: `j.compra` puede ser aún la de su dueño anterior.
  const t = Object.values(estado.transacciones).filter((x) => String(x.playerId) === String(j.id) && esCompraMia(x)).sort((a, b) => b.ts - a.ts)[0];
  const leida = !!j.historia && j.historia === estado.yo.id;
  const precio = t?.price ?? (leida ? j.compra : null) ?? null;
  if (!precio) return leida ? { precio: null } : null;
  return { precio, ts: t?.ts ?? null, ...(valor ? { cambio: valor - precio, pct: ((valor - precio) / precio) * 100 } : {}) };
}
/** Riesgo de que un rival se lleve a cada jugador por su cláusula, según lo que pasa en la liga. */
export const riesgoDeLiga = () => recordar('riesgo', () => {
  const pagados = Object.values(estado.transacciones).filter((t) => t.esClausula && !esCompraMia(t));
  const otros = rivales();
  const conDueno = [...estado.jugadores.values()].filter((j) => j.name && j.dueno?.id);
  const expuestos = conDueno.filter((j) => j.value > 0 && j.clause?.value).map((j) => ({
    valor: valorDe(j), impulso: impulsoDe(j),
    parte: otros.filter((r) => r.id !== j.dueno.id && (r.pujaMax ?? Infinity) >= j.clause.value).length / (otros.length || 1),
  }));
  return modeloDeRiesgo(pagados, expuestos, { conDueno: otros.length * 14, faltan: conDueno.filter((j) => j.historia !== j.dueno.id).length });
});

/** De dónde salen los puntos esperados de un jugador propio. */
export function previsionDe(j) {
  const ext = externoDe(j);
  const baja = bajaDe(j, ext);
  const rival = rivalDe(j, ext);
  const media = Number(j.avg || ext?.media || j.pointsHistory?.[0]?.avg) || 0;
  // Mister da el total y la media: de ahí salen los partidos. null si no se sabe.
  const partidos = j.points == null ? null : j.avg ? Math.max(1, Math.round(j.points / j.avg)) : 0;
  const titularidad = ext?.probabilidad ?? null;
  return { media, partidos, titularidad, baja, rival, puntos: puntosEsperados({ media, partidos, titularidad, baja: baja?.tipo, rival, posicion: j.position }) };
}
/** Equipo -> rivales de sus próximos partidos. */
const proximosRivales = () => recordar('proximos', () => {
  const m = new Map();
  const apuntar = (equipo, rival, local) => {
    const codigo = equipoPorId(rival)?.codigo;
    if (codigo) m.set(equipo, [...(m.get(equipo) || []), proximoRival({ rival: codigo, local }, estado.clasificacion)]);
  };
  for (const [casa, fuera] of estado.jornada?.partidos || []) { apuntar(casa, fuera, true); apuntar(fuera, casa, false); }
  return m;
});
/**
 * Lo que suma por jornada, de media, en las cinco próximas: con los rivales que le
 * tocan y sin la baja de esta semana. Sin calendario se cuentan rivales normales.
 */
function puntosProximos(j) {
  const { media, partidos, titularidad, baja } = previsionDe(j);
  const calendario = proximosRivales().get(Number(j.teamId)) || [null];
  const factor = calendario.reduce((a, r) => a + factorRival(r, j.position), 0) / calendario.length;
  return factor * puntosEsperados({ media, partidos, posicion: j.position, titularidad: { sancion: 80, lesion: 50 }[baja?.tipo] ?? titularidad });
}
/** id -> puntos por jornada que perderías sin cada jugador tuyo. */
export const aportePropio = () => recordar('aporte', () => puntosQueAporta(miPlantilla(), puntosProximos));
/** Lo que sumaría a tu once un jugador de otro o libre: { suma, fuera }, o null si nada. */
export const loQueSuma = (jugador) => paraElOnce(miPlantilla(), [{ jugador }], puntosProximos)[0] || null;
/** Puntos por jornada que ganaría o perdería tu mejor once con un fichaje y unas ventas. null si no hay once. */
export function cambioEnElOnce(fichaje, vendidos = []) {
  const plantilla = miPlantilla();
  const antes = mejorOnce(plantilla, puntosProximos);
  const despues = mejorOnce([...plantilla.filter((j) => !vendidos.includes(j.id)), fichaje], puntosProximos);
  return antes && despues && despues.total - antes.total;
}
/** Lo que deja vender a uno de los tuyos, y a quién se puede: los marcados como «no vender», no. */
const misVentas = (factor = REGLAS.ofertaMinima) => ({
  ingresoDe: (j) => j.value * factor, sePuede: (j) => !ajustes.intocables.includes(j.id), limite: limiteVentas(),
});
/** Con el fichaje hecho y esas ventas, a quién más vender para reunir `falta` notándolo lo menos posible. null si no se puede. */
export function ventasParaCuadrar(fichaje, vendidos, falta, factor) {
  const { sePuede, ...o } = misVentas(factor);
  const plantilla = [...miPlantilla().filter((j) => !vendidos.includes(j.id)), fichaje];
  return ventasParaReunir({ ...o, plantilla, falta, puntosDe: puntosProximos, sePuede: (j) => j !== fichaje && sePuede(j) })?.ventas || null;
}
export const propuestaOnce = () => mejorOnce(miPlantilla(), (j) => previsionDe(j).puntos, estado.yo.once);

/** Se cierran unas horas antes de la jornada y se abren cuando empieza. */
export const clausulasAbiertas = () => !estado.jornada || Date.now() < estado.jornada.inicio - cierreHoras() * HORA;
/** Cambian con el tiempo aunque no lleguen datos: se recuerdan diez minutos. */
const porRato = (k, f) => recordar(k + Math.floor(Date.now() / 6e5), f);

/**
 * Jugadores que se pueden conseguir hoy, y por cuánto. Por uno libre se cuenta la
 * puja equilibrada; por uno que vende otro mánager, algo más de lo que le puede
 * ofrecer Mister. Fuera los tuyos y los lesionados.
 */
const candidatos = () => porRato('candidatos', () => {
  const abiertas = clausulasAbiertas();
  const mios = new Set(estado.yo.plantilla);
  const r = [];
  for (const j of estado.jugadores.values()) {
    if (!j.name || !j.position || mios.has(j.id) || j.dueno === undefined) continue;
    const ext = externoDe(j);
    const valor = valorDe(j, ext);
    if (!valor || bajaDe(j, ext)?.tipo === 'lesion') continue;
    const jugador = { ...j, value: valor };
    const clausula = j.dueno && !estaBlindado(j) ? valorClausula(j) : null;
    const pedido = enMercado(j) && j.dueno ? Math.max(j.salida, Math.ceil(valor * REGLAS.ofertaMaxima)) : null;
    if (!j.dueno) {
      if (enMercado(j)) r.push({ jugador, via: 'mercado', precio: pujaPropia(j) || pujaPara(j).recomendada.importe, propia: pujaPropia(j) });
    } else if (pedido && !(clausula <= pedido)) r.push({ jugador, via: 'oferta', precio: pujaPropia(j) || pedido, propia: pujaPropia(j) });
    else if (clausula && abiertas) r.push({ jugador, via: 'clausula', precio: clausula });
  }
  return r;
});
/** Los que mejorarían tu once, contando a quién vender para pagarlos, y los que valdrán más de lo que cuestan. */
export const fichajesParaPuntuar = () => porRato(`paraPuntuar|${ajustes.intocables}|`, () => {
  const plantilla = miPlantilla();
  if (!plantilla.length) return []; // aún no se ha leído: no hay once que mejorar
  return paraElOnce(plantilla, candidatos(), puntosProximos, { ...misVentas(), saldo: estado.saldo.futuro ?? estado.saldo.actual });
});
export const fichajesParaGanar = () => porRato('paraGanar', () => paraGanar(candidatos(), (j) => preverValor(j)));
/** Qué tal es tu puja por un jugador libre: { gana, corta, mejor, segura }. `segura`: a `mejor` no llega ningún rival. */
export function valorarMiPuja(j, importe) {
  const r = valorarPuja(importe, pujaPara(j));
  return { ...r, segura: rivales().length > 0 && !r.mejor.llegan };
}
/** Tus pujas por jugadores libres que aún no se han resuelto, por orden de cierre. */
export const misPujas = () => porRato('misPujas', () => [...estado.jugadores.values()]
  .filter((j) => j.name && !j.dueno && enMercado(j) && pujaPropia(j) > 0)
  .map((jugador) => ({ jugador, importe: jugador.puja, ...valorarMiPuja(jugador, jugador.puja) }))
  .sort((a, b) => a.jugador.cierre - b.jugador.cierre));

/** Los mejores planes de hoy. Lo que tienes en pujas no cuenta como gastado: el plan puede ser retirarlas. */
export const planesDeHoy = () => porRato(`planes|${ajustes.intocables}|`, () => {
  const plantilla = miPlantilla();
  if (!plantilla.length) return [];
  // Con una puja que se queda corta no se cuenta: el plan incluye subirla.
  const alPrecio = (c) => (c.via === 'mercado' && c.propia ? { ...c, precio: Math.max(c.precio, pujaPara(c.jugador).recomendada.importe) } : c);
  return mejoresPlanes({ ...misVentas(), plantilla, candidatos: candidatos().map(alPrecio), puntosDe: puntosProximos, saldo: estado.saldo.actual ?? estado.saldo.futuro });
});
/** Cómo llevarlo a cabo, paso a paso. */
export const pasosDe = (plan) => pasosDelPlan(plan, {
  ...misVentas(), plantilla: miPlantilla(), pujas: misPujas(),
  saldo: estado.saldo.actual ?? estado.saldo.futuro, pujaMax: miPuja().valor ?? 0, margen: margen(),
});
/** ¿Se ha mirado hace poco si está blindado? Puede cambiar en cualquier momento. */
export const blindajeSabido = (j, minutos) => Date.now() - (j.escudoVisto || 0) < minutos * 6e4;
/** ¿Puedes pagar ahora mismo su cláusula? Aunque estén cerradas: eso dura un día. */
export const alcanzasClausula = (j) => !!j.dueno && j.dueno.id !== estado.yo.id && !estaBlindado(j) && valorClausula(j) != null && valorClausula(j) <= (miPuja().valor ?? -1);
/** ¿Te llega con lo que tienes? La puja que ya tengas por él se recupera al cambiarla. */
export const meLlega = (c) => c.precio <= (miPuja().valor ?? 0) + (c.propia || 0);
/** Lo que sumaría a tu once un jugador que se puede conseguir hoy, o null. */
export const sumaDe = (id) => porRato('sumas', () => new Map(fichajesParaPuntuar().map((c) => [c.jugador.id, c.suma]))).get(id) ?? null;

export const rivales = () =>
  Object.entries(estado.saldos).filter(([id]) => id !== estado.yo.id).map(([id, s]) => ({ id, ...s }));

/**
 * Baja para la próxima jornada. Manda Mister si se ha leído hace poco; lo que
 * no diga, se completa con FutbolFantasy.
 */
export function bajaDe(j, ext) {
  const parte = reciente(j, 72) ? j.parte : null;
  const deFuera = [ext?.motivo, ext?.vuelta].filter(Boolean).join(' · ');
  if (parte?.tipo === 'sancion' || ext?.sancionado) return { tipo: 'sancion', texto: 'Sancionado', detalle: parte?.detalle || 'Sancionado para la próxima jornada' };
  if (parte?.tipo === 'lesion' || (!parte && ext?.lesion === 'baja')) return { tipo: 'lesion', texto: 'Lesionado', detalle: parte?.detalle || deFuera || 'Mister lo marca como lesionado' };
  if (parte?.tipo === 'duda' || ext?.lesion === 'duda') return { tipo: 'duda', texto: 'Duda', detalle: parte?.detalle || deFuera || 'Con molestias' };
  if (ext?.lesion === 'recuperandose') return { tipo: 'vuelve', texto: 'Vuelve', suave: true, detalle: deFuera || 'Recuperándose' };
  return null;
}
