// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Riscrive music/elenco.json con le canzoni che trova nelle cartelle. Parte da solo con `npm start` e `npm test`;
// serve solo dove il gioco non può guardare le cartelle da sé, per esempio aprendolo da IntelliJ.
import { readdir, writeFile } from 'node:fs/promises';

const music = new URL('../music/', import.meta.url);
const files = (await Promise.all(['menu', 'partita', 'ringraziamenti'].map(async d => (await readdir(new URL(`${d}/`, music)).catch(() => [])).map(f => `${d}/${f}`))))
  .flat().filter(f => /\.(mp3|mpeg|mpga|m4a|ogg|wav)$/i.test(f)).sort();
await writeFile(new URL('elenco.json', music), `${JSON.stringify(files, null, 1)}\n`);
console.log(`Canzoni trovate: ${files.length}`);
