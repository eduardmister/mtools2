/**
 * A quién proteger subiendo su cláusula, y hasta dónde. Funciones puras.
 *
 * Que un rival tenga dinero no quiere decir que vaya a pagar. En una liga real
 * (82 clausulazos y 133 jugadores con dueño) dos cosas delatan a los que se
 * llevan: su valor está subiendo, sobre todo si son baratos, o son estrellas.
 * El múltiplo de la cláusula no cuenta: se llevan la misma parte de los que
 * están a ×1,5 su valor que de los que están a ×4. Así que subirla solo protege
 * si queda fuera del alcance de los rivales.
 *
 * El ritmo cambia mucho (27 en julio, 5 en octubre, 17 en diciembre): por eso
 * pesa más lo reciente.
 */
import { REGLAS } from '../config.js';
import { estaBlindado, infoClausula } from './clausulas.js';

const DIA = 864e5;
/** Los de esa liga, para las que aún no tienen historial: lo que valían (en millones) y lo que habían subido en tres días. */
const REFERENCIA = [
  [0.7, 0.25], [13, 0.03], [25, 0], [25, 0], [0.2, 0.1], [0.72, 0.11], [3.9, 0.13], [0.2, 0.28], [3.7, 0.13], [3.6, 0.15], [15, 0.01], [0.7, 0.12],
  [1.5, 0.12], [1.1, 0.07], [1.1, 0.06], [1.1, 0.05], [1.5, 0.09], [2.5, 0.06], [2.4, 0.02], [15, 0.01], [0.89, 0.13], [1.4, -0.04], [13, 0.01], [1.7, 0.08],
  [3.5, 0.08], [0.6, 0.07], [16, 0], [2.1, 0.08], [1.4, 0.1], [1, 0.27], [2.1, 0.14], [2.4, -0.05], [2.1, 0.12], [2.7, 0.15], [0.65, 0.33], [3.8, 0.14],
  [1.1, 0.21], [0.95, 0.18], [0.7, 0.15], [0.56, 0.15], [6.2, 0.03], [0.6, 0.11], [2.3, 0.05], [5, 0.03], [1.2, 0.05],
].map(([valor, impulso]) => ({ valor: valor * 1e6, impulso, peso: 1 }));
/** Con menos propios que estos se usa la referencia. */
const MINIMO = 10;
/** Días que se miran para saber a qué ritmo caen; uno el doble de antiguo pesa la mitad. */
export const VENTANA = 45;
/** Cláusulas que pagan los rivales en esos días por cada jugador con dueño: 17 por 133 en esa liga. */
const RITMO = 0.13;
/** Un jugador «normal» que se suma a cada lado, para no fiarse de dos o tres casos. */
const SUAVIZADO = 1;
/** Probabilidad en un mes por debajo de la cual no merece la pena hacer nada. */
const DESPRECIABLE = 0.03;
/** Y a partir de la que se propone gastar, si además se notaría en el once. */
export const PREOCUPANTE = 0.15;

const acotar = (x) => Math.max(-0.12, Math.min(0.3, x));
/**
 * De 0 a 1: lo que se parecen dos jugadores para quien paga cláusulas. Valer la
 * mitad más y subir cuatro puntos más pesan lo mismo. Medidas con esos 82: cada
 * uno se adelantó a 85 de cada 100 jugadores, sin contar los demás del mismo.
 */
function parecido(a, b) {
  const porValor = Math.log(a.valor / b.valor) / 0.4;
  const porImpulso = a.impulso == null || b.impulso == null ? 1 : (acotar(a.impulso) - acotar(b.impulso)) / 0.04;
  return Math.exp(-(porValor ** 2 + porImpulso ** 2) / 2);
}

/**
 * Cuántos jugadores como él se llevan los rivales, frente a cuántos hay.
 * @param {object[]} clausulazos  los que han pagado los rivales. Los propios no:
 *   nadie se quita jugadores a sí mismo.
 * @param {{valor, impulso, parte}[]} expuestos  jugadores con dueño; `parte` =
 *   parte de los rivales que se lo pueden llevar (0–1)
 * @param {object} [o]
 * @param {number} [o.conDueno]  cuántos debería haber, si no se conocen todos
 * @param {number} [o.faltan]    de cuántos no se ha leído aún su historial
 */
export function modeloDeRiesgo(clausulazos, expuestos, { conDueno = 0, faltan = 0, ahora = Date.now() } = {}) {
  const casos = clausulazos.filter((t) => t.valor > 0 && t.impulso != null)
    .map((t) => ({ t, valor: t.valor, impulso: t.impulso, peso: 0.5 ** ((ahora - t.ts) / (VENTANA * DIA)) }));
  const propio = casos.length >= MINIMO;
  const muestra = propio ? casos : REFERENCIA;
  const suma = (l, f) => l.reduce((a, x) => a + f(x), 0);
  const total = suma(muestra, (c) => c.peso);
  const alcance = suma(expuestos, (x) => x.parte);
  /** Se lo llevan más o menos que a los demás. */
  const veces = (x) => ((suma(muestra, (c) => c.peso * parecido(x, c)) / total) * alcance + SUAVIZADO)
    / (suma(expuestos, (e) => e.parte * parecido(x, e)) + SUAVIZADO);
  const recientes = clausulazos.filter((t) => ahora - t.ts < VENTANA * DIA);
  const leidos = recientes.filter((t) => t.mirada).length;
  // De los que faltan por leer se supone lo normal, salvo que el feed ya diga más.
  const enVentana = leidos + Math.max(recientes.length - leidos, RITMO * faltan);
  // Entre todos tienen que sumar los clausulazos que cabe esperar en un mes.
  const deMedia = suma(expuestos, (x) => x.parte * veces(x)) / alcance || 1;
  const porJugador = ((enVentana + 0.5) * 30) / VENTANA / Math.max(alcance, conDueno, 1) / deMedia;
  return {
    propio, faltan, recientes: recientes.length, vistos: clausulazos.length,
    /** Lo más que se ha pagado, en veces su valor. null sin datos propios. */
    maximo: propio ? Math.max(...casos.map((c) => c.t.price / c.valor)) : null,
    /** Probabilidad (0–1) de que se lo lleven en un mes. */
    alMes: (x) => 1 - Math.exp(-porJugador * veces(x) * x.parte),
    /** Los que se llevaron hace poco y más se le parecen. */
    parecidos: (x) => casos.filter((c) => ahora - c.t.ts < 60 * DIA && String(c.t.playerId) !== String(x.id))
      .map((c) => ({ t: c.t, k: parecido(x, c) })).filter((c) => c.k >= 0.3).sort((a, b) => b.k - a.k).slice(0, 2).map((c) => c.t),
  };
}
export const nivelDeRiesgo = (p) => (p >= 0.3 ? 'alto' : p >= PREOCUPANTE ? 'medio' : p >= DESPRECIABLE ? 'bajo' : 'muy bajo');

/** Subidas posibles, de medio en medio, hasta el máximo de Mister. */
export function subidas(j, compra = null) {
  const c = infoClausula(j, compra);
  if (!c) return [];
  const r = [];
  for (let t = 1; c.multiplicador + t * REGLAS.tramo <= REGLAS.multiplicadorMaximo + 0.01; t++) {
    r.push({ tramos: t, nueva: Math.round(c.actual + t * REGLAS.tramo * c.base), coste: Math.round(t * REGLAS.costeTramo * c.base) });
  }
  return r;
}

/**
 * Jugadores que alguien puede pagar, de más a menos urgente.
 * @param {object} o
 * @param {number[]} o.rivales  puja máxima de cada rival
 * @param {(x: {valor, impulso, parte}) => number} o.riesgoDe  probabilidad en un mes
 * @param {Map<string, number>} o.dolor  puntos por jornada que perderías sin él
 * @param {(j) => number|null} [o.impulsoDe]  cambio de valor en tres días
 */
export function exposicion({ plantilla, rivales, riesgoDe, dolor, impulsoDe = () => null, compraDe = () => null }) {
  const llegan = (x) => rivales.filter((r) => r >= x).length;
  return plantilla.filter((j) => j.value > 0 && !estaBlindado(j)).map((j) => {
    const compra = compraDe(j);
    const c = infoClausula(j, compra);
    if (!c || !llegan(c.actual)) return null;
    const impulso = impulsoDe(j);
    const con = (clausula) => riesgoDe({ valor: j.value, impulso, parte: llegan(clausula) / rivales.length });
    const opciones = subidas(j, compra).map((s) => ({ ...s, llegan: llegan(s.nueva), riesgo: con(s.nueva) }));
    const riesgo = con(c.actual);
    const pierdes = dolor.get(String(j.id)) ?? 0;
    return {
      jugador: j, id: String(j.id), clausula: c.actual, impulso, llegan: llegan(c.actual), riesgo, pierdes, opciones,
      /** La subida más barata que deja el riesgo en un tercio o menos. null si ninguna lo consigue. */
      propuesta: opciones.find((s) => s.riesgo <= riesgo / 3) || null,
      ganancia: Math.round(c.actual - j.value),
      urgencia: riesgo * (pierdes + 0.5),
    };
  }).filter(Boolean).sort((a, b) => b.urgencia - a.urgencia || b.pierdes - a.pierdes);
}

/** Lo que se propone de entrada: pocos, con riesgo de verdad, que se noten en tu once y que quepan en el saldo. */
export function seleccionInicial(lista, presupuesto) {
  const r = new Set();
  let queda = Math.max(0, presupuesto || 0);
  for (const x of lista) {
    if (r.size === 3) break;
    if (!x.propuesta || x.riesgo < PREOCUPANTE || x.pierdes < 1 || x.propuesta.coste > queda) continue;
    r.add(x.id);
    queda -= x.propuesta.coste;
  }
  return r;
}
