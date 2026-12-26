// Quali carte vedere: quelle disegnate dal gioco o le originali per intero. Lo sceglie ognuno sul proprio dispositivo.
// Cambia solo lo stile (html[data-cards]); all'apertura lo imposta già lo script in index.html.
const DECKS = { gioco: 'Del gioco', originali: 'Originali' };
export const deck = () => (document.documentElement.dataset.cards === 'originali' ? 'originali' : 'gioco');

export function setDeck(id) {
  if (!Object.hasOwn(DECKS, id)) return;
  document.documentElement.dataset.cards = id;
  try { localStorage.setItem('setteh.cards', id); } catch { /* senza memoria vale solo per questa visita */ }
  paintDeck();
}
export const swapDeck = () => setDeck(deck() === 'gioco' ? 'originali' : 'gioco');

export function paintDeck() {
  document.querySelectorAll('.deck-pick').forEach(el => {
    el.innerHTML = `<span>Aspetto delle carte</span>${Object.entries(DECKS).map(([id, name]) =>
      `<button type="button" class="holds" data-act="deck" data-deck="${id}" aria-pressed="${id === deck()}">${name}</button>`).join('')}`;
  });
}

// I disegni di una carta: il ritaglio usato dal gioco e l'originale. Il browser scarica solo quello che mostra.
const file = path => `url('${new URL(`./${path}.webp${new URL(import.meta.url).search}`, import.meta.url)}')`;
export const art = k => `--art:${file(k)};--orig:${file(`originali/${k}`)}`;
