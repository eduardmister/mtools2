/** Indicadores en las filas de jugadores y de mánagers. */
import { CONFIG } from '../config.js';
import { idDeEscudo } from '../dominio/equipos.js';
import { estaBlindado, valorClausula } from '../dominio/clausulas.js';
import { conSigno, corto, decimal, duracion, euros, fechaHora, fechaLocal, haceCuanto, leerEuros, leerValorDeEquipo, plural, porcentaje } from '../dominio/texto.js';
import { alDia, amortizacion, cambioEn, racha, rango, ritmo } from '../dominio/valores.js';
import { bajaDe, compraPropia, esFavorito, fichaExterna, preverValor, reciente, rivalDe, serieDe, sumaDe, valorarMiPuja, variacionHoy } from '../nucleo/consultas.js';
import { ajustes, estado, margen, miPuja } from '../nucleo/estado.js';
import { apuntarValores } from '../nucleo/ingesta.js';
import { FILA } from '../nucleo/mercado.js';
import { estrecha, flecha, h, icono, nuestro, sinPropagar } from './dom.js';
import { abrirFicha } from './ficha.js';

export const SEL = {
  fila: '.player-row',
  foto: '.player-avatar[data-id_player]',
  nombre: '.info .name',
  valor: '.info .underName',
  posicion: '.player-position[data-position]',
  usuario: 'a.btn-sw-link.user',
  jugadosUsuario: '.info .played',
};

const abiertas = new Set();

/** Lee lo que la propia fila ya enseña. */
export function leerFila(fila) {
  const id = fila.querySelector(SEL.foto)?.getAttribute('data-id_player');
  if (!id) return null;
  const nombre = fila.querySelector(SEL.nombre)?.textContent.trim() || null;
  const elValor = fila.querySelector(SEL.valor);
  // Sin nuestros añadidos, que también llevan números.
  const texto = elValor ? [...elValor.childNodes].filter((n) => !n.dataset?.mst).map((n) => n.textContent).join(' ') : '';
  const valor = leerEuros(texto);
  const posicion = Number(fila.querySelector(SEL.posicion)?.getAttribute('data-position')) || null;
  const escudo = [...fila.querySelectorAll('img.team-logo, .team-logo img')].find((i) => !i.closest('.rival'));
  const equipoId = Number(idDeEscudo(escudo?.getAttribute('src'))) || null;

  const j = estado.jugadores.get(id) || { id };
  j.name ||= nombre;
  if (posicion) j.position = posicion;
  if (equipoId) j.teamId ||= equipoId;
  estado.jugadores.set(id, j);
  if (valor) {
    if (j.value !== valor || fechaLocal(j.valorVisto || 0) !== fechaLocal()) {
      apuntarValores(id, j.name, [[fechaLocal(), valor]]);
      estado.version++; // para que no se use la serie recordada
    }
    j.value = valor;
    j.valorVisto = Date.now();
  }
  return { id, j, valor: valor ?? j.value ?? null };
}

const chip = (texto, valor, titulo, o = {}) => ({ texto, valor, titulo, ...o });

/** Indicadores de un jugador, por orden de importancia. */
export function indicadores({ id, j, valor }, mercado, conDueno, conPartido = false) {
  const ext = fichaExterna(j.name, { equipoId: j.teamId, valor });
  const serie = serieDe(id, ext);
  const vivos = alDia(serie);
  const c = [];
  const extra = [];

  const baja = bajaDe(j, ext);
  if (baja) c.push(chip(baja.texto, null, baja.detalle, { clase: baja.suave || baja.tipo === 'duda' ? 'aviso' : 'mal', icono: baja.tipo === 'sancion' ? null : 'cruz' }));

  const compra = compraPropia(j, valor);
  if (compra) {
    const { precio, cambio, pct } = compra;
    (conPartido ? extra : c).push(precio
      ? chip('Compra', corto(precio), `Lo fichaste por ${euros(precio)}${cambio == null ? '' : `. Desde entonces, ${conSigno(cambio)} (${porcentaje(pct)})`}`, { desde: Math.abs(pct) >= 0.5 ? pct : null })
      : chip('Inicial', null, 'Te tocó en el equipo inicial: no pagaste por él'));
  }

  const suma = sumaDe(id);
  if (suma) c.push(chip('Tu once', '+' + decimal(suma), `Con él, tu mejor once sumaría ${decimal(suma)} puntos más por jornada en las cinco próximas`, { clase: 'bien' }));
  if (mercado?.precio && !mercado.dueno) {
    const puja = miPuja();
    // Lo que ya has pujado por él está descontado de tu puja máxima.
    if (!puja.estimada && puja.valor != null && mercado.precio > puja.valor + (mercado.puja || 0)) {
      c.push(chip('No te alcanza', null, `Piden ${euros(mercado.precio)} y tu puja máxima es ${euros(puja.valor)}`, { clase: 'mal' }));
    }
  }
  if (mercado?.puja && mercado.precio && !mercado.dueno) {
    const { gana, corta, mejor, segura } = valorarMiPuja(j, mercado.puja);
    const con = `${euros(mejor.importe)}, ${segura ? 'hoy ningún rival podría superarte' : `${mejor.cuota} de cada 100`}`;
    if (gana != null) c.push(chip('Tu puja gana', gana + ' %', `Habría ganado ${gana} de cada 100 pujas parecidas en tu liga. Con ${con}`, { clase: corta ? 'aviso' : '' }));
    else if (corta) c.push(chip('Puja corta', null, `Se suele pagar más por jugadores así. Con ${con}`, { clase: 'aviso' }));
  }
  if (mercado?.fin) {
    const falta = mercado.fin - Date.now();
    (falta < 36e5 ? c : extra).push(chip('Cierra', duracion(falta), 'Termina el ' + fechaHora(mercado.fin), { clase: falta < 36e5 ? 'aviso' : '', reloj: true }));
  }

  const clausula = valorClausula(j);
  // Una cláusula leída hace semanas confunde más que ayuda.
  if (conDueno && clausula != null && reciente(j, 24 * 7)) {
    c.push(chip('Cláus.', corto(clausula), `Cláusula: ${euros(clausula)} (leída ${haceCuanto(j.visto)})`));
  }
  if (conDueno && estaBlindado(j)) c.push(chip('Blindado', duracion(j.blindaje - Date.now()), `Nadie puede pagar su cláusula hasta el ${fechaHora(j.blindaje)}`, { reloj: true }));
  if (ext?.probabilidad != null) {
    const p = ext.probabilidad;
    const { alta, media } = CONFIG.titularidad;
    c.push(chip('Tit.', p + ' %', `Probabilidad de ser titular según FutbolFantasy${ext.estado ? '. Papel: ' + ext.estado : ''}`,
      { punto: p >= alta ? 'pos' : p >= media ? 'medio' : 'neg' }));
  }
  const rival = rivalDe(j, ext);
  if (rival) {
    const donde = rival.local == null ? '' : rival.local ? 'vs ' : '@ ';
    // Si la fila ya enseña el partido, aquí solo añade la dificultad.
    (conPartido ? extra : c).push(chip(donde + rival.codigo, null,
      `Próximo partido: ${rival.nombre}${rival.local == null ? '' : rival.local ? ', en casa' : ', fuera'}${rival.texto ? '. Dificultad: ' + rival.texto : ''}${rival.pos ? ` (${rival.pos}.º en LaLiga)` : ''}`,
      { punto: rival.tono }));
  }

  const precio = mercado?.precio && !mercado.dueno ? mercado.puja || mercado.precio : conDueno && reciente(j, 24 * 7) ? clausula : null;
  const am = vivos ? amortizacion(precio, valor, serie) : null;
  if (am && (am.dias > 0 ? am.dias <= 365 : !mercado)) {
    // A ti no te sirve de mucho: es lo que tardaría en recuperarlo quien te lo quitara.
    (compra && am.dias ? extra : c).push(am.dias === 0
      ? chip('Cláusula por debajo del valor', null, 'Pagarla sale más barato que su valor de mercado', { clase: 'bien' })
      : chip('Rec.', am.dias + ' d', `Pagando ${euros(precio)} pondrías ${euros(am.extra)} de más. Al ritmo de esta semana (${conSigno(am.alDia, corto)} al día) lo recuperas en ${am.dias} días`));
  }
  if (mercado?.precio && !mercado.dueno && valor) {
    const dif = ((mercado.precio - valor) / valor) * 100;
    if (Math.abs(dif) >= 0.5) extra.push(chip('Precio', porcentaje(dif), `Piden ${euros(mercado.precio)} y vale ${euros(valor)}`, { clase: dif < 0 ? 'bien' : '' }));
  }

  const previsto = preverValor(j);
  if (previsto) extra.push(chip('En 7 d', porcentaje(previsto.pct, 0), `Se espera que en 7 días valga ${euros(previsto.valor * (1 + previsto.pct / 100))}: lo normal es entre ${corto(previsto.valor * (1 + previsto.bajo / 100))} y ${corto(previsto.valor * (1 + previsto.alto / 100))}`, { cambio: previsto.pct }));
  if (j.clausesRanking != null) extra.push(chip('Robos', 'n.º ' + j.clausesRanking, 'Puesto entre los jugadores más robados por cláusula'));
  if (ext?.apercibido) extra.push(chip('Apercibido', null, 'Una amarilla más y se pierde un partido', { clase: 'aviso' }));
  if (vivos) {
    const r = racha(serie);
    if (Math.abs(r) >= 3) extra.push(chip(r > 0 ? 'Sube' : 'Baja', Math.abs(r) + ' d seguidos', `${Math.abs(r)} días seguidos ${r > 0 ? 'subiendo' : 'bajando'} de valor`, { cambio: r }));
    const m = ritmo(serie);
    if (m) extra.push(chip(m === 'acelera' ? 'Acelera' : 'Se frena', null, `La subida de hoy es ${m === 'acelera' ? 'bastante mayor' : 'menos de la mitad'} que la media de los tres días anteriores`));
    for (const d of [7, 30]) {
      const x = cambioEn(serie, d);
      if (x) extra.push(chip(`Últimos ${d} d`, porcentaje(x.pct), `Cambio en ${d} días: ${conSigno(x.cambio)}`, { cambio: x.cambio }));
    }
    const ra = rango(serie, valor, j.rango);
    if (ra?.desdeMax <= -20) extra.push(chip('Desde su máximo', porcentaje(ra.desdeMax, 0), 'Máximo: ' + euros(ra.max)));
    else if (ra?.posicion >= 92) extra.push(chip('En máximos', null, `Cerca de su máximo (${euros(ra.max)})`));
  }
  return { principales: c, extra, variacion: variacionHoy(id, valor, ext) };
}

function pintarChip(c) {
  return h('span.mst-chip' + (c.clase ? '.mst-' + c.clase : ''), { title: c.titulo },
    c.icono && icono[c.icono](11),
    c.punto && h('i.mst-punto.mst-p-' + c.punto, { 'aria-hidden': 'true' }),
    c.cambio != null && flecha(c.cambio),
    c.texto, c.valor && [' ', h('b', {}, c.valor)],
    c.desde && h('span.mst-desde.mst-' + (c.desde > 0 ? 'pos' : 'neg'), {}, flecha(c.desde), h('span.mst-pct', {}, porcentaje(Math.abs(c.desde), 0).replace('+', ''))));
}

/**
 * Pone un nodo nuestro en `padre`, solo si algo ha cambiado: evita parpadeos.
 * `donde`: 'append', 'prepend' o una función que lo coloca (siempre en `padre`).
 */
export function colocar(padre, tipo, firma, crear, donde = 'append') {
  const previo = [...padre.children].find((e) => e.dataset?.mst === tipo);
  if (previo?.dataset.mstFirma === firma) return previo;
  const nuevo = firma ? crear() : null;
  if (nuevo) {
    nuestro(nuevo, tipo).dataset.mstFirma = firma;
    if (previo) previo.replaceWith(nuevo);
    else if (typeof donde === 'function') donde(nuevo);
    else padre[donde](nuevo);
  } else previo?.remove();
  return nuevo;
}

/** ¿Es de algún mánager? Lo dice la fila; si no, lo último que se sabe de él. */
function tieneDueno(fila, j) {
  const dato = fila.closest('[data-owner]')?.getAttribute('data-owner')
    ?? fila.querySelector('.btn-sale[data-id_owner], .btn-bid[data-id_owner]')?.getAttribute('data-id_owner');
  if (dato != null) return !['', '0'].includes(dato.trim());
  return estado.yo.plantilla.includes(j.id) || j.dueno !== null;
}

/**
 * Dónde van los indicadores: con el texto o, en pantallas estrechas, debajo y a
 * lo ancho. Al girar el móvil cambian de sitio: fuera los del otro.
 */
function sitioDeIndicadores(texto, ancho) {
  const [sitio, otro] = estrecha()?.matches ? [ancho, texto] : [texto, ancho];
  if (otro !== sitio) colocar(otro, 'indicadores', '');
  return sitio;
}

export function pintarJugador(fila, mercado, planificar) {
  const leida = leerFila(fila);
  if (!leida) return;
  const { id, j } = leida;
  // "Alinear a...": Mister pone el partido al lado y en el móvil queda menos sitio.
  const apretada = !!estrecha()?.matches && [...fila.children].some((e) => e.matches('.next-match'));
  const { principales, extra, variacion } = indicadores(leida, mercado, tieneDueno(fila, j), apretada);

  const elValor = fila.querySelector(SEL.valor);
  if (elValor) {
    colocar(elValor, 'variacion', variacion ? `${variacion.cambio}` : '', () =>
      h('span.mst-var' + (variacion.cambio > 0 ? '.mst-pos' : variacion.cambio < 0 ? '.mst-neg' : ''), { title: `Cambio de valor de hoy: ${conSigno(variacion.cambio)} (${porcentaje(variacion.pct)})` },
        ...(variacion.cambio ? [flecha(variacion.cambio), corto(Math.abs(variacion.cambio)), h('span.mst-pct', {}, `(${porcentaje(variacion.pct)})`)] : ['sin cambios'])));
  }

  const abierta = ajustes.verTodos || abiertas.has(id);
  // Con tu compra tampoco caben más en una línea; el rival ya lo dice el escudo de Mister.
  const pocos = apretada || estado.yo.plantilla.includes(id);
  const n = pocos ? Math.min(3, CONFIG.indicadoresVisibles) : CONFIG.indicadoresVisibles;
  const todos = [...principales, ...extra];
  const visibles = abierta ? todos : principales.length > 1 ? principales.slice(0, n) : todos.slice(0, 2);
  const ocultos = principales.length + extra.length - visibles.length;
  // Los contadores de tiempo cambian cada minuto: no cuentan para repintar.
  const firma = visibles.length || ocultos
    ? JSON.stringify([id, abierta, ocultos, esFavorito(id), visibles.map((c) => [c.texto, c.reloj && c.valor ? c.valor.replace(/\d+ min/, '') : c.valor, c.titulo.replace(/ \(leída.*/, ''), c.clase])])
    : '';
  colocar(sitioDeIndicadores(fila.querySelector('.info') || fila, fila), 'indicadores', firma, () => {
    const pinta = () => pintarJugador(fila, mercado, planificar);
    const favorito = esFavorito(id);
    return h('div.mst-fila', {},
      visibles.map(pintarChip),
      // Juntos: si no caben en la línea, bajan los dos.
      h('span.mst-final', {},
        ocultos > 0 && h('button.mst-chip.mst-mas', { type: 'button', title: 'Ver más indicadores', onclick: sinPropagar(() => { abiertas.add(id); pinta(); }) }, '+' + ocultos),
        abierta && !ajustes.verTodos && h('button.mst-chip.mst-mas', { type: 'button', onclick: sinPropagar(() => { abiertas.delete(id); pinta(); }) }, 'Menos'),
        j.name && h('button.mst-chip.mst-mas.mst-info' + (favorito ? '.mst-favorito' : ''), {
          type: 'button', title: 'Ver detalle', 'aria-label': `Detalle de ${j.name}${favorito ? ', favorito' : ''}`, onclick: sinPropagar(() => abrirFicha(id, planificar)),
        }, favorito ? icono.favorito(13) : icono.info(13))));
  });
}

/* ---- Mánagers (clasificación de la liga) ---- */
function enVentaDe(id) {
  let n = 0;
  let valor = 0;
  document.querySelectorAll(FILA).forEach((li) => {
    if (li.getAttribute('data-owner') !== id) return;
    n++;
    valor += estado.jugadores.get(li.querySelector(SEL.foto)?.getAttribute('data-id_player'))?.value || 0;
  });
  return { n, valor };
}

export function pintarManager(fila) {
  if (fila.closest('.card-transfer')) return;
  const enlace = fila.querySelector(SEL.usuario);
  const id = enlace?.getAttribute('href')?.match(/users\/(\d+)/)?.[1];
  if (!id) return;
  const nombre = [...(fila.querySelector(SEL.nombre)?.childNodes || [])].map((n) => n.textContent).join(' ').trim() || null;
  const valor = leerValorDeEquipo(fila.querySelector(SEL.jugadosUsuario)?.textContent);
  const soyYo = !!fila.querySelector('.name.myself');
  estado.managers.set(id, { ...estado.managers.get(id), id, nombre, ...(valor ? { valor } : {}) });
  if (soyYo) Object.assign(estado.yo, { id, nombre, ...(valor ? { valorEquipo: valor } : {}) });
  const equipo = estado.managers.get(id).valor ?? estado.saldos[id]?.valor ?? null;

  // En la pantalla de saldos Mister ya enseña la puja máxima.
  const c = [];
  if (!fila.querySelector('.max-debt')) {
    const s = soyYo ? { saldo: estado.saldo.actual, pujaMax: miPuja().valor, visto: Date.now() } : estado.saldos[id];
    if (s?.saldo != null) c.push(chip('Saldo', corto(s.saldo), `Saldo: ${euros(s.saldo)} (${haceCuanto(s.visto)})`, { clase: s.saldo < 0 ? 'mal' : '' }));
    if (s?.pujaMax != null) c.push(chip('Puja máx.', corto(s.pujaMax), `Puja máxima: ${euros(s.pujaMax)} (${haceCuanto(s.visto)})`));
    else if (equipo && Number.isFinite(margen())) {
      c.push(chip('Margen', '~' + corto(equipo * margen()), `Estimado: ${decimal(margen() * 100, 0)} % del valor de su equipo, sin contar el saldo. El dato exacto está en Mister, en "Saldo de los rivales"`));
    }
    if (equipo && s?.saldo != null) {
      c.push(chip('VT', corto(equipo + s.saldo), `Valor total del club: ${euros(equipo + s.saldo)}. Son ${euros(equipo)} de equipo ${s.saldo < 0 ? 'menos' : 'más'} ${euros(Math.abs(s.saldo))} de saldo`));
    }
  }
  const v = enVentaDe(id);
  if (v.n) c.push(chip('En venta', plural(v.n, 'jugador', 'jugadores'), `Valor total: ${euros(v.valor)}`));
  colocar(sitioDeIndicadores(fila.querySelector('.info') || enlace, enlace), 'indicadores', c.length ? JSON.stringify(c.map((x) => [x.texto, x.valor])) : '',
    () => h('div.mst-fila', {}, c.map(pintarChip)));
}

/** Pantalla "Saldo de los rivales": lee los saldos que enseña Mister. */
export function leerSaldosDePantalla(guardarSaldo) {
  document.querySelectorAll('a.user').forEach((a) => {
    const puja = a.querySelector('.max-debt');
    const puntos = a.querySelector('.points');
    const id = a.getAttribute('href')?.match(/users\/(\d+)/)?.[1];
    if (!puja || !puntos || !id) return;
    const texto = puntos.textContent.trim();
    let saldo = leerEuros(texto) ?? (/^[-−]?\d+$/.test(texto) ? Math.abs(parseInt(texto.replace('−', '-'), 10)) : null);
    if (saldo != null && (/^[-−€\s]*[-−]/.test(texto) || puntos.classList.contains('fg--bad'))) saldo = -saldo;
    guardarSaldo(id, { nombre: a.querySelector('.name')?.textContent.trim(), saldo, pujaMax: leerEuros(puja.textContent) });
  });
}
