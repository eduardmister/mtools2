/**
 * El plan de fichajes: qué combinación de hasta tres jugadores mejora más tu
 * once, contando a quién hay que vender para pagarla y lo que baja el valor
 * total del club (VT). Funciones puras, con los candidatos de fichajes.js.
 */
import { CONFIG } from '../config.js';
import { IGUAL, ventasParaReunir } from './fichajes.js';
import { sumaDelOnce } from './once.js';
import { hayOnce } from './planificador.js';

/** Fichajes por plan: con uno más, las combinaciones pasan de miles a decenas de miles. */
const FICHAJES = 3;
/** Puntos por jornada a partir de los que un plan merece la pena. */
const MERECE = 0.3;
/** Planes que se proponen: cada uno hace perder al menos esta parte menos de valor que el anterior. */
const PLANES = 4;
const AHORRO = 0.3;
/** Con menos pérdida que esta no hace falta buscar otro más barato. */
const BARATO = 1e6;

const sumar = (l, f) => l.reduce((a, x) => a + f(x), 0);

/**
 * @param {object} o
 * @param {object[]} o.plantilla
 * @param {{jugador, precio, via}[]} o.candidatos
 * @param {(j) => number} o.puntosDe  puntos por jornada
 * @param {number|null} o.saldo  sin descontar tus pujas: aquí son candidatos como los demás
 * @param {(j) => number} o.ingresoDe  lo que se cobra por cada venta
 * @param {(j) => boolean} [o.sePuede]  false: no se vende
 * @param {number} [o.limite]  ventas como mucho
 * @returns {{fichajes, ventas, neto, antes, precio, pierde}[]} de más a menos puntos.
 *   `neto`: puntos por jornada que gana tu mejor once, que ahora suma `antes`;
 *   `pierde`: lo que baja el VT, por pagar más de lo que valen y vender por menos
 */
export function mejoresPlanes({ plantilla, candidatos, puntosDe, saldo, ingresoDe, sePuede = () => true, limite = 3 }) {
  const vistos = new Map();
  const puntos = (j) => {
    if (!vistos.has(j)) vistos.set(j, puntosDe(j));
    return vistos.get(j);
  };
  const antes = sumaDelOnce(plantilla, puntos)();
  if (antes == null || saldo == null) return [];
  const suman = (fichajes) => sumaDelOnce([...plantilla, ...fichajes.map((c) => c.jugador)], puntos)() - antes;

  const ingresos = plantilla.filter(sePuede).map(ingresoDe).sort((a, b) => b - a).slice(0, Math.min(limite, CONFIG.ventasPorPlan));
  const dinero = saldo + sumar(ingresos, (x) => x);
  // Cuenta también quien por sí solo no suma: puede relevar a uno que se vende caro.
  const l = candidatos.filter((c) => c.precio <= dinero)
    .map((c) => ({ c, puesto: Number(c.jugador.position), puntos: puntos(c.jugador), suma: suman([c]), precio: c.precio, pierde: c.precio - c.jugador.value }));
  // Si hay tres de su puesto mejores en todo, siempre queda uno libre que poner
  // en su lugar: ese no hace falta probarlo.
  const mejora = (a, b) => a.puesto === b.puesto && a.puntos >= b.puntos && a.precio <= b.precio && a.pierde <= b.pierde
    && (a.puntos > b.puntos || a.precio < b.precio || a.pierde < b.pierde);
  const utiles = l.filter((x) => l.filter((y) => mejora(y, x)).length < FICHAJES);

  // Varios juntos nunca suman más que por separado: `cota` es lo más que pueden dar.
  const combinaciones = [];
  const juntar = (desde, previa) => {
    for (let i = desde; i < utiles.length; i++) {
      const x = utiles[i];
      const precio = previa.precio + x.precio;
      if (precio > dinero) continue;
      const una = { fichajes: [...previa.fichajes, x.c], cota: previa.cota + x.suma, precio, minimo: previa.minimo + x.pierde };
      combinaciones.push(una);
      if (una.fichajes.length < FICHAJES) juntar(i + 1, una);
    }
  };
  juntar(0, { fichajes: [], cota: 0, precio: 0, minimo: 0 });
  combinaciones.sort((a, b) => b.cota - a.cota);

  /** Con las ventas que hacen falta. Es lo que más tarda: solo de las que aún pueden ganar. */
  const calcular = (x) => {
    if (x.neto !== undefined) return;
    const nuevos = x.fichajes.map((c) => c.jugador);
    const r = ventasParaReunir({
      plantilla: [...plantilla, ...nuevos], falta: x.precio - saldo, puntosDe: puntos, ingresoDe, limite, sePuede: (j) => !nuevos.includes(j) && sePuede(j),
    });
    x.neto = r ? r.total - antes : -Infinity;
    x.ventas = r?.ventas;
    x.pierde = r ? x.minimo + sumar(r.ventas, (j) => j.value - ingresoDe(j)) : Infinity;
  };
  /** La que más puntos da sin perder más valor que `tope`; a igualdad, la más barata. */
  const buscar = (tope) => {
    let maximo = MERECE + IGUAL;
    const llegan = [];
    for (const x of combinaciones) {
      if (x.cota < maximo - IGUAL) break;
      if (x.minimo > tope) continue;
      x.suma ??= suman(x.fichajes);
      if (x.suma < maximo - IGUAL) continue;
      calcular(x);
      if (x.pierde > tope) continue;
      llegan.push(x);
      maximo = Math.max(maximo, x.neto);
    }
    return llegan.filter((x) => x.neto >= maximo - IGUAL).sort((a, b) => a.pierde - b.pierde || b.neto - a.neto)[0] || null;
  };

  const planes = [];
  let tope = Infinity;
  while (planes.length < PLANES) {
    const x = buscar(tope);
    if (!x) break;
    planes.push({ fichajes: x.fichajes, ventas: x.ventas, neto: x.neto, antes, precio: x.precio, pierde: x.pierde });
    if (x.pierde < BARATO) break;
    tope = x.pierde * (1 - AHORRO);
  }
  return planes;
}

/**
 * En qué orden llevarlo a cabo y qué hay que quitar de en medio.
 * @param {object} plan  uno de `mejoresPlanes`
 * @param {object} o
 * @param {number} o.saldo      el de ahora, sin descontar tus pujas
 * @param {number} o.pujaMax    la que da Mister, que sí las descuenta
 * @param {number} o.margen     parte del valor del equipo que se puede deber
 * @param {{jugador, importe}[]} o.pujas  las que tienes puestas
 * @param {object[]} o.plantilla
 * @param {(j) => number} o.ingresoDe
 * @param {number} o.limite     cuántos se pueden tener en venta
 * @returns {{retirar, mantener, ahora, luego, quitar, saldo}}
 *   `retirar`: pujas de fuera del plan para las que no quedaría dinero; `mantener`: las que caben;
 *   `ahora`: los que ya se pueden pagar; `luego`: los que han de esperar a las ventas;
 *   `quitar`: { cuantos, entre } de los que están en venta, si no caben más;
 *   `saldo`: con el que se empieza la jornada si se ganan también las que caben
 */
export function pasosDelPlan(plan, { saldo, pujaMax, margen, pujas, plantilla, ingresoDe, limite }) {
  const suyos = new Set(plan.fichajes.map((c) => c.jugador.id));
  const vendidos = new Set(plan.ventas.map((j) => j.id));
  let queda = saldo - plan.precio + sumar(plan.ventas, ingresoDe);
  const retirar = [];
  const mantener = [];
  for (const p of pujas.filter((x) => !suyos.has(x.jugador.id)).sort((a, b) => a.importe - b.importe)) {
    if (p.importe <= queda) { queda -= p.importe; mantener.push(p); }
    else retirar.push(p);
  }

  // Quien se paga por su cláusula pasa a contar en el valor del equipo, y con él
  // sube lo que se puede deber: empezando por el que más vale se llega más lejos.
  let puedo = pujaMax + sumar(retirar, (p) => p.importe);
  const ahora = [];
  const luego = [];
  for (const c of [...plan.fichajes].sort((a, b) => b.jugador.value - a.jugador.value)) {
    const falta = c.precio - (c.propia || 0); // lo que ya está en una puja, Mister ya lo ha descontado
    if (falta > puedo) { luego.push(c); continue; }
    ahora.push(c);
    if (Number.isFinite(puedo)) puedo -= falta - (c.via === 'clausula' ? margen * c.jugador.value : 0);
  }

  const enVenta = plantilla.filter((j) => j.enVenta);
  const entre = enVenta.filter((j) => !vendidos.has(j.id));
  const cuantos = Math.max(0, plan.ventas.filter((j) => !j.enVenta).length + enVenta.length - limite);
  return { retirar, mantener, ahora, luego, quitar: { cuantos, entre }, saldo: queda };
}

/** Puestos (1 portero … 4 delantero) en los que, si falla uno, no queda un once completo. */
export function sinRecambio(plantilla) {
  if (!hayOnce(plantilla)) return [];
  return [1, 2, 3, 4].filter((p) => {
    const uno = plantilla.find((j) => Number(j.position) === p);
    return !hayOnce(plantilla.filter((j) => j !== uno));
  });
}
