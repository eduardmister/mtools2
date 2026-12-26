/**
 * Evolución del valor de mercado. Una serie es [["AAAA-MM-DD", valor], ...]
 * ordenada por fecha. Se compara por FECHA, no por posición: si faltan días, el
 * "cambio en 7 días" sigue siendo de 7 días y no de los 7 últimos registros.
 */
import { diasEntre, fechaLocal } from './texto.js';

/** Une series (la última tiene prioridad) y se queda con los últimos `maxDias`. */
export function unirSeries(series, maxDias = 400) {
  const m = new Map();
  for (const s of series) for (const [f, v] of s || []) if (f && v > 0) m.set(f, v);
  const s = [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const ultimo = s.length ? s[s.length - 1][0] : null;
  return s.filter(([f]) => diasEntre(f, ultimo) < maxDias);
}

/**
 * Una serie, en la cuarta parte de letras: su primer día y los valores seguidos,
 * en miles (0 = ese día falta). Safari deja guardar poco, y son 90 días de más de
 * 500 jugadores.
 */
export function comprimir(serie) {
  const v = [];
  for (const [f, valor] of serie) v[diasEntre(serie[0][0], f)] = valor / 1000;
  return { d: serie[0]?.[0] ?? null, v: Array.from(v, (x) => x || 0) };
}
export const descomprimir = ({ d, v }) =>
  (v || []).map((x, i) => [new Date(Date.parse(d) + i * 864e5).toISOString().slice(0, 10), Math.round(x * 1000)]).filter((x) => x[1]);

/** ¿El último dato es de hoy o de ayer? Con datos viejos no se habla de tendencias. */
export const alDia = (serie, hoy = fechaLocal()) =>
  !!serie?.length && diasEntre(serie[serie.length - 1][0], hoy) <= 1;

/** Cambio en los últimos `dias`. null si no hay un dato de esa época. */
export function cambioEn(serie, dias) {
  if (!serie || serie.length < 2) return null;
  const [fin, valor] = serie[serie.length - 1];
  const holgura = Math.max(1, Math.round(dias * 0.2));
  for (let i = serie.length - 2; i >= 0; i--) {
    const d = diasEntre(serie[i][0], fin);
    if (d < dias) continue;
    if (d > dias + holgura) return null;
    const antes = serie[i][1];
    return { cambio: valor - antes, pct: ((valor - antes) / antes) * 100, dias: d };
  }
  return null;
}

/** Cambios diarios consecutivos desde el más reciente: [{cambio, dias}]. */
const pasos = (serie) => {
  const r = [];
  for (let i = (serie?.length || 0) - 1; i > 0; i--) {
    const dias = diasEntre(serie[i - 1][0], serie[i][0]);
    if (dias > 2) break;
    r.push((serie[i][1] - serie[i - 1][1]) / dias);
  }
  return r;
};

/** Días seguidos subiendo (positivo) o bajando (negativo). */
export function racha(serie) {
  let n = 0;
  let sentido = 0;
  for (const p of pasos(serie)) {
    const s = Math.sign(p);
    if (!s || (sentido && s !== sentido)) break;
    sentido = s;
    n++;
  }
  return n * sentido;
}

/** "acelera" / "frena": el último cambio frente a la media de los tres anteriores. */
export function ritmo(serie) {
  const [ultimo, ...antes] = pasos(serie).slice(0, 4);
  if (antes.length < 3 || !(ultimo > 0)) return null;
  const media = antes.reduce((a, b) => a + b, 0) / antes.length;
  if (media <= 0) return null;
  if (ultimo / media >= 1.5) return 'acelera';
  if (ultimo / media <= 0.5) return 'frena';
  return null;
}

/** Subida media diaria reciente, en euros. */
export function subidaDiaria(serie) {
  const c = cambioEn(serie, 7) || cambioEn(serie, 3) || cambioEn(serie, 1);
  return c ? c.cambio / c.dias : null;
}

/** Cambio en tres días, en tanto por uno: lo que mejor anuncia pujas altas y clausulazos. */
export function impulso(serie) {
  const c = alDia(serie) ? cambioEn(serie, 3) : null;
  return c ? c.pct / 100 : null;
}

/** Dónde está el valor entre el mínimo y el máximo conocidos. */
export function rango(serie, valor, conocido = null) {
  const v = (serie || []).map((x) => x[1]);
  if (!valor || (v.length < 30 && !conocido)) return null;
  const max = Math.max(valor, conocido?.max || 0, ...v);
  const min = Math.min(valor, conocido?.min || Infinity, ...v);
  if (max === min) return null;
  return { max, min, desdeMax: ((valor - max) / max) * 100, posicion: ((valor - min) / (max - min)) * 100 };
}

/** Días hasta que el valor alcance lo que se pagaría de más. */
export function amortizacion(precio, valor, serie) {
  if (precio == null || !valor) return null;
  const extra = precio - valor;
  if (extra <= 0) return { dias: 0, extra: 0 };
  const alDiaria = subidaDiaria(serie);
  return { extra, alDia: alDiaria, dias: alDiaria > 0 ? Math.ceil(extra / alDiaria) : Infinity };
}
