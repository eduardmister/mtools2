/** A quién fichar hoy: para puntuar más o para ganar dinero. Solo propone. */
import { compensa } from '../../dominio/fichajes.js';
import { conSigno, corto, decimal, duracion, enumerar, porcentaje } from '../../dominio/texto.js';
import { POSICION, bajaDe, clausulasAbiertas, duenoDe, externoDe, fichajesParaGanar, fichajesParaPuntuar, meLlega, previsionDe } from '../../nucleo/consultas.js';
import { ajustar, estado, miPuja } from '../../nucleo/estado.js';
import { enMercado } from '../../nucleo/mercado.js';
import { h } from '../dom.js';
import { abrirFicha } from '../ficha.js';
import { textoMedia } from '../once.js';
import { boton, etiqueta, nota, vacio } from '../piezas.js';
import { actualizacion } from './actualizacion.js';
import { elegirObjetivo } from './planificador.js';

const POR_TANDA = 8;
let cuantos = POR_TANDA;
export const empezarLista = () => { cuantos = POR_TANDA; };

/** Cómo se consigue: "libre · cierra en 13 h", "lo vende Ana · cierra en 13 h" o "de Ana", pagando su cláusula. */
export function comoSeConsigue({ jugador: j, via, propia }) {
  const dueno = duenoDe(j)?.nombre || 'otro mánager';
  if (via === 'clausula') return `de ${dueno}`;
  const que = via === 'oferta' ? (propia ? `ya le has ofrecido a ${dueno}` : `lo vende ${dueno}`) : propia ? 'ya has pujado' : 'libre';
  // Sin partir "1 d 13 h" en dos líneas.
  return `${que} · cierra en ${duracion(j.cierre - Date.now()).replace(/ /g, '\u00a0')}`;
}
const PRECIO = { mercado: 'puja', oferta: 'oferta', clausula: 'cláusula' };
export const precioDe = (c) => `${c.propia ? 'tu ' : ''}${PRECIO[c.via]} ${corto(c.precio)}`;

const r1 = (n) => Math.round(n * 10) / 10;
/** "luego vendes a Ana (−0,4)": a quién, para no empezar la jornada en negativo, y lo que se nota. Antes de fichar, si no te llega. */
export function queVendes(c) {
  if (!c.ventas?.length) return null;
  const pierdes = r1(c.suma) - r1(c.neto);
  return `${meLlega(c) ? 'luego' : 'antes'} vendes a ${enumerar(c.ventas.map((j) => j.name))}${pierdes >= 0.1 ? ` (−${decimal(pierdes)})` : ''}`;
}
/** Lo que te quedaría si pagas ese precio, contando las pujas que ya has hecho. */
function saldoTras({ precio, propia = 0 }) {
  const s = estado.saldo.futuro ?? estado.saldo.actual;
  return s == null ? null : s + propia - precio;
}

function fila(c, detalle, aviso, derecha, planificar) {
  const { jugador: j } = c;
  const baja = bajaDe(j, externoDe(j));
  return h('button.mini-row', { type: 'button', onclick: () => abrirFicha(j.id, planificar) },
    h('span', {}, h('b', {}, j.name), ' ' + POSICION[j.position],
      baja && !baja.suave && h('span', { class: baja.tipo === 'duda' ? 'medio' : 'neg' }, ' · ' + baja.texto.toLowerCase()),
      detalle.map((t) => h('small.num', {}, t)), aviso && h('small.medio.num', {}, aviso)),
    h('div.der', {}, derecha));
}

function filaPuntos(c, planificar) {
  const v = previsionDe(c.jugador);
  return fila(c, [comoSeConsigue(c), [v.titularidad != null && `titular ${v.titularidad} %`, textoMedia(v)].filter(Boolean).join(' · ')], queVendes(c), [
    h('strong.num.pos', {}, `+${decimal(c.neto)} puntos`),
    h('small.num', {}, precioDe(c))], planificar);
}
function filaDinero(c, planificar) {
  const s = saldoTras(c);
  return fila(c, [comoSeConsigue(c), `${precioDe(c)} · en 7 días valdría ${corto(c.valdra)}`], s < 0 && `te dejaría en ${corto(s)}`, [
    h('strong.num.pos', {}, conSigno(c.gana, corto)),
    h('small.num', {}, `hoy ${porcentaje(c.prevision.hoy)}`)], planificar);
}

export function fichar(objetivo, repintar) {
  if (!estado.yo.plantilla.length || miPuja().valor == null) {
    return [vacio('Faltan tus datos', 'Para saber a quién fichar hacen falta tu plantilla, tu saldo y el mercado de hoy.'), actualizacion(repintar)];
  }
  const planificar = (id) => { elegirObjetivo(id, repintar); ajustar('seccion', 'planificador'); repintar(); };
  const porPuntos = objetivo === 'puntos';
  const lista = porPuntos ? fichajesParaPuntuar().filter(compensa) : fichajesParaGanar().filter(meLlega);
  const pintar = porPuntos ? filaPuntos : filaDinero;
  const hayMercado = [...estado.jugadores.values()].some((j) => enMercado(j));

  return [
    !hayMercado && [nota('No sé quién está hoy en el mercado: solo salen cláusulas.'), actualizacion(repintar)],
    !clausulasAbiertas() && nota('Las cláusulas están cerradas hasta que empiece la jornada: solo salen los que están en venta.'),
    h('div.mini-list', {},
      etiqueta(porPuntos ? 'Los que más suman a tu once' : 'Los que más se revalorizan', porPuntos ? 'por jornada' : 'en 7 días'),
      lista.slice(0, cuantos).map((c) => pintar(c, planificar)),
      !lista.length && nota(porPuntos ? 'Hoy no hay ninguno que mejore tu once, contando lo que tendrías que vender para pagarlo.' : 'Hoy no hay ninguno que vaya a valer más de lo que cuesta.')),
    lista.length > cuantos && boton('Ver más', () => { cuantos += POR_TANDA; repintar(); }),
    nota(porPuntos
      ? 'Puntos que ganaría tu mejor once en una jornada normal, contando a quién tendrías que vender para no empezarla en negativo. Por los libres se cuenta la puja equilibrada; por los que vende otro mánager, un 5 % más de su valor, y tiene que aceptar; por los que vendes tú, un 5 % menos. Toca un jugador para ver su ficha y planificar el fichaje.'
      : 'Lo que se espera que valgan en 7 días menos lo que cuestan hoy. En 245 fichajes de una liga real, 3 de cada 4 con previsión de ganancia valían una semana después más de lo que se pagó. El dinero se gana al venderlos: Mister ofrece entre el 95 y el 105 % de su valor.'),
  ];
}
