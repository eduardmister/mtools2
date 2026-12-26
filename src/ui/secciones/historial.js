/** Historial: beneficio de las ventas y clausulazos de cada mánager. */
import { conSigno, corto, euros, fechaCorta, plural, porcentaje } from '../../dominio/texto.js';
import { clausulazosPorManager, ventasPorManager } from '../../dominio/transacciones.js';
import { estado } from '../../nucleo/estado.js';
import { h } from '../dom.js';
import { nota, segmentos, vacio } from '../piezas.js';

const ver = { vista: 'ventas' };
const MAX = 40;

export function historial(repintar) {
  const total = Object.keys(estado.transacciones).length;
  if (!total) return vacio('Todavía no hay movimientos', 'Se apuntan solos cuando pasas por el feed de Inicio. Baja un poco para que Mister cargue los más antiguos.');
  return [
    segmentos('Qué ver', [['ventas', 'Ventas'], ['clausulas', 'Clausulazos']], ver.vista, (v) => { ver.vista = v; repintar(); }),
    ver.vista === 'ventas' ? ventas() : clausulas(),
    nota(`${plural(total, 'movimiento leído', 'movimientos leídos')} en el feed. Solo cuenta lo que ha pasado por tu pantalla.`),
  ];
}

function ventas() {
  const l = ventasPorManager(estado.transacciones);
  if (!l.length) return vacio('Sin ventas completas', 'Hace falta haber visto la compra y la venta del mismo jugador.');
  return h('div.mini-list', {}, l.map((m) => h('details', { 'data-id': 'v-' + m.nombre },
    h('summary', {}, h('span', {}, m.nombre), h('strong.num.' + (m.total >= 0 ? 'pos' : 'neg'), { title: euros(m.total) }, conSigno(m.total, corto))),
    h('div.dentro', {}, m.ventas.slice(0, MAX).map((b) => h('div.mini-row', { title: `Comprado por ${euros(b.compra.price)}, vendido por ${euros(b.venta.price)}` },
      h('span', {}, h('b', {}, b.venta.playerName || '?'), h('small.num', {}, `${fechaCorta(b.venta.ts)} · ${plural(b.dias, 'día', 'días')} · ${corto(b.compra.price)} → ${corto(b.venta.price)}`)),
      h('div.der', {}, h('strong.num.' + (b.total >= 0 ? 'pos' : 'neg'), {}, conSigno(b.total, corto)), b.pct != null && h('small.num', {}, porcentaje(b.pct, 0))))),
    m.ventas.length > MAX && nota(`Las ${MAX} últimas de ${m.ventas.length}.`)))));
}

function clausulas() {
  const l = clausulazosPorManager(estado.transacciones);
  if (!l.length) return vacio('Sin clausulazos', 'No se ha visto ninguno en el feed.');
  const suma = (x) => x.reduce((a, t) => a + t.price, 0);
  const grupo = (titulo, lista, otro) => lista.length > 0 && [
    nota(`${titulo}: ${lista.length} por ${euros(suma(lista))}`),
    lista.slice(0, MAX).map((t) => h('div.mini-row', {},
      h('span', {}, h('b', {}, t.playerName || '?'), h('small', {}, `${fechaCorta(t.ts)} · ${otro(t) || '?'}`)), h('strong.num', { title: euros(t.price) }, corto(t.price)))),
  ];
  return h('div.mini-list', {}, l.map((m) => h('details', { 'data-id': 'c-' + m.nombre },
    h('summary', {}, h('span', {}, m.nombre), h('strong.num', {}, `${m.hechos.length} hechos · ${m.recibidos.length} recibidos`)),
    h('div.dentro', {}, grupo('Ha pagado', m.hechos, (t) => 'a ' + t.fromName), grupo('Le han quitado', m.recibidos, (t) => 'se lo llevó ' + t.toName)))));
}
