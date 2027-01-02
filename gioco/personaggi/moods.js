// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Gli umori dei personaggi al tavolo: chi guadagna esulta, chi perde si arrabbia, chi fallisce si dispera.
// Qui si decide quando; i movimenti sono in personaggi.css. Solo grafica: la partita non cambia.

export const MOODS = { joy: 2000, anger: 2100, ruin: 2800, win: 6000, crack: 4800, laugh: 3200, busy: 5200, fear: 3000, cry: 3800 }; // quanto durano, in ms
export const MARKET = 'market'; // anche il Mercato ha i suoi umori: prezzo che sale o scende, `crack` quando
// qualcuno fallisce, `laugh` quando l'Usucapione gli regala un Setteh™, `busy` a ogni giro nuovo: il suo turno dura un istante e altrimenti non si vedrebbe
const BUSY_MIN = 2400; // il turno del Mercato si vede almeno per questo tempo, poi reagisce al prezzo
const SCENE = 4300; // quello di Sponge e Krogyn è una scenetta: si vede fino alla fine
const HELD = 12_000; // chi fallisce resta seduto finché dado e carte non hanno finito, ma non oltre

let last = null;
let waiting = []; // reazioni decise, da mostrare quando si vede il motivo
const shown = new Map(); // uid -> { mood, at }
let redraw = () => {};
export const onMood = fn => { redraw = fn; };

// Come reagisce un giocatore passando da `a` a `b`. Una moneta persa (le tasse) non fa scomporre nessuno.
export function reaction(a, b, price) {
  if (b.left || a.bankrupt) return null; // chi esce lascia subito la sedia
  if (b.bankrupt) return 'ruin';
  const hit = ['querela', 'denuncia'].some(k => b.front?.[k] && !a.front?.[k]);
  const coins = b.coins - a.coins;
  const sevens = b.setteh - a.setteh;
  if (sevens > 0 && coins >= -2 * price) return 'joy';
  if (hit) return 'anger';
  if (coins >= 2) return 'joy';
  return coins <= -2 || sevens < 0 && coins <= 0 ? 'anger' : null;
}

// Ognuno ha il suo passo: parte da un punto diverso, va un po' più svelto o più lento e reagisce con un attimo
// di ritardo suo. Così al tavolo nessuno respira, si volta o esulta insieme a un altro.
const paces = new Map(); // chi -> { from (ms), tempo, lag (ms) }
function paceOf(who) {
  if (!paces.has(who)) {
    const n = paces.size + 1;
    const spread = k => (n * k) % 1; // valori sempre lontani tra loro, anche tra vicini
    paces.set(who, { from: Math.round(spread(.618) * 60_000 + n * 1370), tempo: +(.82 + spread(.7548) * .4).toFixed(3), lag: who === MARKET ? 0 : Math.round(60 + spread(.5698) * 480) });
  }
  return paces.get(who);
}

function show(uid, mood, ms) {
  const entry = { mood, at: performance.now() };
  shown.set(uid, entry);
  setTimeout(() => {
    if (shown.get(uid) !== entry) return;
    shown.delete(uid);
    redraw();
  }, ms + paceOf(uid).lag);
}

// Tutti i Capitalisti ancora in gioco insieme: tremano o piangono quando arriva una brutta notizia.
export function everyone(pub, mood) {
  for (const u of pub.seats) if (pub.players[u].role === 'cap' && !pub.players[u].bankrupt) show(u, mood, MOODS[mood]);
  redraw();
}

export function play(uid, mood) { show(uid, mood, MOODS[mood]); redraw(); }

// Da chiamare prima di ridisegnare il tavolo: confronta con la situazione precedente.
export function follow(pub) {
  const before = last;
  last = { code: pub.code, status: pub.status, price: pub.market.price, laughs: pub.market.laughs, keeper: pub.market.keeper, giro: pub.giro, players: pub.players };
  const same = before?.code === pub.code;
  const still = before?.status !== 'playing' || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const failed = same && pub.seats.some(u => before.players[u] && !before.players[u].bankrupt && pub.players[u].bankrupt && !pub.players[u].left);
  if (!same || pub.status !== 'playing') {
    const ending = same && before.status === 'playing';
    if (!same || ending) { waiting = []; shown.clear(); }
    if (ending && failed && !still) show(MARKET, 'crack', MOODS.crack); // l'ultima bancarotta chiude la partita
    return;
  }
  if (pub.giro > (before.giro ?? 0) && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) show(MARKET, 'busy', MOODS.busy);
  if (still) return;
  const market = failed ? 'crack' : pub.market.laughs > (before.laughs ?? 0) ? 'laugh' : pub.market.price > before.price ? 'joy' : pub.market.price < before.price ? 'anger' : null;
  // il prezzo non copre una risata, e la bancarotta vince su tutto
  const weight = m => ['laugh', 'crack'].indexOf(m);
  const old = waiting.find(w => w.u === MARKET);
  if (market && !(old && weight(old.mood) > weight(market))) waiting = [...waiting.filter(w => w !== old), { u: MARKET, mood: market }];
  for (const u of pub.seats) {
    if (!before.players[u]) continue;
    const mood = reaction(before.players[u], pub.players[u], before.price);
    if (!mood) continue;
    waiting = [...waiting.filter(w => w.u !== u), { u, mood }];
    if (mood === 'ruin') show(u, 'held', HELD);
  }
}

export function release() {
  if (!waiting.length) return;
  for (const { u, mood } of waiting) {
    const turn = u === MARKET && shown.get(u)?.mood === 'busy' ? shown.get(u) : null;
    const early = turn ? (['vip1-m', 'vip2-m'].includes(last?.keeper) ? SCENE : BUSY_MIN) - (performance.now() - turn.at) : 0;
    if (early <= 0) { show(u, mood, MOODS[mood]); continue; }
    setTimeout(() => { if (shown.get(u) === turn) { show(u, mood, MOODS[mood]); redraw(); } }, early);
  }
  waiting = [];
  redraw();
}

export function reset() { last = null; waiting = []; shown.clear(); }

export const moodOf = uid => shown.get(uid)?.mood ?? null;
export const moodKey = uid => { const m = shown.get(uid); return m && m.mood + m.at; };
// Il tavolo si ridisegna spesso: le animazioni riprendono dal punto in cui erano.
export const timing = uid => {
  const now = performance.now();
  const { from, tempo, lag } = paceOf(uid);
  return `--clock:${-Math.round(now + from)}ms;--tempo:${tempo};--since:${shown.has(uid) ? Math.round(shown.get(uid).at + lag - now) : 0}ms`;
};
