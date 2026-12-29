// ==UserScript==
// @name         MisterTools
// @description  Carga MisterTools al abrir Mister, sin tocar el marcador. Solo lee.
// @version      1.0.0
// @match        https://mister.mundodeportivo.com/*
// @run-at       document-end
// @noframes
// @grant        none
// ==/UserScript==

/* Hace lo mismo que el marcador: carga siempre la última versión publicada, así que este archivo no hay que actualizarlo. */
(() => {
  // Sin la sesión iniciada no hay nada que leer: Mister solo pone los datos del usuario al entrar.
  if (![...document.scripts].some((s) => !s.src && s.textContent.includes('_FG_user'))) return;
  const s = document.createElement('script');
  s.src = 'https://eduardmister.github.io/mtools2/mistertools.min.js';
  document.body.append(s);
})();
