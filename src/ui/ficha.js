/** Ventana con todo lo que se sabe de un jugador. */
import { estaBlindado, infoClausula } from '../dominio/clausulas.js';
import { equipoPorId } from '../dominio/equipos.js';
import { conSigno, decimal, euros, fechaHora, haceCuanto, porcentaje } from '../dominio/texto.js';
import { alDia, amortizacion, cambioEn, rango } from '../dominio/valores.js';
import { POSICION, bajaDe, compraDe, duenoDe, externoDe, reciente, rivalDe, serieDe, valorDe, variacionHoy } from '../nucleo/consultas.js';
import { estado } from '../nucleo/estado.js';
import { boton, curvaDeValor, linea, lista, nota } from './piezas.js';
import { abrirVentana } from './ventana.js';

export const textoRival = (r) => (r ? `${r.local == null ? '' : r.local ? 'vs ' : 'en '}${r.nombre}${r.texto ? ' · ' + r.texto : ''}` : null);

export function abrirFicha(id, planificar) {
  const j = estado.jugadores.get(String(id));
  if (!j) return;
  const ext = externoDe(j);
  const serie = serieDe(j.id, ext);
  const valor = valorDe(j, ext);
  const c = infoClausula({ ...j, value: valor }, compraDe(j));
  const baja = bajaDe(j, ext);
  const temporada = j.pointsHistory?.[0];
  const media = j.avg || ext?.media || temporada?.avg;
  const hoy = variacionHoy(j.id, valor, ext);
  const fila = (n, v, o) => (v == null || v === '—' ? null : linea(n, v, o));
  const cambio = (n, x) => x && linea(n, `${conSigno(x.cambio)} (${porcentaje(x.pct)})`, { tono: x.cambio >= 0 ? 'pos' : 'neg' });
  const am = c && amortizacion(c.actual, valor, serie);
  const r = rango(serie, valor, j.rango);

  const cerrar = abrirVentana(j.name,
    nota([POSICION[j.position], equipoPorId(j.teamId)?.nombre, duenoDe(j)?.nombre && 'de ' + duenoDe(j).nombre].filter(Boolean).join(' · ')),
    lista('Deportivo',
      baja && linea(baja.texto, baja.detalle, { tono: baja.suave || baja.tipo === 'duda' ? 'medio' : 'neg' }),
      fila('Probabilidad de ser titular', ext?.probabilidad != null ? ext.probabilidad + ' %' : null),
      fila('Papel en el equipo', ext?.estado),
      fila('Próximo partido', textoRival(rivalDe(j, ext))),
      ext?.apercibido && linea('Apercibido', 'Una amarilla más y se pierde un partido', { tono: 'medio' }),
      fila('Media de puntos', media ? decimal(Number(media)) : null)),
    curvaDeValor(serie),
    lista('Mercado',
      linea('Valor', euros(valor)),
      cambio('Hoy', hoy),
      ...(alDia(serie) ? [3, 7, 30].map((d) => cambio(`Últimos ${d} días`, cambioEn(serie, d))) : []),
      r && linea('Respecto a su máximo', porcentaje(r.desdeMax), { titulo: 'Máximo: ' + euros(r.max) }),
      c && linea('Cláusula', euros(c.actual)),
      estaBlindado(j) && linea('Blindado hasta', fechaHora(j.blindaje)),
      c && linea('Cláusula mínima', euros(c.minima)),
      c?.reembolso > 0 && linea('Recuperas si la bajas al mínimo', '+' + euros(c.reembolso), { tono: 'pos' }),
      am && am.dias > 0 && linea('La cláusula se amortiza en', am.dias === Infinity ? 'No sube de valor' : `${am.dias} días`),
      j.clausesRanking != null && linea('Más robados por cláusula', 'n.º ' + j.clausesRanking)),
    !reciente(j) && nota(`Cláusula y dueño leídos en Mister ${haceCuanto(j.visto)}: abre su ficha para actualizarlos.`),
    planificar && c && !estado.yo.plantilla.includes(j.id) &&
      boton('Planificar su fichaje', () => { cerrar(); planificar(j.id); }, '.principal'));
}
