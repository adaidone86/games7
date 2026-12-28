// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Il gioco parte solo a casa sua. Copiato altrove, o chiuso nella cornice di un altro sito, mostra il link all'originale.
// app.js lo importa per primo: qui l'errore ferma tutto il resto prima che parta.
// Se il gioco cambia indirizzo va aggiunto a HOSTS, altrimenti non si apre più.
export const HOME = 'https://adaidone86.github.io/games7/';
const HOSTS = [new URL(HOME).hostname, 'localhost', '127.0.0.1'];

export const isHome = (hostname, framed = false) => HOSTS.includes(hostname) && !framed;

// La cornice di un altro sito non si lascia leggere: l'errore vuol dire che non siamo a casa.
function framedElsewhere() {
  if (window.top === window) return false;
  try { return window.top.location.hostname !== location.hostname; } catch { return true; }
}

if (globalThis.document && !isHome(location.hostname, framedElsewhere())) {
  document.title = 'SETTEH™: copia non autorizzata';
  document.body.innerHTML = `<main class="screen front gate" style="display:grid;place-content:center;justify-items:center;min-height:100vh;padding:24px;box-sizing:border-box;text-align:center">
    <header class="masthead"><h1>SETTEH<sup>™</sup></h1></header>
    <div class="sheet" style="max-width:460px;box-sizing:border-box">
      <h2>Questa è una copia non autorizzata</h2>
      <p>Il gioco originale è di Giuseppe e Antonino Daidone e si gioca solo qui:</p>
      <p><a class="btn primary" style="display:inline-block;text-decoration:none" href="${HOME}" target="_top">Apri SETTEH™</a></p>
      <p class="muted">© 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati.</p>
    </div></main>`;
  throw new Error(`SETTEH™ si gioca solo su ${HOME}`);
}
