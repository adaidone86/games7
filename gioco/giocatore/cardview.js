// La carta in grande, in 3D: entra girando, si inclina seguendo il puntatore e con un tocco mostra il retro.

const still = matchMedia('(prefers-reduced-motion: reduce)');
const TILT = 24; // gradi, al bordo dello schermo

let view = null;
let returnTo = null;

export function closeCard() {
  if (!view) return;
  view.remove();
  view = null;
  if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
}

export function showCard(cardHTML, name, from) {
  closeCard();
  returnTo = from;
  view = document.createElement('div');
  view.className = 'overlay card-view';
  view.innerHTML = `<div class="card3d" role="dialog" aria-modal="true"><div class="turning">
      <div class="card-side">${cardHTML}<i class="shine"></i></div>
      <div class="card-side back" aria-hidden="true"><b>7</b><span>SETTEH™</span></div>
    </div></div>
    <p class="card-view-hint">Muovi per inclinarla, tocca la carta per girarla</p>
    <button type="button" class="btn primary">Chiudi</button>`;
  document.body.append(view);

  const box = view.firstElementChild;
  box.setAttribute('aria-label', name);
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
