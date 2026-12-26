/** Arranque de MisterTools. Es lo que carga el marcador. */
import { CONFIG } from './config.js';
import { cargar, cargarCopiaRemota, cargarExterno, elegirLiga, exportarArchivo, guardarAhora, guardarPronto, lecturas } from './nucleo/almacen.js';
import { actualizarSiToca } from './nucleo/automatico.js';
import { completarValores } from './nucleo/consultas.js';
import { ajustes, alCambiar, anotarRegistro, cambio, cargarAjustes, estado, fallo } from './nucleo/estado.js';
import { guardarSesion } from './nucleo/ingesta.js';
import { dejarDeEscuchar, escuchar, pedirCalendario, pedirSaldos, tarea } from './nucleo/red.js';
import { esNuestro, estrecha, h, nuestro } from './ui/dom.js';
import { abrirPanel, planificarFichaje, ponerBoton, quitarPanel } from './ui/panel.js';
import { repasar } from './ui/pantalla.js';
import { alSalir } from './ui/secciones/ajustes.js';
import { quitarCapa } from './ui/ventana.js';
import estilosPagina from './ui/pagina.css';
import estilosTema from './ui/tema.css';

/* global __DEMO__ */
const permitido = () => CONFIG.hosts.includes(location.hostname) || (__DEMO__ && ['localhost', '127.0.0.1'].includes(location.hostname));

function arrancar() {
  const deshacer = [];
  const oir = (donde, evento, f, opciones) => {
    donde.addEventListener(evento, f, opciones);
    deshacer.push(() => donde.removeEventListener(evento, f, opciones));
  };

  cargarAjustes();
  elegirLiga(window._FG_user?.id_community);
  cargar();
  guardarSesion(window._FG_user);
  tarea.terminada = lecturas().completa || null;
  document.head.append(nuestro(h('style', {}, estilosTema + estilosPagina), 'estilos'));

  let espera = null;
  let ultima = 0;
  /** Junta los cambios seguidos en un solo repaso, pero sin aplazarlo sin fin. */
  const programar = () => {
    if (espera && Date.now() - ultima > 1000) return;
    if (!espera) ultima = Date.now();
    clearTimeout(espera);
    espera = setTimeout(() => { espera = null; ponerBoton(); repasar(planificarFichaje); }, 120);
  };

  const { alNavegar } = escuchar();
  alNavegar(programar);
  const observador = new MutationObserver((l) => {
    if (l.some((m) => !esNuestro(m.target) && [...m.addedNodes].some((n) => !esNuestro(n)))) programar();
  });
  observador.observe(document.body, { childList: true, subtree: true });
  deshacer.push(() => observador.disconnect(), dejarDeEscuchar, alCambiar(() => { programar(); guardarPronto(); }));

  oir(document, 'keydown', (e) => {
    if (!ajustes.atajoAtras || e.key !== '1' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    const atras = document.querySelector('.go-back');
    e.preventDefault();
    if (atras) atras.click();
    else if (history.length > 1) history.back();
  });
  oir(window, 'pagehide', guardarAhora);
  // Al cambiar de aplicación, el iPhone puede cerrar la página sin más aviso que este.
  oir(document, 'visibilitychange', () => { if (document.hidden) guardarAhora(); });
  // Al girar el móvil, los indicadores cambian de sitio.
  const ancho = estrecha();
  if (ancho) oir(ancho, 'change', programar);
  // Los contadores ("cierra en 12 min") y el tema de Mister cambian solos.
  const reloj = setInterval(() => { if (!document.hidden) { programar(); actualizarSiToca(); } }, 60_000);
  deshacer.push(() => clearInterval(reloj));

  const cerrar = () => {
    guardarAhora();
    clearTimeout(espera);
    deshacer.reverse().forEach((f) => { try { f(); } catch (e) { fallo('el cierre', e); } });
    quitarPanel();
    quitarCapa();
    document.querySelectorAll('[data-mst]').forEach((e) => e.remove());
    document.querySelectorAll('.progression-chart').forEach((e) => { e.style.display = ''; });
    document.documentElement.removeAttribute('data-mst-tema');
    delete window.MisterTools;
  };
  alSalir(cerrar);

  window.MisterTools = {
    version: CONFIG.version, __running: true,
    abrir: abrirPanel, rescan: programar, exportData: exportarArchivo, destroy: cerrar,
  };

  ponerBoton();
  repasar(planificarFichaje);
  cargarCopiaRemota().catch((e) => anotarRegistro('Copia compartida: ' + e.message))
    .then(cargarExterno).catch((e) => fallo('los datos de FutbolFantasy', e))
    .then(() => { completarValores(); cambio(); });
  const consultas = setTimeout(async () => {
    // Si los datos son viejos se lee todo; si no, solo lo que más cambia.
    if (actualizarSiToca()) return;
    try {
      await pedirSaldos();
      if (!estado.jornada?.partidos) await pedirCalendario();
    } catch (e) { anotarRegistro('Consulta inicial: ' + e.message); }
  }, 3000);
  deshacer.push(() => clearTimeout(consultas));
  anotarRegistro('MisterTools ' + CONFIG.version);
}

if (window.MisterTools?.__running) {
  // Segundo toque en el marcador: se abre el panel en vez de cargarse dos veces.
  window.MisterTools.rescan?.();
  window.MisterTools.abrir?.();
} else if (!permitido()) {
  console.warn('[MisterTools] Solo funciona en ' + CONFIG.hosts.join(', '));
} else {
  try { arrancar(); } catch (e) { fallo('el arranque', e); }
}
