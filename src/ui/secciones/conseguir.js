/** Con qué palabras se dice cómo se consigue un jugador y por cuánto. Lo usan las listas de fichajes y los planes. */
import { corto, duracion } from '../../dominio/texto.js';
import { duenoDe } from '../../nucleo/consultas.js';

/** "libre · cierra en 13 h", "lo vende Ana · cierra en 13 h" o "de Ana", pagando su cláusula. */
export function comoSeConsigue({ jugador: j, via, propia }) {
  const dueno = duenoDe(j)?.nombre || 'otro mánager';
  if (via === 'clausula') return `de ${dueno}`;
  const que = via === 'oferta' ? (propia ? `ya le has ofrecido a ${dueno}` : `lo vende ${dueno}`) : propia ? 'ya has pujado' : 'libre';
  // Sin partir "1 d 13 h" en dos líneas.
  return `${que} · cierra en ${duracion(j.cierre - Date.now()).replace(/ /g, '\u00a0')}`;
}
export const PRECIO = { mercado: 'puja', oferta: 'oferta', clausula: 'cláusula' };
export const precioDe = (c) => `${c.propia ? 'tu ' : ''}${PRECIO[c.via]} ${corto(c.precio)}`;
