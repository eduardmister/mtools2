/** Novedades desde la última visita: lo que te afecta, y el resto de la liga plegado. */
import { valorClausula } from '../../dominio/clausulas.js';
import { conSigno, corto, duracion, haceCuanto, normalizar, plural, porcentaje } from '../../dominio/texto.js';
import { alcanzasClausula, bajaDe, beneficioDe, costeDeClausula, externoDe, movimientoDe, sobreprecioDe } from '../../nucleo/consultas.js';
import { estado } from '../../nucleo/estado.js';
import { enMercado } from '../../nucleo/mercado.js';
import { marcarVistas, novedades as leer } from '../../nucleo/novedades.js';
import { h, icono } from '../dom.js';
import { abrirFicha } from '../ficha.js';
import { etiqueta, nota } from '../piezas.js';

const manager = (id) => estado.managers.get(id)?.nombre || estado.saldos[id]?.nombre || 'otro mánager';
/** Menos que esto en toda la plantilla no es noticia. */
const VALOR_MINIMO = 50_000;

const diferencia = (cuanto, pct) => conSigno(cuanto, corto) + (pct == null || Math.abs(pct) < 0.5 ? '' : ` (${porcentaje(pct, 0)})`);
/** A quién se lo ha fichado. Manda el movimiento: entre dos visitas puede haber pasado por Mister. */
function fichaje(n, t) {
  const a = manager(n.a);
  const x = t && sobreprecioDe(t);
  const de = t?.fromName || (n.de && manager(n.de));
  const deMister = t ? normalizar(t.fromName) === 'mister' : !n.de;
  return {
    texto: t?.esClausula ? `${a} ha pagado su cláusula a ${de}` : deMister ? `${a} lo ha fichado a Mister` : t ? `${a} se lo ha comprado a ${de}` : `Ahora es de ${a}; antes, de ${de}`,
    importe: t && corto(t.price), clausula: t?.esClausula,
    detalle: x && { texto: x.extra ? diferencia(x.extra, x.pct) : 'justo su valor', titulo: `El día antes valía ${corto(x.valor)}` },
  };
}
function venta(n, t) {
  const b = t && beneficioDe(t);
  const texto = `Lo ha vendido ${t?.fromName || manager(n.de)}`;
  // Con su historia leída y sin compra, le tocó en el equipo inicial.
  if (!b) return { texto: texto + (t?.mirada ? '; lo tenía desde el principio' : ''), importe: t && corto(t.price) };
  return {
    texto: `${texto}; le costó ${corto(b.compra.price)}`, importe: corto(t.price),
    detalle: { texto: diferencia(b.total, b.pct), tono: b.total >= 0 ? 'pos' : 'neg', titulo: `Lo ha tenido ${plural(b.dias, 'día', 'días')}` },
  };
}
function clausula(n) {
  const c = costeDeClausula(n);
  return {
    texto: `${manager(n.de)} ${n.favorito ? 'le ha' : 'la ha'} ${n.ahora > n.antes ? 'subido' : 'bajado'}${n.favorito ? ' la cláusula' : ''} de ${corto(n.antes)} a ${corto(n.ahora)}`,
    importe: c && corto(c.coste ?? c.devuelto), detalle: c && { texto: c.coste ? 'le ha costado' : 'ha recuperado', claro: true },
  };
}

/** Qué ha pasado y por cuánto. */
function contar(n, desde) {
  const j = estado.jugadores.get(n.id);
  const t = ['clausula', 'baja', 'alta', 'mercado', 'alcance'].includes(n.tipo) ? null : movimientoDe(n.id, n.tipo === 'ganado' ? estado.yo.id : n.a, desde);
  const importe = t ? corto(t.price) : null;
  switch (n.tipo) {
    case 'perdido': return { tono: 'neg', texto: t?.esClausula ? `${manager(n.a)} ha pagado su cláusula` : `Ahora es de ${manager(n.a)}`, importe };
    case 'ganado': return { tono: 'pos', texto: t?.esClausula ? 'Ya es tuyo: has pagado su cláusula' : n.de ? `Ya es tuyo: ${manager(n.de)} te lo ha vendido` : 'Ya es tuyo: has ganado la puja', importe: importe || (n.puja && corto(n.puja)) };
    case 'puja': return { tono: 'medio', texto: `Se lo ha llevado ${manager(n.a)}; tú ofrecías ${corto(n.puja)}`, importe };
    case 'baja': { const b = bajaDe(j, externoDe(j)); return { tono: n.favorito || b?.tipo === 'duda' ? 'medio' : 'neg', texto: b ? [b.texto, b.detalle].filter(Boolean).join(': ') : 'No está disponible' }; }
    case 'alta': return { tono: 'pos', texto: 'Vuelve a estar disponible' };
    case 'mercado': {
      if (!enMercado(j)) return { texto: 'Ha estado en el mercado, pero ya se ha cerrado' };
      return { tono: 'pos', texto: `${j.dueno ? `${manager(j.dueno.id)} lo ha puesto en venta` : 'Ha salido al mercado'} · cierra en ${duracion(j.cierre - Date.now())}`, importe: corto(j.salida) };
    }
    case 'alcance': return alcanzasClausula(j) ? { tono: 'pos', texto: 'Ya te llega para pagar su cláusula', importe: corto(valorClausula(j)) } : { texto: 'Te llegó para pagar su cláusula, pero ahora no' };
    case 'fichaje': return fichaje(n, t);
    case 'venta': return venta(n, t);
    default: return clausula(n);
  }
}

/**
 * Una fila por jugador, con todo lo que le ha pasado. `conDetalle`: también la
 * segunda cifra, si el título del grupo dice cuál es.
 */
function fila(n, cosas, planificar, conDetalle = false) {
  const { importe, detalle } = cosas.find((c) => c.importe) || {};
  return h('button.mini-row', { type: 'button', onclick: () => abrirFicha(n.id, planificar) },
    h('span', {}, h('b', {}, estado.jugadores.get(n.id)?.name || 'Jugador ' + n.id), n.favorito && h('span.estrella', { role: 'img', 'aria-label': 'Favorito' }, icono.favorito(11)),
      cosas.map(({ tono, texto }) => h('small' + (tono ? '.' + tono : ''), {}, texto))),
    importe && h('div.der', { title: detalle?.titulo }, h('strong.num', {}, importe),
      detalle && (conDetalle || detalle.claro) && h('small.num' + (detalle.tono ? '.' + detalle.tono : ''), {}, detalle.texto)));
}

function valorDelEquipo({ total, sube, baja }) {
  if (Math.abs(total) < VALOR_MINIMO) return null;
  const extremos = [sube, baja].filter(Boolean).map((x) => `${estado.jugadores.get(x.id)?.name} ${conSigno(x.cambio, corto)}`);
  return h('div.mini-row', { title: 'Con el que más ha subido y el que más ha bajado' },
    h('span', {}, h('b', {}, 'Valor de tus jugadores'), h('small.num', {}, extremos.join(' · '))),
    h('div.der', {}, h('strong.num.' + (total > 0 ? 'pos' : 'neg'), {}, conSigno(total, corto))));
}

/** Lo de los demás, en una sola línea que se despliega por grupos. */
function enLaLiga(lista, desde, planificar) {
  const l = lista.map((n) => ({ n, c: contar(n, desde) }));
  const grupos = [
    ['Clausulazos', l.filter((x) => x.c.clausula), 'clausulazo', 'clausulazos', 'pagado · sobre su valor'],
    ['Fichajes', l.filter((x) => x.n.tipo === 'fichaje' && !x.c.clausula), 'fichaje', 'fichajes', 'pagado · sobre su valor'],
    ['Cláusulas cambiadas', l.filter((x) => x.n.tipo === 'clausula'), 'cláusula cambiada', 'cláusulas cambiadas'],
    ['Ventas a Mister', l.filter((x) => x.n.tipo === 'venta'), 'venta', 'ventas', 'cobrado · beneficio'],
  ].filter(([, suyas]) => suyas.length);
  if (!grupos.length) return null;
  return h('details', { 'data-id': 'novedades-liga' },
    h('summary', {}, h('span', {}, h('b', {}, 'En el resto de la liga'), h('small', {}, grupos.map(([, suyas, uno, varios]) => plural(suyas.length, uno, varios)).join(' · ')))),
    h('div.dentro', {}, grupos.map(([titulo, suyas, , , cifras]) => [
      h('div.section-label.grupo', {}, h('span', {}, titulo), cifras && h('span', {}, cifras)), suyas.map(({ n, c }) => fila(n, [c], planificar, true))])));
}

export function novedades(planificar) {
  const x = leer();
  if (!x || x.desde === x.hasta) return estado.yo.plantilla.length > 0 && nota('A partir de ahora verás aquí lo que cambie entre una visita y otra: fichajes, cláusulas, lesiones y clausulazos.');
  // Se da por vista al acabar de pintar: avisa del cambio y vuelve a pintar.
  setTimeout(marcarVistas);
  const porJugador = new Map();
  for (const n of x.tuyas) porJugador.set(n.id, [...(porJugador.get(n.id) || []), n]);
  const tuyas = [...[...porJugador.values()].map((l) => fila(l[0], l.map((n) => contar(n, x.desde)), planificar)), valorDelEquipo(x.valor)].filter(Boolean);
  const liga = enLaLiga(x.liga, x.desde, planificar);
  return h('div.mini-list', {}, etiqueta('Novedades', 'desde ' + haceCuanto(x.desde)),
    tuyas.length > 0 && h('div.caja', {}, tuyas), liga,
    !tuyas.length && !liga && nota('Nada nuevo en tu equipo ni en la liga.'));
}
