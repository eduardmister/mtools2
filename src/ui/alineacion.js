/** Pantalla de alineación: vista por jugador, resumen y avisos del once. */
import { CONFIG } from '../config.js';
import { idDeEscudo } from '../dominio/equipos.js';
import { corto, decimal } from '../dominio/texto.js';
import { bajaDe, fichaExterna, miPlantilla, previsionDe, rivalDe, valorDe, variacionHoy } from '../nucleo/consultas.js';
import { ajustar, ajustes, estado } from '../nucleo/estado.js';
import { h, icono, sinPropagar } from './dom.js';
import { abrirFicha } from './ficha.js';
import { exportarPlantilla } from './csv.js';
import { colocar } from './filas.js';
import { abrirMejorOnce, resumenOnce } from './once.js';
import { nota } from './piezas.js';
import { abrirVentana } from './ventana.js';

const VISTAS = { titularidad: 'Titularidad', puntos: 'Puntos', mercado: 'Mercado', riesgo: 'Riesgo' };

function leerOnce() {
  return [...document.querySelectorAll('button.lineup-player[data-id_player]')].map((boton) => {
    const id = boton.getAttribute('data-id_player');
    const nombre = boton.querySelector('.name')?.textContent.trim() || null;
    const escudo = boton.querySelector('img.team-logo, .team-logo');
    const equipoId = Number(idDeEscudo(escudo?.getAttribute('src'))) || null;
    const j = estado.jugadores.get(id) || { id };
    j.name ||= nombre;
    if (equipoId) j.teamId ||= equipoId;
    j.position ||= Number(boton.getAttribute('data-position')) || undefined;
    estado.jugadores.set(id, j);
    const ext = j.name ? fichaExterna(j.name, { equipoId: j.teamId, valor: j.value }) : null;
    return {
      id, boton, j, ext, nombre: nombre || j.name, valor: valorDe(j, ext), baja: bajaDe(j, ext),
      capitan: !!boton.querySelector('.captain-badge'),
      media: j.avg || ext?.media || j.pointsHistory?.[0]?.avg || null,
      titular: boton.closest('.lineup-starting') != null || !boton.closest('.lineup-bench, .lineup-substitutes'),
    };
  });
}

const tonoTitular = (p) => (p >= CONFIG.titularidad.alta ? 'pos' : p >= CONFIG.titularidad.media ? 'medio' : 'neg');

function marcaDe(x, vista) {
  if (vista === 'puntos') return x.media ? [decimal(Number(x.media)), 'mute'] : null;
  if (vista === 'mercado') {
    const v = variacionHoy(x.id, x.valor, x.ext);
    return v ? [(v.cambio > 0 ? '▲' : v.cambio < 0 ? '▼' : '=') + corto(Math.abs(v.cambio)), v.cambio >= 0 ? 'pos' : 'neg'] : null;
  }
  if (vista === 'riesgo') {
    if (x.baja && !x.baja.suave) return { sancion: ['SAN', 'neg'], duda: ['DUDA', 'medio'] }[x.baja.tipo] || ['LES', 'neg'];
    const p = x.ext?.probabilidad;
    if (p == null) return null;
    return p < CONFIG.titularidad.media ? ['Alto', 'neg'] : p < CONFIG.titularidad.alta ? ['Medio', 'medio'] : ['OK', 'pos'];
  }
  const p = x.ext?.probabilidad;
  return p == null ? null : [p + '%', tonoTitular(p)];
}

function avisos(once) {
  const r = [];
  const nombres = (l) => l.map((x) => x.nombre).join(', ');
  const { alta, media } = CONFIG.titularidad;
  const bajas = once.filter((x) => x.baja && !x.baja.suave);
  if (bajas.length) r.push(['neg', `Bajas o dudas: ${bajas.map((x) => `${x.nombre} (${x.baja.texto.toLowerCase()})`).join(', ')}.`]);
  const cap = once.find((x) => x.capitan);
  if (cap?.ext?.probabilidad < alta) r.push([cap.ext.probabilidad < media ? 'neg' : 'medio', `Tu capitán, ${cap.nombre}, tiene un ${cap.ext.probabilidad} % de ser titular.`]);
  const dudas = once.filter((x) => x.ext?.probabilidad < media && !bajas.includes(x));
  if (dudas.length) r.push([dudas.length >= 3 ? 'neg' : 'medio', `Con menos del ${media} % de ser ${dudas.length === 1 ? 'titular' : 'titulares'}: ${nombres(dudas)}.`]);
  const porRival = {};
  for (const x of once) { const v = rivalDe(x.j, x.ext); if (v) (porRival[v.nombre] ||= []).push(x); }
  for (const [rival, l] of Object.entries(porRival)) if (l.length >= 3) r.push(['mute', `${l.length} juegan contra el mismo rival (${rival}): ${nombres(l)}.`]);
  const sin = once.filter((x) => x.ext?.probabilidad == null);
  if (sin.length) r.push(['mute', `Sin datos de titularidad: ${nombres(sin)}.`]);
  return r;
}

export function pintarAlineacion() {
  const campo = document.querySelector('.lineup-starting');
  if (!campo?.parentNode) return;
  const jugadores = leerOnce();
  if (!jugadores.length) return;

  for (const x of jugadores) {
    const m = marcaDe(x, ajustes.vistaAlineacion) || ['—', 'mute'];
    if (getComputedStyle(x.boton).position === 'static') x.boton.style.position = 'relative';
    colocar(x.boton, 'marca', m.join(), () => h('span.mst-marca.mst-m-' + m[1], {
      title: `${x.nombre}: ver detalle`, onclick: sinPropagar(() => abrirFicha(x.id)),
    }, m[0]));
  }

  const once = jugadores.filter((x) => x.titular).slice(0, 11);
  // El once puesto, para compararlo con el mejor. Solo si es el tuyo.
  const mios = new Set(estado.yo.plantilla);
  if (once.length === 11 && once.every((x) => mios.has(x.id))) {
    estado.yo.once = once.map((x) => x.id);
    estado.yo.capitan = once.find((x) => x.capitan)?.id || null;
  }
  const mejor = resumenOnce();
  const conDato = once.filter((x) => x.ext?.probabilidad != null);
  const suma = (l, f) => l.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const conMedia = once.filter((x) => x.media);
  const cifras = [
    ['Titulares probables', `${conDato.filter((x) => x.ext.probabilidad >= CONFIG.titularidad.alta).length} de ${once.length}`],
    conDato.length && ['Titularidad media', Math.round(suma(conDato, (x) => x.ext.probabilidad) / conDato.length) + ' %'],
    conMedia.length && ['Puntos esperados', decimal(suma(once, (x) => previsionDe(x.j).puntos)), 'Lo que cabe esperar de su media × probabilidad de ser titular, según el rival y el campo. Sin el extra del capitán'],
    ['Valor del once', corto(suma(once, (x) => x.valor))],
  ].filter(Boolean);
  const lista = avisos(once);

  const firma = JSON.stringify([ajustes.vistaAlineacion, cifras, lista, miPlantilla().length, mejor && [mejor.titulo, mejor.detalle]]);
  colocar(campo.parentNode, 'alineacion', firma, () => h('div.mst-caja', {},
    h('div.mst-barra', {},
      Object.entries(VISTAS).map(([k, t]) => h('button.mst-vista' + (k === ajustes.vistaAlineacion ? '.mst-on' : ''), {
        type: 'button', 'aria-pressed': String(k === ajustes.vistaAlineacion),
        onclick: sinPropagar(() => { ajustar('vistaAlineacion', k); pintarAlineacion(); }),
      }, t)),
      h('button.mst-vista.mst-csv', {
        type: 'button', title: 'Descargar tu plantilla para Excel', 'aria-label': 'Descargar tu plantilla en CSV', onclick: sinPropagar(() => { try { exportarPlantilla(); } catch (e) { abrirVentana('Plantilla en CSV', nota('No se ha podido: ' + e.message + '.')); } }),
      }, icono.bajar(12), h('span', {}, 'CSV'))),
    h('div.mst-cifras', {}, cifras.map(([n, v, t]) => h('div', { title: t }, h('b', {}, v), h('span', {}, n)))),
    mejor && h('button.mst-mejor', { type: 'button', onclick: sinPropagar(abrirMejorOnce) },
      h('span', {}, h('b', {}, mejor.mejora ? 'Puedes mejorar tu once: ' : 'Mejor once: ', mejor.titulo), h('small', {}, mejor.detalle)), h('span.mst-ver', {}, 'Ver')),
    lista.length > 0 && h('ul.mst-avisos', {}, lista.map(([tono, t]) => h('li', {}, h('i.mst-punto.mst-p-' + tono, { 'aria-hidden': 'true' }), t)))), (n) => campo.before(n));
}
