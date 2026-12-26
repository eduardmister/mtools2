/** Planificador de fichajes: ¿llego?, ¿a quién vendo?, ¿qué pasa después? */
import { CONFIG, REGLAS } from '../../config.js';
import { estaBlindado, infoClausula, valorClausula } from '../../dominio/clausulas.js';
import { equipoPorId } from '../../dominio/equipos.js';
import { alAlcance, planificar, pujaTrasCobrar, valorarVenta } from '../../dominio/planificador.js';
import { corto, decimal, duracion, enumerar, euros, fechaHora, haceCuanto, normalizar, plural, porcentaje } from '../../dominio/texto.js';
import { POSICION, bajaDe, cambioEnElOnce, compraDe, duenoDe, externoDe, hayCurva, miPlantilla, preverValor, primaDe, pujaPara, pujaPropia, reciente, rivales, salidaDe, valorDe, ventasParaCuadrar } from '../../nucleo/consultas.js';
import { ajustar, ajustes, cierreHoras, estado, limiteVentas, margen, miPuja } from '../../nucleo/estado.js';
import { pedirFicha } from '../../nucleo/red.js';
import { flecha, h, icono } from '../dom.js';
import { jugadorAbierto } from '../ficha.js';
import { boton, dato, etiqueta, nota, segmentos, vacio } from '../piezas.js';
import { actualizacion } from './actualizacion.js';
import { planes } from './planes.js';

const plan = { id: null, precio: null, factor: REGLAS.ofertaMinima, opcion: 0, proteger: new Set(), buscar: '', leyendo: false, error: null };

export function elegirObjetivo(id, repintar) {
  Object.assign(plan, { id: String(id), precio: null, opcion: 0, buscar: '', error: null });
  plan.proteger.clear();
  const j = estado.jugadores.get(plan.id);
  if (!reciente(j, 1) || !hayCurva(j)) leerObjetivo(repintar);
}
/** Desde otra sección: abre el planificador con ese jugador. */
export const planificarDesde = (repintar) => (id) => { elegirObjetivo(id, repintar); ajustar('seccion', 'planificador'); repintar(); };
/** Abre la pantalla inicial, la de los planes. */
export function verPlanes(repintar) {
  Object.assign(plan, { id: null, buscar: '' });
  ajustar('seccion', 'planificador');
  repintar();
}
/** Trae la cláusula y el dueño de ahora mismo, y cómo ha cambiado su valor. */
async function leerObjetivo(repintar) {
  const id = plan.id;
  Object.assign(plan, { leyendo: true, error: null });
  try { await pedirFicha(id); } catch (e) { if (plan.id === id) plan.error = e.message; }
  if (plan.id === id) plan.leyendo = false;
  repintar?.();
}

const datosVenta = (j) => {
  const ext = externoDe(j);
  const baja = bajaDe(j, ext);
  return { titularidad: ext?.probabilidad, sancionado: baja?.tipo === 'sancion', lesionado: baja?.tipo === 'lesion', duda: baja?.tipo === 'duda', semana: preverValor(j)?.pct };
};
const ventasPorPlan = () => Math.min(limiteVentas(), CONFIG.ventasPorPlan);
export const valoracionPropia = (plantilla) => valorarVenta(plantilla, datosVenta);

function buscador(repintar) {
  const texto = normalizar(plan.buscar);
  const abierto = estado.jugadores.get(jugadorAbierto());
  const mios = new Set(estado.yo.plantilla);
  const precio = (j) => (j.dueno === null ? [valorDe(j), 'libre'] : valorClausula(j) != null ? [valorClausula(j), 'cláusula'] : [valorDe(j), 'valor']);
  const elegir = (id) => { elegirObjetivo(id, repintar); repintar(); };
  const fila = (j) => h('button.mini-row', { type: 'button', onclick: () => elegir(j.id) },
    h('span', {}, h('b', {}, j.name), h('small', {}, [POSICION[j.position], equipoPorId(j.teamId)?.nombre, duenoDe(j)?.nombre && 'de ' + duenoDe(j).nombre].filter(Boolean).join(' · '))),
    h('div.der', {}, h('strong.num', {}, corto(precio(j)[0])), h('small', {}, precio(j)[1])));
  const hallados = texto.length < 2 ? [] : [...estado.jugadores.values()]
    .filter((j) => j.name && !mios.has(j.id) && normalizar(j.name).includes(texto))
    .sort((a, b) => (valorDe(b) || 0) - (valorDe(a) || 0)).slice(0, 6);
  return [
    h('div', {}, etiqueta('Objetivo', '¿A quién quieres fichar?'),
      h('div.campo', {}, h('input', {
        type: 'search', placeholder: 'Busca un jugador', 'aria-label': 'Busca un jugador', autocomplete: 'off', 'data-foco': 'buscar', 'data-repintar': '1', value: plan.buscar,
        oninput: (e) => { plan.buscar = e.target.value; repintar(); },
      }))),
    abierto?.name && !mios.has(abierto.id) && !texto && h('div.mini-list', {}, etiqueta('El que tienes abierto'), fila(abierto)),
    hallados.length > 0 && h('div.mini-list', {}, hallados.map(fila)),
    texto.length >= 2 && !hallados.length && nota('No aparece. Abre su ficha en Mister una vez y podrás elegirlo aquí.'),
    !texto && (planes(elegir) || (!abierto && vacio('Elige un jugador', 'Verás si te llega el dinero, a quién vender si no, y cómo quedas después de pagar.'))),
  ];
}

const tira = (tag, texto, clase = '') => h('div.warning-strip', {}, h('span.warn-tag' + clase, {}, tag), h('p.warn-text', {}, texto));

export function planificador(repintar) {
  const j = estado.jugadores.get(plan.id);
  if (!j) return buscador(repintar);

  const plantilla = miPlantilla();
  const puja = miPuja();
  // Lo que ya está comprometido en pujas no se puede gastar dos veces.
  // La puja que ya tienes por él sí: la nueva la sustituye.
  const propia = pujaPropia(j);
  const saldo = estado.saldo.futuro != null ? estado.saldo.futuro + propia : estado.saldo.actual;
  const pujaMax = puja.valor == null ? null : puja.valor + propia;
  const conPujas = estado.saldo.actual != null && saldo !== estado.saldo.actual;
  const dueno = duenoDe(j);
  const valor = valorDe(j);
  const clausula = valorClausula(j);
  const conDueno = !!dueno?.id || !!dueno?.nombre;
  const mia = estado.yo.plantilla.includes(j.id);
  const sugerido = conDueno && clausula != null ? clausula : salidaDe(j);
  const guia = !conDueno && !mia && valor ? pujaPara(j) : null;
  const precio = plan.precio ?? (propia || guia?.recomendada.importe) ?? sugerido;
  const m = margen();

  const cabecera = h('div', {},
    etiqueta('Objetivo', conDueno ? '¿Puedo pagar esta cláusula?' : '¿Puedo pujar por él?'),
    h('div.target-card', {},
      h('div.target-info', {}, h('div.target-name', {}, j.name || 'Jugador ' + j.id),
        h('div.target-meta', {}, [POSICION[j.position], equipoPorId(j.teamId)?.nombre, dueno?.nombre ? 'de ' + dueno.nombre : !conDueno && 'libre'].filter(Boolean).join(' · '))),
      h('div.target-clause', {}, h('div.target-clause-label', {}, conDueno ? 'Cláusula' : sugerido === valor ? 'Valor' : 'Sale por'), h('div.target-clause-val.num', {}, euros(sugerido)))));
  const precioCampo = h('div.campo', {},
    h('label', { for: 'mst-precio' }, conDueno ? 'Precio a pagar' : 'Tu puja'),
    h('input.der.num', {
      id: 'mst-precio', type: 'text', inputmode: 'numeric', autocomplete: 'off', 'data-foco': 'precio', value: precio ? euros(precio) : '',
      onfocus: (e) => { e.target.value = precio || ''; e.target.select(); },
      onchange: (e) => { const n = parseInt(e.target.value.replace(/\D/g, ''), 10); plan.precio = n > 0 ? n : null; plan.opcion = 0; },
      onblur: () => setTimeout(repintar),
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
    }));
  const acciones = h('div.botones', {},
    boton('Cambiar de jugador', () => { plan.id = null; repintar(); }),
    boton(plan.leyendo ? 'Leyendo…' : 'Volver a leer', () => { leerObjetivo(repintar); repintar(); }));
  const frescura = plan.error
    ? h('p.nota.neg', {}, `No se ha podido leer su ficha: ${plan.error}. Se usa lo último que se sabe.`)
    : !plan.leyendo && !reciente(j, 1) && nota(`Datos del jugador leídos ${haceCuanto(j.visto)}. La cláusula puede haber cambiado.`);

  if (mia) return [cabecera, nota('Ya es tuyo.'), acciones];
  if (saldo == null || puja.valor == null || !plantilla.length) {
    return [cabecera, precioCampo, guia && cuantoPujar(j, guia, precio, propia, repintar), vacio('Faltan tus datos', 'Para calcularlo hacen falta tu saldo y tu plantilla.'), actualizacion(repintar), acciones];
  }
  if (!precio) return [cabecera, precioCampo, frescura, nota('Escribe el precio que pagarías.'), acciones];

  /* Protecciones elegidas: se pagan antes de fichar. */
  const rival = conDueno ? estado.saldos[dueno.id] : null;
  const pujaRival = rival?.pujaMax != null ? pujaTrasCobrar({ pujaMax: rival.pujaMax, pago: precio, valorJugador: valor, margen: m }) : null;
  const enPeligro = pujaRival != null && Number.isFinite(pujaRival) ? alAlcance(plantilla, pujaRival, compraDe) : [];
  const protegidos = enPeligro.filter((x) => plan.proteger.has(x.jugador.id) && x.proteger);
  const costeProteger = protegidos.reduce((a, x) => a + x.proteger.coste, 0);

  const r = planificar({
    objetivo: { id: j.id, position: j.position, value: valor, precio: precio + costeProteger },
    saldo, pujaMax, margen: m, plantilla, factor: plan.factor, limite: limiteVentas(), compraDe,
    intocables: new Set([...ajustes.intocables, ...plan.proteger]), valoracion: valoracionPropia(plantilla),
  });
  const opcion = r.directo || r.opciones[Math.min(plan.opcion, r.opciones.length - 1)] || r.mejorIntento;
  const llega = !!opcion?.llega;

  const kpis = h('div.kpi-grid', {},
    dato(!conPujas ? 'Saldo' : propia ? 'Saldo sin esta puja' : 'Saldo con pujas', euros(saldo), conPujas ? `Tienes ${euros(estado.saldo.actual)}; esto es lo que te queda si ganas las ${propia ? 'otras ' : ''}pujas que has hecho` : null), dato('Valor de equipo', euros(estado.yo.valorEquipo)),
    dato(puja.estimada ? 'Puja máx. (est.)' : 'Puja máxima', euros(pujaMax)));
  const hueco = r.falta
    ? h('div.gap-bar', {}, h('span.gap-label', {}, 'Faltan'), h('span.gap-val.num', {}, euros(r.falta)))
    : h('div.gap-bar.pos', {}, h('span.gap-label', {}, 'Te llega sin vender'), h('span.gap-val.num', {}, Number.isFinite(pujaMax) ? 'sobran ' + euros(opcion.margen) : ''));

  return [
    cabecera, precioCampo, guia && cuantoPujar(j, guia, precio, propia, repintar), frescura,
    conDueno && estaBlindado(j) && h('p.nota.neg', {}, `Está blindado: nadie puede pagar su cláusula hasta el ${fechaHora(j.blindaje)}.`),
    kpis, hueco,
    costeProteger > 0 && nota(`Incluye ${euros(costeProteger)} para subir ${plural(protegidos.length, 'cláusula', 'cláusulas')} antes de pagar.`),
    r.falta > 0 && ventas(r, opcion, llega, repintar),
    opcion && resultado(opcion, j, llega, conDueno, puja),
    enPeligro.length > 0 && contraataque(dueno, pujaRival, enPeligro, opcion, repintar),
    conDueno && !rival && nota(`No sé el saldo de ${dueno.nombre || 'su dueño'}: pulsa «Actualizar datos» en Resumen y verás si podría contraatacar con tu dinero.`),
    noVender(plantilla, repintar),
    acciones,
  ];
}

/** Cuánto pujar por un jugador libre, y qué rivales podrían mejorarlo. */
function cuantoPujar(j, guia, precio, propia, repintar) {
  const previsto = preverValor(j);
  const elegida = guia.opciones.find((o) => o.importe === precio);
  const supera = guia.superaA(precio);
  const pueden = rivales().filter((r) => (r.pujaMax ?? Infinity) >= precio).sort((a, b) => (b.pujaMax ?? Infinity) - (a.pujaMax ?? Infinity));
  const hayRivales = rivales().length > 0;
  return [
    h('div', {},
      etiqueta('Cuánto pujar', guia.n ? `según ${guia.n} fichajes parecidos` : 'referencia general'),
      segmentos('Cuánto pujar', guia.opciones.map((o) => [o.nivel, `${o.nombre} · ${corto(o.importe)}`]), elegida?.nivel, (n) => {
        plan.precio = guia.opciones.find((o) => o.nivel === n).importe;
        plan.opcion = 0;
        repintar();
      })),
    nota([
      propia > 0 && (precio === propia ? 'Es la puja que tienes puesta ahora.' : `Ahora tienes puesta una de ${euros(propia)}.`),
      hayRivales && !pueden.length && 'Hoy ningún rival tiene dinero para superar esa puja.',
      guia.impulso != null && `Su valor ${guia.impulso >= 0 ? 'ha subido' : 'ha bajado'} un ${decimal(Math.abs(guia.impulso * 100))} % en tres días, y ${guia.impulso >= 0.06 ? 'por jugadores así se suele pagar bastante más' : 'por jugadores así no se suele pagar mucho más'}.`,
      supera != null
        ? `Con esa cifra habrías ganado ${supera} de cada 100 fichajes parecidos en tu liga.`
        : 'Aún no hay bastantes fichajes de tu liga para compararlo: se usan los de otra liga real.',
      previsto && `En 7 días se espera que valga ${corto(previsto.valor * (1 + previsto.pct / 100))}.`,
      'Es una guía: solo se conocen las pujas que ganaron.',
    ].filter(Boolean).join(' ')),
    pueden.length > 0 && h('details', { 'data-id': 'pueden-pujar' },
      h('summary', {}, h('span', {}, 'Rivales que pueden pagar más'), h('strong.num', {}, String(pueden.length))),
      h('div.dentro', {}, pueden.map((r) => {
        const p = primaDe(r.nombre);
        return h('div.mini-row', {},
          h('span', {}, h('b', {}, r.nombre || 'Mánager ' + r.id), h('small', {}, p?.n >= 5 ? `Suele pagar ${p.prima >= 1.005 ? `un ${porcentaje((p.prima - 1) * 100, 0).replace('+', '')} por encima de la salida` : 'el precio de salida'} (${p.n} fichajes)` : 'Pocos fichajes para saber cuánto paga')),
          h('div.der', {}, h('strong.num', {}, r.pujaMax == null ? '—' : corto(r.pujaMax)), h('small', {}, 'puja máx.')));
      }))),
  ];
}

function ventas(r, opcion, llega, repintar) {
  const hayVarias = r.opciones.length > 1;
  const bajar = opcion?.ventas.filter((v) => v.reembolso > 0) || [];
  return [
    h('div', {}, etiqueta('Si Mister te ofrece…', 'de su valor'),
      segmentos('Oferta de Mister', [[0.95, '95 %'], [1, '100 %'], [1.05, '105 %']], plan.factor, (f) => { plan.factor = f; plan.opcion = 0; repintar(); })),
    !opcion && nota('No hay ninguna venta posible: revisa los que has marcado como «no vender».'),
    opcion && h('div', {},
      etiqueta(llega ? `Ventas propuestas (máximo ${ventasPorPlan()})` : 'Lo máximo que puedes sacar', '+' + euros(opcion.ingresos)),
      hayVarias && h('div', { style: 'margin-bottom:8px' }, segmentos('Opciones', r.opciones.map((_, i) => [i, `Opción ${i + 1}`]), Math.min(plan.opcion, r.opciones.length - 1), (i) => { plan.opcion = i; repintar(); })),
      h('div.sales-list', {}, opcion.ventas.map((v) => {
        const motivos = valoracionPropia(miPlantilla()).get(v.id)?.motivos || [];
        return h('div.sale-row', {},
          h('div', {}, h('div.sale-name', {}, v.jugador.name), motivos.length > 0 && h('div.sale-motivo', {}, motivos.join(', '))),
          h('span.sale-val.num', {}, euros(v.precio)),
          h('button.icon-btn', {
            type: 'button', title: 'No vender', 'aria-label': `No vender a ${v.jugador.name}`,
            onclick: () => { ajustar('intocables', [...ajustes.intocables, v.id]); plan.opcion = 0; repintar(); },
          }, icono.candado(13)));
      }))),
    bajar.length > 0 && h('div.recovery-box', {},
      h('div.recovery-title', {}, 'Baja su cláusula al mínimo antes de vender y recuperas:'),
      h('div.recovery-chips', {}, bajar.map((v) => h('span.recovery-chip.num', {}, flecha(1), v.jugador.name, ' ', h('strong', {}, '+' + euros(v.reembolso)))))),
  ];
}

/** A quién vender después de pagar para no puntuar 0, y cómo quedaría tu once. */
function comoCuadrar(o, objetivo) {
  const vendidos = o.ventas.map((v) => v.id);
  const mas = ventasParaCuadrar(objetivo, vendidos, -o.saldoFinal, plan.factor);
  if (!mas) return ` Ni con ${ventasPorPlan()} ventas más lo cubrirías.`;
  const puntos = cambioEnElOnce(objetivo, [...vendidos, ...mas.map((x) => x.id)]);
  const queda = puntos == null ? '' : Math.abs(puntos) < 0.1 ? ': se quedaría como ahora' : `: ${puntos > 0 ? 'aún ganaría' : 'perdería'} ${decimal(Math.abs(puntos))} puntos por jornada`;
  return ` Lo que menos notaría tu once es vender a ${enumerar(mas.map((x) => x.name))}${queda}.`;
}

function resultado(o, objetivo, llega, conDueno, puja) {
  const j = estado.jornada;
  const cierre = j ? j.inicio - cierreHoras() * 36e5 : null;
  const negativo = o.saldoFinal < 0;
  const puntos = o.once ? cambioEnElOnce(objetivo, o.ventas.map((v) => v.id)) : null;
  const gana = puntos >= 0.1;
  const pierde = puntos <= -0.1;
  return h('div.result-card' + (negativo || !llega ? '.aviso' : ''), {},
    !llega && h('div.result-top', {}, h('span.result-label', {}, 'Aun así faltarían'), h('span.result-val.num.neg', {}, euros(-o.margen))),
    h('div.result-top', {}, h('span.result-label', {}, 'Saldo tras pagar'),
      h('span.result-val.num' + (negativo ? '.neg' : ''), {}, negativo && flecha(-1), euros(o.saldoFinal))),
    puntos != null && h('div.result-top', { title: 'Lo que cambia tu mejor once en las cinco próximas jornadas, contando el fichaje y las ventas' }, h('span.result-label', {}, 'Tu once, por jornada'),
      h('strong.num' + (gana ? '.pos' : pierde ? '.neg' : ''), {}, gana || pierde ? `${gana ? '+' : '−'}${decimal(Math.abs(puntos))} puntos` : 'Igual que ahora')),
    llega && o.ventas.length > 0 && Number.isFinite(o.pujaMax) && h('div.result-top', {}, h('span.result-label', {}, 'Puja máxima con esas ventas'), h('strong.num', {}, euros(o.pujaMax))),
    negativo && tira('Saldo negativo', `Si sigues así al empezar la jornada${j ? ` (${fechaHora(j.inicio)})` : ''} puntúas 0. Después de pagar tendrías que vender unos ${euros(o.paraCuadrar)} de valor.${llega && o.once ? comoCuadrar(o, objetivo) : ''}`),
    !o.once && tira('Sin once', 'Con esas ventas no te quedaría un once completo.', '.neg'),
    o.retirar > 0 && tira('Mercado lleno', `Solo puedes tener ${limiteVentas()} en venta: retira antes ${o.retirar} de los que ya están.`),
    conDueno && cierre && tira('Plazo', cierre > Date.now() ? `Las cláusulas se cierran en ${duracion(cierre - Date.now())} (${fechaHora(cierre)}).` : 'Las cláusulas están cerradas hasta que empiece la jornada.'),
    puja.estimada && Number.isFinite(puja.valor) && tira('Estimado', 'La puja máxima está calculada con tu saldo y el valor de tu equipo, sin las pujas que tengas pendientes.'));
}

function contraataque(dueno, pujaRival, enPeligro, opcion, repintar) {
  const vendidos = new Set(opcion?.ventas.map((v) => v.id));
  const lista = enPeligro.filter((x) => !vendidos.has(x.jugador.id));
  if (!lista.length) return null;
  const nombre = dueno.nombre || 'Su dueño';
  return h('details', { 'data-id': 'contraataque', open: plan.proteger.size > 0 },
    h('summary', {}, h('span', {}, 'Si contraataca con tu dinero'), h('strong.num', {}, plural(lista.length, 'jugador', 'jugadores'))),
    h('div.dentro', {},
      nota(`${nombre} podría pagar hasta ${euros(pujaRival)} y llevarse a cualquiera de estos. «Proteger» suma al plan lo que cuesta subir su cláusula por encima.`),
      lista.slice(0, 5).map(({ jugador, clausula, proteger }) => {
        const si = plan.proteger.has(jugador.id);
        return h('div.mini-row', {},
          h('span', {}, h('b', {}, jugador.name), h('small.num', {}, `Cláusula ${corto(clausula)}${proteger ? ` · subirla a ${corto(proteger.nueva)} cuesta ${corto(proteger.coste)}` : ''}`)),
          proteger && h('button.toggle-pill', {
            type: 'button', 'aria-pressed': String(si), 'aria-label': 'Proteger a ' + jugador.name,
            onclick: () => { if (si) plan.proteger.delete(jugador.id); else plan.proteger.add(jugador.id); plan.opcion = 0; repintar(); },
          }, si ? 'Protegido' : 'Proteger'));
      }),
      lista.length > 5 && nota(`Y ${lista.length - 5} más con peor media.`)));
}

function noVender(plantilla, repintar) {
  const fijos = new Set(ajustes.intocables);
  const n = plantilla.filter((x) => fijos.has(x.id)).length;
  return h('details', { 'data-id': 'intocables' },
    h('summary', {}, h('span', {}, 'No vender'), h('strong', {}, n ? plural(n, 'jugador', 'jugadores') : 'Ninguno')),
    h('div.dentro', {}, [...plantilla].sort((a, b) => a.position - b.position || b.value - a.value).map((x) => {
      const si = fijos.has(x.id);
      const c = infoClausula(x, compraDe(x));
      return h('div.mini-row', {},
        h('span', {}, h('b', {}, x.name), h('small.num', {}, [POSICION[x.position], corto(x.value), x.avg && 'media ' + decimal(Number(x.avg)), c?.reembolso > 0 && `+${corto(c.reembolso)} al bajar cláusula`].filter(Boolean).join(' · '))),
        h('button.toggle-pill', {
          type: 'button', 'aria-pressed': String(si), 'aria-label': 'No vender a ' + x.name,
          onclick: () => { ajustar('intocables', si ? ajustes.intocables.filter((i) => i !== x.id) : [...ajustes.intocables, x.id]); plan.opcion = 0; repintar(); },
        }, si ? 'No vender' : 'Se puede'));
    })));
}
