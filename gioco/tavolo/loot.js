// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Monete e Setteh™ di chi gioca, posati sul tavolo: si afferrano con la mano per vedere cosa farci.
const PILE = 5; // monete per pila
const PILES = 6;

const coin = (x, y, color) => `<g transform="translate(${x} ${y})"><path d="M-15 0V6A15 6 0 0 0 15 6V0Z" fill="${color}" stroke="#17130f" stroke-width="2"/>
  <path d="M-11 4V9M-5 6V11M2 6V12M8 5V10" stroke="#17130f" stroke-width="1.3"/><ellipse rx="15" ry="6" fill="${color}" stroke="#17130f" stroke-width="2"/>
  <path d="M-4 -2.4H4L-1 3" fill="none" stroke="#17130f" stroke-width="1.8"/></g>`;

// Una moneta sola, per la mano che paga: in pila i colori si alternano.
export const coinHTML = (n = 0) => `<svg viewBox="-17 -8 34 22" aria-hidden="true">${coin(0, 0, n % 2 ? '#fffdf6' : '#8fb573')}</svg>`;

function piles(coins) {
  const shown = Math.min(coins, PILE * PILES);
  const count = Math.max(1, Math.ceil(shown / PILE));
  const perRow = Math.ceil(count / 2);
  let out = '';
  for (let i = 0; i < count; i++) {
    const back = count > 2 && i < count - perRow; // seconda fila, dietro
    const col = back ? i : i - (count > 2 ? count - perRow : 0);
    const x = 20 + col * 34 + (back ? 17 : 0);
    for (let k = 0; k < Math.min(PILE, shown - i * PILE); k++) out += coin(x, (back ? 44 : 60) - k * 7, i % 2 ? '#fffdf6' : '#8fb573');
  }
  return `<svg viewBox="0 0 ${40 + (Math.max(perRow, count > 2 ? 0 : count) - 1) * 34} 74" aria-hidden="true">${out}</svg>`;
}

const tiles = p => Array.from({ length: 7 }, (_, i) => `<i class="${i < p.plus ? 'full plus' : i < p.setteh ? 'full' : ''}">7</i>`).join('');

export function lootHTML(p, grabbed) {
  const item = (id, art, label) => `<button type="button" class="loot-item ${id}" data-act="grab" data-grab="${id}" aria-pressed="${grabbed === id}">${art}<span>${label}</span></button>`;
  return item('coins', piles(p.coins), p.coins === 1 ? '1 moneta' : `${p.coins} monete`)
    + item('setteh', `<span class="tiles" aria-hidden="true">${tiles(p)}</span>`, `${p.setteh} Setteh™${p.plus ? `, ${p.plus} con il +` : ''}`);
}
