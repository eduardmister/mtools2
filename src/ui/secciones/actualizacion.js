import { haceCuanto } from '../../dominio/texto.js';
import { ajustes } from '../../nucleo/estado.js';
import { actualizar, cancelar, tarea } from '../../nucleo/red.js';
import { h } from '../dom.js';
import { boton, etiqueta, nota } from '../piezas.js';

/** Botón de actualización con su avance. */
export function actualizacion(repintar) {
  if (tarea.activa) {
    return h('div.mini-list', {},
      etiqueta(`Leyendo datos de Mister…`, `${tarea.hechas} de ${tarea.total}`),
      h('div.avance', {}, h('i', { style: `width:${(tarea.hechas / tarea.total) * 100}%` })),
      boton('Parar', () => { cancelar(); repintar(); }));
  }
  return h('div.mini-list', {},
    boton('Actualizar datos', () => actualizar(repintar), '.principal'),
    tarea.error
      ? h('p.nota.neg', {}, 'No se ha podido leer todo: ' + tarea.error + '. Los datos anteriores siguen aquí.')
      : nota(tarea.terminada ? `Actualizado ${haceCuanto(tarea.terminada)}.${ajustes.autoActualizar ? ' Se vuelve a leer solo cuando hace falta.' : ''}` : 'Consulta saldos, calendario, mercado, plantilla y cláusulas. Solo lee: no cambia nada en Mister.'));
}
