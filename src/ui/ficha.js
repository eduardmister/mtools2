/** Ventana con todo lo que se sabe de un jugador. */
import { REGLAS } from '../config.js';
import { baseClausula, estaBlindado, infoClausula } from '../dominio/clausulas.js';
import { equipoPorId } from '../dominio/equipos.js';
import { conSigno, corto, decimal, euros, fechaCorta, fechaHora, haceCuanto, porcentaje } from '../dominio/texto.js';
import { alDia, amortizacion, cambioEn, rango } from '../dominio/valores.js';
import { POSICION, bajaDe, compraDe, compraPropia, duenoDe, aportePropio, esFavorito, externoDe, hayCurva, loQueSuma, preverValor, pujaPara, pujaPropia, reciente, rivalDe, salidaDe, serieDe, valorDe, variacionHoy } from '../nucleo/consultas.js';
import { cambio as avisar, estado } from '../nucleo/estado.js';
import { pedirFicha } from '../nucleo/red.js';
import { h, icono } from './dom.js';
import { boton, curvaDeValor, linea, lista, nota } from './piezas.js';
import { abrirVentana, cerrarVentanas } from './ventana.js';

export const textoRival = (r) => (r ? `${r.local == null ? '' : r.local ? 'vs ' : 'en '}${r.nombre}${r.texto ? ' · ' + r.texto : ''}` : null);

/** Su ficha de Mister se abre encima de la pantalla en la que estás (#players/9/…) o sola (/players/9/…). */
export const jugadorAbierto = () => (location.hash + location.pathname).match(/players\/(\d+)/)?.[1] || null;

let cerrarPanel = () => {};
/** Cómo se cierra el panel, que taparía la página de Mister. */
export const alIrAMister = (f) => { cerrarPanel = f; };
/** Como al tocar su nombre en Mister, que solo mira el número. Allí se puja, se paga la cláusula o se marca como favorito. */
function irAMister(j) {
  cerrarVentanas();
  cerrarPanel();
  if (jugadorAbierto() !== j.id) location.hash = `players/${j.id}/x`;
}

/** Abre la ventana. Si no se sabe cómo va su valor, lee su ficha de Mister y la completa. */
export async function abrirFicha(id, planificar) {
  const j = estado.jugadores.get(String(id));
  if (!j) return;
  const completa = hayCurva(j);
  const pintar = (leyendo) => contenido(j, planificar && (() => { ventana.cerrar(); planificar(j.id); }), leyendo);
  const ventana = abrirVentana(j.name, pintar(!completa));
  if (completa) return;
  // Si no se puede leer, se queda lo que ya se sabía.
  try { await pedirFicha(j.id); avisar(); } catch { /* sin conexión */ }
  ventana.cambiar(pintar(false));
}

function presentar(j) {
  const quien = nota([POSICION[j.position], equipoPorId(j.teamId)?.nombre, duenoDe(j)?.nombre && 'de ' + duenoDe(j).nombre].filter(Boolean).join(' · '));
  return esFavorito(j.id) ? h('div.presentacion', {}, quien, h('span.favorito', {}, icono.favorito(12), 'Favorito')) : quien;
}

/** Lo que se espera que valga, con el margen en el que acaba la mitad de los que hoy cambian igual. */
function previsto(j, dias) {
  const p = preverValor(j, dias);
  const en = (pct) => corto(p.valor * (1 + pct / 100));
  return p && h('div.mini-row', {},
    h('span', {}, `Previsión a ${dias} días`, h('small.num', {}, `lo normal: entre ${en(p.bajo)} y ${en(p.alto)}`)),
    h('strong.num.' + (p.pct >= 0 ? 'pos' : 'neg'), {}, `${en(p.pct)} (${porcentaje(p.pct, 0)})`));
}

/** Lo que se nota en tu mejor once: al venderlo, si es tuyo, o al ficharlo. */
function enTuOnce(j) {
  if (!estado.yo.plantilla.length || !j.position) return null;
  if (estado.yo.plantilla.includes(j.id)) {
    const pierdes = aportePropio().get(j.id) || 0;
    return linea('Tu once sin él', pierdes >= 0.1 ? `−${decimal(pierdes)} puntos por jornada` : 'Igual: no jugaría');
  }
  const s = loQueSuma(j);
  return linea('Tu once con él', s ? `+${decimal(s.suma)} puntos por jornada${s.fuera ? `, por ${s.fuera.name}` : ''}` : 'Igual: tienes mejores', { tono: s ? 'pos' : null });
}

function contenido(j, planificar, leyendo) {
  const ext = externoDe(j);
  const serie = serieDe(j.id, ext);
  const valor = valorDe(j, ext);
  const baja = bajaDe(j, ext);
  const temporada = j.pointsHistory?.[0];
  const media = j.avg || ext?.media || temporada?.avg;
  const hoy = variacionHoy(j.id, valor, ext);
  const fila = (n, v, o) => (v == null || v === '—' ? null : linea(n, v, o));
  const cambio = (n, x) => x && linea(n, `${conSigno(x.cambio)} (${porcentaje(x.pct)})`, { tono: x.cambio >= 0 ? 'pos' : 'neg' });
  const r = rango(serie, valor, j.rango);

  // Un jugador libre no tiene cláusula: la estrena al ficharlo.
  const libre = j.dueno === null;
  const c = libre ? null : infoClausula({ ...j, value: valor }, compraDe(j));
  const am = c && amortizacion(c.actual, valor, serie);
  const guia = libre && valor ? pujaPara(j) : null;
  const puja = guia?.opciones;
  const mia = pujaPropia(j);
  const compra = compraPropia(j, valor);

  return [
    presentar(j),
    lista('Deportivo',
      baja && linea(baja.texto, baja.detalle, { tono: baja.suave || baja.tipo === 'duda' ? 'medio' : 'neg' }),
      fila('Probabilidad de ser titular', ext?.probabilidad != null ? ext.probabilidad + ' %' : null),
      fila('Papel en el equipo', ext?.estado),
      fila('Próximo partido', textoRival(rivalDe(j, ext))),
      ext?.apercibido && linea('Apercibido', 'Una amarilla más y se pierde un partido', { tono: 'medio' }),
      fila('Media de puntos', media ? decimal(Number(media)) : null),
      enTuOnce(j)),
    leyendo ? nota('Leyendo cómo ha cambiado su valor…') : curvaDeValor(serie),
    lista('Mercado',
      linea('Valor', euros(valor)),
      compra && linea('Lo fichaste por', compra.precio ? euros(compra.precio) + (compra.ts ? ' · ' + fechaCorta(compra.ts) : '') : 'Equipo inicial'),
      compra?.precio && cambio('Desde que lo fichaste', compra),
      guia && salidaDe(j) !== valor && linea('Precio de salida', euros(salidaDe(j))),
      puja && linea('Puja orientativa', puja.length > 1 ? `${corto(puja[0].importe)} – ${corto(puja[puja.length - 1].importe)}` : corto(puja[0].importe), { titulo: 'De justa a fuerte, según lo que se paga en tu liga por jugadores parecidos' }),
      mia > 0 && linea('Tu puja', euros(mia)),
      mia > 0 && guia?.superaA(mia) != null && linea('Con ella habrías ganado', `${guia.superaA(mia)} de cada 100 parecidos`),
      cambio('Hoy', hoy),
      ...(alDia(serie) ? [3, 7, 30].map((d) => cambio(`Últimos ${d} días`, cambioEn(serie, d))) : []),
      ...[7, 14].map((d) => previsto(j, d)),
      r && linea('Respecto a su máximo', porcentaje(r.desdeMax), { titulo: 'Máximo: ' + euros(r.max) }),
      c && linea('Cláusula', euros(c.actual)),
      estaBlindado(j) && linea('Blindado hasta', fechaHora(j.blindaje)),
      c && linea('Cláusula mínima', euros(c.minima)),
      libre && valor && linea('Cláusula si lo fichas', 'desde ' + euros(Math.round(baseClausula({ value: valor }) * REGLAS.multiplicadorMinimo))),
      c?.reembolso > 0 && linea('Recuperas si la bajas al mínimo', '+' + euros(c.reembolso), { tono: 'pos' }),
      am && am.dias > 0 && linea('La cláusula se amortiza en', am.dias === Infinity ? 'No sube de valor' : `${am.dias} días`),
      j.clausesRanking != null && linea('Más robados por cláusula', 'n.º ' + j.clausesRanking)),
    !reciente(j) && nota(`Cláusula y dueño leídos en Mister ${haceCuanto(j.visto)}: abre su ficha para actualizarlos.`),
    h('div.botones', {},
      planificar && (c || libre) && !estado.yo.plantilla.includes(j.id) && boton('Planificar su fichaje', planificar, '.principal'),
      boton('Abrir en Mister', () => irAMister(j))),
  ];
}
