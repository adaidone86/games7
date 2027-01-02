// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Animazioni della partita: confronta la situazione nuova con la precedente e mette in scena
// ciò che è cambiato. Solo grafica: non blocca i tocchi e non modifica la partita.
import { sayOutcome } from './esiti.js';
import { holds } from './holds.js';
import { pose, handHTML } from './mani.js';
import { coinHTML } from '../tavolo/loot.js';
import * as vault from '../tavolo/vault.js';
import * as moods from '../personaggi/moods.js';
import { play } from '../suoni/suoni.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = id => document.getElementById(id);
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9], 7: [1, 3, 4, 5, 6, 7, 9] };

let last = null;
let queue = [];
let playing = false;

const pipsHTML = n => Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[n].includes(i + 1) ? 'on' : ''}"></i>`).join('');
const dieHTML = n => `<div class="big-die">${pipsHTML(n)}</div>`;

// ---------------------------------------------------------------- scena centrale

function enqueue(scene) {
  queue.push(scene);
  if (queue.length > 4) queue.splice(Math.max(0, queue.findIndex(s => !s.keep)), 1); // gli annunci non si saltano
  if (!playing) playNext();
}

let show = 0; // cambia quando le scene vengono interrotte: quella vecchia non prosegue la coda
async function playNext() {
  const mine = show;
  const scene = queue.shift();
  if (!scene) { playing = false; return; }
  playing = true;
  const el = document.createElement('div');
  el.className = 'scene';
  el.innerHTML = scene.html;
  $('stage').append(el);
  try { await scene.run(el); } catch { /* animazione interrotta */ }
  el.remove();
  if (mine === show) playNext();
}
// Interrompe subito la scena in corso e quelle in attesa.
export function stop() {
  show++;
  laws = 0;
  playing = false;
  queue = [];
  lastDraw?.start(); lastDraw = null;
  landing.clear(); hideLanding();
  $('stage').replaceChildren();
}

const wait = ms => new Promise(r => setTimeout(r, ms));
// In una scheda in secondo piano le animazioni si fermano: non aspettarle all'infinito.
const done = (animation, ms) => Promise.race([animation.finished, wait(ms)]).catch(() => {});
const leave = el => done(el.animate({ opacity: [1, 0], transform: ['none', 'translateY(-24px)'] }, { duration: 180, fill: 'forwards' }), 250);

// Cambia le facce del dado `el` per un po', senza ripetere due volte la stessa.
async function tumble(el, times, ms, start) {
  for (let i = 0; i < times; i++) {
    el.innerHTML = pipsHTML(1 + (start + i) % 7);
    await wait(ms);
  }
}

// Il dado lo tira una mano: lo prende dal tavolo, lo agita e lo lancia.
// La mia arriva dal basso, quella dei rivali e del Mercato dall'alto.
function dice(value, purpose, mine) {
  const [under, over] = handHTML();
  enqueue({
    html: `<div class="play throw ${mine ? '' : 'rival'}">${under}${dieHTML(1 + value % 7)}${over}</div><p class="caption"></p>`,
    async run(el) {
      const hands = document.querySelector('.hands');
      const from = mine ? 1 : -1;
      const side = mine && holds() === 'sinistra' ? 1 : -1; // da che lato arriva il braccio
      const group = el.firstElementChild;
      const die = group.querySelector('.big-die');
      const arms = [...group.querySelectorAll('.mano')];
      const caption = el.querySelector('.caption');
      const table = `translateY(${from * 16}vh)`; // dove sta il dado prima del lancio
      const out = `${from * side * 22}vw ${from * 85}vh`;
      caption.textContent = purpose || '';
      caption.style.visibility = 'hidden'; // finché il dado è sul tavolo lo coprirebbe
      const grab = (name, ms) => pose(arms, name, { back: true, right: mine ? side > 0 : false, spot: 'palmo', ms });
      grab('riposo');
      hands.classList.toggle('away', mine);
      try {
        // il dado è sul tavolo e la mano va a prenderlo
        group.style.transform = table;
        die.style.scale = '.55';
        const reach = arms.map(m => m.animate({ translate: [out, '0 0'] }, { duration: 480, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' }));
        await Promise.race([reach[0].ready, wait(800)]); // il primo disegno della mano può farsi attendere
        grab('aperta', 260);
        await done(reach[0], 600);
        // la mano lo copre tutto, poi si chiude: da qui il dado è nel pugno
        grab('pugno', 200);
        await wait(210);
        die.style.visibility = 'hidden';
        // lo solleva
        await done(group.animate({ transform: [table, 'translateY(0) rotate(0)'] }, { duration: 240, easing: 'ease-out', fill: 'forwards' }), 350);
        // agita la mano
        play('shake');
        const shake = group.animate(
          { transform: ['none', `translate(-26px, ${from * 12}px) rotate(-13deg)`, 'translate(0, -10px)', `translate(26px, ${from * 12}px) rotate(13deg)`, 'none'] },
          { duration: 250, iterations: 3, easing: 'linear' });
        await done(shake, 900);
        play('roll');
        grab('aperta', 130);
        await wait(70);
        die.style.visibility = '';
        // lo lancia: la mano si ritira mentre il dado rotola e si ferma
        caption.style.visibility = '';
        arms.forEach(m => m.animate({ translate: ['0 0', out] }, { duration: 460, delay: 60, easing: 'ease-in', fill: 'forwards' }));
        die.style.scale = '1';
        const roll = die.animate({
          transform: ['none', `translate(${-side * 5}vw, ${-from * 15}vh) rotate(${-side * 260}deg)`, `translate(${-side * 9}vw, ${from * 5}vh) rotate(${-side * 520}deg)`, `translate(${-side * 4}vw, ${-from * 3}vh) rotate(${-side * 640}deg)`, `rotate(${-side * 720}deg)`],
          scale: ['.55', '.95', '1', '1.04', '1'],
        }, { duration: 760, easing: 'ease-out' });
        await Promise.all([done(roll, 900), tumble(die, 8, 85, value + 2)]);
      } finally { hands.classList.remove('away'); }
      die.innerHTML = pipsHTML(value);
      play('land');
      caption.textContent = `${purpose ? `${purpose}: ` : ''}${value}`;
      await wait(800);
      await leave(el);
    },
  });
}

// Due mani prendono il mazzo dal tavolo, lo tagliano, incastrano le due metà carta per carta e lo rimettono a posto.
const RIFFLE = 16; // carte disegnate
function shuffle(kind) {
  const name = kind === 'action' ? 'Azione' : 'Mercato';
  const [leftUnder, leftOver] = handHTML('sin'), [rightUnder, rightOver] = handHTML('des');
  enqueue({
    html: `<div class="riffle ${kind}">${leftUnder}${rightUnder}${`<b class="dorso"><span>${name}</span></b>`.repeat(RIFFLE)}${leftOver}${rightOver}</div><p class="caption">Si mescola il mazzo ${name}</p>`,
    async run(el) {
      const hands = document.querySelector('.hands');
      const root = el.firstElementChild;
      let cards = [...root.querySelectorAll('.dorso')]; // dal fondo alla cima
      const w = cards[0].offsetWidth;
      const arms = { '-1': [...root.querySelectorAll('.sin')], 1: [...root.querySelectorAll('.des')] };
      const move = (node, transform, duration, options = {}) => node.animate({ transform }, { duration, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards', ...options });
      const at = (x, y, r = 0) => `translate(${x}px, ${y}px) rotate(${r}deg)`;
      const arm = (side, x, y, r, ms, options) => arms[side].map(m => move(m, `${at(side * x, y, side * r)} ${m.dataset.base}`, ms, options))[0];
      for (const side of [-1, 1]) for (const m of arms[side]) m.dataset.base = side < 0 ? 'rotate(26deg)' : 'rotate(-26deg)';
      for (const side of [-1, 1]) pose(arms[side], 'riposo', { back: true, right: side > 0, spot: 'palmo' });
      const HELD = w * .86; // la mano tiene il bordo esterno
      const deckAt = k => at(0, -k * 1.5);
      cards.forEach((c, k) => { c.style.transform = deckAt(k); });
      for (const side of [-1, 1]) for (const m of arms[side]) m.style.transform = `${at(side * w * 4, w * 4, 0)} ${m.dataset.base}`;
      const spot = pile(`${kind}-deck`)?.firstElementChild;
      const a = spot && centre(spot), b = centre(root);
      const home = a && b ? `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${a.w / w})` : 'scale(.6)';
      $('piles').classList.add(`mixing-${kind}`);
      hands.classList.add('away');
      try {
        await done(root.animate({ transform: [home, 'none'] }, { duration: 420, easing: 'cubic-bezier(.3,.7,.3,1)' }), 600);
        arm(-1, HELD, 0, 0, 340); await done(arm(1, HELD, 0, 0, 340), 500);
        for (const pace of [1, .75]) {
          // taglia: la metà sotto a sinistra, quella sopra a destra
          const half = RIFFLE / 2;
          const packs = { '-1': cards.slice(0, half), 1: cards.slice(half) };
          const APART = w * .72;
          for (const side of [-1, 1]) {
            packs[side].forEach((c, j) => move(c, at(side * APART, -j * 2.4, side * 13), 260 * pace));
            arm(side, APART + HELD, 0, 13, 260 * pace);
          }
          await wait(300 * pace);
          // le carte cadono una da una, un po' da una parte e un po' dall'altra
          cards = packs[-1].flatMap((c, j) => [c, packs[1][j]]);
          let fall;
          play('riffle', pace);
          cards.forEach((c, k) => {
            const side = k % 2 ? 1 : -1, j = k >> 1;
            c.style.zIndex = 10 + k;
            fall = c.animate([
              { transform: at(side * APART, -j * 2.4, side * 13) },
              { transform: at(side * w * .42, -w * .3 - k * 1.5, side * 7), offset: .5 },
              { transform: at(side * w * .13, -k * 1.5, side * 3) },
            ], { duration: 230 * pace, delay: k * 58 * pace, easing: 'ease-in', fill: 'forwards' });
          });
          for (const side of [-1, 1]) arms[side].forEach(m => m.animate({ translate: ['0 0', `0 ${-w * .07}px`, '0 0'] }, { duration: 150 * pace, iterations: 6 }));
          await done(fall, 1700);
          // le mani stringono e pareggiano il mazzo
          arm(-1, HELD, 0, 0, 170 * pace); arm(1, HELD, 0, 0, 170 * pace);
          cards.forEach((c, k) => move(c, deckAt(k), 170 * pace));
          await wait(210 * pace);
        }
        // lo riportano al suo posto
        for (const side of [-1, 1]) arm(side, w * 4, w * 4, 0, 380, { easing: 'ease-in' });
        await wait(120);
        el.querySelector('.caption').style.visibility = 'hidden';
        await done(root.animate({ transform: ['none', home] }, { duration: 380, easing: 'ease-in', fill: 'forwards' }), 550);
      } finally {
        hands.classList.remove('away');
        $('piles').classList.remove(`mixing-${kind}`);
      }
    },
  });
}

// La carta la porta la mano libera: la mia dal basso, quella dei rivali dall'alto.
// La carta che sta arrivando a terra resta nascosta finché non si posa.
const landing = new Set();
const landingStyle = document.head.appendChild(document.createElement('style'));
function hideLanding() {
  landingStyle.textContent = [...landing].map(id => `[data-ground="${CSS.escape(id)}"]{visibility:hidden}`).join('');
}

function card(html, who, mine, ground) {
  if (ground) { landing.add(ground); hideLanding(); }
  const [under, over] = handHTML();
  enqueue({
    html: `<div class="play ${mine ? '' : 'rival'}">${under}${html}${over}</div><p class="caption"></p>`,
    async run(el) {
      const hands = document.querySelector('.hands');
      const from = mine ? 1 : -1;
      const side = mine && holds() === 'sinistra' ? 1 : -1; // da che lato arriva il braccio
      const caption = el.querySelector('.caption');
      caption.textContent = who;
      const arms = el.querySelectorAll('.mano');
      const right = mine && side > 0;
      pose(arms, 'pizzico', { right }); // la tiene dal bordo alto
      play('whoosh');
      caption.style.visibility = 'hidden';
      hands.classList.toggle('away', mine);
      try {
        await done(el.firstElementChild.animate(
          { transform: [`translate(${from * side * 8}vw, ${from * 62}vh) rotate(${from * side * 16}deg)`, 'rotate(-2deg)'] },
          { duration: 520, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }), 1500);
        caption.style.visibility = '';
        await wait(300);
        pose(arms, 'lascia', { right, ms: 140 });
        await wait(110);
        arms.forEach(m => m.animate(
          { translate: ['0 0', mine ? `${side * 60}vw 70vh` : '0 -110vh'] }, { duration: 480, easing: 'ease-in', fill: 'forwards' }));
        await wait(480);
      } finally { hands.classList.remove('away'); }
      await wait(500);
      // Si posa a terra, tra i mazzi.
      const played = el.querySelector('.card');
      const target = ground && document.querySelector(`[data-ground="${CSS.escape(ground)}"]`);
      const a = centre(played);
      const b = target && centre(target);
      const land = () => { landing.delete(ground); hideLanding(); };
      if (!a || !b) { land(); return leave(el); }
      caption.style.visibility = 'hidden';
      await done(played.animate({ translate: ['0 0', `${b.x - a.x}px ${b.y - a.y}px`], scale: [1, b.w / a.w] }, { duration: 420, easing: 'ease-in', fill: 'forwards' }), 600);
      land();
      play('slap');
    },
  });
}

// Chi paga allunga il braccio dal suo posto e spinge le monete verso chi le riceve: { from, to, coins },
// con `to` = 'market' per il Mercato. Se pagano in tanti, ognuno parte e si muove con i suoi tempi.
const seatOf = u => document.querySelector(`#seats .seat[data-uid="${CSS.escape(u)}"]`);
async function push(el, list, uid) {
  const edge = document.querySelector('#seats .table-edge')?.getBoundingClientRect();
  const loot = document.querySelector('#loot [data-grab="coins"] svg');
  // chi fa il Mercato incassa e paga dal suo lato del tavolo
  const top = $('game').classList.contains('as-super') && document.querySelector('.tabletop').getBoundingClientRect();
  const mine = top ? { x: top.x + top.width / 2, y: top.bottom - top.height * .2, w: 60 } : loot && centre(loot);
  if (!edge?.width || !mine || calm.matches) return;
  el.classList.add('pushing');
  const box = el.getBoundingClientRect();
  const spot = u => {
    if (u === uid) return mine;
    if (u === 'market') return centre(document.querySelector('#stand .stall') ?? $('stand'));
    const seat = seatOf(u) && centre(seatOf(u));
    return seat && { x: seat.x, y: edge.bottom + 8, w: seat.w };
  };
  const hands = document.querySelector('.hands');
  if (list.some(g => g.from === uid)) hands.classList.add('away');
  try { await Promise.all(list.map((g, i) => arm(g, i))); } finally { hands.classList.remove('away'); }

  async function arm({ from, to, coins }, i) {
    const a = spot(from), b = spot(to);
    if (!a || !b) return;
    const me = from === uid;
    const m = me ? hands.querySelector('.mano').clientWidth || 150 : Math.min(150, a.w * 1.25);
    const coin = m * .3;
    // la spalla: dietro il bordo del tavolo per gli avversari, in basso per chi guarda
    const base = me ? { x: a.x + (holds() === 'sinistra' ? -40 : 40), y: innerHeight + 40 } : { x: a.x, y: edge.top };
    const start = me ? a : { x: a.x, y: edge.bottom + coin * .5 };
    const deep = Math.min(120, (innerHeight - edge.bottom) * .34); // tra vicini le monete passano comunque dal tavolo
    const mid = me ? { x: a.x + (b.x - a.x) * .5, y: a.y + (b.y - a.y) * .5 } : { x: a.x + (b.x - a.x) * .42, y: to === uid ? start.y + (b.y - start.y) * .5 : start.y + deep };
    const turn = p => Math.atan2(p.x - base.x, base.y - p.y) * 180 / Math.PI;
    const near = d => (d < 0 && !me ? d + 360 : d); // il braccio non fa il giro largo
    const at = p => `translate(${(p.x - box.left).toFixed(1)}px, ${(p.y - box.top).toFixed(1)}px) rotate(${near(turn(p)).toFixed(1)}deg)`;
    const lay = p => `translate(${(p.x - box.left).toFixed(1)}px, ${(p.y - box.top).toFixed(1)}px)`;
    const hidden = me ? { x: base.x, y: base.y + m } : { x: base.x, y: base.y - m * .1 };
    const node = document.createElement('div');
    node.className = 'push';
    node.style.cssText = `--m:${m.toFixed(0)}px;--coin:${coin.toFixed(0)}px${me ? '' : `;clip-path:inset(${(edge.top - box.top).toFixed(0)}px 0 0)`}`;
    const [under, over] = handHTML();
    node.innerHTML = `<div class="reach">${under}${over}</div><div class="stake">${Array.from({ length: Math.min(coins, 5) }, (_, n) => coinHTML(n)).join('')}</div>`;
    const [reach, stake] = node.children;
    reach.style.transform = me ? `${lay(hidden)} rotate(0deg)` : `${lay(hidden)} rotate(180deg)`;
    stake.style.transform = lay(me ? start : hidden);
    el.append(node);
    pose(reach.querySelectorAll('.mano'), 'riposo', { right: me ? holds() === 'sinistra' : i % 2 === 0, back: true, spot: 'punte' });
    const pace = me ? 1 : .9 + (i * .618 % 1) * .35;
    const move = (e, frames, ms, easing, delay = 0) => e.animate({ transform: frames }, { duration: ms * pace, delay, easing, fill: 'forwards' });
    if (i) await wait(110 * i + (i * .37 % 1) * 160);
    const rest = reach.style.transform;
    const come = move(reach, [rest, at(start)], 340, 'ease-out');
    if (!me) move(stake, [lay(hidden), lay(start)], 340, 'ease-out');
    await done(come, 700);
    play('coin');
    move(stake, [lay(start), lay(mid)], 480, 'cubic-bezier(.4,0,.5,1)');
    await done(move(reach, [at(start), at(mid)], 480, 'cubic-bezier(.4,0,.5,1)'), 900);
    // un'ultima spinta: le monete scivolano da sole fino a chi le riceve e la mano torna indietro
    const back = move(reach, [at(mid), at(start), rest], 520, 'ease-in-out', 60);
    const goal = to === uid || to === 'market' ? b : { x: b.x, y: edge.bottom - coin * .2 };
    await done(stake.animate({ transform: [lay(mid), lay(goal), lay(goal)], opacity: [1, 1, 0], offset: [0, .8, 1] }, { duration: 460 * pace, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' }), 800);
    await done(back, 800);
  }
}

// Quello che pago io al Mercato.
const pay = (n, uid) => enqueue({ html: '', run: el => push(el, [{ from: uid, to: 'market', coins: n }], uid) });

// Il dito indica il Capitalista scelto e lo tocca due volte.
let pointing = null;
export async function pointAt(el) {
  const spot = el && centre(el);
  if (!spot || calm.matches) return;
  pointing?.remove();
  const right = holds() === 'sinistra';
  const node = pointing = document.createElement('div');
  node.className = 'point';
  node.innerHTML = handHTML().join('');
  node.style.cssText = `left:${spot.x}px;top:${spot.y}px`;
  $('stage').append(node);
  pose(node.children, 'indice', { back: true, right, spot: 'dito' });
  const hands = document.querySelector('.hands');
  hands.classList.add('away');
  const low = `${right ? 12 : -12}vw 80vh`;
  await done(node.animate([
    { translate: low, easing: 'cubic-bezier(.2,.8,.3,1)' }, { translate: '0 14px', offset: .3 }, { translate: '0 0', offset: .4 }, { translate: '0 14px', offset: .5 },
    { translate: '0 0', offset: .6 }, { translate: '0 10px', offset: .72, easing: 'ease-in' }, { translate: low },
  ], { duration: 1050 }), 1300);
  node.remove();
  if (pointing !== node) return; // ne è partita un'altra
  pointing = null;
  hands.classList.remove('away');
}

// La mano libera va a prendere la carta scelta; senza carta scelta torna a riposo.
export function placeHands() {
  const hands = document.querySelector('.hands');
  const chosen = hands.querySelector('.card.selected, .loot-item[aria-pressed="true"]');
  const isCard = !!chosen?.matches('.card');
  hands.classList.toggle('holding', !!chosen);
  hands.classList.toggle('picking', isCard);
  const left = holds() === 'sinistra'; // la mano che tiene le carte; l'altra gioca
  pose(hands.querySelectorAll('.regge'), 'ventaglio', { right: !left });
  free(!chosen ? 'riposo' : isCard ? 'pizzico' : 'pugno');
  if (!chosen?.offsetParent) return; // niente da afferrare, o mani nascoste
  const base = chosen.offsetParent === hands ? { offsetLeft: 0, offsetTop: 0 } : chosen.offsetParent;
  hands.style.setProperty('--cx', `${base.offsetLeft + chosen.offsetLeft + chosen.offsetWidth * (!isCard ? .5 : left ? .95 : .05)}px`);
  hands.style.setProperty('--cy', `${base.offsetTop + chosen.offsetTop + chosen.offsetHeight * (isCard ? .2 : 1)}px`);
}
addEventListener('resize', placeHands);
// La mano libera, dal dorso; quando pizzica una carta se ne vede il palmo.
const free = (name, ms) => pose(document.querySelectorAll('.hands .gioca'), name, { right: holds() === 'sinistra', back: name !== 'pizzico', ms });

// Con il mouse la mano libera segue il puntatore, senza uscire dalla zona delle carte
// e senza salire sul testo. Una carta scelta ha la precedenza (classe "holding").
let mouse = null;
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || calm.matches) return;
  if (!mouse) requestAnimationFrame(followMouse);
  mouse = { x: e.clientX, y: e.clientY };
});
document.documentElement.addEventListener('pointerleave', () => document.querySelector('.hands').classList.remove('following'));

function followMouse() {
  const { x, y } = mouse;
  mouse = null;
  const hands = document.querySelector('.hands');
  const box = hands.getBoundingClientRect();
  if (!box.width || hands.classList.contains('drawing')) return;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  hands.style.setProperty('--px', `${clamp(x - box.left, 0, box.width)}px`);
  // Sulle carte non sale fino al testo; su monete, 7 e mazzi arriva dappertutto.
  const cards = $('hand');
  const top = document.querySelector('.centre:hover') ? -400 : document.querySelector('.loot:hover') ? 0 : cards.offsetTop + cards.offsetHeight * .4;
  hands.style.setProperty('--py', `${clamp(y - box.top, top, box.height * .85)}px`);
  hands.classList.add('following');
}

// Esce il Capo della MasSETTEria: la carta sale dal mazzo, si agita tra gli squilli di tromba, torna nel mazzo
// e il Tesoriere consegna il Tesoro. La vedono tutti.
function chief(html, text) {
  enqueue({
    keep: true,
    html: `<div class="chief">${html}</div><p class="caption"></p>`,
    async run(el) {
      const box = el.firstElementChild;
      const caption = el.querySelector('.caption');
      caption.textContent = text;
      caption.style.visibility = 'hidden';
      const a = centre(box), spot = pile('action-deck')?.firstElementChild, b = spot && centre(spot);
      const deck = a && b ? `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(${b.w / a.w}) rotate(-8deg)` : 'scale(.2)';
      try {
        play('whoosh');
        await done(box.animate({ transform: [deck, 'scale(1.06)', 'none'] }, { duration: 620, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }), 800);
        caption.style.visibility = '';
        play('chief');
        const shake = [0, -3, 3, -4, 4, -3, 3, 0].map(r => `rotate(${r}deg) scale(${r ? 1.03 : 1})`);
        await done(box.animate({ transform: shake }, { duration: 400, iterations: 5 }), 2200);
        await wait(250);
        caption.style.visibility = 'hidden';
        play('whoosh');
        await done(box.animate({ transform: ['none', deck] }, { duration: 460, easing: 'ease-in', fill: 'forwards' }), 650);
        play('slap');
      } finally { vault.release(); }
    },
  });
}

// Una carta Mercato girata resta a schermo 7 secondi. Si toglie prima toccando fuori dalla carta, il pulsante o Esc.
const READ = 7000;
let laws = 0; // quante sono a schermo o in attesa
export const reading = () => laws > 0;
function news(html) {
  laws++;
  enqueue({
    keep: true,
    html: `<div class="law-show">${html}</div><button type="button" class="btn primary">Chiudi</button>`,
    async run(el) {
      const box = el.firstElementChild, mine = show;
      el.classList.add('law-up');
      $('stage').removeAttribute('aria-hidden');
      let close, key;
      const closed = new Promise(r => { close = r; });
      el.onclick = e => { if (!e.target.closest('.law-show')) close(); };
      addEventListener('keydown', key = e => { if (e.key === 'Escape') close(); });
      try {
        play('law');
        if (!calm.matches) {
          el.animate({ backgroundColor: ['transparent', getComputedStyle(el).backgroundColor] }, 400);
          box.animate(
            { transform: ['perspective(900px) translateY(-60vh) rotateY(-540deg) scale(.6)', 'perspective(900px) translateY(0) rotateY(0) scale(1)'] },
            { duration: 700, easing: 'cubic-bezier(.15,.7,.3,1)' });
        }
        await Promise.race([closed, wait(READ + 700)]);
        el.style.pointerEvents = 'none';
        if (!calm.matches) await leave(el);
      } finally {
        removeEventListener('keydown', key);
        $('stage').setAttribute('aria-hidden', 'true');
        if (mine === show) laws--;
      }
    },
  });
}

// I giri che cambiano la partita si annunciano prima del dado e delle tasse, e il tavolo reagisce.
const ALARMS = {
  7: { title: 'Turno 7!', text: 'Tassare i ricchi!', rule: 'Da ora 2 monete di tasse per ogni Setteh™', mood: 'fear' },
  14: { title: 'Turno 14', text: 'Assessment!', rule: 'Da ora, a ogni giro, perdi metà delle monete e ne paghi 1', mood: 'cry' },
};
function alarm(giro, pub) {
  const { title, text, rule, mood } = ALARMS[giro];
  enqueue({
    keep: true,
    html: `<div class="alarm ${mood}"><b>${title}</b><strong>${text}</strong><small>${rule}</small></div>`,
    async run(el) {
      moods.everyone(pub, mood);
      play(mood);
      await done(el.firstElementChild.animate(
        { opacity: [0, 1, 1], transform: ['scale(2.2) rotate(5deg)', 'scale(.94) rotate(-3deg)', 'scale(1) rotate(-2deg)'] },
        { duration: 340, easing: 'ease-in', fill: 'forwards' }), 500);
      await wait(moods.MOODS[mood] - 700);
      await leave(el);
    },
  });
}

// L'esito di un dado, con le parole giuste per chi guarda.
function outcome({ title, text, tone }) {
  enqueue({
    keep: true,
    html: `<div class="outcome ${tone}"><b></b><strong></strong></div>`,
    async run(el) {
      const box = el.firstElementChild;
      box.children[0].textContent = title;
      box.children[1].textContent = text;
      play(tone);
      await done(box.animate(
        { opacity: [0, 1, 1], transform: ['scale(1.8) rotate(4deg)', 'scale(.95) rotate(-2deg)', 'scale(1) rotate(-1deg)'] },
        { duration: 280, easing: 'ease-in', fill: 'forwards' }), 420);
      await wait(1900);
      await leave(el);
    },
  });
}

// Il timbro di chi inizia il turno. Per gli altri dice il nome, senza suono: quello avvisa solo che tocca a me.
// Se intanto il turno è già passato a qualcun altro (`still`), non si mostra più.
const plain = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
function turnStamp(name, still = () => true) {
  enqueue({
    html: name ? `<p class="stamp other">Tocca a:<b style="--n:${name.length}">${plain(name)}</b></p>` : '<p class="stamp">Tocca a te</p>',
    async run(el) {
      if (!still()) return;
      if (!name) play('turn');
      el.firstElementChild.animate(
        { opacity: [0, 1], transform: ['rotate(-8deg) scale(2.4)', 'rotate(-8deg) scale(1)'] },
        { duration: 220, easing: 'ease-in', fill: 'forwards' });
      await wait(900);
      await leave(el);
    },
  });
}

function announceTurn(now, uid) {
  const who = now.turn;
  if (now.players[who]) turnStamp(who === uid ? '' : now.players[who].name, () => last?.turn === who); // il Mercato automatico ha già la sua scena
}

// ---------------------------------------------------------------- listino, mano, finale

function floatNumber(target, diff, label) {
  const box = target.getBoundingClientRect();
  if (!box.width || box.bottom < 0 || box.top > innerHeight) return;
  const el = document.createElement('span');
  el.className = `float ${diff > 0 ? 'up' : 'down'}`;
  el.textContent = `${diff > 0 ? '+' : '−'}${Math.abs(diff)}${label}`;
  el.style.left = `${box.left + box.width / 2}px`;
  el.style.top = `${box.top}px`;
  $('stage').append(el);
  done(el.animate(
    { opacity: [0, 1, 1, 0], transform: ['translate(-50%, 8px) scale(.7)', 'translate(-50%, -8px) scale(1.15)', 'translate(-50%, -18px)', 'translate(-50%, -38px)'] },
    { duration: 1400, easing: 'ease-out' }), 1600).then(() => el.remove());
}

const pop = el => el?.animate({ transform: ['scale(1)', 'scale(1.45)', 'scale(1)'] }, { duration: 420, easing: 'ease-out' });

// Un suono solo per tutto ciò che cambia insieme: prima ciò che riguarda me.
function changeSound(before, now, uid) {
  const all = Object.keys(now).filter(u => before[u]);
  if (all.some(u => now[u].bankrupt && !before[u].bankrupt)) return play('ruin');
  const mine = before[uid] && { coins: now[uid].coins - before[uid].coins, setteh: now[uid].setteh - before[uid].setteh };
  if (mine?.setteh) play(mine.setteh > 0 ? 'sevenUp' : 'sevenDown');
  else if (mine?.coins) play(mine.coins > 0 ? 'coinsUp' : 'coinsDown');
  else if (all.some(u => now[u].coins !== before[u].coins)) play('coin');
}

// Spese e guadagni della stessa mossa, uno dopo l'altro: per esempio Pubblicizzare, −1 a chi la gioca e poi +1 per ogni altro.
const shift = (players, coins, sign) => Object.fromEntries(Object.entries(players).map(([u, p]) => [u, coins?.[u] ? { ...p, coins: p.coins + sign * coins[u] } : p]));
async function moneySteps(before, now, uid, flow, hands) {
  const steps = [before];
  if (flow?.first) steps.push(shift(before, flow.first, -1));
  if (flow?.last) steps.push(shift(now, flow.last, 1));
  steps.push(now);
  for (let i = 1; i < steps.length; i++) {
    if (i > 1) await wait(1100);
    if (i === (flow?.first ? 2 : 1)) await hands?.(); // prima si vede chi spinge le monete, poi cambiano i conti
    rowChanges(steps[i - 1], steps[i], uid);
  }
}

function rowChanges(before, now, uid) {
  changeSound(before, now, uid);
  for (const row of document.querySelectorAll('.prow[data-uid]')) {
    const a = before[row.dataset.uid];
    const b = now[row.dataset.uid];
    if (!a || !b) continue;
    const money = b.coins - a.coins;
    const sevens = b.setteh - a.setteh;
    if (money) {
      floatNumber(row.querySelector('.coins'), money, '');
      row.animate({ backgroundColor: [money > 0 ? '#bfe8d4' : '#f7c6cd', 'transparent'] }, { duration: 900 });
    }
    if (sevens) {
      floatNumber(row.querySelector('.sevens'), sevens, ' × 7');
      if (sevens > 0) [...row.querySelectorAll('.sevens b')].slice(-sevens).forEach(pop);
    }
    if (b.bankrupt && !a.bankrupt) {
      row.animate({ transform: ['none', 'translateX(-8px)', 'translateX(8px)', 'translateX(-5px)', 'none'] }, { duration: 420 });
    }
  }
}

// Un mazzo che cambia: gli scarti ricevono una carta, il mazzo rimescolato passa tra due mani.
const pile = id => document.querySelector(`.pile[data-pile="${id}"]`);
const dropOn = id => { play('slap'); return pile(id)?.firstElementChild.animate({ translate: ['0 -46px', '0 0'], opacity: [0, 1] }, { duration: 420, easing: 'cubic-bezier(.3,.7,.4,1.3)' }); };
const centre = el => { const r = el.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width } : null; };

// Le carte coperte volano dal mazzo all'avversario che pesca.
function drawnBy(uid, n, back) {
  const deck = pile('action-deck');
  const seat = document.querySelector(`#seats .seat[data-uid="${CSS.escape(uid)}"]`);
  const from = deck && centre(deck.firstElementChild);
  const to = seat && centre(seat);
  if (!from || !to) return;
  for (let i = 0; i < Math.min(n, 4); i++) {
    const el = document.createElement('div');
    el.className = 'drawn';
    setTimeout(play, i * 140, 'flick');
    el.innerHTML = back('action');
    el.style.cssText = `left:${from.x - from.w / 2}px;top:${from.y - from.w * .6}px;width:${from.w}px`;
    $('stage').append(el);
    const a = el.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .8 },
      { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) rotate(200deg) scale(.6)`, opacity: 0 }],
    { duration: 620, delay: i * 140, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'both' });
    done(a, 1600).then(() => el.remove());
  }
}

const piles = v => ({ action: v.action, market: v.marketPile, players: v.players });
function pileChanges(before, now, uid, back, skip) {
  for (const kind of ['action', 'market']) {
    if (now[kind].deck > before[kind].deck) shuffle(kind);
    else if (now[kind].discard > before[kind].discard) dropOn(`${kind}-discard`);
  }
  if (now.action.deck === before.action.deck) return;
  for (const [u, p] of Object.entries(now.players)) {
    const n = p.handCount - (before.players[u]?.handCount ?? 0);
    if (u !== uid && u !== skip && n > 0) drawnBy(u, n, back);
  }
}

// L'ultima pescata del giro: dado e legge del giro nuovo aspettano che la carta sia arrivata.
let lastDraw = null;
function drawFirst(before, now, uid, back) {
  // Chi passa e pesca in un colpo solo non si vede mai in attesa di pescare: conta chi era di turno.
  const who = before.drawing || before.turn;
  const n = (now.players[who]?.handCount ?? 0) - (before.players[who]?.handCount ?? 0);
  if (n <= 0) return null;
  if (who !== uid) {
    enqueue({ html: '', keep: true, run: async () => { drawnBy(who, n, back); await wait(620 + 140 * n); } });
    return who;
  }
  const turn = {};
  turn.ready = new Promise(r => { turn.start = r; });
  const cards = new Promise(r => { turn.arrive = r; }); // online la mano può arrivare un attimo dopo
  lastDraw = turn;
  enqueue({ html: '', keep: true, run: async () => {
    turn.start();
    const dealt = await Promise.race([cards, wait(1500)]);
    if (lastDraw === turn) lastDraw = null;
    await dealt?.end;
  } });
  return who;
}

// Le carte pescate da chi gioca: la mano libera va al mazzo e le porta nel ventaglio, una alla volta.
// `ready` è il momento in cui possono partire: di solito quando finisce la carta o il dado in scena, che usano la stessa mano.
const stageFree = async patience => { for (let t = 0; playing && t < patience; t += 100) await wait(100); };
async function deal(ids, ready = stageFree(2600)) {
  const slot = id => document.querySelector(`#hand [data-card="${CSS.escape(id)}"]`);
  ids = ids.filter(slot);
  if (!ids.length) return;
  const hands = document.querySelector('.hands');
  // Finché non arrivano restano nascoste, anche se intanto la mano viene ridisegnata.
  const hidden = document.head.appendChild(document.createElement('style'));
  const hide = list => { hidden.textContent = list.map(id => `#hand [data-card="${CSS.escape(id)}"]{opacity:0}`).join(''); };
  hide(ids);
  try {
    await ready;
    const quick = ids.length > 3;
    for (let i = 0; i < ids.length; i++) {
      const deck = pile('action-deck');
      const from = deck && centre(deck.firstElementChild);
      if (!from || !slot(ids[i])) continue;
      hands.classList.add('drawing');
      reach(hands, from.x, from.y);
      free('aperta', 200);
      await wait(quick ? 220 : 330);
      free('riposo', 120);
      const el = slot(ids[i]);
      const to = el && centre(el);
      hide(ids.slice(i + 1));
      if (!to) continue;
      reach(hands, to.x, to.y + to.w * .4);
      play('flick');
      await done(el.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.w / to.w}) rotate(-12deg)`, offset: 0 }],
        { duration: quick ? 260 : 380, easing: 'cubic-bezier(.3,.7,.3,1)' }), 700);
    }
  } finally {
    hidden.remove();
    hands.classList.remove('drawing');
    placeHands();
  }
}
const reach = (hands, x, y) => {
  const box = hands.getBoundingClientRect();
  hands.style.setProperty('--px', `${x - box.left}px`);
  hands.style.setProperty('--py', `${y - box.top}px`);
};

// Quando vinci piovono soldi: banconote e monete da 7. Quelle dietro continuano, quelle davanti cadono una volta sola
// e poi lasciano leggere il riquadro.
export function moneyHTML(front = false) {
  if (calm.matches) return '';
  const between = (a, b) => a + Math.random() * (b - a);
  return `<div class="money-rain ${front ? 'front' : ''}" aria-hidden="true">${Array.from({ length: front ? 16 : 34 }, (_, i) =>
    `<i class="${i % 3 ? 'bill' : 'coin'}" style="left:${between(-2, 97).toFixed(1)}%;--size:${between(.75, 1.35).toFixed(2)};--sway:${between(-70, 70).toFixed(0)}px;--turn:${between(-260, 260).toFixed(0)}deg;animation-duration:${between(2.6, 5).toFixed(2)}s;animation-delay:${front ? between(0, 1.4).toFixed(2) : between(-4, .6).toFixed(2)}s"><b></b></i>`).join('')}</div>`;
}
function showMoney() {
  const el = document.createElement('div');
  el.innerHTML = moneyHTML() + moneyHTML(true);
  $('stage').append(el);
  setTimeout(() => el.remove(), 4800);
}

// ---------------------------------------------------------------- anteprime (banco di prova)

// Mostra l'elemento se è fuori schermo, poi fa partire l'animazione.
async function onScreen(el, run) {
  const box = el.getBoundingClientRect();
  if (box.top < 70 || box.bottom > innerHeight) {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    await wait(600);
  }
  run();
}

// Fa vedere una sola animazione, senza cambiare nulla nella partita. Finisce insieme all'animazione.
const nameIn = pub => u => pub.players[u]?.name ?? 'Un giocatore';

export async function demo(name, { pub, uid, rival, card: cardHtml, news: newsHtml, back, die, hand }) {
  const row = change => onScreen(document.querySelector(`.prow[data-uid="${CSS.escape(uid)}"]`),
    () => rowChanges(pub.players, { ...pub.players, [uid]: { ...pub.players[uid], ...change } }, uid));
  const { coins, setteh } = pub.players[uid];
  const rivals = () => pub.seats.filter(u => u !== uid && pub.players[u].role === 'cap' && !pub.players[u].bankrupt);
  const shows = {
    dice: () => dice(die, 'Dado di prova', true),
    diceRival: () => dice(die, `Dado di ${pub.players[rival].name}`, false),
    mine: () => card(cardHtml, `${pub.players[uid].name} gioca`, true),
    rival: () => card(cardHtml, `${pub.players[rival].name} gioca`, false),
    pay: () => pay(3, uid),
    payRival: () => enqueue({ html: '', run: el => push(el, [{ from: uid, to: rival, coins: 3 }], uid) }),
    paid: () => enqueue({ html: '', run: el => push(el, rivals().map((u, i) => ({ from: u, to: uid, coins: 1 + i % 3 })), uid) }),
    paidRival: () => enqueue({ html: '', run: el => push(el, rivals().filter(u => u !== rival).map(u => ({ from: u, to: rival, coins: 1 })), uid) }),
    point: () => pointAt(document.querySelector(`#seats .seat[data-uid="${CSS.escape(rival)}"]`)),
    news: () => news(newsHtml),
    turn: () => turnStamp(),
    turnRival: () => turnStamp(pub.players[rival].name),
    chief: () => chief(cardHtml, `${pub.players[uid].name} pesca il Capo della MasSETTEria!`),
    giro7: () => alarm(7, pub),
    giro14: () => alarm(14, pub),
    outcomeGood: () => outcome(sayOutcome({ kind: 'borsa', uid, ok: true, n: 3 }, uid, nameIn(pub))),
    outcomeBad: () => outcome(sayOutcome({ kind: 'borsa', uid, ok: false, n: 3 }, uid, nameIn(pub))),
    outcomeRival: () => outcome(sayOutcome({ kind: 'difesa', uid: rival, ok: false, n: 2 }, uid, nameIn(pub))),
    spendGain: () => {
      const others = Object.fromEntries(pub.seats.filter(u => u !== uid && pub.players[u].role === 'cap').map(u => [u, 1]));
      const n = Object.keys(others).length;
      enqueue({ html: '', run: el => moneySteps(pub.players, shift(shift(pub.players, others, -1), { [uid]: n - 1 }, 1), uid, { first: { [uid]: 1 } },
        () => push(el, Object.keys(others).map(u => ({ from: u, to: uid, coins: 1 })), uid)) });
    },
    coinsUp: () => row({ coins: coins + 3 }),
    coinsDown: () => row({ coins: coins - 2 }),
    settehUp: () => row({ setteh: setteh + 1 }),
    settehDown: () => row({ setteh: setteh - 1 }),
    bankrupt: () => row({ bankrupt: true }),
    price: () => pop($('statPrice')),
    deal: () => onScreen($('hand'), () => deal(hand)),
    drawn: () => onScreen($('seats'), () => drawnBy(rival, 3, back)),
    discard: () => onScreen($('piles'), () => dropOn('action-discard')),
    shuffle: () => onScreen($('piles'), () => shuffle('action')),
    shuffleMarket: () => onScreen($('piles'), () => shuffle('market')),
    win: () => { play('win'); showMoney(); },
  };
  await shows[name]();
  await wait({ win: 5000, price: 700 }[name] ?? 1500);
  while (playing) await wait(100);
}

// ---------------------------------------------------------------- confronto

export function reset() {
  last = null;
  moods.reset();
  stop();
}

// `draw.card(nome)` e `draw.news(chiave)` restituiscono l'HTML già pronto di carta e notizia.
const SEEN = 'setteh.prima'; // la partita di cui si è già vista la prima carta Mercato
export function update(pub, uid, hand, draw) {
  const now = {
    code: pub.code, status: pub.status, giro: pub.giro, players: pub.players, market: pub.market.active, price: pub.market.price,
    quick: pub.pending?.type === 'quick' ? pub.pending.deadline : null,
    drawing: pub.pending?.type === 'draw' ? pub.pending.uid : null,
    dice: pub.dice?.at ?? null, outcome: pub.outcomes?.at(-1)?.n ?? 0, flow: pub.flow?.n ?? 0, given: pub.given?.n ?? 0, turn: pub.turn.uid, line: pub.log.at(-1), ground: (pub.ground || []).map(c => c.id),
    hand: hand?.map(c => c.id), // dopo un ricaricamento la mano arriva un attimo più tardi: non è una pescata
    action: { deck: pub.actionDeckCount, discard: pub.actionDiscard?.count ?? 0 },
    law: pub.market.shown?.at(-1)?.n ?? 0,
    marketPile: { deck: pub.market.deckCount, discard: pub.market.discard?.count ?? 0 },
  };
  const before = last;
  last = now;
  // Con la scheda in secondo piano niente animazioni, ma il suono avvisa che tocca a me.
  if ((document.hidden || calm.matches) && before?.code === now.code && now.status === 'playing' && now.turn === uid && before.turn !== uid) play('turn');
  const same = before?.code === now.code && before.status === 'playing';
  const flipped = (pub.market.shown ?? []).filter(x => x.n > (same ? before.law : 0));
  // La prima carta, quella di inizio partita: una volta sola, anche ricaricando la pagina.
  if (!same && draw.opening && now.status === 'playing' && now.law === 1 && !document.hidden && sessionStorage.getItem(SEEN) !== now.code) {
    sessionStorage.setItem(SEEN, now.code);
    news(draw.news(flipped[0].key));
    if (!calm.matches) announceTurn(now, uid);
  }
  if (same && calm.matches && !document.hidden && now.status === 'playing') for (const x of flipped) news(draw.news(x.key));
  if (!same || document.hidden || calm.matches) return;

  // Righe di cronaca arrivate dall'ultima volta: dicono chi ha giocato quale carta.
  const seen = pub.log.findLastIndex(l => l.t === before.line?.t && l.text === before.line?.text);
  const laid = now.ground.filter(id => !before.ground.includes(id));
  let boss = false;
  for (const { text } of pub.log.slice(seen + 1)) {
    const crowned = text.match(/^👑 (.+) pesca il Capo della MasSETTEria .*\((\d+) monet/u);
    if (crowned) {
      boss = true;
      chief(draw.card('Capo della MasSETTEria'), `${crowned[1]} pesca il Capo${Number(crowned[2]) ? ` e incassa ${crowned[2]} ${crowned[2] === '1' ? 'moneta' : 'monete'}!` : ', ma il Tesoro è vuoto!'}`);
    }
    const played = text.match(/^\S+ (.+) gioca (?:«(.+?)»|una (Bustarella))/u);
    const html = played && draw.card(played[2] || played[3]);
    if (html) card(html, `${played[1]} gioca`, played[1] === pub.players[uid]?.name, laid.shift());
    const paid = text.match(/^\S+ (.+?) (?:compra un Setteh™.*? per|gioca in Borsa) (\d+) monet/u);
    if (paid && Number(paid[2]) && paid[1] === pub.players[uid]?.name) pay(Number(paid[2]), uid);
  }
  const closer = now.giro !== before.giro && now.status === 'playing' ? drawFirst(before, now, uid, draw.back) : null;
  const big = Object.keys(ALARMS).find(g => before.giro < g && now.giro >= g);
  if (big && now.status === 'playing') alarm(big, pub);
  if (pub.dice && now.dice !== before.dice) dice(pub.dice.value, pub.dice.purpose, pub.dice.by === uid);
  for (const { n, facts } of pub.outcomes || []) if (n > before.outcome) outcome(sayOutcome(facts, uid, nameIn(pub)));
  if (now.quick && now.quick !== before.quick && pub.pending.uid !== uid) outcome({ title: '⚡ Attenzione', text: `${pub.players[pub.pending.uid].name} sta per giocare una carta rapida!`, tone: 'calm' });
  for (const x of flipped) news(draw.news(x.key));
  if (now.price !== before.price) pop($('statPrice'));
  // Dopo dado e carte, altrimenti il risultato si vedrebbe in anticipo.
  if (now.price !== before.price || JSON.stringify(before.players) !== JSON.stringify(now.players)) {
    const given = now.given > before.given ? pub.given.list : null;
    enqueue({ html: '', run: async el => { await moneySteps(before.players, now.players, uid, now.flow > before.flow ? pub.flow : null, given && (() => push(el, given, uid))); moods.release(); } });
  }
  pileChanges(piles(before), piles(now), uid, draw.back, closer);
  const fresh = before.hand && now.hand ? now.hand.filter(id => !before.hand.includes(id)) : [];
  if (fresh.length && lastDraw) {
    lastDraw.arrive({ end: deal(fresh, Promise.race([lastDraw.ready, wait(9000)])) });
    lastDraw = null;
  } else deal(fresh, stageFree(boss ? 7000 : 2600));
  if (now.status === 'finished') {
    stop();
    landing.clear(); hideLanding();
    $('stage').replaceChildren();
    play(pub.winner === uid ? 'win' : 'lose');
  } else if (now.turn !== before.turn) announceTurn(now, uid);
}
