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

// In 7 il Mercato lo fa un giocatore: al banco non c'è nessuno, solo due cartelli appesi che mandano da lui.
function sign(name) {
  const size = Math.min(36, 420 / Math.max(6, name.length));
  const ropes = d => `<path d="${d}" stroke="#17130f" stroke-width="6"/><path d="${d}" stroke="#fffdf6" stroke-width="2.5"/>`;
  return `<svg viewBox="0 0 320 312">${ropes('M100 86L96 98M220 86L224 98M92 136L86 154M228 134L234 152')}
    <path d="M68 97L251 94L253 138L66 141Z" fill="#fffdf6" ${LINE}/><path d="M52 153L270 149L266 201L55 203Z" fill="#a9cf8c" ${LINE}/><path d="M59 159L263 155L260 195L62 197Z" fill="none" stroke="#17130f" stroke-width="1.5"/>
    <g transform="rotate(-1 160 160)" text-anchor="middle" fill="#17130f"><text style="font:700 17px/1 var(--sans)"><tspan x="160" y="114">Torno subito,</tspan><tspan x="160" y="133">rivolgersi a:</tspan></text><text x="160" y="177" dominant-baseline="central" style="font:400 ${size.toFixed(1)}px/1 var(--display)">${esc(name)}</text></g></svg>`;
}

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
  const mood = boss ? null : moodOf(MARKET);
  const busy = preview === 'turn' || !preview && mood === 'busy';
  const scene = busy && ({ 'vip1-m': 'banana', 'vip2-m': 'sonno' }[keeper] ?? 'sfrega');
  const playing = busy || !preview && pub.status === 'playing' && [MARKET, pub.superUid].includes(pub.turn.uid);
  const arrow = { up: '▲', flat: '', down: '▼' }[trendy];
  const trend = { up: `era ${before}: sale`, flat: 'prezzo stabile', down: `era ${before}: scende` }[trendy];
  // alla bancarotta deridono chi ha perso: Krogyn urla in un fumetto (app.js), Sponge col dito puntato, la moneta ride e basta
  // all'Usucapione Sponge alza il Setteh™ come un trofeo, gli altri ridono. Nel suo turno Sponge sbuccia una banana, Krogyn si appisola e la moneta si sfrega le mani
  const acting = mood === 'laugh' ? (keeper === 'vip1-m' ? 'mood-hooray' : 'mood-joy') : mood === 'crack' ? ({ 'vip1-m': 'mood-mock', 'vip2-m': 'mood-shout' }[keeper] ?? 'mood-joy') : mood && mood !== 'busy' ? `mood-${mood}` : '';
  return `<div class="stall ${boss ? 'boss' : ''} ${acting} ${playing ? 'turn' : ''} ${scene ? scene : worried ? 'worried' : `trend-${trendy}`}" style="${timing(MARKET)}" aria-hidden="true">
    <svg viewBox="0 0 320 312"><image href="${bankImage()}" width="320" height="312"/></svg>
    ${boss ? sign(boss.name) : `<div class="keeper live">${keeperFigure(keeper)}</div>${worried && !scene ? sweat(person) : ''}`}
    <svg viewBox="0 0 320 312">
    <rect x="4" y="224" width="312" height="86" rx="2" fill="#fffdf6" ${LINE}/><rect x="4" y="224" width="312" height="9" fill="#17130f" ${LINE}/>
    ${chart(trendy)}
    <text x="256" y="292" text-anchor="middle" class="quote-now ${trendy}">${m.price ?? '–'}<tspan class="arrow" dx="4">${arrow}</tspan></text></svg></div>
    <div class="market-text"><h3>${boss ? 'Il S.U.P.e.R. Mercato' : person ? `Il Mercato di ${esc(nameOf(keeper).split(' ').at(-1))}` : 'Il Mercato'}</h3>
      <p>Un 7 costa <b>${m.price ?? '–'}</b> <span class="muted">(${trend})</span></p>
      ${worried ? `<p class="fear">${fear}</p>` : ''}</div>`;
}
