// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Scelta del personaggio, in sala d'attesa. Resta scelto per le partite dopo, il tutorial e il test.
import { figure } from './cast.js';
import { FIGURES, VIPS, nameOf, mottoOf } from './roster.js';

const KEY = 'setteh.figure';
let mine = null;
let admin = false; // solo gli amministratori vedono i personaggi riservati
export function unlockReserved(yes) { admin = yes; mine = null; }
const valid = id => (FIGURES.includes(id) || (admin && VIPS.includes(id)) ? id : null);
export function myFigure() {
  if (!mine) try { mine = valid(localStorage.getItem(KEY)); } catch { /* senza memoria vale solo per questa visita */ }
  return mine ??= FIGURES[0];
}
export function setFigure(id) {
  if (!valid(id)) return;
  mine = id;
  try { localStorage.setItem(KEY, id); } catch { /* come sopra */ }
}

// `taken`: personaggi degli altri, con il nome di chi li ha scelti (già reso sicuro per l'HTML).
let lastSex = 'm'; // scegliendo un amministratore la fila resta com'era, di uomini o di donne
export function pickerHTML(chosen, taken = {}) {
  const reserved = VIPS.includes(chosen);
  const [who, own] = chosen.split('-'), sex = reserved ? lastSex : (lastSex = own);
  const button = (id, cls, inner, pressed) => `<button type="button" class="${cls}" data-act="figure" data-figure="${id}" aria-pressed="${pressed}"
    ${taken[id] ? `disabled title="Già scelto da ${taken[id]}"` : `title="${nameOf(id)}"`}>${inner}</button>`;
  const faces = ids => ids.map(id => button(id, 'cast-one', `<img src="${figure(id)}" alt="${nameOf(id)}">`, id === chosen)).join('');
  return `<h3>Il tuo Capitalista</h3>
    <div class="cast-now"><img src="${figure(chosen)}" alt="">
      <div><p class="cast-name">${nameOf(chosen)}</p><p class="muted">“${mottoOf(chosen)}”</p>
        ${reserved ? '<p class="muted">Riservato agli amministratori</p>' : `<div class="sexes" role="group" aria-label="Uomo o donna">${[['m', 'Uomo'], ['f', 'Donna']].map(([s, text]) => button(`${who}-${s}`, 'btn small', text, s === sex)).join('')}</div>`}</div></div>
    <div class="cast-rows"><div class="cast-row" role="group" aria-label="Personaggio">${faces(FIGURES.filter(id => id.endsWith(`-${sex}`)))}</div>
      ${admin || reserved ? `<div class="cast-row cast-vips" role="group" aria-label="Amministratori, uguali per uomo e donna"><span aria-hidden="true">Amministratori</span>${faces(VIPS)}</div>` : ''}</div>`;
}
