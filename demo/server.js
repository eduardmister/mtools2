/** Réplica local de las pantallas de Mister, para probar sin tocar la web real: npm run demo */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { construir } from '../build.js';
import { ajax, historico, inicial } from './liga.js';
import { mercado } from './piezas.js';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.dirname(aqui);
const puerto = Number(process.env.PORT) || 4173;
const TIPOS = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css' };
const DATOS = ['externo.json', 'clasificacion.json'];

const servidor = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const enviar = (codigo, cuerpo, tipo = 'application/json') => {
    res.writeHead(codigo, { 'content-type': tipo + '; charset=utf-8', 'cache-control': 'no-store' });
    res.end(typeof cuerpo === 'string' || Buffer.isBuffer(cuerpo) ? cuerpo : JSON.stringify(cuerpo));
  };
  const archivo = async (f) => enviar(200, await readFile(f), TIPOS[path.extname(f)]);
  try {
    if (pathname.startsWith('/ajax/')) {
      let cuerpo = '';
      for await (const x of req) cuerpo += x;
      const f = ajax[pathname.slice(6)];
      const data = f?.(Object.fromEntries(new URLSearchParams(cuerpo)));
      return data ? enviar(200, { status: 'ok', ...(f === ajax.favorite ? data : { data }) }) : enviar(404, { status: 'error' });
    }
    if (pathname === '/demo/inicial.json') return enviar(200, inicial());
    if (['/demo/mister.js', '/demo/mister.css', '/demo/piezas.js'].includes(pathname)) return await archivo(path.join(aqui, path.basename(pathname)));
    if (pathname === '/demo/mistertools.js') return await archivo(await construir({ demo: true }));
    if (pathname === '/datos/historico.json') return enviar(200, historico);
    if (pathname.startsWith('/teams/')) return enviar(200, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" fill="#89a"/></svg>', 'image/svg+xml');
    if (pathname.startsWith('/datos/')) {
      const f = pathname.slice(7);
      return DATOS.includes(f) ? await archivo(path.join(raiz, f)) : enviar(404, {});
    }
    // La web carga sus pantallas por POST; a MisterTools solo le hace falta esta.
    if (pathname === '/market' && req.method === 'POST') return enviar(200, mercado(inicial()), 'text/html');
    // Cualquier otra ruta es una pantalla de la web.
    return await archivo(path.join(aqui, 'index.html'));
  } catch (e) {
    console.error(e);
    return enviar(500, { error: e.message });
  }
});
servidor.listen(puerto, '127.0.0.1', () => console.log(`Réplica en http://localhost:${puerto}/team`));
