/** Capa propia (Shadow DOM): los estilos de Mister no la tocan, ni al revés. */
import estilos from './capa.css';
import { h, icono, nuestro } from './dom.js';

let raiz = null;

export function capa() {
  if (raiz?.host.isConnected) return raiz;
  const host = nuestro(document.createElement('div'), 'capa');
  raiz = host.attachShadow({ mode: 'open' });
  raiz.append(h('style', {}, estilos));
  // Que los atajos de teclado de la web no salten al escribir en el panel.
  for (const ev of ['keydown', 'keyup', 'keypress']) host.addEventListener(ev, (e) => e.stopPropagation());
  document.body.append(host);
  return raiz;
}
export function quitarCapa() {
  raiz?.host.remove();
  raiz = null;
}

/** Todas: puede haber una encima de otra. */
export const cerrarVentanas = () => raiz?.querySelectorAll('.fondo').forEach((e) => e.remove());

/** Ventana modal (hoja inferior en el móvil). Devuelve cómo cerrarla y cómo cambiar lo que enseña. */
export function abrirVentana(titulo, ...contenido) {
  const antes = document.activeElement;
  const cerrar = () => { fondo.remove(); antes?.focus?.({ preventScroll: true }); };
  const boton = h('button.icon-btn', { type: 'button', 'aria-label': 'Cerrar', onclick: cerrar }, icono.cerrar());
  const cuerpo = h('div.panel-body', {}, contenido);
  const fondo = h('div.fondo', {
    onclick: (e) => { if (e.target === fondo) cerrar(); },
    onkeydown: (e) => { if (e.key === 'Escape') cerrar(); },
  }, h('section.ventana', { role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
    h('header.panel-header', {}, h('h2.brand-name', {}, titulo), boton),
    cuerpo));
  capa().append(fondo);
  boton.focus({ preventScroll: true });
  return {
    cerrar,
    cambiar(...nuevo) {
      const y = cuerpo.scrollTop;
      cuerpo.replaceChildren(...h('div', {}, nuevo).childNodes);
      cuerpo.scrollTop = y;
    },
  };
}
