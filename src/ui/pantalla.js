/** Lee y completa la pantalla de Mister que haya delante. */
import { completarValores } from '../nucleo/consultas.js';
import { ajustes, cambio, estado, fallo } from '../nucleo/estado.js';
import { guardarMiSaldo, guardarPlantilla, guardarSaldo, sumarPlantilla } from '../nucleo/ingesta.js';
import { FILA, apuntarEnVenta, leerFilaDeMercado } from '../nucleo/mercado.js';
import { pintarAlineacion } from './alineacion.js';
import { quitar } from './dom.js';
import { pintarEvolucion } from './evolucion.js';
import { leerFeed } from './feed.js';
import { SEL, leerFila, leerSaldosDePantalla, pintarJugador, pintarManager } from './filas.js';
import { pintarOfertas } from './ofertas.js';
import { pintarPaginaJugador, pintarPerfil } from './paginas.js';
import { aplicarTema } from './tema.js';

/** Un fallo en una parte no impide las demás. */
const paso = (nombre, f) => { try { return f(); } catch (e) { fallo(nombre, e); return null; } };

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
  sumarPlantilla();
  return estado.yo.plantilla.join() !== antes;
}

/** El saldo propio lo tiene la página sin pedir nada. */
const leerMiSaldo = () => {
  const b = window._FG_user?.balance;
  return b && typeof b === 'object' ? guardarMiSaldo(b) : false;
};

function leerMovimientos() {
  const nuevos = leerFeed();
  if (nuevos) completarValores();
  return nuevos > 0;
}

function pintarFilas(planificar) {
  if (!ajustes.indicadores) {
    quitar('indicadores');
    quitar('variacion');
    return;
  }
  // Primero se leen todas: así las cuentas de la liga entera se hacen una vez y no por fila.
  document.querySelectorAll(SEL.fila).forEach(leerFila);
  document.querySelectorAll(FILA).forEach((li) => {
    const fila = li.querySelector(SEL.fila);
    const m = fila && leerFilaDeMercado(li);
    if (!m) return;
    apuntarEnVenta(m);
    pintarJugador(fila, m, planificar);
  });
  document.querySelectorAll(SEL.fila).forEach((fila) => {
    if (fila.closest(FILA)) return;
    if (fila.querySelector(SEL.usuario)) pintarManager(fila);
    else if (fila.querySelector(SEL.foto)) pintarJugador(fila, null, planificar);
  });
}

export function repasar(planificar) {
  aplicarTema();
  const cambios = [
    paso('el saldo', leerMiSaldo),
    paso('tu equipo', leerMiEquipo),
    paso('el feed', leerMovimientos),
  ].some(Boolean);
  paso('los saldos', () => leerSaldosDePantalla(guardarSaldo));
  paso('las filas', () => pintarFilas(planificar));
  paso('las ofertas', pintarOfertas);
  paso('la alineación', pintarAlineacion);
  paso('la ficha', () => pintarPaginaJugador(planificar));
  paso('el perfil', pintarPerfil);
  paso('la clasificación', pintarEvolucion);
  if (cambios) cambio();
}
export { leerFeed };
