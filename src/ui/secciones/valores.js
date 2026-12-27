/** Resumen: cuánto ha cambiado el valor de cada jugador tuyo en el periodo elegido. */
import { conSigno, corto, enumerar, porcentaje } from '../../dominio/texto.js';
import { POSICION, cambiosPropios } from '../../nucleo/consultas.js';
import { ajustar, ajustes } from '../../nucleo/estado.js';
import { h } from '../dom.js';
import { abrirFicha } from '../ficha.js';
import { nota, segmentos } from '../piezas.js';

const PERIODOS = [[1, 'Hoy'], [3, '3 días'], [7, '7 días'], [30, '30 días']];
const tono = (n) => (n > 0 ? '.pos' : n < 0 ? '.neg' : '');
const importe = (n) => (n ? conSigno(n, corto) : 'igual');

export function valores(repintar) {
  const dias = PERIODOS.some(([d]) => d === ajustes.diasValores) ? ajustes.diasValores : 1;
  const todos = cambiosPropios(dias);
  if (!todos.length) return null;
  const sabidos = todos.filter((x) => x.cambio);
  const faltan = todos.filter((x) => !x.cambio).map((x) => x.jugador.name);
  const total = sabidos.reduce((a, x) => a + x.cambio.cambio, 0);
  return h('details', {
    'data-id': 'valores', open: ajustes.verValores ? '' : null,
    ontoggle: (e) => { if (e.target.open !== ajustes.verValores) ajustar('verValores', e.target.open); },
  },
  h('summary', {}, h('span', {}, 'Valor de tus jugadores'),
    sabidos.length > 0 && h('strong.num' + tono(total), {}, importe(total), h('small', {}, dias === 1 ? 'hoy' : `en ${dias} días`))),
  h('div.dentro.valores', {},
    segmentos('Periodo', PERIODOS, dias, (d) => { ajustar('diasValores', d); repintar(); }),
    sabidos.map(({ jugador: j, cambio: c }) => h('button.mini-row', { type: 'button', onclick: () => abrirFicha(j.id) },
      h('span', {}, h('b', {}, j.name), ' ' + (POSICION[j.position] || '')),
      h('div.der.num', {}, h('strong' + tono(c.cambio), {}, importe(c.cambio)), h('span', {}, c.cambio ? porcentaje(c.pct) : '')))),
    faltan.length > 0 && nota(`Aún no se sabe lo que ${faltan.length === 1 ? 'valía' : 'valían'} ${dias === 1 ? 'ayer' : `hace ${dias} días`}: ${enumerar(faltan)}.`)));
}
