/**
 * Equipos de LaLiga 2026/27: id en Mister -> código corto, nombre y códigos con
 * los que aparece en FutbolFantasy. Los ids son los que usa Mister en
 * /teams/{id}.png (comprobados con jugadores reales).
 */
import { normalizar } from './texto.js';

const E = (codigo, nombre, ...otros) => ({ codigo, nombre, codigos: [codigo, ...otros] });

export const EQUIPOS = {
  1: E('ATH', 'Athletic'),
  2: E('ATM', 'Atlético'),
  3: E('BAR', 'Barcelona'),
  4: E('BET', 'Betis'),
  5: E('CEL', 'Celta'),
  6: E('DEP', 'Deportivo'),
  8: E('ESP', 'Espanyol'),
  9: E('GET', 'Getafe'),
  12: E('LEV', 'Levante'),
  13: E('MLG', 'Málaga', 'MAL'),
  14: E('RAY', 'Rayo Vallecano'),
  15: E('RMA', 'Real Madrid', 'RMD'),
  16: E('RSO', 'Real Sociedad'),
  17: E('SEV', 'Sevilla'),
  19: E('VAL', 'Valencia'),
  20: E('VIL', 'Villarreal'),
  23: E('ELC', 'Elche'),
  48: E('ALA', 'Alavés'),
  50: E('OSA', 'Osasuna'),
  1490: E('RAC', 'Racing'),
};

const porCodigo = new Map(
  Object.values(EQUIPOS).flatMap((e) => e.codigos.map((c) => [c, e])),
);

export const equipoPorId = (id) => EQUIPOS[id] || null;
export const equipoPorCodigo = (codigo) => porCodigo.get(String(codigo || '').toUpperCase()) || null;

/** Id de equipo a partir de la URL de su escudo. */
export const idDeEscudo = (src) => String(src || '').match(/teams\/(\d+)\.png/)?.[1] || null;

/** Nombre del equipo a partir del de FutbolFantasy ("atletico" -> "Atlético"). */
export function nombreDeEquipo(slug) {
  const n = normalizar(slug);
  const e = Object.values(EQUIPOS).find((x) => { const m = normalizar(x.nombre); return m === n || m.startsWith(n) || n.startsWith(m); });
  return e?.nombre || String(slug || '');
}
