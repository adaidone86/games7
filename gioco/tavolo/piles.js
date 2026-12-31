// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// I mazzi al centro del tavolo: le carte Azione e le leggi del Mercato, ognuno con i suoi scarti
// verso il centro (sul telefono, dove sono in colonna, gli scarti stanno tutti a destra).
// In mezzo stanno le carte giocate in questo turno.
// L'altezza segue il numero vero di carte; toccando gli scarti si vede l'ultima carta in 3D.
import { ACTION_CARDS, MARKET_CARDS } from '../motore/cards.js';

const total = list => list.reduce((n, c) => n + c.copies, 0);
const FULL = { action: total(ACTION_CARDS), market: total(MARKET_CARDS) };
const THICK = 24; // spessore di un mazzo intero
const BASE = 74; // dove poggia

const INK = 'stroke="#17130f" stroke-linejoin="round"';

// Una carta sdraiata vista di sbieco, sopra allo spessore del mazzo.
function stack(kind, n, faceUp) {
  if (!n) return `<path d="M11 32H53L61 ${BASE}H3Z" fill="none" stroke="#a79f8d" stroke-width="2" stroke-dasharray="5 4"/>`;
  const t = 2 + (Math.min(n, FULL[kind]) / FULL[kind]) * THICK;
  const y = BASE - t; // bordo vicino della carta in cima
  const lines = Array.from({ length: Math.floor(t / 3) }, (_, i) => `M3 ${BASE - 3 * (i + 1) + 1}H61`).join('');
  const body = `<path d="M3 ${y}H61V${BASE}H3Z" fill="#fffdf6" ${INK} stroke-width="2"/><path d="${lines}" stroke="#17130f" stroke-width=".9" opacity=".6"/>`;
  const top = (fill, extra = '') => `<path d="M11 ${y - 40}H53L61 ${y}H3Z" fill="${fill}" ${INK} stroke-width="2"/>${extra}`;
  if (faceUp) {
    const under = n > 1 ? `<path d="M11 ${y - 40}H53L61 ${y}H3Z" fill="#fffdf6" ${INK} stroke-width="1.6" transform="rotate(-7 32 ${y - 20})"/>` : '';
    return body + under + top('#fffdf6', `<path d="M11 ${y - 40}H53L55.2 ${y - 29}H8.8Z" fill="var(--fam)" ${INK} stroke-width="1.6"/>`);
  }
  const [back, ink] = kind === 'action' ? ['#17130f', '#8fb573'] : ['#8fb573', '#17130f'];
  const name = kind === 'action' ? 'AZIONE' : 'MERCATO';
  const classic = top(back, `<path d="M14.5 ${y - 36.5}H49.5L56 ${y - 3.5}H8Z" fill="none" stroke="${ink}" stroke-width="1.3"/>
    <text class="back-name" x="32" y="${y - 14}" text-anchor="middle" textLength="${kind === 'action' ? 36 : 40}" lengthAdjust="spacingAndGlyphs" fill="${ink}">${name}</text>`);
  // il retro del Prototipo 2: si vede solo con quell'aspetto (vignetta.css)
  // quello del Mercato è bianco come una banconota, così i due mazzi non si confondono
  const law = kind === 'market';
  const [paper, mark] = law ? ['#fffdf6', '#17130f'] : ['#17130f', '#fffdf6'];
  const waves = law ? `<path d="${[31, 27, 23, 19, 15].map(d => `M12 ${y - d}q5 -3 10 0t10 0t10 0t10 0`).join('')}" fill="none" stroke="${mark}" stroke-width=".7" opacity=".6"/>` : '';
  const printed = top(paper, `<path d="M14.5 ${y - 37}H49.5L56.5 ${y - 3}H7.5Z" fill="none" stroke="${mark}" stroke-width="1.2"/>${waves}
    <ellipse cx="32" cy="${y - 24.5}" rx="11.5" ry="9.5" fill="${mark}"/><text class="back-name" x="32" y="${y - 18.5}" text-anchor="middle" fill="${paper}">7</text>
    <text class="back-name small" x="32" y="${y - 5.5}" text-anchor="middle" textLength="${kind === 'action' ? 26 : 32}" lengthAdjust="spacingAndGlyphs" fill="${mark}">${name}</text>`);
  return `${body}<g class="retro-gioco">${classic}</g><g class="retro-stampa">${printed}</g>`;
}

const svg = inner => `<svg viewBox="0 0 64 76" aria-hidden="true">${inner}</svg>`;
const cards = n => (n === 1 ? '1 carta' : `${n} carte`);

function deck(kind, n, name) {
  return `<button type="button" class="pile deck" data-pile="${kind}-deck" data-act="deckInfo" data-kind="${kind}" aria-label="${name}: ${cards(n)} da pescare" title="${name}: ${cards(n)} da pescare">
    ${svg(stack(kind, n))}<span><em>${name}</em> ${n}</span></button>`;
}

function discard(kind, { count, top } = { count: 0 }, familyOf) {
  const what = `Scarti: ${cards(count)}`;
  if (!top) return `<div class="pile discard" data-pile="${kind}-discard" role="img" aria-label="${what}" title="${what}">${svg(stack(kind, 0))}<span><em>Scarti</em> 0</span></div>`;
  return `<button type="button" class="pile discard ${familyOf(kind, top)}" data-pile="${kind}-discard" data-act="viewCard" data-kind="${kind}" data-key="${top}" data-name="Ultima carta scartata" aria-label="${what}. Vedi l'ultima" title="${what}. Tocca per vedere l'ultima">
    ${svg(stack(kind, count, true))}<span><em>Scarti</em> ${count}</span></button>`;
}

// Le carte giocate in questo turno, a terra tra i due mazzi. drawCard disegna la carta piccola.
function groundHTML(pub, drawCard) {
  const cards = pub.ground || [];
  return `<div class="ground" role="group" aria-label="Carte giocate in questo turno">${cards.map(c =>
    `<span>${drawCard(c, `${pub.players[c.uid]?.name ?? 'Un giocatore'} ha giocato`)}</span>`).join('')}</div>`;
}

export function pilesHTML(pub, familyOf, drawCard) {
  return `<div class="pile-pair">${deck('action', pub.actionDeckCount, 'Azione')}${discard('action', pub.actionDiscard, familyOf)}</div>
    ${groundHTML(pub, drawCard)}
    <div class="pile-pair">${discard('market', pub.market.discard, familyOf)}${deck('market', pub.market.deckCount, 'Mercato')}</div>`;
}

// Il dorso di una carta in volo, dal mazzo a chi pesca.
export const backHTML = kind => svg(stack(kind, 1));
