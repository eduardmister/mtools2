/** Configuración fija. Lo que el usuario puede cambiar está en `ajustes` (nucleo/estado.js). */
/* global __DEMO__ */
// La réplica local (npm run demo) lee los ficheros de esta carpeta.
const WEB = typeof __DEMO__ !== 'undefined' && __DEMO__ ? location.origin + '/datos/' : 'https://eduardmister.github.io/mtools2/';

export const CONFIG = {
  version: '1.5.1',
  hosts: ['mister.mundodeportivo.com'],
  prefijo: 'mistertools_',
  datosUrl: WEB + 'datos.json',
  externoUrl: WEB + 'externo.json',
  clasificacionUrl: WEB + 'clasificacion.json',
  historicoUrl: WEB + 'historico.json',
  github: { repo: 'eduardmister/mtools2', rama: 'main', fichero: 'datos.json' },
  /** Días de valores que se guardan por jugador. */
  diasHistorico: 90,
  /** Pausa entre peticiones al actualizar los datos. */
  pausaMs: 450,
  /** Horas tras las que los datos de Mister se vuelven a leer solos. */
  horasEntreLecturas: 6,
  /** Fichas completas de otros mánagers que se leen, como mucho, en cada actualización. Pasados los primeros días solo quedan las de quien cambia de dueño. */
  fichasPorLectura: 30,
  /** Fichas que se leen, como mucho, en cada actualización para saber si alguien está blindado. */
  blindajesPorLectura: 20,
  /** Ventas que se proponen, como mucho, para pagar un fichaje. Hay ligas que dejan más, pero no sería un plan razonable y tardaría segundos en calcularse. */
  ventasPorPlan: 4,
  /** A partir de aquí la titularidad se pinta en verde / ámbar. */
  titularidad: { alta: 80, media: 50 },
  /** Indicadores visibles antes de "+N". */
  indicadoresVisibles: 5,
};

/** Reglas del juego (ver README, "De dónde salen los números"). */
export const REGLAS = {
  /** Cláusula mínima = 1,5 × base, y la base nunca baja de 666.666,67 €. */
  multiplicadorMinimo: 1.5,
  multiplicadorMaximo: 4,
  baseMinima: 1_000_000 / 1.5,
  /** Ningún jugador vale menos. */
  valorMinimo: 160_000,
  /** Bajar una cláusula devuelve el 20 % de lo que se reduce. */
  reembolso: 0.2,
  /** Subirla un tramo (×0,5) cuesta el 20 % de la base. */
  costeTramo: 0.2,
  tramo: 0.5,
  /** Mister ofrece entre el 95 % y el 105 % del valor. */
  ofertaMinima: 0.95,
  ofertaMaxima: 1.05,
  /** Jugadores que se pueden tener en venta a la vez. */
  limiteVentas: 3,
  /** Horas que las cláusulas están cerradas antes de la jornada. */
  cierreClausulasHoras: 24,
};

/** `max_debt` de la liga -> parte del valor del equipo que se puede deber. */
export const margenDeDeuda = (codigo) => {
  if (codigo == null) return 0.25;
  return { 0: 0, 2: 0.5, 4: 0.25 }[codigo] ?? Infinity;
};
