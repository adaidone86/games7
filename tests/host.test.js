// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Chi ospita la partita: riservatezza delle mani, mosse rifiutate, ripresa dopo la chiusura.
import test from 'node:test';
import assert from 'node:assert';
import { Host, createGame, COMMAND_TTL } from '../gioco/rete/host.js';

// Database in memoria con la stessa interfaccia di gioco/rete/net.js (solo ciò che serve a Host).
function memoryNet() {
  const db = new Map();
  let seq = 0;
  const net = {
    uid: 'host', time: 1_000_000, db,
    now: () => net.time,
    stamp: () => net.time,
    get: async path => db.get(path) ?? null,
    onAdd: () => () => {},
    newId: () => `id${++seq}`,
    async update(patch) { for (const [k, v] of Object.entries(patch)) v === null ? db.delete(k) : db.set(k, v); },
  };
  return net;
}

async function table(players = 3) {
  const net = memoryNet();
  const code = await createGame(net, '  Anna   Rossi ');
  const base = `games/${code}`;
  const host = new Host(net, code);
  await host.start();
  let n = 0;
  const send = (uid, type, params = {}, at = net.time) => {
    const id = `c${++n}`;
    host.receive(id, { uid, name: params.name ?? uid, type, params: JSON.stringify(params), at });
    return net.db.get(`${base}/replies/${uid}/${id}`);
  };
  for (let i = 1; i < players; i++) assert.deepEqual(send(`u${i}`, 'join', { name: `P${i}` }), { ok: true });
  return { net, code, base, host, send, pub: () => JSON.parse(net.db.get(`${base}/pub`)) };
}

test('la vista pubblica non contiene mani né mazzi', async t => {
  const g = await table();
  t.after(() => g.host.stop());
  g.host.local('start', {});
  const raw = g.net.db.get(`${g.base}/pub`);
  assert.equal(g.pub().players.host.name, 'Anna Rossi');
  assert.equal(g.pub().players.u1.handCount, 3);
  assert.ok(!/"(hand|cards|deck|actionDeck|priv|queue)"/.test(raw));
  const ids = uid => JSON.parse(g.net.db.get(`${g.base}/hands/${uid}`)).hand.map(c => c.id);
  for (const id of [...ids('u1'), ...ids('u2')]) assert.ok(!raw.includes(`"${id}"`));
  assert.equal(new Set([...ids('host'), ...ids('u1'), ...ids('u2')]).size, 9);
});

test('solo chi ospita avvia la partita e i comandi strani vengono respinti', async t => {
  const g = await table();
  t.after(() => g.host.stop());
  assert.match(g.send('u1', 'start').error, /Solo chi ha creato/);
  g.host.local('start', {});
  assert.ok(g.send('u1', 'constructor').error);
  assert.ok(g.send('intruso', 'pass').error);
  assert.ok(g.send('intruso', 'join', { name: 'X' }).error);
});

test('una mossa rifiutata non consuma azioni', async t => {
  const g = await table();
  t.after(() => g.host.stop());
  g.host.local('start', {});
  const s = g.host.s;
  Object.assign(s, { pending: null, queue: [], turn: { uid: 'u1', actionsLeft: 2 } });
  s.market.active = null;
  const before = JSON.stringify(s);
  assert.match(g.send('u1', 'trade', { target: 'u2', dir: 'buy', qty: 1, price: 500 }).error, /Non hai abbastanza monete/);
  assert.equal(JSON.stringify(g.host.s), before);
});

test('una mossa vecchia viene scartata', async t => {
  const g = await table();
  t.after(() => g.host.stop());
  assert.match(g.send('u9', 'join', { name: 'Tardi' }, g.net.time - COMMAND_TTL - 1).error, /troppo tardi/);
  assert.equal(g.pub().seats.length, 3);
});

test('chi esce dalla sala perde la mano pubblicata', async t => {
  const g = await table();
  t.after(() => g.host.stop());
  g.send('u2', 'leave');
  assert.ok(!g.net.db.has(`${g.base}/hands/u2`));
  assert.deepEqual(g.pub().seats, ['host', 'u1']);
});

test('il nome è quello dell\'account, non quello scritto nella mossa', async t => {
  const g = await table();
  t.after(() => g.host.stop());
  g.host.receive('x', { uid: 'u8', name: 'Vero', type: 'join', params: '{"name":"Finto"}', at: g.net.time });
  assert.equal(g.pub().players.u8.name, 'Vero');
});

test('riassunto per l\'amministratore', async t => {
  const g = await table();
  t.after(() => g.host.stop());
  g.send('u2', 'leave');
  g.host.local('start', {});
  assert.ok(![...g.net.db.keys()].some(k => k.startsWith('log/')), 'le attività non si registrano più');
  const info = JSON.parse(g.net.db.get(`tables/${g.code}`).info);
  assert.deepEqual([info.status, info.seats], ['playing', ['host', 'u1']]);
});

test('chi ospita toglie un giocatore dalla sala', async t => {
  const g = await table();
  t.after(() => g.host.stop());
  g.host.remove('u1');
  assert.deepEqual(g.pub().seats, ['host', 'u2']);
});

test('chi ospita chiude e riapre: la partita riprende identica', async t => {
  const g = await table();
  g.host.local('start', {});
  g.host.stop();
  const again = new Host(g.net, g.code);
  await again.start();
  t.after(() => again.stop());
  assert.deepEqual(again.s, JSON.parse(JSON.stringify(g.host.s)));
});

test('chi ospita lascia la partita: l\'arbitro passa a chi è in linea', async t => {
  const g = await table();
  g.host.local('start', {});
  await g.host.handOver({ u2: { c: true } });
  assert.equal(g.net.db.get(`${g.base}/host`), 'u2');
  assert.equal(g.pub().hostUid, 'u2');
  assert.ok(g.pub().players.host.left && g.pub().players.host.bankrupt);
  assert.equal(g.pub().status, 'playing');
  g.net.uid = 'u2';
  const next = new Host(g.net, g.code);
  await next.start(true);
  t.after(() => next.stop());
  assert.equal(g.net.db.get(`tables/${g.code}`).host, 'u2');
  assert.throws(() => next.apply('host', 'join', { name: 'x' }), /non puoi rientrare/);
  next.publish(next.apply('u1', 'leave', {}));
  assert.deepEqual([g.pub().status, g.pub().winner], ['finished', 'u2']);
});

test('se il passaggio dell\'arbitro non riesce, chi ospita resta in partita', async t => {
  const g = await table();
  g.host.local('start', {});
  const { update } = g.net;
  g.net.update = async () => { throw new Error('rifiutato'); };
  await assert.rejects(g.host.handOver(), /rifiutato/);
  g.net.update = update;
  t.after(() => g.host.stop());
  assert.ok(!g.host.s.players.host.left);
});

test('la versione nel footer è quella di package.json e ha le sue note', async () => {
  const { readFile } = await import('node:fs/promises');
  const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
  const { version } = JSON.parse(await read('package.json'));
  assert.match(await read('index.html'), new RegExp(`id="version">${version.replaceAll('.', '\\.')}<`));
  assert.ok(await read(`version/${version}`));
  // le frecce del popup sfogliano l'elenco: deve contenere tutte le versioni, in ordine
  const { readdir } = await import('node:fs/promises');
  const files = (await readdir(new URL('../version/', import.meta.url))).filter(f => f !== 'elenco.json');
  const list = JSON.parse(await read('version/elenco.json'));
  assert.deepEqual(list, files.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })));
  assert.equal(list.at(-1), version);
});

test('la web app si apre a tutto schermo e in orizzontale, e le sue icone esistono', async () => {
  const { readFile } = await import('node:fs/promises');
  const root = new URL('../', import.meta.url);
  const app = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
  assert.deepEqual([app.display, app.orientation], ['fullscreen', 'landscape']);
  const { display, ...pc } = JSON.parse(await readFile(new URL('manifest-pc.json', root), 'utf8'));
  assert.equal(display, 'standalone');
  for (const k in pc) assert.deepEqual(pc[k], app[k], `manifest-pc.json: ${k}`);
  for (const i of app.icons) {
    const png = await readFile(new URL(i.src, root));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes, i.src);
  }
});

test('ogni file del gioco è legato alla versione, così i browser non usano copie vecchie', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const root = new URL('../', import.meta.url);
  const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
  const html = await readFile(new URL('index.html', root), 'utf8');
  const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  const files = (await readdir(new URL('gioco/', root), { recursive: true })).map(f => `gioco/${f.replaceAll('\\', '/')}`);
  const modules = ['./config.js', ...files.filter(f => f.endsWith('.js') && f !== 'gioco/app.js').map(f => `./${f}`)];
  assert.deepEqual(imports, Object.fromEntries(modules.map(m => [m, `${m}?v=${version}`])));
  assert.ok(html.includes(`src="gioco/app.js?v=${version}"`));
  for (const css of files.filter(f => f.endsWith('.css'))) assert.ok(html.includes(`href="${css}?v=${version}"`), css);
});

test('il gioco parte solo dal sito ufficiale e in locale', async () => {
  const { isHome, HOME } = await import('../gioco/rete/sede.js');
  for (const host of [new URL(HOME).hostname, 'localhost', '127.0.0.1']) assert.ok(isHome(host), host);
  for (const host of ['altro.github.io', 'adaidone86.github.io.altro.com', 'xadaidone86.github.io', '']) assert.ok(!isHome(host), host);
  assert.ok(!isHome(new URL(HOME).hostname, true), 'nella cornice di un altro sito');
});

test('ogni file porta la nota di copyright', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const root = new URL('../', import.meta.url);
  const files = (await Promise.all(['gioco', 'tests'].map(async d => (await readdir(new URL(`${d}/`, root), { recursive: true })).map(f => `${d}/${f.replaceAll('\\', '/')}`)))).flat();
  for (const f of ['config.js', 'index.html', 'sw.js', ...files.filter(f => /\.(js|css)$/.test(f))]) {
    assert.match((await readFile(new URL(f, root), 'utf8')).slice(0, 200), /© 2026 Giuseppe e Antonino Daidone/, f);
  }
  assert.match(await readFile(new URL('testi/LICENSE', root), 'utf8'), /Tutti i diritti riservati/);
});

test('ogni Capitalista è di un solo giocatore e si cambia solo in sala', async () => {
  const E = await import('../gioco/motore/engine.js');
  const s = E.createGame('a', 'Anna', 'ABCDE', 'barone-m');
  E.apply(s, 'b', 'join', { name: 'Bruno', figure: 'barone-m' });
  E.apply(s, 'c', 'join', { name: 'Carla', figure: 'inventato' });
  const figures = () => Object.values(s.players).map(p => p.figure);
  assert.equal(new Set(figures()).size, 3);
  assert.throws(() => E.apply(s, 'b', 'figure', { figure: 'barone-m' }));
  assert.throws(() => E.apply(s, 'b', 'figure', { figure: 'inventato' }));
  E.apply(s, 'b', 'figure', { figure: 'bonus-f' });
  assert.equal(s.players.b.figure, 'bonus-f');
  E.apply(s, 'a', 'start', {});
  assert.throws(() => E.apply(s, 'b', 'figure', { figure: 'rendita-f' }));
});

test('tutti i Capitalisti si disegnano, con e senza carte', async () => {
  const { FIGURES } = await import('../gioco/personaggi/roster.js');
  const { figureSVG } = await import('../gioco/personaggi/cast.js');
  assert.equal(FIGURES.length, 14);
  for (const id of FIGURES) for (const cards of [0, 1, 7]) {
    const svg = figureSVG(id, cards);
    assert.ok(svg.startsWith('<svg') && !/NaN|undefined/.test(svg), `${id} con ${cards} carte`);
  }
});

test('gli umori seguono guadagni, perdite e bancarotta', async () => {
  const { reaction } = await import('../gioco/personaggi/moods.js');
  const p = (coins, setteh, more = {}) => ({ coins, setteh, front: {}, ...more });
  const from = p(10, 2);
  for (const [to, mood] of [
    [p(10, 2), null], [p(9, 2), null], [p(11, 2), null], [p(13, 2), 'joy'], [p(6, 3), 'joy'], [p(14, 1), 'joy'],
    [p(6, 2), 'anger'], [p(10, 1), 'anger'], [p(10, 2, { front: { querela: { by: 'x' } } }), 'anger'],
    [p(0, 0, { bankrupt: true }), 'ruin'], [p(0, 0, { bankrupt: true, left: true }), null], [p(0, 0, { left: true }), null],
  ]) assert.equal(reaction(from, to, 4), mood, JSON.stringify(to));
});

test('ogni personaggio ha le parti che servono alle animazioni', async () => {
  const { liveFigure } = await import('../gioco/personaggi/cast.js');
  const { FIGURES } = await import('../gioco/personaggi/roster.js');
  for (const id of FIGURES) for (const cards of [0, 3]) {
    const svg = liveFigure(id, cards);
    for (const part of ['body', 'head', 'arm-l', 'arm-r', 'brow-l', 'brow-r', 'steam', 'tears']) assert.ok(svg.includes(`class="p-${part}"`), `${id}: manca ${part}`);
    assert.equal(svg.split('<g').length, svg.split('</g>').length, id);
  }
});

test('i personaggi riservati: si scelgono, non capitano mai per caso', async () => {
  const { FIGURES, VIPS, freeFigure, nameOf, mottoOf } = await import('../gioco/personaggi/roster.js');
  const { liveFigure } = await import('../gioco/personaggi/cast.js');
  assert.equal(VIPS.length, 2);
  for (const id of VIPS) {
    assert.ok(nameOf(id) && mottoOf(id) && !FIGURES.includes(id));
    assert.equal(freeFigure([], id), id);
    assert.ok(FIGURES.includes(freeFigure([id], id)), 'se è preso ne tocca uno normale');
    for (const n of [0, 3]) {
      const svg = liveFigure(id, n);
      assert.ok(!/NaN|undefined/.test(svg));
      for (const part of ['body', 'head', 'arm-l', 'arm-r', 'brow-l', 'brow-r', 'steam', 'tears', 'grin', 'grim', 'mouth']) assert.ok(svg.includes(`class="p-${part}"`), `${id}: manca ${part}`);
      assert.equal(svg.split('<g').length, svg.split('</g>').length);
    }
  }
});

test('ogni personaggio ha la sua carta da guardare', async () => {
  const { readFile } = await import('node:fs/promises');
  const { FIGURES, VIPS } = await import('../gioco/personaggi/roster.js');
  for (const id of [...FIGURES, ...VIPS, 'retro']) assert.ok((await readFile(new URL(`../gioco/carte/personaggi/${id}.webp`, import.meta.url))).length > 1000, id);
});

test('al tavolo ognuno si muove con i suoi tempi', async () => {
  const { timing, MARKET } = await import('../gioco/personaggi/moods.js');
  const who = ['a', 'b', 'c', 'd', 'e', 'f', MARKET, 'tesoriere'];
  const read = u => timing(u).match(/^--clock:(-\d+)ms;--tempo:([\d.]+);--since:(-?\d+)ms$/).slice(1).map(Number);
  const [clocks, tempos] = [0, 1].map(i => who.map(u => read(u)[i]));
  assert.equal(new Set(tempos).size, who.length);
  assert.ok(tempos.every(t => t >= .8 && t <= 1.25));
  clocks.forEach((c, i) => clocks.slice(i + 1).forEach(d => assert.ok(Math.abs(c - d) > 500, `${c} e ${d} sono troppo vicini`)));
});

test('ogni carta ha il suo disegno', async () => {
  const { existsSync } = await import('node:fs');
  for (const f of ['retro-azione', 'retro-mercato', 'retro-mercato-mazzo']) assert.ok(existsSync(new URL(`../gioco/carte/originali2/${f}.webp`, import.meta.url)), `manca ${f}`);
  const { ACTION_CARDS, MARKET_CARDS } = await import('../gioco/motore/cards.js');
  for (const { key } of [...ACTION_CARDS, ...MARKET_CARDS]) for (const f of [`gioco/carte/${key}.webp`, `gioco/carte/originali/${key}.webp`, `gioco/carte/originali2/${key}.webp`, `gioco/carte/inchiostro/${key}.webp`]) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), `manca ${f}`);
});

test('il Mercato: lo fa uno dei tre, mai chi è già al tavolo', async () => {
  const E = await import('../gioco/motore/engine.js');
  const { KEEPERS } = await import('../gioco/personaggi/roster.js');
  const { marketHTML, followPrice } = await import('../gioco/tavolo/tycoon.js');
  const seen = figure => {
    const out = new Set();
    for (let i = 0; i < 120; i++) {
      const s = E.createGame('a', 'Anna', 'ABCDE', figure);
      E.apply(s, 'b', 'join', { name: 'Bruno', figure: 'bonus-m' });
      E.apply(s, 'a', 'start');
      out.add(E.projectPublic(s).market.keeper);
    }
    return [...out].sort();
  };
  assert.deepEqual(seen('barone-m'), [...KEEPERS].sort());
  assert.deepEqual(seen('vip2-m'), ['moneta', 'vip1-m']);
  assert.deepEqual(seen('vip1-m'), ['moneta', 'vip2-m']);

  const s = E.createGame('a', 'Anna', 'ABCDE', 'barone-m');
  E.apply(s, 'b', 'join', { name: 'Bruno', figure: 'bonus-m' });
  E.apply(s, 'a', 'start');
  const pub = E.projectPublic(s);
  followPrice(pub);
  for (const keeper of [...KEEPERS, undefined]) for (const superUid of [null, 'a']) for (const preview of [undefined, 'up', 'down', 'worried', 'turn']) {
    const html = marketHTML({ ...pub, superUid, market: { ...pub.market, keeper, price: 4 } }, preview);
    assert.ok(!/NaN|undefined/.test(html), `${keeper} ${preview}`);
    // con il S.U.P.e.R. Mercato il banco è vuoto: c'è solo il cartello con il nome di chi lo fa
    assert.equal(html.includes('class="p-head"'), !superUid);
    if (superUid) { assert.ok(html.includes('Torno subito') && html.includes('>Anna<')); continue; }
    for (const part of ['body', 'head', 'arm-l', 'arm-r', 'grin', 'grim', 'mouth', 'steam', 'tears']) assert.ok(html.includes(`class="p-${part}"`), `${keeper}: manca ${part}`);
  }
});

test('i messaggi della beta partono con i codici giusti, e se non partono lo dicono', async () => {
  const { mailReady, sendMail } = await import('../gioco/rete/posta.js');
  const config = { publicKey: 'pub', serviceId: 'ser', templateId: 'mod' };
  assert.equal(mailReady({ ...config, serviceId: '' }), false);
  await assert.rejects(sendMail({}, { config: {} }), /non è ancora attivo/);
  const warn = console.warn; console.warn = () => {};
  await assert.rejects(sendMail({}, { config, now: 0, post: async () => new Response('no', { status: 400 }) }), /non inviato/);
  await assert.rejects(sendMail({}, { config, now: 0, post: async () => { throw new TypeError('rete'); } }), /non inviato/);
  console.warn = warn;
  let sent;
  const post = async (url, o) => { sent = { url, ...JSON.parse(o.body) }; return new Response('OK'); };
  await sendMail({ nome: 'Anna', messaggio: 'Ciao' }, { config, now: 0, post });
  assert.deepEqual(sent, { url: 'https://api.emailjs.com/api/v1.0/email/send', service_id: 'ser', template_id: 'mod', user_id: 'pub', template_params: { nome: 'Anna', messaggio: 'Ciao' } });
  await assert.rejects(sendMail({}, { config, now: 10_000, post }), /mezzo minuto/);
  await sendMail({}, { config, now: 31_000, post });
});

test('la premessa presenta il conto: 150 euro per ogni 7 letto', async () => {
  globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
  globalThis.addEventListener ??= () => {};
  globalThis.innerWidth ??= 1000;
  const { thanksHTML } = await import('../gioco/giocatore/titoli.js');
  assert.equal(thanksHTML('# nota con 7\nSetteh e 7\nsettehbello {sette} x 150 = {conto}'), '<p class="name">Setteh e 7<br>settehbello 3 x 150 = 450</p>');
  assert.match(thanksHTML(`${'7'.repeat(20)}\n{conto}`), /3\.000/);
  const { readFile } = await import('node:fs/promises');
  assert.doesNotMatch(thanksHTML(await readFile(new URL('../testi/PREMESSA', import.meta.url), 'utf8')), /[{}]/);
});

test('i bot aspettano che chi ospita abbia letto la carta Mercato', async t => {
  const { host } = await table(2);
  t.after(() => host.stop());
  host.local('start', {});
  let moves = 0;
  host.bots.at = 0;
  host.bots.step = () => { moves++; };
  host.s.pending = null;
  let reading = true;
  host.hold = () => reading;
  host.tick();
  assert.equal(moves, 0);
  reading = false;
  host.tick();
  assert.equal(moves, 1);
});

test('da soli contro i bot, una carta aperta ferma il gioco e i secondi ripartono da dov\'erano', async t => {
  const { net, host } = await table(1);
  t.after(() => host.stop());
  host.local('addBot', {});
  host.local('start', {});
  let moves = 0, open = true;
  host.bots.step = () => { moves++; };
  host.bots.at = 0;
  host.paused = () => open;
  const deadline = net.time + 5000;
  host.s.pending = { type: 'window', kind: 'dice', deadline, eligible: ['host'], passed: [] };
  host.tick();
  net.time += 60_000;
  host.tick();
  assert.equal(moves, 0);
  assert.equal(host.s.pending.deadline, deadline);
  open = false;
  host.tick();
  assert.equal(host.s.pending.deadline, deadline + 60_000);
});

test('con altre persone al tavolo una carta aperta non ferma nessuno', async t => {
  const { host } = await table(2);
  t.after(() => host.stop());
  host.local('start', {});
  let moves = 0;
  host.bots.step = () => { moves++; };
  host.bots.at = 0;
  host.s.pending = null;
  host.paused = () => true;
  host.tick();
  assert.equal(moves, 1);
});

test('"Rallenta i bot" aggiunge 3 secondi tra le giocate, non alle risposte', async t => {
  const { Bots } = await import('../gioco/bot/players.js');
  const { setSlow } = await import('../gioco/bot/ritmo.js');
  const { host } = await table(2);
  t.after(() => { host.stop(); });
  host.local('start', {});
  const bots = new Bots(), at = s => { bots.rest(s, s, 0); return bots.at; };
  const calm = { ...host.s, pending: null }, asked = { ...host.s, pending: { type: 'window' } };
  const before = [at(calm), at(asked)];
  const real = globalThis.document;
  globalThis.document = { querySelector: () => null, getElementById: () => null };
  setSlow(true);
  const after = [at(calm), at(asked)];
  setSlow(false);
  if (real) globalThis.document = real; else delete globalThis.document;
  assert.deepEqual([after[0] - before[0], after[1] - before[1]], [3000, 0]);
});

// Due animazioni con lo stesso nome in fogli diversi: vale solo l'ultima, e l'altra si muove in modo strano.
test('ogni animazione ha un nome suo', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const root = new URL('../gioco/', import.meta.url);
  const names = [];
  for (const file of await readdir(root, { recursive: true })) {
    if (file.endsWith('.css')) names.push(...[...(await readFile(new URL(file.replaceAll('\\', '/'), root), 'utf8')).matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]));
  }
  assert.ok(names.length > 50);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});

test('il nome si cambia anche a partita iniziata, senza entrare due volte', async () => {
  const E = await import('../gioco/motore/engine.js');
  const s = E.createGame('a', 'Anna', 'ABCDE', 'barone-m');
  E.apply(s, 'b', 'join', { name: 'Bruno', figure: 'bonus-m' });
  E.apply(s, 'a', 'start');
  E.apply(s, 'b', 'join', { name: 'Berto' });
  assert.equal(E.projectPublic(s).players.b.name, 'Berto');
  assert.equal(s.seats.length, 2);
  assert.throws(() => E.apply(s, 'c', 'join', { name: 'Carla' }), /già iniziata/);
});
