/** Mejor once: ventana con la propuesta y la línea que la resume. Solo propone. */
import { decimal, plural } from '../dominio/texto.js';
import { POSICION, previsionDe, propuestaOnce } from '../nucleo/consultas.js';
import { estado } from '../nucleo/estado.js';
import { h } from './dom.js';
import { textoRival } from './ficha.js';
import { etiqueta, linea, nota } from './piezas.js';
import { abrirVentana } from './ventana.js';

const nombres = (l) => l.map((x) => x.jugador.name).join(', ');
/** Por debajo de esto la diferencia no significa nada. */
const MINIMA = 0.5;
/** Con menos partidos se dice cuántos son: la media aún no es de fiar. */
const POCOS = 10;

/** { propuesta, titulo, detalle, mejora } o null si no hay plantilla para un once. */
export function resumenOnce() {
  const p = propuestaOnce();
  if (!p || p.total <= 0) return null;
  const mejora = p.diferencia != null && p.diferencia >= MINIMA;
  const otroCapitan = estado.yo.capitan && estado.yo.capitan !== p.capitan.id;
  const detalle = [
    mejora && `Entran ${nombres(p.entran)} por ${nombres(p.salen)}.`,
    p.diferencia != null && !mejora && 'El que tienes puesto ya es el mejor, o casi.',
    (p.diferencia == null || otroCapitan) && `Capitán: ${p.capitan.jugador.name}.`,
  ].filter(Boolean).join(' ');
  return { propuesta: p, mejora, titulo: `${p.sistema} · ${decimal(p.total)} puntos esperados${mejora ? ` (+${decimal(p.diferencia)})` : ''}`, detalle };
}

/** "media 7,3 en 4 partidos" */
export function textoMedia({ media, partidos }) {
  if (partidos === 0) return 'aún no ha jugado';
  if (!media) return 'sin media';
  return 'media ' + decimal(media) + (partidos && partidos < POCOS ? ` en ${plural(partidos, 'partido', 'partidos')}` : '');
}
function motivo(j) {
  const v = previsionDe(j);
  return [
    v.baja && !v.baja.suave && v.baja.texto.toLowerCase(),
    textoMedia(v),
    v.titularidad != null ? `titular ${v.titularidad} %` : 'titularidad sin datos',
    textoRival(v.rival),
  ].filter(Boolean).join(' · ');
}

export function abrirMejorOnce() {
  const r = resumenOnce();
  if (!r) return;
  const { once, entran, salen, capitan, total, diferencia, sistema } = r.propuesta;
  const nuevos = new Set(entran.map((x) => x.id));
  const fila = (x) => h('div.mini-row', {},
    h('span', {}, h('b', {}, x.jugador.name), nuevos.has(x.id) && h('span.pos', {}, ' entra'), x.id === capitan.id && ' · capitán', h('small', {}, motivo(x.jugador))),
    h('strong.num', {}, decimal(x.puntos)));
  abrirVentana('Mejor once',
    h('div.caja', {},
      linea('Sistema', sistema),
      linea('Puntos esperados', decimal(total)),
      diferencia != null && linea('Frente al once que tienes', diferencia >= MINIMA ? '+' + decimal(diferencia) : 'igual, o casi', { tono: diferencia >= MINIMA ? 'pos' : null })),
    [1, 2, 3, 4].map((pos) => {
      const l = once.filter((x) => Number(x.jugador.position) === pos);
      return h('div', {}, etiqueta({ 1: 'Portero', 2: 'Defensas', 3: 'Medios', 4: 'Delanteros' }[pos]), h('div.caja', {}, l.map(fila)));
    }),
    salen.length > 0 && h('div', {}, etiqueta('Salen de tu once'), h('div.caja', {}, salen.map((x) =>
      h('div.mini-row', {}, h('span', {}, h('b', {}, x.jugador.name), ' ' + POSICION[x.jugador.position], h('small', {}, motivo(x.jugador))), h('strong.num', {}, decimal(x.puntos)))))),
    nota('Puntos esperados = media × probabilidad de ser titular, ajustados por el rival y por jugar en casa o fuera. La media se acerca a la normal de su puesto, sobre todo si ha jugado poco. Contra los tres primeros de LaLiga se puntúa bastante menos, sobre todo en defensa. No cuenta el extra del capitán. Es una propuesta: MisterTools no toca tu alineación.'));
}
