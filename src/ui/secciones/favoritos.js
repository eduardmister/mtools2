/** Tus favoritos de Mister, y si ya se puede ir a por alguno. */
import { estaBlindado, valorClausula } from '../../dominio/clausulas.js';
import { corto, decimal, fechaHora } from '../../dominio/texto.js';
import { POSICION, alcanzasClausula, bajaDe, clausulasAbiertas, externoDe, loQueSuma, misFavoritos, pujaPropia, valorDe, variacionHoy } from '../../nucleo/consultas.js';
import { estado, miPuja } from '../../nucleo/estado.js';
import { enMercado } from '../../nucleo/mercado.js';
import { h } from '../dom.js';
import { abrirFicha } from '../ficha.js';
import { etiqueta, nota, vacio, variacion } from '../piezas.js';
import { actualizacion } from './actualizacion.js';
import { comoSeConsigue } from './conseguir.js';

/** Cómo está hoy: frases con su tono, lo que sumaría a tu once y si se puede hacer algo (0 = está en el mercado, 1 = te llega, 2 = nada). */
function situacion(j) {
  const enVenta = enMercado(j);
  const via = !enVenta ? 'clausula' : j.dueno ? 'oferta' : 'mercado';
  const frases = [{ texto: !enVenta && !j.dueno ? 'libre · hoy no está en el mercado' : comoSeConsigue({ jugador: j, via, propia: pujaPropia(j) }), tono: enVenta ? 'medio' : null }];
  const clausula = j.dueno ? valorClausula(j) : null;
  const puja = miPuja().valor;
  if (clausula != null && puja != null) {
    const llega = alcanzasClausula(j);
    frases.push({
      texto: `cláusula ${corto(clausula)}: ${estaBlindado(j) ? `blindado hasta el ${fechaHora(j.blindaje)}` : !llega ? `te faltan ${corto(clausula - puja)}` : clausulasAbiertas() ? 'te llega para pagarla' : 'te llega, pero hoy están cerradas'}`,
      tono: llega && clausulasAbiertas() ? 'pos' : null,
    });
  }
  return { frases, orden: enVenta ? 0 : alcanzasClausula(j) ? 1 : 2, clausula, suma: loQueSuma(j)?.suma || 0 };
}

export function favoritos(planificar, repintar) {
  if (![...estado.jugadores.values()].some((j) => j.favorito !== undefined)) return [nota('Aún no he leído cuáles son tus favoritos de Mister.'), actualizacion(repintar)];
  const l = misFavoritos().map((j) => ({ j, ...situacion(j) }));
  if (!l.length) {
    return vacio('Aún no tienes favoritos', 'Abre la ficha de un jugador en Mister y toca la estrella de arriba. Cuando vuelvas a MisterTools sabrás si ha salido al mercado, se ha lesionado, le han cambiado la cláusula o ya puedes pagarla.');
  }
  // En el mercado, el que antes cierra; con dueño, la cláusula más baja; después los libres, por lo que suman.
  const segundo = (x) => (x.orden ? x.clausula ?? 1e12 : x.j.cierre);
  l.sort((a, b) => a.orden - b.orden || segundo(a) - segundo(b) || b.suma - a.suma);
  return [
    h('div.mini-list', {}, etiqueta('Tus favoritos', 'en tu once'), l.map(({ j, frases, suma }) => {
      const ext = externoDe(j);
      const valor = valorDe(j, ext);
      const baja = bajaDe(j, ext);
      return h('button.mini-row', { type: 'button', onclick: () => abrirFicha(j.id, planificar) },
        h('span', {}, h('b', {}, j.name), ' ' + (POSICION[j.position] || ''),
          baja && !baja.suave && h('span', { class: baja.tipo === 'duda' ? 'medio' : 'neg' }, ' · ' + baja.texto.toLowerCase()),
          frases.map(({ texto, tono }) => h('small.num' + (tono ? '.' + tono : ''), {}, texto))),
        h('div.der', {}, h('strong.num' + (suma ? '.pos' : ''), {}, suma ? `+${decimal(suma)} puntos` : 'no suma'),
          h('small.num', {}, corto(valor), ' ', variacion(variacionHoy(j.id, valor, ext), corto))));
    })),
    nota('Son los que has marcado con la estrella en su ficha de Mister: se ponen y se quitan allí. Lo que cambie en ellos sale arriba en Resumen, en Novedades.'),
  ];
}
