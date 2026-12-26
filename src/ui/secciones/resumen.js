/** Resumen: cómo estás ahora y qué conviene mirar. */
import { CONFIG } from '../../config.js';
import { corto, duracion, euros, fechaHora, haceCuanto, plural } from '../../dominio/texto.js';
import { alAlcance, hayOnce } from '../../dominio/planificador.js';
import { bajaDe, compraDe, externoDe, miPlantilla, rivales } from '../../nucleo/consultas.js';
import { cierreHoras, estado, miPuja } from '../../nucleo/estado.js';
import { actualizar, cancelar, tarea } from '../../nucleo/red.js';
import { h } from '../dom.js';
import { abrirFicha } from '../ficha.js';
import { boton, dato, etiqueta, linea, lista, nota, vacio } from '../piezas.js';

/** Botón de actualización con su avance. Se usa también en el planificador. */
export function actualizacion(repintar) {
  if (tarea.activa) {
    return h('div.mini-list', {},
      etiqueta(`Leyendo datos de Mister…`, `${tarea.hechas} de ${tarea.total}`),
      h('div.avance', {}, h('i', { style: `width:${(tarea.hechas / tarea.total) * 100}%` })),
      boton('Parar', () => { cancelar(); repintar(); }));
  }
  return h('div.mini-list', {},
    boton('Actualizar datos', () => actualizar(repintar), '.principal'),
    tarea.error
      ? h('p.nota.neg', {}, 'No se ha podido leer todo: ' + tarea.error + '. Los datos anteriores siguen aquí.')
      : nota(tarea.terminada ? `Actualizado ${haceCuanto(tarea.terminada)}.` : 'Consulta saldos, calendario, plantilla y cláusulas. Solo lee: no cambia nada en Mister.'));
}

const futuroDistinto = () => estado.saldo.futuro != null && estado.saldo.actual != null && estado.saldo.futuro !== estado.saldo.actual;
const avisoFila = (tono, titulo, texto) => h('div.mini-row', {}, h('span', {}, h('b.' + tono, {}, titulo), h('small', {}, texto)));

function avisos(plantilla) {
  const r = [];
  const { actual, futuro } = estado.saldo;
  const s = futuro ?? actual;
  const j = estado.jornada;
  if (s != null && s < 0) {
    r.push(avisoFila('neg', actual < 0 ? 'Saldo negativo' : 'Saldo negativo si ganas tus pujas', `Vende antes de la jornada o puntuarás 0: necesitas unos ${euros(Math.ceil(-s / 0.95))} de valor en ventas.`));
  }
  if (j) {
    const cierre = j.inicio - cierreHoras() * 36e5 - Date.now();
    if (cierre > 0 && cierre < 864e5) r.push(avisoFila('medio', 'Las cláusulas se cierran pronto', `Quedan ${duracion(cierre)}.`));
    else if (cierre <= 0) r.push(avisoFila('mute', 'Cláusulas cerradas', `Se abren al empezar la jornada ${j.numero}.`));
  }
  if (plantilla.length && !hayOnce(plantilla)) r.push(avisoFila('neg', 'No tienes un once completo', 'Te faltan jugadores en alguna posición.'));
  const fichas = plantilla.map((x) => ({ x, ext: externoDe(x) }));
  const bajas = fichas.map((f) => ({ ...f, baja: bajaDe(f.x, f.ext) })).filter((f) => f.baja && !f.baja.suave);
  if (bajas.length) r.push(avisoFila('neg', plural(bajas.length, 'baja o duda', 'bajas o dudas'), bajas.map((f) => `${f.x.name} (${f.baja.texto.toLowerCase()})`).join(', ')));
  const dudas = fichas.filter((f) => f.ext?.probabilidad < CONFIG.titularidad.media && !bajas.some((b) => b.x.id === f.x.id));
  if (dudas.length) r.push(avisoFila('medio', `Con menos del ${CONFIG.titularidad.media} % de ser titular`, dudas.map((f) => f.x.name).join(', ')));
  return r;
}

export function resumen(repintar) {
  const plantilla = miPlantilla();
  const puja = miPuja();
  const otros = rivales().filter((r) => r.pujaMax != null).sort((a, b) => b.pujaMax - a.pujaMax);
  if (estado.saldo.actual == null && puja.valor == null && !plantilla.length) {
    return [vacio('Aún no hay datos de tu equipo', 'Pulsa el botón y MisterTools los leerá de Mister. También se guardan solos mientras navegas.'), actualizacion(repintar)];
  }
  const j = estado.jornada;
  const lista1 = avisos(plantilla);
  const tope = otros[0];
  const expuestos = tope ? alAlcance(plantilla, tope.pujaMax, compraDe) : [];
  const quienes = (c) => otros.filter((r) => r.pujaMax >= c).map((r) => r.nombre);

  return [
    h('div.kpi-grid', {},
      dato('Saldo', euros(estado.saldo.actual)),
      dato('Valor de equipo', euros(estado.yo.valorEquipo)),
      dato(puja.estimada ? 'Puja máx. (est.)' : 'Puja máxima', euros(puja.valor), 'Lo que puedes gastar: saldo más el margen de deuda de la liga')),
    futuroDistinto() && linea('Si ganas tus pujas te quedan', euros(estado.saldo.futuro), { tono: estado.saldo.futuro < 0 ? 'neg' : null }),
    j && linea(`Jornada ${j.numero}`, `en ${duracion(j.inicio - Date.now())}`, { titulo: fechaHora(j.inicio) }),
    lista1.length > 0 && h('div.mini-list', {}, etiqueta('Avisos'), lista1),
    expuestos.length > 0 && h('div.mini-list', {},
      etiqueta('Te los pueden quitar', plural(expuestos.length, 'jugador', 'jugadores')),
      expuestos.slice(0, 6).map(({ jugador, clausula }) => {
        const q = quienes(clausula);
        return h('button.mini-row', { type: 'button', title: q.join(', '), onclick: () => abrirFicha(jugador.id) },
          h('span', {}, h('b', {}, jugador.name), h('small', {}, q.length > 2 ? `llegan ${q.length} rivales` : `${q.length === 1 ? 'llega' : 'llegan'} ${q.join(' y ')}`)),
          h('strong.num', {}, corto(clausula)));
      }),
      expuestos.length > 6 && nota(`Y ${expuestos.length - 6} más. Salen primero los de mejor media.`)),
    otros.length > 0 && h('details', { 'data-id': 'rivales' },
      h('summary', {}, h('span', {}, 'Saldos de los rivales'), h('strong.num', {}, 'hasta ' + corto(tope.pujaMax))),
      h('div.dentro', {}, otros.map((r) => h('div.mini-row', { title: `Leído ${haceCuanto(r.visto)}` },
        h('span', {}, h('b', {}, r.nombre || 'Mánager ' + r.id), h('small.num', {}, 'Saldo ' + euros(r.saldo))),
        h('div.der', {}, h('strong.num', {}, corto(r.pujaMax)), h('small', {}, 'puja máx.')))))),
    actualizacion(repintar),
  ];
}
