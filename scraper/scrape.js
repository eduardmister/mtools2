/* ============================================================================
 * MisterTools · Scraper de FutbolFantasy (GitHub Actions, una vez al día)
 * Solo lee páginas públicas. No toca Mister.
 *
 * Escribe en la raíz del repo:
 *   externo.json        titularidad, rival, lesiones, valor y variación del día
 *   clasificacion.json  clasificación de LaLiga
 *   historico.json      valor diario de cada jugador (últimos 120 días)
 *
 * Si algo no cuadra NO se pisa el último fichero bueno: se avisa y el proceso
 * termina con error, para que GitHub mande el correo de fallo.
 *
 * Pruebas sin red:  node scrape.js --desde carpeta-con-html --salida carpeta
 * ==========================================================================*/
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  actualizarHistorico, parseClasificacion, parseEquipo, validarClasificacion, validarJugadores,
} from './parse.js';

const AQUI = dirname(fileURLToPath(import.meta.url));
const opcion = (n) => { const i = process.argv.indexOf(n); return i > 0 ? resolve(process.argv[i + 1]) : null; };
const DESDE = opcion('--desde');
const SALIDA = opcion('--salida') || resolve(AQUI, '..');

const WEB = 'https://www.futbolfantasy.com/laliga/';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const PAUSA = 1500;
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function pagina(ruta) {
  if (DESDE) return readFileSync(join(DESDE, ruta.split('/').pop() + '.html'), 'utf8');
  for (let intento = 1; ; intento++) {
    try {
      const r = await fetch(WEB + ruta, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) });
      if (r.ok) return await r.text();
      throw new Error('HTTP ' + r.status);
    } catch (e) {
      if (intento >= 3) throw new Error(`${ruta}: ${e.message}`);
      await dormir(PAUSA * 2 * intento);
    }
  }
}

const leer = (nombre) => {
  const f = join(SALIDA, nombre);
  try { return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; } catch { return null; }
};
/** JSON con una entrada por línea: ocupa poco y el diff de git se entiende. */
const escribir = (nombre, datos, clave) => {
  const { [clave]: mapa, ...resto } = datos;
  const lineas = Object.entries(mapa).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v));
  const cabeza = JSON.stringify(resto).slice(0, -1);
  writeFileSync(join(SALIDA, nombre), `${cabeza},\n${JSON.stringify(clave)}:{\n${lineas.join(',\n')}\n}}\n`);
  console.log(`${nombre}: ${lineas.length} entradas`);
};

async function main() {
  const fallos = [];
  const generatedAt = new Date().toISOString();
  const nombres = JSON.parse(readFileSync(join(AQUI, 'nombres.json'), 'utf8'));

  // La clasificación va primero: de ella sale la lista de equipos, así no hay
  // que tocar el código cuando suben y bajan de categoría.
  const tabla = parseClasificacion(await pagina('clasificacion'));
  const malTabla = validarClasificacion(tabla);
  if (malTabla.length) fallos.push('clasificación: ' + malTabla.join('; '));
  else escribir('clasificacion.json', { format: 2, fuente: 'futbolfantasy', generatedAt, total: 20, porEquipo: tabla }, 'porEquipo');

  const deReserva = Object.values(leer('clasificacion.json')?.porEquipo || {}).map((e) => e.slug).filter(Boolean);
  const equipos = malTabla.length ? deReserva : Object.values(tabla).map((e) => e.slug);

  const jugadores = [];
  for (const equipo of equipos) {
    if (!DESDE) await dormir(PAUSA);
    try {
      const lista = parseEquipo(await pagina('equipos/' + equipo), equipo, nombres);
      console.log(`${equipo}: ${lista.length} jugadores`);
      jugadores.push(...lista);
    } catch (e) {
      console.error('Error en', equipo, '-', e.message);
    }
  }

  const malJug = validarJugadores(jugadores, equipos);
  if (malJug.length) fallos.push('jugadores: ' + malJug.join('; '));
  else {
    // Dos jugadores con el mismo nombre no deben pisarse.
    const porNombre = {};
    for (const j of jugadores) porNombre[porNombre[j.nombreNorm] ? `${j.nombreNorm} ${j.equipo}` : j.nombreNorm] = j;
    escribir('externo.json', { format: 3, fuente: 'futbolfantasy', generatedAt, total: jugadores.length, porNombre }, 'porNombre');
    escribir('historico.json', actualizarHistorico(leer('historico.json'), jugadores, generatedAt.slice(0, 10)), 'valores');
  }

  if (fallos.length) {
    console.error('\nNO se han actualizado todos los ficheros. Puede que la web haya cambiado:');
    fallos.forEach((f) => console.error(' - ' + f));
    process.exitCode = 1;
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
