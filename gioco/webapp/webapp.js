// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// SETTEH come app, con la sua icona. Le impostazioni sono in due file, che index.html sceglie in base al dispositivo:
// manifest.json per telefoni e tablet (tutto schermo, orizzontale), manifest-pc.json per il PC (una finestra senza barre).
export const isApp = () => ['fullscreen', 'standalone'].some(m => matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true;
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function paintInstall() {
  document.querySelectorAll('[data-act=install]').forEach(b => { b.hidden = isApp(); });
}

// iPhone e iPad sono gli unici a non permettere a un sito di installarsi: lì servono i passaggi a mano
const APPLE_STEPS = `<h2>Installa SETTEH</h2>
  <ol class="steps"><li>Tocca <b>Condividi</b>, il quadrato con la freccia in su.</li>
  <li>Scegli <b>Aggiungi alla schermata Home</b>.</li><li>Conferma con <b>Aggiungi</b>.</li></ol>
  <p>Poi apri il gioco dalla nuova icona, tenendo il telefono in orizzontale. La prima volta dovrai accedere di nuovo.</p>`;

// Il clic apre subito la richiesta di installazione del browser. Il permesso di beforeinstallprompt vale una volta sola:
// se è già stato usato si passa a navigator.install, nei browser che ce l'hanno.
export async function install(showSteps, toast) {
  const prompt = window.installPrompt;
  window.installPrompt = null;
  try {
    if (prompt) return void await prompt.prompt();
    if (navigator.install) return void await navigator.install();
  } catch (e) {
    if (e.name === 'AbortError') return; // ha premuto Annulla
    console.error(e);
  }
  if (isApple) showSteps(APPLE_STEPS);
  else toast('Qui non si può installare. Se SETTEH è già installato, aprilo dalla sua icona; altrimenti usa Chrome o Edge.');
}

addEventListener('appinstalled', () => { window.installPrompt = null; });

// Nel browser del telefono (Android) la partita va a tutto schermo e in orizzontale, senza installare nulla.
// Il browser lo permette solo in risposta a un tocco: vale il primo sul tavolo, o "Avvia la partita".
// Se il giocatore esce dal tutto schermo da sé, non lo si riporta dentro fino alla partita dopo.
const canFill = window.phone && !isApp() && !isApple && !!document.documentElement.requestFullscreen;
let playing = false;
let refused = false;

export function atTable(on) {
  if (on === playing) return;
  playing = on;
  if (on) return;
  if (canFill && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  refused = false;
}

if (canFill) {
  document.querySelector('.rotate p').textContent = 'Tocca lo schermo: il tavolo si gira da solo. Se non succede, togli il blocco della rotazione.';
  addEventListener('click', async e => {
    if (refused || document.fullscreenElement || e.target.closest('[data-act=askQuit], [data-act=quit]')) return;
    if (!playing && !e.target.closest('#startBtn')) return;
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation.lock('landscape');
    } catch { /* il browser non lo permette: si gioca come prima */ }
  }, true);
  addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && playing) refused = true; });
}
