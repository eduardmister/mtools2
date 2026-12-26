/** Lee y completa la pantalla de Mister que haya delante. */
import { ajustes, cambio, estado, fallo } from '../nucleo/estado.js';
import { guardarMiSaldo, guardarPlantilla, guardarSaldo } from '../nucleo/ingesta.js';
import { pintarAlineacion } from './alineacion.js';
import { quitar } from './dom.js';
import { pintarEvolucion } from './evolucion.js';
import { leerFeed } from './feed.js';
import { SEL, leerFila, leerSaldosDePantalla, pintarJugador, pintarManager } from './filas.js';
import { pintarPaginaJugador, pintarPerfil } from './paginas.js';
import { aplicarTema } from './tema.js';

/** Un fallo en una parte no impide las demás. */
const paso = (nombre, f) => { try { return f(); } catch (e) { fallo(nombre, e); return null; } };
const entero = (el, attr) => parseInt(el.getAttribute(attr), 10) || null;

/** Pantalla "Equipo": la plantilla propia y quién está en venta. */
function leerMiEquipo() {
  if (!/^\/team\b/.test(location.pathname)) return false;
  const botones = [...document.querySelectorAll('button.btn-sale[data-id_player]')];
  if (!botones.length) return false;
  const ids = [];
  for (const b of botones) {
    const id = b.getAttribute('data-id_player');
    ids.push(id);
    const j = estado.jugadores.get(id) || { id };
    j.enVenta = b.classList.contains('btn--accent') || /en venta/i.test(b.textContent);
    estado.jugadores.set(id, j);
  }
  const dueno = botones[0].getAttribute('data-id_owner');
  if (dueno && dueno !== '0') estado.yo.id = dueno;
  const antes = estado.yo.plantilla.join();
  guardarPlantilla(ids);
  document.querySelectorAll(SEL.fila).forEach(leerFila);
  const valores = estado.yo.plantilla.map((id) => estado.jugadores.get(id)?.value);
  if (valores.every(Boolean)) estado.yo.valorEquipo = valores.reduce((a, b) => a + b, 0);
  return estado.yo.plantilla.join() !== antes;
}

/** El saldo propio lo tiene la página sin pedir nada. */
const leerMiSaldo = () => {
  const b = window._FG_user?.balance;
  return b && typeof b === 'object' ? guardarMiSaldo(b) : false;
};

function pintarFilas(planificar) {
  if (!ajustes.indicadores) {
    quitar('indicadores');
    quitar('variacion');
    return;
  }
  document.querySelectorAll(SEL.mercado).forEach((li) => {
    const fila = li.querySelector(SEL.fila);
    if (!fila) return;
    const fin = entero(li, 'data-ends');
    const dueno = li.getAttribute('data-owner')?.trim();
    // El botón verde de pujar lleva escrita tu puja.
    const puja = li.querySelector('.btn-bid.btn--accent[data-popup="bid"]');
    pintarJugador(fila, {
      precio: entero(li, 'data-price'),
      dueno: dueno && dueno !== '0' ? dueno : null,
      fin: fin && (fin < 1e12 ? fin * 1000 : fin),
      oferta: puja ? parseInt(puja.textContent.replace(/\D/g, ''), 10) || null : null,
    }, planificar);
  });
  document.querySelectorAll(SEL.fila).forEach((fila) => {
    if (fila.closest(SEL.mercado)) return;
    if (fila.querySelector(SEL.usuario)) pintarManager(fila);
    else if (fila.querySelector(SEL.foto)) pintarJugador(fila, null, planificar);
  });
}

export function repasar(planificar) {
  aplicarTema();
  const cambios = [
    paso('el saldo', leerMiSaldo),
    paso('tu equipo', leerMiEquipo),
    paso('el feed', leerFeed),
  ].some(Boolean);
  paso('los saldos', () => leerSaldosDePantalla(guardarSaldo));
  paso('las filas', () => pintarFilas(planificar));
  paso('la alineación', pintarAlineacion);
  paso('la ficha', () => pintarPaginaJugador(planificar));
  paso('el perfil', pintarPerfil);
  paso('la clasificación', pintarEvolucion);
  if (cambios) cambio();
}
export { leerFeed };
