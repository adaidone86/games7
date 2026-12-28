// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Prima pagina: la compagnia sopra il titolo è viva, e i due riservati entrano dai lati camminando
// fino al riquadro, si girano, ci si appoggiano di spalle e ogni tanto brindano. I movimenti sono in personaggi.css.
import { gateFigure, leaning, strolling } from './cast.js';

const TROUPE = ['startup-m', 'plusvalenza-f', 'barone-m', 'rendita-f'];
// Ognuno ha i suoi tempi, in secondi: due passi, quanto aspetta prima di entrare, il brindisi, lo sfasamento del respiro.
const LIFE = [{ step: 1.15, late: 0, toast: 7.2, clock: 0 }, { step: 1.4, late: .7, toast: 8.4, clock: 3.4 }];
const STRIDE = .8; // strada fatta in due passi, in larghezze della figura
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function paint(el, svg, phase) {
  el.classList.remove('toasting');
  el.dataset.phase = phase;
  el.innerHTML = `<span class="live">${svg}</span>`;
}

async function enter(el, tag, here) {
  const left = el.classList.contains('left');
  const id = left ? 'vip1' : 'vip2';
  const { step, late } = LIFE[left ? 0 : 1];
  const rest = () => paint(el, leaning(id, tag), 'lean');
  if (!here || calm()) return rest();
  paint(el, strolling(id, tag), 'walk');
  const box = el.getBoundingClientRect();
  if (!box.width) return rest();
  const way = (left ? box.right : innerWidth - box.left) + box.width * .3;
  const body = el.firstChild;
  const out = left ? -1 : 1;
  const done = a => a.finished.then(() => true, () => false);
  const walk = body.animate([{ transform: `translateX(${out * way}px)` }, { transform: 'none' }], { duration: way / (box.width * STRIDE) * step * 1000, delay: late * 1000, fill: 'backwards' });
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

// Chi è appoggiato da un po' tira fuori un cocktail e brinda verso chi guarda. Ognuno quando gli pare.
function cheers(gate, el, i) {
  const pause = () => 14 + Math.random() * 18;
  let rested = 0, next = i ? 13 + Math.random() * 7 : 6 + Math.random() * 5; // secondi
  const first = next;
  setInterval(() => {
    if (gate.hidden || el.dataset.phase !== 'lean') { rested = 0; next = first; return; }
    if (document.hidden || calm() || el.classList.contains('toasting') || ++rested < next) return;
    rested = 0; next = pause();
    el.classList.add('toasting');
    const figure = el.firstChild;
    setTimeout(() => { if (el.firstChild === figure) el.classList.remove('toasting'); }, LIFE[i].toast * 1000);
  }, 1000);
}

export function startGates() {
  document.querySelectorAll('.gate').forEach((gate, n) => {
    const tag = `g${n}`;
    // --clock diverso per ognuno: non respirano e non guardano tutti insieme
    gate.querySelector('.troupe').innerHTML = TROUPE.map((id, i) =>
      `<span class="who" style="--clock:-${i * 2.7}s"><span class="live">${gateFigure(id, tag)}</span></span>`).join('');
    const bosses = [...gate.querySelectorAll('.boss')];
    const arrive = () => {
      if (gate.hidden) bosses.forEach(b => b.replaceChildren());
      else bosses.forEach(b => enter(b, tag, gate.id === 'login')); // chi aspetta l'approvazione li trova già lì
    };
    new MutationObserver(arrive).observe(gate, { attributeFilter: ['hidden'] });
    if (!gate.hidden) arrive();
    perform(gate);
    bosses.forEach((b, i) => {
      b.style.cssText = `--passo:${LIFE[i].step}s;--brindisi:${LIFE[i].toast}s;--clock:-${LIFE[i].clock}s`;
      cheers(gate, b, i);
    });
  });
}
