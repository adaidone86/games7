// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// La mano che tiene le carte, scelta da ognuno sul proprio dispositivo: l'altra gioca quella scelta.
// All'apertura la imposta già lo script in index.html, per non spostarla sotto gli occhi.
const HANDS = { sinistra: 'Sinistra', destra: 'Destra' }; // nell'ordine in cui si vedono
export const holds = () => (document.documentElement.dataset.holds === 'sinistra' ? 'sinistra' : 'destra');

export function setHolds(id) {
  if (!Object.hasOwn(HANDS, id)) return;
  document.documentElement.dataset.holds = id;
  try { localStorage.setItem('setteh.holds', id); } catch { /* senza memoria vale solo per questa visita */ }
  paintHolds();
}

export function paintHolds() {
  document.querySelectorAll('.holds-pick:not(.deck-pick, .offline-pick, .slow-pick)').forEach(el => {
    el.innerHTML = `<span>Tieni le carte con la mano</span>${Object.entries(HANDS).map(([id, name]) =>
      `<button type="button" class="holds" data-act="holds" data-holds="${id}" aria-pressed="${id === holds()}">${name}</button>`).join('')}`;
  });
}
