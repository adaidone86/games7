// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Statistiche: partite intere tra bot, contate dall'arbitro vero, più i conti che ne ricava l'amministratore.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, createGame } from '../gioco/rete/host.js';
import { pick, record, summarize } from '../gioco/admin/stats.js';
import { statsHTML, errorsHTML, feedbackHTML } from '../gioco/admin/statsview.js';

function memoryNet() {
  const db = new Map();
  let seq = 0;
  return { uid: 'host', time: 1_000_000, db, now() { return this.time; }, stamp() { return this.time; }, get: async p => db.get(p) ?? null, onAdd: () => () => {}, newId: () => `id${++seq}`,
    async update(patch) { for (const [k, v] of Object.entries(patch)) v === null ? db.delete(k) : db.set(k, v); } };
}

async function playOut(bots) {
  const net = memoryNet();
  net.now = net.now.bind(net); net.stamp = net.stamp.bind(net);
  const code = await createGame(net, 'Anna', undefined, bots);
  const host = new Host(net, code);
  await host.start();
  clearInterval(host.timer);
  host.local('start', {});
  let discarded = 0;
  for (let i = 0; i < 20_000 && host.s.status === 'playing'; i++) {
    net.time += 1500;
    host.tick();
    const { s } = host, me = s.players.host;
    if (s.status !== 'playing' || me.bankrupt) continue;
    const pd = s.pending;
    const tryTo = (type, params = {}) => { try { host.local(type, params); return true; } catch { return false; } };
    if (pd?.type === 'window' && pd.eligible.includes('host') && !pd.passed.includes('host')) tryTo('windowPass');
    else if (pd?.kind === 'austerity' && pd.uid === 'host') tryTo('choose', { option: 'skip' });
    else if (!pd && s.turn.uid === 'host') {
      // Il 7 è il Futuro obbliga a un'offerta a chi sta a sinistra: con gli altri la mossa viene rifiutata
      if (s.cards[s.market.active] === 'futuro' && !s.turn.futureDone && s.seats.some(u => u !== 'host' && tryTo('trade', { target: u, dir: 'buy', price: 2 }))) continue;
      if (me.hand.length && tryTo('discard', { card: me.hand[0] })) discarded++; else tryTo('pass') || tryTo('draw'); }
  }
  host.stop();
  return { net, host, discarded };
}

test('a fine partita resta un solo riassunto, anonimo', async () => {
  const { net, host, discarded } = await playOut(3);
  assert.equal(host.s.status, 'finished');
  const saved = [...net.db].filter(([k]) => k.startsWith('stats/games/'));
  assert.equal(saved.length, 1);
  const g = JSON.parse(saved[0][1].info);
  assert.deepEqual([g.n, g.b, g.su, g.g], [4, 3, 0, host.s.giro]);
  assert.ok(['sette', 'monete', 'ultimo', 'nessuno'].includes(g.h), g.h);
  assert.equal(Object.values(g.c).reduce((x, c) => x + c[1], 0), discarded);
  assert.equal(g.k.length, host.s.seats.filter(u => host.s.players[u].bankrupt).length);
  assert.ok(saved[0][1].info.length < 4000);
  for (const secret of ['host', 'Anna', 'bot-', host.code]) assert.ok(!saved[0][1].info.includes(secret), secret);
  assert.ok(!JSON.stringify(JSON.parse(net.db.get(`games/${host.code}/pub`))).includes('tally'));
});

test('i conti e le schede', () => {
  const g = (x = {}) => ({ at: Date.UTC(2026, 11, 20, 12), v: '', n: 2, b: 0, su: 0, g: 10, m: 20, h: 'sette', o: 1, c: { querela: [2, 1, 1, 1] }, l: { opi: [1, 3, 1] }, k: [[8, 'Tasse']], q: [], cp: [1, 0], f: ['barone-m', 'startup-f'], ...x });
  const all = [g(), g({ g: 20, m: 40, o: 2, c: { querela: [1, 0, 2, 1] } }), g({ h: 'interrotta', o: 0, q: [4] }), g({ n: 4, b: 3 }), g({ at: Date.UTC(2026, 10, 2, 12) })];
  assert.equal(pick(all, { who: 'persone' }).length, 4);
  assert.equal(pick(all, { who: 'persone', month: '2026-12' }).length, 3);
  assert.equal(pick(all, { who: 'bot', n: '4' }).length, 1);
  const d = summarize(all.slice(0, 3));
  assert.deepEqual([d.total, d.over, d.stopped, d.giri, d.minutes], [3, 2, 1, 15, 30]);
  assert.deepEqual(d.cards.querela, { played: 5, thrown: 2, by: 3, won: 2, fair: 1.5 });
  assert.deepEqual(d.first[0], { won: 1, of: 2, fair: 1 });
  assert.deepEqual(d.laws.opi, [3, 9, 3]);
  for (const sub of ['partite', 'carte', 'uso']) for (const games of [[], all]) {
    const html = statsHTML({ games, uso: { '2026-12': { apre: 5, tel: 2, pc: 3, tut6_1: 4, tut6_2: 1 } } }, { sub, period: 'sempre', n: '', who: 'tutte' });
    assert.ok(!/NaN|undefined|Infinity/.test(html), sub);
  }
  const evil = '<img src=x onerror=1>';
  assert.ok(!errorsHTML({ a: { text: evil, v: evil, where: evil, device: evil, at: 1, n: 1, who: { u: 1 } } }, String, () => evil).includes('<img'));
  assert.ok(errorsHTML({ a: { text: 'x', v: '1', where: 'game', device: 'PC', at: 1, n: 1, who: { u: 1 } } }, String, () => 'Anna').includes('Capitato a: Anna'));
  assert.ok(!feedbackHTML({ a: { text: evil, v: evil, vote: 1, at: 1 } }, x => x, String).includes('<img'));
  assert.equal(record({ winner: null }, 0), null);
});
