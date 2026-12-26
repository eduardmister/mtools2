/** Cruce de los jugadores de Mister con los de FutbolFantasy. */
import { equipoPorCodigo, equipoPorId } from './equipos.js';
import { normalizar } from './texto.js';

/** Prepara índices para no recorrer los 500 jugadores por cada fila. */
export function crearIndice(porNombre) {
  const lista = Object.entries(porNombre || {}).map(([clave, d]) => ({
    d, clave, palabras: clave.split(' '), equipo: normalizar(d.equipo),
  }));
  const agrupar = (f) => {
    const m = new Map();
    for (const x of lista) for (const k of [f(x)].flat()) if (k) m.set(k, [...(m.get(k) || []), x]);
    return m;
  };
  return {
    lista,
    exacto: new Map(lista.map((x) => [x.clave, x])),
    corto: agrupar((x) => x.d.corto),
    palabra: agrupar((x) => [...new Set(x.palabras.filter((p) => p.length > 2))]),
  };
}

/**
 * Busca un jugador por su nombre en Mister ("Kylian Mbappé", "G. Suazo", "Isco").
 * `pista` = { equipoId, valor } sirve para desempatar. Ante la duda, null: es
 * mejor no enseñar nada que enseñar los datos de otro jugador.
 */
export function emparejar(indice, nombre, pista = {}) {
  const n = normalizar(nombre);
  if (!n || !indice?.lista.length) return null;
  const club = normalizar(equipoPorId(pista.equipoId)?.nombre);

  const mismoClub = (x) => !club || !x.equipo || x.equipo === club || x.equipo.startsWith(club) || club.startsWith(x.equipo);
  const elegir = (lista) => {
    let c = (lista || []).filter(mismoClub);
    if (c.length > 1 && pista.valor) {
      const v = c.filter((x) => x.d.valor === pista.valor);
      if (v.length === 1) c = v;
    }
    return c.length === 1 ? c[0].d : null;
  };

  const exacto = indice.exacto.get(n);
  if (exacto && mismoClub(exacto)) return exacto.d;

  const palabras = n.split(' ');
  const inicial = palabras[0].length === 1 ? palabras[0] : null;
  const resto = inicial ? palabras.slice(1) : palabras;
  if (!resto.length) return null;
  const contiene = (a, b) => b.every((p) => a.includes(p));

  // "G. Suazo": todas las palabras del apellido y un nombre que empiece por G.
  const largas = resto.filter((p) => p.length > 2);
  const posibles = (indice.palabra.get(largas[largas.length - 1]) || []);
  if (inicial) {
    return elegir(posibles.filter((x) => contiene(x.palabras, resto) && x.palabras[0][0] === inicial))
      || elegir((indice.corto.get(resto.join(' ')) || []).filter((x) => x.palabras[0][0] === inicial));
  }
  return elegir(indice.corto.get(n))
    || elegir(posibles.filter((x) => contiene(x.palabras, resto) || contiene(resto, x.palabras)))
    // "Daniel Vivian" / "Dani Vivian": mismo apellido y nombre que empieza igual
    || elegir(posibles.filter((x) => x.palabras[0].slice(0, 2) === palabras[0].slice(0, 2)));
}

const NIVELES = {
  1: { texto: 'muy fácil', tono: 'pos' },
  2: { texto: 'fácil', tono: 'pos' },
  3: { texto: 'igualado', tono: 'medio' },
  4: { texto: 'difícil', tono: 'neg' },
  5: { texto: 'muy difícil', tono: 'neg' },
};

/** Próximo rival y dificultad. Usa la de FutbolFantasy y, si falta, la clasificación. */
export function proximoRival(d, clasificacion = {}) {
  if (!d?.rival) return null;
  const nombre = equipoPorCodigo(d.rival)?.nombre || d.rival;
  const fila = clasificacion[normalizar(nombre)];
  let nivel = d.dificultad || null;
  if (!nivel && fila?.pos && fila.jugados >= 3) {
    const p = fila.pos - (d.local === false ? 3 : 0);
    nivel = p <= 6 ? 4 : p <= 13 ? 3 : 2;
  }
  return {
    codigo: d.rival, nombre, local: d.local ?? null, pos: fila?.pos ?? null,
    nivel, ...(NIVELES[nivel] || { texto: null, tono: 'mute' }),
  };
}
