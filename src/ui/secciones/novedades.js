/** Novedades desde la última visita: lo que te afecta, y el resto de la liga plegado. */
import { conSigno, corto, haceCuanto, plural } from '../../dominio/texto.js';
import { bajaDe, externoDe, movimientoDe } from '../../nucleo/consultas.js';
import { estado } from '../../nucleo/estado.js';
import { marcarVistas, novedades as leer } from '../../nucleo/novedades.js';
import { h } from '../dom.js';
import { abrirFicha } from '../ficha.js';
import { etiqueta, nota } from '../piezas.js';

const manager = (id) => estado.managers.get(id)?.nombre || estado.saldos[id]?.nombre || 'otro mánager';
/** Menos que esto en toda la plantilla no es noticia. */
const VALOR_MINIMO = 50_000;

/** Qué ha pasado y por cuánto. */
function contar(n, desde) {
  const j = estado.jugadores.get(n.id);
  const t = ['clausula', 'baja', 'alta'].includes(n.tipo) ? null : movimientoDe(n.id, n.tipo === 'ganado' ? estado.yo.id : n.a, desde);
  const importe = t ? corto(t.price) : null;
  switch (n.tipo) {
    case 'perdido': return { tono: 'neg', texto: t?.esClausula ? `${manager(n.a)} ha pagado su cláusula` : `Ahora es de ${manager(n.a)}`, importe };
    case 'ganado': return { tono: 'pos', texto: t?.esClausula ? 'Ya es tuyo: has pagado su cláusula' : n.de ? `Ya es tuyo: ${manager(n.de)} te lo ha vendido` : 'Ya es tuyo: has ganado la puja', importe: importe || (n.puja && corto(n.puja)) };
    case 'puja': return { tono: 'medio', texto: `Se lo ha llevado ${manager(n.a)}; tú ofrecías ${corto(n.puja)}`, importe };
    case 'baja': { const b = bajaDe(j, externoDe(j)); return { tono: b?.tipo === 'duda' ? 'medio' : 'neg', texto: b ? [b.texto, b.detalle].filter(Boolean).join(': ') : 'No está disponible' }; }
    case 'alta': return { tono: 'pos', texto: 'Vuelve a estar disponible' };
    case 'fichaje': return { texto: !n.de ? `Lo ha fichado ${manager(n.a)}` : t?.esClausula ? `${manager(n.a)} ha pagado su cláusula a ${manager(n.de)}` : `${manager(n.a)} se lo ha comprado a ${manager(n.de)}`, importe, clausula: t?.esClausula };
    case 'venta': return { texto: `Lo ha vendido ${manager(n.de)}`, importe };
    default: return { texto: `${manager(n.de)} la ha ${n.ahora > n.antes ? 'subido' : 'bajado'} desde ${corto(n.antes)}`, importe: corto(n.ahora) };
  }
}

const fila = (n, { tono, texto, importe }) => h('button.mini-row', { type: 'button', onclick: () => abrirFicha(n.id) },
  h('span', {}, h('b', {}, estado.jugadores.get(n.id)?.name || 'Jugador ' + n.id), h('small' + (tono ? '.' + tono : ''), {}, texto)),
  importe && h('div.der', {}, h('strong.num', {}, importe)));

function valorDelEquipo({ total, sube, baja }) {
  if (Math.abs(total) < VALOR_MINIMO) return null;
  const extremos = [sube, baja].filter(Boolean).map((x) => `${estado.jugadores.get(x.id)?.name} ${conSigno(x.cambio, corto)}`);
  return h('div.mini-row', { title: 'Con el que más ha subido y el que más ha bajado' },
    h('span', {}, h('b', {}, 'Valor de tus jugadores'), h('small.num', {}, extremos.join(' · '))),
    h('div.der', {}, h('strong.num.' + (total > 0 ? 'pos' : 'neg'), {}, conSigno(total, corto))));
}

/** Lo de los demás, en una sola línea que se despliega por grupos. */
function enLaLiga(lista, desde) {
  const l = lista.map((n) => ({ n, c: contar(n, desde) }));
  const grupos = [
    ['Clausulazos', l.filter((x) => x.c.clausula), 'clausulazo', 'clausulazos'],
    ['Fichajes', l.filter((x) => x.n.tipo === 'fichaje' && !x.c.clausula), 'fichaje', 'fichajes'],
    ['Cláusulas cambiadas', l.filter((x) => x.n.tipo === 'clausula'), 'cláusula cambiada', 'cláusulas cambiadas'],
    ['Ventas a Mister', l.filter((x) => x.n.tipo === 'venta'), 'venta', 'ventas'],
  ].filter(([, suyas]) => suyas.length);
  if (!grupos.length) return null;
  return h('details', { 'data-id': 'novedades-liga' },
    h('summary', {}, h('span', {}, h('b', {}, 'En el resto de la liga'), h('small', {}, grupos.map(([, suyas, uno, varios]) => plural(suyas.length, uno, varios)).join(' · ')))),
    h('div.dentro', {}, grupos.map(([titulo, suyas]) => [h('div.section-label.grupo', {}, titulo), suyas.map(({ n, c }) => fila(n, c))])));
}

export function novedades() {
  const x = leer();
  if (!x || x.desde === x.hasta) return estado.yo.plantilla.length > 0 && nota('A partir de ahora verás aquí lo que cambie entre una visita y otra: fichajes, cláusulas, lesiones y clausulazos.');
  // Se da por vista al acabar de pintar: avisa del cambio y vuelve a pintar.
  setTimeout(marcarVistas);
  const tuyas = [...x.tuyas.map((n) => fila(n, contar(n, x.desde))), valorDelEquipo(x.valor)].filter(Boolean);
  const liga = enLaLiga(x.liga, x.desde);
  return h('div.mini-list', {}, etiqueta('Novedades', 'desde ' + haceCuanto(x.desde)),
    tuyas.length > 0 && h('div.caja', {}, tuyas), liga,
    !tuyas.length && !liga && nota('Nada nuevo en tu equipo ni en la liga.'));
}
