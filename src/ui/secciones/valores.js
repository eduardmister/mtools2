/** Resumen: cuánto ha cambiado el valor de tus jugadores y el de cada plantilla de la liga en el periodo elegido. */
import { conSigno, corto, enumerar, porcentaje } from '../../dominio/texto.js';
import { POSICION, cambiosDeLiga, cambiosPropios } from '../../nucleo/consultas.js';
import { ajustar, ajustes } from '../../nucleo/estado.js';
import { h } from '../dom.js';
import { abrirFicha } from '../ficha.js';
import { nota, segmentos } from '../piezas.js';

const PERIODOS = [[1, 'Hoy'], [3, '3 días'], [7, '7 días'], [30, '30 días']];
const periodo = () => (PERIODOS.some(([d]) => d === ajustes.diasValores) ? ajustes.diasValores : 1);
const enPeriodo = (dias) => (dias === 1 ? 'hoy' : `en ${dias} días`);
const tono = (n) => (n > 0 ? '.pos' : n < 0 ? '.neg' : '');
const importe = (n) => (n ? conSigno(n, corto) : 'igual');
const cuanto = (c) => h('div.der.num', {}, h('strong' + tono(c.cambio), {}, importe(c.cambio)), h('span', {}, c.cambio ? porcentaje(c.pct) : ''));

/** Desplegable que recuerda si está abierto. El periodo es el mismo para los dos. */
const apartado = (ajuste, titulo, derecha, repintar, ...dentro) => h('details', {
  'data-id': ajuste, open: ajustes[ajuste],
  ontoggle: (e) => { if (e.target.open !== ajustes[ajuste]) ajustar(ajuste, e.target.open); },
},
h('summary', {}, h('span', {}, titulo), derecha),
h('div.dentro.valores', {}, segmentos('Periodo', PERIODOS, periodo(), (d) => { ajustar('diasValores', d); repintar(); }), dentro));

export function valores(repintar) {
  const dias = periodo();
  const todos = cambiosPropios(dias);
  if (!todos.length) return null;
  const sabidos = todos.filter((x) => x.cambio);
  const faltan = todos.filter((x) => !x.cambio).map((x) => x.jugador.name);
  const total = sabidos.reduce((a, x) => a + x.cambio.cambio, 0);
  return apartado('verValores', 'Valor de tus jugadores',
    sabidos.length > 0 && h('strong.num' + tono(total), {}, importe(total), h('small', {}, enPeriodo(dias))), repintar,
    sabidos.map(({ jugador: j, cambio }) => h('button.mini-row', { type: 'button', onclick: () => abrirFicha(j.id) },
      h('span', {}, h('b', {}, j.name), ' ' + (POSICION[j.position] || '')), cuanto(cambio))),
    faltan.length > 0 && nota(`Aún no se sabe lo que ${faltan.length === 1 ? 'valía' : 'valían'} ${dias === 1 ? 'ayer' : `hace ${dias} días`}: ${enumerar(faltan)}.`));
}

export function valoresDeLiga(repintar) {
  const dias = periodo();
  const todos = cambiosDeLiga(dias);
  if (todos.length < 2) return null;
  const puesto = todos.findIndex((x) => x.mio) + 1;
  const incompleto = todos.some((x) => x.sabidos < x.jugadores);
  return apartado('verValoresLiga', 'Valor de tu liga',
    // Con plantillas a medias, el orden aún puede cambiar.
    puesto > 0 && !incompleto && h('strong.num', {}, `eres ${puesto}.º`, h('small', {}, enPeriodo(dias))), repintar,
    todos.map((x) => h('div.mini-row', {},
      h('span', {}, h('b' + (x.mio ? '.pos' : ''), {}, x.nombre || 'Mánager ' + x.id),
        h('small.num', {}, `vale ${corto(x.valor)}`, x.sabidos < x.jugadores && ` · se sabe de ${x.sabidos} de ${x.jugadores}`)),
      x.cambio ? cuanto(x.cambio) : h('div.der', {}, '—'))),
    nota('Suma lo que ha cambiado cada jugador que tienen hoy, aunque entonces no fuera suyo.',
      incompleto && ' Los que faltan se completan solos en las próximas lecturas.'));
}
