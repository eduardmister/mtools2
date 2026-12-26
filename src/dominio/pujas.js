/**
 * Cuánto pujar por un jugador libre, según lo que se ha pagado en la liga.
 *
 * Muestra = fichajes a Mister con su precio de salida. La prima (lo pagado /
 * precio de salida) depende sobre todo del impulso, lo que había subido en tres
 * días: por quien no sube se paga un 3 % de más; por quien vuela, un 30 %. Lo
 * que vale el jugador también cuenta. Por eso se comparan los fichajes más
 * parecidos en las dos cosas: medido con 229 fichajes reales, acierta más que
 * mirar solo una.
 */
import { normalizar } from './texto.js';
import { esFichajeLibre } from './transacciones.js';

/** Fichajes parecidos que se comparan, y los mínimos para fiarse de ellos. */
const PARECIDOS = 30;
const MINIMO = 15;
const NIVELES_PUJA = [['justa', 'Justa', 50], ['equilibrada', 'Equilibrada', 75], ['fuerte', 'Fuerte', 90]];
/** Sin datos propios: primas del 50, 75 y 90 % según el impulso, en una liga real de 8 mánagers (2026). */
const REFERENCIA = [[0.02, [1.03, 1.1, 1.25]], [0.06, [1.07, 1.12, 1.25]], [0.12, [1.11, 1.17, 1.28]], [Infinity, [1.32, 1.65, 2.15]]];

const acotar = (x) => Math.max(-0.15, Math.min(0.35, x));
/** Lo lejos que están dos fichajes. Un 10 % de impulso pesa como valer cuatro veces más. */
function distancia(a, b) {
  const porValor = Math.log(a.valor / b.valor) / 1.4;
  const porImpulso = a.impulso == null || b.impulso == null ? 0.5 : (acotar(a.impulso) - acotar(b.impulso)) / 0.1;
  return Math.hypot(porValor, porImpulso);
}

/** @returns {{valor, prima, impulso}[]} */
export const primas = (mapa) => Object.values(mapa)
  .filter((t) => t.valor > 0 && t.price > 0 && esFichajeLibre(t))
  .map((t) => ({ valor: t.valor, prima: t.price / t.valor, impulso: t.impulso ?? null }))
  // Fuera de aquí es un valor mal fechado: no se puede ofrecer menos que la salida.
  .filter((x) => x.prima > 0.995 && x.prima < 4);

/** Lo que suele pagar de más cada mánager: nombre normalizado -> { n, prima } (mediana). */
export function primasPorManager(mapa) {
  const grupos = new Map();
  for (const t of Object.values(mapa)) {
    const [x] = primas([t]);
    if (!x) continue;
    const k = normalizar(t.toName);
    grupos.set(k, [...(grupos.get(k) || []), x.prima]);
  }
  return new Map([...grupos].map(([k, l]) => [k, { n: l.length, prima: cuantil(l.sort((a, b) => a - b), 0.5) }]));
}

function cuantil(ordenados, p) {
  const i = (ordenados.length - 1) * p;
  const k = Math.floor(i);
  return ordenados[k] + ((ordenados[k + 1] ?? ordenados[k]) - ordenados[k]) * (i - k);
}

/**
 * @param {object} o
 * @param {number} o.valor       precio de salida; si no está en el mercado, lo que vale
 * @param {number|null} [o.impulso]  cambio en tres días, en tanto por uno
 * @param {{valor, prima, impulso}[]} o.muestra
 * @param {number[]} [o.rivales]  puja máxima de cada rival
 */
export function recomendarPuja({ valor, impulso = null, muestra, rivales = [] }) {
  if (!(valor > 0)) return null;
  const lista = muestra.length < MINIMO ? null
    : muestra.map((x) => ({ p: x.prima, d: distancia(x, { valor, impulso }) }))
      .sort((a, b) => a.d - b.d).slice(0, PARECIDOS).map((x) => x.p).sort((a, b) => a - b);
  const base = REFERENCIA.find(([tope]) => (impulso ?? 0.03) < tope)[1];
  const llegan = (x) => rivales.filter((r) => r >= x).length;
  // Con un euro más que el rival más rico, nadie puede mejorarla.
  const ganaSeguro = rivales.length ? Math.max(valor, Math.max(...rivales) + 1) : Infinity;
  const opciones = NIVELES_PUJA.map(([nivel, nombre, cuota], i) => {
    const prima = lista ? cuantil(lista, cuota / 100) : base[i];
    const importe = Math.min(ganaSeguro, Math.max(valor, Math.ceil((valor * prima) / 1000) * 1000));
    return { nivel, nombre, cuota, importe, llegan: llegan(importe) };
  });
  return {
    n: lista?.length || 0,
    impulso,
    /** Dos niveles con el mismo importe no aportan nada. */
    opciones: opciones.filter((o, i) => !i || o.importe !== opciones[i - 1].importe),
    recomendada: opciones[1],
    /** Parte (0–100) de los fichajes parecidos a los que ganaría ese importe. null sin datos. */
    superaA: (importe) => (lista ? Math.round((lista.filter((p) => p <= importe / valor).length / lista.length) * 100) : null),
  };
}

/**
 * ¿Es poco lo que has pujado? `corta`: se quedaría por debajo de la puja justa,
 * la que gana la mitad de las veces.
 * @param {number} importe
 * @param {object} guia  lo que devuelve recomendarPuja
 * @returns {{gana: number|null, corta: boolean, mejor: {importe, cuota}}}  `gana`: de cada 100 parecidas
 */
export const valorarPuja = (importe, guia) =>
  ({ gana: guia.superaA(importe), corta: importe < guia.opciones[0].importe, mejor: guia.recomendada });
