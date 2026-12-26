/**
 * Cuánto cambiará el valor de un jugador en una o dos semanas. Funciones puras.
 *
 * El valor de mercado tiene inercia: quien hoy sube un 1 % acaba la semana cerca
 * de un 5 % más arriba, y quien baja un 1 %, un 6 % más abajo. Medido con 301
 * jugadores de Mister entre septiembre y diciembre de 2026 (27.501 casos):
 *  - el cambio de hoy acierta más que el de los últimos tres o siete días;
 *  - la curva es la misma para caros y baratos, para todos los puestos, mes a mes
 *    y haya partidos o no;
 *  - en fechas que no se usaron para calcularla, a una semana falla un 3,6 % (un
 *    9,9 % si se supone que no cambia) y acierta si sube o baja 86 de cada 100
 *    veces. A dos semanas falla un 9,9 % y acierta 78.
 */
import { REGLAS } from '../config.js';

/** [cambio de hoy, y lo que cambia después: cuartil bajo, mediana y cuartil alto]. Todo en %. */
const CURVAS = {
  7: [
    [-8.9, -57.8, -48.9, -37.5], [-4.2, -29.6, -25.5, -21.8], [-2.8, -22.7, -18.1, -13.4], [-1.75, -15.7, -11.7, -7.6], [-1, -10.3, -6.4, -3.1],
    [-0.44, -6.2, -3.2, -0.1], [0, -2.1, 0.1, 1.3], [0.44, -0.1, 2.4, 3.9], [0.98, 2.2, 5.4, 7.9], [1.73, 6, 10.4, 13.7],
    [2.8, 11.1, 17.1, 22.1], [4.1, 19.7, 27.2, 32.2], [6.2, 19.9, 35.7, 48.4], [8.7, 27.3, 42.3, 55.7], [15, 45.4, 65.5, 80.9],
  ],
  14: [
    [-8.9, -71.4, -61.1, -44.3], [-4.2, -55.6, -44.8, -36.4], [-2.8, -41.8, -32.4, -19.6], [-1.75, -29.8, -20.8, -7.4], [-1, -20.1, -11, 0],
    [-0.44, -12, -5, 1], [0, -5.2, 0.3, 2.7], [0.44, -3.7, 3.5, 7.2], [0.98, -3.4, 8, 14.2], [1.73, 2.3, 17, 26],
    [2.8, 5.1, 27.6, 42.4], [4.1, 27.4, 49.8, 67], [6.2, 3.1, 46, 77.8], [8.7, 9.1, 68.5, 106.5], [15, 61.9, 120, 161],
  ],
};
/** Por debajo de este % no se puede decir que vaya a subir o a bajar. */
const ESTABLE = 1.5;
/** Los más baratos rebotan contra el valor mínimo: ahí el cambio de hoy no dice nada (medido en 7.982 casos). */
const VALOR_FIABLE = 300_000;

/**
 * @param {number|null} valor  el de hoy, en euros
 * @param {number|null} hoy    lo que ha cambiado hoy, en %
 * @param {7|14} [dias]
 * @returns {{valor, hoy, pct, bajo, alto}|null}  en %. La mitad de las veces queda entre `bajo` y `alto`.
 */
export function prever(valor, hoy, dias = 7) {
  if (!(valor > VALOR_FIABLE) || hoy == null || !Number.isFinite(hoy)) return null;
  const c = CURVAS[dias];
  const x = Math.max(c[0][0], Math.min(c[c.length - 1][0], hoy));
  const i = Math.max(1, c.findIndex((p) => p[0] >= x));
  const [a, b] = [c[i - 1], c[i]];
  const suelo = (REGLAS.valorMinimo / valor - 1) * 100;
  const en = (k) => Math.max(suelo, a[k] + ((b[k] - a[k]) * (x - a[0])) / (b[0] - a[0]));
  return { valor, hoy, bajo: en(1), pct: en(2), alto: en(3) };
}

/** 'sube' | 'baja' | 'estable' */
export const tendencia = (pct) => (pct >= ESTABLE ? 'sube' : pct <= -ESTABLE ? 'baja' : 'estable');
