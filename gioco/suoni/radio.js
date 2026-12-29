// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// La radiolina anni '80, l'unico comando dell'audio: cambia la canzone, la accende, la spegne, regola i volumi di musica
// ed effetti e silenzia tutto. Si apre dal pulsante in alto a destra in partita, nel tutorial e nel Test; nelle altre schermate al suo posto
// c'è una cassa, che attiva e disattiva soltanto l'audio. Le stazioni sono i brani della cartella di quel momento: menù, partita o ringraziamenti (musica.js).
import { onMusic, radio, radioVolume, refreshSongs, tune, turnRadio } from './musica.js';
import { isMuted, onVolume, play, setMuted, setSoundLevel, soundLevel } from './suoni.js';

let box = null;
let opener = null;
let onlyMute = true; // vero nell'accesso, che è la prima schermata

const cone = '<svg class="cone" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="36"/><g class="beat"><circle class="ring" cx="40" cy="40" r="27"/><path d="M19 47l9 12M17 38l22 28M21 28l28 36M28 21l27 33M39 17l22 27"/><circle class="dome" cx="40" cy="40" r="11"/></g><g class="screws"><circle cx="8" cy="8" r="2.5"/><circle cx="72" cy="8" r="2.5"/><circle cx="8" cy="72" r="2.5"/><circle cx="72" cy="72" r="2.5"/></g></svg>';
const scale = `<svg viewBox="0 0 200 26" preserveAspectRatio="none" aria-hidden="true"><path d="${Array.from({ length: 41 }, (_, i) => `M${i * 5} 26v-${i % 5 ? 5 : 10}`).join('')}"/></svg>
  <span aria-hidden="true">${[88, 92, 96, 100, 104, 108].map(n => `<i>${n}</i>`).join('')}</span>`;

// I due disegni del pulsante: la radio, e la cassa dove l'audio si accende e si spegne soltanto.
const RADIO = '<svg viewBox="0 0 30 24" width="28" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 8L22 1.5"/><rect x="2" y="8" width="26" height="14.5" rx="2.5"/><circle cx="9" cy="15.3" r="3.6"/><path d="M16.5 12.500h8M16.5 18h1.500m2.5 0h1.500m2.5 0h.1"/><path class="cross" d="M3 22L27 2" stroke-width="3"/></svg>';
const SPEAKER = '<svg viewBox="2 3 21 18" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><g class="waves"><path d="M15.5 9q2 3 0 6"/><path d="M18.5 6.5q4 5.5 0 11"/></g><path class="cross" d="M15.5 9.5l5 5m0-5l-5 5"/></svg>';

export function closeRadio() {
  if (!box) return;
  box.remove(); box = null;
  opener.setAttribute('aria-expanded', 'false');
}

export function limitRadio(yes) {
  onlyMute = yes;
  document.querySelectorAll('.radio-toggle').forEach(el => {
    if (el.classList.toggle('speaker', yes) !== (el.dataset.icon === 'cassa') || !el.dataset.icon) {
      el.dataset.icon = yes ? 'cassa' : 'radio';
      el.innerHTML = yes ? SPEAKER : RADIO;
    }
    if (yes) el.removeAttribute('aria-expanded'); else el.setAttribute('aria-expanded', String(!!box));
  });
  paint();
}

// La cassa dei Ringraziamenti: lì c'è solo la musica, quindi mostra e accende quella anche se era spenta dalla radio.
export function musicButton() {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'btn radio-toggle speaker';
  el.dataset.icon = 'cassa';
  el.dataset.music = '';
  el.innerHTML = SPEAKER;
  el.onclick = () => {
    if (radio().on) return setMuted(true);
    setMuted(false);
    if (!radio().on) turnRadio(true);
  };
  return el;
}

export function openRadio(button) {
  if (onlyMute) return toggleSilence();
  if (box) return closeRadio();
  opener = button;
  box = document.createElement('div');
  box.className = 'radio';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Radio');
  box.innerHTML = `<i class="aerial"></i><i class="grip"></i><div class="radio-body">${cone}
    <div class="radio-mid">
      <div class="radio-show"><small>RADIO SETTEH</small><b role="status"><span></span></b></div>
      <label class="tuner">${scale}<input type="range" min="0" step="1" aria-label="Sintonia"></label>
      <div class="radio-keys"><button type="button" data-step="-1" aria-label="Canzone precedente"><i></i><i></i></button><button type="button" class="power"></button><button type="button" data-step="1" aria-label="Canzone successiva"><i></i><i></i></button></div>
      <label class="radio-volume"><span>Musica</span><input type="range" min="0" max="100" step="1"></label>
      <label class="radio-volume"><span>Effetti</span><input type="range" min="0" max="100" step="1"></label>
      <button type="button" class="link silence"></button>
    </div>${cone}</div>`;
  document.body.append(box);
  const at = button.getBoundingClientRect();
  const wide = document.documentElement.clientWidth;
  box.style.top = `${at.bottom + 8}px`;
  box.style.right = `${Math.max(8, Math.min(wide - at.right - 60, wide - box.offsetWidth - 8))}px`;
  button.setAttribute('aria-expanded', 'true');

  const [dial, level, effects] = box.querySelectorAll('input');
  const go = i => {
    const { songs } = radio();
    play('tune');
    if (!songs.length) return;
    tune(songs[(i + songs.length) % songs.length].id);
  };
  dial.addEventListener('input', () => go(Number(dial.value)));
  level.addEventListener('input', () => radioVolume(level.value));
  effects.addEventListener('input', () => setSoundLevel(effects.value));
  effects.addEventListener('change', () => play('coinsUp')); // si sente il volume scelto
  box.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => go(radio().at + Number(b.dataset.step))));
  box.querySelector('.power').addEventListener('click', () => { play('tap'); turnRadio(!radio().on); });
  box.querySelector('.silence').addEventListener('click', toggleSilence);
  paint();
  refreshSongs(); // cerca le canzoni nuove
}

const silent = () => isMuted() || (!radio().on && !soundLevel());
function toggleSilence() {
  if (!silent()) return setMuted(true);
  setMuted(false);
  if (silent()) { setSoundLevel(60); turnRadio(true); } // erano spenti tutti e due: riaccendere deve farsi sentire
}

function paint() {
  const { on, at, songs, volume } = radio();
  const name = songs[at]?.name ?? 'Nessuna canzone';
  document.querySelectorAll('.radio-toggle').forEach(el => {
    const music = 'music' in el.dataset, off = music ? !on : silent();
    el.classList.toggle('on', on);
    el.classList.toggle('off', off);
    el.title = music || onlyMute ? `${off ? 'Riattiva' : 'Disattiva'} ${music ? 'la musica' : 'l\'audio'}` : on ? `Radio: ${name}` : 'Radio spenta';
    el.setAttribute('aria-label', music || onlyMute ? el.title : 'Radio');
  });
  if (!box) return;
  box.classList.toggle('on', on);
  const text = box.querySelector('.radio-show span');
  const title = on ? name : 'Spenta';
  if (text.textContent !== title) {
    text.textContent = title;
    text.className = '';
    const extra = text.offsetWidth - text.parentElement.clientWidth;
    if (extra > 0) { text.style.setProperty('--extra', `${-extra - 6}px`); text.className = 'long'; } // i titoli lunghi scorrono
  }
  const [dial, level, effects] = box.querySelectorAll('input');
  dial.max = Math.max(0, songs.length - 1);
  dial.value = at;
  dial.setAttribute('aria-valuetext', title);
  for (const [bar, value] of [[level, volume], [effects, soundLevel()]]) { bar.value = value; bar.style.setProperty('--at', `${value}%`); }
  box.querySelector('.power').textContent = on ? 'Spegni' : 'Accendi';
  box.querySelector('.silence').textContent = silent() ? 'Riattiva l\'audio' : 'Silenzia tutto';
}

addEventListener('pointerdown', e => { if (box && !e.target.closest('.radio, .radio-toggle')) closeRadio(); });
addEventListener('keydown', e => { if (box && e.key === 'Escape') { closeRadio(); opener.focus(); } });
let wide = innerWidth;
addEventListener('resize', () => { if (innerWidth !== wide) closeRadio(); wide = innerWidth; });

export function startRadio() {
  onMusic(paint);
  onVolume(paint);
  limitRadio(onlyMute);
}
