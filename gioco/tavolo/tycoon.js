// Il Mercato in persona, a destra del tavolo: banca, magnate, prezzo e Tesoro.
import { marketFace } from '../personaggi/cast.js';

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

function treasure(n) {
  const shown = Math.min(n, MAX_COINS);
  return Array.from({ length: shown }, (_, i) => {
    const pile = Math.floor(i / 8);
    return `<ellipse cx="${[266, 292, 240][pile]}" cy="${221 - (i % 8) * 6}" rx="13" ry="5" fill="#8fb573" stroke="#1c1712" stroke-width="1.6"/>`;
  }).join('');
}

function chart(mood) {
  const prices = track.points.map(p => p.price);
  const min = Math.min(...prices, 1);
  const max = Math.max(...prices, min + 5);
  const at = (p, i) => [34 + (prices.length > 1 ? i * 148 / (prices.length - 1) : 148), 292 - (p - min) / (max - min) * 44];
  const line = prices.map((p, i) => at(p, i).map(v => v.toFixed(1)).join(' '));
  const color = { up: '#3f7a2c', flat: '#17130f', down: '#b23a26' }[mood];
  const [x, y] = at(prices.at(-1), prices.length - 1);
  return `<rect x="20" y="238" width="176" height="64" rx="6" fill="#fffdf6" ${LINE}/><path d="M28 254H188M28 270H188M28 286H188" stroke="#d5cdbb" stroke-width="1.5"/>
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
  const scene = `<image href="${marketFace(worried ? 'down' : mood, !!worried, !!boss)}" width="320" height="312"/>`;
  return `<svg viewBox="0 0 320 312" aria-hidden="true">${scene}
    <rect x="4" y="224" width="312" height="86" rx="2" fill="#fffdf6" ${LINE}/><rect x="4" y="224" width="312" height="9" fill="#17130f" ${LINE}/>
    ${treasure(m.tesoro)}${chart(mood)}
    <text x="256" y="292" text-anchor="middle" class="quote-now ${mood}">${m.price ?? '–'}<tspan class="arrow" dx="4">${arrow}</tspan></text></svg>
    <div class="market-text"><h3>Il Mercato</h3>
      <p>Un 7 costa <b>${m.price ?? '–'}</b> <span class="muted">(${trend})</span></p>
      <p>Tesoro: <b>${m.tesoro === 1 ? '1 moneta' : `${m.tesoro} monete`}</b></p>
      ${boss ? `<p>Lo comanda <b>${esc(boss.name)}</b></p>` : ''}</div>`;
}
