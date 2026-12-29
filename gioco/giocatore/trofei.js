// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// I trofei. Su Firebase ognuno ha solo trophies/{uid}/{t1…t40}: l'ora in cui l'ha conquistato. Si legge una volta
// all'accesso e si scrive una volta per trofeo, quindi meno di 1 KB a persona anche con tutti e 40.
// Per aggiungerne uno basta una riga qui sotto con un numero nuovo, e award() dove si conquista. I numeri non si
// riusano: sono quelli salvati. Le regole del database accettano già fino a t40.
import { play } from '../suoni/suoni.js';

const INK = '#17130f';
const line = (d, fill = 'none', w = 2.4) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const text = (t, size) => `<text x="32" y="${23 + size * .36}" text-anchor="middle" font-family="Londrina Solid" font-weight="900" font-size="${size}" fill="${INK}">${t}</text>`;
const bot = (x, k) => `<g transform="translate(${x} 23) scale(${k})">${line('M0 -8V-13')}<circle cy="-14" r="2.4" fill="${INK}"/>${line('M-10 -8H10V9H-10Z', '#fffdf6')}<circle cx="-4" cy="-1" r="2" fill="${INK}"/><circle cx="4" cy="-1" r="2" fill="${INK}"/>${line('M-4 5H4', 'none', 2)}</g>`;
const man = (x, k) => `<g transform="translate(${x} 23) scale(${k})">${line('M-11 12C-11 3 11 3 11 12Z', INK)}<circle cy="-2" r="6.5" fill="#fffdf6" stroke="${INK}" stroke-width="2.4"/><path d="M-6 -7V-15H6V-7ZM-10 -8.500H10V-5.500H-10Z" fill="${INK}"/></g>`;

const SAND = '#ecd9a0', GREEN = '#8fb573', RED = '#d9634f';
export const TROPHIES = [
  { id: 't1', name: 'Ufficio assunzioni', text: 'Invita una persona che accetta', cup: SAND, sign: line('M20 21L45 11L37 34L31 26Z', '#fffdf6') + line('M31 26L45 11') },
  { id: 't2', name: 'Imprenditore', text: 'Crea una partita', cup: SAND, sign: line('M32 13V33M22 23H42', 'none', 6) },
  { id: 't3', name: 'Stagista', text: 'Avvia il tutorial', cup: SAND, sign: line('M23 23V30Q32 36 41 30V23', '#fffdf6') + line('M32 12L48 19.500L32 27L16 19.500Z', INK) },
  { id: 't4', name: 'Laurea breve', text: 'Finisci il tutorial da 2 a 6 giocatori, senza saltare passi', cup: SAND, sign: text('2-6', 20) },
  { id: 't5', name: 'Master in Mercato', text: 'Finisci il tutorial in 7 giocatori, senza saltare passi', cup: SAND, sign: text('7', 28) },
  { id: 't6', name: 'Più furbo dell’algoritmo', text: 'Vinci una partita contro soli bot', cup: GREEN, sign: bot(32, 1) },
  { id: 't7', name: 'Squalo della finanza', text: 'Vinci una partita contro sole persone', cup: GREEN, sign: man(32, 1) },
  { id: 't8', name: 'Economia mista', text: 'Vinci una partita contro persone e bot', cup: GREEN, sign: man(23, .72) + bot(41, .72) },
  { id: 't9', name: 'Mano invisibile', text: 'Vinci una partita facendo il Mercato', cup: RED, sign: line('M19 20L32 11L45 20Z', '#fffdf6') + line('M23 21V31M29 21V31M35 21V31M41 21V31', 'none', 3) + line('M19 33H45', 'none', 3) },
];

const cup = t => `<svg viewBox="0 0 64 60" aria-hidden="true">${line('M13 11C1 10 2 29 17 30M51 11C63 10 62 29 47 30', 'none', 4)}<path d="M29 42H35V50H29ZM20 50H44V57H20Z" fill="${INK}"/>
  ${line('M12 5H52V21C52 36 43 43 32 43S12 36 12 21Z', t.cup, 3)}${t.sign}</svg>`;

// ------------------------------------------------------------------ chi li ha

const KEY = 'setteh.trofei'; // { uid, on, won: { t1: ora }, queue: [quelli ancora da salvare] }
const $ = id => document.getElementById(id);
const recall = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
let mine = null;
let net = null; // null senza rete: restano in coda e si salvano al rientro
let on = false;

const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...mine, on })); } catch { /* senza memoria resta Firebase */ } };
export const trophiesOn = () => on && !!mine;

export async function loadTrophies(online) {
  const old = recall();
  const saved = await online.get(`trophies/${online.uid}`).catch(() => null) || {};
  const queue = old?.uid === online.uid ? old.queue.filter(id => !saved[id]) : [];
  net = online;
  mine = { uid: online.uid, won: { ...Object.fromEntries(queue.map(id => [id, old.won[id]])), ...saved }, queue };
  keep();
  flush();
}
// Senza rete valgono i trofei, e l'interruttore, dell'ultima volta.
export function loadOffline() {
  mine = recall();
  on = !!mine?.on;
}
export function setTrophies(value) { on = value; if (mine) keep(); }
export function forgetTrophies() { mine = net = null; localStorage.removeItem(KEY); }

const sending = new Set();
function flush() {
  for (const id of net ? mine.queue.filter(x => !sending.has(x)) : []) {
    sending.add(id);
    net.update({ [`trophies/${mine.uid}/${id}`]: net.stamp() })
      .then(() => { mine.queue = mine.queue.filter(x => x !== id); keep(); }, e => console.warn('Trofeo non ancora salvato', e))
      .finally(() => sending.delete(id));
  }
}

export function award(id) {
  if (!trophiesOn() || mine.won[id]) return;
  mine.won[id] = Date.now();
  mine.queue.push(id);
  keep();
  flush();
  announce(TROPHIES.find(t => t.id === id));
}

// Il trofeo di una partita vinta, uno solo. Da Capitalista conta contro chi, anche se nel frattempo è uscito.
export function trophyFor(pub, uid) {
  if (pub.status !== 'finished' || pub.winner !== uid) return null;
  if (pub.players[uid].role === 'super') return 't9';
  const rivals = pub.seats.filter(u => u !== uid).map(u => !!pub.players[u].bot);
  return !rivals.length ? null : rivals.every(b => b) ? 't6' : rivals.some(b => b) ? 't8' : 't7';
}
export function awardWin(pub, uid) {
  const id = trophyFor(pub, uid);
  if (id) award(id);
}

// ------------------------------------------------------------------ cosa si vede

const day = at => new Date(at).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
export const trophyCount = () => `${TROPHIES.filter(t => mine?.won[t.id]).length} su ${TROPHIES.length}`;
export const trophySig = () => JSON.stringify(mine?.won);
export const trophiesHTML = () => TROPHIES.map(t => {
  const at = mine.won[t.id];
  return `<li class="trophy ${at ? 'won' : ''}">${cup(t)}<div><b>${t.name}</b><span>${t.text}</span><small>${at ? `✓ ${day(at)}` : 'Da conquistare'}</small></div></li>`;
}).join('');

// L'avviso scende dall'alto, uno alla volta, senza bloccare il gioco.
const SHOWN = 4500;
const waiting = [];
function announce(t) {
  waiting.push(t);
  if (waiting.length === 1) next();
}
function next() {
  if (waiting[0]) show(waiting[0], () => { waiting.shift(); setTimeout(next, 250); });
}
let timer = 0;
function show(t, then) {
  const pop = $('trophyPop');
  pop.innerHTML = `${cup(t)}<div><small>Trofeo conquistato</small><b>${t.name}</b><span>${t.text}</span></div>`;
  pop.hidden = false;
  play('sevenUp');
  clearTimeout(timer);
  timer = setTimeout(() => { pop.hidden = true; then(); }, SHOWN);
}
// Dal Banco di prova: si vede soltanto, non si conquista nulla.
export function previewTrophy(id) {
  waiting.length = 0;
  $('trophyPop').hidden = true;
  void $('trophyPop').offsetWidth; // l'entrata riparte anche sopra un altro avviso
  show(TROPHIES.find(t => t.id === id), () => {});
  return new Promise(r => setTimeout(r, SHOWN + 250));
}
