/** Pantallas de mentira con las mismas clases y atributos que lee MisterTools. */
import { POS, esc, escudo, eur, fila, mercado } from './piezas.js';

const D = await (await fetch('/demo/inicial.json')).json();
window._FG_user = { balance: D.balance };
/** Como el $.ajax de la web: por XMLHttpRequest. */
const serializar = (d, pre) => Object.entries(d || {}).map(([k, v]) => { const n = pre ? `${pre}[${k}]` : k; return v && typeof v === 'object' ? serializar(v, n) : encodeURIComponent(n) + '=' + encodeURIComponent(v); }).join('&');
window.$ = { ajax({ url, type, data, dataType, headers, success, error }) {
  const x = new XMLHttpRequest();
  x.open(type, url);
  x.setRequestHeader('content-type', 'application/x-www-form-urlencoded');
  Object.entries(headers || {}).forEach(([k, v]) => x.setRequestHeader(k, v));
  x.onload = () => (x.status < 400 ? success(dataType === 'html' ? x.responseText : JSON.parse(x.responseText)) : error(x));
  x.onerror = () => error(x);
  x.send(serializar(data));
} };

const jug = (id) => D.jugadores.find((j) => j.id === id);
const man = (id) => D.managers.find((m) => m.id === id);

/** Panel «Ofertas recibidas», con la estructura de la plantilla de Mister: #market/offers-received */
const ofertas = () => `<h1>Ofertas recibidas</h1><ul class="wrapper wrapper--spaced sw-market-offers">${D.jugadores.filter((j) => j.owner === D.yo && j.value > 1e6).slice(0, 6).map((j, i) => `<li class="offer-wrapper player-list player-list--primary">
  ${fila(j, `<button class="btn btn--secondary btn--md btn-resale" data-id_player="${j.id}">↻</button>`)}
  <ul class="player-offers"><li data-id-offer="${i}"><div class="user">●</div><div class="info"><div class="user-name"><strong>Mister</strong>, 3 h</div>
    <div class="offer"><div class="offer-amount"><div class="amount green">${eur(j.value * [0.98, 1.04, 0.955, 1.01, 1.05, 0.99][i])}</div></div><div class="offer-btns"><button class="btn btn-decline btn--md btn--secondary">✕</button> <button class="btn btn--secondary btn--md">✓</button></div></div></div></li></ul></li>`).join('')}</ul>`;

const pantallas = {
  feed: () => D.feed.map((m) => `<div class="card-wrapper"><div class="head"><span class="date">${m.date}</span></div><div class="card card-transfer"><ul><li>
    <div class="title"><strong>${esc(m.jugador.name)}</strong> cambia de <em>${esc(m.deNombre)}</em> a <em>${esc(m.aNombre)}</em>${m.clausula ? ' mediante pago de cláusula' : ''}</div>
    <div class="player-row"><a class="btn-sw-link player"><div class="player-avatar" data-id_player="${m.jugador.id}"></div></a><div class="flow">${m.de ? `<a class="btn-sw-link user" href="/users/${m.de}/x">●</a>` : ''} → ${m.a ? `<a class="btn-sw-link user" href="/users/${m.a}/x">●</a>` : ''}<span class="price">${eur(m.price)}</span></div></div></li></ul></div></div>`).join(''),
  market: (panel) => (panel ? ofertas() : mercado(D)),
  team: () => {
    const mios = D.jugadores.filter((j) => j.owner === D.yo);
    const p = (n, k) => mios.filter((j) => j.position === n).sort((a, b) => b.avg - a.avg).slice(0, k);
    const once = [p(4, 3), p(3, 4), p(2, 3), p(1, 1)];
    return `<div><div class="lineup lineup-starting">${once.map((l) => `<div class="fila">${l.map((j, i) => `<button class="lineup-player" data-id_player="${j.id}" data-position="${j.position}" data-slot="${i}"><i></i>${escudo(j.id_team)}<span class="name">${esc(j.name)}</span>${j.id === '1015' ? '<b class="captain-badge">C</b>' : ''}</button>`).join('')}</div>`).join('')}</div></div>
    <h1>Mi equipo</h1><ul class="player-list">${mios.map((j) => `<li>${fila(j, `<button class="btn btn-sale${j.market.id ? ' btn--accent' : ''}" data-id_player="${j.id}" data-id_owner="${D.yo}">${j.market.id ? 'En venta' : 'Gestionar'}</button>`)}</li>`).join('')}</ul>`;
  },
  standings: () => {
    $.ajax({ url: 'ajax/sw/standings', type: 'POST', success() {}, error() {} });
    const lista = (l, jugados) => `<ul class="player-list">${l.map((m, i) => `<li><div class="player-row"><a class="btn-sw-link user" href="/users/${m.id}/x"><div class="position">${i + 1}</div><div class="user-avatar"></div>
      <div class="info"><div class="name${m.id === D.yo ? ' myself' : ''}">${esc(m.name)}</div><div class="played">${jugados(m)}</div></div><div class="points">${eur(m.points)} <span>Pts</span>${i ? `<div class="diff">${m.points - l[0].points}</div>` : ''}</div></a></div></li>`).join('')}</ul>`;
    // En la web son dos pestañas de la misma página. En "Jornada" el importe es el del once, no el del equipo.
    const jornada = D.managers.map((m) => ({ ...m, points: m.points % 53, once: D.jugadores.filter((j) => j.owner === m.id).slice(0, 11) })).sort((a, b) => b.points - a.points);
    return `<h1>General</h1><div class="panel-total">${lista(D.managers, (m) => `${m.jugadores} jugadores · € ${eur(m.value)}`)}</div>
      <h1>Jornada</h1><div class="panel-gameweek">${lista(jornada, (m) => `${m.once.length} / 11 Jugadores · € ${eur(m.once.reduce((a, j) => a + j.value, 0))}`)}</div>
      <div class="card sw-progression"><h1>Evolución</h1><div class="progression-chart"></div></div>`;
  },
  balances: () => `<h1>Saldo de los rivales</h1><ul class="player-list">${D.managers.map((m) => `<li><a class="user" href="/users/${m.id}/x"><div class="name">${esc(m.name)}</div><span class="points${m.balance < 0 ? ' fg--bad' : ''}">${m.balance < 0 ? '-' : ''}${eur(Math.abs(m.balance))}</span> <span class="max-debt">Deuda máx. ${eur(m.maxDebt)}</span></a></li>`).join('')}</ul>`,
  players: (id) => {
    const j = jug(id);
    $.ajax({ url: 'ajax/player-community-info', type: 'POST', data: { id_player: id }, success() {}, error() {} });
    // Si está libre, el bloque de su dueño está vacío; si nunca ha cambiado de dueño, no dice por cuánto.
    return `<div class="cabecera"><button class="btn go-back">‹</button><button class="btn btn--secondary btn--md btn-favorite" data-id="${j.id}" data-action="${j.fav ? 'remove' : 'add'}" data-type="player" aria-label="Favorito">${j.fav ? '★' : '☆'}</button></div>
      <h1>${esc(j.name)}</h1><div class="player-stats-wrapper">Puntos ${j.points} · Media ${String(j.avg).replace('.', ',')} · Valor ${eur(j.value)}</div>
      <div class="wrapper wrapper--spaced sw-profile"><div class="player-notices">${j.owner ? `<div class="box box--spaced">De ${esc(man(j.owner).name)}${j.id % 23 ? `, fichado el 1 ago por ${eur(j.clause.floor)}` : ''}</div>` : ''}</div>
        <div class="box">${j.owner ? `Cláusula ${eur(j.clause.value)}` : 'Sin dueño'}</div></div>`;
  },
  users: (id) => `<button class="btn go-back">‹</button><h1>${esc(man(id).name)}</h1><div class="card panel-stats"><div class="section-title">Estadísticas</div>${man(id).points} puntos</div>
    <ul class="player-list">${D.jugadores.filter((j) => j.owner === id).map((j) => `<li>${fila(j)}</li>`).join('')}</ul>`,
};

function pintar() {
  const [, k, id] = location.pathname.split('/');
  document.getElementById('pantalla').innerHTML = (pantallas[k] || pantallas.team)(id);
}
/** Las fichas y los perfiles se abren encima, con #players/9/x. */
function pintarHoja() {
  const [k, id] = location.hash.slice(1).split('/');
  document.querySelector('.sw').classList.toggle('show', !!id);
  document.querySelector('.sw-content').innerHTML = id ? pantallas[k](id) : '';
}
document.addEventListener('click', (e) => {
  if (e.target.closest('.go-back')) return history.back();
  const estrella = e.target.closest('.btn-favorite');
  if (estrella) {
    return $.ajax({ url: 'ajax/favorite', type: 'POST', data: { ...estrella.dataset }, error() {}, success({ action }) {
      jug(estrella.dataset.id).fav = action === 'add';
      estrella.dataset.action = action === 'add' ? 'remove' : 'add';
      estrella.textContent = action === 'add' ? '★' : '☆';
    } });
  }
  const a = e.target.closest('a[href^="/"]');
  if (!a || e.defaultPrevented) return;
  e.preventDefault();
  const ruta = a.getAttribute('href');
  if (/^\/(players|users)\//.test(ruta)) { location.hash = ruta.slice(1); return; }
  history.pushState(null, '', ruta);
  pintar();
});
window.addEventListener('popstate', pintar);
window.addEventListener('hashchange', pintarHoja);
if (new URLSearchParams(location.search).has('oscuro')) document.documentElement.classList.add('oscuro');
pintar();
pintarHoja();
// Lo que hace el marcador:
const s = document.createElement('script');
s.src = '/demo/mistertools.js';
document.body.append(s);
