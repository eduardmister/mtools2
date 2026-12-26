/** Planes de fichajes: varios a la vez, con sus ventas y paso a paso. Solo propone. */
import { REGLAS } from '../../config.js';
import { estaBlindado, infoClausula, valorClausula } from '../../dominio/clausulas.js';
import { sinRecambio } from '../../dominio/plan.js';
import { conSigno, corto, decimal, enumerar, euros, fechaHora, plural } from '../../dominio/texto.js';
import { POSICION, blindajeSabido, compraDe, duenoDe, fichajesParaPuntuar, miPlantilla, pasosDe, planesDeHoy } from '../../nucleo/consultas.js';
import { cierreHoras, estado, limiteVentas } from '../../nucleo/estado.js';
import { pedirJugador, tarea } from '../../nucleo/red.js';
import { h } from '../dom.js';
import { abrirFicha } from '../ficha.js';
import { etiqueta, linea, nota } from '../piezas.js';
import { abrirVentana } from '../ventana.js';
import { PRECIO, comoSeConsigue } from './conseguir.js';

const nombres = (l) => enumerar(l.map((x) => (x.jugador || x).name));
/** Mejora sobre el mejor fichaje suelto a partir de la que se recomienda un plan. */
const MERECE = 0.3;
const PUESTO = { 1: ['portero', 'porteros'], 2: ['defensa', 'defensas'], 3: ['medio', 'medios'], 4: ['delantero', 'delanteros'] };
/** Minutos que se da por buena la última lectura de una cláusula antes de enseñar el plan. */
const FRESCA = 10;

/** Mientras se lee la liga cambia a cada momento: se espera a que acabe. */
const deHoy = () => (tarea.activa ? [] : planesDeHoy());

/** Lo que no depende solo de ti, y lo que hay que deshacer antes. */
function condiciones(plan) {
  const pujas = plan.fichajes.filter((c) => c.via === 'mercado').length;
  const duenos = plan.fichajes.filter((c) => c.via === 'oferta').map((c) => duenoDe(c.jugador)?.nombre || 'su dueño');
  const { retirar } = pasosDe(plan);
  return [
    retirar.length > 0 && `retirando tu puja por ${nombres(retirar)}`,
    pujas > 0 && (pujas === 1 ? 'si ganas la puja' : `si ganas las ${pujas} pujas`),
    duenos.length > 0 && `si ${enumerar([...new Set(duenos)])} ${new Set(duenos).size === 1 ? 'acepta' : 'aceptan'}`,
  ].filter(Boolean).join(' · ');
}

const loQueCuesta = (p) => `cuesta ${corto(p.precio)}${p.ventas.length ? ` · vendes a ${nombres(p.ventas)}` : ''}`;

/** Los planes de hoy, para la pantalla inicial del planificador. */
export function planes(planificar) {
  if (tarea.activa) return nota('Leyendo tu liga: cuando acabe saldrán aquí los mejores planes de hoy.');
  const l = deHoy();
  if (!l.length) return null;
  return [
    h('div.mini-list', {}, etiqueta('Los mejores planes de hoy', 'por jornada'), l.map((p) => {
      const si = condiciones(p);
      return h('button.mini-row', { type: 'button', onclick: () => abrirPlan(p, planificar) },
        h('span', {}, h('b', {}, nombres(p.fichajes)), h('small.num', {}, loQueCuesta(p)), si && h('small.medio', {}, si)),
        h('div.der', {}, h('strong.num.pos', {}, `+${decimal(p.neto)} puntos`), h('small.num', {}, `VT ${conSigno(-p.pierde, corto)}`)));
    })),
    nota('Hasta tres fichajes a la vez, con las ventas que hacen falta para no empezar la jornada en negativo. De más puntos a menos, y cada plan le cuesta bastante menos a tu club que el anterior. El VT (tu equipo más tu saldo) baja porque una cláusula cuesta más de lo que vale el jugador. Toca un plan para verlo paso a paso.'),
  ];
}

/** Una línea con el mejor plan, si da bastante más que el mejor fichaje suelto. */
export function mejorPlan(abrir) {
  const [p] = deHoy();
  const suelto = fichajesParaPuntuar()[0]?.neto || 0;
  if (!p || p.fichajes.length < 2 || p.neto < suelto + MERECE) return null;
  return h('button.mini-row', { type: 'button', onclick: abrir },
    h('span', {}, h('b', {}, `Con ${p.fichajes.length} fichajes, +${decimal(p.neto)} puntos por jornada`), h('small.num', {}, `${nombres(p.fichajes)} · ${loQueCuesta(p)}`)),
    h('strong', {}, 'Ver'));
}

/** Lo que ha cambiado desde que se calculó: así ya no se puede hacer. */
const pegas = (plan) => plan.fichajes.filter((c) => c.via === 'clausula').map(({ jugador, precio }) => {
  const j = estado.jugadores.get(jugador.id);
  const ahora = valorClausula(j);
  if (j.dueno?.id !== jugador.dueno?.id) return `${j.name} ha cambiado de dueño`;
  if (estaBlindado(j)) return `${j.name} está blindado hasta el ${fechaHora(j.blindaje)}`;
  return ahora !== precio ? `la cláusula de ${j.name} es ahora de ${euros(ahora)}` : null;
}).filter(Boolean);

/** El mismo plan con los datos de ahora, si aún es de los mejores. */
const alDia = (plan) => {
  const quienes = (p) => p.fichajes.map((c) => c.jugador.id).sort().join();
  return deHoy().find((p) => quienes(p) === quienes(plan)) || plan;
};

/** Abre el plan y mira antes, en la ficha de cada uno, que se pueda pagar su cláusula. */
async function abrirPlan(plan, planificar) {
  const porMirar = plan.fichajes.filter((c) => c.via === 'clausula' && !blindajeSabido(estado.jugadores.get(c.jugador.id), FRESCA));
  const ir = planificar && ((id) => { ventana.cerrar(); planificar(id); });
  const ventana = abrirVentana(plan.fichajes.length === 1 ? 'Plan con un fichaje' : `Plan con ${plan.fichajes.length} fichajes`, contenido(plan, porMirar.length ? 'leyendo' : 'bien', ir));
  if (!porMirar.length) return;
  let como = 'bien';
  try { for (const c of porMirar) await pedirJugador(c.jugador.id); } catch { como = 'fallo'; }
  ventana.cambiar(contenido(alDia(plan), como, ir));
}

function comprobacion(plan, como) {
  const problemas = pegas(plan);
  if (problemas.length) return h('p.nota.neg', {}, `Este plan ya no vale: ${enumerar(problemas)}. Ciérralo: los de la lista ya se han vuelto a calcular.`);
  if (!plan.fichajes.some((c) => c.via === 'clausula')) return null;
  if (como === 'leyendo') return nota('Comprobando que no estén blindados…');
  return como === 'fallo'
    ? h('p.nota.medio', {}, 'No se ha podido comprobar si están blindados: mira su ficha en Mister antes de pagar.')
    : nota('Cláusulas comprobadas: se pueden pagar, ninguno está blindado.');
}

function contenido(plan, como, planificar) {
  const { retirar, mantener, ahora, luego, quitar, saldo } = pasosDe(plan);
  const cobras = (j) => j.value * REGLAS.ofertaMinima;
  const ventas = plan.ventas.reduce((a, j) => a + cobras(j), 0);
  const vt = estado.yo.valorEquipo && estado.saldo.actual != null ? estado.yo.valorEquipo + estado.saldo.actual : null;
  const jornada = estado.jornada;
  const cierre = jornada && jornada.inicio - cierreHoras() * 36e5;
  const plantilla = [...miPlantilla().filter((j) => !plan.ventas.some((v) => v.id === j.id)), ...plan.fichajes.map((c) => c.jugador)];
  const solos = sinRecambio(plantilla).map((p) => plural(plantilla.filter((j) => Number(j.position) === p).length, ...PUESTO[p]));

  const fila = (j, texto, importe, debajo) => h('button.mini-row', { type: 'button', onclick: () => abrirFicha(j.id, planificar) },
    h('span', {}, h('b', {}, j.name), ' ' + POSICION[j.position], h('small.num', {}, texto)),
    h('div.der', {}, h('strong.num', {}, importe), debajo && h('small', {}, debajo)));
  const fichar = (c) => {
    const sube = c.propia && c.precio > c.propia;
    return fila(c.jugador, `${sube ? `sube tu puja de ${corto(c.propia)}` : comoSeConsigue(c)}${c.via === 'clausula' ? ` · vale ${corto(c.jugador.value)}` : ''}${c.via === 'oferta' ? ' · tiene que aceptar' : ''}`, corto(c.precio), PRECIO[c.via]);
  };
  const vender = (j) => {
    const recupera = infoClausula(j, compraDe(j))?.reembolso;
    return fila(j, [j.enVenta ? 'ya está en venta' : 'ponlo en venta', recupera > 0 && `baja antes su cláusula y recuperas ${corto(recupera)}`].filter(Boolean).join(' · '), corto(cobras(j)), 'al 95 %');
  };
  const plazo = (l) => cierre && l.some((c) => c.via === 'clausula') && `antes del ${fechaHora(cierre)}`;
  const pasos = [
    retirar.length > 0 && [retirar.length === 1 ? 'Retira tu puja' : 'Retira estas pujas', null, retirar.map((p) => fila(p.jugador, 'no queda dinero para él', corto(p.importe), 'puja'))],
    ahora.length > 0 && ['Ficha', plazo(ahora), ahora.map(fichar)],
    plan.ventas.length > 0 && ['Vende a Mister', jornada && `antes del ${fechaHora(jornada.inicio)}`, [
      plan.ventas.map(vender),
      quitar.cuantos > 0 && h('p.nota', {}, `Solo puedes tener ${limiteVentas()} en venta: quita antes a ${quitar.cuantos >= quitar.entre.length ? nombres(quitar.entre) : `${quitar.cuantos === 1 ? 'uno' : quitar.cuantos} de estos: ${quitar.entre.map((j) => j.name).join(', ')}`}.`),
    ]],
    luego.length > 0 && ['Con lo que cobres, ficha', plazo(luego), luego.map(fichar)],
  ].filter(Boolean);

  return [
    h('div.caja', {},
      linea('Tu once, por jornada', `${decimal(plan.antes)} → ${decimal(plan.antes + plan.neto)} (+${decimal(plan.neto)})`, { tono: 'pos', titulo: 'Lo que suma tu mejor once en las cinco próximas jornadas, de media' }),
      linea('Pagas', euros(plan.precio)),
      ventas > 0 && linea('Cobras por las ventas', euros(Math.round(ventas))),
      h('div.mini-row', {},
        h('span', {}, 'Saldo al acabar', mantener.length > 0 && h('small', {}, `contando ${mantener.length === 1 ? 'tu puja' : 'tus pujas'} por ${nombres(mantener)}, que puedes dejar`)),
        h('div.der', {}, h('strong.num', {}, euros(Math.round(saldo))))),
      vt != null && linea('Valor total del club', `${corto(vt)} → ${corto(vt - plan.pierde)}`, { titulo: 'Tu equipo más tu saldo' })),
    comprobacion(plan, como),
    pasos.map(([titulo, cuando, filas], i) => h('div', {}, etiqueta(pasos.length > 1 ? `${i + 1}. ${titulo}` : titulo, cuando), h('div.caja', {}, filas))),
    solos.length > 0 && h('p.nota.medio', {}, `Sin recambio: tendrás solo ${enumerar(solos)}. Si te falla uno, no podrás poner un once completo.`),
    nota('Puntos por jornada en las cinco próximas, según los rivales. Las ventas se cuentan al 95 % de su valor, lo mínimo que ofrece Mister. MisterTools no paga, no puja ni vende: lo haces tú, y puedes hacer solo una parte.'),
  ];
}
