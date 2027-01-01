// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Giocare senza rete, contro i bot. Sul dispositivo si salva solo il minimo: il programma, i caratteri e le carte
// dell'aspetto scelto. Restano fuori la musica, gli altri aspetti e le novità delle versioni.
// I file li ripesca sw.js. Può giocare chi è già entrato con la rete da questo dispositivo ed era approvato.
import { ACTION_CARDS, MARKET_CARDS } from '../motore/cards.js';
import { FIGURES } from '../personaggi/roster.js';

const KEY = 'setteh.offline'; // { name, version, deck }
const BOX = 'setteh-offline-';
const page = document.baseURI.split(/[?#]/)[0];
const version = document.getElementById('version').textContent;
const possible = 'serviceWorker' in navigator && 'caches' in window;

const recall = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
let mine = recall();
let working = null;

export const canSave = () => possible;
export const identity = () => mine;
export const isSaved = deck => mine?.version === version && mine.deck === deck;
export const isSaving = () => !!working;

const write = value => { mine = value; localStorage.setItem(KEY, JSON.stringify(value)); };
export function rename(name) { if (mine) write({ ...mine, name }); }

const cssImages = (css, base) => [...css.matchAll(/url\(["']?([^)"']+)["']?\)/g)].map(m => m[1]).filter(u => !u.startsWith('data:') && !u.startsWith('#')).map(u => new URL(u, base).href);
// Dei caratteri bastano le lettere latine.
const latin = css => css.split('/* ').filter(part => part.startsWith('latin */')).flatMap(part => cssImages(part, page));

async function store(box, url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  await box.put(url, res.clone());
  return res;
}

async function download(deck) {
  const name = `${BOX}${version}-${deck}`;
  const box = await caches.open(name);
  const index = await (await store(box, new URL('index.html', page).href)).text();
  if (!index.includes(`id="version">${version}<`)) throw new Error('È uscita una versione nuova: ricarica la pagina.');
  const { imports } = JSON.parse(document.querySelector('script[type=importmap]').textContent);
  const sheets = [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.href);
  const extra = (await Promise.all(sheets.map(async url => {
    const css = await (await store(box, url)).text();
    return url.startsWith('https://fonts.googleapis.com') ? latin(css) : cssImages(css, url);
  }))).flat();
  const folder = deck === 'gioco' ? '' : `${deck}/`;
  const files = new Set([
    ...Object.values(imports), document.querySelector('script[type=module][src]').src, document.querySelector('link[rel=icon]').href,
    ...[...ACTION_CARDS, ...MARKET_CARDS].map(c => `gioco/carte/${folder}${c.key}.webp?v=${version}`),
    ...(deck === 'originali2' ? ACTION_CARDS.map(c => `gioco/carte/inchiostro/${c.key}.webp?v=${version}`) : []), // in mano ha i disegni a inchiostro
    ...FIGURES.map(id => `gioco/carte/personaggi/${id}.webp?v=${version}`),
    'testi/LICENSE', 'testi/PREMESSA', 'testi/RINGRAZIAMENTI', ...extra.filter(u => deck === 'originali2' || !u.includes('/originali2/')), // i retri servono solo al Prototipo 2
  ].map(u => new URL(u, page).href));
  const list = [...files];
  await Promise.all(Array.from({ length: 6 }, async () => { while (list.length) await store(box, list.pop()); }));
  for (const old of await caches.keys()) if (old.startsWith(BOX) && old !== name) await caches.delete(old);
}

// Scarica i file, o li aggiorna. Se qualcosa va storto resta valida la copia di prima.
export function saveOffline(name, deck) {
  if (!possible) return Promise.reject(new Error('Questo browser non permette di giocare offline.'));
  return working ??= (async () => {
    try {
      const had = isSaved(deck);
      if (!had) await download(deck).catch(async e => { await caches.delete(`${BOX}${version}-${deck}`); throw e; });
      await navigator.serviceWorker.register(new URL('sw.js', page).href);
      await navigator.serviceWorker.ready;
      navigator.storage?.persist?.().catch(() => {}); // che il telefono non li cancelli per fare spazio
      write({ name, version, deck });
      return !had;
    } finally { working = null; }
  })();
}

// Chi si scollega, o non è più approvato, da questo dispositivo non gioca più nemmeno senza rete.
export async function forgetOffline() {
  mine = null;
  localStorage.removeItem(KEY);
  if (!possible) return;
  for (const name of await caches.keys()) if (name.startsWith(BOX)) await caches.delete(name);
  for (const r of await navigator.serviceWorker.getRegistrations()) if (r.active?.scriptURL.endsWith('/sw.js')) await r.unregister();
}

// Il telefono può essere collegato a un wifi che non porta da nessuna parte: si prova a leggere davvero un file del sito.
export async function reachable() {
  if (!navigator.onLine) return false;
  try {
    const res = await fetch(new URL(`version/elenco.json?rete=${Date.now()}`, page), { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    return Array.isArray(await res.json());
  } catch { return false; }
}
