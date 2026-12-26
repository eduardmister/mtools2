/**
 * Junta src/ en un solo archivo.
 *   node build.js          -> mistertools.min.js (el que carga el marcador)
 *   node build.js --demo   -> demo/mistertools.demo.js (admite localhost, sin minificar)
 */
import { readFile } from 'node:fs/promises';
import { statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const raiz = path.dirname(fileURLToPath(import.meta.url));

const estilos = {
  name: 'estilos',
  setup(b) {
    b.onLoad({ filter: /\.css$/ }, async ({ path: p }) => {
      const { code } = await esbuild.transform(await readFile(p, 'utf8'), { loader: 'css', minify: true });
      return { contents: code, loader: 'text' };
    });
  },
};

export async function construir({ demo = false } = {}) {
  const salida = path.join(raiz, demo ? 'demo/mistertools.demo.js' : 'mistertools.min.js');
  await esbuild.build({
    entryPoints: [path.join(raiz, 'src/main.js')], outfile: salida,
    bundle: true, format: 'iife', target: ['es2021', 'safari15'],
    minify: !demo, define: { __DEMO__: String(demo) }, plugins: [estilos], logLevel: 'warning',
    banner: { js: '/* MisterTools. Generado con "npm run build" a partir de src/: no editar a mano. */' },
  });
  return salida;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const salida = await construir({ demo: process.argv.includes('--demo') });
  console.log(`${path.basename(salida)}: ${(statSync(salida).size / 1024).toFixed(1)} KB`);
}
