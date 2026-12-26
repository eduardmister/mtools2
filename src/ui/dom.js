/** Utilidades de DOM. Los textos siempre entran como texto, nunca como HTML. */

/** h('div.clase', { title, onclick, ... }, hijos...) */
export function h(etiqueta, attrs, ...hijos) {
  const [tag, ...clases] = etiqueta.split('.');
  const el = document.createElement(tag || 'div');
  if (clases.length) el.className = clases.join(' ');
  return completar(el, attrs, hijos);
}
export function svg(etiqueta, attrs, ...hijos) {
  return completar(document.createElementNS('http://www.w3.org/2000/svg', etiqueta), attrs, hijos);
}
function completar(el, attrs, hijos) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x != null && x !== false));
  return el;
}

const trazo = (...d) => (tam = 14) => svg('svg', {
  width: tam, height: tam, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
}, d.map((x) => svg('path', { d: x })));

const estrella = trazo('M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z');

export const icono = {
  cerrar: trazo('M6 6l12 12M18 6L6 18'),
  cruz: trazo('M12 5v14M5 12h14'),
  tema: trazo('M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z'),
  candado: trazo('M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'),
  abierto: trazo('M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 6.6-1.6'),
  info: trazo('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 11v5', 'M12 8h.01'),
  bajar: trazo('M12 4v11', 'M7 11l5 5 5-5', 'M5 20h14'),
  favorito: (tam) => { const e = estrella(tam); e.setAttribute('fill', 'currentColor'); return e; },
};
export const marca = (tam = 22) => svg('svg', { width: tam, height: tam, viewBox: '0 0 24 24', 'aria-hidden': 'true' },
  svg('circle', { cx: 12, cy: 12, r: 11, fill: 'currentColor' }),
  svg('path', { d: 'M6.6 16.5v-9h2.2l3.2 5 3.2-5h2.2v9h-2.2v-5.2L12.6 15h-1.2l-2.6-3.7v5.2z', fill: 'var(--mst-card)' }));

/** ▲ / ▼ dibujado, para que se vea igual en todos los móviles. */
export const flecha = (n) => h(n >= 0 ? 'i.mst-sube' : 'i.mst-baja', { 'aria-hidden': 'true' });

/** Pantallas estrechas, con la misma medida que en pagina.css: MediaQueryList, o nada si el navegador no lo tiene. */
export const estrecha = () => window.matchMedia?.('(max-width: 600px)');

/** Evita que un clic en lo nuestro abra la ficha de Mister. */
export const sinPropagar = (f) => (e) => { e.preventDefault(); e.stopPropagation(); f(e); };

/** ¿El nodo lo ha puesto MisterTools? */
export const esNuestro = (n) => n.nodeType !== 1 || !!n.closest?.('[data-mst]');
/** Marca un nodo como nuestro, para reconocerlo y poder quitarlo. */
export const nuestro = (el, tipo) => { el.setAttribute('data-mst', tipo); return el; };
export const quitar = (tipo, raiz = document) => raiz.querySelectorAll(`[data-mst="${tipo}"]`).forEach((e) => e.remove());
