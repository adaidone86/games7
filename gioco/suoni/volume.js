// Un volume con la sua barra nelle Opzioni: da 0 a 100, più lo spegnimento che ricorda dove stava la barra.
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
    get gain() { return volume.off ? 0 : max * (value / 100) ** 2; },
    set(n) { value = Math.max(0, Math.min(100, Math.round(Number(n) || 0))); off = false; save(); },
    turn(on) { off = !on; if (on && value === 0) value = start; save(); },
  };
  function save() { try { localStorage.setItem(key, `${off ? 'off:' : ''}${value}`); } catch { /* vale per questa visita */ } }
  return volume;
}

// Disegna la riga una volta sola e poi la aggiorna, così la barra non si interrompe mentre la si trascina.
export function paintVolume(selector, volume, { title, offName, onChange, onRelease }) {
  document.querySelectorAll(selector).forEach(el => {
    if (!el.firstChild) {
      el.innerHTML = `<span>${title}</span><button type="button" class="holds volume-off">${offName}</button>
        <input type="range" min="0" max="100" step="1" aria-label="${title}"><output></output>`;
      el.querySelector('button').addEventListener('click', () => { volume.turn(volume.off); onChange(); if (!volume.off) onRelease?.(); });
      const bar = el.querySelector('input');
      bar.addEventListener('input', () => { volume.set(bar.value); onChange(); });
      bar.addEventListener('change', () => onRelease?.());
    }
    const shown = volume.off ? 0 : volume.value;
    el.querySelector('button').setAttribute('aria-pressed', volume.off);
    el.querySelector('input').value = shown;
    el.querySelector('input').style.setProperty('--at', `${shown}%`);
    el.querySelector('output').textContent = `${shown}%`;
  });
}
