/** Pantallas de mentira con las mismas clases y atributos que lee MisterTools. */
const D = await (await fetch('/demo/inicial.json')).json();
window._FG_user = { balance: D.balance };
/** Como el $.ajax de la web: por XMLHttpRequest. */
const serializar = (d, pre) => Object.entries(d || {}).map(([k, v]) => { const n = pre ? `${pre}[${k}]` : k; return v && typeof v === 'object' ? serializar(v, n) : encodeURIComponent(n) + '=' + encodeURIComponent(v); }).join('&');
window.$ = { ajax({ url, type, data, success, error }) {
  const x = new XMLHttpRequest();
  x.open(type, url);
  x.setRequestHeader('content-type', 'application/x-www-form-urlencoded');
  x.onload = () => (x.status < 400 ? success(JSON.parse(x.responseText)) : error(x));
  x.onerror = () => error(x);
  x.send(serializar(data));
} };

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const eur = (n) => new Intl.NumberFormat('es-ES', { useGrouping: 'always' }).format(n);
const POS = ['', 'POR', 'DF', 'MC', 'DL'];
const jug = (id) => D.jugadores.find((j) => j.id === id);
const man = (id) => D.managers.find((m) => m.id === id);
const escudo = (id) => `<img class="team-logo" alt="" src="/teams/${id}.png">`;
const fila = (j, boton = '') => `<div class="player-row"><a class="player" href="/players/${j.id}/${j.slug}"><div class="player-avatar" data-id_player="${j.id}"></div>
  <div class="info"><div class="name">${esc(j.name)}</div><div class="underName">€ ${eur(j.value)}</div>
  <div class="streak-rival"><span class="player-position" data-position="${j.position}">${POS[j.position]}</span> ${escudo(j.id_team)}</div></div></a><div class="player-btns">${boton}</div></div>`;

const pantallas = {
  feed: () => D.feed.map((m) => `<div class="card-wrapper"><div class="head"><span class="date">${m.date}</span></div><div class="card card-transfer"><ul><li>
    <div class="player-avatar" data-id_player="${m.jugador.id}"></div><div class="title"><strong>${esc(m.jugador.name)}</strong> cambia de <em>${esc(m.deNombre)}</em> a <em>${esc(m.aNombre)}</em>${m.clausula ? ' mediante pago de cláusula' : ''}</div>
    <div class="flow">${m.de ? `<a class="user" href="/users/${m.de}/x">●</a>` : ''} → ${m.a ? `<a class="user" href="/users/${m.a}/x">●</a>` : ''}<span class="price">€ ${eur(m.price)}</span></div></li></ul></div></div>`).join(''),
  market: () => `<h1>Mercado</h1><ul class="player-list">${D.jugadores.filter((j) => j.market.id).map((j, i) => `<li data-price="${j.market.price + (i % 3 ? 0 : 400000)}" data-owner="${j.owner || ''}" data-ends="${D.ahora + 1500 + i * 7000}">
    <small>${j.owner ? esc(man(j.owner).name) : 'Libre'}</small>${fila(j, '<button class="btn">Pujar</button>')}</li>`).join('')}</ul>`,
  team: () => {
    const mios = D.jugadores.filter((j) => j.owner === D.yo);
    const p = (n, k) => mios.filter((j) => j.position === n).sort((a, b) => b.avg - a.avg).slice(0, k);
    const once = [p(4, 3), p(3, 4), p(2, 3), p(1, 1)];
    return `<div><div class="lineup lineup-starting">${once.map((l) => `<div class="fila">${l.map((j, i) => `<button class="lineup-player" data-id_player="${j.id}" data-position="${j.position}" data-slot="${i}"><i></i>${escudo(j.id_team)}<span class="name">${esc(j.name)}</span>${j.id === '1015' ? '<b class="captain-badge">C</b>' : ''}</button>`).join('')}</div>`).join('')}</div></div>
    <h1>Mi equipo</h1><ul class="player-list">${mios.map((j) => `<li>${fila(j, `<button class="btn btn-sale${j.market.id ? ' btn--accent' : ''}" data-id_player="${j.id}" data-id_owner="${D.yo}">${j.market.id ? 'En venta' : 'Gestionar'}</button>`)}</li>`).join('')}</ul>`;
  },
  standings: () => {
    $.ajax({ url: 'ajax/sw/standings', type: 'POST', success() {}, error() {} });
    return `<h1>Clasificación</h1><ul class="player-list">${D.managers.map((m) => `<li><div class="player-row"><a class="btn-sw-link user" href="/users/${m.id}/x"><div class="info"><div class="name${m.id === D.yo ? ' myself' : ''}">${esc(m.name)}</div><div class="played">${m.jugadores} jugadores · € ${eur(m.value)}</div></div><div class="points">${m.points}</div></a></div></li>`).join('')}</ul>
      <div class="card sw-progression"><h1>Evolución</h1><div class="progression-chart"></div></div>`;
  },
  balances: () => `<h1>Saldo de los rivales</h1><ul class="player-list">${D.managers.map((m) => `<li><a class="user" href="/users/${m.id}/x"><div class="name">${esc(m.name)}</div><span class="points${m.balance < 0 ? ' fg--bad' : ''}">${m.balance < 0 ? '-' : ''}${eur(Math.abs(m.balance))}</span> <span class="max-debt">Deuda máx. ${eur(m.maxDebt)}</span></a></li>`).join('')}</ul>`,
  players: (id) => {
    const j = jug(id);
    $.ajax({ url: 'ajax/player-community-info', type: 'POST', data: { id_player: id }, success() {}, error() {} });
    return `<button class="btn go-back">‹</button><h1>${esc(j.name)}</h1><div class="card">Puntos ${j.points} Media ${String(j.avg).replace('.', ',')} Valor ${eur(j.value)} Cláusula ${eur(j.clause.value)}</div>
      ${j.owner ? `<div class="card">De ${esc(man(j.owner).name)}, fichado el 1 ago por ${eur(j.clause.floor)}</div>` : ''}`;
  },
  users: (id) => `<button class="btn go-back">‹</button><h1>${esc(man(id).name)}</h1><div class="card panel-stats"><div class="section-title">Estadísticas</div>${man(id).points} puntos</div>
    <ul class="player-list">${D.jugadores.filter((j) => j.owner === id).map((j) => `<li>${fila(j)}</li>`).join('')}</ul>`,
};

function pintar() {
  const [, k, id] = location.pathname.split('/');
  document.getElementById('pantalla').innerHTML = (pantallas[k] || pantallas.team)(id);
}
document.addEventListener('click', (e) => {
  if (e.target.closest('.go-back')) return history.back();
  const a = e.target.closest('a[href^="/"]');
  if (!a || e.defaultPrevented) return;
  e.preventDefault();
  history.pushState(null, '', a.getAttribute('href'));
  pintar();
});
window.addEventListener('popstate', pintar);
if (new URLSearchParams(location.search).has('oscuro')) document.documentElement.classList.add('oscuro');
pintar();
// Lo que hace el marcador:
const s = document.createElement('script');
s.src = '/demo/mistertools.js';
document.body.append(s);
