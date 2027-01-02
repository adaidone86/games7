// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// La carta in grande, in 3D: parte da dove si è toccato e ci ritorna quando si chiude, si inclina seguendo il puntatore e con un tocco mostra il retro.
// Anche il Regolamento è fatto di carte così: ogni mezzo giro verso destra porta avanti, verso sinistra riporta indietro.

import { play } from '../suoni/suoni.js';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const TILT = 24; // gradi, al bordo dello schermo

let view = null;
let angle = 0; // di quanto è girata
let source = null; // da dove è partita: l'elemento toccato e la sua ultima posizione nota

// Il tavolo può essere stato ridisegnato mentre la carta era aperta: si ritrova lo stesso oggetto.
function find({ el }) {
  if (el.isConnected) return el;
  const { ground, pile, card } = el.dataset;
  if (card) return document.querySelector(`#hand [data-card="${CSS.escape(card)}"]`);
  if (ground) return document.querySelector(`[data-ground="${CSS.escape(ground)}"]`) || document.querySelector('[data-pile="action-discard"]');
  return pile ? document.querySelector(`[data-pile="${CSS.escape(pile)}"]`) : null;
}

// Lo spostamento che porta la carta grande sul punto di partenza, rimpicciolita quanto serve.
function toSource(box) {
  const el = find(source);
  const r = (el?.querySelector('svg') || el)?.getBoundingClientRect();
  if (r?.width) source.at = { x: r.left + r.width / 2, y: r.top + r.height / 2, h: el.matches('.card-link') ? 30 : r.height };
  const { x, y, h } = source.at;
  return `translate(${x - innerWidth / 2 - box.dx}px, ${y - innerHeight / 2 - box.dy}px) scale(${h / box.h})`;
}

// Dove sta la carta grande rispetto al centro dello schermo, senza contare l'inclinazione.
function place(box) {
  let [x, y] = [box.offsetWidth / 2, box.offsetHeight / 2];
  for (let e = box; e && e !== view; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
  return { dx: x - innerWidth / 2, dy: y - innerHeight / 2, h: box.offsetHeight };
}

export const pageAt = () => view?.page?.() ?? null; // la pagina del Regolamento aperta
export const viewing = () => !!view; // c'è una carta in grande a schermo

export function closeCard() {
  if (!view) return;
  const old = view;
  const box = old.firstElementChild;
  const back = find(source);
  if (still.matches) old.remove();
  else {
    const to = toSource(place(box));
    ['--rx', '--ry'].forEach(v => box.style.setProperty(v, '0deg'));
    old.classList.add('closing');
    const timing = { duration: 520, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' };
    box.firstElementChild.animate({ transform: [`translate(0, 0) scale(1) rotateY(${angle}deg)`, `${to} rotateY(${Math.ceil(angle / 360) * 360 + 360}deg)`] }, timing);
    old.animate({ backgroundColor: 'transparent' }, timing);
    setTimeout(() => old.remove(), timing.duration);
  }
  view = null;
  back?.focus({ preventScroll: true });
}

// `hint`: la carta è ancora da scoprire. Ha il retro su tutte e due le facce, non si gira e sotto dice come scoprirla.
export function showCard(cardHTML, name, from, hint) {
  closeCard();
  source = { el: from, at: { x: innerWidth / 2, y: innerHeight, h: 60 } };
  view = document.createElement('div');
  view.className = `overlay card-view ${{ market: 'law', figure: 'who' }[from.dataset.kind] ?? ''}`;
  const back = cls => cardBack(from.dataset.kind || 'action', `card-side ${cls}`);
  view.innerHTML = `<div class="card3d" role="dialog" aria-modal="true"><div class="turning">
      ${hint ? back('front') : `<div class="card-side">${cardHTML}<i class="shine"></i></div>`}
      ${back('')}
    </div></div>
    <p class="card-rule"></p>
    <p class="card-view-hint">Muovi per inclinarla, tocca la carta per girarla</p>
    <button type="button" class="btn primary">Chiudi</button>`;
  // Sulle carte originali alcune regole sono superate: sotto si legge sempre quella in uso.
  view.querySelector('.card-rule').textContent = `Regola in uso: ${view.querySelector('.ctext, .newspaper > p:last-child')?.textContent}`;
  if (hint || from.dataset.kind === 'figure') view.querySelector('.card-rule').remove(); // i personaggi non hanno regole
  const box = enter(name);
  let down = [0, 0];
  view.onpointerdown = e => { down = [e.clientX, e.clientY]; };
  view.onclick = e => {
    if (e.detail && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return; // l'ha trascinata, non toccata
    if (e.target.closest('.card3d')) angle = hint ? 0 : box.classList.toggle('flipped') ? 180 : 0;
    else closeCard();
  };
  if (still.matches) view.querySelector('.card-view-hint').textContent = 'Tocca la carta per girarla';
  if (hint) { view.classList.add('unseen'); view.querySelector('.card-view-hint').textContent = hint; }
  view.querySelector('.btn').focus({ preventScroll: true });
}

export const cardBack = (kind, cls) => `<div class="${cls} back ${kind}" aria-hidden="true"><b>${{ market: 'Mercato', figure: 'Capitalisti' }[kind] ?? 'Azione'}</b><span>SETTEH™</span></div>`;

// La carta entra girando dal punto toccato, poi segue il puntatore.
function enter(name) {
  angle = 0;
  document.body.append(view);
  play('whoosh');
  const box = view.firstElementChild;
  box.setAttribute('aria-label', name);
  if (!still.matches) {
    const timing = { duration: 750, easing: 'cubic-bezier(.2, .8, .3, 1)' };
    box.firstElementChild.animate({ transform: [`${toSource(place(box))} rotateY(-360deg)`, 'translate(0, 0) scale(1) rotateY(0deg)'] }, timing);
    view.animate({ backgroundColor: ['transparent', getComputedStyle(view).backgroundColor] }, timing);
  }
  const tilt = (x, y) => { // da -1 a 1, dal centro della carta
    box.style.setProperty('--ry', `${x * TILT}deg`);
    box.style.setProperty('--rx', `${-y * TILT}deg`);
    box.style.setProperty('--sx', `${50 + x * 50}%`);
    box.style.setProperty('--sy', `${50 + y * 50}%`);
  };
  if (!still.matches) {
    view.onpointermove = e => {
      const r = view.getBoundingClientRect();
      const limit = v => Math.max(-1, Math.min(1, v));
      tilt(limit((e.clientX - r.width / 2) / (r.width * .35)), limit((e.clientY - r.height / 2) / (r.height * .5)));
    };
    view.onpointerleave = () => tilt(0, 0);
  }
  return box;
}

// Divide il testo su tante carte quante ne servono: un titolo non resta mai solo in fondo.
function deal(blocks, body) {
  const pages = [];
  let page = [];
  const fits = list => { body.innerHTML = list.join(''); return body.scrollHeight <= body.clientHeight; };
  for (const b of blocks) {
    if (page.length && !fits([...page, b])) {
      const title = [];
      while (page.length > 1 && /^<h[34]/.test(page.at(-1))) title.unshift(page.pop());
      pages.push(page);
      page = title;
    }
    page.push(b);
  }
  return [...pages, page].map(p => p.join(''));
}

// Dal testo ai pezzi che si possono dividere: titoli, paragrafi e singole voci degli elenchi.
export function toBlocks(html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  return [...t.content.children].flatMap(el => (el.tagName === 'UL' ? [...el.children].map(li => `<p class="dot">${li.innerHTML}</p>`) : [el.outerHTML]));
}

// I capitoli si leggono di seguito, girando la carta. Ognuno ha: name (il titolo in alto),
// note (accanto al numero di pagina, facoltativa) e blocks.
export function showPages(chapters, from, start = 0) {
  closeCard();
  source = { el: from, at: { x: innerWidth / 2, y: innerHeight, h: 60 } };
  const side = cls => `<div class="card-side ${cls}"><div class="rule-card"><h2></h2><div class="rule-text"></div><b class="rule-page"></b></div><i class="shine"></i></div>`;
  view = document.createElement('div');
  view.className = 'overlay card-view rules';
  view.innerHTML = `<div class="card3d" role="dialog" aria-modal="true"><div class="turning">${side('')}${side('behind')}</div></div>
    <p class="card-view-hint">Gira la carta verso destra per andare avanti, verso sinistra per rileggere</p>
    <div class="rule-nav"><button type="button" class="btn" data-turn="-1" aria-label="Carta precedente">◀</button><button type="button" class="btn primary">Chiudi</button><button type="button" class="btn" data-turn="1" aria-label="Carta successiva">▶</button></div>`;
  const box = enter(chapters[0].name);
  const own = view;
  const turning = box.firstElementChild;
  const sides = [...turning.children];
  let [at, pages, drag] = [0, [], null];

  const write = (el, n) => {
    const { chapter, html, count } = pages[n];
    el.querySelector('h2').textContent = chapters[chapter].name;
    el.querySelector('.rule-text').innerHTML = html;
    el.querySelector('.rule-page').textContent = [chapters[chapter].note, count].filter(Boolean).join(' · ');
  };
  // Le due facce si alternano: quella in vista è la prima quando la carta ha fatto giri interi.
  const facing = () => sides[Math.abs(angle / 180) % 2];
  const settle = () => {
    write(facing(), at);
    sides.forEach(s => s.toggleAttribute('inert', s !== facing()));
    turning.style.transform = `rotateY(${angle}deg)`;
    own.querySelector('[data-turn="-1"]').disabled = at === 0;
    own.querySelector('[data-turn="1"]').disabled = at === pages.length - 1;
  };
  const layout = () => {
    if (!own.isConnected) return removeEventListener('resize', layout);
    // cambiando misura si resta nello stesso capitolo, allo stesso punto
    const { chapter = 0, n = 0, of = 1 } = pages[at] || {};
    const body = sides[0].querySelector('.rule-text');
    pages = chapters.flatMap((c, i) => deal(c.blocks, body).map((html, k, all) => ({ chapter: i, html, n: k, of: all.length, count: `${k + 1} di ${all.length}` })));
    const first = pages.findIndex(p => p.chapter === chapter);
    at = first + Math.min(pages[first].of - 1, Math.floor(n / of * pages[first].of));
    settle();
  };
  const go = to => {
    if (!pages[to] || to === at) return settle();
    angle += Math.sign(to - at) * 180;
    at = to;
    play('flick');
    settle();
    if (own.contains(document.activeElement) && !document.activeElement.disabled) return;
    own.querySelector('.primary').focus({ preventScroll: true });
  };
  const turn = step => go(at + step);
  view.turn = turn;
  view.page = () => at;
  layout();
  if (pages[start]) { at = start; settle(); }
  document.fonts?.ready.then(() => own === view && layout());
  addEventListener('resize', layout);

  // Trascinandola la carta segue il dito e mostra già la pagina che sta arrivando.
  own.addEventListener('pointerdown', e => { if (e.target.closest('.card3d')) drag = { x: e.clientX, y: e.clientY, by: 0 }; });
  own.addEventListener('pointermove', e => {
    if (!drag || still.matches) return;
    drag.by = e.clientX - drag.x;
    const step = Math.sign(drag.by);
    const next = pages[at + step];
    if (next !== undefined && step) write(sides.find(s => s !== facing()), at + step);
    turning.style.transition = 'none';
    turning.style.transform = `rotateY(${angle + Math.max(-1, Math.min(1, drag.by / box.offsetWidth)) * (next === undefined ? 25 : 150)}deg)`;
  });
  const drop = e => {
    if (!drag) return;
    const by = e.type === 'pointerup' ? e.clientX - drag.x : 0;
    const moved = Math.hypot(by, e.clientY - drag.y) > 10;
    drag = null;
    turning.style.transition = '';
    if (Math.abs(by) > 40) turn(Math.sign(by));
    else {
      settle();
      if (!moved && e.type === 'pointerup') turn(e.clientX < innerWidth / 2 ? -1 : 1); // un tocco: metà destra avanti, metà sinistra indietro
    }
    own.dataset.dragged = '1';
    setTimeout(() => delete own.dataset.dragged);
  };
  own.addEventListener('pointerup', drop);
  own.addEventListener('pointercancel', drop);
  own.onclick = e => {
    const b = e.target.closest('[data-turn]');
    if (b) turn(Number(b.dataset.turn));
    else if (!own.dataset.dragged && !e.target.closest('.card3d') && (e.target === own || e.target.closest('.primary'))) closeCard();
  };
  own.querySelector('.primary').focus({ preventScroll: true });
}

addEventListener('keydown', e => {
  if (!view) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); closeCard(); }
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (step) view?.turn?.(step);
  if (e.key === 'Tab') { // si resta tra i pulsanti della carta
    e.preventDefault();
    const all = [...view.querySelectorAll('.btn:not(:disabled)')];
    all[(all.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
  }
}, true);
