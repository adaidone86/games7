// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Statistiche delle partite: chi ospita conta le mosse mentre arbitra e alla fine salva un solo riassunto anonimo.
//   stats/games/{id}  { at, info }: info è il JSON di record(), senza nomi, codici né uid
// I conti vivono in s.tally, dentro lo stato segreto: passano a chi subentra e resistono a una pagina ricaricata.
import { APP_CONFIG } from '../../config.js';
import { IS_LOCALHOST } from '../rete/net.js';

export const VERSION = new URL(import.meta.url).searchParams.get('v') || '';
// Le prove da localhost sul database vero non sporcano i numeri.
export const COLLECT = !IS_LOCALHOST || APP_CONFIG.ENV === 'LOCAL';

const human = (s, u) => !!s.players[u] && !s.players[u].bot;
const lawOf = s => s.cards[s.market.active];

// Aggiorna i conti dopo una mossa riuscita. Le mosse dei bot non contano mai per le carte.
export function tally(before, s, uid, type, params, now) {
  if (before.status === 'lobby' && s.status === 'playing') {
    s.tally = {
      at: now, n: s.seats.length, b: s.seats.filter(u => s.players[u].bot).length, su: s.superUid ? 1 : 0,
      caps: s.order.filter(u => s.players[u]?.role === 'cap'), figures: s.seats.filter(u => human(s, u)).map(u => s.players[u].figure),
      cards: {}, laws: {}, falls: [], quits: [], capro: [0, 0],
    };
  }
  const t = s.tally;
  if (!t || before.status === 'finished') return;
  if (human(before, uid) && (type === 'play' || type === 'discard')) {
    const k = before.cards[params.card];
    const c = k && (t.cards[k] ??= { p: 0, d: 0, by: [] });
    if (c && type === 'discard') c.d++;
    else if (c) { c.p++; if (!c.by.includes(uid)) c.by.push(uid); }
  }
  if (type === 'choose' && before.pending?.kind === 'capro' && human(before, uid)) t.capro[params.option === 'sell' ? 1 : 0]++;
  const law = lawOf(s), old = lawOf(before);
  if (law && (law !== old || before.status === 'lobby')) (t.laws[law] ??= [0, 0, 0])[0]++;
  if (law && s.giro > before.giro) (t.laws[law] ??= [0, 0, 0])[1] += s.giro - before.giro;
  for (const u of t.caps) {
    const [was, p] = [before.players[u], s.players[u]];
    if (p.left && !was.left && human(s, u)) t.quits.push(s.giro);
    if (!p.bankrupt || was.bankrupt || p.left) continue;
    t.falls.push([s.giro, String(p.fell || 'Altro debito').slice(0, 40)]);
    if (old) (t.laws[old] ??= [0, 0, 0])[2]++;
  }
  if (type === 'leave' && s.status === 'finished') s.how = 'abbandono';
}

// Il riassunto da salvare. `how`: come è finita, quando non lo dice la partita.
export function record(s, now, how = s.how) {
  const t = s.tally;
  if (!t) return null; // iniziata prima che ci fossero i conti
  const winner = typeof s.winner === 'string' ? s.winner : null;
  return {
    v: VERSION, n: t.n, b: t.b, su: t.su, g: s.giro, m: Math.round((now - t.at) / 60_000), h: how,
    o: winner && t.caps.includes(winner) ? t.caps.indexOf(winner) + 1 : 0,
    c: Object.fromEntries(Object.entries(t.cards).map(([k, c]) => [k, [c.p, c.d, c.by.length, c.by.includes(winner) ? 1 : 0]])),
    l: t.laws, k: t.falls, q: t.quits, cp: t.capro, f: t.figures,
  };
}

// A parte dalle mosse: se le regole del database non sono aggiornate, la partita continua lo stesso.
export function save(net, s, how) {
  const info = COLLECT && record(s, net.now(), how);
  if (!info) return;
  net.update({ [`stats/games/${net.newId('stats/games')}`]: { at: net.stamp(), info: JSON.stringify(info) } })
    .catch(e => console.warn('Statistiche non salvate', e));
}

// ------------------------------------------------------------------ lettura, solo per l'amministratore

const median = list => {
  const a = [...list].sort((x, y) => x - y), h = a.length >> 1;
  return a.length ? (a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2) : 0;
};
export const count = (list, by) => list.reduce((o, x) => { const k = by(x); o[k] = (o[k] || 0) + 1; return o; }, {});

// `who`: 'persone' (nessun bot), 'bot' (almeno uno) o 'tutte'. `month`: mese da tenere, o niente per tutti.
export function pick(games, { month, n, who }) {
  return games.filter(g => (!month || monthOf(g.at) === month) && (!n || g.n === +n) && (who === 'tutte' || (who === 'bot') === g.b > 0));
}
export const monthOf = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

export function summarize(games) {
  const over = games.filter(g => g.h !== 'interrotta');
  const cards = {}, laws = {};
  for (const g of games) {
    for (const [k, [p, d, by, won]] of Object.entries(g.c)) {
      const c = cards[k] ??= { played: 0, thrown: 0, by: 0, won: 0, fair: 0 };
      c.played += p; c.thrown += d;
      if (over.includes(g)) { c.by += by; c.won += won; c.fair += by / g.n; } // `fair`: vittorie attese se la carta non contasse nulla
    }
    for (const [k, v] of Object.entries(g.l)) { const l = laws[k] ??= [0, 0, 0]; v.forEach((x, i) => { l[i] += x; }); }
  }
  // Chi inizia è avvantaggiato? Per ogni posto: vittorie, partite con quel posto e vittorie attese.
  const first = Array.from({ length: 7 }, (_, i) => {
    const list = over.filter(g => g.n - g.su > i);
    return { won: list.filter(g => g.o === i + 1).length, of: list.length, fair: list.reduce((x, g) => x + 1 / g.n, 0) };
  }).filter(x => x.of);
  const falls = games.flatMap(g => g.k);
  return {
    total: games.length, over: over.length, giri: median(over.map(g => g.g)), minutes: median(over.map(g => g.m)),
    stopped: games.length - over.length, quits: games.flatMap(g => g.q), falls, ends: count(over, g => g.h), first, cards, laws,
    supers: { of: over.filter(g => g.su).length, won: over.filter(g => g.su && g.h === 'mercato').length },
    capro: games.reduce((a, g) => [a[0] + g.cp[0], a[1] + g.cp[1]], [0, 0]),
    figures: count(games.flatMap(g => g.f), f => f), solo: games.filter(g => g.b === g.n - 1).length,
  };
}
