// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Il forziere sotto il Mercato: dentro c'è il Tesoro della MasSETTEria, fuori le monete ancora sulle
// carte dei Membri, che ci finiranno quando si chiudono. Cresce finché il Capo non lo svuota.
// Lo apre il Tesoriere: per incassare, e per consegnare tutto al Capitalista che riscuote.
import { play } from '../suoni/suoni.js';
import { timing } from '../personaggi/moods.js';
import { sackSVG, treasurer } from '../personaggi/tesoriere.js';

const LINE = 'stroke="#1c1712" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"';
const INK = '#17130f';
const ROWS = 9; // il mucchio: 9 monete sotto, poi 8, 7… fino a 45
const PILE = 12; // monete visibili nella colonnina, fuori

// Quello che si vede adesso e da dove si è partiti: serve ad animare solo le monete nuove.
let seen = { code: null, inside: 0, coming: 0, purses: {} };
let from = { inside: 0, coming: 0 };
let version = 0;

export function reset() { seen = { ...seen, code: null }; held = null; }

// Quando esce il Capo il forziere resta com'era finché la sua carta è in scena: poi `release` fa partire il Tesoriere.
let held = null; // { view, winner }
let repaint = () => {};
export const onRelease = fn => { repaint = fn; };
export function release() {
  if (!held) return;
  const { winner } = held;
  held = null;
  version++;
  repaint();
  handOver(winner);
}
const animated = () => !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;

export function follow(pub) {
  const now = {
    purses: Object.fromEntries(pub.seats.map(u => [u, pub.players[u].coins])), code: pub.code, inside: pub.market.tesoro || 0,
    coming: pub.seats.reduce((sum, u) => sum + (pub.players[u].front?.massetteria?.coins || 0), 0),
  };
  if (held && now.code !== seen.code) held = null;
  if (now.code !== seen.code || now.inside !== seen.inside || now.coming !== seen.coming) {
    if (!held) from = now.code === seen.code ? seen : now;
    version++;
    if (!held && !now.inside && from.inside) {
      // riscuote chi si ritrova il Tesoro in tasca
      const gain = u => now.purses[u] - (from.purses[u] ?? 0);
      const winner = pub.seats.reduce((a, u) => (gain(u) > gain(a) ? u : a));
      if (gain(winner) > 0 && animated()) {
        const mine = held = { winner, view: { ...from, from, key: `fermo${version}` } };
        setTimeout(() => { if (held === mine) release(); }, 9000); // se la scena non arriva, si va avanti lo stesso
      }
    }
  }
  seen = now;
  if (held) return held.view;
  return { ...now, from, key: `${version}` };
}

const coin = (x, y, cls, wait, fill = '#8fb573') =>
  `<ellipse class="${cls}" style="--wait:${wait.toFixed(2)}s" cx="${x}" cy="${y}" rx="11.5" ry="5.2" fill="${fill}" stroke="#1c1712" stroke-width="1.8"/>`;

function heap(n, start, leaving) {
  const spots = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < ROWS - r; c++) {
    // si riempie dal centro verso i lati
    const side = c % 2 ? (c + 1) / 2 : -c / 2;
    spots.push([120 + side * 13.4 + ((ROWS - r) % 2 ? 0 : -6.7), 73 - r * 6.6]);
  }
  return spots.slice(0, n).map(([x, y], i) =>
    coin(x, y, leaving ? 'goes' : i >= start ? 'lands' : '', leaving ? .6 + (i % 12) * .05 : .7 + Math.min(i - start, 12) * .09)).join('');
}
// Quanto resta aperto il coperchio appoggiato sul mucchio: 0 chiuso, 1 spalancato.
function ajar(n) {
  let rows = 0;
  for (let left = n; left > 0 && rows < ROWS; rows++) left -= ROWS - rows;
  return rows ? Math.min(1, (rows * 6.6 - 1) / 60) : 0;
}
const stack = (n, start) => Array.from({ length: Math.min(n, PILE) }, (_, i) =>
  coin(-62, 133 - i * 6, i >= start ? 'lands' : '', .5 + Math.max(0, i - start) * .1, '#fffdf6')).join('');

export function vaultHTML({ inside, coming, from: before }) {
  const act = !inside && before.inside ? 'gives' : inside > before.inside ? 'stores' : coming > before.coming ? 'takes' : '';
  const many = n => (n === 1 ? '1 moneta' : `${n} monete`);
  const size = (.78 + Math.min(inside, 30) / 30 * .22).toFixed(3); // più è ricco, più è grande
  return `<svg viewBox="-84 -52 284 197" class="${act}" role="img" aria-label="Il Tesoriere e il Tesoro della MasSETTEria: ${many(inside)}${coming ? `, ${coming} in arrivo` : ''}">
    <g class="treasurer" style="${timing('tesoriere')}"><g transform="translate(-68 -50) scale(.77)">${treasurer()}</g></g>
    <g class="chest" style="--size:${size};--now:${ajar(inside).toFixed(3)};--was:${ajar(before.inside).toFixed(3)}">
      <g class="lid-open"><path d="M54 76V44Q54 12 86 12H154Q186 12 186 44V76Z" fill="${INK}" ${LINE}/><path d="M64 74V47Q64 22 89 22H151Q176 22 176 47V74Z" fill="#4a4034"/></g>
      ${act === 'gives' ? heap(before.inside, 0, true) : heap(inside, before.inside)}
      <g class="lid-shut"><path d="M48 80V66Q48 38 78 38H162Q192 38 192 66V80Z" fill="${INK}" ${LINE}/><path d="M76 40V78M164 40V78" stroke="#8fb573" stroke-width="8"/></g>
      <rect x="48" y="78" width="144" height="60" rx="5" fill="${INK}" ${LINE}/><path d="M76 80V136M164 80V136" stroke="#8fb573" stroke-width="8"/>
      <path d="M50 86H190" stroke="#fffdf6" stroke-width="2"/>
      <rect x="92" y="90" width="56" height="38" rx="7" fill="#fffdf6" ${LINE}/><text class="vault-n" x="120" y="119" text-anchor="middle">${inside}</text>
    </g>
    <g style="--dx:0px">${stack(coming, before.coming)}</g>${coming ? `<text class="vault-plus" x="-62" y="${123 - Math.min(coming, PILE) * 6}" text-anchor="middle">+${coming}</text>` : ''}</svg>
    <p><b>Tesoro della MasSETTEria</b>${coming ? ` <span class="muted">(${coming} in arrivo)</span>` : ''}</p>`;
}

// Il sacco vola dalla mano del Tesoriere alle monete di chi ha riscosso.
export async function handOver(uid) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  await new Promise(done => setTimeout(done, 2100));
  const a = document.querySelector('#vault svg')?.getBoundingClientRect();
  const b = document.querySelector(`.prow[data-uid="${CSS.escape(uid)}"] .coins`)?.getBoundingClientRect();
  if (!a?.width || !b?.width) return;
  const sack = Object.assign(document.createElement('div'), { className: 'flying-sack', innerHTML: `<svg viewBox="-32 -34 64 62">${sackSVG()}</svg>` });
  document.body.append(sack);
  play('hoard');
  const from = [a.left + a.width * .1, a.top + a.height * .58];
  const to = [b.left + b.width / 2, b.top + b.height / 2];
  const at = ([x, y], turn, scale) => `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${turn}deg) scale(${scale})`;
  sack.animate([
    { transform: at(from, 0, 1), easing: 'ease-out' },
    { transform: at([(from[0] + to[0]) / 2, Math.min(from[1], to[1]) - innerHeight * .12], -190, 1.5), easing: 'ease-in' },
    { transform: at(to, -360, .7) },
  ], { duration: 1100, fill: 'forwards' });
  setTimeout(() => sack.remove(), 1150); // a tempo: a scheda nascosta l'animazione non finisce mai
}
