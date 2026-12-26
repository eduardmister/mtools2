/** Preguntas habituales sobre el estado: cruzan Mister, FutbolFantasy e historial. */
import { equipoPorId } from '../dominio/equipos.js';
import { emparejar, proximoRival } from '../dominio/externo.js';
import { fechaLocal } from '../dominio/texto.js';
import { ultimaCompra } from '../dominio/transacciones.js';
import { alDia, cambioEn, unirSeries } from '../dominio/valores.js';
import { estado } from './estado.js';

const HORA = 36e5;
export const POSICION = { 1: 'POR', 2: 'DF', 3: 'MC', 4: 'DL' };

/** ¿Se ha leído de Mister hace menos de `horas`? */
export const reciente = (x, horas = 30) => !!x?.visto && Date.now() - x.visto < horas * HORA;

let memoria = { version: -1, m: new Map() };
function recordar(k, f) {
  if (memoria.version !== estado.version) memoria = { version: estado.version, m: new Map() };
  if (!memoria.m.has(k)) memoria.m.set(k, f());
  return memoria.m.get(k);
}

/** Ficha de FutbolFantasy de un jugador de Mister, o null. */
export const fichaExterna = (nombre, { equipoId, valor } = {}) =>
  recordar(`ext|${nombre}|${equipoId}|${valor}`, () => emparejar(estado.externo.indice, nombre, { equipoId, valor }));
export const externoDe = (j) => fichaExterna(j.name, { equipoId: j.teamId, valor: j.value });

/** Próximo rival: el de Mister si es de la jornada que viene; si no, el de FutbolFantasy. */
export function rivalDe(j, ext) {
  const p = j?.partido;
  const codigo = p && p.jornada != null && p.jornada === estado.jornada?.numero ? equipoPorId(p.rival)?.codigo : null;
  if (!codigo) return proximoRival(ext, estado.clasificacion);
  return proximoRival({ rival: codigo, local: p.local, dificultad: ext?.rival === codigo ? ext.dificultad : null }, estado.clasificacion);
}

/** Valor de mercado más reciente que se conoce. */
export function valorDe(j, ext = externoDe(j)) {
  const delDia = (ms) => fechaLocal(ms || 0) === fechaLocal();
  if (j.value && (delDia(j.valorVisto) || !ext?.valor)) return j.value;
  return (estado.externo.generado || 0) > (j.valorVisto || 0) ? ext.valor : j.value || ext.valor;
}

/** Serie de valores: histórico del scraper + lo leído en este navegador. */
export function serieDe(id, ext) {
  return recordar(`serie|${id}|${ext?.slug}`, () => {
    const miles = (ext && estado.historico.valores?.[ext.slug]) || [];
    const remota = miles.map((v, i) => [estado.historico.fechas[i], v ? v * 1000 : null]);
    return unirSeries([remota, estado.historial[id]?.s]);
  });
}

/** Cambio de valor respecto a ayer: { cambio, pct } o null si no se sabe. */
export function variacionHoy(id, valor, ext) {
  // FutbolFantasy da la variación del valor que publica: vale si es el mismo.
  if (ext?.cambio != null && ext.valor && (!valor || ext.valor === valor)) {
    const antes = ext.valor - ext.cambio;
    return antes > 0 ? { cambio: ext.cambio, pct: (ext.cambio / antes) * 100 } : null;
  }
  const serie = serieDe(id, ext);
  return alDia(serie) ? cambioEn(serie, 1) : null;
}

export const compraDe = (j) => j?.compra ?? ultimaCompra(estado.transacciones, j?.id)?.price ?? null;

export function duenoDe(j) {
  if (!j?.dueno) return null;
  const { id, nombre } = j.dueno;
  return { id, nombre: nombre || estado.managers.get(id)?.nombre || estado.saldos[id]?.nombre || null };
}

/** Plantilla propia con el valor al día. */
export const miPlantilla = () =>
  estado.yo.plantilla.map((id) => estado.jugadores.get(id)).filter((j) => j?.name)
    .map((j) => ({ ...j, value: valorDe(j) }));

export const rivales = () =>
  Object.entries(estado.saldos).filter(([id]) => id !== estado.yo.id).map(([id, s]) => ({ id, ...s }));

/**
 * Baja para la próxima jornada. Manda Mister si se ha leído hace poco; lo que
 * no diga, se completa con FutbolFantasy.
 */
export function bajaDe(j, ext) {
  const parte = reciente(j, 72) ? j.parte : null;
  const deFuera = [ext?.motivo, ext?.vuelta].filter(Boolean).join(' · ');
  if (parte?.tipo === 'sancion' || ext?.sancionado) return { tipo: 'sancion', texto: 'Sancionado', detalle: parte?.detalle || 'Sancionado para la próxima jornada' };
  if (parte?.tipo === 'lesion' || (!parte && ext?.lesion === 'baja')) return { tipo: 'lesion', texto: 'Lesionado', detalle: parte?.detalle || deFuera || 'Mister lo marca como lesionado' };
  if (parte?.tipo === 'duda' || ext?.lesion === 'duda') return { tipo: 'duda', texto: 'Duda', detalle: parte?.detalle || deFuera || 'Con molestias' };
  if (ext?.lesion === 'recuperandose') return { tipo: 'vuelve', texto: 'Vuelve', suave: true, detalle: deFuera || 'Recuperándose' };
  return null;
}
