// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Tutorial: i due percorsi si devono poter completare facendo ogni mossa, saltandola e tornando indietro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Tutorial } from '../gioco/tutorial/tutorial.js';
import { TROPHIES, GROUPS, hasAll, lastWon, trophiesIn, trophyFor, wayFor } from '../gioco/giocatore/trofei.js';

const open = (seven, powers) => {
  const t = new Tutorial('Anna', { now: () => Date.now(), onChange() {}, figure: 'cambiale-f' });
  t.begin(seven, powers);
  return t;
};
const card = (t, k) => t.s.players[t.uid].hand.find(id => t.s.cards[id] === k);
const MOVES = {
  'Compra un 7': t => t.send('buy'),
  'Gioca in Borsa': async t => {
    const { coins } = t.s.players[t.uid];
    await t.send('borsa', { bet: 3 });
    assert.equal(t.s.pending?.type, 'window', 'la Bustarella si può usare');
    await t.send('play', { card: card(t, 'bustarella'), delta: 1 });
    if (t.s.pending) await t.send('windowPass');
    assert.equal(t.s.players[t.uid].coins, coins + 3, 'con il +1 si vince');
  },
  'Leggi e gioca una carta': t => t.send('play', { card: card(t, 'querela'), target: 'T2' }),
  'Scarta una carta': t => t.send('discard', { card: card(t, 'rebranding') }),
  'Chiudi il turno e pesca': async t => { await t.send('pass'); while (t.s.pending) await t.send('draw'); },
  'Fai tu il Mercato: Anti-Corruzione': async t => { await t.send('inspect', { target: 'T2' }); assert.ok(t.priv.reveal.cards.some(c => c.key === 'bustarella')); await t.send('dismissReveal'); },
  'Fai tu il Mercato: Nuovo Prezzo': async t => { await t.send('newPrice'); assert.equal(t.s.market.basePrice, 2); },
  'Fai tu il Mercato: TorOrso': t => t.send('torOrso', { side: 'alto' }),
  'Fai tu il Mercato: Manipolazione': async t => { await t.send('manipulate'); await t.send('choose', { pick: t.s.pending.cards.find(id => t.s.cards[id] !== 'massetteria') }); },
};

for (const [seven, powers] of [[false], [true], [true, true]]) {
  const name = seven ? `in 7${powers ? ' con i nuovi poteri' : ''}` : 'da 2 a 6';
  test(`percorso ${name}: ogni mossa riesce`, async () => {
    const t = open(seven, powers);
    for (;;) {
      const { title, done, allow } = t.step;
      if (done) {
        assert.ok(!t.isDone, `${title}: parte da fare`);
        await assert.rejects(async () => t.send('sell'), /Una cosa alla volta/);
        assert.ok(MOVES[title], `${title}: manca la prova`);
        await MOVES[title](t);
        assert.ok(t.isDone, `${title}: riuscito`);
      } else if (!allow) await assert.rejects(async () => t.send('pass'), /premi Avanti/);
      assert.equal(t.s.status, 'playing', title);
      if (t.step.end) break;
      t.go(t.at + 1);
    }
    assert.ok(!t.skipped, 'fatto tutto: vale il trofeo');
    assert.equal(t.s.giro, 4);
    assert.equal(t.s.market.basePrice, powers ? 2 : 5);
    assert.equal(t.steps.some(p => /TorOrso/.test(p.title)), !!powers);
  });
  test(`percorso ${name}: si può saltare tutto e tornare all'inizio`, () => {
    const t = open(seven, powers);
    while (!t.step.end) { t.go(t.at + 1); assert.equal(t.s.pending, null, t.step.title); }
    assert.ok(t.skipped, 'con un salto il trofeo non vale');
    while (t.at >= 0) t.go(t.at - 1);
    assert.equal(t.s.giro, 3);
    t.begin(!seven);
    assert.ok(!t.skipped, 'ricominciando si può conquistare');
    assert.equal(t.s.seats.length, seven ? 4 : 7);
  });
  test(`percorso ${name}: si salta anche una mossa lasciata a metà`, async () => {
    const t = open(seven, powers);
    while (t.step.title !== (seven ? 'Fai tu il Mercato: Manipolazione' : 'Gioca in Borsa')) t.go(t.at + 1);
    await (seven ? t.send('manipulate') : t.send('borsa', { bet: 2 }));
    assert.ok(t.s.pending);
    t.go(t.at + 1);
    assert.equal(t.s.pending, null);
    if (!seven) assert.ok(card(t, 'querela'));
  });
}

test('trofei: uno solo per il tipo di avversari', () => {
  const game = (rivals, role = 'cap', winner = 'io') => ({ status: 'finished', winner, seats: ['io', ...rivals.map((_, i) => `r${i}`)],
    players: { io: { role }, ...Object.fromEntries(rivals.map((bot, i) => [`r${i}`, { role: 'cap', bot }])) } });
  assert.equal(trophyFor(game([true, true]), 'io'), 't6', 'soli bot');
  assert.equal(trophyFor(game([false, undefined]), 'io'), 't7', 'sole persone');
  assert.equal(trophyFor(game([true, false]), 'io'), 't8', 'persone e bot');
  for (const rivals of [[true, true], [false, false], [true, false]]) assert.equal(trophyFor(game(rivals, 'super'), 'io'), 't9', 'da Mercato conta solo quello');
  assert.equal(trophyFor(game([true], 'cap', 'r0'), 'io'), null, 'chi perde');
  assert.equal(trophyFor({ ...game([true]), status: 'playing' }, 'io'), null, 'partita in corso');
});

test('trofei: come si vince e cosa succede in partita', () => {
  const pub = (how, extra = {}, rival = { broke: true }) => ({ status: 'finished', winner: 'io', how, seats: ['io', 'r'],
    players: { io: { role: 'cap', coins: 0, sold: 0, ruined: 0, ...extra }, r: { role: 'cap', ...rival } } });
  assert.deepEqual(['ultimo', 'monete', 'sette', 'bancarotte', 'egemone', 'abbandono'].map(h => wayFor(pub(h), 'io')), ['t12', 't13', 't14', 't16', 't17', null]);
  assert.equal(wayFor(pub('ultimo', {}, { left: true }), 'io'), null, 'gli altri sono solo usciti');
  assert.equal(wayFor(pub('monete'), 'r'), null);
  assert.deepEqual(trophiesIn(pub('monete', { coins: 776, sold: 6 }), 'io'), []);
  assert.deepEqual(trophiesIn(pub('monete', { role: 'super', coins: 777, sold: 7, ruined: 1 }), 'io'), ['t15', 't18', 't19', 't21']);
  assert.deepEqual(trophiesIn({ ...pub(null, { role: 'super' }), status: 'lobby' }, 'io'), []);
  assert.equal(new Set(TROPHIES.map(t => t.id)).size, TROPHIES.length);
  const won = Object.fromEntries(TROPHIES.map((t, i) => [t.id, 100 + i]));
  assert.deepEqual([hasAll(won), hasAll({ ...won, t1: undefined }), hasAll(null), lastWon(won)], [true, false, false, 99 + TROPHIES.length], 'la birra è per chi li ha tutti');
  for (const t of TROPHIES) assert.ok(GROUPS[t.group] && /^t([1-9]|[1-3][0-9]|40)$/.test(t.id), t.id);
});
