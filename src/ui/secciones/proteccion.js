/** Plan de protección: a quién te pueden quitar, si es probable y qué cuesta evitarlo. */
import { exposicion, nivelDeRiesgo, PREOCUPANTE, seleccionInicial, VENTANA } from '../../dominio/proteccion.js';
import { corto, decimal, diaMes, duracion, euros, fechaHora, plural } from '../../dominio/texto.js';
import { aportePropio, compraDe, impulsoDe, pujasRivales, riesgoDeLiga, rivales } from '../../nucleo/consultas.js';
import { cierreHoras, estado } from '../../nucleo/estado.js';
import { h } from '../dom.js';
import { abrirFicha } from '../ficha.js';
import { boton, etiqueta, linea, nota, segmentos } from '../piezas.js';

/** id -> tramos elegidos a mano. Lo que no está aquí sigue la propuesta. */
const elegidos = new Map();
const TONO = { alto: 'neg', medio: 'medio' };
const VISIBLES = 5;
const veces = (n) => '×' + decimal(n).replace(',0', '');
const tanto = (x) => (x < 0.01 ? 'menos del 1 %' : `cerca del ${Math.round(x * 100)} %`);

function plazo() {
  const j = estado.jornada;
  if (!j) return null;
  const cierre = j.inicio - cierreHoras() * 36e5;
  return cierre > Date.now()
    ? `Las cláusulas se cierran en ${duracion(cierre - Date.now())} (${fechaHora(cierre)}).`
    : `Ahora están cerradas: nadie puede pagarlas hasta que empiece la jornada ${j.numero}.`;
}
/** Con más jugadores que estos sin leer, los recuentos se quedarían cortos. */
const POR_LEER = 10;
function actividad({ vistos, recientes, maximo, faltan }) {
  const pagadas = `Tus rivales han pagado ${plural(vistos, 'cláusula', 'cláusulas')}${vistos === recientes ? '' : `, ${recientes || 'ninguna'}`} en los últimos ${VENTANA} días${maximo ? `, y han llegado a dar ${veces(maximo)} el valor` : ''}.`;
  return [
    faltan > POR_LEER ? `Falta por leer el historial de ${faltan} jugadores: se completa solo en las próximas actualizaciones. Hasta entonces el riesgo es menos exacto.`
      : vistos ? pagadas : 'Aún no se ha visto a tus rivales pagar ninguna cláusula.',
    'Subirla solo protege si dejan de llegar. Si luego la bajas, recuperas la mitad.',
  ].join(' ');
}

/** Por qué de entrada no se propone subir ninguna. */
function sinPropuesta(lista) {
  const conRiesgo = lista.filter((x) => x.riesgo >= PREOCUPANTE);
  const importan = conRiesgo.filter((x) => x.pierdes >= 1);
  if (!conRiesgo.length) return 'Ahora no compensa gastar: es poco probable que se lleven a ninguno.';
  if (!importan.length) return 'Los que tienen más riesgo apenas se notarían en tu once: no compensa pagar por ellos.';
  if (importan.every((x) => !x.propuesta)) return 'Hay jugadores importantes con riesgo, pero ni subiendo su cláusula dejarían de llegar los rivales.';
  return 'Hay jugadores importantes con riesgo, pero protegerlos no te cabe en el saldo.';
}
/** De dónde sale el riesgo de un jugador. */
function motivo({ jugador, impulso, riesgo }, modelo) {
  const iguales = modelo.parecidos({ id: jugador.id, valor: jugador.value, impulso }).map((t) => `${t.playerName} (${diaMes(t.ts)})`);
  return [
    `Probabilidad de que se lo lleven en un mes: ${tanto(riesgo)}.`,
    impulso != null && `Su valor ${impulso >= 0 ? 'ha subido' : 'ha bajado'} un ${decimal(Math.abs(impulso * 100))} % en tres días.`,
    iguales.length ? `Hace poco se llevaron a ${iguales.join(' y ')}, ${iguales.length > 1 ? 'parecidos' : 'parecido'} en valor y evolución.`
      : modelo.propio && riesgo < PREOCUPANTE && 'Hace poco no se han llevado a nadie parecido.',
  ].filter(Boolean).join(' ');
}

export function proteccion(plantilla, repintar) {
  const pujas = pujasRivales();
  if (!pujas.length || !plantilla.length) return null;
  const modelo = riesgoDeLiga();
  const lista = exposicion({ plantilla, rivales: pujas, riesgoDe: modelo.alMes, dolor: aportePropio(), impulsoDe, compraDe });
  if (!lista.length) return null;

  const saldo = estado.saldo.futuro ?? estado.saldo.actual;
  const propuestos = seleccionInicial(lista, saldo);
  const plan = lista.map((x) => {
    const tramos = elegidos.get(x.id) ?? (propuestos.has(x.id) ? x.propuesta.tramos : 0);
    return { x, tramos, subida: x.opciones.find((s) => s.tramos === tramos) || null };
  });
  const subidos = plan.filter((p) => p.subida);
  const coste = subidos.reduce((a, p) => a + p.subida.coste, 0);

  return h('div.mini-list', {},
    etiqueta('Proteger tus cláusulas', plural(lista.length, 'jugador al alcance', 'jugadores al alcance')),
    h('div.caja', {},
      linea('Subir cláusulas', subidos.length ? `${plural(subidos.length, 'jugador', 'jugadores')} · ${euros(coste)}` : 'Ninguna'),
      subidos.length > 0 && saldo != null && linea('Te quedarían', euros(saldo - coste), { tono: saldo - coste < 0 ? 'neg' : null })),
    !subidos.length && nota(sinPropuesta(lista)),
    plan.slice(0, VISIBLES).map((p) => ficha(p, modelo, repintar)),
    lista.length > VISIBLES && nota(`Y ${lista.length - VISIBLES} más, con menos riesgo o que se notarían menos.`),
    nota([plazo(), actividad(modelo), 'El riesgo es una estimación: mira a cuántos como él se llevan.'].filter(Boolean).join(' ')));
}

function ficha({ x, tramos, subida }, modelo, repintar) {
  const { jugador: j } = x;
  const nivel = nivelDeRiesgo(x.riesgo);
  const quienes = rivales().filter((r) => (r.pujaMax ?? Infinity) >= x.clausula).map((r) => r.nombre || 'Mánager ' + r.id);
  const siguen = subida?.llegan;
  return h('details', { 'data-id': 'proteger-' + x.id },
    h('summary', {},
      h('span', {}, h('b', {}, j.name), h('small', {}, h('span', { class: TONO[nivel] || null }, 'Riesgo ' + nivel),
        x.pierdes >= 0.1 ? ` · sin él, ${decimal(x.pierdes)} puntos menos por jornada` : ' · tu once no lo notaría')),
      h('strong.num', {}, corto(x.clausula), subida && h('small.num', {}, `subir a ${corto(subida.nueva)}`))),
    h('div.dentro', {},
      nota(motivo(x, modelo)),
      nota(`Si te lo quitan cobras ${euros(x.clausula)}, ${euros(Math.abs(x.ganancia))} ${x.ganancia >= 0 ? 'más' : 'menos'} de lo que vale. ${quienes.length === 1 ? 'Puede pagarlo' : 'Pueden pagarlo'}: ${quienes.join(', ')}.`),
      x.opciones.length > 0 && segmentos('Subir la cláusula de ' + j.name, [[0, 'No subir'], ...x.opciones.slice(0, 3).map((o) => [o.tramos, corto(o.nueva)])], tramos, (n) => { elegidos.set(x.id, n); repintar(); }),
      nota(subida
        ? `Cuesta ${euros(subida.coste)}. ${siguen === 0 ? 'Ningún rival llegaría: queda protegido.' : `Aún ${siguen === 1 ? 'llegaría 1 rival' : `llegarían ${siguen} rivales`}: el riesgo quedaría en ${tanto(subida.riesgo)}.`}`
        : !x.opciones.length ? 'Ya está al máximo: no se puede subir más.'
          : x.propuesta ? `Cada paso cuesta ${euros(x.opciones[0].coste)}.` : `Cada paso cuesta ${euros(x.opciones[0].coste)}, y ni al máximo dejarían de llegar los rivales.`),
      h('div.botones', { style: 'padding-bottom:6px' }, boton('Ver ficha', () => abrirFicha(j.id)),
        elegidos.has(x.id) && boton('Volver a la propuesta', () => { elegidos.delete(x.id); repintar(); }))));
}
