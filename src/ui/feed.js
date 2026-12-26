/** Feed de Inicio: guarda compras, ventas y clausulazos y enseña el beneficio. */
import { corto, euros, instanteDelFeed, leerEuros, normalizar, plural, porcentaje } from '../dominio/texto.js';
import { anotar, beneficio, claveTx } from '../dominio/transacciones.js';
import { estado } from '../nucleo/estado.js';
import { flecha, h } from './dom.js';
import { colocar } from './filas.js';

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
      const b = beneficio(estado.transacciones, estado.transacciones[claveTx(tx)]);
      colocar(precio.parentNode, 'beneficio', b ? `${b.total}|${b.dias}` : '', () =>
        h('span.mst-chip.' + (b.total >= 0 ? 'mst-bien' : 'mst-mal'), {
          title: `Comprado por ${euros(b.compra.price)}, vendido por ${euros(b.venta.price)} tras ${plural(b.dias, 'día', 'días')}`,
        }, flecha(b.total), h('b', {}, corto(Math.abs(b.total))), b.pct != null && ` ${porcentaje(b.pct, 0)}`, ` · ${b.dias} d`));
    }
  }
  return nuevas;
}
