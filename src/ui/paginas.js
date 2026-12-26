/** Añadidos en la ficha de un jugador, el perfil de un mánager y la clasificación. */
import { REGLAS } from '../config.js';
import { infoClausula } from '../dominio/clausulas.js';
import { corto, euros, fechaCorta, leerEuros } from '../dominio/texto.js';
import { clausulazosPorManager } from '../dominio/transacciones.js';
import { compraDe } from '../nucleo/consultas.js';
import { estado } from '../nucleo/estado.js';
import { h, sinPropagar } from './dom.js';
import { colocar } from './filas.js';

export const jugadorAbierto = () => location.href.match(/players\/(\d+)/)?.[1] || null;

/** Venta a Mister y rebaja de cláusula, bajo los datos del jugador. */
export function pintarPaginaJugador(planificar) {
  const id = jugadorAbierto();
  if (!id) return;
  const j = estado.jugadores.get(id);
  // Debajo de "fichado el… por…"; si no está, del bloque más pequeño que habla
  // a la vez de valor y de cláusula.
  const interior = (l) => l.find((e) => !l.some((o) => o !== e && e.contains(o)));
  const buscar = (sel, vale) => interior([...document.querySelectorAll(sel)].filter((e) => !e.closest('[data-mst]') && vale(e.textContent)));
  const ancla = buscar('.card, .box, [class*="card"]', (x) => /fichado el|de .+ fichado/i.test(x))
    || buscar('div, section', (x) => x.length < 400 && /valor/i.test(x) && /cl[aá]usula/i.test(x));
  if (!ancla) return;
  const valor = j?.value || leerEuros(ancla.textContent.match(/valor\D{0,20}([\d.]+)/i)?.[1]);
  if (!valor) return;
  const c = j && infoClausula({ ...j, value: valor }, compraDe(j));
  const mio = estado.yo.plantilla.includes(id);
  const libre = j?.dueno === null;
  const min = valor * REGLAS.ofertaMinima;
  const max = valor * REGLAS.ofertaMaxima;
  const fila = (n, v, t) => h('div', { title: t }, h('span', {}, n), h('b', {}, v));
  document.querySelectorAll('[data-mst="cuentas"]').forEach((e) => { if (e.parentNode !== ancla.parentNode) e.remove(); });
  colocar(ancla.parentNode, 'cuentas', JSON.stringify([id, valor, c?.actual, c?.minima, mio, libre]), () => h('div.mst-caja.mst-cuentas', {},
    mio && fila('Oferta de Mister', `${corto(min)} – ${corto(max)}`, `Entre ${euros(min)} y ${euros(max)}: del 95 % al 105 % de su valor`),
    !mio && c && !libre && fila('Cláusula respecto al valor', '+' + euros(c.actual - valor), `Pagarías ${euros(c.actual)} por un jugador que vale ${euros(valor)}`),
    mio && c && fila('Al bajar la cláusula al mínimo', c.reembolso ? '+' + euros(c.reembolso) : 'Ya está en el mínimo',
      `Cláusula actual: ${euros(c.actual)}. Mínima: ${euros(c.minima)}. Se recupera el 20 % de la diferencia`),
    !mio && h('button.mst-vista', { type: 'button', onclick: sinPropagar(() => planificar(id)) }, libre ? '¿Puedo pujar por él?' : '¿Puedo pagar su cláusula?')), (n) => ancla.after(n));
}

/** Clausulazos en el perfil de un mánager. */
export function pintarPerfil() {
  const id = location.href.match(/users\/(\d+)/)?.[1];
  const panel = id && document.querySelector('.panel-stats');
  if (!panel) return;
  const m = clausulazosPorManager(estado.transacciones).find((x) => x.id === id);
  if (!m) return;
  const suma = (l) => l.reduce((a, t) => a + t.price, 0);
  const bloque = (titulo, l, otro) => l.length > 0 && [
    h('div.mst-sub', {}, `${titulo}: ${l.length} · ${euros(suma(l))}`),
    l.slice(0, 10).map((t) => h('div', {}, h('span', {}, `${fechaCorta(t.ts)} · ${t.playerName || '?'} · ${otro(t) || '?'}`), h('b', {}, corto(t.price)))),
  ];
  colocar(panel, 'clausulazos', `${m.recibidos.length}|${m.hechos.length}`, () => h('div.mst-caja.mst-cuentas', {},
    h('strong', {}, 'Clausulazos'),
    bloque('Le han quitado', m.recibidos, (t) => 'a ' + t.toName),
    bloque('Ha pagado', m.hechos, (t) => 'de ' + t.fromName)), 'prepend');
}
