// Il Mercato in persona, a destra del tavolo: banca, magnate, prezzo e Tesoro. Non c'è nel Giornale.
import { marketFace } from '../personaggi/cast.js';
import { look } from '../aspetto/look.js';

const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const LINE = 'stroke="#1c1712" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"';
const MAX_POINTS = 14;
const MAX_COINS = 24;

// Andamento del prezzo visto da questo browser: un punto per giro e per ogni variazione.
let track = { code: null, points: [] };
export function followPrice({ code, giro, market }) {
  if (track.code !== code) track = { code, points: [] };
  if (market.price == null) return;
  const last = track.points.at(-1);
  if (last?.giro === giro && last.price === market.price) return;
  track.points = [...track.points, { giro, price: market.price }].slice(-MAX_POINTS);
}

const column = x => `<rect x="${x}" y="84" width="24" height="142" fill="#e4d8bd" ${LINE}/><path d="M${x + 8} 92V220M${x + 16} 92V220" stroke="#b9a77f" stroke-width="2.5"/>
  <rect x="${x - 5}" y="80" width="34" height="10" rx="2" fill="#f6ecd3" ${LINE}/>`;
const BANK = `<rect x="22" y="80" width="276" height="146" fill="#123c2b"/>${[24, 66, 230, 272].map(column).join('')}
  <path d="M6 70L160 8L314 70Z" fill="#f6ecd3" ${LINE}/><path d="M48 62L160 18L272 62Z" fill="#e4d8bd"/><rect x="8" y="68" width="304" height="14" fill="#f6ecd3" ${LINE}/>`;

const MOUTHS = {
  up: '<path d="M144 151Q160 168 176 151Z" fill="#fff" stroke="#1c1712" stroke-width="2.5" stroke-linejoin="round"/>',
  flat: `<path d="M150 154H170" ${LINE}/>`,
  down: `<path d="M148 159Q160 148 172 159" fill="none" ${LINE}/>`,
};
const HAT = `<path d="M130 101L126 34H194L190 101Z" fill="#23262e" ${LINE}/><path d="M129 88H191" stroke="#b3202c" stroke-width="12"/><rect x="112" y="97" width="96" height="10" rx="5" fill="#23262e" ${LINE}/>`;
const CROWN = `<path d="M128 106L122 58L144 78L160 46L176 78L198 58L192 106Z" fill="#f0c14b" ${LINE}/><circle cx="160" cy="90" r="6" fill="#b3202c"/>`;

function tycoon(mood, worried, isPlayer) {
  return `<path d="M70 228Q66 172 128 164H192Q254 172 250 228Z" fill="#23262e" ${LINE}/>
    <path d="M118 228Q112 178 142 165H178Q208 178 202 228Z" fill="#7a1f2b" ${LINE}/>
    <path d="M144 165L160 188L176 165Z" fill="#fffaf0" ${LINE}/><path d="M146 170L160 176L174 170V184L160 178L146 184Z" fill="#f0c14b" ${LINE}/>
    <g fill="#f0c14b"><circle cx="160" cy="200" r="3"/><circle cx="160" cy="214" r="3"/></g><path d="M163 201Q184 222 199 205" fill="none" stroke="#f0c14b" stroke-width="3"/>
    <ellipse cx="160" cy="132" rx="36" ry="37" fill="#fbe9c8" ${LINE}/>
    <circle cx="146" cy="126" r="3.6" fill="#1c1712"/><circle cx="175" cy="126" r="3.6" fill="#1c1712"/>
    <path d="${worried ? 'M137 115L151 110M170 110L184 115' : 'M137 112Q145 107 152 111M168 111Q175 107 183 112'}" fill="none" ${LINE}/>
    <circle cx="175" cy="126" r="11" fill="rgb(255 255 255 / .35)" stroke="#d79f22" stroke-width="3"/><path d="M185 131Q194 146 188 166" fill="none" stroke="#d79f22" stroke-width="2"/>
    <path d="M160 142Q146 135 130 146Q144 152 160 147Q176 152 190 146Q174 135 160 142Z" fill="#8b8f95" ${LINE}/>
    ${MOUTHS[mood]}${worried ? '<path d="M126 108Q118 121 126 124T126 108Z" fill="#8fc9ee" stroke="#1c1712" stroke-width="1.5"/>' : ''}
    ${isPlayer ? CROWN : HAT}`;
}

function treasure(n) {
  const shown = Math.min(n, MAX_COINS);
  return Array.from({ length: shown }, (_, i) => {
    const pile = Math.floor(i / 8);
    return `<ellipse cx="${[266, 292, 240][pile]}" cy="${221 - (i % 8) * 6}" rx="13" ry="5" fill="${look() === 'vignetta' ? '#8fb573' : '#f0c14b'}" stroke="#1c1712" stroke-width="1.6"/>`;
  }).join('');
}

function chart(mood, ink) {
  const prices = track.points.map(p => p.price);
  const min = Math.min(...prices, 1);
  const max = Math.max(...prices, min + 5);
  const at = (p, i) => [34 + (prices.length > 1 ? i * 148 / (prices.length - 1) : 148), 292 - (p - min) / (max - min) * 44];
  const line = prices.map((p, i) => at(p, i).map(v => v.toFixed(1)).join(' '));
  const color = ink ? { up: '#3f7a2c', flat: '#17130f', down: '#b23a26' }[mood] : { up: '#b4e79a', flat: '#f0c14b', down: '#ffb3a1' }[mood];
  const [x, y] = at(prices.at(-1), prices.length - 1);
  return `<rect x="20" y="238" width="176" height="64" rx="6" fill="${ink ? '#fffdf6' : '#0a2c1d'}" ${LINE}/><path d="M28 254H188M28 270H188M28 286H188" stroke="${ink ? '#d5cdbb' : '#1f5a41'}" stroke-width="1.5"/>
    ${line.length > 1 ? `<path d="M${line.join('L')}" fill="none" stroke="${color}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>` : ''}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="${color}"/>`;
}

// `preview` ('up', 'down' o 'worried') mostra un umore senza aspettare che succeda.
export function marketHTML(pub, preview) {
  const m = pub.market;
  const [before, now] = preview ? { up: [m.price - 2, m.price], down: [m.price + 2, m.price], worried: [] }[preview] : track.points.slice(-2).map(p => p.price);
  const mood = now === undefined || now === before ? 'flat' : now > before ? 'up' : 'down';
  const worried = preview ? preview === 'worried' : m.crackNext || m.active === 'crisi';
  const boss = pub.superUid && pub.players[pub.superUid];
  const arrow = { up: '▲', flat: '', down: '▼' }[mood];
  const trend = { up: `era ${before}: sale`, flat: 'prezzo stabile', down: `era ${before}: scende` }[mood];
  const ink = look() === 'vignetta';
  const scene = ink ? `<image href="${marketFace(worried ? 'down' : mood, !!worried, !!boss)}" width="320" height="312"/>`
    : `${BANK}<g class="tycoon">${tycoon(worried ? 'down' : mood, worried, !!boss)}</g>`;
  return `<svg viewBox="0 0 320 312" aria-hidden="true">${scene}
    <rect x="4" y="224" width="312" height="86" rx="${ink ? 2 : 6}" fill="${ink ? '#fffdf6' : '#5a2a14'}" ${LINE}/><rect x="4" y="224" width="312" height="9" fill="${ink ? '#17130f' : '#d9b65a'}" ${LINE}/>
    ${treasure(m.tesoro)}${chart(mood, ink)}
    <text x="256" y="292" text-anchor="middle" class="quote-now ${mood}">${m.price ?? '–'}<tspan class="arrow" dx="4">${arrow}</tspan></text></svg>
    <div class="market-text"><h3>Il Mercato</h3>
      <p>Un 7 costa <b>${m.price ?? '–'}</b> <span class="muted">(${trend})</span></p>
      <p>Tesoro: <b>${m.tesoro === 1 ? '1 moneta' : `${m.tesoro} monete`}</b></p>
      ${boss ? `<p>Lo comanda <b>${esc(boss.name)}</b></p>` : ''}</div>`;
}
