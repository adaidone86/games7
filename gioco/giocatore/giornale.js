// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Il Corriere del 7: le novità di ogni versione su un giornale. Spunta dal footer, si ingrandisce in 3D
// e a ogni foglio girato si legge il rilascio precedente.
import { play } from '../suoni/suoni.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const READ = 'setteh.giornale'; // l'ultima versione letta
let view = null;
let shut = null;

// ---------------------------------------------------------------- nel footer

export function startPaper(version, open) {
  const footer = document.querySelector('.footer');
  const label = footer.querySelector('.version');
  const slot = document.createElement('div');
  slot.className = 'paper-slot';
  slot.innerHTML = `<button type="button" class="mini-paper" tabindex="-1" aria-hidden="true" title="Leggi le novità"><b>IL CORRIERE DEL 7</b><i></i><span></span><em></em></button>`;
  slot.firstChild.onclick = () => open(slot.firstChild);
  footer.append(slot);
  const follow = () => { slot.style.left = `${label.offsetLeft + label.offsetWidth / 2}px`; };
  const watch = new ResizeObserver(follow);
  watch.observe(footer); watch.observe(label);
  try { slot.classList.toggle('fresh', localStorage.getItem(READ) !== version); } catch { /* senza memoria resta fermo */ }
}

// ---------------------------------------------------------------- aperto

// La vignetta di chiusura, se nella pagina resta posto.
const PHOTO = `<figure><img src="./gioco/aspetto/icona.svg" alt=""><figcaption>Il Mercato commenta le novità: “Affari d'oro!”</figcaption></figure>`;
const plain = html => html.replace(/^(<h[34]>)[^\p{L}\p{N}]+/u, '$1'); // i titoli senza simboli
const sheetHTML = p => `<div class="paper-page">
    <div class="paper-top"><span>${p.name}</span><b>Il Corriere del 7</b><span>${p.note}</span></div>
    <div class="paper-text ${p.even ? 'even' : ''}" style="font-size:${p.size}px">${p.html}</div>
    <div class="paper-foot"><span>Fondato sul capitale</span><span>${p.count}</span><span>Prezzo: 7 monete</span></div></div>`;

// Un rilascio occupa un foglio: il carattere cresce o cala per riempirlo; se non basta, continua sul foglio dopo.
// Provare le misure costa: si impagina una versione alla volta, quando serve, e si tiene finché non cambia lo spazio.
let composed = new WeakMap();
function compose(c, chapter, book) {
  const key = `${book.clientWidth}x${book.clientHeight}`;
  const done = composed.get(c);
  if (done?.key === key) return done.out;
  const probe = document.createElement('div');
  probe.className = 'paper-base';
  probe.style.cssText = 'visibility:hidden;filter:none';
  book.append(probe);
  const sizes = book.clientHeight < 420 ? [16, 15, 14, 13] : [28, 25, 23, 21, 19, 18, 17, 16, 15, 14];
  const blocks = c.blocks.map(plain);
  probe.innerHTML = sheetHTML({ ...c, html: '', count: '', size: 16 });
  probe.firstChild.style.background = 'none';
  const text = probe.querySelector('.paper-text');
  const fits = (list, size) => { text.style.fontSize = `${size}px`; if (text.list !== list) { text.innerHTML = list.join(''); text.list = list; } return text.scrollWidth <= text.clientWidth + 1 && text.scrollHeight <= text.clientHeight + 1; };
  let lo = 0, hi = sizes.length; // la prima misura che ci sta, a metà per volta
  while (lo < hi) { const mid = (lo + hi) >> 1; if (fits(blocks, sizes[mid])) hi = mid; else lo = mid + 1; }
  const size = sizes[lo];
  const sheets = [];
  if (size) { const more = [...blocks, PHOTO]; sheets.push(fits(more, size) ? more : blocks); }
  else {
    let page = [];
    for (const b of blocks) {
      if (page.length && !fits([...page, b], sizes.at(-1))) {
        const title = [];
        while (page.length > 1 && /^<h[34]/.test(page.at(-1))) title.unshift(page.pop());
        sheets.push(page); page = title;
      }
      page.push(b);
    }
    sheets.push(page);
  }
  probe.remove();
  const out = sheets.map((s, i) => ({ chapter, page: i, name: c.name, note: c.note, html: s.join(''), size: size || sizes.at(-1), even: !!size, count: sheets.length > 1 ? `Foglio ${i + 1} di ${sheets.length}` : 'Edizione straordinaria' }));
  composed.set(c, { key, out });
  return out;
}

// La carta: bordi irregolari e un po' incurvati, pieghe da edicola, fibre e margini ingialliti.
// Senza `spine` è un foglio solo, per la prima pagina del giornale chiuso.
const sheetsDrawn = new Map(); // si rifanno solo se cambia misura
function drawPaper(w, h, spine = true, ahead = false) {
  w = Math.round(w); h = Math.round(h);
  const key = `${w}x${h}${spine}`;
  if (sheetsDrawn.has(key)) return sheetsDrawn.get(key);
  const k = Math.min(2, devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = w * k; canvas.height = h * k;
  const c = canvas.getContext('2d');
  c.scale(k, k);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const rough = () => (rnd() - .5) * 1.7;
  const mid = w / 2, bow = spine ? Math.min(9, h * .016) : 0;
  const swell = x => bow * (1 - Math.sin(Math.PI * Math.min(1, Math.abs(x - mid) / mid * .86 + .14))); // verso la piega la pagina affonda
  const edge = new Path2D();
  const step = 11;
  for (let x = 3; x < w - 3; x += step) edge[x === 3 ? 'moveTo' : 'lineTo'](x, 4 + swell(x) + rough());
  for (let y = 5; y < h - 5; y += step) edge.lineTo(w - 4 + rough(), y);
  for (let x = w - 4; x > 3; x -= step) edge.lineTo(x, h - 4 - bow + swell(x) + rough());
  for (let y = h - 5; y > 5; y -= step) edge.lineTo(4 + rough(), y);
  edge.closePath();
  c.fillStyle = '#f3ecdc'; c.fill(edge);
  c.save(); c.clip(edge);
  const wash = (x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([at, color]) => g.addColorStop(at, color)); c.fillStyle = g; c.fillRect(0, 0, w, h); };
  // margini ingialliti
  const old = 'rgb(150 122 78 / .17)', none = 'rgb(176 132 62 / 0)';
  wash(0, 0, w, 0, [[0, old], [.045, none], [.955, none], [1, old]]);
  wash(0, 0, 0, h, [[0, old], [.06, none], [.92, none], [1, old]]);
  // macchie leggere e fibre
  for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h, r = 30 + rnd() * 110; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, i % 2 ? 'rgb(255 253 246 / .4)' : 'rgb(120 100 70 / .05)'); g.addColorStop(1, 'rgb(255 253 246 / 0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < w * h / 520; i++) {
    const x = rnd() * w, y = rnd() * h, a = rnd() * 6.3, l = 2 + rnd() * 6;
    c.strokeStyle = rnd() < .5 ? 'rgb(90 66 34 / .15)' : 'rgb(255 255 255 / .5)'; c.lineWidth = .5 + rnd() * .5;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l * Math.cos(a + 1), y + l * Math.sin(a + 1), x + l * Math.cos(a), y + l * Math.sin(a)); c.stroke();
  }
  // la gobba delle due pagine e la piega centrale
  if (spine) wash(0, 0, w, 0, [[0, 'rgb(23 19 15 / .05)'], [.2, 'rgb(255 255 255 / .2)'], [.38, 'rgb(23 19 15 / 0)'], [.475, 'rgb(23 19 15 / .13)'], [.4985, 'rgb(23 19 15 / .34)'], [.5015, 'rgb(23 19 15 / .3)'], [.53, 'rgb(23 19 15 / .09)'], [.64, 'rgb(255 255 255 / .22)'], [.84, 'rgb(23 19 15 / 0)'], [1, 'rgb(23 19 15 / .08)']]);
  // le pieghe di quando era chiuso
  const crease = (x0, y0, x1, y1) => {
    for (const [d, color, width] of [[-1, 'rgb(255 255 255 / .75)', 2], [1, 'rgb(74 54 28 / .26)', 1.4]]) {
      c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(x0, y0 + d);
      const n = 26; for (let i = 1; i <= n; i++) c.lineTo(x0 + (x1 - x0) * i / n + (y1 === y0 ? 0 : rough() * .5), y0 + (y1 - y0) * i / n + d + rough() * .5);
      c.stroke();
    }
  };
  if (spine) wash(0, h * .44, 0, h * .56, [[0, 'rgb(23 19 15 / 0)'], [.5, 'rgb(23 19 15 / .07)'], [.51, 'rgb(255 255 255 / .16)'], [1, 'rgb(255 255 255 / 0)']]);
  if (spine) crease(0, h / 2, w, h / 2 + 2);
  crease(w * .02, h * .9, w * .1, h); crease(w * .9, 0, w, h * .11);
  c.restore();
  c.strokeStyle = '#17130f'; c.lineWidth = 2.6; c.lineJoin = 'round'; c.stroke(edge);
  // l'angolo piegato
  const f = Math.min(34, h * .06);
  c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.moveTo(w, h - f - bow); c.lineTo(w, h); c.lineTo(w - f, h); c.closePath(); c.fill();
  c.globalCompositeOperation = 'source-over'; c.fillStyle = '#ddd2ba'; c.strokeStyle = '#17130f'; c.lineWidth = 2.2;
  c.beginPath(); c.moveTo(w - 4, h - f - bow); c.quadraticCurveTo(w - f * .8, h - f - bow, w - f, h - bow - 3); c.lineTo(w - f - 2, h - bow - 3); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(w - 4, h - f - bow); c.quadraticCurveTo(w - f * .7, h - f * .95 - bow, w - f, h - bow - 3); c.closePath(); c.fill(); c.stroke();
  if (sheetsDrawn.size > 5) sheetsDrawn.clear();
  if (ahead) return new Promise(done => canvas.toBlob(blob => { // senza fermare la pagina
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    img.decode().catch(() => {}).then(() => { kept.push(img); sheetsDrawn.set(key, `url(${img.src})`); done(); });
  }));
  sheetsDrawn.set(key, `url(${canvas.toDataURL()})`);
  return sheetsDrawn.get(key);
}
const kept = []; // le carte già pronte, da tenere in memoria

// Il foglio che gira è fatto di strisce una attaccata all'altra: il bordo esterno parte per primo e le altre
// lo seguono, quindi la carta si incurva. set(p) la mette a un punto qualunque del giro, da 0 a 1.
const STRIPS = 12;
const LAG = .5;
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
function makeLeaf(stage, old, next, onward) {
  const width = stage.clientWidth, half = width / 2, w = half / STRIPS, dir = onward ? 1 : -1;
  const turn = document.createElement('div');
  turn.className = 'paper-turn';
  turn.innerHTML = `<div class="paper-half ${onward ? 'left' : 'right'}">${old}</div><i class="paper-cast ${onward ? 'right' : 'left'}"></i>`;
  // Una striscia di pagina: `from` è dove comincia nella pagina intera.
  const face = (html, from, back) => `<div class="paper-face ${back ? 'back' : ''}" style="--from:${-from}px;--wide:${width}px">${html}<i></i></div>`;
  const strips = [];
  let parent = turn;
  for (let i = 0; i < STRIPS; i++) {
    const el = document.createElement('div');
    el.className = 'paper-strip';
    el.style.cssText = `width:${w + .6}px;left:${i ? dir * w : onward ? half : half - w}px;transform-origin:${onward ? 0 : 100}% 50%`;
    const right = half + i * w, left = half - (i + 1) * w; // la stessa striscia vista dai due lati della piega
    el.innerHTML = face(old, onward ? right : left) + face(next, onward ? left : right, true);
    parent.append(el);
    parent = el;
    strips.push(el);
  }
  const cast = turn.querySelector('.paper-cast');
  stage.append(turn);
  const set = p => {
    let before = 0;
    strips.forEach((el, i) => {
      const at = 180 * smooth(p * (1 + LAG) - LAG * (1 - i / (STRIPS - 1)));
      el.style.transform = `rotateY(${-dir * (at - before)}deg)`;
      const dark = Math.sin(at * Math.PI / 180);
      el.children[0].lastElementChild.style.opacity = dark * .34;
      el.children[1].lastElementChild.style.opacity = dark * .2;
      before = at;
    });
    cast.style.opacity = Math.sin(Math.PI * p) * .9;
  };
  set(0);
  return { set, remove: () => turn.remove() };
}

// La prima pagina, quella che si vede a giornale chiuso: sopra la piega testata, titolone e vignetta.
const coverHTML = (c, style) => {
  const heads = c.blocks.filter(b => /^<h3/.test(b)).map(b => plain(b).replace(/<[^>]+>/g, ''));
  const story = i => `<b>${heads[i] || ['Borsa', 'Tasse', 'Debiti', 'Affari'][i]}</b><i></i>`;
  return `<div class="paper-cover" style="${style}">
    <div class="cover-up"><div class="cover-line"><span>Edizione straordinaria</span><span>${c.note}</span></div>
      <h2>Il Corriere del 7</h2><div class="cover-line sub"><span>Fondato sul capitale</span><span>Prezzo: 7 monete</span></div>
      <div class="cover-news"><div><strong>«È uscita la ${c.name}!»</strong><i></i></div><img src="./gioco/aspetto/icona.svg" alt=""><div>${story(0)}${story(1)}</div></div></div>
    <div class="cover-down"><div>${story(2)}</div><div><strong>«Inutile, ma è FIGO»</strong><i></i></div><div>${story(3)}</div></div></div>`;
};

// Il giornale piegato. set(t) da 0 (piccolo, nel footer) a 1 (aperto): prima vola e cresce chiuso, poi si apre.
// In orizzontale è piegato in quattro: scende la metà di sotto e si gira la prima pagina.
// In verticale è piegato in due: si alza la metà di sopra.
const ease = x => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;
const mix = (a, b, k) => a + (b - a) * k;
function makeFold(stage, book, source, page, chapter) {
  const W = stage.clientWidth, H = stage.clientHeight, tall = H > W, base = stage.firstElementChild;
  const w = tall ? W : W / 2, h = H / 2; // la misura da chiuso
  stage.style.setProperty('--cover', drawPaper(w, tall ? h : H, false));
  const cover = coverHTML(chapter, `width:${w}px;height:${tall ? h : H}px;--fold:${h}px;--u:${Math.min(w, h * 1.35) / 100}px`);
  const pack = document.createElement('div');
  pack.className = 'paper-pack';
  pack.style.cssText = `left:${tall ? 0 : w}px;top:${tall ? h : 0}px;width:${w}px;height:${h}px`;
  pack.innerHTML = '<i class="paper-pile"></i><i class="paper-pile"></i><i class="paper-pile"></i>' + (tall
    ? `<div class="flap lid"><div class="flap-face">${cover}<u></u></div><div class="flap-face back"><div style="position:absolute;top:0;left:0;width:${W}px;height:${H}px">${page}</div></div></div>`
    : `<div class="flap low"><div class="flap-face"><div style="position:absolute;top:${-h}px">${cover}</div></div></div><div class="flap high"><div class="flap-face">${cover}<u></u></div></div>`);
  const flap = pack.querySelector(tall ? '.lid' : '.low');
  const piles = pack.querySelectorAll('.paper-pile');
  const leaf = tall ? null : makeLeaf(stage, `<div class="paper-page bare"><div style="position:absolute;top:0;left:50%">${cover}</div></div>`, page, true);
  const turn = stage.lastElementChild;
  if (leaf) turn.firstElementChild.remove(); // a sinistra non c'è ancora niente
  stage.append(pack);
  // Dove sta il giornale in ogni momento, a partire dal centro della parte piegata.
  const cx = W * (tall ? .5 : .75), cy = H * (tall ? .75 : .25);
  const grow = Math.max(1, Math.min(innerWidth * .9 / w, innerHeight * .78 / h, 1.35));
  book.style.transformOrigin = `${cx}px ${cy}px`;
  // Quanto dura ogni momento, in millisecondi: arriva, si ferma, scende la metà di sotto, si gira la prima pagina.
  const [arrive, rest, unfold, spread] = tall ? [790, 180, 1650, 0] : [790, 180, 850, 1350];
  const time = arrive + rest + unfold + spread;
  const A = arrive / time, B = (arrive + rest) / time, C = (arrive + rest + unfold) / time;
  const r = source.getBoundingClientRect(), left = book.offsetLeft, top = book.offsetTop; // letti una volta: a ogni quadro costerebbero
  const set = t => {
    const fly = ease(t / A), open = smooth((t - B) / (C - B)), wide = smooth((t - C) / (1 - C || 1));
    let x = mix(r.left + r.width / 2 - left - cx, tall ? 0 : -W / 4, fly);
    let y = mix(r.top + r.height / 2 - top - cy, tall ? -h / 2 : h / 2, fly);
    y = mix(y, 0, open); if (!tall) x = mix(x, 0, wide);
    const s = mix(mix(Math.max(.04, r.width / w), grow, fly), 1, open);
    const flat = 1 - open;
    book.style.transform = `perspective(1600px) translate(${x}px, ${y}px) scale(${s}) rotateX(${mix(38, 9, fly) * flat}deg) rotateY(${mix(-62, -11, fly) * flat}deg) rotateZ(${mix(-24, -2, fly) * flat}deg)`;
    flap.style.transform = tall ? `translateZ(1px) rotateX(${180 * open}deg)` : `rotateX(${-180 * (1 - open)}deg)`;
    piles.forEach(p => { p.style.opacity = 1 - Math.min(1, open * 3); });
    const turning = !tall && t >= C;
    pack.style.visibility = turning ? 'hidden' : '';
    if (leaf) { turn.style.visibility = turning ? '' : 'hidden'; leaf.set(wide); }
    base.style.visibility = turning || (tall && open > 0) ? '' : 'hidden';
    base.style.clipPath = tall ? 'inset(50% -30px -30px)' : 'inset(-30px -30px -30px 50%)';
  };
  const remove = () => { pack.remove(); leaf?.remove(); base.style.visibility = base.style.clipPath = book.style.transform = book.style.transformOrigin = ''; };
  return { set, remove, time, turnAt: tall ? B : C };
}

// Offline il giornalino nel footer è in due pezzi e non si apre.
export function tearPaper() {
  const left = document.querySelector('.mini-paper'), right = left.cloneNode(true);
  left.classList.add('torn-half', 'torn-left');
  right.classList.add('torn-half', 'torn-right');
  left.title = right.title = 'Le novità si leggono solo con la rete';
  left.after(right);
}
export function closePaper() { shut?.(); }

const shell = chapters => {
  const view = document.createElement('div');
  view.className = 'overlay paper-view';
  view.innerHTML = `<div class="paper-book" role="dialog" aria-modal="true" aria-label="Novità delle versioni"><div class="paper-tilt"><div class="paper-base"></div></div></div>
    <div class="paper-nav"><button type="button" class="btn" data-turn="-1" aria-label="Versione più recente">◀</button><button type="button" class="btn primary">Chiudi</button>
      <button type="button" class="btn" data-turn="1" aria-label="Versione precedente">▶</button>
      ${chapters.length > 1 ? `<select class="btn" aria-label="Vai alla versione">${chapters.map((c, i) => `<option value="${i}">${c.name}</option>`).join('')}</select>` : ''}</div>`;
  return view;
};
const idle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 60));

// Prepara carta e prima pagina mentre non si fa nulla: al clic il giornale parte subito.
export async function warmPaper(chapters) {
  if (view || still.matches) return;
  await document.fonts?.ready;
  const trial = shell(chapters);
  trial.style.visibility = 'hidden';
  trial.style.pointerEvents = 'none';
  document.body.append(trial);
  const stage = trial.querySelector('.paper-tilt'), W = stage.clientWidth, H = stage.clientHeight, tall = H > W;
  for (const c of [0, 1]) if (chapters[c]) compose(chapters[c], c, stage);
  trial.remove();
  await new Promise(idle);
  if (!view) await drawPaper(W, H, true, true);
  await new Promise(idle);
  if (!view) await (tall ? drawPaper(W, H / 2, false, true) : drawPaper(W / 2, H, false, true));
}

// chapters: [{ name, note, blocks }], dal rilascio in uso al più vecchio. from: da dove esce il giornale.
let where = null;
export const paperAt = () => (view ? where?.() ?? null : null); // [versione, foglio] che si sta leggendo
export function openPaper(chapters, from, start = [0, 0]) {
  if (view) return;
  try { localStorage.setItem(READ, document.getElementById('version').textContent); } catch { /* pazienza */ }
  document.querySelector('.paper-slot')?.classList.remove('fresh');
  const source = document.querySelector('.mini-paper')?.offsetParent ? document.querySelector('.mini-paper') : from;
  view = shell(chapters);
  document.body.append(view);
  const own = view;
  const book = own.firstElementChild;
  const stage = book.firstElementChild;
  const base = stage.firstElementChild;
  const pick = own.querySelector('select');
  let at = chapters[start[0]] ? start : [0, 0], flip = null, down = null; // flip: il foglio in movimento { leaf, from, p, run }
  let fold = null, t = 1, going = null; // fold: il giornale mentre si apre o si chiude; t: a che punto è

  // at: [versione, foglio]. Le versioni si impaginano quando ci si arriva, o prima se il browser è libero.
  const pages = c => compose(chapters[c], c, stage);
  const sheet = ([c, i]) => sheetHTML(pages(c)[i]);
  const beside = step => {
    const [c, i] = at;
    if (step > 0) return i + 1 < pages(c).length ? [c, i + 1] : c + 1 < chapters.length ? [c + 1, 0] : null;
    return i ? [c, i - 1] : c ? [c - 1, pages(c - 1).length - 1] : null;
  };
  const settle = () => {
    base.innerHTML = sheet(at);
    if (pick) pick.value = at[0];
    own.querySelector('[data-turn="-1"]').disabled = !at[0] && !at[1];
    own.querySelector('[data-turn="1"]').disabled = at[0] === chapters.length - 1 && at[1] === pages(at[0]).length - 1;
  };
  // Solo la prossima: impaginarle tutte farebbe scattare chi sfoglia subito.
  const prepare = () => idle(() => { if (own === view && !going && !flip && chapters[at[0] + 1]) pages(at[0] + 1); });
  // Prepara il foglio che gira verso la pagina `to`; sotto c'è già quella nuova.
  const lift = to => {
    if (fold) opened();
    drop(true);
    const [old, next, onward, from] = [sheet(at), sheet(to), to[0] - at[0] || to[1] - at[1], at];
    at = to;
    settle();
    flip = { leaf: makeLeaf(stage, old, next, onward > 0), from, p: 0, run: 0 };
  };
  // Lo posa, avanti o indietro, da dove si trova.
  const land = (onward = true) => {
    const mine = flip, start = mine.p, end = onward ? 1 : 0, time = 260 + 620 * Math.abs(end - start);
    const t0 = performance.now();
    if (onward) play('flick');
    const tick = now => {
      if (flip !== mine) return;
      const k = Math.min(1, Math.max(0, (now - t0) / time));
      mine.p = start + (end - start) * (start ? 1 - (1 - k) ** 2.2 : k < .5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2);
      mine.leaf.set(mine.p);
      if (k < 1) requestAnimationFrame(tick); else drop(onward);
    };
    requestAnimationFrame(tick);
    setTimeout(() => flip === mine && drop(onward), time + 400); // scheda in secondo piano
  };
  // Toglie il foglio in movimento; se è tornato indietro si rivede la pagina di prima.
  const drop = onward => {
    if (!flip) return;
    const { leaf, from } = flip;
    flip = null;
    leaf.remove();
    if (!onward) { at = from; settle(); }
    prepare();
  };
  const go = to => {
    if (!to || String(to) === String(at)) return;
    if (still.matches) { at = to; play('flick'); return settle(); }
    lift(to);
    land();
    if (!own.contains(document.activeElement) || document.activeElement.disabled) own.querySelector('.primary').focus({ preventScroll: true });
  };
  const layout = () => {
    drop(true);
    stage.style.setProperty('--paper', drawPaper(stage.clientWidth, stage.clientHeight));
    at = [at[0], Math.min(at[1], pages(at[0]).length - 1)];
    settle();
    if (fold) { fold.remove(); fold = makeFold(stage, book, source, sheet(at), chapters[0]); fold.set(t); }
  };
  where = () => at;
  layout();
  if (document.fonts?.status === 'loading') document.fonts.ready.then(() => { composed = new WeakMap(); if (own === view) layout(); });
  addEventListener('resize', layout);
  if (pick) pick.onchange = () => go([Number(pick.value), 0]);

  // Entra chiuso e piegato dal footer, cresce e si apre; chiudendolo rifà la strada al contrario.
  const run = (to, time, done) => {
    const start = t, mine = {};
    let t0 = 0; // si conta dal primo quadro disegnato: la preparazione non mangia l'inizio
    going = mine;
    const step = now => {
      if (going !== mine) return;
      t0 ||= now;
      const k = Math.min(1, Math.max(0, (now - t0) / time));
      const was = t;
      t = start + (to - start) * k;
      fold.set(t);
      if (to && was < fold.turnAt && t >= fold.turnAt) play('flick');
      if (k < 1) requestAnimationFrame(step); else end();
    };
    const end = () => { if (going === mine) { going = null; done(); } };
    requestAnimationFrame(step);
    setTimeout(end, time + 1200); // scheda in secondo piano
  };
  const opened = () => { going = null; t = 1; fold?.remove(); fold = null; own.classList.remove('folding'); prepare(); };
  play('whoosh');
  if (still.matches) prepare();
  else {
    own.classList.add('folding');
    t = 0;
    fold = makeFold(stage, book, source, sheet(at), chapters[0]);
    fold.set(0);
    own.animate({ backgroundColor: ['transparent', getComputedStyle(own).backgroundColor] }, 700);
    run(1, fold.time, opened);
  }
  const keys = e => {
    if (e.key === 'Escape') { e.stopImmediatePropagation(); shut(); }
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step && e.target.tagName !== 'SELECT') go(beside(step));
    if (e.key === 'Tab') { // si resta tra i pulsanti del giornale
      e.preventDefault();
      const all = [...own.querySelectorAll('.btn:not(:disabled)')];
      all[(all.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
  };
  addEventListener('keydown', keys, true);
  shut = () => {
    shut = view = null;
    removeEventListener('keydown', keys, true);
    removeEventListener('resize', layout);
    from.focus?.({ preventScroll: true });
    if (still.matches) return own.remove();
    own.classList.add('closing');
    drop(true);
    fold ??= makeFold(stage, book, source, sheet(at), chapters[0]);
    const time = 250 + 1150 * t;
    own.animate({ backgroundColor: 'transparent' }, { duration: time, easing: 'ease-in', fill: 'forwards' });
    run(0, time, () => own.remove());
  };
  // Trascinandolo il foglio segue il dito e si incurva; lasciandolo prima di metà strada torna giù.
  // Un tocco sulla metà destra va avanti, sulla sinistra indietro.
  own.onpointerdown = e => { down = e.target.closest('.paper-book') ? { x: e.clientX, y: e.clientY, step: 0 } : null; };
  own.onpointermove = e => {
    if (still.matches) return;
    if (!down || !e.buttons) {
      // fermo, si inclina appena verso il puntatore
      if (e.pointerType === 'mouse' && !flip) { stage.style.setProperty('--ry', `${(e.clientX / innerWidth - .5) * 7}deg`); stage.style.setProperty('--rx', `${(.5 - e.clientY / innerHeight) * 5}deg`); }
      return;
    }
    const by = e.clientX - down.x;
    if (!down.step) {
      const step = -Math.sign(by);
      if (Math.abs(by) < 8 || !beside(step)) return;
      lift(beside(step));
      down.step = step; down.flip = flip;
      try { own.setPointerCapture(e.pointerId); } catch { /* va bene lo stesso */ }
    }
    if (flip !== down.flip) return;
    flip.p = Math.max(0, Math.min(1, -by * down.step / (stage.clientWidth * .8)));
    flip.leaf.set(flip.p);
  };
  const release = e => {
    if (!down) return;
    const { x, y, step, flip: mine } = down;
    down = e.type === 'pointerup' ? down : null;
    if (step) { if (flip === mine) land(e.type === 'pointerup' && flip.p > .22); return; }
    const by = e.clientX - x;
    if (still.matches && Math.abs(by) > 40) go(beside(-Math.sign(by)));
    else if (e.type === 'pointerup' && Math.hypot(by, e.clientY - y) < 10) go(beside(e.clientX < innerWidth / 2 ? -1 : 1));
  };
  own.onpointerup = release;
  own.onpointercancel = release;
  own.onclick = e => {
    const b = e.target.closest('[data-turn]');
    if (b) return go(beside(Number(b.dataset.turn)));
    if (e.target.closest('.primary') || (e.target === own && !down)) shut();
  };
  own.querySelector('.primary').focus({ preventScroll: true });
}
