/** Evolución de la clasificación de la liga: posición de cada mánager por jornada. */
import { ajustes, estado } from '../nucleo/estado.js';
import { h, svg } from './dom.js';
import { colocar } from './filas.js';

/** Colores validados para daltonismo, en orden fijo. El color es del mánager, no del puesto. */
const COLORES = 8;
let resaltado = null;

export function pintarEvolucion() {
  const sitio = document.querySelector('.sw-progression');
  const datos = estado.progresion;
  if (!sitio || !datos?.users?.length) return;
  const original = sitio.querySelector('.progression-chart');
  if (original) original.style.display = 'none';

  const usuarios = datos.users.filter((u) => u?.user && Object.keys(u.progression || {}).length);
  // Se dibuja al ancho real, para que la letra no encoja en el móvil.
  const ancho = Math.max(280, Math.min(640, (sitio.clientWidth || 640) - 54));
  const firma = JSON.stringify([resaltado, ancho, usuarios.map((u) => [u.user.id_uc, Object.keys(u.progression).length, u.user.total_points])]);
  if (!usuarios.length) return;
  colocar(sitio, 'evolucion', firma, () => dibujar(usuarios, datos.gameweeks, ancho));
}

function dibujar(usuarios, jornadas, W) {
  const n = usuarios.length;
  // Puede haber huecos: un partido adelantado de la J23 se juega tras la J17.
  const semanas = [...new Set(usuarios.flatMap((u) => Object.keys(u.progression).map(Number)))].sort((a, b) => a - b);
  const ultima = semanas.length;
  const estrecho = W < 460;
  const PASO = 30, IZQ = 24, DER = estrecho ? 104 : 132, SUP = 16;
  const H = SUP + (n - 1) * PASO + 30;
  const x = (i) => (ultima > 1 ? IZQ + ((i - 1) / (ultima - 1)) * (W - IZQ - DER) : IZQ);
  const y = (p) => SUP + (p - 1) * PASO;
  const nombreJornada = (i) => String((jornadas?.length === ultima && jornadas[i - 1]) || 'J' + semanas[i - 1]);
  const orden = [...usuarios].sort((a, b) => String(a.user.id_uc).localeCompare(String(b.user.id_uc)));
  const color = (u) => { const i = orden.indexOf(u); return i < COLORES ? `mst-s${i + 1}` : 'mst-s0'; };
  const activo = resaltado || estado.yo.id;

  const cada = Math.ceil(ultima / (estrecho ? 6 : 13));
  const lectura = h('div.mst-lectura', { 'aria-live': 'polite' }, 'Pasa por un punto para ver la jornada. Toca un nombre para resaltarlo.');
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mst-evolucion', role: 'img', 'aria-label': 'Posición de cada mánager por jornada' },
    Array.from({ length: n }, (_, i) => [
      svg('line', { x1: IZQ, x2: W - DER, y1: y(i + 1), y2: y(i + 1), class: 'mst-rejilla' }),
      svg('text', { x: 4, y: y(i + 1) + 4, class: 'mst-eje' }, String(i + 1)),
    ]),
    Array.from({ length: ultima }, (_, i) => i + 1).filter((i) => (ultima - i) % cada === 0).map((i) =>
      svg('text', { x: x(i), y: H - 6, 'text-anchor': 'middle', class: 'mst-eje' }, nombreJornada(i))));

  // El resaltado, encima de todos.
  const alFrente = (u) => String(u.user.id_uc) === String(activo);
  for (const u of [...usuarios].sort((a, b) => alFrente(a) - alFrente(b))) {
    const puntos = Object.entries(u.progression).map(([s, p]) => ({ i: semanas.indexOf(Number(s)) + 1, p: Number(p) })).filter((q) => q.p > 0).sort((a, b) => a.i - b.i);
    if (!puntos.length) continue;
    const fin = puntos[puntos.length - 1];
    const decir = (q) => () => { lectura.textContent = `${u.user.name} · ${nombreJornada(q.i)}: ${q.p}.º${q.i === ultima && u.user.total_points != null ? ` · ${u.user.total_points} puntos en total` : ''}`; };
    const resaltar = () => { resaltado = alFrente(u) && resaltado ? null : String(u.user.id_uc); pintarEvolucion(); };
    g.append(svg('g', { class: `mst-serie ${color(u)}${activo && !alFrente(u) ? ' mst-tenue' : ''}` },
      svg('polyline', { points: puntos.map((q) => `${x(q.i)},${y(q.p)}`).join(' ') }),
      puntos.map((q) => svg('circle', { cx: x(q.i), cy: y(q.p), r: estrecho ? 3 : 4 })),
      // Zona sensible mayor que el punto, para el dedo.
      puntos.map((q) => svg('circle', { cx: x(q.i), cy: y(q.p), r: 13, class: 'mst-toque', onpointerenter: decir(q), onpointerdown: decir(q) })),
      svg('text', { x: x(fin.i) + 12, y: y(fin.p) + 4, class: 'mst-nombre', role: 'button', tabindex: 0, onclick: resaltar, onkeydown: (e) => { if (e.key === 'Enter') resaltar(); } },
        recortar(u.user.name, estrecho ? 12 : 15) + (String(u.user.id_uc) === estado.yo.id ? ' (tú)' : ''))));
  }
  return h('div.mst-caja', { 'data-tema': ajustes.tema }, g, lectura);
}
const recortar = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
