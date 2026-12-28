// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Giocatore automatico per provare l'interfaccia: clicca a caso i pulsanti disponibili.
// Uso (solo in LOCAL o TEST), dalla console del browser di ogni scheda:
//   (await import('/tests/bot.js')).play()
export function play(ms = 120) {
  const stats = { clicks: 0, errors: [], toasts: {} };
  addEventListener('error', e => stats.errors.push(e.message));
  addEventListener('unhandledrejection', e => stats.errors.push(String(e.reason)));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const visible = el => !el.disabled && el.offsetParent !== null;
  const timer = setInterval(() => {
    const toast = document.getElementById('toast');
    if (!toast.hidden) { stats.toasts[toast.textContent] = (stats.toasts[toast.textContent] || 0) + 1; toast.hidden = true; }
    const modal = document.getElementById('modal');
    if (!modal.hidden) return document.getElementById('modalClose').click();
    if (!document.getElementById('endBanner').hidden) return clearInterval(timer);
    const urgent = [...document.querySelectorAll('.urgent button')].filter(visible);
    const all = urgent.length ? urgent : [...document.querySelectorAll('#actionPanel button, #loot button, #hand button, #cardDetail button')].filter(visible);
    if (all.length) { stats.clicks++; pick(all).click(); }
  }, ms);
  stats.stop = () => clearInterval(timer);
  return (globalThis.bot = stats);
}
