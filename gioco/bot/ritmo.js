// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// "Rallenta i bot": tra una giocata e l'altra passano 3 secondi in più. Vale per le partite aperte da questo dispositivo.
const KEY = 'setteh.botLenti';
const MORE = 3000;
let slow = false;
try { slow = localStorage.getItem(KEY) === '1'; } catch { /* senza memoria parte al ritmo normale */ }

export const isSlow = () => slow;
export const extra = () => (slow ? MORE : 0);

export function setSlow(value) {
  slow = value;
  try { localStorage.setItem(KEY, slow ? '1' : '0'); } catch { /* vale per questa visita */ }
  paintSlow();
}

export function paintSlow() {
  const box = document.querySelector('.slow-pick');
  if (box) box.innerHTML = `<span>Velocità dei bot</span>${[[false, 'Normale'], [true, 'Lenta (+3 secondi)']].map(([v, text]) =>
    `<button type="button" class="holds" data-act="slowBots" data-slow="${v ? 1 : 0}" aria-pressed="${v === slow}">${text}</button>`).join('')}`;
  const link = document.getElementById('slowLink');
  if (link) link.textContent = slow ? 'Bot a velocità normale' : 'Rallenta i bot';
}
