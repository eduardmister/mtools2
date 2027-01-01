/** Panel «Ofertas recibidas» de Mister: en cada oferta, si conviene aceptarla o esperar. Ni acepta ni rechaza nada. */
import { infoClausula } from '../dominio/clausulas.js';
import { aconsejarOferta } from '../dominio/ofertas.js';
import { conSigno, corto, decimal, euros, leerEuros, porcentaje } from '../dominio/texto.js';
import { compraDe, externoDe, preverValor, valorDe, variacionHoy } from '../nucleo/consultas.js';
import { estado } from '../nucleo/estado.js';
import { h, sinPropagar } from './dom.js';
import { colocar } from './filas.js';
import { linea, lista, nota } from './piezas.js';
import { abrirVentana } from './ventana.js';

const PORQUE = {
  semana: (c) => `en 7 días, ${corto(c.extra)} más`,
  proxima: () => 'la próxima suele ser mejor',
  baja: () => 'su valor está bajando',
  bien: () => null,
};

/** Una cesión no es una venta, y en un cambio por jugadores el importe no lo dice todo. */
const soloDinero = (li) => !li.querySelector('.barter-player, [data-popup="loan-confirm"], .loan-end');

function abrirConsejo(j, oferta, valor, c) {
  const clausula = infoClausula(j, compraDe(j));
  abrirVentana(j.name || 'Oferta', lista(c.acepta ? 'Buena oferta' : 'Mejor esperar',
    linea('Te ofrecen', `${euros(oferta)} (${decimal(c.parte, 0)} %)`),
    linea('Vale hoy', euros(valor)),
    c.enSemana != null && linea('Valdría en 7 días', `${euros(c.enSemana)} (${porcentaje((c.enSemana / valor - 1) * 100, 0)})`),
    !c.acepta && linea('Esperando, de media', conSigno(c.extra), { tono: 'pos' }),
    clausula?.reembolso > 0 && linea('Si antes bajas su cláusula', conSigno(clausula.reembolso), { tono: 'pos', titulo: 'Al venderlo se pierde lo que podrías recuperar bajándola al mínimo' })),
  nota('Solo mira el dinero: no cuenta si te hace falta en el once ni si necesitas saldo antes de la jornada. Las ofertas de Mister van del 95 % al 105 % del valor.'));
}

export function pintarOfertas() {
  for (const caja of document.querySelectorAll('.sw-market-offers .offer-wrapper')) {
    const id = caja.querySelector('.player-avatar[data-id_player], .btn-resale[data-id_player]')?.getAttribute('data-id_player');
    const j = estado.jugadores.get(id);
    for (const li of caja.querySelectorAll('.player-offers > li[data-id-offer]')) {
      const info = li.querySelector('.info');
      if (!info) continue;
      const ext = j?.name ? externoDe(j) : null;
      const valor = j?.name ? valorDe(j, ext) : null;
      const oferta = leerEuros(li.querySelector('.amount')?.textContent);
      // La que ya has rechazado no necesita consejo.
      const sirve = valor && soloDinero(li) && !li.querySelector('.btn-decline.btn--red');
      const c = sirve ? aconsejarOferta({ oferta, valor, hoy: variacionHoy(id, valor, ext)?.pct, semana: preverValor(j)?.pct }) : null;
      const texto = c && [`${Math.round(c.parte)} % de su valor`, PORQUE[c.motivo](c)].filter(Boolean).join(' · ');
      colocar(info, 'consejo', c ? `${c.acepta}|${texto}|${oferta}|${valor}` : '', () =>
        h('button.mst-chip.mst-consejo.' + (c.acepta ? 'mst-bien' : 'mst-aviso'), {
          type: 'button', title: 'Ver por qué', onclick: sinPropagar(() => abrirConsejo(j, oferta, valor, c)),
        }, h('b', {}, c.acepta ? 'Acepta' : 'Espera'), texto));
    }
  }
}
