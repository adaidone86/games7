// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Le mani di chi gioca, disegnate a inchiostro con le dita che si muovono.
// Ogni mano è fatta di due strati <i class="mano">: "dietro" sta sotto l'oggetto tenuto, "davanti" sopra.
// La forma di base è la sinistra vista dal palmo, pollice a sinistra; specchiata è la sinistra dal dorso o la destra dal palmo.
const INK = '#17130f', SKIN = '#fffdf6', GREEN = '#8fb573', LW = 3.2;
const W = 220, TOP = 100; // il disegno è largo 220 (= --m) e alto 550; lo zero è al centro del palmo
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const lerp = (a, b, k) => a + (b - a) * k;
const rad = d => d * Math.PI / 180;

// Dita [angolo, chiusura, curva]; pollice t: punta e curva. over: dal palmo il pollice passa sopra a ciò che tiene.
const FINGERS = { i: [-25, -26, 46, 26], m: [-4, -33, 51, 27], r: [17, -29, 47, 26], p: [34, -15, 38, 23] };
const POSES = {
  aperta: { i: [-14, 0, 0], m: [-2, 0, 0], r: [11, 0, 0], p: [27, 0, 0], t: [-72, -14, -46, 8] },
  riposo: { i: [-5, .1, 4], m: [1, .14, 4], r: [8, .18, 3], p: [17, .2, 2], t: [-56, -28, -46, 4] },
  pugno: { i: [-3, 1, 0], m: [0, 1, 0], r: [3, 1, 0], p: [8, 1, 0], t: [-22, -4, -40, 4] },
  indice: { i: [-3, 0, 0], m: [0, 1, 0], r: [3, 1, 0], p: [8, 1, 0], t: [-22, -4, -40, 4] },
  ventaglio: { i: [-2, .12, -3], m: [5, .1, -3], r: [13, .12, -2], p: [23, .15, 0], t: [-32, -52, -56, -10], over: 1 },
  pizzico: { i: [-4, .14, -4], m: [0, .42, -2], r: [4, .54, 0], p: [8, .54, 0], t: [-32, -52, -56, -10], over: 1 },
  // viste dal dorso: la moneta sta tra le dita, davanti, e il pollice, dietro
  moneta: { i: [-9, .1, 5], m: [0, .16, 5], r: [8, .34, 4], p: [18, .4, 3], t: [-42, -70, -58, -22], under: 1 },
  posata: { i: [-15, 0, 3], m: [-3, .04, 3], r: [7, .2, 3], p: [18, .3, 3], t: [-76, -46, -62, -8], under: 1 },
  lascia: { i: [0, .1, 0], m: [2, .4, 0], r: [5, .54, 0], p: [9, .54, 0], t: [-64, -42, -56, -6], over: 1 },
};
// Il punto della mano che va sull'oggetto.
const SPOTS = { palmo: [0, 0], punte: [0, -78], presa: [-32, -50], dito: [-27, -84], moneta: [-32, -66] };

const PALM = new Path2D('M-26 50C-40 40-47 22-45 0C-44-20-37-36-22-41C-8-47 10-46 24-40C40-34 48-18 46 2C44 24 38 40 27 50Z');
const SLEEVE = new Path2D('M-31 68L-47 452H47L31 68Z');
const noise = (n, v) => { const x = Math.sin(n * 127.1 + v * 311.7) * 43758.5453; return x - Math.floor(x); };
const THREADS = Array.from({ length: 290 }, (_, n) => [noise(n, 1), noise(n, 2), noise(n, 3)]);

function tube(c, a, q, b, w) {
  c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(...q, ...b);
  c.strokeStyle = INK; c.lineWidth = w + LW * 2; c.stroke();
  c.strokeStyle = SKIN; c.lineWidth = w; c.stroke();
}
function crease(c, x1, y1, x2, y2, x3, y3) {
  c.strokeStyle = INK; c.lineWidth = 2.2;
  c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(x2, y2, x3, y3); c.stroke();
}
// Un dito più o meno chiuso. Dal dorso, chiudendosi sparisce e restano le nocche.
function finger(p, f, back) {
  const [x, y, length, w] = FINGERS[f], [a, k, bend] = p[f];
  const l = length * (back ? 1 - .93 * k : k < .55 ? 1 - k * 1.1 : .395 - .1 * (k - .55) / .45);
  const s = Math.sin(rad(a)), q = -Math.cos(rad(a));
  return { x, y, w, k, tip: [x + s * l, y + q * l], ctl: [x + s * l * .55 - q * bend, y + q * l * .55 + s * bend] };
}
function thumb(c, p) {
  const [x, y, u, v] = p.t;
  tube(c, [-15, 24], [u, v], [x, y], 27);
  if (!p.over) return;
  c.save(); c.clip(PALM); c.fillStyle = SKIN; c.beginPath(); c.ellipse(-12, 29, 25, 19, 0, 0, 7); c.fill(); c.restore();
}
function sleeve(c) {
  c.fillStyle = INK; c.fill(SLEEVE);
  c.save(); c.clip(SLEEVE); c.strokeStyle = SKIN; c.lineCap = 'round';
  for (const [a, b, k] of THREADS) {
    const x = -50 + a * 100, y = 78 + b * 366;
    c.lineWidth = .8 + k * .5;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + 7 + k * 4, y + (k < .5 ? 1 : -1) * (7 + k * 3)); c.stroke();
  }
  c.restore();
  c.fillStyle = SKIN; c.strokeStyle = INK; c.lineWidth = LW;
  c.beginPath(); c.moveTo(-32, 48); c.quadraticCurveTo(0, 55, 32, 48); c.lineTo(37, 74); c.quadraticCurveTo(0, 82, -37, 74); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = GREEN; c.beginPath(); c.arc(-20, 64, 4, 0, 7); c.fill(); c.lineWidth = 2; c.stroke();
}
function hatch(c) {
  c.save(); c.clip(PALM); c.strokeStyle = INK; c.lineWidth = 1.3;
  for (let n = 0; n < 11; n++) { c.beginPath(); c.moveTo(50, -14 + n * 6); c.lineTo(50 - (10 + 5 * Math.sin(n * 2.3) + n * .5), -8 + n * 6); c.stroke(); }
  c.restore();
}
function body(c, p, back) {
  const all = ['p', 'r', 'm', 'i'].map(f => finger(p, f, back));
  sleeve(c);
  if ((back || !p.over) && !p.under) thumb(c, p); // dal dorso il pollice sta sempre dietro la mano
  c.strokeStyle = INK; c.lineWidth = LW * 2; c.stroke(PALM);
  for (const g of all) tube(c, [g.x, g.y], g.ctl, g.tip, g.w);
  c.fillStyle = SKIN; c.fill(PALM); hatch(c);
  if (back) {
    const closed = all.filter(g => g.k > .6);
    for (const g of closed) crease(c, g.x - 6, g.y + 8, g.x, g.y + 5, g.x + 6, g.y + 9);
    if (!closed.length) for (const g of all.slice(1)) crease(c, g.x - 4, g.y + 8, g.x, g.y + 6, g.x + 4, g.y + 8);
    return;
  }
  if (!p.over) crease(c, -20, 30, -8, 18, -14, 2);
  crease(c, 14, 20, 20, 17, 25, 9);
}

// ---------------------------------------------------------------- strati e pose

const state = new WeakMap(); // strato -> { from, to, start, ms, right, back }
const busy = new Set(); // strati con le dita in movimento
let looping = false;

const mixed = (a, b, k) => {
  const out = { over: b.over, under: b.under };
  for (const f of ['i', 'm', 'r', 'p', 't']) out[f] = a[f].map((v, n) => lerp(v, b[f][n], k));
  return out;
};
const now = s => { const k = s.ms ? Math.min(1, (performance.now() - s.start) / s.ms) : 1; return k === 1 ? s.to : mixed(s.from, s.to, k * k * (3 - 2 * k)); };

function paint(el, sway = 0) {
  const s = state.get(el);
  const width = Math.round(el.clientWidth * Math.min(2, devicePixelRatio || 1));
  if (!s || !width) return;
  const canvas = el.firstElementChild || el.appendChild(document.createElement('canvas'));
  if (canvas.width !== width) { canvas.width = width; canvas.height = Math.round(width * 2.5); }
  s.width = width;
  let p = now(s);
  if (sway) p = { ...p, ...Object.fromEntries(['i', 'm', 'r', 'p'].map((f, n) => [f, [p[f][0], p[f][1] + .06 + .07 * Math.sin(sway - n * .6), p[f][2]]])) };
  const c = canvas.getContext('2d'), k = width / W;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height);
  c.setTransform(k * mirror(s), 0, 0, k, width / 2, TOP * k);
  c.lineCap = c.lineJoin = 'round';
  // Dal dorso la mano copre ciò che prende: tutta davanti. Dal palmo sta dietro, tranne il pollice.
  const front = el.classList.contains('davanti');
  if (front === !!s.back) body(c, p, s.back);
  else if (front ? p.over : p.under) thumb(c, p);
}
const mirror = s => (s.right ? -1 : 1) * (s.back ? -1 : 1);

function loop() {
  for (const el of busy) {
    const s = state.get(el);
    paint(el);
    if (!el.isConnected || performance.now() - s.start >= s.ms) busy.delete(el);
  }
  looping = busy.size > 0;
  if (looping) requestAnimationFrame(loop);
}

// Mette una mano (i suoi due strati) in una posa. right: è la destra; back: si vede il dorso; spot: il punto d'appoggio.
export function pose(layers, name, { ms = 160, right = false, back = false, spot = back ? 'punte' : 'presa' } = {}) {
  for (const el of layers) {
    const old = state.get(el);
    const key = [name, right, back, spot].join();
    if (old?.key === key) { if (!busy.has(el)) paint(el); continue; }
    const s = { key, name, right, back, to: POSES[name], from: old ? now(old) : POSES[name], start: performance.now(), ms: old && !calm.matches ? ms : 0 };
    state.set(el, s);
    el.style.setProperty('--gx', (110 + SPOTS[spot][0] * mirror(s)) / W);
    el.style.setProperty('--gy', (TOP + SPOTS[spot][1]) / W);
    el.classList.toggle('braccio', el.classList.contains('davanti') === back);
    paint(el);
    if (s.ms) busy.add(el);
  }
  if (busy.size && !looping) { looping = true; requestAnimationFrame(loop); }
}
export const handHTML = (cls = '') => ['dietro', 'davanti'].map(p => `<i class="mano ${p} ${cls}" aria-hidden="true"></i>`);

// A riposo le dita si muovono appena; intanto, se la mano ha cambiato misura, si ridisegna nitida.
setInterval(() => {
  if (document.hidden) return;
  for (const el of document.querySelectorAll('.hands .mano')) {
    const s = state.get(el);
    if (!s || busy.has(el) || !el.offsetParent) continue;
    if (s.name === 'riposo' && !calm.matches) { if (s.back === el.classList.contains('davanti')) paint(el, 1e-6 + performance.now() / 520); }
    else if (s.width !== Math.round(el.clientWidth * Math.min(2, devicePixelRatio || 1))) paint(el);
  }
}, 90);
