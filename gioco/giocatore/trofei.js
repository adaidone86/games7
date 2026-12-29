// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// I trofei. Su Firebase ognuno ha solo trophies/{uid}/{t1…t40}: l'ora in cui l'ha conquistato. Si legge una volta
// all'accesso e si scrive una volta per trofeo, quindi meno di 1 KB a persona anche con tutti e 40.
// Per aggiungerne uno basta una riga qui sotto con un numero nuovo, e award() dove si conquista. I numeri non si
// riusano: sono quelli salvati. Le regole del database accettano già fino a t40.
import { play } from '../suoni/suoni.js';

const INK = '#17130f';
const line = (d, fill = 'none', w = 2.4) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const small = (t, x, y, size) => `<text x="${x}" y="${y + size * .36}" text-anchor="middle" font-family="Londrina Solid" font-weight="900" font-size="${size}" fill="${INK}">${t}</text>`;
const text = (t, size) => small(t, 32, 23, size);
const bot = (x, k) => `<g transform="translate(${x} 23) scale(${k})">${line('M0 -8V-13')}<circle cy="-14" r="2.4" fill="${INK}"/>${line('M-10 -8H10V9H-10Z', '#fffdf6')}<circle cx="-4" cy="-1" r="2" fill="${INK}"/><circle cx="4" cy="-1" r="2" fill="${INK}"/>${line('M-4 5H4', 'none', 2)}</g>`;
const man = (x, k) => `<g transform="translate(${x} 23) scale(${k})">${line('M-11 12C-11 3 11 3 11 12Z', INK)}<circle cy="-2" r="6.5" fill="#fffdf6" stroke="${INK}" stroke-width="2.4"/><path d="M-6 -7V-15H6V-7ZM-10 -8.500H10V-5.500H-10Z" fill="${INK}"/></g>`;

const SAND = '#ecd9a0', GREEN = '#8fb573', RED = '#d9634f';
export const TROPHIES = [
  { id: 't1', group: 'passi', name: 'Ufficio assunzioni', text: 'Invita una persona che accetta', cup: SAND, sign: line('M20 21L45 11L37 34L31 26Z', '#fffdf6') + line('M31 26L45 11') },
  { id: 't2', group: 'passi', name: 'Imprenditore', text: 'Crea una partita e avviala', cup: SAND, sign: line('M32 13V33M22 23H42', 'none', 6) },
  { id: 't3', group: 'passi', name: 'Stagista', text: 'Avvia il tutorial', cup: SAND, sign: line('M23 23V30Q32 36 41 30V23', '#fffdf6') + line('M32 12L48 19.500L32 27L16 19.500Z', INK) },
  { id: 't4', group: 'passi', name: 'Laurea breve', text: 'Finisci il tutorial da 2 a 6 giocatori, senza saltare passi', cup: SAND, sign: text('2-6', 20) },
  { id: 't5', group: 'passi', name: 'Master in Mercato', text: 'Finisci il tutorial in 7 giocatori, senza saltare passi', cup: SAND, sign: text('7', 28) },
  { id: 't6', group: 'vittorie', name: 'Più furbo dell’algoritmo', text: 'Vinci una partita contro soli bot', cup: GREEN, sign: bot(32, 1) },
  { id: 't7', group: 'vittorie', name: 'Squalo della finanza', text: 'Vinci una partita contro sole persone', cup: GREEN, sign: man(32, 1) },
  { id: 't8', group: 'vittorie', name: 'Economia mista', text: 'Vinci una partita contro persone e bot', cup: GREEN, sign: man(23, .72) + bot(41, .72) },
  { id: 't9', group: 'vittorie', name: 'Mano invisibile', text: 'Vinci una partita facendo il Mercato', cup: RED, sign: line('M19 20L32 11L45 20Z', '#fffdf6') + line('M23 21V31M29 21V31M35 21V31M41 21V31', 'none', 3) + line('M19 33H45', 'none', 3) },  { id: 't12', group: 'vittorie', name: 'Monopolio', text: 'Vinci mandando in bancarotta gli altri Capitalisti', cup: GREEN, sign: line('M19 32V17L25.500 22L32 11L38.500 22L45 17V32Z', '#fffdf6') },
  { id: 't13', group: 'vittorie', name: 'Ricchezza', text: 'Vinci accumulando 77 monete', cup: GREEN, sign: text('77', 25) },
  { id: 't14', group: 'vittorie', name: 'Accumulo', text: 'Vinci accumulando 7 Setteh™', cup: GREEN, sign: line('M17 15H31V33H17Z', '#fffdf6', 2) + line('M25 12H39V30H25Z', '#fffdf6', 2) + line('M33 9H47V29H33Z', '#fffdf6', 2) + small('7', 40, 19, 17) },
  { id: 't16', group: 'vittorie', name: 'Bancarotta totale', text: 'Vinci da Mercato con tutti i Capitalisti in bancarotta', cup: RED, sign: line('M18 12V32H47', 'none', 3) + line('M22 14L30 21L35 18L45 28M45 21V28H38', 'none', 3) },
  { id: 't17', group: 'vittorie', name: 'Egemone dei Setteh™', text: 'Vinci da Mercato togliendo tutti i Setteh™ dal tavolo', cup: RED, sign: line('M19 27C19 9 45 9 45 27Z', '#fffdf6') + line('M16 28H48V33H16Z', INK) + small('7', 32, 21, 14) },
  { id: 't10', group: 'partita', name: 'Molesta Commendator Krogyn', text: 'Tocca Krogyn quando fa il Mercato in partita', cup: SAND, sign: line('M21 24C20 7 44 7 43 24C43 38 21 38 21 24Z', '#fffdf6') + line('M23 22H30V27H23ZM34 22H41V27H34ZM30 24H34', 'none', 2) + line('M27 31Q32 28 37 31', 'none', 3) },
  { id: 't11', group: 'partita', name: 'Molesta Magnate Sponge', text: 'Tocca Sponge quando fa il Mercato in partita', cup: SAND, sign: line('M21 24C20 7 44 7 43 24C43 38 21 38 21 24Z', '#fffdf6') + line('M20 19C19 5 45 5 44 19C38 13 28 14 20 19Z', INK) + line('M23 21H30V26H23ZM34 21H41V26H34ZM30 23H34', 'none', 2) + line('M26 30Q32 35 38 30', 'none', 2) },
  { id: 't15', group: 'partita', name: 'Sei S.U.P.e.R.!', text: 'Entra in partita come S.U.P.e.R. Mercato', cup: RED, sign: line('M17 13H47L42 27L32 36L22 27Z', '#fffdf6') + small('S', 32, 21, 18) },
  { id: 't18', group: 'partita', name: 'Slot machine?', text: 'Accumula 777 monete', cup: SAND, sign: line('M16 13H48V32H16Z', '#fffdf6') + line('M27 13V32M37 13V32', 'none', 2) + small('7', 21.500, 22.500, 15) + small('7', 32, 22.500, 15) + small('7', 42.500, 22.500, 15) },
  { id: 't19', group: 'partita', name: 'Svendita', text: 'Vendi almeno 7 Setteh™ in una partita', cup: SAND, sign: line('M17 22L29 10H45V26L33 38Z', '#fffdf6') + `<circle cx="40" cy="15" r="2.4" fill="${INK}"/>` + small('7', 32, 24, 16) },
  { id: 't21', group: 'partita', name: 'Gli Scoppioni lo hanno scoppiato', text: 'Manda in bancarotta un altro Capitalista', cup: SAND, sign: line('M32 8L35.500 16L44 12L41 20L49 24L40 27L42 35L33.500 30L26 37L25 28L15 27L23 21.500L18 13L28 16Z', '#fffdf6') + small('7', 32, 23, 13) },
  { id: 't22', group: 'partita', name: 'Modalità aereo', text: 'Finisci una partita offline con l’app installata', cup: SAND, sign: line('M32 9L35 13V20L48 27V30L35 26.5V32L39 35V37L32 35.5L25 37V35L29 32V26.5L16 30V27L29 20V13Z', '#fffdf6') },
  { id: 't20', group: 'passi', name: 'Ma Sei Retard?', text: 'Attiva l’Aiuto per la prima volta', cup: SAND, sign: text('?', 29) },
];
export const GROUPS = { passi: 'Primi passi', partita: 'In partita', vittorie: 'Vittorie' };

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

// Il trofeo per chi si è battuto, uno solo. Da Capitalista conta contro chi, anche se nel frattempo è uscito.
export function trophyFor(pub, uid) {
  if (pub.status !== 'finished' || pub.winner !== uid) return null;
  if (pub.players[uid].role === 'super') return 't9';
  const rivals = pub.seats.filter(u => u !== uid).map(u => !!pub.players[u].bot);
  return !rivals.length ? null : rivals.every(b => b) ? 't6' : rivals.some(b => b) ? 't8' : 't7';
}
// Come ha vinto: si aggiunge a quello sopra.
const WAYS = { ultimo: 't12', monete: 't13', sette: 't14', bancarotte: 't16', egemone: 't17' };
export function wayFor(pub, uid) {
  if (pub.status !== 'finished' || pub.winner !== uid) return null;
  if (pub.how === 'ultimo' && !pub.seats.some(u => u !== uid && pub.players[u].broke)) return null; // gli altri sono solo usciti
  return WAYS[pub.how] ?? null;
}
// Quelli che si conquistano mentre si gioca.
export function trophiesIn(pub, uid) {
  const p = pub.players[uid];
  if (!p || !['playing', 'finished'].includes(pub.status)) return [];
  return [p.role === 'super' && 't15', p.coins >= 777 && 't18', p.sold >= 7 && 't19', p.ruined > 0 && 't21'].filter(Boolean);
}
export function awardGame(pub, uid) {
  for (const id of [...trophiesIn(pub, uid), trophyFor(pub, uid), wayFor(pub, uid)]) if (id) award(id);
}
// Senza rete conta arrivare in fondo, anche perdendo: chi se ne va prima non lo prende.
export function awardOffline(pub, uid) {
  const p = pub.players?.[uid];
  if (p && !p.left && (pub.status === 'finished' || p.broke)) award('t22');
}
// Toccando il Mercato in partita.
export function awardPoke(who) {
  const id = { krogyn: 't10', sponge: 't11' }[who];
  if (id) award(id);
}

// ------------------------------------------------------------------ cosa si vede

const day = at => new Date(at).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
export const trophyCount = () => `${TROPHIES.filter(t => mine?.won[t.id]).length} su ${TROPHIES.length}`;
export const trophySig = () => JSON.stringify(mine?.won);
export const trophyTabs = open => Object.entries(GROUPS).map(([id, name]) => {
  const all = TROPHIES.filter(t => t.group === id);
  return `<button data-act="trophyTab" data-tab="${id}" aria-pressed="${id === open}">${name} ${all.filter(t => mine.won[t.id]).length}/${all.length}</button>`;
}).join('');
// In fondo a ogni scheda, quello che nessuno sa cos'è: si scopre con tutti gli altri, e se la birra è attiva. Non si salva e non si conta.
const SECRET = { cup: '#3a342c', sign: `<text x="32" y="33" text-anchor="middle" font-family="Londrina Solid" font-weight="900" font-size="29" fill="#fffdf6">?</text>` };
export function secretHTML(open, won = mine.won) {
  const all = hasAll(won);
  if (all && open) return `<li class="trophy secret won">${MUG}<div><b>Una birra vera!</b><span>Hai tutti i trofei: tocca qui per sapere come averla.</span></div><button class="cover" data-act="beer" aria-label="Una birra vera: come averla"></button></li>`;
  return `<li class="trophy secret">${cup(SECRET)}<div><b>???</b><span>${all ? 'Li hai conquistati tutti. Cosa nasconde? Lo saprai presto…' : 'Nessuno sa cosa sia. Si svela solo a chi conquista tutti gli altri trofei.'}</span></div></li>`;
}
// La pagina nuova, in prova: prima l'elenco di ciò che manca, senza disegni; la seconda pagina nasce con il primo trofeo.
export const SAMPLES = { miei: 'I miei', 0: 'Nessuno', 6: '6 trofei', 14: '14 trofei', 22: 'Tutti' }; // per vederla a ogni punto senza vincere davvero
export function newTrophies(tab, sample, beer) {
  const won = sample === 'miei' ? mine.won : Object.fromEntries(TROPHIES.slice(0, sample).map((t, i) => [t.id, Date.now() - (30 - i) * 864e5]));
  const got = TROPHIES.filter(t => won[t.id]).sort((a, b) => won[b.id] - won[a.id]), missing = TROPHIES.filter(t => !won[t.id]);
  const open = hasAll(won) && beer, second = tab === 'presi' && got.length > 0;
  const button = (id, name, n) => `<button data-act="trophyPage" data-tab="${id}" aria-pressed="${(id === 'presi') === second}">${name} (${n})</button>`;
  return {
    count: `${got.length} su ${TROPHIES.length}`,
    tabs: button('mancano', 'Da scoprire', missing.length) + (got.length ? button('presi', 'Conquistati', got.length) : ''),
    look: second ? '' : 'hunt',
    list: second ? got.map(t => card(t, won[t.id])).join('') + secretHTML(open, won)
      : missing.map(t => `<li><b>${t.name}</b><span>${t.text}</span></li>`).join('') + (open ? '<li class="done"><b>Non manca più nulla</b><span>Li hai trovati tutti: sono nell’altra pagina.</span></li>' : secretHTML(false, won)),
  };
}
const card = (t, at) => `<li class="trophy ${at ? 'won' : ''}">${cup(t)}<div><b>${t.name}</b><span>${t.text}</span><small>${at ? `✓ ${day(at)}` : 'Da conquistare'}</small></div></li>`;
export const trophiesHTML = group => TROPHIES.filter(t => t.group === group).map(t => card(t, mine.won[t.id])).join('');

// Il premio per chi li ha tutti: una birra vera. La accende l'amministratore, dopo l'uscita ufficiale.
export const hasAll = won => TROPHIES.every(t => won?.[t.id]);
export const champion = () => trophiesOn() && hasAll(mine.won) && !mine.queue.length; // salvati davvero, non solo su questo dispositivo
export const lastWon = won => Math.max(...TROPHIES.map(t => won[t.id]));
const MUG = `<svg viewBox="0 0 120 130" aria-hidden="true">
  <path d="M84 50H98Q110 50 110 63V84Q110 98 96 98H84" fill="none" stroke="${INK}" stroke-width="9"/>
  <path d="M20 36H86L82 120H24Z" fill="#fffdf6"/><g class="beer"><path d="M20 36H86L82 120H24Z" fill="#e9b84a"/><circle cx="36" cy="104" r="3" fill="#fffdf6"/><circle cx="70" cy="96" r="2.500" fill="#fffdf6"/><circle cx="66" cy="110" r="2" fill="#fffdf6"/></g>
  <path d="M20 36H86L82 120H24Z" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M36 56L69 54L70 64L56 104L43 104L56 66L37 67Z" fill="${INK}"/>
  <path class="foam" d="M16 40C6 30 14 16 26 20C28 6 48 4 54 13C64 4 80 8 80 20C94 18 98 34 88 41C84 48 76 44 72 41C70 52 60 52 58 42C48 47 30 47 26 41C22 46 18 44 16 40Z" fill="#fffdf6" stroke="${INK}" stroke-width="4.500" stroke-linejoin="round"/></svg>`;
export const beerHTML = (name, at) => `<div class="beer-prize">${MUG}
  <h2>Hai vinto una birra!</h2><p><b>${name}</b>, hai conquistato tutti i ${TROPHIES.length} trofei.</p><p>Gli sviluppatori, Giuseppe e Antonino Daidone, ti contatteranno per offrirti una birra in un giorno prestabilito.</p>
  <p class="muted">Sei nell'elenco dei vincitori dal ${day(at)}: ricevono un'email con il tuo nome.</p></div>`;
export const myDates = () => { const all = TROPHIES.map(t => mine.won[t.id]); return [Math.min(...all), Math.max(...all)]; };
export const myBeer = name => beerHTML(name, hasAll(mine.won) ? lastWon(mine.won) : Date.now());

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
