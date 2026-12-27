/** Resumen: cómo estás ahora y qué conviene mirar. */
import { CONFIG } from '../../config.js';
import { corto, decimal, duracion, euros, fechaHora, haceCuanto, plural } from '../../dominio/texto.js';
import { hayOnce } from '../../dominio/planificador.js';
import { bajaDe, externoDe, fichajesParaGanar, fichajesParaPuntuar, meLlega, miPlantilla, misPujas, previsionPropia, rivales } from '../../nucleo/consultas.js';
import { ajustar, cierreHoras, estado, miPuja } from '../../nucleo/estado.js';
import { h } from '../dom.js';
import { abrirMejorOnce, resumenOnce } from '../once.js';
import { dato, etiqueta, linea, vacio } from '../piezas.js';
import { actualizacion } from './actualizacion.js';
import { comoSeConsigue, precioDe } from './conseguir.js';
import { queVendes } from './fichar.js';
import { verMercado } from './mercado.js';
import { novedades } from './novedades.js';
import { mejorPlan } from './planes.js';
import { planificarDesde, verPlanes } from './planificador.js';
import { proteccion } from './proteccion.js';
import { valores, valoresDeLiga } from './valores.js';

const futuroDistinto = () => estado.saldo.futuro != null && estado.saldo.actual != null && estado.saldo.futuro !== estado.saldo.actual;
/** Con `alTocar`, lleva a donde se puede hacer algo. */
function avisoFila(tono, titulo, texto, alTocar) {
  const dentro = h('span', {}, h('b.' + tono, {}, titulo), h('small', {}, texto));
  return alTocar ? h('button.mini-row', { type: 'button', onclick: alTocar }, dentro, h('strong', {}, 'Ver')) : h('div.mini-row', {}, dentro);
}

/** Qué pasa con una puja que se queda corta, y con cuánto dejaría de estarlo. */
function pujaCorta({ jugador, importe, gana, mejor, segura }) {
  const tengo = miPuja().valor + importe;
  const ahora = gana == null ? `Ofreces ${corto(importe)}` : `Con ${corto(importe)} ${gana ? `ganarías ${gana} de cada 100 pujas parecidas` : 'no ganarías ninguna puja parecida'}`;
  const mas = `con ${corto(mejor.importe)}, ${segura ? 'hoy ningún rival podría superarte' : gana == null ? `se ganan unas ${mejor.cuota} de cada 100` : mejor.cuota}`;
  return `${ahora}; ${mas}${mejor.importe > tengo ? `, pero ahora solo llegas a ${corto(tengo)}` : ''}. Se resuelve en ${duracion(jugador.cierre - Date.now())}.`;
}

function avisos(plantilla, repintar) {
  const r = [];
  const { actual, futuro } = estado.saldo;
  const s = futuro ?? actual;
  const j = estado.jornada;
  if (s != null && s < 0) {
    r.push(avisoFila('neg', actual < 0 ? 'Saldo negativo' : 'Saldo negativo si ganas tus pujas', `Vende antes de la jornada o puntuarás 0: necesitas unos ${euros(Math.ceil(-s / 0.95))} de valor en ventas.`));
  }
  for (const p of misPujas().filter((x) => x.corta)) {
    r.push(avisoFila('medio', `Tu puja por ${p.jugador.name} se queda corta`, pujaCorta(p), () => planificarDesde(repintar)(p.jugador.id)));
  }
  if (j) {
    const cierre = j.inicio - cierreHoras() * 36e5 - Date.now();
    if (cierre > 0 && cierre < 864e5) r.push(avisoFila('medio', 'Las cláusulas se cierran pronto', `Quedan ${duracion(cierre)}.`));
    else if (cierre <= 0) r.push(avisoFila('mute', 'Cláusulas cerradas', `Se abren al empezar la jornada ${j.numero}.`));
  }
  if (plantilla.length && !hayOnce(plantilla)) r.push(avisoFila('neg', 'No tienes un once completo', 'Te faltan jugadores en alguna posición.'));
  const fichas = plantilla.map((x) => ({ x, ext: externoDe(x) }));
  const bajas = fichas.map((f) => ({ ...f, baja: bajaDe(f.x, f.ext) })).filter((f) => f.baja && !f.baja.suave);
  if (bajas.length) r.push(avisoFila('neg', plural(bajas.length, 'baja o duda', 'bajas o dudas'), bajas.map((f) => `${f.x.name} (${f.baja.texto.toLowerCase()})`).join(', ')));
  const dudas = fichas.filter((f) => f.ext?.probabilidad < CONFIG.titularidad.media && !bajas.some((b) => b.x.id === f.x.id));
  if (dudas.length) r.push(avisoFila('medio', `Con menos del ${CONFIG.titularidad.media} % de ser titular`, dudas.map((f) => f.x.name).join(', ')));
  return r;
}

/** Menos que esto no merece un aviso. */
const MERECE = { puntos: 0.3, euros: 100_000 };
/** Lo mejor de hoy para puntuar y para ganar dinero, y los que conviene vender antes de que bajen. */
function oportunidades(repintar) {
  const fila = (titulo, detalle, ...donde) => h('button.mini-row', { type: 'button', onclick: () => { verMercado(...donde); ajustar('seccion', 'mercado'); repintar(); } },
    h('span', {}, h('b', {}, titulo), h('small.num', {}, detalle)), h('strong', {}, 'Ver'));
  const plan = mejorPlan(() => verPlanes(repintar));
  const puntos = !plan && fichajesParaPuntuar().find((c) => c.neto >= MERECE.puntos);
  const dinero = fichajesParaGanar().find((c) => meLlega(c) && c.gana >= MERECE.euros);
  const bajan = previsionPropia().filter((x) => x.tendencia === 'baja' && x.cambia <= -MERECE.euros).sort((a, b) => a.cambia - b.cambia);
  const quienes = bajan.slice(0, 2).map((x) => x.jugador.name).join(', ') + (bajan.length > 2 ? ` y ${bajan.length - 2} más` : '');
  const filas = [
    plan,
    puntos && fila(`${puntos.jugador.name} sumaría ${decimal(puntos.neto)} puntos a tu once`, [comoSeConsigue(puntos), precioDe(puntos), queVendes(puntos)].filter(Boolean).join(' · '), 'fichar', 'puntos'),
    dinero && fila(`${dinero.jugador.name} valdría ${corto(dinero.gana)} más en 7 días`, `${comoSeConsigue(dinero)} · ${precioDe(dinero)}`, 'fichar', 'dinero'),
    bajan.length > 0 && fila(`${plural(bajan.length, 'jugador tuyo va', 'jugadores tuyos van')} a bajar de valor`, `${quienes} · unos ${corto(-bajan.reduce((a, x) => a + x.cambia, 0))} menos en 7 días`, 'vender', 'dinero'),
  ].filter(Boolean);
  return filas.length > 0 && h('div.mini-list', {}, etiqueta('Mercado de hoy'), filas);
}

export function resumen(repintar) {
  const plantilla = miPlantilla();
  const puja = miPuja();
  const otros = rivales().filter((r) => r.pujaMax != null).sort((a, b) => b.pujaMax - a.pujaMax);
  if (estado.saldo.actual == null && puja.valor == null && !plantilla.length) {
    return [vacio('Aún no hay datos de tu equipo', 'Pulsa el botón y MisterTools los leerá de Mister. También se guardan solos mientras navegas.'), actualizacion(repintar)];
  }
  const j = estado.jornada;
  const lista1 = avisos(plantilla, repintar);
  const tope = otros[0];
  const once = resumenOnce();

  return [
    h('div.kpi-grid', {},
      dato('Saldo', euros(estado.saldo.actual)),
      dato('Valor de equipo', euros(estado.yo.valorEquipo)),
      dato(puja.estimada ? 'Puja máx. (est.)' : 'Puja máxima', euros(puja.valor), 'Lo que puedes gastar: saldo más el margen de deuda de la liga')),
    futuroDistinto() && linea('Si ganas tus pujas te quedan', euros(estado.saldo.futuro), { tono: estado.saldo.futuro < 0 ? 'neg' : null, cifra: true }),
    j && linea(`Jornada ${j.numero}`, `en ${duracion(j.inicio - Date.now())}`, { titulo: fechaHora(j.inicio) }),
    novedades(planificarDesde(repintar)),
    lista1.length > 0 && h('div.mini-list', {}, etiqueta('Avisos'), lista1),
    valores(repintar),
    valoresDeLiga(repintar),
    once && h('div.mini-list', {}, etiqueta('Mejor once'),
      h('button.mini-row', { type: 'button', onclick: abrirMejorOnce }, h('span', {}, h('b', {}, once.titulo), h('small', {}, once.detalle)), h('strong', {}, 'Ver'))),
    plantilla.length > 0 && oportunidades(repintar),
    proteccion(plantilla, repintar),
    otros.length > 0 && h('details', { 'data-id': 'rivales' },
      h('summary', {}, h('span', {}, 'Saldos de los rivales'), h('strong.num', {}, 'hasta ' + corto(tope.pujaMax))),
      h('div.dentro', {}, otros.map((r) => h('div.mini-row', { title: `Leído ${haceCuanto(r.visto)}` },
        h('span', {}, h('b', {}, r.nombre || 'Mánager ' + r.id), h('small.num', {}, 'Saldo ' + euros(r.saldo))),
        h('div.der', {}, h('strong.num', {}, corto(r.pujaMax)), h('small', {}, 'puja máx.')))))),
    actualizacion(repintar),
  ];
}
