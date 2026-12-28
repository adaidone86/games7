// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Il Mercato in persona, a destra del tavolo: banca, magnate e prezzo. Il Tesoro è nel forziere (vault.js).
import { bankImage, keeperFigure } from '../personaggi/cast.js';
import { MARKET, moodOf, timing } from '../personaggi/moods.js';
import { KEEPERS, nameOf } from '../personaggi/roster.js';

const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const LINE = 'stroke="#1c1712" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"';
const MAX_POINTS = 14;

// Andamento del prezzo visto da questo browser: un punto per giro e per ogni variazione.
let track = { code: null, points: [] };
export function followPrice({ code, giro, market }) {
  if (track.code !== code) track = { code, points: [] };
  if (market.price == null) return;
  const last = track.points.at(-1);
  if (last?.giro === giro && last.price === market.price) return;
  track.points = [...track.points, { giro, price: market.price }].slice(-MAX_POINTS);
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

// Gocce che schizzano dalla fronte quando il Mercato ha paura: [x, y, verso, ritardo].
const drop = ([x, y, side, wait]) => `<g transform="translate(${x} ${y}) scale(${side} 1)"><path class="drop" style="--wait:${wait}s" d="M0 -13Q11 2 9 8A9.5 9.5 0 0 1 -9 8Q-11 2 0 -13Z" fill="#a9dbe8" ${LINE}/></g>`;
const sweat = person => {
  const [half, top] = person ? [44, 48] : [58, 84];
  return `<svg class="sweat" viewBox="0 0 320 312">${[[160 - half, top, -1, 0], [160 + half, top + 6, 1, .25], [160 - half - 4, top + 34, -1, .5], [160 + half + 4, top + 38, 1, .75]].map(drop).join('')}</svg>`;
};

// Le tasse che arrivano: monete che volano dal tavolo al banco.
const income = `<svg class="income" viewBox="0 0 320 312">${[0, .3, .6, .9].map(wait => `<g class="tax" style="--wait:${wait}s"><circle cx="266" cy="212" r="13" fill="#8fb573" ${LINE}/><text x="266" y="218" text-anchor="middle" font-size="17" font-weight="900" font-family="Arial,sans-serif" fill="#17130f">7</text></g>`).join('')}</svg>`;

// `preview` ('up', 'down', 'worried' o 'turn') mostra una situazione senza aspettare che succeda.
export function marketHTML(pub, preview) {
  const m = pub.market;
  const [before, now] = preview ? { up: [m.price - 2, m.price], down: [m.price + 2, m.price] }[preview] ?? [] : track.points.slice(-2).map(p => p.price);
  const trendy = now === undefined || now === before ? 'flat' : now > before ? 'up' : 'down';
  const worried = preview ? preview === 'worried' : m.crackNext || m.active === 'crisi';
  const fear = m.crackNext ? 'Trema: al prossimo giro il prezzo crolla a 1' : m.active === 'crisi' ? 'Trema: nel proprio turno non si vendono Setteh™' : 'Trema: aria di crollo';
  const boss = pub.superUid && pub.players[pub.superUid];
  const keeper = m.keeper ?? KEEPERS[0];
  const person = keeper !== KEEPERS[0];
  const mood = moodOf(MARKET);
  const busy = preview === 'turn' || !preview && mood === 'busy';
  const playing = busy || !preview && pub.status === 'playing' && [MARKET, pub.superUid].includes(pub.turn.uid);
  const arrow = { up: '▲', flat: '', down: '▼' }[trendy];
  const trend = { up: `era ${before}: sale`, flat: 'prezzo stabile', down: `era ${before}: scende` }[trendy];
  // alla bancarotta deridono chi ha perso: Krogyn urla in un fumetto (app.js), Sponge col dito puntato, la moneta ride e basta
  // quando ride (Usucapione) ognuno usa la sua risata: Sponge indica chi ha perso, gli altri ridono e basta
  const acting = mood === 'laugh' ? (keeper === 'vip1-m' ? 'mood-mock' : 'mood-joy') : mood === 'crack' ? ({ 'vip1-m': 'mood-mock', 'vip2-m': 'mood-shout' }[keeper] ?? 'mood-joy') : mood && mood !== 'busy' ? `mood-${mood}` : '';
  return `<div class="stall ${boss ? 'boss' : ''} ${acting} ${playing ? 'turn' : ''} ${worried ? 'worried' : `trend-${trendy}`}" style="${timing(MARKET)}" aria-hidden="true">
    <svg viewBox="0 0 320 312"><image href="${bankImage()}" width="320" height="312"/></svg>
    <div class="keeper live">${keeperFigure(keeper, !!boss)}</div>${worried ? sweat(person) : ''}${busy ? income : ''}
    <svg viewBox="0 0 320 312">
    <rect x="4" y="224" width="312" height="86" rx="2" fill="#fffdf6" ${LINE}/><rect x="4" y="224" width="312" height="9" fill="#17130f" ${LINE}/>
    ${chart(trendy)}
    <text x="256" y="292" text-anchor="middle" class="quote-now ${trendy}">${m.price ?? '–'}<tspan class="arrow" dx="4">${arrow}</tspan></text></svg></div>
    <div class="market-text"><h3>${person ? `Il Mercato di ${esc(nameOf(keeper).split(' ').at(-1))}` : 'Il Mercato'}</h3>
      <p>Un 7 costa <b>${m.price ?? '–'}</b> <span class="muted">(${trend})</span></p>
      ${worried ? `<p class="fear">${fear}</p>` : ''}
      ${boss ? `<p>Lo comanda <b>${esc(boss.name)}</b></p>` : ''}</div>`;
}
