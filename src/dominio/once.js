/** Mejor once posible para la próxima jornada. Funciones puras. */
import { SISTEMAS } from './planificador.js';

/**
 * Lo que cambia la puntuación según el rival, frente a la media del jugador.
 * Medido en 1.177 partidos de 105 jugadores (temporada 2026-27) y suavizado:
 * solo se notan de verdad los tres primeros, y sobre todo en porteros y defensas.
 * Columnas: contra 1.º–3.º, contra 4.º–6.º y contra el resto.
 */
const POR_RIVAL = { 1: [0.55, 1, 1.1], 2: [0.55, 1, 1.1], 3: [0.75, 1, 1.05], 4: [0.92, 0.92, 1.04] };
const EN_CASA = 1.05;
const FUERA = 0.95;
/** Sin clasificación, por la dificultad de FutbolFantasy (1 muy fácil … 5 muy difícil). */
const POR_NIVEL = { 1: 1.08, 2: 1.04, 3: 1, 4: 0.95, 5: 0.75 };

/** Puntos por partido de los jugadores con dueño, según su puesto. */
const NORMAL = { 1: 4.1, 2: 4.3, 3: 4.9, 4: 4.5 };
/** Partidos de un jugador normal que se suman a los suyos. */
const PRUDENCIA = 10;

/**
 * Puntos por partido que cabe esperar. La media sola engaña, sobre todo con
 * pocos partidos: los que llevaban más de 7,5 hicieron luego 5,6. Acercándola a
 * la de su puesto se falla un 17 % menos, y un 31 % si ha jugado tres o menos
 * (medido en 1.129 partidos; la temporada pasada apenas añade nada).
 */
export function mediaEsperada({ media, partidos = null, posicion = null }) {
  const m = Number(media) || 0;
  if (partidos == null || !NORMAL[posicion]) return m;
  return (m * partidos + NORMAL[posicion] * PRUDENCIA) / (partidos + PRUDENCIA);
}

/** @param {{pos, nivel, local}|null} rival */
export function factorRival(rival, posicion) {
  if (!rival) return 1;
  const donde = rival.local == null ? 1 : rival.local ? EN_CASA : FUERA;
  if (!rival.pos) return donde * (POR_NIVEL[rival.nivel] || 1);
  return donde * (POR_RIVAL[posicion] || POR_RIVAL[3])[rival.pos <= 3 ? 0 : rival.pos <= 6 ? 1 : 2];
}

/**
 * Puntos esperados = media esperada × probabilidad de ser titular × rival.
 * @param {{media, partidos, titularidad, baja, rival, posicion}} x  `baja`: lesion | sancion | duda | null
 */
export function puntosEsperados({ media, partidos = null, titularidad = null, baja = null, rival = null, posicion = null }) {
  if (baja === 'lesion' || baja === 'sancion') return 0;
  // Sin dato de titularidad se supone algo más de la mitad; con dudas, menos.
  const p = titularidad ?? (baja === 'duda' ? 40 : 60);
  return mediaEsperada({ media, partidos, posicion }) * (p / 100) * factorRival(rival, posicion);
}

/**
 * @param {{id, position}[]} plantilla
 * @param {(j) => number} puntosDe
 * @param {string[]} [actual]  once de ahora: a igualdad, se cambia lo menos posible
 */
export function mejorOnce(plantilla, puntosDe, actual = []) {
  const ahora = new Set(actual.map(String));
  const fichas = plantilla.map((j) => ({ jugador: j, id: String(j.id), puntos: puntosDe(j) }));
  const orden = (x) => x.puntos + (ahora.has(x.id) ? 0.01 : 0);
  const deLinea = (p) => fichas.filter((x) => Number(x.jugador.position) === p).sort((a, b) => orden(b) - orden(a));
  const [por, def, med, del] = [1, 2, 3, 4].map(deLinea);
  const suma = (l, f = (x) => x.puntos) => l.reduce((a, x) => a + f(x), 0);

  let mejor = null;
  for (const [d, m, a] of SISTEMAS) {
    if (!por.length || def.length < d || med.length < m || del.length < a) continue;
    const once = [por[0], ...def.slice(0, d), ...med.slice(0, m), ...del.slice(0, a)];
    const nota = suma(once, orden);
    if (!mejor || nota > mejor.nota) mejor = { sistema: `${d}-${m}-${a}`, once, nota, total: suma(once) };
  }
  if (!mejor) return null;
  const { sistema, once, total } = mejor;
  const capitan = [...once].sort((a, b) => b.puntos - a.puntos)[0];

  const deAhora = fichas.filter((x) => ahora.has(x.id));
  // Con menos de once conocidos no hay con qué comparar.
  const compara = deAhora.length === 11;
  const dentro = new Set(once.map((x) => x.id));
  // Se enseñan con un decimal: así la resta cuadra con lo que se ve.
  const r1 = (n) => Math.round(n * 10) / 10;
  return {
    sistema, once, total, capitan,
    diferencia: compara ? r1(r1(total) - r1(suma(deAhora))) : null,
    entran: compara ? once.filter((x) => !ahora.has(x.id)) : [],
    salen: compara ? deAhora.filter((x) => !dentro.has(x.id)) : [],
  };
}

/** Los que caben como mucho en cada línea. */
const CABEN = [1, 5, 5, 3];
/**
 * Solo la suma del mejor once, sin decir quiénes son: para probar miles de
 * plantillas seguidas.
 * @returns {(sin?: string[]) => number|null}  sin esos jugadores; null si no queda un once
 */
export function sumaDelOnce(plantilla, puntosDe) {
  const lineas = CABEN.map((_, i) => plantilla.filter((j) => Number(j.position) === i + 1)
    .map((j) => ({ id: j.id, puntos: puntosDe(j) })).sort((a, b) => b.puntos - a.puntos));
  return (sin = []) => {
    // En cada línea, lo que suman los 0, 1, 2… mejores.
    const [por, def, med, del] = lineas.map((l, i) => {
      const r = [0];
      for (const x of l) {
        if (r.length > CABEN[i]) break;
        if (!sin.includes(x.id)) r.push(r[r.length - 1] + x.puntos);
      }
      return r;
    });
    let mejor = null;
    if (por.length < 2) return null;
    for (const [d, m, a] of SISTEMAS) {
      if (def.length <= d || med.length <= m || del.length <= a) continue;
      const total = por[1] + def[d] + med[m] + del[a];
      if (mejor == null || total > mejor) mejor = total;
    }
    return mejor;
  };
}

/** id -> puntos por jornada que perdería tu mejor once sin ese jugador. */
export function puntosQueAporta(plantilla, puntosDe) {
  const con = mejorOnce(plantilla, puntosDe)?.total;
  return new Map(plantilla.map((j) => {
    const sin = mejorOnce(plantilla.filter((x) => x !== j), puntosDe)?.total;
    // Si sin él no hay once (el único portero), al menos se pierde lo que suma él.
    return [String(j.id), con == null || sin == null ? puntosDe(j) : Math.max(0, con - sin)];
  }));
}
