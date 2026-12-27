// Il pulsante audio, sempre visibile: apre un piccolo menù con i volumi di effetti e musica e il tasto per spegnere tutto.
import { isMuted, onVolume, paintSounds, setMuted, soundsOff, turnSounds } from './suoni.js';
import { musicOff, paintMusic, refreshMusic, turnMusic } from './musica.js';

const silent = () => isMuted() || (soundsOff() && musicOff());

export function toggleSilence() {
  const wake = silent();
  setMuted(!wake);
  // se dalle Opzioni erano spenti tutti e due, riaccendere deve farsi sentire
  if (wake && soundsOff() && musicOff()) { turnSounds(true); turnMusic(true); }
}

let menu = null;
let opener = null;
export function closeAudio() {
  if (!menu) return;
  menu.remove(); menu = null;
  opener.setAttribute('aria-expanded', 'false');
}
export function openAudio(button) {
  if (menu) return closeAudio();
  opener = button;
  menu = document.createElement('div');
  menu.className = 'audio-menu';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Audio');
  menu.innerHTML = `<div class="holds-pick sound-pick" role="group" aria-label="Effetti sonori"></div>
    <div class="holds-pick music-pick" role="group" aria-label="Musica"></div>
    <button type="button" class="btn small silence" data-act="silence"></button>`;
  document.body.append(menu);
  const box = button.getBoundingClientRect();
  menu.style.top = `${box.bottom + 8}px`;
  menu.style.right = `${Math.max(8, Math.min(document.documentElement.clientWidth - box.right, document.documentElement.clientWidth - menu.offsetWidth - 8))}px`;
  button.setAttribute('aria-expanded', 'true');
  paintSounds(); paintMusic(); paint();
}
// Si chiude toccando fuori o con Esc.
addEventListener('pointerdown', e => { if (menu && !e.target.closest('.audio-menu, .audio-toggle')) closeAudio(); });
addEventListener('keydown', e => { if (menu && e.key === 'Escape') { closeAudio(); opener.focus(); } });
let wide = innerWidth;
addEventListener('resize', () => { if (innerWidth !== wide) closeAudio(); wide = innerWidth; }); // la barra del browser che va e viene non conta

function paint() {
  const off = silent();
  document.querySelectorAll('.audio-toggle').forEach(el => {
    el.classList.toggle('off', off);
    el.title = off ? 'Audio spento' : 'Audio';
  });
  const button = menu?.querySelector('.silence');
  if (button) button.textContent = off ? 'Riattiva l\'audio' : 'Disattiva tutto';
}

export function startAudio() {
  document.querySelectorAll('.audio-toggle').forEach(el => {
    el.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><g class="waves"><path d="M15.5 9q2 3 0 6"/><path d="M18.5 6.5q4 5.500 0 11"/></g><path class="cross" d="M15.500 9.500l5 5m0-5l-5 5"/></svg>`;
  });
  onVolume(() => { refreshMusic(); paint(); });
  paint();
}
