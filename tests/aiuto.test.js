// Aiuto: in ogni situazione preparabile dal banco di prova c'è un suggerimento, e ogni carta ha una spiegazione.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TestBench } from '../gioco/admin/testbench.js';
import { ACTION_CARDS, MARKET_CARDS } from '../gioco/motore/cards.js';
import { suggest, taxesDue, TOPICS, whyNot } from '../gioco/aiuto/testi.js';

const bench = () => new TestBench('Anna', { now: () => Date.now(), onChange() {} });
const see = (b, uid = b.uid) => { const old = b.uid; b.uid = uid; const c = { pub: b.pub, priv: b.priv, uid }; b.uid = old; return c; };
const topic = sel => TOPICS.find(t => t[0].startsWith(sel));
const clean = (text, what) => { assert.ok(text, what); assert.doesNotMatch(text, /undefined|\bnull\b|NaN|\[object/, what); };

test('un suggerimento per ogni carta preparata, da ogni posto', () => {
  const b = bench();
  for (const { key } of [...ACTION_CARDS, ...MARKET_CARDS]) {
    b.prepare(key);
    for (const uid of b.s.seats) {
      const c = see(b, uid);
      clean(suggest(c), `${key} ${uid}`);
      for (const h of c.priv.hand) clean(topic('#hand')[2](c, { dataset: { key: h.key } }), `${key} in mano`);
      for (const u of b.s.seats) clean(topic('.prow')[2](c, { dataset: { uid: u } }), `${key} giocatore`);
    }
  }
});

test('ogni spiegazione si può leggere', () => {
  const c = see(bench());
  for (const [selector, title, text] of TOPICS) {
    const el = { disabled: true, dataset: { key: 'querela', uid: 'T2' } };
    clean(typeof title === 'function' ? title(c, el) : title, selector);
    clean(text(c, el), selector);
  }
});

test('i suggerimenti seguono la situazione', () => {
  const b = bench();
  const set = o => b.change(s => { Object.assign(s.players.T1, o.p); Object.assign(s.market, o.m); if (o.giro) s.giro = o.giro; });
  set({ p: { setteh: 6, coins: 10 } }); assert.match(suggest(see(b)), /Ti manca un 7/);
  set({ p: { setteh: 7 } }); assert.match(suggest(see(b)), /7 Setteh™/);
  set({ p: { setteh: 9 } }); assert.match(suggest(see(b)), /vendine 2/);
  set({ p: { setteh: 3, coins: 2 } }); assert.match(suggest(see(b)), /pagherai 3 monete/);
  set({ p: { setteh: 3, coins: 20 }, m: { basePrice: 7 } }); assert.match(suggest(see(b)), /prezzo è alto/);
  set({ m: { basePrice: 2 } }); assert.match(suggest(see(b)), /prezzo è basso/);
  assert.equal(taxesDue(see(b)), 3);
  set({ giro: 6 }); assert.equal(taxesDue(see(b)), 6, 'dal settimo giro raddoppiano');
  set({ giro: 13 }); assert.match(suggest(see(b)), /Assessment/);
  assert.match(suggest(see(b, 'T2')), /Gioca Anna/);
});

test('dice perché una carta non si può giocare', () => {
  const b = bench();
  b.prepare('querela');
  assert.equal(whyNot(see(b), 'querela'), '');
  b.change(s => { s.players.T1.coins = 1; });
  assert.match(whyNot(see(b), 'querela'), /2 monete/);
  assert.match(whyNot(see(b), 'difesa'), /Querela o una Denuncia/);
  assert.match(whyNot(see(b), 'bustarella'), /tiro di dado/);
  assert.match(whyNot(see(b, 'T2'), 'dividendi'), /tuo turno/);
});
