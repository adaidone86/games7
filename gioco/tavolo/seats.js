// Gli avversari seduti dietro il tavolo, ognuno con il personaggio che ha scelto.
// Si vedono come li vede chi gioca: il primo a sinistra è il Capitalista alla sua sinistra.
// Le sedie sono sei: restano vuote quelle di chi manca, è uscito o è in bancarotta.
import { MAX_PLAYERS } from '../motore/engine.js';
import { figure, prop } from '../personaggi/cast.js';
import { figureOf } from '../personaggi/roster.js';
import { look } from '../aspetto/look.js';

const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const LINE = 'stroke="#1c1712" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"';
const CROWN = `<svg class="crown" viewBox="30 16 60 44"><path d="M40 56L37 28L50 41L60 22L70 41L83 28L80 56Z" fill="#f0c14b" ${LINE}/></svg>`;

const CHAIR = `<path d="M18 160V54Q18 16 60 16T102 54V160Z" fill="#6b3219" ${LINE}/>
  <path d="M28 160V58Q28 27 60 27T92 58V160Z" fill="#8d2430" stroke="#4a200f" stroke-width="2"/>
  <g fill="#d9b65a"><circle cx="46" cy="56" r="2.5"/><circle cx="74" cy="56" r="2.5"/><circle cx="60" cy="76" r="2.5"/><circle cx="46" cy="96" r="2.5"/><circle cx="74" cy="96" r="2.5"/></g>`;

export function seatsHTML(pub, uid) {
  const mine = Math.max(0, pub.seats.indexOf(uid));
  const others = [...pub.seats.slice(mine + 1), ...pub.seats.slice(0, mine)];
  const free = MAX_PLAYERS - 1 - others.length;
  const places = [...Array(Math.floor(free / 2)).fill(null), ...others, ...Array(Math.ceil(free / 2)).fill(null)];
  return `${places.map((u, i) => {
    const p = u && pub.players[u];
    const here = p && !p.left && !p.bankrupt;
    const far = Math.abs(i - (places.length - 1) / 2);
    return `<div class="seat ${here ? '' : 'empty'} ${u && pub.turn.uid === u ? 'turn' : ''}" style="--far:${far}">
      ${look() === 'vignetta' ? `<img class="chair" src="${prop('chair')}" alt="">` : `<svg class="chair" viewBox="0 0 120 160">${CHAIR}</svg>`}${here
        ? `<img class="figure" src="${figure(figureOf(pub, u), pub.status === 'lobby' ? 0 : p.handCount)}" alt="">${u === pub.superUid ? CROWN : ''}` : ''}</div>`;
  }).join('')}<div class="table-edge">${places.map(u => {
    const p = u && pub.players[u];
    return `<b class="${p && !p.left && !p.bankrupt ? '' : p ? 'out empty' : 'empty'} ${u && pub.turn.uid === u ? 'turn' : ''}">${p ? esc(p.name) : ''}</b>`;
  }).join('')}</div>`;
}
