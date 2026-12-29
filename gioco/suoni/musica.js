// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// La musica. Ogni parte del gioco usa le canzoni che trova nella propria cartella, senza altri elenchi da tenere aggiornati:
//   music/menu            dall'accesso all'Amministrazione, tutto ciò che non è una partita
//   music/partita         la partita
//   music/ringraziamenti  Ringraziamenti & Licenza; se è vuota continua quella del menù
// Se in una cartella ce n'è più di una si cambia con la radiolina (radio.js); all'inizio suona la prima in ordine alfabetico.
import { isMuted, onVolume, setMuted } from './suoni.js';
import { makeVolume } from './volume.js';

const MUSIC = new URL('../../music/', import.meta.url);
export const songs = { menu: [], partita: [], ringraziamenti: [] }; // { id: 'cartella/file', name }
const urlOf = id => new URL(id.split('/').map(encodeURIComponent).join('/'), MUSIC).href;

const volume = makeVolume({ key: 'setteh.music', start: 50, max: .6 });
const FADE = 1.2; // secondi per entrare e uscire
const SWAP = .35; // per passare da un brano all'altro

const recall = (key, valid, start) => { try { const old = localStorage.getItem(key); return valid(old) ? old : start; } catch { return start; } };
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* vale per questa visita */ } };
const KEYS = { menu: 'setteh.song.menu', partita: 'setteh.song', ringraziamenti: 'setteh.song.titoli' };
const tuned = Object.fromEntries(Object.entries(KEYS).map(([where, key]) => [where, recall(key, v => !!v, null)]));
if (tuned.partita === 'nessuna') { tuned.partita = null; remember(KEYS.partita, ''); volume.turn(false); } // la vecchia voce "Nessuna canzone"

// ---------------------------------------------------------------- le cartelle

const AUDIO = /\.(mp3|mpeg|mpga|m4a|ogg|wav)$/i;
const KEPT = 'setteh.music.files'; // l'ultimo elenco letto: vale se GitHub non risponde
const FRESH = 2 * 60_000; // GitHub accetta 60 richieste l'ora
let readAt = 0;

// "[Electro Swing] Autore - Titolo [No Copyright Music].mp3" → "Autore - Titolo"
export const titleOf = file => file.replace(AUDIO, '').replace(/\[[^\]]*\]/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || file;

// `files`: tutti i percorsi trovati, come 'menu/Swing.mp3'.
export function useFiles(files) {
  for (const where of Object.keys(songs)) {
    songs[where] = files.filter(f => AUDIO.test(f) && f.startsWith(`${where}/`) && f.split('/').length === 2)
      .map(id => ({ id, name: titleOf(id.split('/')[1]) })).sort((a, b) => a.name.localeCompare(b.name));
  }
}

async function listing(where) {
  const res = await fetch(new URL(`${where}/`, MUSIC));
  if (!res.ok) throw new Error(`il server non mostra la cartella ${where} (${res.status})`);
  const page = new DOMParser().parseFromString(await res.text(), 'text/html');
  return [...page.querySelectorAll('a[href]')].map(a => `${where}/${decodeURIComponent(a.getAttribute('href').split('?')[0].split('/').pop())}`);
}

// Alcuni server, come quello di IntelliJ, non mostrano le cartelle: vale l'elenco che `npm start` e `npm test` riscrivono da soli.
async function written() {
  const res = await fetch(new URL('elenco.json', MUSIC), { cache: 'no-store' });
  if (!res.ok) throw new Error(`elenco.json ${res.status}`);
  return res.json();
}

// Un sito non può guardare nelle proprie cartelle: online lo si chiede a GitHub, sul PC al server di prova, se lo permette.
async function readFolders() {
  if (Date.now() - readAt < FRESH) return;
  readAt = Date.now();
  const owner = location.hostname.match(/^(.+)\.github\.io$/)?.[1];
  try {
    let files;
    try {
      if (owner) {
        const res = await fetch(`https://api.github.com/repos/${owner}/${MUSIC.pathname.split('/')[1]}/git/trees/HEAD:music?recursive=1`);
        if (!res.ok) throw new Error(`GitHub ${res.status}`);
        files = (await res.json()).tree.filter(f => f.type === 'blob').map(f => f.path);
      } else files = (await Promise.all(Object.keys(songs).map(listing))).flat();
    } catch (e) { files = await written().catch(() => { throw e; }); }
    files = files.filter(f => AUDIO.test(f));
    useFiles(files);
    remember(KEPT, JSON.stringify(files));
    update();
  } catch (e) { readAt = 0; console.warn('Elenco delle canzoni non aggiornato:', e.message); }
}

let screen = null; // 'menu' o 'partita'; null finché non si apre la prima schermata
let silent = false; // offline: le canzoni non sono tra i file salvati
let credits = false; // sopra al menù scorrono i Ringraziamenti
let touched = false; // i browser permettono la musica solo dopo il primo tocco
let loaded = null; // il brano nel lettore
let menuAt = 0; // il menù riprende da dove era rimasto
let ctx, audio, gain, timer;

const place = () => (credits && songs.ringraziamenti.length ? 'ringraziamenti' : screen);
// Se il brano scelto non c'è più nella cartella si sente il primo.
const current = (where = place() ?? 'menu') => (songs[where].find(s => s.id === tuned[where]) ?? songs[where][0])?.id ?? null;
// La radio si spegne solo per la partita: nel menù e nei Ringraziamenti la musica la toglie soltanto la cassa, che silenzia tutto.
const atTable = () => place() === 'partita';
const isOn = () => !isMuted() && !(atTable() && volume.off);
const wanted = () => (!silent && place() && touched && isOn() && !document.hidden ? current() : null);

// Il volume passa da qui e non da audio.volume, che su iPhone non funziona.
function build() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return false;
  ctx = new Context();
  audio = new Audio();
  audio.preload = 'none'; // finché non serve il file non viene scaricato
  audio.loop = true;
  audio.addEventListener('error', () => { // un file tolto o rovinato: si passa al prossimo
    if (!loaded || !navigator.onLine) return;
    for (const where of Object.keys(songs)) songs[where] = songs[where].filter(s => s.id !== loaded);
    loaded = null;
    update();
  });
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

function start(id) {
  const playing = loaded === id && !audio.paused; // allora cambia solo il volume
  if (loaded !== id) {
    audio.pause();
    loaded = id;
    audio.src = urlOf(id);
    audio.currentTime = place() === 'menu' ? menuAt : 0;
  }
  ctx.resume().catch(() => {});
  if (audio.paused) audio.play().catch(() => {}); // rifiutata o file mancante: si gioca senza musica
  fade(atTable() ? volume.gain : volume.level, playing ? .1 : FADE);
}

const watchers = [];
export const onMusic = fn => watchers.push(fn);

function update() {
  watchers.forEach(fn => fn());
  const id = wanted();
  if (!audio && !(id && build())) return;
  clearTimeout(timer);
  if (!id) {
    const seconds = document.hidden ? .05 : FADE;
    fade(0, seconds);
    timer = setTimeout(() => audio.pause(), seconds * 1000);
  } else if (loaded === id || audio.paused) start(id);
  else {
    fade(0, SWAP);
    timer = setTimeout(() => start(id), SWAP * 1000);
  }
}

// Dove si trova il giocatore.
function move(change) {
  const before = place();
  const at = audio && loaded === current('menu') ? audio.currentTime : menuAt;
  change();
  if (place() === before) return;
  if (before === 'menu') menuAt = at;
  loaded = null; // ogni parte comincia dall'inizio del brano, il menù da dove era rimasto
  update();
}
export const musicFor = where => move(() => { screen = where; });
export function noMusic() { silent = true; update(); }
export const creditsMusic = on => move(() => { credits = on; });

// ---------------------------------------------------------------- per la radiolina

export function radio() {
  const here = songs[place() ?? 'menu'];
  return { on: isOn(), at: Math.max(0, here.findIndex(s => s.id === current())), songs: here, volume: isOn() ? volume.value : 0 };
}
export function tune(id) {
  const where = place() ?? 'menu';
  if (!songs[where].some(s => s.id === id)) return;
  if (where === 'menu' && id !== current()) menuAt = 0;
  tuned[where] = id;
  remember(KEYS[where], id);
  turnRadio(true);
}
export function turnRadio(on) {
  volume.turn(on);
  changed();
}
export function radioVolume(n) {
  volume.set(n);
  changed();
}
export const refreshSongs = readFolders;

function changed() {
  touched = true;
  if (volume.off) update();
  else setMuted(false); // riaccende l'audio e avvisa musica e radiolina
}

export function startMusic() {
  try { useFiles(JSON.parse(localStorage.getItem(KEPT)) || []); } catch { /* si aspetta la lettura delle cartelle */ }
  readFolders();
  onVolume(update);
  // pointerup e keydown sbloccano l'audio su tutti i browser; se il primo tentativo è rifiutato si riprova al tocco dopo
  for (const type of ['pointerup', 'click', 'keydown']) addEventListener(type, () => { if (!touched || (wanted() && audio?.paused)) { touched = true; update(); } }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', update);
  // Dove il browser lo consente, per esempio nell'app installata, non serve nemmeno il primo tocco.
  if (isOn() && build()) ctx.onstatechange = () => { if (ctx.state === 'running' && !touched) { touched = true; update(); } };
}

// Per le prove.
export const musicState = () => ({ level: volume.value, off: volume.off, on: isOn(), tuned: { ...tuned }, place: place(), loaded, playing: !!audio && !audio.paused, time: audio?.currentTime ?? 0, volume: gain?.gain.value ?? 0, audio });
