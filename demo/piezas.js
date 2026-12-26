/** Trozos de pantalla que usan la réplica y su servidor. */
export const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const eur = (n) => new Intl.NumberFormat('es-ES', { useGrouping: 'always' }).format(n);
export const POS = ['', 'POR', 'DF', 'MC', 'DL'];
export const escudo = (id) => `<img class="team-logo" alt="" src="/teams/${id}.png">`;
export const fila = (j, boton = '') => `<div class="player-row"><a class="player" href="/players/${j.id}/${j.slug}"><div class="player-avatar" data-id_player="${j.id}"></div>
  <div class="info"><div class="name">${esc(j.name)}</div><div class="underName">€ ${eur(j.value)}</div>
  <div class="streak-rival"><span class="player-position" data-position="${j.position}">${POS[j.position]}</span> ${escudo(j.id_team)}</div></div></a><div class="player-btns">${boton}</div></div>`;

/** La pantalla «Mercado»: la mitad cierra a las 5:00 de mañana y la otra, a las de pasado. */
export function mercado({ jugadores, managers, ahora, puja }) {
  const cierre = new Date(ahora * 1000);
  cierre.setHours(5, 0, 0, 0);
  const boton = (j) => (j.id === puja?.id ? `<button class="btn btn-popup btn-bid btn--accent" data-popup="bid">${eur(puja.importe)}</button>` : '<button class="btn btn-popup btn-bid btn--secondary" data-popup="bid">Pujar</button>');
  return `<h1>Mercado</h1><ul class="player-list">${jugadores.filter((j) => j.market.id).map((j, i) => `<li data-price="${j.market.price}" data-owner="${j.owner || '0'}" data-ends="${cierre / 1000 + 86400 * (1 + (i % 2))}">
    <small>${j.owner ? esc(managers.find((m) => m.id === j.owner).name) : 'Libre'}</small>${fila(j, boton(j))}</li>`).join('')}</ul>`;
}
