// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Un volume con la sua barra sulla radiolina: da 0 a 100, più lo spegnimento che ricorda dove stava la barra.
// Uno per i suoni e uno per la musica; ognuno li regola sul proprio dispositivo.

// old: i valori salvati dalle versioni precedenti; max: il volume vero con la barra in fondo.
export function makeVolume({ key, start, max, old = {} }) {
  let value = start;
  let off = false;
  try {
    const saved = localStorage.getItem(key) ?? '';
    if (Object.hasOwn(old, saved)) [value, off] = old[saved] ? [old[saved], false] : [start, true];
    else if (/^(off:)?\d{1,3}$/.test(saved)) { value = Math.min(100, parseInt(saved.replace('off:', ''), 10)); off = saved.startsWith('off:'); }
  } catch { /* senza memoria vale il volume di partenza */ }

  const volume = {
    get value() { return value; },
    get off() { return off || value === 0; },
    // l'orecchio non sente in proporzione: al quadrato la barra è regolare
    get gain() { return volume.off ? 0 : volume.level; },
    get level() { return max * ((value || start) / 100) ** 2; }, // la barra anche da spento; in fondo a zero vale quella di partenza
    set(n) { value = Math.max(0, Math.min(100, Math.round(Number(n) || 0))); off = false; save(); },
    turn(on) { off = !on; if (on && value === 0) value = start; save(); },
  };
  function save() { try { localStorage.setItem(key, `${off ? 'off:' : ''}${value}`); } catch { /* vale per questa visita */ } }
  return volume;
}
