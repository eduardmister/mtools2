/** Todo lo que la herramienta sabe en este momento, y los ajustes del usuario. */
import { CONFIG, REGLAS, margenDeDeuda } from '../config.js';

export const estado = {
  /** id de mánager (id_uc), nombre, valor del equipo, ids de la plantilla y, si se ha visto, el once puesto */
  yo: { id: null, nombre: null, valorEquipo: null, plantilla: [], once: [], capitan: null },
  saldo: { actual: null, futuro: null, pujaMax: null },
  liga: { id: null, nombre: null, codigoDeuda: null, limiteVentas: null, cierreHoras: null },
  /** id -> jugador (ver nucleo/ingesta.js) */
  jugadores: new Map(),
  managers: new Map(),
  /** id de mánager -> { nombre, saldo, pujaMax, valor, visto } */
  saldos: {},
  /** id de jugador -> { n: nombre, s: [["AAAA-MM-DD", valor]] } */
  historial: {},
  transacciones: {},
  /** FutbolFantasy */
  externo: { indice: null, total: 0, generado: null },
  historico: { fechas: [], valores: {} },
  clasificacion: {},
  /** { numero, inicio (ms) } de la próxima jornada, y los `partidos` de las cinco siguientes: [equipo en casa, equipo fuera] */
  jornada: null,
  /** Fotos de la liga para saber qué ha cambiado (ver nucleo/novedades.js). */
  novedades: { base: null, previa: null, pujas: {}, vistas: 0, firma: '' },
  progresion: null,
  /** Sube cada vez que entran datos nuevos. */
  version: 0,
  peticiones: [],
  registro: [],
};

const PREDETERMINADOS = {
  tema: 'auto',            // auto | claro | oscuro
  indicadores: true,       // indicadores en las filas de jugadores
  verTodos: false,         // sin "+N"
  atajoAtras: true,        // tecla 1 = volver atrás
  autoActualizar: true,    // leer los datos solos cuando son viejos
  margen: 'auto',          // auto | 0 | 0.25 | 0.5 | sin-limite
  vistaAlineacion: 'titularidad',
  seccion: 'resumen',
  verValores: true,        // «Valor de tus jugadores», desplegado
  verValoresLiga: true,    // «Valor de tu liga», desplegado
  diasValores: 1,          // en cuántos días, los dos: 1 | 3 | 7 | 30
  intocables: [],
};
const CLAVE = CONFIG.prefijo + 'ajustes';

export const ajustes = { ...PREDETERMINADOS };

export function cargarAjustes() {
  try {
    const guardados = JSON.parse(localStorage.getItem(CLAVE) || 'null');
    if (guardados) {
      for (const k in PREDETERMINADOS) if (k in guardados) ajustes[k] = guardados[k];
    } else {
      // Versiones 0.x: el margen se guardaba como divisor.
      const divisor = localStorage.getItem(CONFIG.prefijo + 'divisor');
      if (divisor === '0') ajustes.margen = '0';
      if (divisor === '2') ajustes.margen = '0.5';
    }
  } catch { /* ajustes ilegibles: se usan los predeterminados */ }
}
export function ajustar(clave, valor) {
  ajustes[clave] = valor;
  try { localStorage.setItem(CLAVE, JSON.stringify(ajustes)); } catch { /* sin espacio */ }
}

/* ---- Reglas de la liga ---- */
export const margen = () => {
  if (ajustes.margen === 'sin-limite') return Infinity;
  if (ajustes.margen !== 'auto') return Number(ajustes.margen);
  return margenDeDeuda(estado.liga.codigoDeuda);
};
export const limiteVentas = () => estado.liga.limiteVentas || REGLAS.limiteVentas;
export const cierreHoras = () => estado.liga.cierreHoras ?? REGLAS.cierreClausulasHoras;

/** Puja máxima propia. `estimada` = calculada aquí, no leída de Mister. */
export function miPuja() {
  const { pujaMax, futuro, actual } = estado.saldo;
  if (pujaMax != null) return { valor: pujaMax, estimada: false };
  const s = futuro ?? actual;
  if (s != null && estado.yo.valorEquipo != null) return { valor: s + margen() * estado.yo.valorEquipo, estimada: true };
  return { valor: null, estimada: true };
}

/* ---- Avisos de cambio ---- */
const oyentes = new Set();
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
export function cambio() {
  estado.version++;
  oyentes.forEach((f) => f());
}

export function anotarRegistro(texto) {
  estado.registro.unshift({ t: Date.now(), texto });
  estado.registro.length = Math.min(estado.registro.length, 150);
}
export function fallo(donde, e) {
  console.error('[MisterTools]', donde, e);
  anotarRegistro(`Error en ${donde}: ${e?.message || e}`);
}
