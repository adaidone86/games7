// La musica: fuori dalla partita, dall'accesso all'Amministrazione, suona sempre MENU; in partita il brano scelto dal giocatore nelle Opzioni.
// Per aggiungere un brano basta metterlo nella cartella music e scrivere qui una riga.
import { isMuted, setMuted } from './suoni.js';
import { makeVolume, paintVolume } from './volume.js';

export const SONGS = {
  bigband: { name: 'Big Band Swing', file: 'Big Band Swing, Jazz.mp3' },
  swingity: { name: 'Electro Swingity', file: 'Electro Swingity [No Copyright Music].mp3' },
  peyruis: { name: 'Swing (Peyruis)', file: '[Electro Swing] Peyruis - Swing [No Copyright Music].mp3' },
  piccolo: { name: 'Piccolo and a Cane (TeknoAxe)', file: '[Electro Swing] TeknoAxe - Piccolo and a Cane [No Copyright Music].mp3' },
  swing: { name: 'Swing, come nel menu', file: 'Swing [No Copyright Music].mp3' },
};
const MENU = 'swing';
const NONE = 'nessuna';
const urlOf = id => new URL(`../../music/${encodeURIComponent(SONGS[id].file)}`, import.meta.url).href;

const volume = makeVolume({ key: 'setteh.music', start: 50, max: .6 });
const FADE = 1.2; // secondi per entrare e uscire
const SWAP = .35; // per passare da un brano all'altro

const recall = (key, valid, start) => { try { const old = localStorage.getItem(key); return valid(old) ? old : start; } catch { return start; } };
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* vale per questa visita */ } };
let song = recall('setteh.song', v => v === NONE || Object.hasOwn(SONGS, v), 'bigband');

let place = null; // 'menu' o 'game'; null finché non si apre la prima schermata
let trying = null; // il brano in ascolto di prova, finché le Opzioni sono aperte
let touched = false; // i browser permettono la musica solo dopo il primo tocco
let loaded = null; // il brano nel lettore
let menuAt = 0; // il menu riprende da dove era rimasto
let ctx, audio, gain, timer;

const wanted = () => {
  const id = trying ?? (place === 'menu' ? MENU : place === 'game' ? song : NONE);
  return id !== NONE && touched && !volume.off && !isMuted() && !document.hidden ? id : null;
};

// Il volume passa da qui e non da audio.volume, che su iPhone non funziona.
function build() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return false;
  ctx = new Context();
  audio = new Audio();
  audio.preload = 'none'; // finché non serve il file non viene scaricato
  audio.loop = true;
  gain = ctx.createGain();
  gain.gain.value = 0;
  ctx.createMediaElementSource(audio).connect(gain).connect(ctx.destination);
  return true;
}

function fade(to, seconds) {
  const now = ctx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(to, now + seconds);
}

function rest() {
  if (loaded === MENU) menuAt = audio.currentTime;
  audio.pause();
}

function start(id) {
  const playing = loaded === id && !audio.paused; // allora cambia solo il volume
  if (loaded !== id) {
    if (!audio.paused) rest();
    loaded = id;
    audio.src = urlOf(id);
    audio.currentTime = id === MENU && !trying ? menuAt : 0;
  }
  ctx.resume().catch(() => {});
  if (audio.paused) audio.play().catch(() => {}); // rifiutata o file mancante: si gioca senza musica
  fade(volume.gain, playing ? .1 : FADE);
}

function update() {
  const id = wanted();
  if (!audio && !(id && build())) return;
  clearTimeout(timer);
  if (!id) {
    const seconds = document.hidden ? .05 : FADE;
    fade(0, seconds);
    timer = setTimeout(rest, seconds * 1000);
  } else if (loaded === id || audio.paused || trying) start(id); // l'ascolto parte subito, dentro il tocco
  else {
    fade(0, SWAP);
    timer = setTimeout(() => start(id), SWAP * 1000);
  }
  paintListen();
}

// Dove si trova il giocatore.
export function musicFor(where) {
  if (where === place) return;
  if (where === 'game' && loaded === song && song !== MENU) loaded = null; // ogni partita comincia dall'inizio del brano
  place = where;
  update();
}

export function turnMusic(on) {
  volume.turn(on);
  changed();
}

function changed() {
  if (trying === NONE) trying = null; // per regolarlo serve sentire qualcosa: torna la musica del menu
  setMuted(false); // riaccende l'audio e avvisa musica e pulsante
  paintMusic();
}

// Sceglie il brano della partita e lo fa ascoltare.
function setSong(id) {
  if (id !== NONE && !Object.hasOwn(SONGS, id)) return;
  song = id;
  remember('setteh.song', id);
  listen(id);
}

function listen(id) {
  trying = id;
  touched = true;
  if (id !== NONE) {
    loaded = null; // riparte dall'inizio
    if (musicOff()) return turnMusic(true);
    if (isMuted()) return setMuted(false);
  }
  update();
}
// Il pulsante accanto al brano: ascolta e ferma.
export const toggleListen = () => listen(trying && trying !== NONE ? NONE : song);
// Chiuse le Opzioni torna la musica del menu.
export function endListen() {
  if (trying === null) return;
  trying = null;
  loaded = null;
  update();
}

export const musicOff = () => volume.off;
export const refreshMusic = update;

function paintListen() {
  const on = trying !== null && wanted() !== null;
  document.querySelectorAll('.song-listen').forEach(el => {
    el.textContent = on ? 'Ferma' : 'Ascolta';
    el.disabled = song === NONE;
  });
}

export function paintMusic() {
  paintVolume('.music-pick', volume, { title: 'Musica', offName: 'Spenta', onChange: changed });
  document.querySelectorAll('.song-pick').forEach(el => {
    if (!el.firstChild) {
      el.innerHTML = `<label for="songSelect">Musica in partita</label><select id="songSelect">
        ${Object.entries(SONGS).map(([id, s]) => `<option value="${id}">${s.name}</option>`).join('')}<option value="${NONE}">Nessuna canzone</option></select>
        <button type="button" class="holds song-listen" data-act="listen"></button>`;
      el.querySelector('select').addEventListener('change', e => setSong(e.target.value));
    }
    el.querySelector('select').value = song;
  });
  paintListen();
}

export function startMusic() {
  // pointerup e keydown sbloccano l'audio su tutti i browser; se il primo tentativo è rifiutato si riprova al tocco dopo
  for (const type of ['pointerup', 'click', 'keydown']) addEventListener(type, () => { if (!touched || (wanted() && audio?.paused)) { touched = true; update(); } }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', update);
  // Dove il browser lo consente, per esempio nell'app installata, non serve nemmeno il primo tocco.
  if (!musicOff() && !isMuted() && build()) ctx.onstatechange = () => { if (ctx.state === 'running' && !touched) { touched = true; update(); } };
}

// Per le prove.
export const musicState = () => ({ level: volume.value, off: volume.off, song, place, trying, loaded, playing: !!audio && !audio.paused, time: audio?.currentTime ?? 0, volume: gain?.gain.value ?? 0, audio });
