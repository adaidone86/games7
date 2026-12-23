// Animazioni della partita: confronta la situazione nuova con la precedente e mette in scena
// ciò che è cambiato. Solo grafica: non blocca i tocchi e non modifica la partita.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = id => document.getElementById(id);
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };

let last = null;
let queue = [];
let playing = false;

const dieHTML = n => `<div class="big-die">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[n].includes(i + 1) ? 'on' : ''}"></i>`).join('')}</div>`;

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

function dice(value, purpose) {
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
        el.firstElementChild.innerHTML = new DOMParser().parseFromString(dieHTML(1 + (value + i) % 6), 'text/html').body.firstChild.innerHTML;
      }
      el.firstElementChild.outerHTML = dieHTML(value);
      caption.textContent = `${purpose ? `${purpose}: ` : ''}${value}`;
      await wait(650);
      await leave(el);
    },
  });
}

function card(html, who) {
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
    html: `<div class="newspaper"><p class="masthead-line">SETTEH™ · Edizione straordinaria</p>${html}</div>`,
    async run(el) {
      await done(el.firstElementChild.animate(
        { transform: ['rotate(-1080deg) scale(.05)', 'rotate(-3deg) scale(1)'] },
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
    { opacity: [0, 1], transform: ['translateY(-70px) rotate(-10deg)', 'none'] },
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

// ---------------------------------------------------------------- confronto

export function reset() {
  last = null;
  queue = [];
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
    if (html) card(html, `${played[1]} gioca`);
  }
  if (pub.dice && now.dice !== before.dice) dice(pub.dice.value, pub.dice.purpose);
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
