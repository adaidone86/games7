import { look } from '../aspetto/look.js';

// Monete e Setteh™ di chi gioca, posati sul tavolo: si afferrano con la mano per vedere cosa farci.
const COLORS = ['#d79f22', '#b3202c', '#1d4f91', '#14633f', '#5b3a7e'];
const PILE = 5; // fiches per pila: una fiche vale una moneta
const PILES = 6;

// Nella Vignetta sono monete disegnate a inchiostro, nel Tavolo da gioco fiches.
const coin = (x, y, color) => `<g transform="translate(${x} ${y})"><path d="M-15 0V6A15 6 0 0 0 15 6V0Z" fill="${color}" stroke="#17130f" stroke-width="2"/>
  <path d="M-11 4V9M-5 6V11M2 6V12M8 5V10" stroke="#17130f" stroke-width="1.3"/><ellipse rx="15" ry="6" fill="${color}" stroke="#17130f" stroke-width="2"/>
  <path d="M-4 -2.4H4L-1 3" fill="none" stroke="#17130f" stroke-width="1.8"/></g>`;

const chip = (x, y, color) => `<g transform="translate(${x} ${y})"><path d="M-15 0V5A15 6 0 0 0 15 5V0Z" fill="${color}" stroke="#1c1712" stroke-width="1.5"/>
  <path d="M-8 5V10M0 6V11M8 5V10" stroke="#fffaf0" stroke-width="4"/><ellipse rx="15" ry="6" fill="${color}" stroke="#1c1712" stroke-width="1.5"/>
  <ellipse rx="9.5" ry="3.6" fill="none" stroke="#fffaf0" stroke-width="1.6"/></g>`;

function chips(coins) {
  const shown = Math.min(coins, PILE * PILES);
  const piles = Math.max(1, Math.ceil(shown / PILE));
  const perRow = Math.ceil(piles / 2);
  let out = '';
  for (let i = 0; i < piles; i++) {
    const back = piles > 2 && i < piles - perRow; // seconda fila, dietro
    const col = back ? i : i - (piles > 2 ? piles - perRow : 0);
    const x = 20 + col * 34 + (back ? 17 : 0);
    for (let k = 0; k < Math.min(PILE, shown - i * PILE); k++) out += look() === 'vignetta' ? coin(x, (back ? 44 : 60) - k * 7, i % 2 ? '#fffdf6' : '#8fb573')
      : chip(x, (back ? 44 : 60) - k * 7, COLORS[i % COLORS.length]);
  }
  return `<svg viewBox="0 0 ${40 + (Math.max(perRow, piles > 2 ? 0 : piles) - 1) * 34} 74" aria-hidden="true">${out}</svg>`;
}

const tiles = p => Array.from({ length: 7 }, (_, i) => `<i class="${i < p.plus ? 'full plus' : i < p.setteh ? 'full' : ''}">7</i>`).join('');

export function lootHTML(p, grabbed) {
  const item = (id, art, label) => `<button type="button" class="loot-item ${id}" data-act="grab" data-grab="${id}" aria-pressed="${grabbed === id}">${art}<span>${label}</span></button>`;
  return item('coins', chips(p.coins), p.coins === 1 ? '1 moneta' : `${p.coins} monete`)
    + item('setteh', `<span class="tiles" aria-hidden="true">${tiles(p)}</span>`, `${p.setteh} Setteh™${p.plus ? `, ${p.plus} con il +` : ''}`);
}
