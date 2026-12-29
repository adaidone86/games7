// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Banco di prova: ogni carta si deve poter preparare, giocare e annullare.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TestBench } from '../gioco/admin/testbench.js';
import { ACTION_CARDS, MARKET_CARDS } from '../gioco/motore/cards.js';

const bench = () => new TestBench('Anna', { now: () => Date.now(), onChange() {} });

function noLostCards(b) {
  const { s } = b;
  const ids = [...s.actionDeck, ...s.actionDiscard, ...s.market.deck, ...s.market.discard];
  for (const p of Object.values(s.players)) ids.push(...p.hand, ...Object.values(p.frontCards));
  if (s.market.active) ids.push(s.market.active);
  if (s.pending?.card) ids.push(s.pending.card);
  if (Array.isArray(s.pending?.cards)) ids.push(...s.pending.cards);
  assert.equal(new Set(ids).size, ids.length, 'carte doppie');
  assert.equal(ids.length, Object.keys(s.cards).length, 'carte perse');
}

// Chiude tutto ciò che è in sospeso, giocando come chi deve rispondere.
async function settle(b) {
  for (let i = 0; i < 30 && b.s.status === 'playing' && b.s.pending; i++) {
    const { pending: d } = b.s;
    b.uid = b.waitingFor()[0];
    if (d.type === 'window') await b.send('windowPass');
    else if (d.type === 'draw') await b.send('draw');
    else if (d.type === 'trade') await b.send('respond', { accept: true });
    else if (d.kind === 'austerity') await b.send('choose', { option: 'pay' });
    else if (d.kind === 'capro') await b.send('choose', { option: 'capro' });
    else return; // Insider Trading: la scelta si prova dal tavolo
  }
}

for (const { key, name } of ACTION_CARDS) {
  test(`Azione: ${name}`, async () => {
    const b = bench();
    b.prepare(key);
    noLostCards(b);
    if (key === 'capo') return assert.ok(b.s.players.T1.coins > 14, 'Tesoro non incassato');
    if (key === 'bustarella') { b.die = 3; await b.send('borsa', { bet: 1 }); }
    const card = b.priv.hand.find(c => c.key === key);
    assert.ok(card, 'la carta è in mano');
    const before = JSON.stringify(b.s);
    await b.send('play', { card: card.id, target: key === 'inclusivo' ? 'T3' : 'T2', lawsuit: 'querela', delta: 1 });
    assert.ok(!b.priv.hand.some(c => c.id === card.id), 'la carta è stata giocata');
    if (key === 'bustarella') assert.equal(b.s.dice.value, 4);
    noLostCards(b);
    b.undo();
    assert.equal(JSON.stringify(b.s), before, 'annullare riporta a prima');
  });
}

for (const { key, name } of MARKET_CARDS) {
  test(`Mercato: ${name}`, async () => {
    const b = bench();
    b.prepare(key);
    if (key === 'massetteria') assert.ok(b.s.players.T1.front.massetteria);
    else assert.equal(b.pub.market.active, key);
    noLostCards(b);
    await settle(b);
    b.uid = 'T1';
    if (key === 'futuro') {
      await assert.rejects(b.send('buy'), /Futuro/);
      await b.send('trade', { target: 'T2', dir: 'buy', price: 2 });
      await settle(b);
      b.uid = 'T1';
    }
    if (b.s.turn.uid === 'T1') await b.send('pass');
    await settle(b);
    noLostCards(b);
  });
}

test('comandi: modifiche, turno, giro, dado fisso, niente uscita in caso di errore', async () => {
  const b = bench();
  b.uid = 'T2';
  b.edit('coins', '50'); b.edit('setteh', 3); b.edit('plus', 9); b.edit('giro', 7); b.edit('coins', 'x');
  assert.deepEqual([b.s.players.T2.coins, b.s.players.T2.setteh, b.s.players.T2.plus, b.s.giro], [50, 3, 3, 7]);
  b.giveTurn();
  assert.deepEqual(b.waitingFor(), ['T2']);
  b.edit('die', 6);
  b.nextRound();
  assert.equal(b.s.market.basePrice, 6);
  assert.equal(b.s.giro, 8);
  const { s } = b;
  await assert.rejects(b.send('play', { card: 'inesistente' }));
  assert.equal(b.s, s);
  b.add('rebranding');
  assert.equal(b.priv.hand.at(-1).key, 'rebranding');
});

test('chi fa il Mercato resta quello scelto, anche cambiando carta, annullando o ricominciando', async () => {
  const b = bench();
  for (const keeper of ['vip1-m', 'vip2-m', 'moneta']) {
    b.edit('keeper', keeper);
    const is = when => assert.equal(b.pub.market.keeper, keeper, when);
    is('subito');
    b.prepare('usucapione');
    is('dopo una carta');
    b.edit('coins', 20);
    b.undo();
    is('dopo Annulla');
    b.reset();
    is('ricominciando');
  }
});

test('da due a sei Capitalisti, con e senza S.U.P.e.R. Mercato: ogni carta si prepara e il giro va avanti', async () => {
  for (const boss of [false, true]) {
    for (let n = 2; n <= 6; n++) {
      const b = bench();
      b.edit('count', String(n));
      if (boss) b.asBoss();
      const { seats, superUid, players } = b.pub;
      assert.deepEqual([seats.length, !!superUid, b.players.length], [n + boss, boss, n + boss]);
      assert.equal(seats.filter(u => players[u].role === 'cap').length, n);
      assert.equal(new Set(seats.map(u => players[u].figure)).size, seats.length, 'personaggi doppi');
      for (const { key } of [...ACTION_CARDS, ...MARKET_CARDS]) {
        b.prepare(key);
        assert.equal(b.pub.seats.length, n + boss, 'il tavolo resta quello scelto');
        noLostCards(b);
      }
      b.reset();
      b.nextRound();
      for (let i = 0; i < 40 && b.s.giro < 3 && b.s.status === 'playing'; i++) {
        if (b.s.pending) await settle(b);
        else { b.uid = b.s.turn.uid; await b.send('pass'); }
      }
      assert.ok(b.s.giro >= 3 || b.s.status !== 'playing', `giro fermo in ${n}${boss ? ' con il S.U.P.e.R. Mercato' : ''}`);
    }
  }
});

test('S.U.P.e.R. Mercato: si resta tale cambiando quanti si è, e si può togliere', () => {
  const b = bench();
  b.asBoss();
  assert.equal(b.uid, b.s.superUid);
  b.edit('count', 6);
  assert.deepEqual([b.uid === b.s.superUid, b.s.seats.length], [true, 7]);
  b.noBoss();
  assert.deepEqual([b.s.superUid, b.s.seats.length, b.uid], [null, 6, 'T1']);
});

test('Manipolazione: escono le carte scelte, e con tre Membri della MasSETTEria si ripesca', async () => {
  const b = bench();
  b.asBoss();
  const choose = (...ks) => ks.forEach((k, i) => b.edit(`rig${i}`, k));
  const out = () => b.priv.reveal.cards.map(c => c.key);
  choose('opi', 'crisi', 'opi');
  await b.send('manipulate');
  assert.deepEqual(out(), ['opi', 'crisi', 'opi'], 'nell\'ordine scelto');
  noLostCards(b);
  b.undo();
  choose('massetteria', 'massetteria', 'massetteria');
  const { actionsLeft } = b.pub.turn;
  await b.send('manipulate');
  assert.ok(b.priv.reveal.redrawn);
  assert.equal(b.pub.turn.actionsLeft, actionsLeft - 1);
  noLostCards(b);
  b.undo();
  choose('massetteria', '', 'opi');
  await b.send('manipulate');
  assert.equal(out().length, 3);
  assert.equal(out()[0], 'massetteria');
  noLostCards(b);
});

test('vendite e bancarotte causate si contano per i trofei', async () => {
  const b = bench();
  const p = u => b.pub.players[u];
  await b.send('sell');
  assert.equal(p('T1').sold, 1, 'al Mercato');
  await b.send('trade', { target: 'T2', dir: 'sell', price: 1 });
  await settle(b);
  assert.equal(p('T1').sold, 2, 'a un Capitalista');
  assert.equal(p('T2').sold, 0, 'chi compra non vende');

  const poor = async (key, extra = {}) => {
    b.prepare(key);
    b.change(s => { Object.assign(s.players.T2, { coins: 0, setteh: 0, plus: 0 }, extra); });
    await b.send('play', { card: b.priv.hand.find(c => c.key === key).id });
  };
  await poor('pubblicizzare');
  assert.ok(p('T2').broke);
  assert.equal(p('T1').ruined, 1, 'le monete andavano a chi ha giocato la carta');
  await poor('crack', { setteh: 3, coins: 0 });
  assert.equal(p('T2').broke ? 1 : 0, p('T1').ruined, 'le monete vanno al Mercato, ma la carta è sua');
  await poor('pubblicizzare', { setteh: 2 });
  assert.equal(p('T2').sold, 1, 'anche per debiti');
  assert.equal(p('T1').ruined, 0);

  b.prepare('pubblicizzare');
  b.change(s => { for (const u of ['T2', 'T3']) Object.assign(s.players[u], { coins: 0, setteh: 0, plus: 0 }); });
  await b.send('play', { card: b.priv.hand.find(c => c.key === 'pubblicizzare').id });
  await b.send('pass');
  await settle(b);
  assert.equal(b.pub.how, 'ultimo');
  assert.equal(p('T1').ruined, 2);

  for (const [how, coins] of [['egemone', 14], ['bancarotte', 0]]) {
    b.asBoss();
    b.change(s => { for (const u of b.caps) Object.assign(s.players[u], { coins, setteh: 0, plus: 0 }); s.market.basePrice = 1; s.giro = 15; });
    for (let i = 0; i < 8 && b.s.status === 'playing'; i++) { await settle(b); if (b.s.status === 'playing') b.nextRound(); }
    assert.equal(b.pub.how, how);
    assert.equal(b.pub.winner, b.pub.superUid);
  }
});
