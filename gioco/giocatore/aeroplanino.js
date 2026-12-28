// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// L'aeroplanino di carta degli inviti: parte dal pulsante, e torna per schiantarsi o per sparire dietro il tavolo.
import { play } from '../suoni/suoni.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const NOSE = 38; // nel disegno la punta guarda in alto a destra
const SIZE = 74;
const wait = ms => new Promise(r => setTimeout(r, ms));

function launch(clip) {
  const sky = document.createElement('div');
  sky.className = 'sky';
  sky.setAttribute('aria-hidden', 'true');
  if (clip) Object.assign(sky.style, { bottom: 'auto', height: `${clip}px` });
  sky.innerHTML = `<i class="paper-plane" style="width:${SIZE}px"></i>`;
  document.body.append(sky);
  return sky;
}

// Segue una curva tenendo la punta nella direzione del volo.
function fly(plane, [a, b, c, d], { duration, easing = 'linear', from = 1, to = 1, sway = 0 }) {
  const steps = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, u = 1 - t;
    const at = k => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k];
    const to_ = k => 3 * u * u * (b[k] - a[k]) + 6 * u * t * (c[k] - b[k]) + 3 * t * t * (d[k] - c[k]);
    const dx = to_(0), dy = to_(1), left = dx < 0;
    const turn = Math.atan2(dy, dx) * 180 / Math.PI + Math.sin(t * 22) * sway * t;
    // verso sinistra si specchia, così le ali restano in alto
    steps.push({ offset: t, transform: `translate(${at(0) - SIZE / 2}px, ${at(1) - SIZE * .42}px) rotate(${turn}deg) scale(${from + (to - from) * t}, ${(from + (to - from) * t) * (left ? -1 : 1)}) rotate(${NOSE}deg)` });
  }
  return plane.animate(steps, { duration, easing, fill: 'both' }).finished;
}

let away = Promise.resolve(); // un rifiuto fulmineo aspetta che l'aeroplanino sia uscito
export const flyAway = button => (away = leave(button).catch(() => {}));

async function leave(button) {
  if (still.matches) return;
  const r = button.getBoundingClientRect();
  const x = r.right - r.height * .9, y = r.top + r.height / 2, W = innerWidth;
  const sky = launch();
  button.classList.add('flown');
  play('whoosh');
  await fly(sky.firstChild, [[x, y], [x + 150, y + 150], [x + W * .3, y + 130], [W + 90, y - innerHeight * .45]], { duration: 1700, easing: 'cubic-bezier(.45,.05,.7,.6)', from: .8, to: 1.25 });
  sky.remove();
  await wait(250);
  button.classList.remove('flown');
}

const seen = el => el && el.getClientRects().length > 0;

// Rifiutato: perde quota e si pianta sul tavolo.
export async function crash() {
  if (still.matches) return;
  await away;
  const table = document.querySelector('#lobbySeats .table-edge');
  const place = seen(table) ? table : document.querySelector('#lobbyPlayers');
  if (!seen(place)) return; // nel frattempo si è usciti dalla sala
  const r = place.getBoundingClientRect();
  const x = r.left + r.width * .5, y = r.top - 6, W = innerWidth;
  const sky = launch(), plane = sky.firstChild;
  play('whoosh');
  await fly(plane, [[W + 80, r.top * .25], [x + W * .25, -40], [x + 20, -60], [x, y - SIZE * .3]], { duration: 1500, easing: 'cubic-bezier(.4,.3,.8,.7)', sway: 14 });
  play('slap'); play('ruin');
  sky.insertAdjacentHTML('beforeend', `<svg class="bang" style="left:${x}px;top:${y}px" viewBox="-50 -50 100 100"><path d="M0-48 9-24 30-38 24-14 48-6 26 6 38 28 15 23 6 47-6 26-28 38-22 15-48 7-25-5-38-28-15-23Z"/></svg>${[-1, 1, 0].map(k => `<i class="puff" style="left:${x}px;top:${y}px;--to:${k * 60}px"></i>`).join('')}`);
  const end = plane.getAnimations()[0].effect.getKeyframes().at(-1).transform;
  await plane.animate([{ transform: `${end} scale(.7, 1.1)` }, { transform: `${end} rotate(12deg)` }, { transform: `${end} rotate(-9deg)` }, { transform: `${end} rotate(4deg)` }, { transform: end }], { duration: 650 }).finished;
  await wait(500);
  await plane.animate([{ transform: end, opacity: 1 }, { transform: `translateY(${SIZE * .22}px) ${end} rotate(75deg)`, opacity: 1, offset: .5 }, { transform: `translateY(${SIZE * .22}px) ${end} rotate(75deg)`, opacity: 0 }], { duration: 1100, fill: 'forwards' }).finished;
  sky.remove();
}

// Accettato: sparisce dietro il tavolo, e da lì spunta chi è arrivato.
export async function deliver(uid) {
  if (still.matches) return;
  const find = sel => [...document.querySelectorAll(sel)].find(e => (e.dataset.uid || e.dataset.who) === uid);
  const seat = find('#lobbySeats .seat'), W = innerWidth;
  if (seen(seat)) {
    const s = seat.getBoundingClientRect(), edge = document.querySelector('#lobbySeats .table-edge').getBoundingClientRect().top;
    const x = s.left + s.width / 2;
    const timing = { duration: 750, delay: 1650, easing: 'cubic-bezier(.3,1.5,.6,1)', fill: 'backwards' };
    seat.animate({ clipPath: ['inset(-60% -40% 0)', 'inset(-60% -40% 0)'] }, { duration: 2500 });
    seat.querySelector('.figure')?.animate({ translate: ['-50% 105%', '-50% 0'] }, timing);
    find('#lobbySeats .table-edge b')?.animate({ opacity: [0, 1] }, { ...timing, easing: 'ease' });
    const sky = launch(edge + 8);
    play('whoosh');
    await fly(sky.firstChild, [[W + 80, edge * .3], [x + W * .3, edge * .1], [x + 130, edge - 150], [x, edge + SIZE]], { duration: 1600, easing: 'cubic-bezier(.3,.4,.7,.8)' });
    sky.remove();
    play('good');
    return;
  }
  const row = find('#lobbyPlayers li');
  if (!row) return;
  const r = row.getBoundingClientRect(), sky = launch();
  row.animate({ opacity: [0, 1] }, { duration: 400, delay: 1300, fill: 'backwards' });
  play('whoosh');
  await fly(sky.firstChild, [[W + 60, 20], [W * .7, -20], [r.right + 60, r.top - 60], [r.left + 24, r.top + r.height / 2]], { duration: 1400, to: .25 });
  sky.remove();
  play('good');
}
