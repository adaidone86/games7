// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Inviti: rifiuto, arrivo in sala, silenzio e scadenza.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARRIVAL, Invites, LIFE, dropCall, refuseCall, watchCalls } from '../gioco/rete/inviti.js';

// Due utenti sullo stesso database in memoria.
function world() {
  const db = {}, listeners = new Set(), clock = { t: 1000 };
  const read = path => path.split('/').reduce((o, k) => o?.[k] ?? null, db);
  const user = uid => ({
    uid, name: uid, now: () => clock.t, stamp: () => clock.t,
    on(path, cb) { const l = () => cb(structuredClone(read(path))); listeners.add(l); l(); return () => listeners.delete(l); },
    async update(patch) {
      for (const [path, v] of Object.entries(patch)) {
        const parts = path.split('/'), last = parts.pop();
        const at = parts.reduce((o, k) => (o[k] ??= {}), db);
        if (v === null) delete at[last]; else at[last] = v;
      }
      [...listeners].forEach(l => l());
    },
  });
  return { user, read, clock };
}

test('chi rifiuta lo fa sapere, e l\'invito sparisce', async () => {
  const w = world(), ended = [];
  const anna = new Invites(w.user('anna'), (why, i) => ended.push([why, i.name]));
  const bruno = w.user('bruno');
  let calls = [];
  const stop = watchCalls(bruno, l => { calls = l; });
  await anna.send('bruno', 'Bruno', 'ABCDE');
  assert.deepEqual(calls.map(c => [c.from, c.code]), [['anna', 'ABCDE']]);
  await refuseCall(bruno, calls[0]);
  assert.deepEqual(ended, [['refused', 'Bruno']]);
  assert.deepEqual([calls.length, anna.pending.size, w.read('invites/bruno/anna')], [0, 0, null]);
  stop();
});

test('chi non è collegato si scopre subito, chi sta giocando anche', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world(), ended = [];
  const anna = new Invites(w.user('anna'), why => ended.push(why));
  await anna.send('bruno', 'Bruno', 'ABCDE');
  t.mock.timers.tick(ARRIVAL);
  assert.deepEqual(ended, ['away']);
  assert.equal(w.read('invites/bruno/anna'), null);

  const bruno = w.user('bruno');
  let calls = [];
  const stop = watchCalls(bruno, l => { calls = l; });
  await anna.send('bruno', 'Bruno', 'ABCDE');
  t.mock.timers.tick(ARRIVAL * 2);
  assert.equal(anna.pending.size, 1, 'arrivato: si aspetta la risposta');
  await refuseCall(bruno, calls[0], 'busy');
  assert.deepEqual(ended, ['away', 'busy']);
  stop();
});

test('chi accetta arriva in sala una volta sola', async () => {
  const w = world();
  const anna = new Invites(w.user('anna'), () => assert.fail('nessun rifiuto'));
  await anna.send('bruno', 'Bruno', 'ABCDE');
  assert.deepEqual(anna.arrived(['anna']), []);
  await dropCall(w.user('bruno'), { from: 'anna' });
  assert.deepEqual(anna.arrived(['anna', 'bruno']).map(i => i.to), ['bruno']);
  assert.deepEqual(anna.arrived(['anna', 'bruno']), []);
});

test('lasciando la sala gli inviti si ritirano, e quelli vecchi non si vedono', async () => {
  const w = world();
  const anna = new Invites(w.user('anna'), () => {});
  let calls = [];
  const stop = watchCalls(w.user('bruno'), l => { calls = l; });
  await anna.send('bruno', 'Bruno', 'ABCDE');
  anna.keep('ABCDE');
  assert.equal(calls.length, 1);
  anna.keep(null);
  assert.equal(calls.length, 0);
  await anna.send('bruno', 'Bruno', 'ABCDE');
  stop();
  w.clock.t += LIFE;
  const again = watchCalls(w.user('bruno'), l => { calls = l; });
  assert.equal(calls.length, 0);
  assert.equal(w.read('invites/bruno/anna'), null, 'l\'invito scaduto si cancella');
  again();
  anna.keep(null);
});
