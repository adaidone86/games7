// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Le carte da scoprire: cosa conta e quando vengono salvate.
import test from 'node:test';
import assert from 'node:assert';
import { ACTION_CARDS, MARKET_CARDS } from '../gioco/motore/cards.js';
import { FIGURES, VIPS } from '../gioco/personaggi/roster.js';

import { discover, forgetFound, foundIn, isFound, loadFound } from '../gioco/giocatore/scoperte.js';

const table = (me = {}, more = {}) => ({
  status: 'playing', seats: ['anna', 'bot'], ground: [], market: { active: null },
  players: { anna: { figure: 'barone-f', front: {}, ...me }, bot: { figure: 'bonus-m', front: {} } }, ...more,
});

test('si scopre ciò che si gioca, la legge in vigore e il proprio personaggio', () => {
  const pub = table({}, { ground: [{ id: 'x', uid: 'anna', key: 'capro' }, { id: 'y', uid: 'bot', key: 'startup' }], market: { active: 'moda' } });
  assert.deepEqual(foundIn(pub, 'anna'), ['a_capro', 'm_moda', 'p_barone-f']);
  assert.deepEqual(foundIn(table({ chief: true }), 'anna'), ['a_capo', 'p_barone-f']);
  const lodge = table(); lodge.players.bot.front.massetteria = { coins: 0, left: 5 };
  assert.ok(foundIn(lodge, 'anna').includes('m_massetteria'));
  assert.deepEqual(foundIn({ ...pub, status: 'lobby' }, 'anna'), [], 'in sala d’attesa niente');
});

test('la partita finisce vincendo o perdendo, non andandosene', () => {
  assert.ok(foundIn(table({}, { status: 'finished' }), 'anna').includes('f_barone-f'));
  assert.ok(foundIn(table({ broke: true }), 'anna').includes('f_barone-f'));
  assert.deepEqual(foundIn(table({ left: true }, { status: 'finished' }), 'anna'), []);
  assert.deepEqual(foundIn(table({ figure: VIPS[0] }, { status: 'finished' }), 'anna'), [], 'giocare da riservato non le scopre');
});

test('le riservate si scoprono con tutti i personaggi', () => {
  const found = Object.fromEntries(FIGURES.map(id => [`f_${id}`, true]));
  assert.ok(isFound('figure', VIPS[0], found));
  delete found['f_startup-f'];
  assert.ok(!isFound('figure', VIPS[1], found));
});

test('ogni voce possibile è accettata dalle regole del database', () => {
  const ids = [...ACTION_CARDS.map(c => `a_${c.key}`), ...MARKET_CARDS.map(c => `m_${c.key}`), ...FIGURES.flatMap(f => [`p_${f}`, `f_${f}`])];
  for (const id of ids) assert.match(id, /^[ampf]_[a-z-]{2,20}$/);
});

test('vale solo ciò che il database ha confermato, e si scrive una volta sola', async () => {
  const wait = () => new Promise(r => setTimeout(r));
  const db = {}; let writes = 0; let works = false;
  const net = { uid: 'anna', get: async () => ({ ...db }),
    update: async p => { writes++; if (!works) throw new Error('no'); for (const [k, v] of Object.entries(p)) db[k.split('/')[2]] = v; } };
  console.warn = () => {};
  discover(table(), 'anna');
  assert.equal(writes, 0, 'prima dell’accesso, o senza rete, non si scopre nulla');
  await loadFound(net);
  discover(table(), 'anna');
  assert.ok(!isFound('figure', 'barone-f'), 'non prima della conferma');
  await wait();
  assert.ok(!isFound('figure', 'barone-f'), 'rifiutata: resta coperta');
  works = true;
  await loadFound(net);
  discover(table(), 'anna'); discover(table(), 'anna');
  await wait();
  assert.ok(isFound('figure', 'barone-f'));
  assert.deepEqual(db, { 'p_barone-f': true });
  discover(table(), 'anna');
  assert.equal(writes, 2);
  forgetFound();
  assert.ok(!isFound('figure', 'barone-f'));
});
