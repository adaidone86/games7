// Scelta del personaggio, nella home e in sala d'attesa.
import { figure } from './cast.js';
import { ROSTER, FIGURES, nameOf } from './roster.js';

const KEY = 'setteh.figure';
let mine = null;
const valid = id => (FIGURES.includes(id) ? id : null);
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
export function pickerHTML(chosen, taken = {}) {
  const [who, sex] = chosen.split('-');
  const button = (id, cls, inner, pressed) => `<button type="button" class="${cls}" data-act="figure" data-figure="${id}" aria-pressed="${pressed}"
    ${taken[id] ? `disabled title="Già scelto da ${taken[id]}"` : `title="${nameOf(id)}"`}>${inner}</button>`;
  return `<h3>Il tuo Capitalista</h3>
    <div class="cast-now"><img src="${figure(chosen)}" alt="">
      <div><p class="cast-name">${nameOf(chosen)}</p><p class="muted">“${ROSTER[who].motto}”</p>
        <div class="sexes" role="group" aria-label="Uomo o donna">${[['m', 'Uomo'], ['f', 'Donna']].map(([s, text]) => button(`${who}-${s}`, 'btn small', text, s === sex)).join('')}</div></div></div>
    <div class="cast-row" role="group" aria-label="Personaggio">${Object.keys(ROSTER).map(w =>
      button(`${w}-${sex}`, 'cast-one', `<img src="${figure(`${w}-${sex}`)}" alt="${nameOf(`${w}-${sex}`)}">`, w === who)).join('')}</div>`;
}
