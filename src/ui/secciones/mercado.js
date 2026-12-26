/** Mercado: a quién conviene fichar y vender, qué sube y qué baja hoy, y tus favoritos. */
import { conSigno, corto, decimal, haceCuanto, normalizar, porcentaje } from '../../dominio/texto.js';
import { nombreDeEquipo } from '../../dominio/equipos.js';
import { POSICION, aportePropio, compraDe, duenoDe, externoDe, miPlantilla, previsionPropia } from '../../nucleo/consultas.js';
import { estado } from '../../nucleo/estado.js';
import { h, icono } from '../dom.js';
import { abrirFicha } from '../ficha.js';
import { boton, etiqueta, nota, segmentos, vacio, variacion } from '../piezas.js';
import { favoritos } from './favoritos.js';
import { empezarLista, fichar } from './fichar.js';
import { planificarDesde, valoracionPropia } from './planificador.js';

const ver = { vista: 'fichar', objetivo: 'puntos', buscar: '', cuantos: 15 };
/** Para llegar desde otra sección a lo que interesa. */
export const verMercado = (vista, objetivo) => Object.assign(ver, { vista, objetivo });

/** slug de FutbolFantasy -> jugador de Mister. */
let cruce = { version: -1, m: new Map() };
function deMister(slug) {
  if (cruce.version !== estado.version) {
    cruce = { version: estado.version, m: new Map() };
    for (const j of estado.jugadores.values()) {
      const e = j.name && externoDe(j);
      if (e) cruce.m.set(e.slug, j);
    }
  }
  return cruce.m.get(slug);
}

export function mercado(repintar) {
  const elegir = (o) => { Object.assign(ver, { cuantos: 15, ...o }); empezarLista(); repintar(); };
  const conObjetivo = ver.vista === 'fichar' || ver.vista === 'vender';
  return [
    segmentos('Qué ver', [['fichar', 'Fichar'], ['vender', 'Vender'], ['suben', 'Suben'], ['bajan', 'Bajan'], ['favoritos', h('span.solo-icono', { role: 'img', 'aria-label': 'Tus favoritos' }, icono.favorito(13))]], ver.vista, (vista) => elegir({ vista })),
    conObjetivo && segmentos('Qué buscas', [['puntos', 'Por puntos'], ['dinero', 'Por dinero']], ver.objetivo, (objetivo) => elegir({ objetivo })),
    ver.vista === 'fichar' ? fichar(ver.objetivo, repintar) : ver.vista === 'vender' ? vender()
      : ver.vista === 'favoritos' ? favoritos(planificarDesde(repintar), repintar) : cambios(repintar),
  ];
}

function cambios(repintar) {
  const todos = (estado.externo.indice?.lista || []).map((x) => x.d);
  if (!todos.length) return vacio('Sin datos de hoy', 'No se ha podido leer la lista de valores de FutbolFantasy. Prueba a recargarla en Ajustes.');
  const texto = normalizar(ver.buscar);
  const sube = ver.vista === 'suben';
  const lista = todos
    .filter((e) => (texto ? normalizar(e.nombreNorm || e.slug).includes(texto) || normalizar(e.equipo).includes(texto) : sube ? e.cambio > 0 : e.cambio < 0))
    .sort((a, b) => (sube ? b.cambio - a.cambio : a.cambio - b.cambio));
  return [
    h('div.campo', {}, h('input', {
      type: 'search', placeholder: 'Busca un jugador o un equipo', 'aria-label': 'Busca un jugador o un equipo', autocomplete: 'off', 'data-foco': 'mercado', 'data-repintar': '1', value: ver.buscar,
      oninput: (e) => { ver.buscar = e.target.value; ver.cuantos = 15; repintar(); },
    })),
    h('div.mini-list', {},
      etiqueta(texto ? `${lista.length} resultados` : sube ? 'Los que más suben hoy' : 'Los que más bajan hoy', haceCuanto(estado.externo.generado)),
      lista.slice(0, ver.cuantos).map((e) => {
        const j = deMister(e.slug);
        const d = j && duenoDe(j);
        const mio = j && estado.yo.plantilla.includes(j.id);
        const detalle = [nombreDeEquipo(e.equipo), e.probabilidad != null && `titular ${e.probabilidad} %`, mio ? 'tuyo' : d?.nombre && 'de ' + d.nombre].filter(Boolean).join(' · ');
        const dentro = [
          h('span', {}, h('b', {}, j?.name || nombreBonito(e)), h('small', {}, detalle)),
          h('div.der', {}, h('strong.num', {}, corto(e.valor)), h('small', {}, variacion({ cambio: e.cambio || 0 }, corto))),
        ];
        return j ? h('button.mini-row', { type: 'button', onclick: () => abrirFicha(j.id) }, dentro) : h('div.mini-row', {}, dentro);
      }),
      !lista.length && nota('Nada que coincida.')),
    lista.length > ver.cuantos && boton('Ver más', () => { ver.cuantos += 25; repintar(); }),
  ];
}
const nombreBonito = (e) => (e.nombre || e.nombreNorm || e.slug).replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());

function vender() {
  if (!miPlantilla().length) return vacio('Falta tu plantilla', 'Abre la pantalla de tu equipo en Mister o pulsa «Actualizar datos» en Resumen.');
  return ver.objetivo === 'dinero' ? venderPorDinero() : venderPorPuntos();
}

const enVenta = (j) => (j.enVenta ? ' · en venta' : '');

/** Los que menos se notarían en tu once. */
function venderPorPuntos() {
  const valoracion = valoracionPropia(miPlantilla());
  const aporte = aportePropio();
  // Quien no llega a una décima no juega: entre esos manda la valoración.
  const pierdes = (j) => Math.round((aporte.get(j.id) || 0) * 10) / 10;
  return [
    h('div.mini-list', {},
      etiqueta('Los que menos suman a tu once', 'si los vendes'),
      previsionPropia().sort((a, b) => pierdes(a.jugador) - pierdes(b.jugador) || valoracion.get(a.jugador.id).puntos - valoracion.get(b.jugador.id).puntos).map(({ jugador: j, prevision, tendencia }) => {
        const motivos = [
          ...valoracion.get(j.id).motivos.filter((m) => !/valor$|en venta$/.test(m)),
          prevision && tendencia !== 'estable' && `se espera que ${tendencia === 'sube' ? 'suba' : 'baje'} un ${porcentaje(Math.abs(prevision.pct), 0).replace('+', '')}`,
        ].filter(Boolean).join(' · ');
        return h('button.mini-row', { type: 'button', onclick: () => abrirFicha(j.id) },
          h('span', {}, h('b', {}, j.name), ' ' + POSICION[j.position] + enVenta(j), h('small', {}, motivos)),
          h('div.der', {}, h('strong.num' + (pierdes(j) ? '.neg' : ''), {}, pierdes(j) ? `−${decimal(pierdes(j))} puntos` : 'no se nota'), h('small.num', {}, `vale ${corto(j.value)}`)));
      })),
    nota('Puntos que perdería tu mejor once por jornada en las cinco próximas. Mister ofrece entre el 95 y el 105 % de su valor.'),
  ];
}

/** Cuándo vender: antes de que baje; mientras suba, esperar. */
function venderPorDinero() {
  const todos = previsionPropia();
  const aporte = aportePropio();
  const fila = ({ jugador: j, prevision: p, cambia }) => {
    const compra = compraDe(j);
    const suma = aporte.get(j.id) || 0;
    return h('button.mini-row', { type: 'button', onclick: () => abrirFicha(j.id) },
      h('span', {}, h('b', {}, j.name), ' ' + POSICION[j.position] + enVenta(j),
        h('small.num', {}, [`vale ${corto(p.valor)}`, compra && `te costó ${corto(compra)}`, `hoy ${porcentaje(p.hoy)}`].filter(Boolean).join(' · ')),
        h('small.num', {}, suma >= 0.1 ? `suma ${decimal(suma)} puntos a tu once` : 'tu once no lo notaría')),
      h('div.der', {}, h('strong.num' + (cambia < 0 ? '.neg' : '.pos'), {}, conSigno(cambia, corto)), h('small.num', {}, porcentaje(p.pct, 0))));
  };
  const grupo = (que, titulo, signo) => {
    const suyos = todos.filter((x) => x.tendencia === que).sort((a, b) => signo * (a.cambia - b.cambia));
    return suyos.length > 0 && h('div.mini-list', {}, etiqueta(titulo, 'en 7 días'), suyos.map(fila));
  };
  const sin = todos.filter((x) => !x.prevision).map((x) => x.jugador.name);
  return [
    grupo('baja', 'Van a bajar: cuanto antes, mejor', 1) || nota('No se espera que baje ninguno de los tuyos: por dinero, no hay prisa por vender.'),
    grupo('sube', 'Siguen subiendo: mejor esperar', -1),
    grupo('estable', 'Apenas cambian', 1),
    sin.length > 0 && nota(`Sin previsión, por valer muy poco o no saberse su cambio de hoy: ${sin.join(', ')}.`),
    nota('El valor en Mister sigue varios días la misma tendencia: la previsión sale de lo que ha cambiado hoy. Medida en 27.501 casos, acierta si sube o baja 86 de cada 100 veces; la cantidad es orientativa.'),
  ];
}
