/** Panel flotante (hoja inferior en el móvil) con cinco secciones. */
import { haceCuanto } from '../dominio/texto.js';
import { ajustar, ajustes, alCambiar, estado, fallo } from '../nucleo/estado.js';
import { porVer } from '../nucleo/novedades.js';
import { h, icono, marca, nuestro } from './dom.js';
import { cambiarTema } from './tema.js';
import { alIrAMister } from './ficha.js';
import { mirar, mover } from './movimiento.js';
import { capa } from './ventana.js';
import { ajustesSeccion } from './secciones/ajustes.js';
import { historial } from './secciones/historial.js';
import { mercado } from './secciones/mercado.js';
import { elegirObjetivo, planificador } from './secciones/planificador.js';
import { resumen } from './secciones/resumen.js';

const SECCIONES = {
  resumen: ['Resumen', resumen],
  planificador: ['Planificador', planificador],
  mercado: ['Mercado', mercado],
  historial: ['Historial', historial],
  ajustes: ['Ajustes', ajustesSeccion],
};
let panel = null;
let boton = null;
let salir = () => {};

/** Última lectura de cualquier dato de Mister. */
const ultimaLectura = () => Math.max(0, ...Object.values(estado.saldos).map((s) => s.visto || 0), ...[...estado.jugadores.values()].map((j) => j.visto || 0));

/** Pinta la sección activa sin perder el desplazamiento ni lo desplegado. */
export function pintarPanel() {
  if (!panel) return;
  const cuerpo = panel.querySelector('.panel-body');
  const activo = panel.getRootNode().activeElement;
  // Mientras se escribe no se repinta: se perdería el foco.
  if (activo?.tagName === 'INPUT' && cuerpo.contains(activo) && !activo.dataset.repintar) { panel.dataset.pendiente = '1'; return; }
  delete panel.dataset.pendiente;
  const antes = mirar(panel);

  const clave = SECCIONES[ajustes.seccion] ? ajustes.seccion : 'resumen';
  const mismo = panel.dataset.seccion === clave;
  const arriba = mismo ? cuerpo.scrollTop : 0;
  const abiertos = mismo ? new Set([...cuerpo.querySelectorAll('details[open]')].map((d) => d.dataset.id)) : new Set();
  const foco = mismo && cuerpo.contains(activo) ? activo.dataset.foco : null;
  const cursor = foco && activo.tagName === 'INPUT' ? activo.selectionStart : null;
  panel.dataset.seccion = clave;
  panel.querySelectorAll('.nav-tab').forEach((t) => {
    const si = t.dataset.tab === clave;
    t.classList.toggle('is-active', si);
    t.setAttribute('aria-selected', String(si));
    t.tabIndex = si ? 0 : -1;
  });
  let nodos;
  try {
    nodos = SECCIONES[clave][1](pintarPanel);
  } catch (e) {
    fallo('la sección ' + clave, e);
    nodos = [h('p.nota.neg', {}, 'Esta sección ha fallado: ' + e.message)];
  }
  cuerpo.replaceChildren(...[nodos].flat(Infinity).filter(Boolean));
  cuerpo.querySelectorAll('details').forEach((d) => { if (abiertos.has(d.dataset.id)) d.open = true; });
  cuerpo.scrollTop = arriba;
  mover(panel, antes, mismo);
  if (foco) {
    const el = cuerpo.querySelector(`[data-foco="${CSS.escape(foco)}"]`);
    el?.focus({ preventScroll: true });
    if (cursor != null) el?.setSelectionRange?.(cursor, cursor);
  }
  panel.querySelector('[data-tab="resumen"]').classList.toggle('con-novedad', clave !== 'resumen' && porVer());
  const visto = ultimaLectura();
  panel.querySelector('.frescura').textContent = visto ? 'Leído ' + haceCuanto(visto) : 'Sin datos aún';
  panel.querySelector('.jornada').textContent = estado.jornada?.numero ? 'J' + estado.jornada.numero : '';
}

export function abrirPanel(seccion) {
  if (seccion) ajustar('seccion', seccion);
  if (panel) return pintarPanel();
  const ir = (k) => { ajustar('seccion', k); pintarPanel(); };
  const claves = Object.keys(SECCIONES);
  panel = h('aside.panel', { 'aria-label': 'MisterTools' },
    h('div.sheet-handle', { 'aria-hidden': 'true' }),
    h('header.panel-header', {},
      h('div.brand', {}, marca(), h('span.brand-name', {}, 'MisterTools')),
      h('div.header-actions', {}, h('span.frescura', {}),
        h('button.icon-btn', { type: 'button', 'aria-label': 'Cambiar entre tema claro y oscuro', title: 'Cambiar tema', onclick: () => { cambiarTema(); pintarPanel(); } }, icono.tema()),
        h('button.icon-btn', { type: 'button', 'aria-label': 'Cerrar el panel', title: 'Cerrar', onclick: cerrarPanel }, icono.cerrar()))),
    h('nav.panel-nav', {
      role: 'tablist', 'aria-label': 'Secciones',
      onkeydown: (e) => {
        const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!paso) return;
        ir(claves[(claves.indexOf(panel.dataset.seccion) + paso + claves.length) % claves.length]);
        panel.querySelector('.nav-tab.is-active').focus();
      },
    }, claves.map((k) => h('button.nav-tab', { type: 'button', role: 'tab', 'data-tab': k, onclick: () => ir(k) }, SECCIONES[k][0]))),
    h('div.panel-body', { role: 'tabpanel' }),
    h('footer.panel-footer', {}, h('span', {}, 'Solo lectura · No compra ni vende'), h('span.num.jornada', {})));
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarPanel(); });
  panel.addEventListener('focusout', () => setTimeout(() => { if (panel?.dataset.pendiente) pintarPanel(); }));
  capa().append(panel);

  let espera;
  salir = alCambiar(() => { clearTimeout(espera); espera = setTimeout(pintarPanel, 250); });
  boton?.setAttribute('aria-expanded', 'true');
  pintarPanel();
}
export function cerrarPanel() {
  salir();
  panel?.remove();
  panel = null;
  boton?.setAttribute('aria-expanded', 'false');
  boton?.focus({ preventScroll: true });
}

alIrAMister(() => { if (panel) cerrarPanel(); });

export function planificarFichaje(id) {
  elegirObjetivo(id, pintarPanel);
  abrirPanel('planificador');
}

/** Las ventanas de Mister (ficha, perfil, evolución) llevan el logotipo en el centro. */
function apartarBoton() {
  const encima = [...document.querySelectorAll('.sw')].some((e) => e.offsetWidth > 0);
  if (boton.classList.contains('mst-aparte') !== encima) boton.classList.toggle('mst-aparte', encima);
}
/** Un punto en el botón cuando hay novedades sin ver. */
function avisarNovedades() {
  const hay = porVer();
  if (boton.classList.contains('mst-novedad') === hay) return;
  boton.classList.toggle('mst-novedad', hay);
  boton.setAttribute('aria-label', hay ? 'Abrir MisterTools: hay novedades' : 'Abrir MisterTools');
}
export function ponerBoton() {
  if (boton?.isConnected) { avisarNovedades(); return apartarBoton(); }
  boton = nuestro(h('button.mst-abrir', {
    type: 'button', title: 'MisterTools', 'aria-label': 'Abrir MisterTools', 'aria-expanded': 'false',
    onclick: () => (panel ? cerrarPanel() : abrirPanel()),
  }, marca(24)), 'boton');
  document.body.append(boton);
  avisarNovedades();
  apartarBoton();
}
export function quitarPanel() {
  cerrarPanel();
  boton?.remove();
  boton = null;
}
