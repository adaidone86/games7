// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Chat: a chi arrivano i messaggi, e che non ne resti traccia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chat, LIFE } from '../gioco/rete/chat.js';

function world() {
  const db = new Map(), listeners = [], clock = { t: 10_000 };
  let seq = 0;
  const user = uid => ({
    uid, now: () => clock.t, stamp: () => clock.t, newId: () => `m${++seq}`,
    onAdd(path, cb) { const l = { path, cb }; listeners.push(l); for (const [k, v] of [...db]) if (k.startsWith(`${path}/`)) cb(k.split('/').pop(), v); return () => listeners.splice(listeners.indexOf(l), 1); },
    async update(patch) {
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) { db.delete(k); continue; }
        db.set(k, v);
        for (const l of [...listeners]) if (k.startsWith(`${l.path}/`)) l.cb(k.split('/').pop(), v);
      }
    },
  });
  const heard = {};
  const join = uid => new Chat(user(uid), 'ABCDE', m => (heard[uid] ??= []).push(`${m.from}${m.priv ? ' (privato)' : ''}: ${m.text}`));
  return { db, clock, heard, join };
}

test('pubblico a tutti, privato a uno solo, e nel database non resta nulla', async () => {
  const w = world();
  const anna = w.join('anna');
  w.join('bruno'); w.join('carla');
  await anna.send('  ciao   a tutti ', ['bruno', 'carla'], false);
  w.clock.t += 1000;
  await anna.send('attento a Carla', ['bruno'], true);
  assert.deepEqual(w.heard, { bruno: ['anna: ciao a tutti', 'anna (privato): attento a Carla'], carla: ['anna: ciao a tutti'] });
  assert.equal(w.db.size, 0);
});

test('chi non lo ritira in tempo non lo vede più', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = world();
  const anna = w.join('anna');
  await anna.send('ci sei?', ['bruno'], true);
  assert.equal(w.db.size, 1);
  w.clock.t += LIFE;
  w.join('bruno');
  assert.deepEqual([w.heard.bruno, w.db.size], [undefined, 0]);
  await anna.send('allora?', ['carla'], true);
  t.mock.timers.tick(LIFE);
  assert.equal(w.db.size, 0, 'lo cancella chi lo ha scritto');
});

test('niente messaggi vuoti né a raffica', async () => {
  const w = world();
  const anna = w.join('anna');
  assert.equal(await anna.send('   ', ['bruno'], false), null);
  await anna.send('uno', ['bruno'], false);
  await assert.rejects(anna.send('due', ['bruno'], false), /un messaggio alla volta/);
});
