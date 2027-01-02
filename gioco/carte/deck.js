// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Quali carte vedere: quelle del gioco, le originali per intero (le prime o le nuove da stampare) o i disegni a inchiostro. Lo sceglie ognuno sul proprio dispositivo.
// Cambia solo lo stile (html[data-cards]); all'apertura lo imposta già lo script in index.html.
const DECKS = { gioco: 'Inchiostro 1', inchiostro: 'Inchiostro 2', originali: 'Prototipo 1', originali2: 'Prototipo 2' };
const look = document.documentElement.dataset;
let chosen = Object.hasOwn(DECKS, look.cards) ? look.cards : 'gioco'; // con cui si gioca: si sceglie nelle Opzioni
let browsed = null; // quello che si sta guardando in Tutte le carte: non tocca la scelta, si parte da lei
let browsing = false;
export const deck = () => chosen;
export const browsedDeck = () => browsed;
const paint = () => { look.cards = browsing ? browsed ?? chosen : chosen; paintDeck(); };

export function setDeck(id) {
  if (!Object.hasOwn(DECKS, id)) return;
  chosen = id;
  try { localStorage.setItem('setteh.cards', id); } catch { /* senza memoria vale solo per questa visita */ }
  paint();
}
export const swapDeck = () => { const all = Object.keys(DECKS); setDeck(all[(all.indexOf(deck()) + 1) % all.length]); };
export function browseDeck(id) { browsed = Object.hasOwn(DECKS, id) ? id : null; paint(); }
// Entrando in Tutte le carte si vede l'aspetto guardato lì, uscendo torna quello con cui si gioca.
export function inGallery(yes) { if (browsing !== yes) { browsing = yes; paint(); } }

export function paintDeck() {
  document.querySelectorAll('.deck-pick').forEach(el => {
    const here = !!el.closest('#gallery');
    el.innerHTML = `<span>Aspetto delle carte</span>${Object.entries(DECKS).map(([id, name]) =>
      `<button type="button" class="holds" data-act="${here ? 'browseDeck' : 'deck'}" data-deck="${id}" aria-pressed="${id === (here ? browsed ?? chosen : chosen)}">${name}</button>`).join('')}`;
  });
}

// I disegni di una carta: il ritaglio usato dal gioco, le due originali e quello a inchiostro. Il browser scarica solo quello che mostra.
const file = path => `url('${new URL(`./${path}.webp${new URL(import.meta.url).search}`, import.meta.url)}')`;
export const art = k => `--art:${file(k)};--orig:${file(`originali/${k}`)};--orig2:${file(`originali2/${k}`)};--ink-art:${file(`inchiostro/${k}`)}`;
