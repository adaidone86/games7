// Animazioni della partita: confronta la situazione nuova con la precedente e mette in scena
// ciò che è cambiato. Solo grafica: non blocca i tocchi e non modifica la partita.
import { look, lookInfo, holds } from '../aspetto/look.js';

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
  if (queue.length > 4) queue.shift();
  if (!playing) playNext();
}

async function playNext() {
  const scene = queue.shift();
  if (!scene) { playing = false; return; }
  playing = true;
  const el = document.createElement('div');
  el.className = 'scene';
  el.innerHTML = scene.html;
  $('stage').append(el);
  try { await scene.run(el); } catch { /* animazione interrotta */ }
  el.remove();
  playNext();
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

// Nel Tavolo da gioco il dado lo tira una mano: lo prende dal tavolo, lo agita e lo lancia.
// La mia arriva dal basso, quella dei rivali e del Mercato dall'alto.
function thrownByHand(value, purpose, mine) {
  const mano = parte => `<i class="mano gioca ${parte}" aria-hidden="true"></i>`;
  enqueue({
    html: `<div class="play throw ${mine ? '' : 'rival'}">${mano('dietro')}${dieHTML(1 + value % 7)}${mano('davanti')}</div><p class="caption"></p>`,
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
      hands.classList.toggle('away', mine);
      try {
        // il dado è sul tavolo e la mano va a prenderlo
        group.style.transform = table;
        die.style.scale = '.7';
        const reach = arms.map(m => m.animate({ translate: [out, '0 0'] }, { duration: 480, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' }));
        await Promise.race([reach[0].ready, wait(800)]); // il primo disegno della mano può farsi attendere
        await done(reach[0], 600);
        await wait(90);
        // lo solleva
        await done(group.animate({ transform: [table, 'translateY(0) rotate(0)'] }, { duration: 240, easing: 'ease-out', fill: 'forwards' }), 350);
        // agita la mano
        const shake = group.animate(
          { transform: ['none', `translate(-26px, ${from * 12}px) rotate(-13deg)`, 'translate(0, -10px)', `translate(26px, ${from * 12}px) rotate(13deg)`, 'none'] },
          { duration: 250, iterations: 3, easing: 'linear' });
        await Promise.all([done(shake, 900), tumble(die, 9, 80, value)]);
        // lo lancia: la mano si ritira mentre il dado rotola e si ferma
        caption.style.visibility = '';
        arms.forEach(m => m.animate({ translate: ['0 0', out] }, { duration: 460, delay: 60, easing: 'ease-in', fill: 'forwards' }));
        die.style.scale = '1';
        const roll = die.animate({
          transform: ['none', `translate(${-side * 5}vw, ${-from * 15}vh) rotate(${-side * 260}deg)`, `translate(${-side * 9}vw, ${from * 5}vh) rotate(${-side * 520}deg)`, `translate(${-side * 4}vw, ${-from * 3}vh) rotate(${-side * 640}deg)`, `rotate(${-side * 720}deg)`],
          scale: ['.7', '.95', '1', '1.04', '1'],
        }, { duration: 760, easing: 'ease-out' });
        await Promise.all([done(roll, 900), tumble(die, 8, 85, value + 2)]);
      } finally { hands.classList.remove('away'); }
      die.innerHTML = pipsHTML(value);
      caption.textContent = `${purpose ? `${purpose}: ` : ''}${value}`;
      await wait(800);
      await leave(el);
    },
  });
}

function dice(value, purpose, mine) {
  if (look() !== 'giornale') { thrownByHand(value, purpose, mine); return; }
  enqueue({
    html: `${dieHTML(1)}<p class="caption"></p>`,
    async run(el) {
      const caption = el.querySelector('.caption');
      caption.textContent = purpose || '';
      el.firstElementChild.animate(
        { transform: ['translate(-40vw, -20vh) rotate(-540deg) scale(.5)', 'translate(4vw, 0) rotate(20deg) scale(1.08)', 'none'] },
        { duration: 620, easing: 'cubic-bezier(.2,.7,.3,1)' });
      for (let i = 0; i < 7; i++) {
        await wait(80);
        el.firstElementChild.innerHTML = pipsHTML(1 + (value + i) % 7);
      }
      el.firstElementChild.outerHTML = dieHTML(value);
      caption.textContent = `${purpose ? `${purpose}: ` : ''}${value}`;
      await wait(650);
      await leave(el);
    },
  });
}

// Nel Tavolo da gioco la carta la porta la mano libera: la mia dal basso, quella dei rivali dall'alto.
function playedByHand(html, who, mine) {
  const mano = parte => `<i class="mano gioca ${parte}" aria-hidden="true"></i>`;
  enqueue({
    html: `<div class="play ${mine ? '' : 'rival'}">${mano('dietro')}${html}${mano('davanti')}</div><p class="caption"></p>`,
    async run(el) {
      const hands = document.querySelector('.hands');
      const from = mine ? 1 : -1;
      const side = mine && holds() === 'sinistra' ? 1 : -1; // da che lato arriva il braccio
      const caption = el.querySelector('.caption');
      caption.textContent = who;
      caption.style.visibility = 'hidden';
      hands.classList.toggle('away', mine);
      try {
        await done(el.firstElementChild.animate(
          { transform: [`translate(${from * side * 8}vw, ${from * 62}vh) rotate(${from * side * 16}deg)`, 'rotate(-2deg)'] },
          { duration: 520, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }), 1500);
        caption.style.visibility = '';
        await wait(300);
        el.querySelectorAll('.mano').forEach(m => m.animate(
          { translate: ['0 0', `${from * side * 20}vw ${from * 75}vh`] }, { duration: 480, easing: 'ease-in', fill: 'forwards' }));
        await wait(480);
      } finally { hands.classList.remove('away'); }
      await wait(500);
      await leave(el);
    },
  });
}

// La mano libera va a prendere la carta scelta; senza carta scelta torna a riposo.
export function placeHands() {
  const hands = document.querySelector('.hands');
  const chosen = hands.querySelector('.card.selected, .loot-item[aria-pressed="true"]');
  hands.classList.toggle('holding', !!chosen);
  if (!chosen?.offsetParent) return; // niente da afferrare, o mani nascoste
  const isCard = chosen.matches('.card');
  const base = chosen.offsetParent === hands ? { offsetLeft: 0, offsetTop: 0 } : chosen.offsetParent;
  hands.style.setProperty('--cx', `${base.offsetLeft + chosen.offsetLeft + chosen.offsetWidth * (!isCard ? .5 : holds() === 'sinistra' ? .78 : .22)}px`);
  hands.style.setProperty('--cy', `${base.offsetTop + chosen.offsetTop + chosen.offsetHeight * (isCard ? .86 : 1)}px`);
}
addEventListener('resize', placeHands);

// Con il mouse la mano libera segue il puntatore, senza uscire dalla zona delle carte
// e senza salire sul testo. Una carta scelta ha la precedenza (classe "holding").
let mouse = null;
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || calm.matches || look() === 'giornale') return;
  if (!mouse) requestAnimationFrame(followMouse);
  mouse = { x: e.clientX, y: e.clientY };
});
document.documentElement.addEventListener('pointerleave', () => document.querySelector('.hands').classList.remove('following'));

function followMouse() {
  const { x, y } = mouse;
  mouse = null;
  const hands = document.querySelector('.hands');
  const box = hands.getBoundingClientRect();
  if (!box.width) return;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  hands.style.setProperty('--px', `${clamp(x - box.left, 0, box.width)}px`);
  // Sulle carte non sale fino al testo; su monete e 7 arriva dappertutto.
  const cards = $('hand');
  const top = document.querySelector('.loot:hover') ? 0 : cards.offsetTop + cards.offsetHeight * .4;
  hands.style.setProperty('--py', `${clamp(y - box.top, top, box.height * .85)}px`);
  hands.classList.add('following');
}

function card(html, who, mine) {
  if (look() !== 'giornale') { playedByHand(html, who, mine); return; }
  enqueue({
    html: `${html}<p class="caption"></p>`,
    async run(el) {
      el.querySelector('.caption').textContent = who;
      el.firstElementChild.animate(
        { transform: ['translateY(45vh) rotate(-14deg) scale(.6)', 'translateY(-10px) rotate(3deg) scale(1.04)', 'rotate(-2deg)'] },
        { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
      await wait(1350);
      await leave(el);
    },
  });
}

function news(html) {
  enqueue({
    html: `<div class="newspaper"><p class="masthead-line">SETTEH™ · ${lookInfo().news}</p>${html}</div>`,
    async run(el) {
      await done(el.firstElementChild.animate(
        { transform: look() === 'giornale' ? ['rotate(-1080deg) scale(.05)', 'rotate(-3deg) scale(1)']
          : ['perspective(900px) translateY(-60vh) rotateY(-540deg) scale(.6)', 'perspective(900px) translateY(0) rotateY(0) scale(1)'] },
        { duration: 700, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' }), 800);
      await wait(1100);
      await leave(el);
    },
  });
}

function yourTurn() {
  enqueue({
    html: '<p class="stamp">Tocca a te</p>',
    async run(el) {
      el.firstElementChild.animate(
        { opacity: [0, 1], transform: ['rotate(-8deg) scale(2.4)', 'rotate(-8deg) scale(1)'] },
        { duration: 220, easing: 'ease-in', fill: 'forwards' });
      await wait(900);
      await leave(el);
    },
  });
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

function rowChanges(before, now) {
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

function deal(ids) {
  ids.forEach((id, i) => document.querySelector(`#hand [data-card="${CSS.escape(id)}"]`)?.animate(
    [{ opacity: 0, transform: 'translateY(-70px) rotate(-10deg)', offset: 0 }],
    { duration: 380, delay: i * 110, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }));
}

function confetti() {
  const colors = ['#c8102e', '#007a4d', '#1f3fbf', '#ffc928'];
  for (let i = 0; i < 44; i++) {
    const el = document.createElement('span');
    el.className = 'confetto';
    el.textContent = '7';
    el.style.left = `${Math.random() * 100}%`;
    el.style.color = colors[i % colors.length];
    el.style.fontSize = `${22 + Math.random() * 34}px`;
    $('stage').append(el);
    done(el.animate(
      { transform: ['translateY(-12vh) rotate(0)', `translateY(112vh) rotate(${Math.random() * 1080 - 540}deg)`] },
      { duration: 2400 + Math.random() * 2200, delay: Math.random() * 900, easing: 'linear', fill: 'backwards' }), 6000).then(() => el.remove());
  }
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
export async function demo(name, { pub, uid, rival, card: cardHtml, news: newsHtml, die, hand }) {
  const row = change => onScreen(document.querySelector(`.prow[data-uid="${CSS.escape(uid)}"]`),
    () => rowChanges(pub.players, { ...pub.players, [uid]: { ...pub.players[uid], ...change } }));
  const { coins, setteh } = pub.players[uid];
  const shows = {
    dice: () => dice(die, 'Dado di prova', true),
    diceRival: () => dice(die, `Dado di ${pub.players[rival].name}`, false),
    mine: () => card(cardHtml, `${pub.players[uid].name} gioca`, true),
    rival: () => card(cardHtml, `${pub.players[rival].name} gioca`, false),
    news: () => news(newsHtml),
    turn: yourTurn,
    coinsUp: () => row({ coins: coins + 3 }),
    coinsDown: () => row({ coins: coins - 2 }),
    settehUp: () => row({ setteh: setteh + 1 }),
    settehDown: () => row({ setteh: setteh - 1 }),
    bankrupt: () => row({ bankrupt: true }),
    price: () => pop($('statPrice')),
    deal: () => onScreen($('hand'), () => deal(hand)),
    win: confetti,
  };
  await shows[name]();
  await wait({ win: 5000, price: 700 }[name] ?? 1500);
  while (playing) await wait(100);
}

// ---------------------------------------------------------------- confronto

export function reset() {
  last = null;
  queue = [];
  $('stage').replaceChildren();
}

// `draw.card(nome)` e `draw.news()` restituiscono l'HTML già pronto di carta e notizia.
export function update(pub, uid, hand, draw) {
  const now = {
    code: pub.code, status: pub.status, players: pub.players, market: pub.market.active, price: pub.market.price,
    dice: pub.dice?.at ?? null, turn: pub.turn.uid, line: pub.log.at(-1), hand: (hand || []).map(c => c.id),
  };
  const before = last;
  last = now;
  if (!before || before.code !== now.code || before.status !== 'playing' || document.hidden || calm.matches) return;

  // Righe di cronaca arrivate dall'ultima volta: dicono chi ha giocato quale carta.
  const seen = pub.log.findLastIndex(l => l.t === before.line?.t && l.text === before.line?.text);
  for (const { text } of pub.log.slice(seen + 1)) {
    const played = text.match(/^\S+ (.+) gioca (?:«(.+?)»|una (Bustarella))/u);
    const html = played && draw.card(played[2] || played[3]);
    if (html) card(html, `${played[1]} gioca`, played[1] === pub.players[uid]?.name);
  }
  if (pub.dice && now.dice !== before.dice) dice(pub.dice.value, pub.dice.purpose, pub.dice.by === uid);
  if (now.market && now.market !== before.market) news(draw.news());
  if (now.price !== before.price) pop($('statPrice'));
  // Dopo dado e carte, altrimenti il risultato si vedrebbe in anticipo.
  if (JSON.stringify(before.players) !== JSON.stringify(now.players)) {
    enqueue({ html: '', run: () => rowChanges(before.players, now.players) });
  }
  deal(now.hand.filter(id => !before.hand.includes(id)));
  if (now.status === 'finished') {
    queue = [];
    $('stage').replaceChildren();
    if (pub.winner === uid) confetti();
  } else if (now.turn === uid && before.turn !== uid) yourTurn();
}
