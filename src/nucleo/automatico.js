/** Lee los datos de Mister sin que haya que pulsar nada, cuando ya son viejos. */
import { CONFIG } from '../config.js';
import { ajustes, anotarRegistro } from './estado.js';
import { lecturas } from './almacen.js';
import { actualizar, tarea } from './red.js';

const HORA = 36e5;
/** Mister resuelve las pujas y cambia los valores a las 5:00; se deja un margen. */
const CAMBIO_DE_MERCADO = [5, 20];

/** Último cambio de mercado anterior a `ahora`, en ms. */
export function ultimoMercado(ahora) {
  const d = new Date(ahora);
  d.setHours(...CAMBIO_DE_MERCADO, 0, 0);
  if (d > ahora) d.setDate(d.getDate() - 1);
  return d.getTime();
}

/**
 * ¿Hay que volver a leer? Sí, si la última lectura tiene más de unas horas o es
 * anterior al último cambio de mercado. Tras un intento se espera una hora,
 * haya salido bien o no: nunca se insiste.
 */
export function tocaActualizar({ ahora = Date.now(), completa = 0, intento = 0 }) {
  if (ahora - (intento || 0) < HORA) return false;
  return ahora - (completa || 0) > CONFIG.horasEntreLecturas * HORA || (completa || 0) < ultimoMercado(ahora);
}

/** Última vez que empezó sola: el navegador puede no dejar apuntarlo. */
let ultima = 0;
/** Devuelve true si ha empezado una lectura. Una versión nueva puede necesitar datos que la anterior no leía. */
export function actualizarSiToca() {
  if (!ajustes.autoActualizar || tarea.activa || document.hidden || Date.now() - ultima < HORA) return false;
  if (lecturas().version === CONFIG.version && !tocaActualizar(lecturas())) return false;
  ultima = Date.now();
  anotarRegistro('Actualización automática');
  actualizar();
  return true;
}
