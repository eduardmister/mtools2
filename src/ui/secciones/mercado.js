/** Mercado: qué sube y qué baja hoy, y a quién conviene vender. */
import { REGLAS } from '../../config.js';
import { conSigno, corto, euros, haceCuanto, normalizar, porcentaje } from '../../dominio/texto.js';
import { nombreDeEquipo } from '../../dominio/equipos.js';
import { cambioEn } from '../../dominio/valores.js';
import { duenoDe, externoDe, miPlantilla, serieDe, variacionHoy } from '../../nucleo/consultas.js';
import { estado } from '../../nucleo/estado.js';
import { h } from '../dom.js';
import { abrirFicha } from '../ficha.js';
import { boton, etiqueta, nota, segmentos, vacio, variacion } from '../piezas.js';
import { valoracionPropia } from './planificador.js';

const ver = { vista: 'suben', buscar: '', cuantos: 15 };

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
  const elegir = (v) => { Object.assign(ver, { vista: v, cuantos: 15 }); repintar(); };
  return [
    segmentos('Qué ver', [['suben', 'Suben'], ['bajan', 'Bajan'], ['vender', 'A quién vender']], ver.vista, elegir),
    ver.vista === 'vender' ? vender() : cambios(repintar),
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
  const plantilla = miPlantilla();
  if (!plantilla.length) return vacio('Falta tu plantilla', 'Abre la pantalla de tu equipo en Mister o pulsa «Actualizar datos» en Resumen.');
  const v = valoracionPropia(plantilla);
  return h('div.mini-list', {},
    etiqueta('De más a menos prescindible', 'oferta de Mister'),
    [...plantilla].sort((a, b) => v.get(a.id).puntos - v.get(b.id).puntos).map((j) => {
      const ext = externoDe(j);
      const semana = cambioEn(serieDe(j.id, ext), 7);
      const hoy = variacionHoy(j.id, j.value, ext);
      const motivos = [...v.get(j.id).motivos.filter((m) => !/de valor$/.test(m)), semana && `${porcentaje(semana.pct)} en 7 días`].filter(Boolean).join(' · ');
      return h('button.mini-row', { type: 'button', onclick: () => abrirFicha(j.id), title: hoy ? `Hoy: ${conSigno(hoy.cambio)}` : null },
        h('span', {}, h('b', {}, j.name), h('small', {}, motivos || 'sin motivos para venderlo')),
        h('div.der', {}, h('strong.num', { title: euros(j.value) }, corto(j.value)), h('small.num', {}, `${corto(j.value * REGLAS.ofertaMinima)} – ${corto(j.value * REGLAS.ofertaMaxima)}`)));
    }),
    nota('Es una guía: combina la media de puntos, la titularidad, las lesiones y si su valor sube o baja.'));
}
