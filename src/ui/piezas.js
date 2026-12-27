/** Piezas que se repiten en el panel y en las ventanas. */
import { conSigno, corto, euros, fechaCorta } from '../dominio/texto.js';
import { flecha, h, svg } from './dom.js';

export const etiqueta = (izq, der) => h('div.section-label', {}, h('span', {}, izq), der && h('span.num', {}, der));
/** Con `cifra`, el importe se anima al cambiar. */
export const linea = (nombre, valor, { tono, titulo, cifra } = {}) =>
  h('div.mini-row', { title: titulo }, h('span', {}, nombre), h('strong.num' + (tono ? '.' + tono : ''), { 'data-cifra': cifra && nombre }, valor));
/** Filas en una sola caja, con su título encima. */
export const lista = (titulo, ...filas) => h('div', {}, etiqueta(titulo), h('div.caja', {}, filas));
export const dato = (nombre, valor, titulo) =>
  h('div.kpi-box', { title: titulo }, h('div.kpi-label', {}, nombre), h('div.kpi-val.num', { 'data-cifra': nombre }, valor));
export const nota = (...t) => h('p.nota', {}, t);
export const vacio = (titulo, texto) => h('div.vacio', {}, h('strong', {}, titulo), h('p', {}, texto));
export const boton = (texto, onclick, clase = '') => h('button.boton' + clase, { type: 'button', onclick }, texto);

/** Botón que muestra el progreso y el resultado de una acción asíncrona. */
export function botonAsync(texto, accion, { haciendo = 'Un momento…', hecho = 'Hecho', clase = '' } = {}) {
  const b = boton(texto, async () => {
    b.disabled = true;
    b.textContent = haciendo;
    try {
      const r = await accion();
      b.textContent = typeof r === 'string' ? r : hecho;
    } catch (e) {
      b.textContent = 'No se ha podido: ' + e.message;
    }
    setTimeout(() => { b.disabled = false; b.textContent = texto; }, 4000);
  }, clase);
  return b;
}

/** Grupo de opciones excluyentes. */
export const segmentos = (nombre, opciones, actual, elegir) =>
  h('div.segmentos', { role: 'group', 'aria-label': nombre }, opciones.map(([valor, texto]) =>
    h('button.segmento' + (valor === actual ? '.is-active' : ''), {
      type: 'button', 'aria-pressed': String(valor === actual), onclick: () => elegir(valor),
    }, texto)));

export const variacion = (v, formato = euros) =>
  (v ? h('span.val-delta.num.' + (v.cambio >= 0 ? 'pos' : 'neg'), {}, flecha(v.cambio), conSigno(v.cambio, formato)) : null);

/** Curva del valor de mercado, con lectura al pasar el cursor o el dedo. */
export function curvaDeValor(serie) {
  if (!serie || serie.length < 3) return null;
  const W = 340, H = 96, T = 8, B = 8;
  const t = serie.map(([f]) => Date.parse(f));
  const v = serie.map((x) => x[1]);
  const [min, max] = [Math.min(...v), Math.max(...v)];
  const x = (i) => 4 + ((t[i] - t[0]) / (t[t.length - 1] - t[0] || 1)) * (W - 8);
  const y = (n) => T + (1 - (n - min) / (max - min || 1)) * (H - T - B);
  const puntos = v.map((n, i) => `${x(i).toFixed(1)},${y(n).toFixed(1)}`);
  const punto = svg('circle', { r: 4, class: 'curva-punto' });
  const guia = svg('line', { y1: 0, y2: H, class: 'curva-guia' });
  const texto = h('span.num', {});
  const marcar = (i) => {
    punto.setAttribute('cx', x(i)); punto.setAttribute('cy', y(v[i]));
    guia.setAttribute('x1', x(i)); guia.setAttribute('x2', x(i));
    texto.textContent = `${fechaCorta(t[i] + 432e5)} · ${euros(v[i])}`;
  };
  marcar(v.length - 1);
  const mover = (e) => {
    const r = dibujo.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let mejor = 0;
    for (let i = 1; i < v.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(mejor) - px)) mejor = i;
    marcar(mejor);
  };
  const dibujo = svg('svg', {
    viewBox: `0 0 ${W} ${H}`, class: 'curva', role: 'img',
    'aria-label': `Valor entre ${fechaCorta(t[0])} y ${fechaCorta(t[t.length - 1])}: mínimo ${euros(min)}, máximo ${euros(max)}`,
    onpointermove: mover, onpointerdown: mover, onpointerleave: () => marcar(v.length - 1),
  }, svg('polygon', { points: `${x(0)},${H} ${puntos.join(' ')} ${x(v.length - 1)},${H}`, class: 'curva-area' }),
  svg('polyline', { points: puntos.join(' '), class: 'curva-linea' }), guia, punto);
  return h('div.curva-caja', {},
    h('div.section-label', {}, h('span', {}, 'Valor de mercado'), texto), dibujo,
    h('div.curva-pie.num', {}, h('span', {}, 'mín. ' + corto(min)), h('span', {}, 'máx. ' + corto(max))));
}
