// Veste grafica: solo aspetto, scelta da ognuno sul proprio dispositivo.
// "giornale" è css/style.css; le altre aggiungono un file di stile legato a html[data-look="…"].
// All'apertura la imposta già lo script in index.html, per non mostrare per un attimo quella sbagliata.
const KEY = 'setteh.veste';
export const LOOKS = {
  vignetta: { name: 'Vignetta', color: '#17130f', news: 'Ultim\'ora dal Mercato' },
  tavolo: { name: 'Tavolo da gioco', color: '#3b1a0e', news: 'Nuova legge sul tavolo' },
  giornale: { name: 'Giornale', color: '#14171f', news: 'Edizione straordinaria' },
};

// Con il tavolo (tutte tranne il Giornale): la mano che tiene le carte. L'altra gioca quella scelta.
const HANDS = { sinistra: 'Sinistra', destra: 'Destra' }; // nell'ordine in cui si vedono
export const holds = () => (document.documentElement.dataset.holds === 'sinistra' ? 'sinistra' : 'destra');

export function setHolds(id) {
  if (!Object.hasOwn(HANDS, id)) return;
  document.documentElement.dataset.holds = id;
  try { localStorage.setItem('setteh.holds', id); } catch { /* come sopra */ }
  paintLook();
}

export const look = () => (Object.hasOwn(LOOKS, document.documentElement.dataset.look ?? '') ? document.documentElement.dataset.look : 'vignetta');
export const lookInfo = () => LOOKS[look()];

export function setLook(id) {
  if (!Object.hasOwn(LOOKS, id)) return;
  document.documentElement.dataset.look = id;
  try { localStorage.setItem(KEY, id); } catch { /* senza memoria vale solo per questa visita */ }
  paintLook();
}

export function paintLook() {
  const now = look();
  document.querySelector('meta[name="theme-color"]').content = LOOKS[now].color;
  document.querySelectorAll('.look-pick').forEach(el => {
    el.innerHTML = `<span>Grafica</span>${Object.entries(LOOKS).map(([id, l]) =>
      `<button type="button" data-act="look" data-look-id="${id}" aria-pressed="${id === now}"><i class="swatch ${id}" aria-hidden="true">7</i>${l.name}</button>`).join('')}${now !== 'giornale' ? `<span>Tieni le carte con la mano</span>${Object.entries(HANDS).map(([id, name]) =>
      `<button type="button" class="holds" data-act="holds" data-holds="${id}" aria-pressed="${id === holds()}">${name}</button>`).join('')}` : ''}`;
  });
}
