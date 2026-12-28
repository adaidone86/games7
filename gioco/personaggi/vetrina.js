// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Nel menù: Krogyn e Sponge si danno il cinque e aprono il sipario, poi un Capitalista a caso gioca una carta a caso, reagisce e lascia il posto a un altro.
// Il tempo passa solo mentre il menù si vede e nessuna finestra lo copre.
import { gateFigure, fiving } from './cast.js';
import { handHTML, pose } from '../giocatore/mani.js';
import { play } from '../suoni/suoni.js';
import { FIGURES, nameOf } from './roster.js';
import { MOODS } from './moods.js';

const READ = 5600; // quanto resta la carta, in ms
const FELT = { querela: 'anger', denuncia: 'anger', difesa: 'anger', capro: 'cry' }; // tutte le altre: gioia
const still = matchMedia('(prefers-reduced-motion: reduce)');

// Uno alla volta senza ripetere finché non sono passati tutti, e mai due volte di fila.
function shuffler(all) {
  let left = [], last;
  return () => {
    if (!left.length) left = [...all];
    let i = Math.floor(Math.random() * left.length);
    if (left[i] === last && left.length > 1) i = (i + 1) % left.length;
    return last = left.splice(i, 1)[0];
  };
}

// Davanti al sipario chiuso Krogyn e Sponge si danno il cinque; poi escono e le loro mani tirano le tende.
const GATHERED = .1; // quanto resta della tenda quando è raccolta
const T = { ready: 1000, clap: 1480, bye: 2250, reach: 2650, grip: 3150, pull: 3400, end: 4900 }; // in ms dall'inizio
async function openCurtain(drapes) {
  const half = drapes.clientWidth / 2;
  if (still.matches || !half) return;
  const all = s => [...drapes.querySelectorAll(s)];
  const plays = [];
  // passi: [istante, stile, andatura fino al passo dopo]
  const run = (el, steps, fill = 'both') => {
    const from = steps[0][0], ms = steps.at(-1)[0] - from;
    plays.push(el.animate(steps.map(([t, style, easing = 'ease-in-out']) => ({ ...style, easing, offset: (t - from) / ms })), { delay: from, duration: ms, fill }));
  };
  const at = (ms, fn) => setTimeout(() => { if (drapes.isConnected) fn(); }, ms);
  const move = (x, y, r) => ({ visibility: 'visible', transform: `translate(${x}, ${y}) rotate(${r}deg)` });
  const turn = deg => ({ transform: `rotate(${deg}deg)` });
  all('.pal').forEach((pal, i) => {
    const out = i ? 1 : -1; // Krogyn a sinistra, Sponge a destra
    run(pal, [[0, move(`${out * 6}%`, '105%', 0), 'cubic-bezier(.2, .9, .3, 1.15)'], [480, move(`${out * 6}%`, '0%', 0)], [T.ready, move(`${out * 6}%`, '0%', 0)],
      [T.clap - 130, move(`${out * 9}%`, '1%', out * 5), 'ease-in'], [T.clap, move('0%', '0%', out * -2), 'ease-out'], [T.clap + 110, move(`${out * 2}%`, '2%', out * 2)],
      [T.bye, move(`${out * 2}%`, '0%', 0), 'ease-in'], [T.reach, move(`${out * 14}%`, '108%', out * 6)]]);
    run(pal.querySelector('.p-five-arm'), [[0, turn(-45)], [T.ready - 250, turn(-45)], [T.clap - 130, turn(-8), 'ease-in'], [T.clap, turn(0)], [T.bye - 250, turn(0)], [T.reach, turn(-45)]]);
    run(pal.querySelector('.p-five-fore'), [[0, turn(-110)], [T.ready - 250, turn(-110)], [T.clap - 130, turn(24), 'ease-in'], [T.clap, turn(0)], [T.bye - 250, turn(0)], [T.reach, turn(-110)]]);
    at(T.clap, () => pal.classList.add('mood-joy'));
  });
  run(all('.clap')[0], [[T.clap - 20, { visibility: 'visible', opacity: 1, transform: 'scale(.4)' }, 'ease-out'], [T.clap + 130, { visibility: 'visible', opacity: 1, transform: 'scale(1)' }], [T.clap + 380, { visibility: 'visible', opacity: 1, transform: 'scale(1.05)' }], [T.clap + 560, { visibility: 'visible', opacity: 0, transform: 'scale(1.25)' }]], 'forwards');
  at(T.clap - 20, () => play('slap'));
  at(T.pull + 280, () => play('whoosh'));
  const slack = .8; // il primo strattone apre poco, il secondo tutto
  all('.cloth').forEach(c => run(c, [[0, { transform: 'scaleX(1)' }], [T.pull, { transform: 'scaleX(1)' }], [T.pull + 260, { transform: `scaleX(${slack})` }], [T.pull + 420, { transform: `scaleX(${slack})` }], [T.end, { transform: `scaleX(${GATHERED})` }]]));
  all('.tug').forEach((tug, i) => {
    const out = i ? 1 : -1, x = n => ({ visibility: 'visible', transform: `translateX(${out * n}px)` });
    const layers = tug.querySelectorAll('.mano'), hand = (name, ms) => pose(layers, name, { ms, right: !i, back: true, spot: 'palmo' });
    hand('aperta', 0);
    run(tug, [[T.reach - 100, x(half * 1.6), 'ease-out'], [T.grip, x(0)], [T.pull, x(0)], [T.pull + 260, x(half * (1 - slack))], [T.pull + 420, x(half * (1 - slack))], [T.end, x(half * (1 - GATHERED)), 'ease-in'], [T.end + 300, x(half * 1.6)]]);
    at(T.grip - 40, () => hand('pugno', 180));
    at(T.end, () => hand('aperta', 160));
  });
  await Promise.all(plays.map(a => a.finished.catch(() => {})));
  plays.forEach(a => a.cancel());
  all('.pal').forEach(p => p.classList.remove('mood-joy'));
}

// `cards`: le carte Azione; `draw(chiave)`: il disegno di una carta.
export async function startShowcase(box, cards, draw) {
  box.innerHTML = `<div class="actor" aria-hidden="true"></div>
    <button type="button" class="card3d" data-act="viewCard" data-kind="action"><span class="turning"><span class="card-side front-side"></span>
      <span class="card-side back action" aria-hidden="true"><b>Azione</b><span>SETTEH™</span></span></span></button>
    <div class="told"><b></b><p></p></div>
    <div class="drapes" aria-hidden="true"><i class="cloth"></i><i class="cloth"></i><i class="pelmet"></i>
      <span class="tug">${handHTML().join('')}</span><span class="tug">${handHTML().join('')}</span>
      ${['vip2', 'vip1'].map(id => `<span class="pal"><span class="live">${fiving(id, 'v')}</span></span>`).join('')}
      <svg class="clap" viewBox="-50 -50 100 100"><path d="M0-48 9-24 30-38 24-14 48-6 26 6 38 28 15 23 6 47-6 26-28 38-22 15-48 7-25-5-38-28-15-23Z"/></svg></div>`;
  const [actor, card, told, drapes] = box.children;
  const turning = card.firstChild;
  const screen = box.closest('.screen');
  // Si apre entrando nel menù, non quando ci si torna dalle carte o dall'Amministrazione.
  let closed = false, near = false;
  const raise = async () => { closed = true; box.classList.add('shut'); await openCurtain(drapes); box.classList.remove('shut'); closed = false; };
  new MutationObserver(() => {
    if (screen.hidden) near = ['gallery', 'admin'].some(id => !document.getElementById(id).hidden);
    else if (!near && !closed) raise();
  }).observe(screen, { attributeFilter: ['hidden'] });
  if (!screen.hidden) raise();
  const idle = () => closed || screen.hidden || document.hidden || !!document.querySelector('.overlay:not([hidden])');
  const wait = async ms => {
    for (let left = ms; left > 0;) {
      const step = idle() ? 400 : Math.min(left, 200);
      await new Promise(r => setTimeout(r, step));
      if (!idle()) left -= step;
    }
  };
  const nextFigure = shuffler(FIGURES), nextCard = shuffler(cards);
  for (;;) {
    const who = nextFigure(), what = nextCard();
    actor.className = 'actor away';
    actor.innerHTML = `<div class="live">${gateFigure(who, 'v', 3)}</div>`;
    card.querySelector('.front-side').innerHTML = draw(what.key);
    Object.assign(card.dataset, { key: what.key, name: what.name });
    card.setAttribute('aria-label', `${what.name}. Leggi la carta`);
    told.firstChild.textContent = `${nameOf(who)} gioca ${what.name}`;
    told.lastChild.textContent = what.text;
    if (still.matches) { actor.className = 'actor'; return; } // una scena ferma
    box.classList.add('hush');
    await wait(200);
    actor.classList.remove('away');
    await wait(700);
    actor.classList.add('turn');
    await wait(900);
    box.classList.remove('hush');
    card.animate([
      { opacity: 0, transform: 'translate(-120%, 25%) scale(.28) rotate(-18deg)' }, { opacity: 1, offset: .2 },
      { transform: 'translate(-38%, -4%) scale(.8) rotate(6deg)', offset: .6 }, { opacity: 1, transform: 'none' },
    ], { duration: 950, easing: 'cubic-bezier(.3, .7, .3, 1)' });
    turning.animate([{ transform: 'perspective(900px) rotateY(180deg)' }, { transform: 'perspective(900px) rotateY(180deg)', offset: .35 }, { transform: 'perspective(900px) rotateY(0)' }],
      { duration: 950, easing: 'ease-out' });
    await wait(900);
    const mood = FELT[what.key] ?? 'joy';
    actor.classList.remove('turn');
    actor.classList.add(`mood-${mood}`);
    await wait(MOODS[mood]);
    actor.classList.remove(`mood-${mood}`);
    await wait(READ - MOODS[mood]);
    box.classList.add('hush');
    actor.classList.add('away');
    await wait(520);
  }
}
