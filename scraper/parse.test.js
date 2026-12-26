import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  actualizarHistorico, nombreDeSlug, parseClasificacion, parseEquipo, validarClasificacion, validarJugadores,
} from './parse.js';

const camiseta = (id, attrs) => `<a class="camiseta" href="#" ${Object.entries(attrs).map(([k, v]) => `data-${k}="${v}"`).join(' ')}></a>`;
const jugador = (id, slugs, attrs, rol = 'Clave') => `
  <div class="jugador_${id} tipo_campo campo camiseta-wrapper">
    ${camiseta(id, attrs)}
    <span class="view jerarquias jerarquia-50">${rol}</span>
    <div class="juggadores">${slugs.map((s) => `<a class="juggador" href="https://x/jugadores/${s}/laliga-26-27"><span class="truncate-name">${s}</span></a>`).join('')}</div>
  </div>`;
const base = { probabilidad: '90%', rival: 'BET', locvis: '🏠', rival_dif_index: 3, lesion: -1, sancionado: 0, apercibido: 0, 'valor-mister': 5641000, 'valor-diff-mister': -30000, edad: 26 };

test('lee probabilidad, rival, campo, valor y variación', () => {
  const [j] = parseEquipo(jugador(1, ['antonio-blanco'], base), 'alaves');
  assert.deepEqual(
    [j.nombreNorm, j.ffId, j.probabilidad, j.estado, j.rival, j.local, j.dificultad, j.valor, j.cambio, j.lesionado],
    ['antonio blanco', '1', 90, 'Clave', 'BET', true, 3, 5641000, -30000, false],
  );
});

test('distingue casa y fuera', () => {
  const fuera = { ...base, locvis: "<img src='//x/plane-icon.png' alt='Fuera'>" };
  const lista = parseEquipo(jugador(1, ['uno'], base) + jugador(2, ['dos'], fuera) + jugador(3, ['tres'], { ...base, locvis: '' }), 'x');
  assert.deepEqual(lista.map((j) => j.local), [true, false, null]);
});

test('si dos jugadores comparten puesto, la camiseta es del primero', () => {
  const html = jugador(11709, ['fermin-lopez', 'dani-olmo'], base) + jugador(2288, ['dani-olmo'], { ...base, probabilidad: '40%' });
  assert.deepEqual(parseEquipo(html, 'barcelona').map((j) => [j.slug, j.probabilidad]), [['fermin-lopez', 90], ['dani-olmo', 40]]);
});

test('lesión, vuelta y sanción', () => {
  const html = `${jugador(1, ['roony'], { ...base, lesion: 0 })}${jugador(2, ['yamal'], { ...base, lesion: 2 })}${jugador(3, ['martin'], { ...base, sancionado: 1 })}
    <div class="lesionados_wrapper"><div class="elemento lesionado"><a class="jugador" href="/jugadores/roony/x">R</a>
    <div class="comentario"><span class="lesion">Rodilla</span><span class="rounded-card__status">Baja hasta marzo</span></div></div></div>`;
  const [a, b, c] = parseEquipo(html, 'x');
  assert.deepEqual([a.lesionado, a.lesion, a.motivo, a.vuelta], [true, 'baja', 'Rodilla', 'Baja hasta marzo']);
  assert.deepEqual([b.lesionado, b.lesion], [false, 'recuperandose']);
  assert.equal(c.sancionado, true);
});

test('nombres: quita el sufijo numérico y usa el diccionario para los slugs rotos', () => {
  assert.equal(nombreDeSlug('javi-guerra-1'), 'javi guerra');
  assert.equal(parseEquipo(jugador(1, ['arda-gler'], base), 'x', { 'arda-gler': 'arda guler' })[0].nombreNorm, 'arda guler');
});

const equipos = Array.from({ length: 20 }, (_, i) => `equipo-${String.fromCharCode(97 + i)}`);
const tablas = (puntos) => `
  <table><tr><td>Equipo</td></tr>${equipos.map((e, i) => `<tr><td>${i + 1} <a href="/laliga/equipos/${e}">${e}</a> J17 J16</td></tr>`).join('')}</table>
  <table><tr><td>Pt</td><td>PJ</td><td>GF</td><td>GC</td></tr>${equipos.map((_, i) => `<tr><td>${puntos(i)}</td><td>18</td><td>30</td><td>20</td></tr>`).join('')}</table>`;

test('clasificación: empareja la tabla de nombres con la de números', () => {
  const t = parseClasificacion(tablas((i) => 50 - i));
  assert.deepEqual(t['equipo c'], { slug: 'equipo-c', pos: 3, puntos: 48, jugados: 18, gf: 30, gc: 20 });
  assert.deepEqual(validarClasificacion(t), []);
});

test('una clasificación imposible o vacía no se da por buena', () => {
  assert.ok(validarClasificacion({}).length);
  assert.ok(validarClasificacion(parseClasificacion(tablas((i) => i))).length);
  assert.ok(validarJugadores([], equipos).length);
});

test('el histórico añade días, sustituye el mismo día y se recorta', () => {
  let h = actualizarHistorico(null, [{ slug: 'a', valor: 1_000_000 }], '2026-12-01');
  h = actualizarHistorico(h, [{ slug: 'a', valor: 1_100_000 }, { slug: 'b', valor: 500_000 }], '2026-12-02');
  h = actualizarHistorico(h, [{ slug: 'a', valor: 1_200_000 }], '2026-12-02');
  assert.deepEqual([h.fechas, h.valores], [['2026-12-01', '2026-12-02'], { a: [1000, 1200], b: [null, 500] }]);
  h = actualizarHistorico(h, [{ slug: 'a', valor: 1_300_000 }], '2026-12-03', 2);
  assert.deepEqual([h.fechas, h.valores.a], [['2026-12-02', '2026-12-03'], [1200, 1300]]);
});
