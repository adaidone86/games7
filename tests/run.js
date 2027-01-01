// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Lancia tutti i test in parallelo: le simulazioni sono divise per numero di giocatori.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const file = name => fileURLToPath(new URL(name, import.meta.url));
const jobs = [['arbitro', 'host.test.js', {}], ['regole di accesso', 'rules.test.js', {}], ['inviti', 'inviti.test.js', {}], ['chat', 'chat.test.js', {}], ['banco di prova', 'bench.test.js', {}], ['regolamento', 'rulebook.test.js', {}], ['tutorial', 'tutorial.test.js', {}], ['aiuto', 'aiuto.test.js', {}], ['statistiche', 'stats.test.js', {}], ['bot', 'bots.test.js', {}], ['carte scoperte', 'scoperte.test.js', {}],
  ...[2, 3, 4, 5, 6, 7].map(n => [`${n} giocatori`, 'engine.test.js', { PLAYERS: String(n) }])];

const run = ([label, name, env]) => new Promise(resolve => {
  const p = spawn(process.execPath, [file(name)], { env: { ...process.env, ...env } });
  let out = '';
  p.stdout.on('data', d => (out += d));
  p.stderr.on('data', d => (out += d));
  p.on('close', exit => {
    console.log(`${exit ? 'FALLITO' : 'ok     '} ${label}: ${out.match(/^# pass (\d+)/m)?.[1] ?? 0} test passati`);
    if (exit) console.log(out);
    resolve(exit);
  });
});
process.exitCode = (await Promise.all(jobs.map(run))).some(Boolean) ? 1 : 0;
