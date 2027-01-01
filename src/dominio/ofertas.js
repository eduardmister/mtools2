/**
 * ¿Conviene aceptar una oferta o esperar? Solo mira el dinero. Función pura.
 *
 * Mister ofrece entre el 95 % y el 105 % del valor, así que otra oferta suya
 * será, de media, de lo que valga entonces. Se compara la de ahora con lo que se
 * espera de la próxima y con lo que se espera que valga en una semana.
 */

/** Por debajo de esto, la diferencia no justifica esperar. */
const NOTABLE = 0.005;

/**
 * @param {number} oferta
 * @param {number} valor        el de hoy
 * @param {number|null} hoy     lo que ha cambiado hoy, en %
 * @param {number|null} semana  lo que se espera que cambie en 7 días, en %, o null si no se sabe
 * @returns {{parte, acepta, motivo: 'semana'|'proxima'|'baja'|'bien', extra, enSemana}|null}
 *   `parte` = % del valor que ofrecen; `extra` = lo que se espera ganar esperando; `enSemana` = valor previsto.
 */
export function aconsejarOferta({ oferta, valor, hoy = null, semana = null }) {
  if (!(oferta > 0) || !(valor > 0)) return null;
  // Si está subiendo, no se cuenta con ello para la próxima: puede llegar hoy mismo.
  const proxima = valor * (1 + Math.min(0, hoy || 0) / 100);
  const enSemana = semana == null ? null : valor * (1 + semana / 100);
  const mejor = Math.max(proxima, enSemana ?? 0);
  const extra = Math.round(mejor - oferta);
  const acepta = extra <= valor * NOTABLE;
  return {
    parte: (oferta / valor) * 100, acepta, extra, enSemana: enSemana && Math.round(enSemana),
    motivo: acepta ? (enSemana != null && enSemana < valor * 0.985 ? 'baja' : 'bien') : mejor === proxima ? 'proxima' : 'semana',
  };
}
