/**
 * Movimiento del panel. Al repintar se crean nodos nuevos, así que una transición de CSS no llega a verse:
 * se mira cómo estaba todo antes (`mirar`) y, ya pintado, se anima desde ahí (`mover`).
 * Sin animación, lo pintado ya es lo correcto.
 *
 * Duraciones, curva y efecto adaptados de «tabs sliding», «number subtle change» y «progress bar»
 * de transitions.dev (https://transitions.dev).
 */
import { cifrasDistintas } from '../dominio/texto.js';
import { h } from './dom.js';

const CURVA = 'cubic-bezier(.22, 1, .36, 1)';
const MS = { pestana: 250, cifra: 455, avance: 400 };

const quieto = () => !Element.prototype.animate || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const grupos = (raiz) => [...raiz.querySelectorAll('.panel-nav, .segmentos')];
const cifras = (raiz) => [...raiz.querySelectorAll('[data-cifra]')];
const nombre = (grupo) => grupo.getAttribute('aria-label');

/** Cifras a medio cambiar: de qué texto vienen y desde cuándo. */
const cambiando = new WeakMap();

/** Bordes de la píldora activa, medidos desde su grupo. Vale también a mitad de camino. */
function pildora(grupo) {
  const activa = grupo.querySelector('.is-active');
  if (!activa) return null;
  const g = grupo.getBoundingClientRect();
  const b = activa.getBoundingClientRect();
  const { left, right } = getComputedStyle(activa, '::before');
  return { activa, izq: b.left - g.left + (parseFloat(left) || 0), der: b.right - g.left - (parseFloat(right) || 0) };
}
function parteHecha(raiz) {
  const barra = raiz.querySelector('.avance i');
  const total = barra?.parentElement.getBoundingClientRect().width;
  return total ? { barra, parte: (barra.getBoundingClientRect().width / total) * 100 } : null;
}

/** Cómo está el panel antes de repintarlo. */
export function mirar(raiz) {
  if (quieto()) return null;
  return {
    pildoras: new Map(grupos(raiz).map((g) => [nombre(g), pildora(g)])),
    cifras: new Map(cifras(raiz).map((el) => [el.dataset.cifra, { texto: el.textContent, ...cambiando.get(el) }])),
    avance: parteHecha(raiz)?.parte,
  };
}

/** Anima lo que ha cambiado desde `antes`. Si se ha pasado a otra sección, solo la barra de secciones. */
export function mover(raiz, antes, mismaSeccion) {
  if (!antes) return;
  for (const g of grupos(raiz)) {
    if (mismaSeccion || g.matches('.panel-nav')) deslizar(pildora(g), antes.pildoras.get(nombre(g)));
  }
  if (!mismaSeccion) return;
  for (const el of cifras(raiz)) {
    const a = antes.cifras.get(el.dataset.cifra);
    if (!a) continue;
    if (a.texto !== el.textContent) cambiarCifra(el, a.texto, performance.now());
    // Se ha repintado a mitad del cambio: sigue por donde iba.
    else if (a.de != null && performance.now() - a.inicio < MS.cifra) cambiarCifra(el, a.de, a.inicio);
  }
  const ahora = parteHecha(raiz);
  if (ahora && antes.avance != null && Math.abs(ahora.parte - antes.avance) > 0.1) {
    ahora.barra.animate([{ width: antes.avance + '%' }, { width: ahora.parte + '%' }], { duration: MS.avance, easing: CURVA });
  }
}

function deslizar(ahora, antes) {
  if (!ahora || !antes) return;
  const izq = antes.izq - ahora.izq;
  const der = ahora.der - antes.der;
  if (Math.abs(izq) < 1 && Math.abs(der) < 1) return;
  const { left, right } = getComputedStyle(ahora.activa, '::before');
  ahora.activa.animate(
    [{ left: parseFloat(left) + izq + 'px', right: parseFloat(right) + der + 'px' }, { left, right }],
    { duration: MS.pestana, easing: CURVA, pseudoElement: '::before' },
  );
}

/** Solo se mueven las cifras distintas: hacia arriba si el número sube y hacia abajo si baja. */
function cambiarCifra(el, de, inicio) {
  const a = el.textContent;
  const { sube, partes } = cifrasDistintas(de, a);
  if (!partes) return;
  const lado = sube ? 1 : -1;
  const opciones = { duration: MS.cifra, easing: CURVA, fill: 'both' };
  const fuera = (n) => ({ transform: `translateY(${0.14 * n}em)`, opacity: 0, filter: 'blur(.042em)' });
  const dentro = { transform: 'none', opacity: 1, filter: 'none' };
  const animaciones = [];
  el.replaceChildren(...partes.map(({ texto, antes }) => {
    if (antes == null) return texto;
    const nueva = h('span', {}, texto);
    // La cifra vieja va en un ::before: así el texto que se lee o se copia es siempre el nuevo.
    const hueco = h('span.cifra', { 'data-antes': antes }, nueva);
    animaciones.push([nueva, [fuera(lado), dentro], opciones], [hueco, [dentro, fuera(-lado)], { ...opciones, pseudoElement: '::before' }]);
    return hueco;
  }));
  cambiando.set(el, { de, inicio });
  const enCurso = animaciones.map(([nodo, pasos, o]) => {
    const animacion = nodo.animate(pasos, o);
    animacion.currentTime = performance.now() - inicio;
    return animacion.finished;
  });
  Promise.all(enCurso).then(() => { cambiando.delete(el); el.textContent = a; }, () => {});
}
