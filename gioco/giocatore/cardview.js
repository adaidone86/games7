// La carta in grande, in 3D: parte da dove si è toccato e ci ritorna quando si chiude, si inclina seguendo il puntatore e con un tocco mostra il retro.

import { play } from '../suoni/suoni.js';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const TILT = 24; // gradi, al bordo dello schermo

let view = null;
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

export function closeCard() {
  if (!view) return;
  const old = view;
  const box = old.firstElementChild;
  const back = find(source);
  if (still.matches) old.remove();
  else {
    const to = toSource(place(box));
    const turned = box.classList.contains('flipped');
    ['--rx', '--ry'].forEach(v => box.style.setProperty(v, '0deg'));
    old.classList.add('closing');
    const timing = { duration: 520, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' };
    box.firstElementChild.animate({ transform: [`translate(0, 0) scale(1) rotateY(${turned ? 180 : 0}deg)`, `${to} rotateY(360deg)`] }, timing);
    old.animate({ backgroundColor: 'transparent' }, timing);
    setTimeout(() => old.remove(), timing.duration);
  }
  view = null;
  back?.focus({ preventScroll: true });
}

export function showCard(cardHTML, name, from) {
  closeCard();
  source = { el: from, at: { x: innerWidth / 2, y: innerHeight, h: 60 } };
  view = document.createElement('div');
  view.className = `overlay card-view ${from.dataset.kind === 'market' ? 'law' : ''}`;
  view.innerHTML = `<div class="card3d" role="dialog" aria-modal="true"><div class="turning">
      <div class="card-side">${cardHTML}<i class="shine"></i></div>
      <div class="card-side back ${from.dataset.kind || 'action'}" aria-hidden="true"><b>${from.dataset.kind === 'market' ? 'Mercato' : 'Azione'}</b><span>SETTEH™</span></div>
    </div></div>
    <p class="card-rule"></p>
    <p class="card-view-hint">Muovi per inclinarla, tocca la carta per girarla</p>
    <button type="button" class="btn primary">Chiudi</button>`;
  // Sulle carte originali alcune regole sono superate: sotto si legge sempre quella in uso.
  view.querySelector('.card-rule').textContent = `Regola in uso: ${view.querySelector('.ctext, .newspaper > p:last-child')?.textContent}`;
  document.body.append(view);
  play('whoosh');

  const box = view.firstElementChild;
  box.setAttribute('aria-label', name);
  if (!still.matches) {
    const timing = { duration: 750, easing: 'cubic-bezier(.2, .8, .3, 1)' };
    box.firstElementChild.animate({ transform: [`${toSource(place(box))} rotateY(-360deg)`, 'translate(0, 0) scale(1) rotateY(0deg)'] }, timing);
    view.animate({ backgroundColor: ['transparent', getComputedStyle(view).backgroundColor] }, timing);
  }
  let flipped = false;
  const tilt = (x, y) => { // da -1 a 1, dal centro della carta
    box.style.setProperty('--ry', `${x * TILT}deg`);
    box.style.setProperty('--rx', `${-y * TILT}deg`);
    box.style.setProperty('--sx', `${50 + x * 50}%`);
    box.style.setProperty('--sy', `${50 + y * 50}%`);
  };
  if (still.matches) view.querySelector('.card-view-hint').textContent = 'Tocca la carta per girarla';
  else {
    view.onpointermove = e => {
      const r = view.getBoundingClientRect();
      const limit = v => Math.max(-1, Math.min(1, v));
      tilt(limit((e.clientX - r.width / 2) / (r.width * .35)), limit((e.clientY - r.height / 2) / (r.height * .5)));
    };
    view.onpointerleave = () => tilt(0, 0);
  }
  let down = [0, 0];
  view.onpointerdown = e => { down = [e.clientX, e.clientY]; };
  view.onclick = e => {
    if (e.detail && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return; // l'ha trascinata, non toccata
    if (e.target.closest('.card3d')) box.classList.toggle('flipped', flipped = !flipped);
    else closeCard();
  };
  view.querySelector('.btn').focus({ preventScroll: true });
}

addEventListener('keydown', e => {
  if (!view) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); closeCard(); }
  if (e.key === 'Tab') e.preventDefault(); // c'è un solo pulsante
}, true);
