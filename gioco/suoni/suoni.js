// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// I suoni del gioco, creati al momento dal browser: nessun file audio da scaricare.
// Ognuno sceglie il volume sul proprio dispositivo. Per cambiare un suono basta ritoccare la sua riga in SOUNDS.

import { makeVolume } from './volume.js';

const volume = makeVolume({ key: 'setteh.sounds', start: 60, max: 1, old: { spenti: 0, bassi: 60, alti: 95 } });

// "Silenzia tutto" zittisce ogni cosa senza cambiare i volumi scelti; chi mostra o usa il volume si registra qui.
const MUTE = 'setteh.mute';
let muted = false;
try { muted = localStorage.getItem(MUTE) === '1'; } catch { /* senza memoria l'audio parte acceso */ }
const listeners = [];
export const isMuted = () => muted;
export const onVolume = fn => listeners.push(fn);
export const volumeChanged = () => listeners.forEach(fn => fn());
export function setMuted(value) {
  muted = value;
  try { localStorage.setItem(MUTE, value ? '1' : '0'); } catch { /* vale per questa visita */ }
  wake();
  if (out) out.gain.value = muted ? 0 : volume.gain;
  volumeChanged();
}

let ctx = null;
let out = null;
let hiss = null; // fruscio riutilizzato da carte, dado e carta strappata

// ---------------------------------------------------------------- mattoni

function noiseOf(c) {
  const buffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// Un pennello per disegnare suoni a partire dall'istante t0.
function brush(c, target, noise, t0) {
  const fade = (vol, at, dur, attack) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(dur, attack + .01));
    g.connect(target);
    return g;
  };
  return {
    // nota: frequenza, inizio, durata; `to` la fa scivolare
    note(freq, at, dur, { vol = .2, type = 'triangle', to, attack = .006 } = {}) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0 + at);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + at + dur);
      o.connect(fade(vol, t0 + at, dur, attack));
      o.start(t0 + at);
      o.stop(t0 + at + dur + .03);
    },
    // fruscio filtrato: tono, inizio, durata; `to` sposta il tono
    air(freq, at, dur, { vol = .2, q = 1, to, attack = .004, type = 'bandpass' } = {}) {
      const s = c.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const f = c.createBiquadFilter();
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(freq, t0 + at);
      if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + at + dur);
      s.connect(f).connect(fade(vol, t0 + at, dur, attack));
      s.start(t0 + at, Math.random() * .8);
      s.stop(t0 + at + dur + .03);
    },
  };
}

const clink = (b, at, base, vol) => { // una moneta che tocca le altre
  b.note(base, at, .16, { vol, type: 'sine', attack: .002 });
  b.note(base * 1.51, at, .11, { vol: vol * .6, type: 'sine', attack: .002 });
  b.air(6500, at, .02, { vol: vol * .5, q: 2 });
};
const brass = (b, freq, at, dur, vol = .12) => { // ottoni della fanfara
  b.note(freq, at, dur, { vol, type: 'sawtooth', attack: .025 });
  b.note(freq * 1.005, at, dur, { vol: vol * .7, type: 'square', attack: .03 });
};
const knock = (b, at, vol) => { b.air(1500, at, .035, { vol, q: 1.5 }); b.note(420, at, .04, { vol: vol * .5, type: 'square', to: 250 }); };

// ---------------------------------------------------------------- suoni

export const SOUNDS = {
  tap: b => b.air(2200, 0, .025, { vol: .1, q: 1.5 }),
  tune: b => { b.air(900, 0, .3, { vol: .16, q: 2.5, to: 3800, attack: .02 }); b.note(1900, .04, .2, { vol: .03, type: 'sine', to: 700 }); }, // la radio cambia stazione
  // dado: agitato nella mano, rotola, si ferma
  shake: b => { for (let i = 0; i < 9; i++) knock(b, i * .08 + (i % 3) * .012, .13 + (i % 2) * .06); },
  roll: b => { [0, .13, .24, .34, .43, .51, .58, .64].forEach((t, i) => knock(b, t, .3 - i * .028)); },
  land: b => { knock(b, 0, .3); b.note(160, 0, .1, { vol: .25, type: 'sine', to: 90 }); },
  // carte
  whoosh: b => b.air(500, 0, .34, { vol: .16, q: .8, to: 1900, attack: .16 }),
  slap: b => { b.air(1100, 0, .07, { vol: .4, q: .7 }); b.note(130, 0, .08, { vol: .25, type: 'sine', to: 70 }); },
  flick: b => b.air(2600, 0, .07, { vol: .24, q: .9, to: 4600, attack: .012 }),
  // le carte incastrate una a una dal mescolamento
  riffle: (b, pace = 1) => { for (let i = 0; i < 16; i++) b.air(2300 + (i % 4) * 350, i * .058 * pace + .16, .032, { vol: .22, q: 1.3 }); b.air(1300, 1.16 * pace + .12, .07, { vol: .25, q: .8 }); },
  law: b => { b.air(600, 0, .5, { vol: .13, q: .8, to: 2200, attack: .25 }); for (const t of [.62, .84]) { knock(b, t, .32); b.note(190, t, .13, { vol: .34, type: 'triangle', to: 110 }); } },
  tear: b => { for (let i = 0; i < 9; i++) b.air(2800 + i * 260, .22 + i * .024, .04, { vol: .17 + (i % 2) * .08, q: .8 }); },
  // monete e Setteh™
  coinsUp: b => { clink(b, 0, 1980, .13); clink(b, .08, 2350, .13); clink(b, .16, 2790, .12); },
  coinsDown: b => { clink(b, 0, 1760, .11); clink(b, .1, 1400, .1); },
  coin: b => clink(b, 0, 2100, .05),
  hoard: b => { for (let i = 0; i < 14; i++) clink(b, i * .055, 1700 + (i * 7 % 5) * 260, .08); },
  sevenUp: b => [523, 659, 784].forEach((f, i) => b.note(f, i * .075, .2, { vol: .17 })),
  sevenDown: b => [659, 494].forEach((f, i) => b.note(f, i * .1, .2, { vol: .14 })),
  // turno, richieste, esiti
  turn: b => { b.note(784, 0, .5, { vol: .19, type: 'sine' }); b.note(1175, .13, .6, { vol: .17, type: 'sine' }); },
  ask: b => { for (const t of [0, .15]) { b.note(988, t, .11, { vol: .17 }); b.note(1480, t, .09, { vol: .07, type: 'sine' }); } },
  good: b => [523, 659, 784, 1047].forEach((f, i) => brass(b, f, i * .09, i === 3 ? .42 : .11, .07)),
  bad: b => [392, 370, 349, 311].forEach((f, i) => b.note(f, i * .16, i === 3 ? .6 : .17, { vol: .1, type: 'sawtooth', to: i === 3 ? 285 : undefined, attack: .02 })),
  calm: b => { b.note(587, 0, .16, { vol: .1 }); b.note(698, .1, .2, { vol: .1 }); },
  // annunci dei giri 7 e 14
  fear: b => { for (let i = 0; i < 4; i++) { b.note(i % 2 ? 104 : 98, i * .3, .34, { vol: .26, type: 'sawtooth', attack: .02 }); b.note(65, i * .3, .2, { vol: .3, type: 'sine', to: 45 }); } },
  cry: b => { [220, 208, 196, 165].forEach((f, i) => { brass(b, f, i * .34, i === 3 ? .9 : .34, .1); b.note(f / 2, i * .34, .36, { vol: .16, type: 'sine' }); }); },
  // squillo di trombe per il Capo della MasSETTEria
  chief: b => { [[392, 0, .13], [392, .16, .13], [392, .32, .13], [523, .48, .5], [392, 1.02, .16], [523, 1.2, .16], [659, 1.38, .95]].forEach(([f, t, d]) => { brass(b, f, t, d, .1); brass(b, f * 1.26, t, d, .045); }); },
  // bancarotta e finale
  ruin: b => { b.note(440, 0, .8, { vol: .15, type: 'sawtooth', to: 70, attack: .02 }); b.air(700, .72, .3, { vol: .4, q: .5, to: 200 }); b.note(80, .72, .35, { vol: .4, type: 'sine', to: 40 }); },
  win: b => { [[523, 0, .14], [523, .15, .14], [523, .3, .14], [698, .45, .3], [659, .77, .14], [784, .92, .14], [1047, 1.07, .9]].forEach(([f, t, d]) => { brass(b, f, t, d, .09); b.note(f / 2, t, d, { vol: .1 }); }); for (let i = 0; i < 12; i++) clink(b, 1.15 + i * .07, 1900 + (i * 7 % 5) * 240, .05); },
  lose: b => [330, 311, 294, 262].forEach((f, i) => brass(b, f, i * .24, i === 3 ? .9 : .24, .075)),
};

// ---------------------------------------------------------------- uso

// I browser permettono i suoni solo dopo il primo tocco sulla pagina.
function wake() {
  if (muted || volume.off) return;
  if (!ctx) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    ctx = new Context();
    hiss = noiseOf(ctx);
    out = ctx.createGain();
    out.gain.value = volume.gain;
    out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination); // tanti suoni insieme non gracchiano
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

export function play(name, options) {
  if (muted || volume.off || ctx?.state !== 'running') return;
  try { SOUNDS[name](brush(ctx, out, hiss, ctx.currentTime + .01), options); } catch { /* un suono mancato non ferma il gioco */ }
}

function changed() {
  setMuted(false); // regolare il volume riaccende l'audio
}

// La barra degli effetti sulla radiolina.
export const soundLevel = () => (volume.off || muted ? 0 : volume.value);
export function setSoundLevel(n) { volume.set(n); changed(); }

export function startSounds() {
  for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, wake, { capture: true, passive: true });
  document.addEventListener('click', e => { if (e.target.closest('button:not(:disabled):not(.radio-keys button)')) play('tap'); }, true);
}

// Per le prove: disegna un suono senza farlo sentire e restituisce i campioni.
export async function render(name) {
  const c = new OfflineAudioContext(1, 44100 * 3, 44100);
  SOUNDS[name](brush(c, c.destination, noiseOf(c), .01));
  return (await c.startRendering()).getChannelData(0);
}
