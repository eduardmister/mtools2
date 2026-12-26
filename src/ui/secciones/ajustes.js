/** Ajustes, copia de datos y diagnóstico. */
import { CONFIG } from '../../config.js';
import { haceCuanto, plural } from '../../dominio/texto.js';
import { cargarCopiaRemota, cargarExterno, exportarArchivo, guardarToken, hayToken, importar, subirAGitHub } from '../../nucleo/almacen.js';
import { ajustar, ajustes, cambio, estado } from '../../nucleo/estado.js';
import { exportarPlantilla } from '../csv.js';
import { h } from '../dom.js';
import { boton, botonAsync, etiqueta, linea, nota, segmentos } from '../piezas.js';
import { aplicarTema } from '../tema.js';

let salirDeTodo = () => {};
export const alSalir = (f) => { salirDeTodo = f; };

const interruptor = (texto, detalle, clave, repintar) => h('div.mini-row', {},
  h('span', {}, h('b', {}, texto), detalle && h('small', {}, detalle)),
  h('button.toggle-pill', {
    type: 'button', role: 'switch', 'aria-checked': String(!!ajustes[clave]), 'aria-pressed': String(!!ajustes[clave]), 'aria-label': texto,
    onclick: () => { ajustar(clave, !ajustes[clave]); cambio(); repintar(); },
  }, ajustes[clave] ? 'Sí' : 'No'));

export function ajustesSeccion(repintar) {
  const elegir = (clave) => (v) => { ajustar(clave, v); aplicarTema(); cambio(); repintar(); };
  const archivo = h('input', {
    type: 'file', accept: 'application/json,.json', hidden: true,
    onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { aviso.textContent = `Mezclados los datos de ${plural(importar(JSON.parse(await f.text())), 'jugador', 'jugadores')}.`; } catch (x) { aviso.textContent = 'No se ha podido leer: ' + x.message; }
      e.target.value = '';
    },
  });
  const aviso = h('p.nota', { role: 'status' });
  const token = h('input', { type: 'password', placeholder: hayToken() ? 'Guardado en este navegador' : 'Pega aquí tu token', 'aria-label': 'Token de GitHub', autocomplete: 'off', 'data-foco': 'token' });
  const ext = estado.externo;

  return [
    h('div', {}, etiqueta('Tema'), segmentos('Tema', [['auto', 'Como Mister'], ['claro', 'Claro'], ['oscuro', 'Oscuro']], ajustes.tema, elegir('tema'))),
    h('div', {}, etiqueta('Cuánto se puede deber en tu liga', '% del valor del equipo'),
      segmentos('Margen', [['auto', 'Auto'], ['0', '0 %'], ['0.25', '25 %'], ['0.5', '50 %'], ['sin-limite', 'Sin límite']], ajustes.margen, elegir('margen'))),
    h('div.mini-list', {}, etiqueta('En las pantallas de Mister'),
      interruptor('Indicadores en cada jugador', 'Cláusula, titularidad, rival y recuperación', 'indicadores', repintar),
      interruptor('Verlos todos siempre', 'Sin el botón «+N»', 'verTodos', repintar),
      interruptor('Tecla 1 para volver atrás', null, 'atajoAtras', repintar)),

    h('div.mini-list', {}, etiqueta('Tus datos'),
      interruptor('Actualizar los datos solo', `Al abrir Mister, si tienen más de ${CONFIG.horasEntreLecturas} horas o ha cambiado el mercado`, 'autoActualizar', repintar),
      h('div.botones', {},
        botonAsync('Descargar plantilla (CSV)', async () => exportarPlantilla()),
        botonAsync('Guardar copia', async () => { exportarArchivo(); return 'Descargada'; }),
        boton('Cargar copia', () => archivo.click()),
        botonAsync('Recargar FutbolFantasy', async () => { await cargarExterno(); return `${estado.externo.total} jugadores`; }, { haciendo: 'Leyendo…' })),
      archivo, aviso),

    h('details', { 'data-id': 'github' }, h('summary', {}, h('span', {}, 'Compartir entre dispositivos'), h('strong', {}, hayToken() ? 'Activado' : 'GitHub')),
      h('div.dentro', {},
        nota(`Sube una copia a ${CONFIG.github.repo}. Ese archivo es público: contiene los nombres, saldos y movimientos de tu liga.`),
        h('div.campo', {}, token),
        nota('El token se queda en este navegador, al alcance de la propia web de Mister. Usa uno que solo pueda escribir en ese repositorio y que caduque.'),
        h('div.botones', { style: 'padding-bottom:8px' },
          boton('Guardar token', () => { if (token.value.trim()) { guardarToken(token.value); token.value = ''; token.blur(); repintar(); } }),
          hayToken() && boton('Borrar token', () => { guardarToken(null); repintar(); }, '.peligro'),
          hayToken() && botonAsync('Subir copia', subirAGitHub, { haciendo: 'Subiendo…', hecho: 'Subida' }),
          botonAsync('Traer copia', async () => `${await cargarCopiaRemota()} jugadores`, { haciendo: 'Leyendo…' })))),

    h('details', { 'data-id': 'diagnostico' }, h('summary', {}, h('span', {}, 'Diagnóstico'), h('strong', {}, 'v' + CONFIG.version)),
      h('div.dentro', {},
        linea('Liga', estado.liga.nombre || '—'),
        linea('Jugadores conocidos', String(estado.jugadores.size)),
        linea('FutbolFantasy', ext.total ? `${ext.total}, ${haceCuanto(ext.generado)}` : 'sin datos'),
        linea('Días de histórico', String(estado.historico.fechas?.length || 0)),
        linea('Movimientos', String(Object.keys(estado.transacciones).length)),
        estado.registro.slice(0, 12).map((x) => nota(`${new Date(x.t).toLocaleTimeString('es-ES')} · ${x.texto}`)))),

    boton('Quitar MisterTools de la página', () => salirDeTodo(), '.peligro'),
  ];
}
