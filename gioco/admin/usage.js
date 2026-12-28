// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Uso del gioco, senza sapere di chi, ed errori, con il giocatore a cui sono capitati.
//   stats/uso/{mese}/{cosa}  un contatore per cosa: non cresce con l'uso
//   errors/{impronta}        { text, v, where, device, at, n, who: { uid: orario } }: lo stesso errore occupa una riga sola
import { COLLECT, VERSION, monthOf } from './stats.js';

let net = null;
const pending = new Map();

function flush() {
  if (!net || !pending.size) return;
  const month = monthOf(net.now());
  const patch = Object.fromEntries([...pending].map(([k, n]) => [`stats/uso/${month}/${k}`, net.add(Math.min(n, 50))]));
  pending.clear();
  net.update(patch).catch(e => console.warn('Uso non registrato', e));
}

export function note(key) {
  if (COLLECT) pending.set(key, (pending.get(key) || 0) + 1);
}

// Una volta per visita: ricaricare la pagina non conta come una nuova apertura.
export function startUsage(database, facts) {
  net = database;
  if (!sessionStorage.getItem('setteh.visit')) {
    sessionStorage.setItem('setteh.visit', '1');
    ['apre', ...facts()].forEach(note);
  }
  flush();
  sendErrors();
}

const NOISE = /ResizeObserver|Script error|network|disconnected|Failed to fetch|Load failed|aborted/i;
const reported = new Set();
let queue = [];
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36); };

function device() {
  const ua = navigator.userAgent;
  const browser = [['Edg/', 'Edge'], ['OPR/', 'Opera'], ['SamsungBrowser', 'Samsung'], ['Firefox', 'Firefox'], ['CriOS', 'Chrome'], ['Chrome', 'Chrome'], ['Safari', 'Safari']].find(([k]) => ua.includes(k))?.[1] ?? 'altro browser';
  const system = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'altro sistema';
  return `${system}, ${browser}`;
}

export function report(e) {
  const message = String(e?.message || e || '');
  if (!COLLECT || !message || NOISE.test(message) || reported.size >= 10) return;
  // Del percorso resta solo il file: niente indirizzi né parametri.
  const line = String(e?.stack || '').match(/([\w-]+\.js)(?:\?[^:)]*)?:(\d+)/);
  const text = `${message}${line ? ` (${line[1]}:${line[2]})` : ''}`.slice(0, 300);
  const id = hash(`${VERSION}|${text}`);
  if (reported.has(id)) return;
  reported.add(id);
  const where = [...document.querySelectorAll('main.screen')].find(m => !m.hidden)?.id || 'avvio';
  queue.push([id, { text, v: VERSION, where, device: device() }]);
  sendErrors();
}

function sendErrors() {
  if (!net) return; // prima dell'accesso si aspetta
  for (const [id, info] of queue.splice(0)) {
    const patch = Object.fromEntries(Object.entries({ ...info, at: net.stamp(), n: net.add(1) }).map(([k, v]) => [`errors/${id}/${k}`, v]));
    // Il nome a parte: se le regole pubblicate non lo prevedono ancora, l'errore resta comunque registrato.
    net.update(patch).then(() => net.uid && net.update({ [`errors/${id}/who/${net.uid}`]: net.stamp() }))
      .catch(e => console.warn('Errore non registrato del tutto', e));
  }
}

if (globalThis.document) {
  setInterval(flush, 5000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  addEventListener('error', e => { if (e.error || e.message) report(e.error || e.message); });
  addEventListener('unhandledrejection', e => report(e.reason));
}
