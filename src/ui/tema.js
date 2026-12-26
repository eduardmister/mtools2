/** Tema claro u oscuro. En automático, el que tenga la página de Mister. */
import { ajustes, ajustar } from '../nucleo/estado.js';

function fondoOscuro() {
  for (const el of [document.body, document.documentElement]) {
    const c = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number);
    if (!c || c[3] === 0) continue;
    return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 < 0.45;
  }
  return false;
}
export const temaActual = () =>
  (ajustes.tema === 'auto' ? (fondoOscuro() ? 'oscuro' : 'claro') : ajustes.tema);

export function aplicarTema() {
  const t = temaActual();
  if (document.documentElement.getAttribute('data-mst-tema') !== t) document.documentElement.setAttribute('data-mst-tema', t);
}
export function cambiarTema() {
  ajustar('tema', temaActual() === 'oscuro' ? 'claro' : 'oscuro');
  aplicarTema();
}
