// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// I bot: finiscono le partite, non barano, si mescolano alle persone e lasciano chiudere la partita.
import test from 'node:test';
import assert from 'node:assert';
import { createGame, apply, withCtx, projectPublic, projectPrivate, GameError } from '../gioco/motore/engine.js';
import { Bots } from '../gioco/bot/players.js';
import { Brain } from '../gioco/bot/brain.js';
import { CHARACTERS, characterOf } from '../gioco/bot/characters.js';
import { ROSTER, FIGURES } from '../gioco/personaggi/roster.js';
import { Host, createGame as openTable } from '../gioco/rete/host.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('ogni personaggio ha un carattere, e sono tutti diversi', () => {
  assert.deepEqual(Object.keys(CHARACTERS).sort(), Object.keys(ROSTER).sort());
  assert.equal(new Set(Object.values(CHARACTERS).map(c => c.name)).size, 7);
  for (const f of FIGURES) assert.ok(characterOf(f).text);
});

test('le partite tra bot finiscono sempre, da 2 a 7 giocatori', () => {
  for (let n = 2; n <= 7; n++) for (let g = 0; g < 25; g++) {
    const rand = rng(g * 101 + n);
    const ctx = { now: () => 1e6, rand: k => Math.floor(rand() * k) };
    let s = withCtx(ctx, () => createGame('h', 'H', 'AAAAA', FIGURES[g % 14]));
    s.players.h.bot = true;
    for (let i = 1; i < n; i++) apply(s, 'h', 'addBot', {}, ctx);
    apply(s, 'h', 'start', {}, ctx);
    const bots = new Bots();
    let moves = 0;
    while (s.status === 'playing' && moves++ < 4000) {
      assert.ok(bots.step(s, (uid, type, params) => {
        const c = structuredClone(s);
        apply(c, uid, type, params, ctx);
        bots.watch(s, c, uid);
        s = c;
      }, rand) || !s.pending, 'un bot non risponde');
    }
    assert.equal(s.status, 'finished', `${n} giocatori, partita ${g}`);
  }
});

test('non barano: a parità di ciò che vedono, le carte nascoste non cambiano la mossa', () => {
  const ctx = { now: () => 1e6, rand: k => k - 1 };
  const s = withCtx(ctx, () => createGame('h', 'H', 'AAAAA', 'barone-m'));
  apply(s, 'h', 'addBot', { figure: 'cambiale-f' }, ctx);
  apply(s, 'h', 'addBot', { figure: 'bonus-m' }, ctx);
  apply(s, 'h', 'start', {}, ctx);
  const uid = 'bot-cambiale-f';
  const decide = st => {
    const b = new Brain(uid, characterOf('cambiale-f'), projectPublic(st), projectPrivate(st, uid), { wrongs: {}, dealt: 0 }, () => .5);
    return JSON.stringify(b.turn());
  };
  const other = structuredClone(s);
  other.actionDeck.reverse();
  other.market.deck.reverse();
  [other.players.h.hand, other.actionDeck] = [other.actionDeck.slice(0, 3), [...other.players.h.hand, ...other.actionDeck.slice(3)]];
  assert.equal(decide(s), decide(other));
});

test('li aggiunge solo chi ospita, con personaggi liberi e fino a 7 posti', () => {
  const s = createGame('h', 'H', 'AAAAA', 'barone-m');
  apply(s, 'u', 'join', { name: 'U', figure: 'bonus-m' });
  assert.throws(() => apply(s, 'u', 'addBot'), GameError);
  assert.throws(() => apply(s, 'h', 'addBot', { figure: 'bonus-m' }), GameError);
  for (let i = 0; i < 5; i++) apply(s, 'h', 'addBot');
  assert.throws(() => apply(s, 'h', 'addBot'), GameError);
  assert.equal(new Set(s.seats.map(u => s.players[u].figure)).size, 7);
  assert.equal(new Set(s.seats.map(u => s.players[u].figure.split('-')[0])).size, 7, 'caratteri tutti diversi');
  apply(s, 'bot-' + s.players[s.seats[2]].figure, 'leave');
  assert.equal(s.seats.length, 6);
});

test('fuori turno annunciano la carta rapida e poi la giocano; se chi è di turno compra, aspettano', () => {
  const s = createGame('h', 'H', 'AAAAA', 'barone-m');
  for (const figure of ['dividendo-m', 'dividendo-f']) apply(s, 'h', 'addBot', { figure }); // fissi: con l'indole più sbadata a volte la carta resta in mano
  apply(s, 'h', 'start');
  const bot = s.seats[1];
  Object.assign(s, { queue: [], pending: null });
  s.turn = { uid: 'h', actionsLeft: 3, declared: true };
  for (const u of s.seats.slice(1)) s.players[u].hand = [];
  s.cards.X = 'difesa';
  Object.assign(s.players[bot], { hand: ['X'], coins: 9 });
  s.players[bot].front.querela = { by: 'h' };
  s.players[bot].frontCards.querela = 'Y'; s.cards.Y = 'querela';
  const bots = new Bots();
  const step = () => bots.step(s, (uid, type, params) => { did.push(type); apply(s, uid, type, params); });
  const did = [];
  assert.equal(step(), false);
  s.turn.declared = false;
  assert.equal(step(), true);
  assert.equal(s.pending.type, 'quick');
  step();
  assert.deepEqual(did, ['quick', 'play']);
  assert.equal(s.players[bot].front.querela, null);
});

test('l\'arbitro li fa muovere con calma e non passa mai a un bot', async t => {
  const db = new Map();
  let seq = 0;
  const net = {
    uid: 'host', time: 1e6, now: () => net.time, stamp: () => net.time, get: async p => db.get(p) ?? null, onAdd: () => () => {}, newId: () => `id${++seq}`,
    async update(patch) { for (const [k, v] of Object.entries(patch)) v === null ? db.delete(k) : db.set(k, v); },
  };
  const code = await openTable(net, 'Anna', 'barone-m', 2);
  const host = new Host(net, code);
  await host.start();
  clearInterval(host.timer);
  t.after(() => host.stop());
  assert.equal(host.alone, true);
  host.local('start', {});
  for (let i = 0; i < 400 && !(host.s.turn.uid?.startsWith('bot-') && !host.s.pending); i++) {
    net.time += 5000;
    if (host.s.turn.uid === 'host' && !host.s.pending) {
      const left = projectPrivate(host.s, 'host').futureLeft; // con "Il 7 è il Futuro" prima di passare si deve fare l'offerta
      if (left) host.local('trade', { target: left, dir: 'buy', price: 2 }); else host.local('pass', {});
    }
    else if (host.s.pending?.type === 'draw') host.local('draw', {});
    else if (host.s.pending?.uid === 'host') host.local(host.s.pending.type === 'trade' ? 'respond' : 'choose', { accept: false, option: 'skip' });
    else host.tick();
  }
  const before = host.s;
  host.bots.at = net.time + 1000;
  host.tick();
  assert.equal(host.s, before, 'ha mosso troppo presto');
  net.time += 1000;
  host.tick();
  assert.notEqual(host.s, before, 'non ha mosso');
  assert.throws(() => apply(structuredClone(host.s), 'host', 'leave', { heir: host.s.seats[1] }), GameError);

  // Con un'altra persona al tavolo, se chi ospita esce l'arbitro passa a lei e i bot continuano.
  const second = await openTable(net, 'Anna', 'barone-m', 2);
  const h2 = new Host(net, second);
  await h2.start();
  t.after(() => h2.stop());
  h2.receive('x', { uid: 'ospite', name: 'Ugo', type: 'join', params: '{}', at: net.time });
  assert.equal(h2.alone, false);
  h2.local('start', {});
  await h2.handOver();
  assert.equal(db.get(`games/${second}/host`), 'ospite');
  const h3 = new Host({ ...net, uid: 'ospite' }, second);
  await h3.start();
  t.after(() => h3.stop());
  const seen = h3.s;
  for (let i = 0; i < 20 && h3.s === seen; i++) { net.time += 11_000; h3.tick(); }
  assert.notEqual(h3.s, seen, 'i bot si sono fermati');
});
