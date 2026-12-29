// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Prima pagina: la compagnia sopra il titolo è viva, e i due riservati entrano dai lati camminando
// fino al riquadro, si girano, ci si appoggiano di spalle e dopo qualche secondo brindano. I movimenti sono in personaggi.css.
import { gateFigure, leaning, strolling } from './cast.js';

const TROUPE = ['startup-m', 'plusvalenza-f', 'barone-m', 'rendita-f'];
// Ognuno ha i suoi tempi, in secondi: il brindisi, lo sfasamento del respiro.
const LIFE = [{ toast: 7.2, clock: 0 }, { toast: 8.4, clock: 3.4 }];
const between = (a, b) => a + Math.random() * (b - a);
const STRIDE = .8; // strada fatta in due passi, in larghezze della figura
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function paint(el, svg, phase) {
  el.classList.remove('toasting');
  el.dataset.phase = phase;
  el.innerHTML = `<span class="live">${svg}</span>`;
}

const isLeft = el => el.classList.contains('left');
function wayOf(el) {
  const box = el.getBoundingClientRect();
  return box.width && { way: (isLeft(el) ? box.right : innerWidth - box.left) + box.width * .3, width: box.width };
}
// Ogni volta diverso: chi arriva prima, a che passo va ognuno e quanto dopo arriva l'altro (almeno 2 secondi).
function plan(bosses) {
  const walks = bosses.map(el => {
    const step = between(1.05, 1.45); // due passi
    const { way, width } = wayOf(el) || { way: 0, width: 1 };
    return { step, way, time: way / (width * STRIDE) * step, late: 0 };
  });
  const [first, second] = Math.random() < .5 ? walks : [...walks].reverse();
  second.late = Math.max(0, first.time + between(2, 4.5) - second.time);
  if (second.late === 0) first.late = Math.max(0, second.time - between(2, 4.5) - first.time); // l'altro è già più lento di suo
  return walks;
}

async function enter(el, tag, walkPlan) {
  const left = isLeft(el);
  const id = left ? 'vip1' : 'vip2';
  const rest = () => paint(el, leaning(id, tag), 'lean');
  if (!walkPlan?.way || calm()) return rest();
  const { step, way, time, late } = walkPlan;
  el.style.setProperty('--passo', `${step}s`);
  paint(el, strolling(id, tag), 'walk');
  const body = el.firstChild;
  const out = left ? -1 : 1;
  const done = a => a.finished.then(() => true, () => false);
  const walk = body.animate([{ transform: `translateX(${out * way}px)` }, { transform: 'none' }], { duration: time * 1000, delay: late * 1000, fill: 'backwards' });
  if (!await done(walk) || !body.isConnected) return;
  el.dataset.phase = 'stop';
  await sleep(260);
  if (!body.isConnected) return;
  // si gira: di profilo un attimo, poi di spalle al riquadro
  if (!await done(body.animate([{ transform: 'none' }, { transform: 'scaleX(.06)' }], { duration: 170, easing: 'ease-in' })) || !body.isConnected) return;
  rest();
  const lean = el.firstChild;
  lean.style.transformOrigin = left ? '70% 100%' : '30% 100%';
  lean.animate([
    { transform: `translateX(${out * 7}%) rotate(${out * 5}deg) scaleX(.06)`, easing: 'ease-out' },
    { transform: `translateX(${out * 7}%) rotate(${out * 5}deg)`, offset: .3, easing: 'ease-in' },
    { transform: 'none', offset: .68, easing: 'ease-out' },
    { transform: `rotate(${out * 1.6}deg)`, offset: .82, easing: 'ease-in' },
    { transform: 'none' },
  ], { duration: 780 });
}

// Ogni tanto uno della compagnia si fa notare, mai due volte di fila lo stesso.
function perform(gate) {
  const seats = [...gate.querySelectorAll('.troupe > .who')];
  let last = -1;
  setInterval(() => {
    if (gate.hidden || document.hidden || calm()) return;
    let i = Math.floor(Math.random() * (seats.length - 1));
    if (i >= last && last >= 0) i++;
    last = i;
    const mood = Math.random() < .6 ? 'mood-joy' : 'turn';
    seats[i].classList.add(mood);
    setTimeout(() => seats[i].classList.remove(mood), mood === 'turn' ? 3000 : 2050);
  }, 3600);
}

// Pochi secondi dopo essersi appoggiato tira fuori un cocktail e brinda verso chi guarda, poi ogni tanto lo rifà.
function cheers(gate, el, i) {
  const TICK = .2;
  const soon = () => between(2.2, 3.6); // meno dello scarto tra i due arrivi: non brindano mai insieme
  let rested = 0, next = soon(); // secondi
  setInterval(() => {
    if (gate.hidden || el.dataset.phase !== 'lean') { rested = 0; next = soon(); return; }
    if (document.hidden || calm() || el.classList.contains('toasting') || (rested += TICK) < next) return;
    rested = 0; next = between(14, 32);
    el.classList.add('toasting');
    const figure = el.firstChild;
    setTimeout(() => { if (el.firstChild === figure) el.classList.remove('toasting'); }, LIFE[i].toast * 1000);
  }, TICK * 1000);
}

export function startGates() {
  document.querySelectorAll('.gate').forEach((gate, n) => {
    const tag = `g${n}`;
    // --clock diverso per ognuno: non respirano e non guardano tutti insieme
    gate.querySelector('.troupe').innerHTML = TROUPE.map((id, i) =>
      `<span class="who" style="--clock:-${i * 2.7}s"><span class="live">${gateFigure(id, tag)}</span></span>`).join('');
    const bosses = [...gate.querySelectorAll('.boss')];
    bosses.forEach((b, i) => {
      b.style.cssText = `--brindisi:${LIFE[i].toast}s;--clock:-${LIFE[i].clock}s`;
      cheers(gate, b, i);
    });
    const arrive = () => {
      if (gate.hidden) bosses.forEach(b => b.replaceChildren());
      else { // chi aspetta l'approvazione li trova già lì
        const walks = gate.id === 'login' ? plan(bosses) : [];
        bosses.forEach((b, i) => enter(b, tag, walks[i]));
      }
    };
    new MutationObserver(arrive).observe(gate, { attributeFilter: ['hidden'] });
    if (!gate.hidden) arrive();
    perform(gate);
  });
}
