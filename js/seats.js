// Gli avversari seduti dietro il tavolo, solo nella grafica "Tavolo da gioco".
// Si vedono come li vede chi gioca: il primo a sinistra è il Capitalista alla sua sinistra.
// Le sedie sono sei: restano vuote quelle di chi manca, è uscito o è in bancarotta.
import { MAX_PLAYERS } from './engine.js';

const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const LINE = 'stroke="#1c1712" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"';
const SUITS = ['#23262e', '#7a1f2b', '#1d4f91', '#5b3a7e', '#94690f', '#2f5d62', '#4a4f57'];
const brim = color => `<rect x="33" y="50" width="54" height="7" rx="3.5" fill="${color}" ${LINE}/>`;
// Ogni posto ha il suo copricapo, uguale per tutti quelli che guardano.
const HATS = [
  `<path d="M43 52L41 18H79L77 52Z" fill="#23262e" ${LINE}/><path d="M42.5 43H77.5" stroke="#b3202c" stroke-width="7"/>${brim('#23262e')}`,
  `<path d="M40 53Q40 26 60 26T80 53Z" fill="#5a3a22" ${LINE}/>${brim('#5a3a22')}`,
  `<path d="M36 60Q60 40 84 60L92 68Q60 54 28 68Z" fill="#2f9a68" ${LINE}/>`,
  `<path d="M42 52V34H78V52Z" fill="#f2d98b" ${LINE}/><path d="M43 46H77" stroke="#1d4f91" stroke-width="7"/>${brim('#f2d98b')}`,
  `<path d="M35 58Q36 32 64 34Q86 36 86 54L94 60Q66 52 35 58Z" fill="#6f7680" ${LINE}/>`,
  `<path d="M38 55Q42 24 56 32Q60 38 66 31Q80 26 82 55Z" fill="#4a5560" ${LINE}/>${brim('#4a5560')}`,
  `<path d="M36 62Q34 36 60 36T84 62Q72 48 36 62Z" fill="#b3202c" ${LINE}/>`,
];
const CROWN = `<path d="M40 56L37 28L50 41L60 22L70 41L83 28L80 56Z" fill="#f0c14b" ${LINE}/><circle cx="60" cy="47" r="4" fill="#b3202c"/>`;

const CHAIR = `<path d="M18 160V54Q18 16 60 16T102 54V160Z" fill="#6b3219" ${LINE}/>
  <path d="M28 160V58Q28 27 60 27T92 58V160Z" fill="#8d2430" stroke="#4a200f" stroke-width="2"/>
  <g fill="#d9b65a"><circle cx="46" cy="56" r="2.5"/><circle cx="74" cy="56" r="2.5"/><circle cx="60" cy="76" r="2.5"/><circle cx="46" cy="96" r="2.5"/><circle cx="74" cy="96" r="2.5"/></g>`;

function figure(seat, cards, isSuper) {
  const n = Math.min(cards, 7);
  const fan = Array.from({ length: n }, (_, i) => `<g transform="rotate(${((i - (n - 1) / 2) * Math.min(15, 66 / n)).toFixed(1)} 60 158)">
    <rect x="48" y="100" width="24" height="34" rx="3" fill="#fffaf0" ${LINE}/><rect x="51.5" y="103.5" width="17" height="27" rx="1.5" fill="#b3202c"/><path d="M56 111H64L59.5 124" fill="none" stroke="#f0c14b" stroke-width="2.5"/></g>`).join('');
  const glove = x => `<ellipse cx="${x}" cy="137" rx="10" ry="9" fill="#fff" ${LINE}/>`;
  return `<path d="M12 160Q8 108 42 100H78Q112 108 108 160Z" fill="${SUITS[seat]}" ${LINE}/>
    <path d="M47 99L60 128L73 99Z" fill="#fffaf0" ${LINE}/><path d="M52 104L60 108L68 104V113L60 109L52 113Z" fill="#b3202c"/>
    <ellipse cx="60" cy="76" rx="23" ry="25" fill="#fbe9c8" ${LINE}/>
    <g fill="#1c1712"><circle cx="51" cy="74" r="2.8"/><circle cx="69" cy="74" r="2.8"/></g><path d="M52 87Q60 ${seat % 2 ? 93 : 90} 68 87" fill="none" ${LINE}/>
    ${seat % 3 === 1 ? `<g fill="none" stroke="#1c1712" stroke-width="2"><circle cx="51" cy="74" r="7"/><circle cx="69" cy="74" r="7"/><path d="M58 74H62"/></g>` : ''}
    ${isSuper ? CROWN : HATS[seat]}${fan}${n ? glove(44) + glove(76) : ''}`;
}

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
      <svg viewBox="0 0 120 160">${CHAIR}${here ? figure(pub.seats.indexOf(u), pub.status === 'lobby' ? 0 : p.handCount, u === pub.superUid) : ''}</svg></div>`;
  }).join('')}<div class="table-edge">${places.map(u => {
    const p = u && pub.players[u];
    return `<b class="${p && (p.left || p.bankrupt) ? 'out' : ''} ${u && pub.turn.uid === u ? 'turn' : ''}">${p ? esc(p.name) : ''}</b>`;
  }).join('')}</div>`;
}
