/**
 * Planificador de fichajes: ¿llego a pagar este precio y a quién vendo?
 * Funciones puras. Modelo:
 *
 *   puja máxima = saldo + margen × valor del equipo
 *   vender a un jugador de valor v por p, bajando antes su cláusula (reembolso r):
 *       saldo += p + r        puja máxima += p + r − margen × v
 */
import { CONFIG, REGLAS } from '../config.js';
import { estaBlindado, infoClausula, subirPorEncimaDe, valorClausula } from './clausulas.js';

const POR = 1, DF = 2, MC = 3, DL = 4;
/** Alineaciones de Mister: [defensas, medios, delanteros]. */
export const SISTEMAS = [[3, 4, 3], [3, 5, 2], [4, 3, 3], [4, 4, 2], [4, 5, 1], [5, 3, 2], [5, 4, 1]];

/** ¿Se puede hacer un once con estos jugadores? */
export function hayOnce(plantilla) {
  const n = (p) => plantilla.filter((j) => Number(j.position) === p).length;
  return n(POR) >= 1 && SISTEMAS.some(([d, m, a]) => n(DF) >= d && n(MC) >= m && n(DL) >= a);
}

/** Lo que aporta vender a un jugador. */
function aporteVenta(j, margen, factor = REGLAS.ofertaMinima, compra = null) {
  const precio = j.value * factor;
  const reembolso = infoClausula(j, compra)?.reembolso || 0;
  return { precio, reembolso, saldo: precio + reembolso, puja: precio + reembolso - margen * j.value };
}

/**
 * Cuánto duele vender a cada jugador (0 = véndelo, 100 = intocable), con los
 * motivos. Es una guía para ordenar, no una predicción.
 *
 * `extra(j)` aporta lo que se sabe fuera de Mister:
 *   { titularidad, lesionado, duda, sancionado, semana (% que se espera que cambie su valor en 7 días) }
 */
export function valorarVenta(plantilla, extra = () => ({})) {
  const medias = plantilla.map((j) => Number(j.avg) || 0);
  const tope = Math.max(...medias, 1);
  const r = new Map();
  for (const j of plantilla) {
    const x = extra(j) || {};
    const motivos = [];
    let p = 15 + ((Number(j.avg) || 0) / tope) * 60;
    if (x.lesionado) { p -= 15; motivos.push('lesionado'); }
    if (x.duda) { p -= 5; motivos.push('duda'); }
    // Una sanción dura un partido: su 0 % de esta semana no dice nada.
    if (x.sancionado) motivos.push('sancionado');
    else if (x.titularidad != null) {
      p += (x.titularidad - 60) / 5;
      if (x.titularidad < 50) motivos.push(`${x.titularidad} % de ser titular`);
    }
    if (x.semana != null) {
      p += Math.max(-12, Math.min(12, x.semana * 1.2));
      if (x.semana <= -2) motivos.push('baja de valor');
      if (x.semana >= 4) motivos.push('sube de valor');
    }
    if (j.enVenta) { p -= 10; motivos.push('ya en venta'); }
    if (j.avg != null && j.avg < tope * 0.45) motivos.push('media baja');
    r.set(String(j.id), { puntos: Math.max(0, Math.min(100, Math.round(p))), motivos });
  }
  return r;
}

/**
 * @param {object} o
 * @param {{id?, position?, value?, precio:number}} o.objetivo
 * @param {number} o.saldo
 * @param {number} o.pujaMax       deuda máxima real de Mister (ya descuenta pujas pendientes)
 * @param {number} o.margen        0,25 = 25 % del valor del equipo; Infinity = sin límite
 * @param {object[]} o.plantilla   jugadores propios, con value, position, clause, avg, enVenta
 * @param {number} [o.factor]      precio de venta respecto al valor (0,95 – 1,05)
 * @param {Set<string>} [o.intocables]
 * @param {Map} [o.valoracion]     resultado de valorarVenta
 * @param {(j) => number|null} [o.compraDe]  último precio de compra
 */
export function planificar(o) {
  const {
    objetivo, saldo, pujaMax, margen, plantilla,
    factor = REGLAS.ofertaMinima, intocables = new Set(), limite = REGLAS.limiteVentas,
    valoracion = valorarVenta(plantilla), compraDe = () => null,
  } = o;
  const precio = objetivo.precio;
  const falta = margen === Infinity ? 0 : Math.max(0, precio - pujaMax);

  const cerrar = (ventas) => {
    const suma = (k) => ventas.reduce((a, v) => a + v[k], 0);
    const quedan = plantilla.filter((j) => !ventas.some((v) => v.id === String(j.id)));
    const ids = new Set(ventas.map((v) => v.id));
    const puja = pujaMax + suma('puja');
    const saldoFinal = saldo + suma('saldo') - precio;
    const otrosEnVenta = plantilla.filter((j) => j.enVenta && !ids.has(String(j.id))).length;
    return {
      ventas,
      pujaMax: Math.round(puja),
      margen: Math.round(puja - precio),
      llega: margen === Infinity || puja >= precio,
      saldoFinal: Math.round(saldoFinal),
      reembolso: Math.round(suma('reembolso')),
      ingresos: Math.round(suma('precio')),
      once: hayOnce([...quedan, objetivo]),
      /** Cuántos hay que quitar de la venta para que quepan estos. */
      retirar: Math.max(0, ventas.length + otrosEnVenta - limite),
      /** Valor que habría que vender después para volver a saldo 0. */
      paraCuadrar: saldoFinal < 0 ? Math.ceil(-saldoFinal / factor) : 0,
      // Al cuadrado: perder a una estrella duele más que perder a dos suplentes.
      coste: ventas.reduce((a, v) => a + v.dolor ** 2 / 100, 0),
    };
  };

  if (!falta) return { falta: 0, directo: cerrar([]), opciones: [], mejorIntento: null };

  const candidatos = margen === Infinity ? [] : plantilla
    .filter((j) => j.value > 0 && !intocables.has(String(j.id)) && String(j.id) !== String(objetivo.id))
    .map((j) => ({
      id: String(j.id), jugador: j, dolor: valoracion.get(String(j.id))?.puntos ?? 50,
      ...aporteVenta(j, margen, factor, compraDe(j)),
    }))
    .filter((v) => v.puja > 0);

  const todas = [];
  const probar = (desde, elegidas) => {
    if (elegidas.length) {
      const plan = cerrar(elegidas);
      todas.push(plan);
      if (plan.llega) return; // con uno más se vendería de sobra
    }
    if (elegidas.length === Math.min(limite, CONFIG.ventasPorPlan)) return;
    for (let i = desde; i < candidatos.length; i++) probar(i + 1, [...elegidas, candidatos[i]]);
  };
  probar(0, []);

  // Cada venta de más es una molestia y cambiar a quién se tiene en venta, además,
  // hace esperar a la siguiente ronda de ofertas; quedarse sin once, inaceptable.
  const nota = (p) => p.coste + p.ventas.length * 4 + p.retirar * 15 + (p.once ? 0 : 1000);
  const llegan = todas.filter((p) => p.llega).sort((a, b) => nota(a) - nota(b) || a.margen - b.margen);

  // Fuera las que venden a todos los de otra opción mejor y a alguien más.
  const opciones = [];
  for (const p of llegan) {
    const sobra = opciones.some((q) => q.ventas.every((v) => p.ventas.some((w) => w.id === v.id)));
    if (!sobra) opciones.push(p);
    if (opciones.length === 4) break;
  }
  const mejorIntento = opciones.length ? null : todas.sort((a, b) => b.pujaMax - a.pujaMax)[0] || null;
  return { falta, directo: null, opciones, mejorIntento };
}

/** Puja máxima de un rival después de cobrar una cláusula. */
export const pujaTrasCobrar = ({ pujaMax, pago, valorJugador, margen }) =>
  (margen === Infinity ? Infinity : pujaMax + pago - margen * (valorJugador || 0));

/** Jugadores propios que alguien con esa puja máxima podría llevarse por cláusula. */
export function alAlcance(plantilla, pujaMax, compraDe = () => null) {
  return plantilla
    .filter((j) => !estaBlindado(j))
    .map((j) => ({ jugador: j, clausula: valorClausula(j) }))
    .filter((x) => x.clausula != null && x.clausula <= pujaMax)
    .map((x) => ({ ...x, proteger: subirPorEncimaDe(x.jugador, pujaMax, compraDe(x.jugador)) }))
    .sort((a, b) => (Number(b.jugador.avg) || 0) - (Number(a.jugador.avg) || 0) || b.jugador.value - a.jugador.value);
}
