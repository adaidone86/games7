// Gli umori dei personaggi al tavolo: chi guadagna esulta, chi perde si arrabbia, chi fallisce si dispera.
// Qui si decide quando; i movimenti sono in personaggi.css. Solo grafica: la partita non cambia.

export const MOODS = { joy: 2000, anger: 2100, ruin: 2800, win: 6000 }; // quanto durano, in ms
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

function show(uid, mood, ms) {
  const entry = { mood, at: performance.now() };
  shown.set(uid, entry);
  setTimeout(() => {
    if (shown.get(uid) !== entry) return;
    shown.delete(uid);
    redraw();
  }, ms);
}

export function play(uid, mood) { show(uid, mood, MOODS[mood]); redraw(); }

// Da chiamare prima di ridisegnare il tavolo: confronta con la situazione precedente.
export function follow(pub) {
  const before = last;
  last = { code: pub.code, status: pub.status, price: pub.market.price, players: pub.players };
  if (before?.code !== pub.code || pub.status !== 'playing') { waiting = []; shown.clear(); return; }
  if (before.status !== 'playing' || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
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
  for (const { u, mood } of waiting) show(u, mood, MOODS[mood]);
  waiting = [];
  redraw();
}

export function reset() { last = null; waiting = []; shown.clear(); }

export const moodOf = uid => shown.get(uid)?.mood ?? null;
export const moodKey = uid => { const m = shown.get(uid); return m && m.mood + m.at; };
// Il tavolo si ridisegna spesso: le animazioni riprendono dal punto in cui erano.
export const timing = uid => {
  const now = performance.now();
  return `--clock:-${Math.round(now)}ms;--since:-${Math.round(now - (shown.get(uid)?.at ?? now))}ms`;
};
