// Il Corriere del 7: le novità di ogni versione su un giornale. Spunta dal footer, si ingrandisce in 3D
// e a ogni foglio girato si legge il rilascio precedente.
import { play } from '../suoni/suoni.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const READ = 'setteh.giornale'; // l'ultima versione letta
const SPIN = { duration: 850, easing: 'cubic-bezier(.2, .8, .3, 1)' };
let view = null;
let shut = null;

// ---------------------------------------------------------------- nel footer

export function startPaper(version, open) {
  const footer = document.querySelector('.footer');
  const label = footer.querySelector('.version');
  const slot = document.createElement('div');
  slot.className = 'paper-slot';
  slot.innerHTML = `<button type="button" class="mini-paper" tabindex="-1" aria-hidden="true" title="Leggi le novità"><b>IL CORRIERE DEL 7</b><i></i><span></span><em></em></button>`;
  slot.firstChild.onclick = () => open(slot.firstChild);
  footer.append(slot);
  const follow = () => { slot.style.left = `${label.offsetLeft + label.offsetWidth / 2}px`; };
  const watch = new ResizeObserver(follow);
  watch.observe(footer); watch.observe(label);
  try { slot.classList.toggle('fresh', localStorage.getItem(READ) !== version); } catch { /* senza memoria resta fermo */ }
}

// ---------------------------------------------------------------- aperto

// La vignetta di chiusura, se nella pagina resta posto.
const PHOTO = `<figure><img src="./gioco/aspetto/icona.svg" alt=""><figcaption>Il Mercato commenta le novità: “Affari d'oro!”</figcaption></figure>`;
const plain = html => html.replace(/^(<h[34]>)[^\p{L}\p{N}]+/u, '$1'); // i titoli senza simboli
const sheetHTML = p => `<div class="paper-page">
    <div class="paper-top"><span>${p.name}</span><b>Il Corriere del 7</b><span>${p.note}</span></div>
    <div class="paper-text ${p.even ? 'even' : ''}" style="font-size:${p.size}px">${p.html}</div>
    <div class="paper-foot"><span>Fondato sul capitale</span><span>${p.count}</span><span>Prezzo: 7 monete</span></div></div>`;

// Un rilascio occupa un foglio: il carattere cresce o cala per riempirlo; se non basta, continua sul foglio dopo.
function compose(chapters, book) {
  const probe = document.createElement('div');
  probe.className = 'paper-base';
  probe.style.visibility = 'hidden';
  book.append(probe);
  const small = book.clientHeight < 420;
  const sizes = small ? [16, 15, 14, 13] : [28, 25, 23, 21, 19, 18, 17, 16, 15, 14];
  const out = [];
  chapters.forEach((c, chapter) => {
    const blocks = c.blocks.map(plain);
    probe.innerHTML = sheetHTML({ ...c, html: '', count: '', size: 16 });
    const text = probe.querySelector('.paper-text');
    const fits = (list, size) => { text.style.fontSize = `${size}px`; text.innerHTML = list.join(''); return text.scrollWidth <= text.clientWidth + 1 && text.scrollHeight <= text.clientHeight + 1; };
    const size = sizes.find(s => fits(blocks, s));
    const sheets = [];
    if (size) sheets.push(fits([...blocks, PHOTO], size) ? [...blocks, PHOTO] : blocks);
    else {
      let page = [];
      for (const b of blocks) {
        if (page.length && !fits([...page, b], sizes.at(-1))) {
          const title = [];
          while (page.length > 1 && /^<h[34]/.test(page.at(-1))) title.unshift(page.pop());
          sheets.push(page); page = title;
        }
        page.push(b);
      }
      sheets.push(page);
    }
    sheets.forEach((s, i) => out.push({ chapter, name: c.name, note: c.note, html: s.join(''), size: size || sizes.at(-1), even: !!size, count: sheets.length > 1 ? `Foglio ${i + 1} di ${sheets.length}` : 'Edizione straordinaria' }));
  });
  probe.remove();
  return out;
}

export function closePaper() { shut?.(); }

// chapters: [{ name, note, blocks }], dal rilascio in uso al più vecchio. from: da dove esce il giornale.
export function openPaper(chapters, from) {
  if (view) return;
  try { localStorage.setItem(READ, document.getElementById('version').textContent); } catch { /* pazienza */ }
  document.querySelector('.paper-slot')?.classList.remove('fresh');
  const source = document.querySelector('.mini-paper')?.offsetParent ? document.querySelector('.mini-paper') : from;
  view = document.createElement('div');
  view.className = 'overlay paper-view';
  view.innerHTML = `<div class="paper-book" role="dialog" aria-modal="true" aria-label="Novità delle versioni"><div class="paper-base"></div></div>
    <div class="paper-nav"><button type="button" class="btn" data-turn="-1" aria-label="Versione più recente">◀</button><button type="button" class="btn primary">Chiudi</button>
      <button type="button" class="btn" data-turn="1" aria-label="Versione precedente">▶</button>
      ${chapters.length > 1 ? `<select class="btn" aria-label="Vai alla versione">${chapters.map((c, i) => `<option value="${i}">${c.name}</option>`).join('')}</select>` : ''}</div>`;
  document.body.append(view);
  const own = view;
  const book = own.firstElementChild;
  const base = book.firstElementChild;
  const pick = own.querySelector('select');
  let sheets = [], at = 0, flipping = null, down = null;

  const settle = () => {
    base.innerHTML = sheetHTML(sheets[at]);
    if (pick) pick.value = sheets[at].chapter;
    own.querySelector('[data-turn="-1"]').disabled = at === 0;
    own.querySelector('[data-turn="1"]').disabled = at === sheets.length - 1;
  };
  // Il foglio gira sulla piega: davanti ha mezza pagina vecchia, dietro mezza pagina nuova.
  const go = to => {
    if (!sheets[to] || to === at) return;
    flipping?.();
    const [old, next] = [sheetHTML(sheets[at]), sheetHTML(sheets[to])];
    const onward = to > at;
    at = to;
    settle();
    play('flick');
    if (still.matches) return;
    const half = (side, html, cls = '') => `<div class="paper-half ${side} ${cls}">${html}</div>`;
    const over = document.createElement('div');
    over.className = 'paper-turn';
    over.innerHTML = half(onward ? 'left' : 'right', old)
      + `<div class="paper-leaf ${onward ? 'right' : 'left'}">${half(onward ? 'right' : 'left', old, 'front')}${half(onward ? 'left' : 'right', next, 'back')}</div>`;
    book.append(over);
    const leaf = over.lastElementChild.animate({ transform: ['rotateY(0)', `rotateY(${onward ? -180 : 180}deg)`] }, { duration: 620, easing: 'cubic-bezier(.45, .05, .35, 1)', fill: 'forwards' });
    const end = flipping = () => { leaf.cancel(); over.remove(); if (flipping === end) flipping = null; };
    setTimeout(end, 640);
    if (!own.contains(document.activeElement) || document.activeElement.disabled) own.querySelector('.primary').focus({ preventScroll: true });
  };
  const layout = () => {
    const chapter = sheets[at]?.chapter ?? 0;
    flipping?.();
    sheets = compose(chapters, book);
    at = sheets.findIndex(s => s.chapter === chapter);
    settle();
  };
  layout();
  document.fonts?.ready.then(() => own === view && layout());
  addEventListener('resize', layout);
  if (pick) pick.onchange = () => go(sheets.findIndex(s => s.chapter === Number(pick.value)));

  // Entra girando su sé stesso dal footer, come nei vecchi film, e chiudendolo ci ritorna.
  const fromFooter = () => {
    const r = source.getBoundingClientRect(), b = { w: book.offsetWidth, x: book.offsetLeft + book.offsetWidth / 2, y: book.offsetTop + book.offsetHeight / 2 };
    return `translate(${r.left + r.width / 2 - b.x}px, ${r.top + r.height / 2 - b.y}px) scale(${Math.max(.04, r.width / b.w)})`;
  };
  play('whoosh');
  if (!still.matches) {
    book.animate({ transform: [`perspective(1600px) ${fromFooter()} rotateX(40deg) rotateZ(-360deg) rotateY(-180deg)`, 'perspective(1600px) translate(0, 0) scale(1) rotateX(0) rotateZ(0) rotateY(0)'] }, SPIN);
    own.animate({ backgroundColor: ['transparent', getComputedStyle(own).backgroundColor] }, SPIN);
  }
  const keys = e => {
    if (e.key === 'Escape') { e.stopImmediatePropagation(); shut(); }
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step && e.target.tagName !== 'SELECT') go(at + step);
    if (e.key === 'Tab') { // si resta tra i pulsanti del giornale
      e.preventDefault();
      const all = [...own.querySelectorAll('.btn:not(:disabled)')];
      all[(all.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
  };
  addEventListener('keydown', keys, true);
  shut = () => {
    shut = view = null;
    removeEventListener('keydown', keys, true);
    removeEventListener('resize', layout);
    from.focus?.({ preventScroll: true });
    if (still.matches) return own.remove();
    own.classList.add('closing');
    book.animate({ transform: ['perspective(1600px) translate(0, 0) scale(1) rotateX(0) rotateZ(0)', `perspective(1600px) ${fromFooter()} rotateX(40deg) rotateZ(360deg)`] }, { duration: 560, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' });
    own.animate({ backgroundColor: 'transparent' }, { duration: 560, fill: 'forwards' });
    setTimeout(() => own.remove(), 560);
  };
  // Si sfoglia trascinando il foglio, oppure toccandone la metà destra (avanti) o sinistra (indietro).
  own.onpointerdown = e => { down = e.target.closest('.paper-book') ? [e.clientX, e.clientY] : null; };
  own.onclick = e => {
    const b = e.target.closest('[data-turn]');
    if (b) return go(at + Number(b.dataset.turn));
    if (e.target.closest('.primary') || (e.target === own && !down)) return shut();
  };
  own.onpointerup = e => {
    if (!down) return;
    const by = e.clientX - down[0], moved = Math.hypot(by, e.clientY - down[1]);
    if (Math.abs(by) > 40) go(at - Math.sign(by));
    else if (moved < 10) go(at + (e.clientX < innerWidth / 2 ? -1 : 1));
  };
  own.querySelector('.primary').focus({ preventScroll: true });
}
