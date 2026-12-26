/** Datos guardados en el navegador, archivo de copia, GitHub y ficheros públicos. */
import { CONFIG } from '../config.js';
import { crearIndice } from '../dominio/externo.js';
import { diasEntre, fechaDeTexto, fechaLocal } from '../dominio/texto.js';
import { anotar, depurar, ponerValores } from '../dominio/transacciones.js';
import { comprimir, descomprimir } from '../dominio/valores.js';
import { anotarRegistro, cambio, estado, fallo } from './estado.js';
import { apuntarValores, leerParte, sumarPlantilla } from './ingesta.js';

/** Lo que depende de la liga. Quien juega en varias tiene una copia de cada. */
const POR_LIGA = new Set(['transfers', 'clauses', 'players', 'squad', 'manager', 'liga', 'saldos', 'jornada', 'lecturas', 'novedades']);
let sufijo = '';
const clave = (k) => CONFIG.prefijo + k + (POR_LIGA.has(k) ? sufijo : '');
const leerLocal = (k, vacio) => {
  try { return JSON.parse(localStorage.getItem(clave(k)) || 'null') ?? vacio; } catch { return vacio; }
};

/* ---- Navegador ---- */
/** La primera liga que se abre usa los nombres de siempre; las demás, con su id detrás. */
export function elegirLiga(id) {
  if (!id) return;
  let principal = leerLocal('liga_principal', null);
  if (!principal) {
    principal = String(id);
    try { localStorage.setItem(clave('liga_principal'), JSON.stringify(principal)); } catch { /* sin espacio */ }
  }
  sufijo = principal === String(id) ? '' : '_' + id;
}
/**
 * Cuándo se leyó todo por última vez (`completa`), cuándo se intentó (`intento`)
 * y con qué versión. Se lee siempre del navegador, para que dos pestañas no repitan.
 */
export const lecturas = () => leerLocal('lecturas', {});
export function apuntarLectura(cual) {
  try { localStorage.setItem(clave('lecturas'), JSON.stringify({ ...lecturas(), [cual]: Date.now(), version: CONFIG.version })); } catch { /* sin espacio */ }
}

/** Lo que cambia de un día para otro. Con datos viejos se usa como mucho de referencia. */
const VOLATILES = ['value', 'points', 'avg', 'clause', 'clausesRanking', 'dueno', 'enVenta', 'compra', 'parte', 'blindaje', 'partido', 'puja', 'salida', 'cierre'];
/** En estos, null es un dato: sin dueño, sin lesión, sin blindaje. */
const ANULABLES = new Set(['dueno', 'parte', 'blindaje', 'puja', 'salida', 'cierre']);
const FIJOS = ['name', 'position', 'teamId', 'pointsHistory', 'rango'];

const jugadoresAGuardar = () => Object.fromEntries(
  [...estado.jugadores].map(([id, j]) => {
    const { clause, ...r } = j;
    // La respuesta de Mister trae más campos de cláusula; bastan estos.
    if (clause) r.clause = { value: clause.value, floor: clause.floor, multiplier: clause.multiplier };
    return [id, r];
  }),
);

const cadaUno = (o, f) => Object.fromEntries(Object.entries(o).map(([id, x]) => [id, f(x)]));

const PARTES = {
  history: () => cadaUno(estado.historial, ({ n, s }) => ({ n, ...comprimir(s) })),
  transfers: () => estado.transacciones,
  players: jugadoresAGuardar,
  squad: () => estado.yo.plantilla,
  manager: () => estado.yo.id,
  liga: () => estado.liga,
  saldos: () => estado.saldos,
  jornada: () => estado.jornada,
  novedades: () => estado.novedades,
};
/** Huella de lo último que se guardó de cada parte, para no reescribir lo que no cambia. */
const guardado = {};
function huella(texto) {
  let h = texto.length;
  for (let i = 0; i < texto.length; i++) h = (Math.imul(h, 31) + texto.charCodeAt(i)) | 0;
  return h;
}

function guardarYa() {
  for (const [k, dato] of Object.entries(PARTES)) {
    try {
      const texto = JSON.stringify(dato());
      const h = huella(texto);
      if (guardado[k] === h) continue;
      localStorage.setItem(clave(k), texto);
      guardado[k] = h;
    } catch (e) {
      fallo('el guardado de ' + k, e);
    }
  }
}
let espera = null;
export function guardarPronto() {
  clearTimeout(espera);
  espera = setTimeout(guardarYa, 2000);
}
export function guardarAhora() {
  clearTimeout(espera);
  guardarYa();
}

/** 0.x los guardaba sin la marca `esClausula`: sin ella saldrían repetidos. */
const clausulazosAntiguos = (c) => Object.values(c || {}).map((t) => ({ ...t, esClausula: true }));

export function cargar() {
  // Hasta la 1.0 cada valor iba con su fecha.
  estado.historial = cadaUno(leerLocal('history', {}), (x) => ({ n: x?.n, s: x?.s || descomprimir(x || {}) }));
  // 0.x guardaba los clausulazos aparte y repetía las transacciones.
  const antes = { ...leerLocal('transfers', {}) };
  clausulazosAntiguos(leerLocal('clauses', {})).forEach((t, i) => { antes['clausulazo' + i] = t; });
  estado.transacciones = depurar(antes);
  estado.yo.plantilla = leerLocal('squad', []).map(String);
  // Sin saber quién eres, tu propio equipo contaría como un rival más.
  estado.yo.id = leerLocal('manager', null);
  Object.assign(estado.liga, leerLocal('liga', {}));
  estado.saldos = leerLocal('saldos', {});
  const jornada = leerLocal('jornada', null);
  if (jornada?.inicio > Date.now()) estado.jornada = jornada;
  Object.assign(estado.novedades, leerLocal('novedades', {}));
  for (const [id, j] of Object.entries(leerLocal('players', {}))) estado.jugadores.set(id, { ...j, id });
  sumarPlantilla();
}

/* ---- Copia de datos (archivo y GitHub) ---- */
/** La de GitHub la puede leer cualquiera, también tus rivales: va sin tus pujas ni tus favoritos. */
export function crearCopia() {
  return {
    format: 3,
    generatedBy: CONFIG.version,
    generatedAt: new Date().toISOString(),
    community: { id: estado.liga.id, name: estado.liga.nombre },
    players: cadaUno(jugadoresAGuardar(), ({ puja, favorito, ...j }) => j),
    history: estado.historial,
    transfers: estado.transacciones,
    rivalBalances: estado.saldos,
  };
}

/** Jugador del formato 2 (versiones 0.x) -> formato actual. */
function convertirV2(p) {
  return {
    ...p,
    parte: leerParte(p),
    rango: p.valuesChart?.max && p.valuesChart?.min ? { max: p.valuesChart.max.value, min: p.valuesChart.min.value } : undefined,
  };
}

/**
 * Mezcla una copia con lo que ya hay. Nunca pisa un dato más reciente: los
 * valores y cláusulas de una copia de hace semanas no sustituyen a los de hoy.
 */
export function importar(copia) {
  if (!copia?.players || typeof copia.players !== 'object') throw new Error('el archivo no es una copia de MisterTools');
  const suya = copia.community?.id;
  if (suya && estado.liga.id && String(suya) !== String(estado.liga.id)) throw new Error('la copia es de otra liga');
  const deCopia = Date.parse(copia.generatedAt) || 0;
  const hoy = fechaLocal();
  /** Todos los valores de la copia, también los que ya no se guardan. */
  const enteras = new Map();

  for (const [id, crudo] of Object.entries(copia.players)) {
    const p = copia.format >= 3 ? crudo : convertirV2(crudo);
    const visto = p.visto || deCopia;
    const j = estado.jugadores.get(id) || { id };
    const masNuevo = visto > (j.visto || 0);
    for (const k of FIJOS) if (p[k] != null && (j[k] == null || masNuevo)) j[k] = p[k];
    for (const k of VOLATILES) {
      const hay = ANULABLES.has(k) ? p[k] !== undefined : p[k] != null;
      const falta = ANULABLES.has(k) ? j[k] === undefined : j[k] == null;
      if (hay && (masNuevo || falta)) j[k] = p[k];
    }
    if (masNuevo) {
      j.visto = visto;
      if (p.value != null) j.valorVisto = p.valorVisto || visto;
    }
    estado.jugadores.set(id, j);
    const puntos = (p.valuesChart?.points || [])
      .map((x) => [fechaDeTexto(x.date), x.value]).filter(([f]) => f);
    enteras.set(id, puntos);
    const recientes = puntos.filter(([f]) => diasEntre(f, hoy) < CONFIG.diasHistorico);
    if (recientes.length) apuntarValores(id, j.name, recientes);
  }
  for (const [id, h] of Object.entries(copia.history || {})) {
    if (!Array.isArray(h?.s)) continue;
    const propios = estado.historial[id]?.s || [];
    apuntarValores(id, h.n, h.s);
    apuntarValores(id, null, propios); // lo leído aquí manda sobre la copia
  }
  for (const t of [...Object.values(copia.transfers || {}), ...clausulazosAntiguos(copia.clauses)]) anotar(estado.transacciones, t);
  ponerValores(estado.transacciones, (id) => [...(enteras.get(String(id)) || []), ...(copia.history?.[id]?.s || [])]);
  for (const [id, s] of Object.entries(copia.rivalBalances || {})) {
    const nuevo = { nombre: s.nombre ?? s.name ?? null, saldo: s.saldo, pujaMax: s.pujaMax ?? s.maxBid, valor: s.valor ?? null, visto: s.visto || deCopia };
    if (nuevo.visto > (estado.saldos[id]?.visto || 0)) estado.saldos[id] = nuevo;
  }
  if (!estado.liga.nombre && copia.community) Object.assign(estado.liga, { id: copia.community.id, nombre: copia.community.name });
  const n = Object.keys(copia.players).length;
  anotarRegistro(`Copia del ${new Date(deCopia).toLocaleDateString('es-ES')} mezclada: ${n} jugadores`);
  guardarPronto();
  cambio();
  return n;
}

export function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const exportarArchivo = () =>
  descargar(`mistertools-datos-${fechaLocal()}.json`, JSON.stringify(crearCopia()), 'application/json');

/* ---- GitHub ---- */
const TOKEN = clave('gh_token');
export const hayToken = () => { try { return !!localStorage.getItem(TOKEN); } catch { return false; } };
export const guardarToken = (t) => (t ? localStorage.setItem(TOKEN, t.trim()) : localStorage.removeItem(TOKEN));

const aBase64 = (texto) => {
  const bytes = new TextEncoder().encode(texto);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Sube la copia. Antes mezcla la que hay, para no borrar lo subido desde otro dispositivo. */
export async function subirAGitHub() {
  const token = localStorage.getItem(TOKEN);
  if (!token) throw new Error('falta el token');
  const { repo, rama, fichero } = CONFIG.github;
  const url = `https://api.github.com/repos/${repo}/contents/${fichero}`;
  const pedirGit = async (accept, extra) => {
    const r = await fetch(url + (extra ? '' : `?ref=${rama}`), {
      cache: 'no-store', headers: { Authorization: `Bearer ${token}`, Accept: `application/vnd.github.${accept}+json` }, ...extra,
    });
    if (r.status === 401) throw new Error('GitHub no acepta el token (¿caducado?)');
    if (r.status === 403) throw new Error('el token no tiene permiso para escribir en el repositorio');
    return r;
  };

  let sha;
  const info = await pedirGit('object');
  if (info.ok) {
    sha = (await info.json()).sha;
    const actual = await pedirGit('raw');
    if (!actual.ok) throw new Error('no se ha podido leer la copia anterior; no se sube nada');
    importar(await actual.json());
  } else if (info.status !== 404) {
    throw new Error('GitHub ha respondido ' + info.status);
  }
  const r = await pedirGit('object', {
    method: 'PUT',
    body: JSON.stringify({
      message: `MisterTools: actualiza ${fichero} (${new Date().toISOString()})`,
      content: aBase64(JSON.stringify(crearCopia())), branch: rama, sha,
    }),
  });
  if (r.status === 409) throw new Error('otro dispositivo acaba de subir datos; vuelve a intentarlo');
  if (!r.ok) throw new Error('GitHub ha respondido ' + r.status);
  anotarRegistro('Copia subida a GitHub');
}

/* ---- Ficheros públicos ---- */
async function bajar(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url.split('/').pop()}: ${r.status}`);
  return r.json();
}

/** Titularidades, clasificación e histórico de valores (los genera el scraper). */
export async function cargarExterno() {
  const [ext, tabla, hist] = await Promise.allSettled([
    bajar(CONFIG.externoUrl), bajar(CONFIG.clasificacionUrl), bajar(CONFIG.historicoUrl),
  ]);
  if (ext.status === 'fulfilled' && !ext.value.bloqueado) {
    const e = ext.value;
    estado.externo = { indice: crearIndice(e.porNombre), total: Object.keys(e.porNombre || {}).length, generado: Date.parse(e.generatedAt) || null };
  }
  // Las clasificaciones del formato 1 eran incorrectas: no se usan.
  if (tabla.status === 'fulfilled' && tabla.value.format >= 2) estado.clasificacion = tabla.value.porEquipo || {};
  if (hist.status === 'fulfilled') estado.historico = hist.value;
  anotarRegistro(`FutbolFantasy: ${estado.externo.total} jugadores`);
  cambio();
  if (ext.status === 'rejected') throw ext.reason;
}
export const cargarCopiaRemota = async () => importar(await bajar(CONFIG.datosUrl));
