// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Le regole dell'8 ottobre 2026, una per una, sul banco di prova: T1 gioca, T2 è alla sua sinistra, poi T3.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TestBench } from '../gioco/admin/testbench.js';
import * as E from '../gioco/motore/engine.js';

// Bustarella e Capo in fondo al mazzo: pescati per caso cambierebbero l'esito della prova.
function noSurprises(s) {
  const surprise = id => ['bustarella', 'capo'].includes(s.cards[id]);
  s.actionDeck = [...s.actionDeck.filter(surprise), ...s.actionDeck.filter(id => !surprise(id))];
}

function table(players = {}, { law, die = 0 } = {}) {
  const b = new TestBench('Anna', { now: () => Date.now(), onChange() {} });
  if (law) b.add(law);
  b.giveTurn();
  b.change(noSurprises);
  b.change(s => { for (const [u, v] of Object.entries(players)) Object.assign(s.players[u], v); });
  b.die = die;
  return b;
}
const P = b => b.s.players;
const own = (b, u = 'T1') => [P(b)[u].coins, P(b)[u].setteh, P(b)[u].plus];
async function play(b, k, params = {}, uid = 'T1') {
  b.uid = uid;
  b.change(s => b.give(s, uid, k));
  await b.send('play', { card: b.priv.hand.at(-1).id, ...params });
}
// Pesca tutte le carte che spettano a chi ha finito il turno.
async function drawAll(b) {
  while (b.s.pending?.type === 'draw') { b.uid = b.s.pending.uid; await b.send('draw'); }
}
const endTurn = async b => { b.uid = 'T1'; await b.send('pass'); await drawAll(b); };

test('tre azioni a turno', async () => {
  const b = table({ T1: { coins: 30 } });
  for (let i = 0; i < 3; i++) { assert.equal(b.s.turn.uid, 'T1'); await b.send('buy'); }
  await drawAll(b);
  assert.equal(b.s.turn.uid, 'T2');
  assert.equal(b.s.turn.actionsLeft, 3);
});

test('Borsa: dispari perde, pari raddoppia, 7 ridà la posta più 7 monete', async () => {
  for (const [die, coins] of [[1, 10], [2, 18], [3, 10], [4, 18], [5, 10], [6, 18], [7, 21]]) {
    const b = table({}, { die });
    await b.send('borsa', { bet: 4 });
    assert.equal(P(b).T1.coins, coins, `dado ${die}`);
  }
});

test('tasse prima del prezzo, prezzo fino a 7', () => {
  const b = table({}, { die: 7 });
  b.nextRound();
  const text = b.s.log.map(l => l.text);
  assert.ok(text.findIndex(t => t.includes('(tasse)')) < text.findIndex(t => t.includes('Prezzo di mercato del giro: 7')));
  assert.equal(b.s.market.basePrice, 7);
});

test('debito: si vendono i Setteh™ a metà prezzo per eccesso', () => {
  let b = table({ T1: { coins: 0, setteh: 4 } }); // prezzo 3: 2 monete l'uno, tasse 4
  b.nextRound();
  assert.deepEqual(own(b), [0, 2, 0]);
  assert.ok(!P(b).T1.bankrupt);
  b = table({ T1: { coins: 0, setteh: 4 } });
  b.edit('price', 5); // 3 monete l'uno: ne bastano 2, avanzano 2 monete
  b.nextRound();
  assert.deepEqual(own(b), [2, 2, 0]);
});

test('bancarotta: il creditore prende quello che c\'è, niente asta', async () => {
  const b = table({ T1: { front: { ...P(table()).T1.front, querela: { by: 'T2' } } }, T2: { coins: 1, setteh: 1 } }, { die: 7 });
  b.change(s => { s.players.T1.frontCards.querela = b.take(s, 'querela'); });
  await play(b, 'difesa', { lawsuit: 'querela' });
  assert.ok(P(b).T2.bankrupt);
  assert.equal(P(b).T1.coins, 14 + 3); // la moneta di T2 e le 2 del suo Setteh™, a metà di 3
  assert.equal(b.s.pending, null);
});

test('tutti in bancarotta insieme: non vince nessuno', () => {
  const broke = { coins: 0, setteh: 1 };
  const b = table({ T1: broke, T2: broke, T3: broke });
  b.edit('giro', 6); b.edit('price', 2); // tasse doppie: 2 monete, ma il Setteh™ ne vale 1
  b.nextRound();
  assert.equal(b.s.status, 'finished');
  assert.equal(b.s.winner, null);
});

test('nessun Setteh™ in gioco: con meno di 7 giocatori si continua', () => {
  const none = { setteh: 0, plus: 0 };
  const b = table({ T1: none, T2: none, T3: none });
  b.nextRound();
  assert.equal(b.s.status, 'playing');
});

test('S.U.P.e.R. Mercato: tasse, verifica della vittoria, poi prezzo', () => {
  const s = E.createGame('u0', 'P0', 'TEST');
  for (let i = 1; i < 7; i++) E.apply(s, `u${i}`, 'join', { name: `P${i}` });
  E.apply(s, 'u0', 'start');
  const text = s.log.map(l => l.text);
  assert.ok(text.findIndex(t => t.includes('(tasse)')) < text.findIndex(t => t.includes('Prezzo di mercato')));
  s.pending = null; s.queue = [{ op: 'giroStart' }];
  s.market.active = null; // una legge potrebbe aumentare le tasse
  for (const p of Object.values(s.players)) if (p.role === 'cap') Object.assign(p, { coins: 0, setteh: 1, plus: 0 });
  s.players.u0.coins = 5; s.players.u0.setteh = 0; s.market.basePrice = 2; // tutti vendono per pagare
  E.tools.run(s);
  assert.equal(s.winner, s.superUid);
});

test('Setteh™+: effetti che non lo citano non lo toccano, tasse e vittoria sì', async () => {
  let b = table({ T1: { setteh: 3, plus: 2 } });
  await play(b, 'dividendi');
  assert.equal(P(b).T1.coins, 16);
  await play(b, 'bolla'); // prezzo 3 + 2, un solo Setteh™ normale
  assert.deepEqual(own(b), [17, 2, 2]);
  b.nextRound();
  assert.equal(P(b).T1.coins, 15);

  b = table({ T1: { coins: 10, setteh: 3, plus: 1 }, T2: { coins: 5, setteh: 5, plus: 2 } }, { die: 2 });
  await play(b, 'fusione');
  assert.deepEqual([own(b), own(b, 'T2')], [[7, 3, 1], [7, 4, 2]]);

  b = table({ T2: { setteh: 2, plus: 1 } }, { die: 2 });
  await play(b, 'cartello');
  assert.deepEqual([own(b)[1], own(b, 'T2')[1]], [4, 1]);

  b = table({ T1: { setteh: 7, plus: 3 } });
  b.change(s => { s.queue = [{ op: 'capTurnStart', uid: 'T1' }]; E.tools.run(s); });
  assert.equal(b.s.winner, 'T1');
});

// Inizio giro: T1 ha il Capro Espiatorio davanti e troppe poche monete per le tasse.
async function indebted(p, edit = () => {}) {
  const b = table({ T1: p });
  b.change(s => { s.players.T1.front.capro = true; s.players.T1.frontCards.capro = b.take(s, 'capro'); edit(s, b); });
  b.uid = 'T1';
  b.nextRound();
  return b;
}
const capro = b => [P(b).T1.front.capro, b.s.actionDiscard.some(id => b.s.cards[id] === 'capro')];

test('Capro Espiatorio: usarlo toglie i Setteh™, azzera il debito e dà 4 monete', async () => {
  const b = await indebted({ coins: 1, setteh: 5, plus: 2 }); // tasse 5: ne versa 1, ne mancano 4
  assert.deepEqual([b.pub.pending.kind, b.pub.pending.owed, own(b)], ['capro', 4, [0, 5, 2]]);
  assert.equal(b.s.market.basePrice, 3, 'il prezzo si tira dopo la scelta');
  await b.send('choose', { option: 'capro' });
  assert.deepEqual([own(b), capro(b)], [[4, 2, 2], [false, true]]);
  assert.equal(b.s.pending, null);
});

test('Capro Espiatorio: con i soli Setteh™+ si usa lo stesso e restano', async () => {
  const b = await indebted({ coins: 0, setteh: 2, plus: 2 });
  await b.send('choose', { option: 'capro' });
  assert.deepEqual([own(b), capro(b)], [[4, 2, 2], [false, true]]);
});

test('Capro Espiatorio: chi non lo usa vende Setteh™ e poi Setteh™+, e la carta si scarta', async () => {
  let b = await indebted({ coins: 0, setteh: 5, plus: 4 }); // 5 da pagare: un Setteh™ a 2 e un Setteh™+ a 3
  assert.deepEqual(b.pub.pending.sale, { half: 2, full: 3, normal: 1, plus: 1, left: 0, enough: true });
  await b.send('choose', { option: 'sell' });
  assert.deepEqual([own(b), capro(b)], [[0, 3, 3], [false, true]]);
  b = await indebted({ coins: 0, setteh: 0 }, s => { s.giro = 13; });
  assert.equal(b.pub.pending.sale.enough, false);
  await b.send('choose', { option: 'sell' });
  assert.ok(P(b).T1.bankrupt);
});

test('Capro Espiatorio: Assessment e tasse, le tasse si contano dopo la scelta', async () => {
  const b = await indebted({ coins: 0, setteh: 4, plus: 1 }, s => { s.giro = 13; });
  await b.send('choose', { option: 'capro' }); // restano 4 monete e un Setteh™+: 2 di tasse
  assert.deepEqual(own(b), [2, 1, 1]);
});

test('Capro Espiatorio: con la MasSETTEria e a favore di un altro giocatore', async () => {
  let b = await indebted({ coins: 0, setteh: 2 }, (s, k) => {
    s.players.T1.front.massetteria = { coins: 4, left: 1 }; s.players.T1.frontCards.massetteria = k.take(s, 'massetteria');
  });
  await b.send('choose', { option: 'sell' });
  assert.deepEqual([own(b), b.s.market.tesoro, P(b).T1.front.massetteria], [[1, 1, 0], 5, null]);
  b = table({ T2: { coins: 0, setteh: 1 } });
  b.change(s => { s.players.T2.front.capro = true; s.players.T2.frontCards.capro = b.take(s, 'capro'); });
  await play(b, 'pubblicizzare');
  assert.deepEqual([b.s.pending.uid, P(b).T1.coins], ['T2', 14]); // -1, +1 da T3
  b.uid = 'T2';
  await b.send('choose', { option: 'sell' });
  assert.deepEqual([P(b).T1.coins, own(b, 'T2')], [15, [1, 0, 0]]);
  assert.equal(b.s.turn.uid, 'T1');
});

test('Capro Espiatorio: se gli altri falliscono si aspetta la scelta; scaduto il tempo si usa', async () => {
  const broke = { coins: 0, setteh: 0 };
  const b = table({ T1: broke, T2: broke, T3: broke });
  b.change(s => { s.giro = 13; s.players.T1.front.capro = true; s.players.T1.frontCards.capro = b.take(s, 'capro'); });
  b.nextRound();
  assert.deepEqual([b.s.status, b.s.pending.kind], ['playing', 'capro']);
  b.s.pending.deadline = 1;
  E.withCtx({ now: () => Date.now() }, () => E.apply(b.s, 'T1', 'tick'));
  assert.deepEqual([b.s.status, b.s.winner, P(b).T1.coins], ['finished', 'T1', 4]);
});

test('Bustarella: tra 1 e 7, fa pescare, si risponde a catena', async () => {
  let b = table({}, { die: 7 });
  b.change(s => b.give(s, 'T1', 'bustarella'));
  await b.send('borsa', { bet: 1 });
  const id = b.priv.hand[0].id;
  await assert.rejects(b.send('play', { card: id, delta: 1 }), /tra 1 e 7/);
  await b.send('play', { card: id, delta: -1 });
  assert.equal(b.s.dice.value, 6);
  assert.equal(P(b).T1.hand.length, 1);

  b = table({}, { die: 6 });
  b.change(s => { b.give(s, 'T1', 'bustarella'); b.give(s, 'T2', 'bustarella'); });
  await b.send('borsa', { bet: 1 });
  b.uid = 'T2'; const other = b.priv.hand[0].id;
  await b.send('windowPass');
  b.uid = 'T1'; await b.send('play', { card: b.priv.hand[0].id, delta: 1 });
  assert.equal(b.s.dice.value, 7);
  b.uid = 'T2'; await b.send('play', { card: other, delta: -1 }); // aveva passato, ora risponde
  assert.equal(b.s.dice.value, 6);
  assert.equal(b.s.pending, null);
});

test('Bustarella: chi è di turno ne gioca più di una sullo stesso dado, finché ha azioni', async () => {
  const b = table({}, { die: 4 });
  b.change(s => ['T1', 'T1', 'T1', 'T2', 'T2', 'T3'].forEach(u => b.give(s, u, 'bustarella')));
  const play = (uid, delta) => { b.uid = uid; return b.send('play', { card: b.priv.hand.find(c => c.key === 'bustarella').id, delta }); };
  b.uid = 'T1'; await b.send('borsa', { bet: 1 });
  await play('T2', -1);
  await play('T1', 1);
  await assert.rejects(play('T2', -1)); // fuori turno: una per giro
  await play('T3', -1);
  assert.deepEqual(b.waitingFor(), ['T1']);
  await play('T1', 1);
  assert.equal(b.s.dice.value, 4);
  assert.equal(b.s.turn.uid, 'T2'); // azioni finite: il turno è passato
  assert.notEqual(b.s.pending?.type, 'window'); // ha ancora una Bustarella, ma non ha più azioni
});

test('Lobbying: costa 2 e non si scarta', async () => {
  const b = table();
  b.change(s => b.give(s, 'T1', 'lobbying'));
  await assert.rejects(b.send('discard', { card: b.priv.hand[0].id }), /non si può scartare/);
  await b.send('play', { card: b.priv.hand[0].id });
  assert.equal(P(b).T1.coins, 12);
});

test('Take-over: 7 gratis, pari 2 monete, dispari niente; a pari merito il primo a sinistra', async () => {
  for (const [die, mine, theirs] of [[7, [14, 4], [14, 3]], [4, [12, 4], [16, 3]], [5, [14, 3], [14, 4]]]) {
    const b = table({ T3: { setteh: 4 } }, { die });
    await play(b, 'takeover', { target: 'T3' });
    assert.deepEqual([own(b).slice(0, 2), own(b, 'T2').slice(0, 2)], [mine, theirs], `dado ${die}`);
  }
});

test('Il 7 è Inclusivo: a pari merito il primo a sinistra', async () => {
  const b = table({ T1: { setteh: 2 }, T2: { setteh: 2 } });
  await play(b, 'inclusivo');
  assert.deepEqual([own(b)[1], own(b, 'T2')[1], own(b, 'T3')[1]], [2, 3, 2]);
});

test('Difesa Legale fa pescare', async () => {
  const b = table({}, { die: 1 });
  b.prepare('difesa'); b.change(noSurprises); b.die = 1;
  await b.send('play', { card: b.priv.hand[0].id, lawsuit: 'querela' });
  assert.equal(P(b).T1.hand.length, 1);
  assert.equal(P(b).T1.coins, 12);
});

test('Influencer: a pari merito nessuno guadagna', async () => {
  for (const [setteh, coins] of [[4, 14], [5, 17]]) {
    const b = table({ T1: { setteh } }, { law: 'influencer' });
    await endTurn(b);
    assert.equal(P(b).T1.coins, coins);
  }
});

test('Culto del 7: a fine turno, 1-3 tiene, 4-6 cede per 1, 7 per 7 monete', async () => {
  for (const [die, coins, setteh] of [[3, 14, 3], [4, 15, 2], [7, 21, 2]]) {
    const b = table({}, { law: 'culto', die });
    await endTurn(b);
    assert.deepEqual(own(b), [coins, setteh, 0], `dado ${die}`);
  }
});

test('Il 7 è il Futuro: 2 monete, chi rifiuta ne paga 3', async () => {
  const b = table({}, { law: 'futuro' });
  await assert.rejects(b.send('trade', { target: 'T2', dir: 'buy', price: 3 }), /2 monete/);
  await b.send('trade', { target: 'T2', dir: 'buy', price: 2 });
  b.uid = 'T2'; await b.send('respond', { accept: false });
  assert.deepEqual([P(b).T1.coins, P(b).T2.coins], [17, 11]);
});

test('Il 7 è il Futuro: con meno di 2 monete si è liberi, l\'obbligo scatta appena ci sono', async () => {
  const b = table({ T1: { coins: 0, setteh: 2 } }, { law: 'futuro' });
  assert.equal(b.priv.futureLeft, null);
  await b.send('sell'); // incassa 3 monete: ora l'obbligo vale
  assert.equal(b.priv.futureLeft, 'T2');
  await assert.rejects(b.send('sell'), /Futuro/);
  await assert.rejects(b.send('pass'), /Futuro/);
  await b.send('trade', { target: 'T2', dir: 'buy', price: 2 });
  b.uid = 'T2'; await b.send('respond', { accept: true });
  b.uid = 'T1';
  await b.send('pass');

  const c = table({ T1: { coins: 1 } }, { law: 'futuro' });
  await c.send('pass'); // nessun blocco
  const d = table({ T1: { coins: 0, setteh: 2 } }, { law: 'futuro' });
  d.change(s => { s.turn.actionsLeft = 1; });
  await d.send('sell'); // monete sì, azioni no: il turno finisce
  await drawAll(d);
  assert.equal(d.s.turn.uid, 'T2');
});

test('primo giro: niente tasse, neanche con le 2 monete extra; dal secondo si pagano', () => {
  for (const law of ['affidabile', 'alternativo']) {
    const b = table({}, { law, die: 4 });
    b.edit('giro', 1); b.change(s => { s.giro = 0; });
    b.nextRound();
    assert.deepEqual([b.s.giro, P(b).T1.coins, P(b).T2.coins], [1, 14, 14], law);
    b.nextRound();
    assert.ok(P(b).T2.coins < 14, law);
  }
});

test('Capo della MasSETTEria: dà il Tesoro, torna nel mazzo e se ne pesca un\'altra', () => {
  const b = table();
  const inDeck = () => b.s.actionDeck.filter(id => b.s.cards[id] === 'capo').length;
  assert.equal(inDeck(), 1, 'una sola copia');
  b.change(s => { s.market.tesoro = 12; });
  const left = b.s.actionDeck.length;
  b.change(s => b.give(s, 'T1', 'capo'));
  assert.deepEqual([P(b).T1.coins, b.s.market.tesoro, P(b).T1.hand.length, inDeck(), b.s.actionDeck.length], [26, 0, 1, 1, left - 1]);
  // rimescola anche gli scarti: quelli a terra nel turno in corso solo quando il turno finisce
  b.change(s => {
    s.actionDiscard = s.actionDeck.filter(id => s.cards[id] !== 'capo').slice(0, 9);
    s.actionDeck = s.actionDeck.filter(id => !s.actionDiscard.includes(id));
    s.ground = { cards: [{ id: s.actionDiscard[0], uid: 'T1' }], over: false };
  });
  const all = b.s.actionDeck.length + b.s.actionDiscard.length;
  b.change(s => b.give(s, 'T1', 'capo'));
  assert.deepEqual([b.s.actionDiscard.length, b.s.actionDeck.length, inDeck()], [1, all - 2, 1]);
  b.change(s => { s.ground.over = true; b.give(s, 'T1', 'capo'); });
  assert.deepEqual([b.s.actionDiscard.length, b.s.actionDeck.length, inDeck()], [0, all - 2, 1]);
  b.change(s => { s.players.T1.hand.splice(1); });
  // unica carta rimasta: non si pesca all'infinito
  b.change(s => { s.actionDiscard = []; s.actionDeck = s.actionDeck.filter(id => s.cards[id] === 'capo'); E.withCtx(b.ctx, () => E.tools.drawAction(s, 'T1', 3)); });
  assert.deepEqual([P(b).T1.hand.length, inDeck()], [1, 1]);
});

test('uno scambio vale un solo Setteh™', async () => {
  const b = table();
  await b.send('trade', { target: 'T2', dir: 'sell', price: 4, qty: 3 });
  b.uid = 'T2'; await b.send('respond', { accept: true });
  assert.deepEqual([own(b), own(b, 'T2')], [[18, 2, 0], [10, 5, 0]]);
});

test('Setteh™+: si vende al doppio del prezzo di mercato, anche con l\'OPI', async () => {
  for (const [law, normal, plus] of [[undefined, 3, 6], ['moda', 4, 8], ['opi', 5, 6]]) {
    const b = table({ T1: { setteh: 3, plus: 1 } }, { law });
    await b.send('sell', { plus: true });
    assert.deepEqual(own(b), [14 + plus, 2, 0], law);
    await b.send('sell');
    assert.deepEqual(own(b), [14 + plus + normal, 1, 0], law);
  }
});

test('carte ⚡: fuori turno una sola per giro, nel proprio turno costano un\'azione', async () => {
  const b = table({}, { die: 3 });
  await play(b, 'querela', { target: 'T1' }, 'T2');
  await assert.rejects(play(b, 'denuncia', { target: 'T1' }, 'T2'), /fuori turno in questo giro/);
  b.change(s => b.give(s, 'T2', 'bustarella'));
  b.uid = 'T1'; await b.send('borsa', { bet: 1 });
  assert.equal(b.s.pending, null, 'T2 non può più reagire');
  await play(b, 'querela', { target: 'T3' });
  await play(b, 'denuncia', { target: 'T3' });
  await drawAll(b);
  assert.equal(b.s.turn.uid, 'T2', 'tre azioni usate: due erano carte ⚡');
  b.nextRound(); // giro nuovo: T2 può reagire al dado del prezzo
  assert.deepEqual(b.waitingFor(), ['T2']);
});

test('carta rapida nel turno di un altro: si annuncia, ferma il gioco e poi si gioca', async () => {
  const b = table({}, { die: 5 });
  const id = {};
  b.change(s => { id.q = b.give(s, 'T2', 'querela'); id.d = b.give(s, 'T1', 'difesa'); id.d3 = b.give(s, 'T3', 'difesa'); });
  b.uid = 'T1';
  await assert.rejects(b.send('quick', { card: id.d }), /non va annunciata/);
  b.uid = 'T3';
  await assert.rejects(b.send('quick', { card: id.d3 }), /Non hai Querele o Denunce/);
  // Chi è di turno ha già le monete in mano.
  await assert.rejects(b.send('declare', { on: true }), /Non è il tuo turno/);
  b.uid = 'T1'; await b.send('declare', { on: true });
  assert.equal(b.pub.turn.declared, true);
  b.uid = 'T2';
  await assert.rejects(b.send('quick', { card: id.q }), /Troppo tardi! Anna ha già dichiarato/);
  await assert.rejects(b.send('play', { card: id.q, target: 'T1' }), /Troppo tardi!/);
  b.uid = 'T1'; await b.send('buy');
  assert.equal(b.pub.turn.declared, false, 'a cosa fatta si può di nuovo');
  await b.send('trade', { target: 'T3', dir: 'buy', price: 1 });
  b.uid = 'T2'; await assert.rejects(b.send('quick', { card: id.q }), /Troppo tardi!/);
  b.uid = 'T3'; await b.send('respond', { accept: false });

  b.uid = 'T2'; await b.send('quick', { card: id.q });
  assert.deepEqual([b.pub.pending.type, b.pub.pending.uid, b.pub.pending.card], ['quick', 'T2', undefined], 'gli altri non sanno quale carta');
  b.uid = 'T1';
  await assert.rejects(b.send('buy'), /in sospeso/);
  await assert.rejects(b.send('pass'), /in sospeso/);
  await assert.rejects(b.send('quickCancel'), /Nessuna carta rapida/);
  await b.send('declare', { on: true }); // toccarle adesso non ferma chi ha già annunciato
  b.uid = 'T2'; await b.send('play', { card: id.q, target: 'T1' });
  assert.equal(b.s.pending, null);
  assert.equal(b.s.players.T1.front.querela.by, 'T2');
  b.uid = 'T1'; await assert.rejects(b.send('buy'), /Querela/);
  // La Difesa Legale di chi l'ha subita, nel turno di un altro e anche se quello ha già dichiarato.
  b.change(s => b.turnTo(s, 'T3'));
  b.uid = 'T3'; await b.send('declare', { on: true });
  b.uid = 'T1'; await b.send('quick', { card: id.d }); await b.send('play', { card: id.d });
  assert.equal(b.s.players.T1.front.querela, null);
});

test('carta rapida annunciata e non giocata: il gioco riprende, e non si può bloccare all\'infinito', async () => {
  const b = table();
  let q;
  b.change(s => { q = b.give(s, 'T2', 'querela'); });
  b.uid = 'T2';
  await b.send('quick', { card: q }); await b.send('quickCancel');
  assert.equal(b.s.pending, null);
  await b.send('quick', { card: q });
  b.change(s => { E.apply(s, 'T1', 'tick', {}, { now: () => s.pending.deadline + 1 }); });
  assert.equal(b.s.pending, null, 'scaduta');
  assert.equal(b.s.players.T2.oot, false);
  await assert.rejects(b.send('quick', { card: q }), /ripensato due volte/);
  await b.send('play', { card: q, target: 'T1' }).then(() => assert.ok(b.s.players.T1.front.querela));
});

test('seconda MasSETTEria: la prima in fondo al mazzo, monete al Tesoro, la seconda si attiva', () => {
  const b = table();
  let first, second;
  b.change(s => {
    first = b.take(s, 'massetteria');
    s.players.T1.front.massetteria = { coins: 3, left: 2 }; s.players.T1.frontCards.massetteria = first;
    second = b.take(s, 'massetteria');
    E.tools.flipMarket(s, 'T1', second);
  });
  const { players: { T1 }, market } = b.s;
  assert.deepEqual([T1.front.massetteria, T1.frontCards.massetteria], [{ coins: 0, left: 5 }, second]);
  assert.equal(market.tesoro, 3);
  assert.equal(market.deck[0], first, 'si pesca dalla fine: l\'indice 0 è il fondo');
  assert.ok(!market.discard.includes(first) && !market.discard.includes(second));
});

test('a fine turno Monopolio, Influencer, Bolla e Usucapione valgono solo per chi ha appena giocato', async () => {
  for (const [law, t1, t2] of [['monopolio', [12, 3], [9, 5]], ['influencer', [10, 3], [10, 5]], ['scoppia', [12, 2], [10, 5]], ['usucapione', [10, 2], [10, 5]]]) {
    const b = table({ T1: { coins: 10, setteh: 3 }, T2: { coins: 10, setteh: 5 }, T3: { coins: 10, setteh: 0 } }, { law });
    await b.send('pass');
    await drawAll(b);
    assert.equal(b.s.turn.uid, 'T2');
    const have = u => [P(b)[u].coins, P(b)[u].setteh];
    assert.deepEqual([have('T1'), have('T2')], [t1, t2], law);
  }
});

test('Usucapione: il Mercato ride solo se porta via un Setteh™', async () => {
  for (const [setteh, laughs] of [[3, 1], [0, 0]]) {
    const b = table({ T1: { coins: 10, setteh }, T2: { coins: 10 }, T3: { coins: 10 } }, { law: 'usucapione' });
    await b.send('pass');
    await drawAll(b);
    assert.equal(b.s.market.laughs ?? 0, laughs);
  }
});

test('OPI del 7: nel turno solo il primo Setteh™ venduto al Mercato vale 5', async () => {
  for (const price of [2, 7]) {
    const b = table({ T1: { coins: 0, setteh: 4, plus: 1 }, T2: { coins: 0, setteh: 2 } });
    b.change(s => { s.market.active = b.take(s, 'opi'); s.market.basePrice = price; });
    await b.send('sell', { plus: true }); // non conta come primo
    assert.equal(P(b).T1.coins, price * 2);
    await b.send('sell');
    assert.equal(P(b).T1.coins, price * 2 + 5);
    assert.equal(b.pub.turn.opiUsed, true);
    await b.send('sell');
    assert.equal(P(b).T1.coins, price * 3 + 5);
    await drawAll(b);
    b.uid = 'T2';
    assert.equal(b.s.turn.uid, 'T2');
    await b.send('sell');
    assert.equal(P(b).T2.coins, 5, 'per ogni Capitalista si ricomincia');
  }
});

test('Paradiso Fiscale: resta davanti finché non c\'è una tassa da evitare', () => {
  const b = table({ T1: { coins: 10, setteh: 0 }, T2: { coins: 10, setteh: 2 } });
  b.change(s => { for (const u of ['T1', 'T2']) { s.players[u].front.paradiso = true; s.players[u].frontCards.paradiso = b.take(s, 'paradiso'); } });
  b.nextRound();
  assert.deepEqual([P(b).T1.coins, P(b).T1.front.paradiso], [10, true], 'nessun Setteh™: non si consuma');
  assert.deepEqual([P(b).T2.coins, P(b).T2.front.paradiso], [10, false], 'evita la tassa e si scarta');
  b.nextRound();
  assert.equal(P(b).T1.front.paradiso, true, 'resta anche nei giri dopo');
  b.change(s => { s.players.T1.setteh = 1; });
  b.nextRound();
  assert.deepEqual([P(b).T1.coins, P(b).T1.front.paradiso], [10, false]);
});

test('Paradiso Fiscale: resta con la MasSETTEria e con il solo Assessment, si usa con il 7 alternativo', () => {
  const b = table({ T1: { coins: 15, setteh: 0 }, T2: { coins: 15, setteh: 2 } });
  b.change(s => {
    for (const u of ['T1', 'T2']) { s.players[u].front.paradiso = true; s.players[u].frontCards.paradiso = b.take(s, 'paradiso'); }
    s.players.T2.front.massetteria = { coins: 0, left: 5 }; s.players.T2.frontCards.massetteria = b.take(s, 'massetteria');
  });
  b.nextRound();
  assert.deepEqual([P(b).T2.coins, P(b).T2.front.paradiso], [14, true]);
  b.edit('giro', 13);
  b.nextRound(); // 14: Assessment
  assert.deepEqual([P(b).T1.coins, P(b).T1.front.paradiso], [7, true]);
  b.edit('giro', 2);
  b.change(s => { s.market.active = b.take(s, 'alternativo'); });
  b.nextRound();
  assert.deepEqual([P(b).T1.coins, P(b).T1.front.paradiso], [7, false]);
});

test('Assessment: dal 14° giro, ogni giro, metà per eccesso meno 1, poi le tasse; nessuna protezione', () => {
  const b = table({ T1: { coins: 15 }, T2: { coins: 15, setteh: 3 }, T3: { coins: 15, setteh: 3 } });
  b.change(s => {
    s.players.T2.front.paradiso = true; s.players.T2.frontCards.paradiso = b.take(s, 'paradiso');
    s.players.T3.front.massetteria = { coins: 0, left: 5 }; s.players.T3.frontCards.massetteria = b.take(s, 'massetteria');
  });
  b.edit('giro', 12);
  b.nextRound(); // 13: solo tasse doppie
  assert.equal(P(b).T1.coins, 9);
  b.change(s => { s.players.T1.coins = s.players.T2.coins = s.players.T3.coins = 15; s.players.T2.front.paradiso = true; s.players.T2.frontCards.paradiso = b.take(s, 'paradiso'); });
  b.nextRound(); // 14
  assert.deepEqual(['T1', 'T2', 'T3'].map(u => P(b)[u].coins), [1, 7, 6]);
  assert.equal(P(b).T2.front.paradiso, false, 'niente tasse per T2: la carta si scarta');
  b.change(s => { s.players.T1.coins = 40; });
  b.nextRound(); // 15
  assert.equal(P(b).T1.coins, 13);
});

test('Assessment: chi non ha monete vende un Setteh™ per pagare', () => {
  const b = table({ T1: { coins: 0, setteh: 4 } });
  b.edit('giro', 13); b.edit('price', 7);
  b.nextRound(); // un Setteh™ a 4 per la moneta, ne restano tre: 6 di tasse, un altro a 4
  assert.ok(!P(b).T1.bankrupt);
  assert.deepEqual(own(b), [1, 2, 0]);
});

test('debito: i Setteh™+ si vendono per ultimi, al prezzo di mercato', () => {
  const b = table({ T1: { coins: 0, setteh: 3, plus: 2 } });
  b.edit('giro', 6); b.edit('price', 5); // tasse 6: un Setteh™ a 3, un Setteh™+ a 5
  b.nextRound();
  assert.deepEqual(own(b), [2, 1, 1]);
});

test('debito: con Congelamento Asset i Setteh™+ non si vendono', () => {
  const b = table({ T1: { coins: 0, setteh: 2, plus: 1 } }, { law: 'congelamento' });
  b.edit('giro', 6); b.edit('price', 2); // tasse 2 sul Setteh™ normale, che ne vale 1
  b.nextRound();
  assert.ok(P(b).T1.bankrupt);
});

test('le carte giocate restano a terra finché chi gioca non passa il turno', async () => {
  const b = table();
  const before = b.pub.actionDiscard.count; // il Capo, se è uscito nella prima mano
  const ground = () => b.pub.ground.map(c => [c.uid, c.key]);
  await play(b, 'rebranding');
  await play(b, 'paradiso');
  assert.deepEqual(ground(), [['T1', 'rebranding'], ['T1', 'paradiso']]);
  assert.equal(b.pub.actionDiscard.count, before, 'finché è a terra non si vede tra gli scarti');
  await endTurn(b);
  assert.deepEqual(ground(), []);
  assert.equal(b.pub.actionDiscard.top, 'rebranding');
});

test('finite le azioni, le carte restano a terra fino alla mossa successiva', async () => {
  const b = table();
  for (let i = 0; i < 3; i++) await play(b, 'rebranding');
  await drawAll(b);
  assert.equal(b.s.turn.uid, 'T2');
  assert.equal(b.pub.ground.length, 3);
  await play(b, 'rebranding', {}, 'T2');
  assert.deepEqual(b.pub.ground.map(c => c.uid), ['T2']);
});

test('a fine turno si pesca una carta alla volta, fino a 3, e solo dopo tocca al prossimo', async () => {
  const b = table();
  b.uid = 'T1';
  await b.send('pass');
  for (const left of [3, 2, 1]) {
    assert.equal(b.s.turn.uid, 'T1');
    assert.equal(b.pub.pending.left, left);
    await b.send('draw');
  }
  assert.equal(P(b).T1.hand.length, 3);
  assert.equal(b.s.turn.uid, 'T2');
  await assert.rejects(b.send('draw'), E.GameError);
});

test('chi non pesca in tempo riceve le carte da solo', async () => {
  const b = table();
  b.uid = 'T1';
  await b.send('pass');
  b.uid = 'T2';
  await assert.rejects(b.send('draw'), E.GameError, 'non può pescare un altro');
  const late = b.s.pending.deadline + 1;
  b.change(s => E.apply(s, 'T1', 'tick', {}, { ...b.ctx, now: () => late }));
  assert.equal(P(b).T1.hand.length, 3);
  assert.equal(b.s.turn.uid, 'T2');
});

test('i numeri accanto ai Capitalisti sono quelli che il dado sceglie davvero', async () => {
  const { dieNumbers } = await import('../gioco/tavolo/seats.js');
  const sides = [1, 2, 3, 4, 5, 6, 7];
  for (const out of [null, 'T2']) for (const die of sides) {
    const b = table({ T1: { coins: 14, setteh: 3 }, T2: { setteh: 3, bankrupt: out === 'T2' }, T3: { setteh: 3 } }, { die });
    const numbers = dieNumbers(b.pub);
    assert.deepEqual(Object.values(numbers).flat().sort(), sides);
    assert.equal(numbers[out], undefined);
    const chosen = Object.keys(numbers).find(u => numbers[u].includes(die));
    await play(b, 'cartello');
    assert.equal(P(b).T1.setteh, chosen === 'T1' ? 3 : 5, `dado ${die}`);
    if (chosen !== 'T1') assert.equal(P(b)[chosen].setteh, 1, `dado ${die}`);
  }
});

test("l'esito annunciato dopo il dado è quello che succede davvero", async () => {
  const { sayOutcome } = await import('../gioco/giocatore/esiti.js');
  const names = { T1: 'Anna', T2: 'Bruno', T3: 'Carla' };
  const read = (b, uid) => sayOutcome(b.pub.outcomes.at(-1).facts, uid, u => names[u]).text;
  const start = () => ({ T1: { coins: 14, setteh: 3 }, T2: { coins: 14, setteh: 3 }, T3: { coins: 14, setteh: 3 } });
  for (const die of [1, 2, 3, 4, 5, 6, 7]) {
    const borsa = table(start(), { die });
    await borsa.send('borsa', { bet: 3 });
    const won = P(borsa).T1.coins - 14;
    assert.equal(read(borsa, 'T1'), `Hai ${won > 0 ? 'vinto' : 'perso'} ${Math.abs(won)} monete!`, `Borsa ${die}`);
    assert.equal(read(borsa, 'T2'), `Anna ha ${won > 0 ? 'vinto' : 'perso'} in Borsa ${Math.abs(won)} monete!`);

    for (const [k, params] of [['cartello'], ['fusione'], ['takeover']]) {
      const b = table({ T1: { coins: 14, setteh: 3 }, T2: { coins: 10, setteh: 5 }, T3: { coins: 8, setteh: 4 } }, { die });
      await play(b, k, params);
      const o = b.pub.outcomes.at(-1).facts;
      const p = P(b);
      if (o.kind === 'niente') assert.equal(p.T1.setteh, 3);
      if (o.kind === 'cartello') assert.equal(p.T1.setteh, 3 + o.n);
      if (o.kind === 'fusione') assert.deepEqual([p.T1.coins, p[o.other].coins, p.T1.setteh], [o.n, o.n, o.setteh]);
      if (o.kind === 'takeover') assert.equal(p.T1.setteh, o.ok ? 4 : 3);
      for (const u of ['T1', 'T2', 'T3']) assert.doesNotMatch(read(b, u), /undefined|\bnull\b|NaN/);
    }

    const price = table(start(), { die, law: 'moda' });
    price.uid = 'T1';
    price.nextRound();
    const said = price.pub.outcomes.findLast(o => o.facts.kind === 'prezzo');
    assert.equal(said.facts.n, price.pub.market.price);
  }
});

test('Difesa Legale e Prezzo: ognuno legge il messaggio dalla sua parte', async () => {
  const { sayOutcome } = await import('../gioco/giocatore/esiti.js');
  const names = { T1: 'Anna', T2: 'Bruno', T3: 'Carla' };
  for (const [die, expected] of [
    [2, ['Paghi 2 monete al Mercato!', 'Anna paga 2 monete al Mercato!', 'Anna paga 2 monete al Mercato!']],
    [5, ['Bruno ti paga 4 monete!', 'Paghi 4 monete a Anna!', 'Bruno paga 4 monete a Anna!']],
    [7, ['Bruno ti paga 7 monete!', 'Paghi 7 monete a Anna!', 'Bruno paga 7 monete a Anna!']],
  ]) {
    const b = table({}, { die });
    b.change(s => {
      s.queue.push({ op: 'roll', purpose: 'Difesa Legale', by: 'T1', then: { op: 'difesaResolve', uid: 'T1', by: 'T2' } });
      E.tools.run(s);
    });
    const { facts } = b.pub.outcomes.findLast(o => o.facts.kind === 'difesa');
    assert.deepEqual(['T1', 'T2', 'T3'].map(u => sayOutcome(facts, u, n => names[n]).text), expected);
  }
  const b = table({}, { law: 'moda', die: 4 });
  b.nextRound();
  assert.equal(b.pub.outcomes.findLast(o => o.facts.kind === 'prezzo').facts.n, b.pub.market.price);
  assert.equal(b.pub.market.price, 5);
});

test('Crisi del Setteh™: ferma i Setteh™ normali, non i Setteh™+', async () => {
  const b = table({ T1: { coins: 5, setteh: 3, plus: 2 }, T2: { coins: 20 } }, { law: 'crisi' });
  b.change(s => { s.market.basePrice = 3; });
  await assert.rejects(async () => b.send('sell'), /solo i Setteh™\+/);
  await assert.rejects(async () => b.send('trade', { target: 'T2', dir: 'sell', price: 4 }), /solo i Setteh™\+/);
  assert.equal(b.s.turn.actionsLeft, 3);
  await b.send('sell', { plus: true });
  assert.deepEqual(own(b), [11, 2, 1]);
  await b.send('trade', { target: 'T2', dir: 'sell', price: 4, plus: true });
  b.uid = 'T2';
  await b.send('respond', { accept: true });
  assert.deepEqual(own(b), [15, 1, 0]);
});

test('Il 7 è Etico: scartare vale 2 monete con almeno un Setteh™, altrimenti 1', async () => {
  for (const [law, setteh, gain, text] of [['etico', 1, 2, '2 monete.'], ['etico', 0, 1, '1 moneta.'], ['moda', 1, 1, '1 moneta.']]) {
    const b = table({ T1: { coins: 5, setteh, plus: 0 } }, { law });
    b.change(s => b.give(s, 'T1', 'rebranding'));
    await b.send('discard', { card: b.priv.hand.at(-1).id });
    assert.equal(P(b).T1.coins, 5 + gain);
    assert.ok(b.s.log.some(l => l.text.endsWith(`guadagna ${text}`)));
  }
});

test('Liberalizzazione: un\'azione in più anche a chi la gira nel suo turno, una volta sola', async () => {
  const b = table({ T1: { coins: 10 }, T2: { coins: 10 } });
  b.change(s => s.market.deck.push(b.take(s, 'liberalizzazione')));
  await play(b, 'lobbying');
  while (b.pub.pending) { b.uid = b.pub.pending.eligible.find(u => !b.pub.pending.passed.includes(u)); await b.send('windowPass'); }
  assert.equal(b.pub.turn.actionsLeft, 3); // 3 − 1 giocata + 1 guadagnata
  assert.equal(b.pub.turn.extra, true);
  // anche giocandola con l'ultima azione il turno continua
  const c = table({ T1: { coins: 10 } });
  c.change(s => { s.market.deck.push(c.take(s, 'liberalizzazione')); s.turn.actionsLeft = 1; });
  await play(c, 'lobbying');
  while (c.pub.pending) { c.uid = c.pub.pending.eligible.find(u => !c.pub.pending.passed.includes(u)); await c.send('windowPass'); }
  assert.deepEqual([c.pub.turn.uid, c.pub.turn.actionsLeft], ['T1', 1]);
});

// Il S.U.P.e.R. Mercato manipola con `lodges` Membri della MasSETTEria in cima al mazzo.
async function manipulate(lodges) {
  const b = table();
  b.change(s => {
    s.superUid = 'T3'; s.players.T3.role = 'super'; s.turn = { uid: 'T3', actionsLeft: 2 };
    const is = id => s.cards[id] === 'massetteria';
    const top = s.market.deck.filter(is).slice(0, lodges);
    s.market.deck = [...s.market.deck.filter(is).slice(lodges), ...s.market.deck.filter(id => !is(id)), ...top];
  });
  b.uid = 'T3';
  await b.send('manipulate');
  return b;
}

test('Manipolazione: tre Membri della MasSETTEria si scartano e si ripesca con la stessa azione', async () => {
  const b = await manipulate(3);
  assert.equal(b.s.turn.actionsLeft, 1);
  assert.deepEqual(b.s.market.discard.map(id => b.s.cards[id]), Array(3).fill('massetteria'));
  assert.equal(b.s.pending.cards.length, 3);
  assert.ok(b.s.pending.cards.every(id => b.s.cards[id] !== 'massetteria'));
  assert.equal(b.priv.reveal.redrawn, true);
});

test('Manipolazione: Membro della MasSETTEria non si può attivare, le altre sì', async () => {
  const b = await manipulate(2);
  const { cards } = b.s.pending;
  assert.equal(cards.filter(id => b.s.cards[id] === 'massetteria').length, 2);
  assert.throws(() => E.apply(structuredClone(b.s), 'T3', 'choose', { pick: cards.find(id => b.s.cards[id] === 'massetteria'), target: 'T1' }), /MasSETTEria/);
  const law = cards.find(id => b.s.cards[id] !== 'massetteria');
  await b.send('choose', { pick: law });
  assert.equal(b.s.market.active, law);
  assert.deepEqual([b.s.pending, P(b).T1.front.massetteria ?? null], [null, null]);
});

// Il banco di prova con il S.U.P.e.R. Mercato: tre Capitalisti con 14 monete e 3, 4 e 2 Setteh™.
function boss(die) {
  const b = table();
  b.asBoss();
  b.die = die;
  return b;
}
const caps = (b, field) => ['T1', 'T2', 'T3'].map(u => P(b)[u][field]);

test('Nuovo Prezzo: il dado diventa il prezzo del giro e costa un\'azione', async () => {
  const b = boss(6);
  await b.send('newPrice');
  assert.deepEqual([b.pub.market.price, b.s.turn.actionsLeft], [6, 1]);
  assert.deepEqual(b.pub.outcomes.at(-1).facts, { uid: null, kind: 'prezzo', n: 6, fresh: true });
});

test('TorOrso: indovinato, sbagliato e 7', async () => {
  for (const [die, side, coins, setteh, tesoro, how] of [
    [1, 'basso', [13, 13, 13], [3, 4, 2], 3, 'ok'], [6, 'alto', [13, 13, 13], [3, 4, 2], 3, 'ok'],
    [4, 'basso', [16, 16, 16], [3, 4, 2], 0, 'no'], [3, 'alto', [16, 16, 16], [3, 4, 2], 0, 'no'],
    [7, 'basso', [14, 14, 14], [2, 3, 1], 0, 'sette'], [7, 'alto', [14, 14, 14], [2, 3, 1], 0, 'sette'],
  ]) {
    const b = boss(die);
    await b.send('torOrso', { side });
    assert.deepEqual([caps(b, 'coins'), caps(b, 'setteh'), b.s.market.tesoro, b.s.turn.actionsLeft], [coins, setteh, tesoro, 1], `${side}, ${die}`);
    assert.equal(b.pub.outcomes.at(-1).facts.how, how);
  }
});

test('TorOrso: la Bustarella cambia l\'esito, chi non può pagare vende o fallisce, il 7 non tocca i Setteh™+', async () => {
  const b = boss(3);
  b.change(s => { b.give(s, 'T1', 'bustarella'); Object.assign(s.players.T2, { coins: 0, setteh: 1 }); Object.assign(s.players.T3, { coins: 0, setteh: 0 }); });
  await b.send('torOrso', { side: 'basso' });
  const c = structuredClone(b.s);
  b.uid = 'T1';
  await b.send('play', { card: P(b).T1.hand[0], delta: 1 });
  assert.equal(P(b).T1.coins, 16);
  b.s = c;
  await b.send('windowPass');
  assert.deepEqual([P(b).T2.setteh, P(b).T2.coins, P(b).T3.bankrupt], [0, 1, true]);
  const d = boss(7);
  d.change(s => { Object.assign(s.players.T1, { setteh: 2, plus: 2 }); });
  await d.send('torOrso', { side: 'alto' });
  assert.equal(P(d).T1.setteh, 2);
});

test('i nuovi poteri: solo del S.U.P.e.R. Mercato e solo se accesi', async () => {
  const b = boss(1);
  await assert.rejects(async () => b.send('torOrso', { side: 'boh' }), /basso o alto/);
  b.change(s => { s.powers = false; });
  await assert.rejects(async () => b.send('newPrice'), /non è attivo/);
  b.change(s => { s.powers = true; b.turnTo(s, 'T1'); });
  b.uid = 'T1';
  await assert.rejects(async () => b.send('torOrso', { side: 'alto' }), /Solo il S\.U\.P/);
});

test('Pubblicizzare e Bolla: la spesa si vede prima del guadagno, le Nuove Tasse dopo', async () => {
  const b = table();
  const n = b.pub.flow?.n ?? 0;
  await play(b, 'pubblicizzare');
  assert.deepEqual(b.pub.flow, { n: n + 1, first: { T1: 1 }, last: {} });
  assert.equal(P(b).T1.coins, 15); // −1 e poi +2
  const giver = b.pub.seats.filter(u => u !== 'T1' && b.pub.players[u].role === 'cap');
  assert.deepEqual(b.pub.given.list, giver.map(from => ({ from, to: 'T1', coins: 1 }))); // ognuno spinge la sua moneta
  const c = table({}, { law: 'nuovetasse' });
  await play(c, 'bolla'); // prezzo 3: 3 Setteh™ a 5 monete
  assert.deepEqual([c.pub.flow.first, c.pub.flow.last, P(c).T1.coins], [{ T1: 4 }, { T1: 1 }, 24]);
});

test('ogni carta Mercato girata è annunciata: la prima, le leggi e i Membri', () => {
  let s = E.createGame('a', 'Anna', 'X', 'barone-m');
  const ctx = { now: () => 1000, rand: n => n - 1 };
  s = E.apply(s, 'b', 'join', { name: 'Bruno' }, ctx);
  s = E.apply(s, 'a', 'start', {}, ctx);
  const shown = x => E.projectPublic(x).market.shown;
  assert.deepEqual(shown(s), [{ n: 1, key: E.projectPublic(s).market.active }]);
  const b = table();
  const n = b.pub.market.shown.at(-1)?.n ?? 0;
  b.add('massetteria'); b.add('moda');
  assert.deepEqual(b.pub.market.shown.slice(-2), [{ n: n + 1, key: 'massetteria' }, { n: n + 2, key: 'moda' }]);
});
