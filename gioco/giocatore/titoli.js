// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Ringraziamenti & Licenza: i testi scorrono verso l'alto e scompaiono in lontananza, come i titoli di un film di fantascienza.
// I testi stanno nella cartella testi/ (PREMESSA, RINGRAZIAMENTI, LICENSE): qui si leggono a ogni apertura.
// Un tocco ferma e fa ripartire; rotella, frecce o dito portano avanti e indietro. Alla fine si torna al menù da soli.
import { creditsMusic } from '../suoni/musica.js';
import { musicButton } from '../suoni/radio.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const MISSING = '<p>Testo non disponibile: controlla la connessione e riprova.</p>';
const SPEED = 1.55; // righe di carattere al secondo

// Il file si mostra com'è: ogni riga resta una riga, una riga vuota stacca un gruppo dall'altro.
// {sette} e {conto} fanno il conto finale: 150 € per ogni 7 letto.
const PRICE = 150;
export function thanksHTML(text) {
  const shown = text.split(/\r?\n/).filter(l => !l.startsWith('#')).map(l => l.trim()).join('\n');
  const sevens = (shown.replace(/\{\w+\}/g, '').match(/7|sette|setth/gi) ?? []).length;
  const filled = shown.replaceAll('{sette}', sevens).replaceAll('{conto}', (sevens * PRICE).toLocaleString('it-IT', { useGrouping: 'always' }));
  return filled.split(/\n{2,}/).map(b => b.trim()).filter(Boolean)
    .map(b => `<p class="name">${esc(b).replaceAll('\n', '<br>')}</p>`).join('');
}

export function licenseHTML(text) {
  const italian = text.replaceAll('\r', '').split(/^-{5,}$/m)[0].trim();
  return italian.split(/\n\s*\n/).flatMap(block => (/^\s*- /.test(block)
    ? block.split(/^\s*- /m).filter(l => l.trim()).map(l => `<p class="item">${esc(l.replace(/\s+/g, ' ').trim())}</p>`)
    : [`<p${block.includes('©') ? ' class="name"' : ''}>${esc(block.trim()).replaceAll('\n', block.includes('©') ? '<br>' : ' ')}</p>`])).join('');
}

const read = async (file, toHTML) => {
  const res = await fetch(file, { cache: 'no-cache' }).catch(() => null);
  const text = res?.ok ? await res.text().catch(() => null) : null;
  return text === null ? MISSING : toHTML(text);
};

let open = false;
export async function showCredits(opener) {
  if (open) return;
  open = true;
  const [foreword, thanks, license] = await Promise.all([read('testi/PREMESSA', thanksHTML), read('testi/RINGRAZIAMENTI', thanksHTML), read('testi/LICENSE', licenseHTML)]);

  const box = document.createElement('div');
  box.className = `credits${still.matches ? ' calm' : ''}`;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Premessa, Ringraziamenti e Licenza');
  box.innerHTML = `<div class="space"><div class="plane"><div class="crawl">
      <h2>Premessa</h2>${foreword}
      <h2>Ringraziamenti</h2>${thanks}
      <h2>Licenza</h2>${license}
    </div></div></div>
    <div class="credits-nav"><button type="button" class="btn" data-pause>Pausa</button><button type="button" class="btn primary" data-close>Chiudi</button></div>`;
  if (!document.documentElement.classList.contains('offline')) box.querySelector('.credits-nav').append(musicButton()); // senza rete non c'è musica
  document.body.append(box);
  creditsMusic(true);
  const crawl = box.querySelector('.crawl'), pause = box.querySelector('[data-pause]'), shutBtn = box.querySelector('[data-close]');

  let pos = 0, last = 0, playing = true, frame = 0, drag = null;
  const em = () => parseFloat(getComputedStyle(crawl).fontSize);
  let size = em();
  const end = () => crawl.offsetHeight + box.offsetHeight * 2.5; // quando anche l'ultima riga è lontana
  const paint = () => {
    crawl.style.transform = `translateY(${-pos}px)`;
    pause.textContent = playing ? 'Pausa' : 'Riprendi';
  };
  const move = px => {
    pos = Math.max(0, pos + px);
    paint();
    if (pos >= end()) shut();
  };
  const toggle = () => { playing = !playing; paint(); };
  const tick = now => {
    const dt = Math.min(100, now - (last || now)); // al rientro da un'altra scheda non salta avanti
    last = now;
    frame = requestAnimationFrame(tick);
    if (playing && !drag) move(SPEED * size * dt / 1000);
  };

  const onResize = () => { const before = size; size = em(); pos *= size / before; paint(); };
  const onKey = e => {
    if (e.key === 'Escape') { e.stopImmediatePropagation(); shut(); }
    else if (e.key === 'Tab') { e.preventDefault(); const all = [...box.querySelectorAll('.credits-nav button')].filter(b => b.offsetWidth); all.at((all.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1)) % all.length).focus(); }
    else if (e.key === 'ArrowDown' && !still.matches) { e.preventDefault(); move(size * 2); }
    else if (e.key === 'ArrowUp' && !still.matches) { e.preventDefault(); move(-size * 2); }
  };
  function shut() {
    if (box.classList.contains('closing')) return;
    cancelAnimationFrame(frame);
    removeEventListener('keydown', onKey, true);
    removeEventListener('resize', onResize);
    box.classList.add('closing');
    setTimeout(() => box.remove(), still.matches ? 0 : 300);
    open = false;
    creditsMusic(false);
    opener?.focus({ preventScroll: true });
  }
  addEventListener('keydown', onKey, true);
  shutBtn.onclick = shut;
  shutBtn.focus({ preventScroll: true });
  if (still.matches) return; // niente movimento: una pagina che si scorre da sé

  addEventListener('resize', onResize);
  pause.onclick = toggle;
  box.addEventListener('wheel', e => { e.preventDefault(); move(e.deltaY * (e.deltaMode ? size : 1)); }, { passive: false });
  box.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || !e.isPrimary) return;
    drag = { y: e.clientY, moved: false };
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientY - drag.y) < 6) return;
    drag.moved = true;
    move((drag.y - e.clientY) * 1.6);
    drag.y = e.clientY;
  });
  box.addEventListener('pointerup', () => { if (drag && !drag.moved) toggle(); drag = null; });
  box.addEventListener('pointercancel', () => { drag = null; });
  paint();
  frame = requestAnimationFrame(tick);
}
