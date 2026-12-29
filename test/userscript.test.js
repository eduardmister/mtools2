import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const codigo = await readFile(new URL('../mistertools.user.js', import.meta.url), 'utf8');
const cargados = (scripts) => {
  const puestos = [];
  vm.runInNewContext(codigo, { document: { scripts, createElement: () => ({}), body: { append: (s) => puestos.push(s.src) } } });
  return puestos;
};

test('userscript: solo en Mister, y carga lo mismo que el marcador', async () => {
  assert.deepEqual(codigo.match(/@match\s+\S+/g).map((l) => l.split(/\s+/)[1]), ['https://mister.mundodeportivo.com/*']);
  const url = (await readFile(new URL('../README.md', import.meta.url), 'utf8')).match(/s\.src='([^']+)'/)[1];
  assert.deepEqual(cargados([{ src: '', textContent: 'var _FG_user = {}' }]), [url]);
});

test('userscript: sin la sesión iniciada no hace nada', () => {
  assert.deepEqual(cargados([{ src: '', textContent: 'var otra = 1' }, { src: 'x.js', textContent: '' }]), []);
});
