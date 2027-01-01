/** Feed de Inicio: guarda compras, ventas y clausulazos y enseña el beneficio, o lo que se ha pagado de más. */
import { conSigno, corto, euros, fechaCorta, instanteDelFeed, leerEuros, normalizar, plural, porcentaje } from '../dominio/texto.js';
import { anotar, beneficio, claveTx, esFichaje, esFichajeLibre } from '../dominio/transacciones.js';
import { sobreprecioDe, valorAlMoverse } from '../nucleo/consultas.js';
import { estado } from '../nucleo/estado.js';
import { flecha, h, sinPropagar } from './dom.js';
import { colocar } from './filas.js';
import { linea, lista } from './piezas.js';
import { abrirVentana } from './ventana.js';

const idUsuario = (a) => a?.getAttribute('href')?.match(/users\/(\d+)/)?.[1] || null;

/** "X cambia de A a B [mediante pago de cláusula]" -> transacción, o null. */
export function leerTarjeta(el) {
  const titulo = el.querySelector('.title');
  const texto = (titulo?.textContent || '').replace(/\s+/g, ' ').trim();
  if (!/cambia de .+ a /i.test(texto)) return null;
  const [de, a] = [...titulo.querySelectorAll('em')].map((e) => e.textContent.replace(/\s+/g, ' ').trim());
  const esMister = (n) => normalizar(n) === 'mister';
  // Mister no lleva enlace de usuario: los enlaces son, en orden, los de quien no lo es.
  const enlaces = [...el.querySelectorAll('.flow a.user')].map(idUsuario);
  const fromId = esMister(de) ? null : enlaces.shift() || null;
  const toId = esMister(a) ? null : enlaces.shift() || null;
  const fecha = el.closest('.card-wrapper')?.querySelector('.head .date')?.textContent;
  const price = leerEuros(el.querySelector('.price')?.textContent);
  if (price == null) return null;
  return {
    ts: instanteDelFeed(fecha),
    playerId: el.querySelector('.player-avatar[data-id_player]')?.getAttribute('data-id_player') || null,
    playerName: titulo.querySelector('strong')?.textContent.trim() || null,
    price, esClausula: /pago de cl[aá]usula/i.test(texto),
    fromId, fromName: de || null, toId, toName: a || null,
  };
}

const abrirBeneficio = (b) => abrirVentana(b.venta.playerName || 'Venta', lista(`Venta de ${b.venta.fromName}`,
  linea('Comprado', `${euros(b.compra.price)} · ${fechaCorta(b.compra.ts)}`),
  linea('Vendido', `${euros(b.venta.price)} · ${fechaCorta(b.venta.ts)}`),
  linea(b.total >= 0 ? 'Gana' : 'Pierde', `${conSigno(b.total)}${b.pct == null ? '' : ` (${porcentaje(b.pct, 0)})`}`, { tono: b.total >= 0 ? 'pos' : 'neg' }),
  linea('Lo ha tenido', plural(b.dias, 'día', 'días'))));

const abrirSobreprecio = (t, x) => abrirVentana(t.playerName || 'Fichaje', lista(`Fichaje de ${t.toName}`,
  linea('Pagado a Mister', euros(t.price)),
  linea('Valor del día antes', euros(x.valor)),
  linea(x.extra >= 0 ? 'De más' : 'De menos', `${conSigno(x.extra)} (${porcentaje(x.pct, 0)})`)));

/** Devuelve cuántas transacciones eran nuevas. */
export function leerFeed() {
  let nuevas = 0;
  for (const tarjeta of document.querySelectorAll('.card-transfer')) {
    const filas = tarjeta.querySelectorAll('li');
    for (const el of filas.length ? filas : [tarjeta]) {
      const tx = leerTarjeta(el);
      if (!tx) continue;
      if (anotar(estado.transacciones, tx)) nuevas++;
      const precio = el.querySelector('.price');
      const t = estado.transacciones[claveTx(tx)];
      const valor = t ? valorAlMoverse(t) : null;
      // En una cláusula el indicador es lo que gana quien lo pierde: lo pagado de más va junto al valor.
      const extra = valor && esFichaje(t) && !esFichajeLibre(t) ? t.price - valor : null;
      // En pequeño, debajo del traspaso: cabe en el hueco que deja la foto, sin alargar la tarjeta.
      colocar(precio.parentNode, 'valor', valor ? `${valor}|${extra}` : '', () =>
        h('span.mst-valor', { title: esFichaje(t) ? 'Lo que valía el día antes del fichaje' : 'Lo que valía el día de la venta' }, `Valor de mercado: ${euros(valor)}`,
          extra != null && [' · ', h('b', { title: `Pagado de más: ${conSigno(extra)} (${porcentaje((extra / valor) * 100, 0)})` }, conSigno(extra, corto))]));
      const x = t && esFichajeLibre(t) ? sobreprecioDe(t) : null;
      colocar(precio.parentNode, 'sobreprecio', x ? `${x.extra}` : '', () =>
        h('button.mst-chip', {
          type: 'button', onclick: sinPropagar(() => abrirSobreprecio(t, x)),
          title: `Pagado por él ${euros(t.price)}; el día antes valía ${euros(x.valor)}`,
        }, h('b', {}, conSigno(x.extra, corto)), Math.abs(x.pct) >= 0.5 && h('span.mst-detalle', {}, porcentaje(x.pct, 0))));
      const b = beneficio(estado.transacciones, t);
      colocar(precio.parentNode, 'beneficio', b ? `${b.total}|${b.dias}` : '', () =>
        h('button.mst-chip.' + (b.total >= 0 ? 'mst-bien' : 'mst-mal'), {
          type: 'button', onclick: sinPropagar(() => abrirBeneficio(b)),
          title: `Comprado por ${euros(b.compra.price)}, vendido por ${euros(b.venta.price)} tras ${plural(b.dias, 'día', 'días')}`,
        }, flecha(b.total), h('b', {}, corto(Math.abs(b.total))), h('span.mst-detalle', {}, `${b.pct == null ? '' : porcentaje(b.pct, 0) + ' · '}${b.dias} d`)));
    }
  }
  return nuevas;
}
