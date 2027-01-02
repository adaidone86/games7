// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Gli avversari seduti dietro il tavolo, ognuno con il personaggio che ha scelto.
// Si vedono come li vede chi gioca: il primo a sinistra è il Capitalista alla sua sinistra.
// Le sedie sono sei: restano vuote quelle di chi manca, è uscito o è in bancarotta.
import { MAX_PLAYERS, tools } from '../motore/engine.js';
import { liveFigure, prop } from '../personaggi/cast.js';
import { moodOf, timing } from '../personaggi/moods.js';
import { figureOf } from '../personaggi/roster.js';

const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const LINE = 'stroke="#1c1712" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"';
const CROWN = `<svg class="crown" viewBox="30 16 60 44"><path d="M40 56L37 28L50 41L60 22L70 41L83 28L80 56Z" fill="#f0c14b" ${LINE}/></svg>`;

// Chi fallisce resta seduto finché non ha finito di disperarsi.
const sits = (p, u) => p && !p.left && (!p.bankrupt || moodOf(u));

function sitting(pub, u) {
  const cards = pub.status === 'lobby' ? 0 : pub.players[u].handCount;
  return `<div class="figure live">${liveFigure(figureOf(pub, u), cards)}</div>`;
}

// Con quali facce del dado viene scelto ognuno: si conta in senso orario da chi gioca (1 = lui).
// Con meno di sette Capitalisti si ricomincia da capo, quindi qualcuno ha più numeri.
export function dieNumbers(pub) {
  const caps = pub.status === 'playing' ? pub.seats.filter(u => pub.players[u].role === 'cap' && !pub.players[u].bankrupt) : [];
  const first = caps.indexOf(pub.turn.uid);
  const numbers = {};
  if (first < 0) return numbers; // è il turno del Mercato
  for (let v = 0; v < tools.DIE; v++) (numbers[caps[(first + v) % caps.length]] ??= []).push(v + 1);
  return numbers;
}
export const numbersHTML = list => (list ? `<span class="nums" title="Numeri del dado: contando da chi gioca, in senso orario" aria-label="Dado: ${list.join(', ')}">${list.join('·')}</span>` : '');

export function seatsHTML(pub, uid) {
  const mine = Math.max(0, pub.seats.indexOf(uid));
  const others = [...pub.seats.slice(mine + 1), ...pub.seats.slice(0, mine)];
  const free = MAX_PLAYERS - 1 - others.length;
  const places = [...Array(Math.floor(free / 2)).fill(null), ...others, ...Array(Math.ceil(free / 2)).fill(null)];
  return `${places.map((u, i) => {
    const p = u && pub.players[u];
    const mood = p && moodOf(u);
    const here = sits(p, u);
    const far = Math.abs(i - (places.length - 1) / 2);
    return `<div class="seat ${here ? '' : 'empty'} ${u && pub.turn.uid === u ? 'turn' : ''} ${mood ? `mood-${mood}` : ''}" ${u ? `data-uid="${esc(u)}"` : ''} style="--far:${far}${p ? `;${timing(u)}` : ''}">
      <img class="chair" src="${prop('chair')}" alt="">${here
        ? `${sitting(pub, u)}${u === pub.superUid ? `<div class="boss-tag">${CROWN}<span>S.U.P.e.R. Mercato</span></div>` : ''}` : ''}</div>`;
  }).join('')}<div class="table-edge">${places.map(u => {
    const p = u && pub.players[u];
    return `<b class="${sits(p, u) ? '' : p ? 'out empty' : 'empty'} ${u && pub.turn.uid === u ? 'turn' : ''}" ${sits(p, u) ? `data-who="${esc(u)}"` : ''}>${p ? esc(p.bot ? p.name.split(' ').at(-1) : p.name) : ''}</b>`;
  }).join('')}</div>`;
}
