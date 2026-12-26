/** Plantilla propia en CSV para Excel (separador ; y BOM, como lo abre Excel en España). */
import { infoClausula, valorClausula } from '../dominio/clausulas.js';
import { equipoPorId } from '../dominio/equipos.js';
import { fechaLocal } from '../dominio/texto.js';
import { descargar } from '../nucleo/almacen.js';
import { POSICION, compraDe, externoDe, miPlantilla } from '../nucleo/consultas.js';

const celda = (v) => {
  const t = String(v ?? '');
  // Un texto que empieza por = + - @ Excel lo ejecutaría como fórmula.
  const seguro = typeof v === 'string' && /^[=+\-@]/.test(t) ? "'" + t : t;
  return /[";\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};

export function exportarPlantilla() {
  const plantilla = miPlantilla();
  if (!plantilla.length) throw new Error('abre antes la pantalla de tu equipo');
  const filas = plantilla
    .sort((a, b) => a.position - b.position || b.value - a.value)
    .map((j) => {
      const ext = externoDe(j);
      return [POSICION[j.position], equipoPorId(j.teamId)?.codigo, j.name, j.value, valorClausula(j),
        infoClausula(j, compraDe(j))?.reembolso, ext?.probabilidad, ext?.vuelta || (ext?.sancionado ? 'Sancionado' : '')];
    });
  const cabecera = ['Posicion', 'Equipo', 'Nombre', 'Valor', 'Clausula', 'Importe rebaja clausula', 'Titularidad %', 'Estado'];
  descargar(`plantilla_${fechaLocal()}.csv`, '\ufeff' + [cabecera, ...filas].map((f) => f.map(celda).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  return `Descargado: ${plantilla.length} jugadores`;
}
