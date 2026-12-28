// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Simulazione: bot casuali giocano molte partite. Controlla che il motore non si
// blocchi e che le invarianti (monete, Setteh™, conservazione delle carte) reggano.
import test from 'node:test';
import assert from 'node:assert';
import { createGame, apply, projectPublic, projectPrivate, GameError } from '../gioco/motore/engine.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function invariants(s) {
  const ids = new Set();
  const add = (id, where) => {
    assert.ok(!ids.has(id), `carta ${id} duplicata (${where})`);
    ids.add(id);
  };
  for (const uid of s.seats) {
    const p = s.players[uid];
    assert.ok(p.coins >= 0, `${p.name} monete negative: ${p.coins}`);
    assert.ok(p.plus >= 0 && p.setteh >= p.plus, `${p.name} Setteh incoerenti ${p.setteh}/${p.plus}`);
    if (p.bankrupt) assert.strictEqual(p.hand.length + p.setteh, 0);
    p.hand.forEach(id => add(id, 'mano'));
    Object.values(p.frontCards).forEach(id => add(id, 'fronte'));
  }
  s.actionDeck.forEach(id => add(id, 'mazzo A'));
  s.actionDiscard.forEach(id => add(id, 'scarti A'));
  s.market.deck.forEach(id => add(id, 'mazzo M'));
  s.market.discard.forEach(id => add(id, 'scarti M'));
  if (s.market.active) add(s.market.active, 'attiva');
  if (s.pending?.type === 'choice' && s.pending.card) add(s.pending.card, 'insider');
  if (s.pending?.type === 'choice' && s.pending.cards) s.pending.cards.forEach(id => add(id, 'manipolazione'));
  assert.strictEqual(ids.size, Object.keys(s.cards).length, 'carte perse');
  // Le carte a terra sono uscite dalla mano e non sono tornate nel mazzo.
  for (const { id } of s.ground?.cards || []) {
    assert.ok(!s.actionDeck.includes(id) && !s.seats.some(u => s.players[u].hand.includes(id)), `carta ${id} a terra e altrove`);
  }
}

function randomCommand(s, uid, r) {
  const pick = a => a[Math.floor(r() * a.length)];
  const pub = projectPublic(s);
  const me = projectPrivate(s, uid);
  const others = s.seats.filter(u => u !== uid && pub.players[u].role === 'cap' && !pub.players[u].bankrupt);
  const target = pick(others.length ? others : [uid]);
  const pd = s.pending;
  if (pd?.type === 'window') {
    if (me.react.length && r() < 0.5) return ['play', { card: pick(me.react).id, delta: r() < 0.5 ? 1 : -1 }];
    return ['windowPass'];
  }
  if (pd?.type === 'draw') return ['draw'];
  if (pd?.type === 'trade') return ['respond', { accept: r() < 0.5 }];
  if (pd?.type === 'choice') {
    if (pd.kind === 'austerity') return ['choose', { option: pick(['pay', 'skip']) }];
    if (pd.kind === 'capro') return ['choose', { option: pick(['capro', 'sell']) }];
    if (pd.kind === 'insider') return ['choose', { option: pick(['play', 'bottom']) }];
    if (pd.kind === 'manipulate') return ['choose', { pick: pick(pd.cards) }];
  }
  if (s.turn.uid !== uid) {
    const card = me.hand.length && pick(me.hand);
    return ['play', { card: card?.id, target, lawsuit: pick(['querela', 'denuncia']) }];
  }
  if (uid === s.superUid) return pick([['inspect', { target }], ['manipulate'], ['newPrice'], ['torOrso', { side: pick(['basso', 'alto']) }], ['pass']]);
  if (me.futureLeft) return ['trade', { target: me.futureLeft, dir: 'buy', price: 2 }];
  const card = me.hand.length ? pick(me.hand).id : null;
  return pick([
    ['buy'], ['buy'], ['sell', { plus: r() < 0.2 }],
    ['trade', { target, dir: pick(['buy', 'sell']), price: Math.floor(r() * 8), plus: r() < 0.1 }],
    ['borsa', { bet: 1 + Math.floor(r() * 6) }],
    ['play', { card, target, lawsuit: pick(['querela', 'denuncia']) }],
    ['play', { card, target, lawsuit: pick(['querela', 'denuncia']) }],
    ['discard', { card }], ['pass'],
  ]);
}

test('i comandi sconosciuti vengono rifiutati', () => {
  const s = createGame('u0', 'P0', 'TEST');
  apply(s, 'u1', 'join', { name: 'P1' });
  apply(s, 'u0', 'start');
  assert.throws(() => apply(s, 'u0', 'boh'), GameError);
  assert.throws(() => apply(s, 'u0', 'constructor'), GameError);
  assert.throws(() => apply(s, 'u1', 'buy'), /Non è il tuo turno/);
});

for (const n of process.env.PLAYERS ? [Number(process.env.PLAYERS)] : [2, 3, 4, 5, 6, 7]) {
  for (const quits of [false, true]) test(`simulazione casuale con ${n} giocatori${quits ? ' che lasciano la partita' : ''}`, () => {
    const results = {};
    for (let seed = 1; seed <= 60; seed++) {
      const r = rng(seed * 100 + n);
      let now = 1_000_000;
      const ctx = { now: () => now, rand: k => Math.floor(r() * k) };
      const uids = Array.from({ length: n }, (_, i) => `u${i}`);
      const s = createGame(uids[0], 'P0', 'TEST');
      for (let i = 1; i < n; i++) apply(s, uids[i], 'join', { name: `P${i}` }, ctx);
      apply(s, uids[0], 'start', { powers: seed % 2 === 0 }, ctx);
      invariants(s);
      let steps = 0, ok = 0;
      while (s.status === 'playing' && s.giro < 60 && steps < 20000) {
        steps++;
        now += 500;
        const uid = r() < 0.15 ? uids[Math.floor(r() * n)] : (s.pending?.uid || s.pending?.eligible?.[0] || s.turn.uid);
        const [type, params] = r() < 0.03 ? ['tick', {}] : randomCommand(s, uid, r);
        if (r() < 0.02) now += 200_000;
        try {
          apply(s, uid, type, params, ctx);
          ok++;
        } catch (e) {
          if (!(e instanceof GameError)) throw e;
        }
        if (s.pending?.deadline && now > s.pending.deadline) apply(s, uid, 'tick', {}, ctx);
        if (r() < 0.01) { try { apply(s, uid, 'skipAfk', {}, ctx); } catch (e) { if (!(e instanceof GameError)) throw e; } }
        if (quits && s.status === 'playing' && r() < 0.03) {
          const stay = s.seats.filter(u => !s.players[u].left);
          const out = stay[Math.floor(r() * stay.length)];
          apply(s, out, 'leave', { heir: stay.find(u => u !== out) }, ctx);
          assert.ok(s.pending?.uid !== out && !s.pending?.eligible?.some(u => u === out && !s.pending.passed?.includes(u)), 'si aspetta chi è uscito');
          assert.ok(s.status !== 'playing' || s.turn.uid !== out || s.pending, 'turno di chi è uscito');
          assert.ok(!s.players[s.hostUid].left, 'ospita chi è uscito');
        }
        invariants(s);
        JSON.parse(JSON.stringify(s));
      }
      assert.ok(ok > 10 || s.status === 'finished', `seed ${seed}: troppo pochi comandi validi (giro ${s.giro}, ` +
        `${JSON.stringify(s.pending)} turno ${JSON.stringify(s.turn)})\n${s.log.slice(-10).map(l => l.text).join('\n')}`);
      const outcome = s.status === 'finished' ? (!s.winner ? 'nessuno' : s.winner === s.superUid ? 'mercato' : 'capitalista') : 'in corso';
      results[outcome] = (results[outcome] || 0) + 1;
    }
    console.log(`  ${n} giocatori:`, results);
  });
}

test('dei mazzi si vede quante carte restano, degli scarti anche l\'ultima, mai l\'ordine', () => {
  const s = createGame('a', 'A', 'AAAAA');
  apply(s, 'b', 'join', { name: 'B' });
  apply(s, 'a', 'start');
  s.actionDiscard.push(s.actionDeck.pop());
  const top = s.actionDiscard.at(-1);
  const pub = projectPublic(s);
  assert.equal(pub.actionDeckCount, s.actionDeck.length);
  assert.deepEqual(pub.actionDiscard, { count: s.actionDiscard.length, top: s.cards[top] });
  assert.equal(pub.market.discard.count, s.market.discard.length);
  assert.ok(!JSON.stringify(pub).includes(s.actionDeck.at(-1) + '"'), 'la prossima carta non si deve vedere');
});
