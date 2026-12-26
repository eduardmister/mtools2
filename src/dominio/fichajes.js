/**
 * A quién fichar, para sumar puntos o para ganar dinero. Funciones puras.
 * Candidato: { jugador, precio, via }, donde `via` es
 *   mercado   está libre y se puja por él
 *   oferta    lo vende otro mánager, que tiene que aceptar
 *   clausula  se paga su cláusula y no hace falta que nadie acepte
 */
import { CONFIG } from '../config.js';
import { mejorOnce, sumaDelOnce } from './once.js';

/** Menos que esto por jornada no se nota. */
const PUNTOS_MINIMOS = 0.1;
/** Menos que esto no compensa el riesgo de equivocarse. */
const EUROS_MINIMOS = 50_000;
/** Diferencias de menos de media décima no se ven: entonces decide el dinero. */
export const IGUAL = 0.05;
/** Combinaciones de ventas que se comprueban a fondo, como mucho, por cada fichaje. */
const A_FONDO = 200;

/**
 * A quién vender para reunir `falta` euros perdiendo los menos puntos posibles.
 * @param {object} o
 * @param {object[]} o.plantilla
 * @param {number} o.falta
 * @param {(j) => number} o.puntosDe
 * @param {(j) => number} o.ingresoDe  lo que se cobra por cada uno
 * @param {(j) => boolean} [o.sePuede]  false: no se vende
 * @param {number} [o.limite]  ventas como mucho
 * @returns {{ventas: object[], total: number}|null}  `total`: puntos del mejor once que queda
 */
export function ventasParaReunir({ plantilla, falta, puntosDe, ingresoDe, sePuede = () => true, limite = 3 }) {
  const sin = sumaDelOnce(plantilla, puntosDe);
  const total = sin();
  if (total == null) return null;
  if (!(falta > 0)) return { ventas: [], total };
  const l = plantilla.filter(sePuede).map((j) => ({ j, ingreso: ingresoDe(j), pierde: total - (sin([j.id]) ?? -Infinity) }))
    .filter((x) => x.ingreso > 0 && Number.isFinite(x.pierde)).sort((a, b) => b.ingreso - a.ingreso);

  const tope = Math.min(limite, CONFIG.ventasPorPlan);
  const grupos = [];
  const juntar = (desde, grupo, ingreso, pierde) => {
    if (ingreso >= falta) { grupos.push({ grupo, ingreso, pierde: Math.round(pierde / IGUAL) }); return; } // con uno más se vendería de sobra
    const quedan = tope - grupo.length;
    for (let i = desde; i < l.length; i++) {
      if (ingreso + quedan * l[i].ingreso < falta) break; // van de más a menos: con los que siguen tampoco se llega
      juntar(i + 1, [...grupo, l[i].j], ingreso + l[i].ingreso, pierde + l[i].pierde);
    }
  };
  juntar(0, [], 0, 0);
  // Vender a varios nunca quita menos que la suma de lo de cada uno: se prueban
  // por ese orden y se para cuando los que faltan ya no pueden mejorar. A
  // igualdad, pocas ventas y por lo justo: Mister paga menos de lo que valen.
  grupos.sort((a, b) => a.pierde - b.pierde || a.grupo.length - b.grupo.length || a.ingreso - b.ingreso);
  let mejor = null;
  for (const { grupo, pierde } of grupos.slice(0, A_FONDO)) {
    if (mejor && total - (pierde - 0.5) * IGUAL <= mejor.total + IGUAL) break;
    const queda = sin(grupo.map((j) => j.id));
    if (queda != null && (!mejor || queda > mejor.total + IGUAL)) mejor = { ventas: grupo, total: queda };
  }
  return mejor;
}

/**
 * Los fichajes que mejorarían tu once, contando a quién tendrías que vender para
 * no empezar la jornada en negativo. De más a menos.
 * @param {object[]} plantilla
 * @param {{jugador, precio, via, propia?}[]} candidatos  `propia`: lo que ya tienes en una puja por él
 * @param {(j) => number} puntosDe  puntos por jornada
 * @param {{saldo: number|null, ingresoDe, sePuede?, limite?}} [dinero]  sin saldo no se cuentan ventas
 * @returns {object[]} candidatos con `suma` (puntos por jornada solo por tenerlo),
 *   `ventas` (a quién vender), `neto` (puntos por jornada con esas ventas) y
 *   `fuera` (a quién quitaría el sitio, si es a uno solo)
 */
export function paraElOnce(plantilla, candidatos, puntosDe, dinero = {}) {
  const vistos = new Map();
  const puntos = (j) => {
    if (!vistos.has(j)) vistos.set(j, puntosDe(j));
    return vistos.get(j);
  };
  const base = mejorOnce(plantilla, puntos);
  const titulares = base?.once.map((x) => x.id);
  const r = [];
  for (const c of candidatos) {
    const todos = [...plantilla, c.jugador];
    const con = base && mejorOnce(todos, puntos, titulares);
    // Sin once completo no hay con qué comparar: cuenta lo que hace él.
    const suma = con ? con.total - base.total : puntos(c.jugador);
    if (suma < PUNTOS_MINIMOS) continue;
    const falta = dinero.saldo == null ? 0 : c.precio - dinero.saldo - (c.propia || 0);
    const plan = con && falta > 0
      ? ventasParaReunir({ ...dinero, plantilla: todos, falta, puntosDe: puntos, sePuede: (j) => j !== c.jugador && (dinero.sePuede?.(j) ?? true) })
      : { ventas: [], total: con?.total };
    r.push({
      ...c, suma, fuera: con?.salen.length === 1 ? con.salen[0].jugador : null,
      ventas: plan?.ventas || null, neto: !plan ? -Infinity : con ? plan.total - base.total : suma,
    });
  }
  return r.sort((a, b) => b.neto - a.neto || a.precio - b.precio);
}
/** ¿Compensa? Con las ventas que hacen falta, tu once sigue ganando. */
export const compensa = (c) => c.neto >= PUNTOS_MINIMOS;

/**
 * Los que dentro de unos días valdrán más de lo que cuestan hoy, de más a menos.
 * Probado con 245 fichajes a Mister de una liga real: los que salían con ganancia
 * valían una semana después más de lo que se pagó tres de cada cuatro veces; los
 * que salían con pérdida, una de cada cinco.
 * @param {(j) => {valor, pct, bajo, alto}|null} preverDe
 */
export function paraGanar(candidatos, preverDe) {
  return candidatos.map((c) => {
    const p = preverDe(c.jugador);
    const valdra = p && p.valor * (1 + p.pct / 100);
    return { ...c, prevision: p, valdra, gana: p ? valdra - c.precio : null };
  }).filter((c) => c.gana >= EUROS_MINIMOS).sort((a, b) => b.gana - a.gana);
}
