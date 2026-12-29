// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Fa aprire il gioco senza rete, con i file salvati da gioco/webapp/offline.js. Si attiva solo su chi li ha scaricati.
// Con la rete non cambia nulla: si usa sempre il sito, e la copia serve solo se non risponde.
const FONTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const PATIENCE = 4000; // con una rete che non risponde si passa alla copia
const adrift = new Set(); // le schede aperte dalla copia: usano solo quella, per non mescolare due versioni

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const kept = async request => await caches.match(request) ?? caches.match(request, { ignoreSearch: true });

async function openPage(e) {
  const copy = await caches.match('./index.html');
  if (!copy) return fetch(e.request);
  const slow = new Promise((_, no) => setTimeout(no, PATIENCE, new Error('rete troppo lenta')));
  try {
    const page = await Promise.race([fetch(e.request), slow]);
    if (page.status < 500) return page;
  } catch { /* senza rete */ }
  adrift.add(e.resultingClientId);
  return copy;
}

async function openFile(e) {
  if (adrift.has(e.clientId)) return await kept(e.request) ?? fetch(e.request);
  try { return await fetch(e.request); } catch (problem) {
    const copy = await kept(e.request);
    if (copy) return copy;
    throw problem;
  }
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || e.request.headers.has('range')) return;
  if (url.origin !== location.origin && !FONTS.includes(url.hostname)) return;
  if (url.searchParams.has('rete') || url.pathname.includes('/music/')) return; // la prova della rete e la musica passano sempre dal sito
  e.respondWith(e.request.mode === 'navigate' ? openPage(e) : openFile(e));
});
