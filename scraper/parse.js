/* ============================================================================
 * MisterTools · Lectura del HTML de FutbolFantasy
 * Funciones puras (HTML -> datos), separadas de la descarga para poder probarlas.
 * Estructura verificada sobre el HTML real el 26/12/2026.
 * ==========================================================================*/
import * as cheerio from 'cheerio';

export function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[-_]/g, ' ').replace(/[^a-z0-9\s]/g, '').trim().replace(/\s+/g, ' ');
}

const entero = (t) => {
  const m = String(t ?? '').match(/-?\d+/);
  return m ? parseInt(m[0], 10) : null;
};
const slugDe = (href) => String(href || '').match(/\/jugadores\/([^/?#]+)/)?.[1] || null;

/** "fermin-lopez-1" -> "fermin lopez" (el sufijo numérico es de desambiguación). */
export const nombreDeSlug = (slug) => normalizar(String(slug).replace(/-\d+$/, '').replace(/-/g, ' '));

/** Código de data-lesion -> gravedad legible. -1 (o ausente) = sin lesión. */
const LESION = { 0: 'baja', 1: 'duda', 2: 'recuperandose' };

/**
 * Jugadores de la página de un equipo.
 * @param {string} html
 * @param {string} equipo  slug del equipo ("real-madrid")
 * @param {Record<string,string>} nombres  slug -> nombre normalizado, para los
 *        slugs que FutbolFantasy escribe sin las letras acentuadas ("arda-gler")
 */
export function parseEquipo(html, equipo, nombres = {}) {
  const $ = cheerio.load(html);

  // Parte médico: slug -> { motivo, vuelta }
  const parte = new Map();
  $('.lesionados_wrapper .elemento.lesionado').each((_, el) => {
    const $el = $(el);
    const slug = slugDe($el.find('a.jugador').attr('href') || $el.find('a[href*="/jugadores/"]').attr('href'));
    if (!slug) return;
    parte.set(slug, {
      motivo: $el.find('.comentario .lesion').first().text().trim() || null,
      vuelta: $el.find('.rounded-card__status').first().text().trim() || null,
    });
  });

  const vistos = new Map();
  // .tipo_campo = la alineación probable con sus suplentes. Hay una segunda
  // copia de cada camiseta en la vista de "alternativas", que no la lleva.
  $('.camiseta-wrapper.tipo_campo').each((_, el) => {
    const $w = $(el);
    const $c = $w.find('a.camiseta[data-probabilidad]').first();
    const $j = $w.find('a.juggador').first(); // (sic) así se llama en su HTML
    const slug = slugDe($j.attr('href')) || slugDe($c.attr('href'));
    if (!$c.length || !slug || vistos.has(slug)) return;

    const dato = (k) => $c.attr('data-' + k);
    const prob = entero(dato('probabilidad'));
    const rival = String(dato('rival') || '').trim();
    const lugar = String(dato('locvis') || '');
    const lesion = LESION[entero(dato('lesion'))] || null;
    const valor = entero(dato('valor-mister'));
    const estado = $w.find('[class*="jerarquia-"]').first().text().trim();
    const media = parseFloat(dato('puntos-media-mister-mixto'));
    const medico = parte.get(slug);

    vistos.set(slug, {
      slug,
      ffId: ($w.attr('class') || '').match(/jugador_(\d+)/)?.[1] || null,
      nombreNorm: nombres[slug] || nombreDeSlug(slug),
      corto: normalizar($j.find('.truncate-name').first().text()) || null,
      equipo,
      probabilidad: prob != null && prob >= 0 && prob <= 100 ? prob : null,
      estado: estado && estado !== 'Sin definir' ? estado : null,
      rival: /^[A-Z]{2,4}$/.test(rival) ? rival : null,
      local: !rival || !lugar ? null : /🏠|casa/i.test(lugar) ? true : /fuera|plane/i.test(lugar) ? false : null,
      // 1 muy fácil · 2 asequible · 3 igualado · 4 difícil · 5 muy difícil
      dificultad: entero(dato('rival_dif_index')),
      edad: entero(dato('edad')),
      lesionado: lesion === 'baja' || lesion === 'duda',
      lesion,
      motivo: medico?.motivo || null,
      vuelta: medico?.vuelta || null,
      sancionado: (entero(dato('sancionado')) || 0) > 0,
      apercibido: (entero(dato('apercibido')) || 0) > 0,
      valor: valor > 0 ? valor : null,
      cambio: valor > 0 ? entero(dato('valor-diff-mister')) : null,
      media: Number.isFinite(media) && media >= 0 ? media : null,
    });
  });
  return [...vistos.values()];
}

/**
 * Clasificación. Los nombres y los números van en tablas distintas, una al lado
 * de la otra: se emparejan por número de fila.
 */
export function parseClasificacion(html) {
  const $ = cheerio.load(html);
  const filas = (t) => $(t).find('tr').toArray().map((tr) => $(tr).children('td,th'));

  const tablas = $('table').toArray();
  const nombres = tablas.find((t) => $(t).find('a[href*="/equipos/"]').length >= 10);
  const numeros = tablas.find((t) => t !== nombres && $(t).find('tr').length > 10 &&
    /^pt$/i.test($(t).find('tr').first().children().first().text().trim()));
  if (!nombres || !numeros) return {};

  const filasNum = filas(numeros);
  const cabecera = filasNum[0].toArray().map((c) => $(c).text().trim().toUpperCase());
  const col = (fila, nombre) => entero($(fila[cabecera.indexOf(nombre)]).text());

  const tabla = {};
  filas(nombres).forEach((celdas, i) => {
    const slug = celdas.find('a[href*="/equipos/"]').attr('href')?.match(/\/equipos\/([^/?#]+)/)?.[1];
    if (!slug || !filasNum[i]) return;
    tabla[normalizar(slug.replace(/-/g, ' '))] = {
      slug,
      pos: Object.keys(tabla).length + 1,
      puntos: col(filasNum[i], 'PT'),
      jugados: col(filasNum[i], 'PJ'),
      gf: col(filasNum[i], 'GF'),
      gc: col(filasNum[i], 'GC'),
    };
  });
  return tabla;
}

/** Problemas que impiden publicar la clasificación. Vacío = correcta. */
export function validarClasificacion(tabla) {
  const filas = Object.values(tabla);
  const mal = [];
  if (filas.length !== 20) mal.push(`${filas.length} equipos en vez de 20`);
  if (filas.some((f) => f.puntos == null || f.jugados == null)) mal.push('faltan puntos o partidos');
  if (filas.some((f, i) => i && f.puntos > filas[i - 1].puntos)) mal.push('los puntos no están en orden');
  if (filas.some((f) => f.puntos > f.jugados * 3)) mal.push('hay más puntos que los posibles');
  return mal;
}

/** Problemas que impiden publicar los jugadores. Vacío = correctos. */
export function validarJugadores(jugadores, equipos) {
  const mal = [];
  const parte = (f) => jugadores.filter(f).length / (jugadores.length || 1);
  const flojos = equipos.filter((e) => jugadores.filter((j) => j.equipo === e).length < 15);
  if (jugadores.length < 350) mal.push(`solo ${jugadores.length} jugadores (lo normal son 480-530)`);
  if (flojos.length > 2) mal.push('equipos casi vacíos: ' + flojos.join(', '));
  if (parte((j) => j.probabilidad != null) < 0.8) mal.push('faltan probabilidades de titularidad');
  if (parte((j) => j.rival) < 0.5) mal.push('faltan rivales');
  return mal;
}

/**
 * Añade el valor de hoy de cada jugador al histórico diario.
 * Formato compacto: { fechas: [...], valores: { slug: [miles de €, ...] } },
 * con null en los días sin dato. Repetir el mismo día sustituye el valor.
 */
export function actualizarHistorico(historico, jugadores, fecha, maxDias = 120) {
  const fechas = [...(historico?.fechas || [])];
  const previos = historico?.valores || {};
  let i = fechas.indexOf(fecha);
  if (i < 0) i = fechas.push(fecha) - 1;
  const recorte = Math.max(0, fechas.length - maxDias);

  const hoy = new Map(jugadores.filter((j) => j.valor).map((j) => [j.slug, Math.round(j.valor / 1000)]));
  const valores = {};
  for (const slug of new Set([...Object.keys(previos), ...hoy.keys()])) {
    const serie = fechas.map((_, k) => previos[slug]?.[k] ?? null);
    if (hoy.has(slug)) serie[i] = hoy.get(slug);
    const util = serie.slice(recorte);
    if (util.some((v) => v != null)) valores[slug] = util;
  }
  return { format: 1, unidad: 'miles de euros', fechas: fechas.slice(recorte), valores };
}
