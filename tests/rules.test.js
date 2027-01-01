// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Prova firebase/database.rules.json senza rete, con un piccolo simulatore delle regole:
// un permesso su un percorso vale per tutto ciò che contiene; .validate si controlla su ogni valore scritto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { rules } = JSON.parse(readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8'));
const NOW = 1_800_000_000_000;
String.prototype.matches = function (re) { return re.test(this); };
String.prototype.contains = String.prototype.includes;

const split = path => path.split('/').filter(Boolean);
const at = (tree, parts) => parts.reduce((o, p) => (o && typeof o === 'object' ? o[p] ?? null : null), tree);
const snap = (tree, parts) => ({
  val: () => at(tree, parts),
  exists: () => at(tree, parts) !== null,
  isString: () => typeof at(tree, parts) === 'string',
  isNumber: () => typeof at(tree, parts) === 'number',
  isBoolean: () => typeof at(tree, parts) === 'boolean',
  child: p => snap(tree, [...parts, ...split(p)]),
  parent: () => snap(tree, parts.slice(0, -1)),
  hasChildren: keys => keys.every(k => at(tree, [...parts, k]) !== null),
});

function check(expression, vars, scope) {
  if (typeof expression !== 'string') return !!expression;
  const all = { ...scope, ...vars };
  try { return new Function(...Object.keys(all), `return (${expression})`)(...Object.values(all)) === true; } catch { return false; }
}

function walk(parts, visit) {
  let node = rules;
  const vars = {};
  visit(node, vars, []);
  for (let i = 0; i < parts.length && node; i++) {
    const wild = Object.keys(node).find(k => k.startsWith('$'));
    if (!(parts[i] in node) && wild) vars[wild] = parts[i];
    node = node[parts[i]] ?? node[wild];
    if (node) visit(node, vars, parts.slice(0, i + 1));
  }
  return { node, vars };
}

const auth = uid => uid && { uid, token: { email: `${uid}@setteh.local` } };

function canRead(db, uid, path) {
  let ok = false;
  walk(split(path), (node, vars, p) => { ok ||= check(node['.read'], vars, { auth: auth(uid), now: NOW, root: snap(db, []), data: snap(db, p) }); });
  return ok;
}

function canWrite(db, uid, patch) {
  const next = structuredClone(db);
  for (const [path, value] of Object.entries(patch)) {
    const parts = split(path);
    const last = parts.pop();
    let o = next;
    for (const p of parts) o = o[p] ??= {};
    if (value === null) delete o[last]; else o[last] = value;
  }
  return Object.keys(patch).every(path => {
    let allowed = false;
    let valid = true;
    const scope = p => ({ auth: auth(uid), now: NOW, root: snap(db, []), data: snap(db, p), newData: snap(next, p) });
    const validate = (node, vars, p) => {
      if (at(next, p) !== null && '.validate' in node && !check(node['.validate'], vars, scope(p))) valid = false;
    };
    const { node, vars } = walk(split(path), (n, v, p) => { allowed ||= check(n['.write'], v, scope(p)); validate(n, v, p); });
    const down = (n, v, p) => {
      const value = at(next, p);
      if (!n || !value || typeof value !== 'object') return;
      for (const k of Object.keys(value)) {
        const wild = Object.keys(n).find(x => x.startsWith('$'));
        const child = n[k] ?? n[wild];
        if (!child) continue;
        const inner = k in n ? v : { ...v, [wild]: k };
        validate(child, inner, [...p, k]);
        down(child, inner, [...p, k]);
      }
    };
    down(node, vars, split(path));
    return allowed && valid;
  });
}

const person = name => ({ name, createdAt: 1 });
const db = {
  users: { capo: person('Capo'), anna: person('Anna'), bruno: person('Bruno'), nuovo: person('nuovo'), cattivo: person('cattivo') },
  roles: { capo: 'admin' },
  approved: { anna: true, bruno: true, cattivo: true },
  blocked: { cattivo: true },
  seen: { anna: 1 }, online: { anna: { c: true } },
  log: { l1: { uid: 'anna', type: 'accesso', at: 1 } },
  tables: { ABCDE: { host: 'anna', info: '{}', at: 1 } },
  games: { ABCDE: {
    host: 'anna', createdAt: 1, state: 'segreto', pub: '{}',
    hands: { anna: 'mano', bruno: 'mano', cattivo: 'mano' },
    inbox: { m1: { uid: 'bruno', name: 'Bruno', type: 'join', params: '{}', at: 1 } },
    replies: { bruno: { m1: { ok: true } } }, presence: { cattivo: { c1: true } },
  } },
};
const g = 'games/ABCDE';
const cmd = (uid, name) => ({ uid, name, type: 'join', params: '{}', at: NOW });
const newGame = uid => ({ 'games/FGHJK/host': uid, 'games/FGHJK/createdAt': NOW, 'games/FGHJK/state': 's', 'games/FGHJK/pub': '{}' });
const yes = (value, label) => assert.equal(value, true, `dovrebbe essere permesso: ${label}`);
const no = (value, label) => assert.equal(value, false, `dovrebbe essere vietato: ${label}`);

test('chi non è approvato o è bloccato non entra nel gioco', () => {
  for (const uid of [null, 'nuovo', 'cattivo', 'sconosciuto']) {
    for (const path of ['pub', 'host', 'presence', 'state', 'inbox', `hands/${uid}`, `replies/${uid}`]) no(canRead(db, uid, `${g}/${path}`), `${uid} legge ${path}`);
    no(canWrite(db, uid, newGame(uid)), `${uid} crea una partita`);
    no(canWrite(db, uid, { [`${g}/inbox/x`]: cmd(uid, uid) }), `${uid} manda una mossa`);
    no(canWrite(db, uid, { [`${g}/presence/${uid}/c2`]: true }), `${uid} segna la presenza`);
  }
  yes(canWrite(db, 'cattivo', { [`${g}/presence/cattivo/c1`]: null }), 'chi viene bloccato toglie la sua presenza');
});

test('chi è approvato gioca, ma vede solo la propria mano', () => {
  yes(canWrite(db, 'bruno', newGame('bruno')), 'creare una partita');
  yes(canWrite(db, 'capo', newGame('capo')), 'l\'amministratore crea una partita');
  yes(canRead(db, 'bruno', `${g}/pub`), 'vista pubblica');
  yes(canRead(db, 'bruno', `${g}/hands/bruno`), 'la propria mano');
  no(canRead(db, 'bruno', `${g}/hands/anna`), 'la mano di un altro');
  no(canRead(db, 'capo', `${g}/hands/anna`), 'la mano di un altro, anche da amministratore');
  no(canRead(db, 'bruno', `${g}/state`), 'lo stato segreto');
  yes(canRead(db, 'anna', `${g}/state`), 'chi ospita legge lo stato');
  yes(canRead(db, 'anna', `${g}/inbox`), 'chi ospita legge le mosse');
  yes(canWrite(db, 'anna', { [`${g}/state`]: 'n', [`${g}/pub`]: '{}', [`${g}/inbox/m1`]: null, [`${g}/replies/bruno/m2`]: { ok: true } }), 'chi ospita pubblica');
  no(canWrite(db, 'bruno', { [`${g}/pub`]: '{}' }), 'riscrivere la vista pubblica');
  yes(canWrite(db, 'bruno', { [`${g}/inbox/x`]: cmd('bruno', 'Bruno') }), 'mandare una mossa');
  const wants = (uid, name, figure) => ({ [`${g}/inbox/x`]: { ...cmd(uid, name), params: JSON.stringify({ figure }) } });
  yes(canWrite(db, 'bruno', wants('bruno', 'Bruno', 'bonus-m')), 'scegliere un personaggio normale');
  no(canWrite(db, 'bruno', wants('bruno', 'Bruno', 'vip1-m')), 'personaggio riservato senza essere amministratore');
  yes(canWrite(db, 'capo', wants('capo', 'Capo', 'vip1-m')), 'personaggio riservato per un amministratore');
  no(canWrite(db, 'bruno', { [`${g}/inbox/x`]: cmd('anna', 'Anna') }), 'mossa a nome di un altro');
  no(canWrite(db, 'bruno', { [`${g}/inbox/x`]: cmd('bruno', 'Capo') }), 'mossa con il nome di un altro');
  yes(canWrite(db, 'bruno', { [`${g}/presence/bruno/c1`]: true }), 'segnare la presenza');
  yes(canWrite(db, 'bruno', { [`${g}/replies/bruno/m1`]: null }), 'cancellare la propria risposta');
  yes(canWrite(db, 'anna', { [`${g}/host`]: 'bruno', [`${g}/state`]: 'n', [`${g}/pub`]: '{}' }), 'passare l\'arbitro a chi gioca');
  no(canWrite(db, 'anna', { [`${g}/host`]: 'capo' }), 'passare l\'arbitro a chi non gioca');
  no(canWrite(db, 'bruno', { [`${g}/host`]: 'bruno' }), 'prendersi l\'arbitro');
  yes(canWrite(db, 'anna', { [g]: null }), 'chiudere la propria partita');
  no(canWrite(db, 'bruno', { [g]: null }), 'chiudere la partita di un altro');
});

test('ognuno crea solo il proprio profilo, con il proprio username', () => {
  const profile = (name, createdAt = NOW) => ({ name, createdAt });
  yes(canWrite(db, 'dario', { 'users/dario': profile('Dario') }), 'registrarsi');
  no(canWrite(db, 'dario', { 'users/dario': profile('Capo') }), 'registrarsi con il nome di un altro');
  no(canWrite(db, 'dario', { 'users/elena': profile('dario') }), 'creare il profilo di un altro');
  no(canWrite(db, 'dario', { 'users/dario': { ...profile('dario'), admin: true } }), 'aggiungere campi');
  no(canWrite(db, 'anna', { 'users/anna': profile('ANNA') }), 'cambiare nome dopo');
  yes(canRead(db, 'nuovo', 'users/nuovo'), 'leggere il proprio profilo');
  no(canRead(db, 'anna', 'users'), 'leggere l\'elenco iscritti');
});

test('solo l\'amministratore approva e blocca', () => {
  for (const uid of [null, 'nuovo', 'anna', 'cattivo']) {
    no(canWrite(db, uid, { [`approved/${uid}`]: true }), `${uid} si approva da solo`);
    no(canWrite(db, uid, { 'blocked/cattivo': null }), `${uid} sblocca`);
    no(canWrite(db, uid, { 'blocked/bruno': true }), `${uid} blocca un altro`);
    no(canWrite(db, uid, { [`roles/${uid}`]: 'admin' }), `${uid} si nomina amministratore`);
  }
  yes(canRead(db, 'nuovo', 'approved/nuovo') && canRead(db, 'cattivo', 'blocked/cattivo'), 'conoscere il proprio stato');
  for (const path of ['users', 'approved', 'blocked', 'roles']) yes(canRead(db, 'capo', path), `amministratore legge ${path}`);
  yes(canWrite(db, 'capo', { 'approved/nuovo': true }), 'approvare');
  yes(canWrite(db, 'capo', { 'blocked/anna': true }), 'bloccare');
  yes(canWrite(db, 'capo', { 'blocked/cattivo': null }), 'sbloccare');
  no(canWrite(db, 'capo', { 'blocked/capo': true }), 'bloccare se stesso');
  no(canWrite(db, 'capo', { 'roles/anna': 'admin' }), 'nominare amministratori dal gioco');
});

test('attività e partite: le legge solo l\'amministratore, nessuno le falsifica', () => {
  const entry = (uid, more) => ({ uid, type: 'accesso', at: NOW, ...more });
  const table = host => ({ host, info: '{}', at: NOW });
  for (const path of ['log', 'tables', 'online', 'seen']) {
    yes(canRead(db, 'capo', path), `amministratore legge ${path}`);
    for (const uid of [null, 'nuovo', 'anna', 'cattivo']) no(canRead(db, uid, path), `${uid} legge ${path}`);
  }
  yes(canWrite(db, 'nuovo', { 'log/x': entry('nuovo') }), 'registrare il proprio accesso');
  yes(canWrite(db, 'anna', { 'log/x': entry('anna', { type: 'fine', code: 'ABCDE', who: 'bruno' }) }), 'registrare la fine di una partita');
  no(canWrite(db, 'anna', { 'log/x': entry('bruno') }), 'scrivere a nome di un altro');
  no(canWrite(db, 'anna', { 'log/x': entry('anna', { at: 5 }) }), 'orario falso');
  no(canWrite(db, 'anna', { 'log/l1': entry('anna') }), 'modificare il registro');
  no(canWrite(db, 'anna', { 'log/l1': null }), 'cancellare una riga del registro');
  no(canWrite(db, 'cattivo', { 'log/x': entry('cattivo') }), 'un bloccato scrive nel registro');
  yes(canWrite(db, 'capo', { log: null }), 'svuotare il registro');
  yes(canWrite(db, 'nuovo', { 'online/nuovo/c': true, 'seen/nuovo': NOW }), 'segnarsi online');
  no(canWrite(db, 'anna', { 'online/bruno/c': true }), 'segnare online un altro');
  yes(canWrite(db, 'cattivo', { 'online/cattivo/c': null, 'seen/cattivo': NOW }), 'un bloccato si scollega');
  yes(canWrite(db, 'bruno', { ...newGame('bruno'), 'tables/FGHJK': table('bruno') }), 'creare una partita con il suo riassunto');
  no(canWrite(db, 'bruno', { 'tables/ABCDE': table('bruno') }), 'falsificare la partita di un altro');
  yes(canWrite(db, 'anna', { [g]: null, 'tables/ABCDE': null }), 'chiudere la propria partita e il riassunto');
  no(canWrite(db, 'bruno', { 'tables/ABCDE': null }), 'togliere il riassunto di un altro');
  yes(canWrite(db, 'capo', { [g]: null, 'tables/ABCDE': null }), 'l\'amministratore chiude una partita');
  no(canWrite(db, 'capo', { [`${g}/pub`]: '{}' }), 'l\'amministratore altera una partita');
  yes(canWrite(db, 'capo', { 'users/cattivo': null, 'approved/cattivo': null, 'blocked/cattivo': null, 'seen/cattivo': null }), 'rimuovere un utente');
});

test('statistiche, errori e pareri: tutti aggiungono, solo l\'amministratore legge e cancella', () => {
  const game = { at: NOW, info: '{}' };
  const error = n => ({ 'errors/abc/text': 'x', 'errors/abc/v': '0.0.21', 'errors/abc/where': 'home', 'errors/abc/device': 'PC', 'errors/abc/at': NOW, 'errors/abc/n': n });
  const opinion = { vote: 1, text: 'bello', v: '0.0.21', at: NOW };
  const full = { ...db, stats: { games: { g1: { at: 1, info: '{}' } }, uso: { '2026-12': { apre: 3 } } }, errors: { abc: { text: 'x', v: '1', where: 'home', device: 'PC', at: 1, n: 4 } }, feedback: { anna: { ...opinion, at: 1 } } };
  for (const path of ['stats/games', 'stats/uso', 'errors', 'feedback']) {
    yes(canRead(full, 'capo', path), `amministratore legge ${path}`);
    for (const uid of [null, 'nuovo', 'anna', 'cattivo']) no(canRead(full, uid, path), `${uid} legge ${path}`);
  }
  yes(canWrite(full, 'anna', { 'stats/games/g2': game }), 'salvare il riassunto di una partita');
  no(canWrite(full, 'anna', { 'stats/games/g1': game }), 'riscrivere un riassunto');
  no(canWrite(full, 'anna', { 'stats/games/g1': null }), 'cancellare un riassunto');
  no(canWrite(full, 'anna', { 'stats/games/g2': { ...game, chi: 'anna' } }), 'aggiungere campi al riassunto');
  yes(canWrite(full, 'capo', { 'stats/games/g1': null }), 'l\'amministratore cancella un riassunto');
  yes(canWrite(full, 'anna', { 'stats/uso/2026-12/apre': 4, 'stats/uso/2027-01/apre': 1 }), 'aumentare un contatore');
  no(canWrite(full, 'anna', { 'stats/uso/2026-12/apre': 2 }), 'diminuire un contatore');
  no(canWrite(full, 'anna', { 'stats/uso/2026-12/apre': 999 }), 'gonfiare un contatore');
  yes(canWrite(full, 'anna', error(5)), 'contare di nuovo un errore');
  yes(canWrite(db, 'anna', error(1)), 'segnalare un errore nuovo');
  yes(canWrite(full, 'anna', { 'errors/abc/who/anna': NOW }), 'dire che l\'errore è capitato a sé');
  no(canWrite(full, 'anna', { 'errors/abc/who/bruno': NOW }), 'dare l\'errore a un altro');
  no(canWrite(full, 'anna', { 'errors/abc': null }), 'cancellare un errore');
  yes(canWrite(full, 'capo', { 'errors/abc': null }), 'segnare risolto un errore');
  yes(canRead(full, 'anna', 'feedback/anna'), 'rileggere il proprio parere');
  yes(canWrite(full, 'anna', { 'feedback/anna': { ...opinion, vote: -1 } }), 'cambiare parere');
  no(canWrite(full, 'anna', { 'feedback/bruno': opinion }), 'dare un parere per un altro');
  no(canWrite(full, 'anna', { 'feedback/anna': { ...opinion, vote: 5 } }), 'voto inventato');
  yes(canWrite(full, 'capo', { 'feedback/anna': null }), 'l\'amministratore toglie un parere');
  for (const uid of ['nuovo', 'cattivo']) for (const patch of [{ 'stats/games/g2': game }, { 'stats/uso/2026-12/apre': 4 }, error(5), { [`feedback/${uid}`]: opinion }]) no(canWrite(full, uid, patch), `${uid} scrive ${Object.keys(patch)[0]}`);
});

for (const path of ['settings/superPowers', 'settings/beta', 'settings/beer', 'settings/trophyPage', 'settings/chat', 'settings/allCards']) test(`${path}: lo legge chi può giocare, lo cambia solo l'amministratore`, () => {
  for (const uid of ['anna', 'capo']) yes(canRead(db, uid, path), `${uid} legge`);
  for (const uid of [null, 'nuovo', 'cattivo']) (path === 'settings/beta' ? yes : no)(canRead(db, uid, path), `${uid} legge`); // il timbro si vede già all'accesso
  for (const value of [true, false]) yes(canWrite(db, 'capo', { [path]: value }), 'l\'amministratore cambia');
  for (const uid of ['nuovo', 'anna', 'cattivo']) no(canWrite(db, uid, { [path]: true }), `${uid} cambia`);
  no(canWrite(db, 'capo', { [path]: 'si' }), 'valore inventato');
  no(canWrite(db, 'capo', { 'settings/altro': true }), 'altra impostazione');
});

test('nome scelto: solo il proprio, libero, e nelle mosse vale quello nuovo', () => {
  const names = { ...db, names: { anna: 'anna', capo: 'capo' } };
  const pick = (uid, nick, key = nick.toLowerCase()) => ({ [`users/${uid}/nick`]: nick, [`names/${key}`]: uid });
  yes(canWrite(names, 'bruno', { 'names/bruno': 'bruno' }), 'prenotare il proprio username');
  yes(canWrite(names, 'capo', { 'names/bruno': 'bruno' }), 'l\'amministratore prenota quello di un altro');
  no(canWrite(names, 'capo', { 'names/zio': 'bruno' }), 'prenotare un nome che non è di nessuno');
  yes(canWrite(names, 'bruno', pick('bruno', 'Zio Bruno')), 'un nome libero');
  yes(canWrite(names, 'bruno', pick('bruno', 'Zio.Bruno', 'zio,bruno')), 'un nome con il punto');
  no(canWrite(names, 'bruno', pick('bruno', 'Anna')), 'il nome di un altro');
  no(canWrite(names, 'bruno', { 'users/bruno/nick': 'Zio' }), 'un nome non prenotato');
  no(canWrite(names, 'bruno', pick('anna', 'Zio')), 'cambiare il nome a un altro');
  for (const bad of ['ab', 'x'.repeat(17), '<b>ciao', ' Zio']) no(canWrite(names, 'bruno', pick('bruno', bad)), `nome non valido: ${bad}`);
  for (const uid of ['nuovo', 'cattivo']) no(canWrite(names, uid, pick(uid, 'Zio')), `${uid} cambia nome`);
  no(canRead(names, 'bruno', 'names'), 'leggere tutti i nomi');
  yes(canRead(names, 'bruno', 'names/anna'), 'sapere se un nome è libero');

  const renamed = structuredClone(names);
  renamed.users.bruno.nick = 'Zio Bruno';
  renamed.names['zio bruno'] = 'bruno';
  yes(canWrite(renamed, 'bruno', { [`${g}/inbox/x`]: cmd('bruno', 'Zio Bruno') }), 'giocare con il nome nuovo');
  no(canWrite(renamed, 'bruno', { [`${g}/inbox/x`]: cmd('bruno', 'Bruno') }), 'giocare con quello vecchio');
  yes(canWrite(renamed, 'bruno', { ...pick('bruno', 'Pino'), 'names/zio bruno': null }), 'cambiarlo ancora e liberare quello di prima');
  yes(canWrite(renamed, 'bruno', { 'users/bruno/nick': null, 'names/bruno': 'bruno', 'names/zio bruno': null }), 'tornare allo username');
});

test('inviti: li manda chi gioca a chi può giocare, e li legge solo chi li riceve', () => {
  const code = Object.keys(db.games)[0];
  const invite = (from, to, extra = {}) => ({ [`invites/${to}/${from}`]: { code, name: db.users[from]?.name, at: NOW, ...extra } });
  yes(canWrite(db, 'bruno', invite('bruno', 'anna')), 'invitare');
  yes(canWrite(db, 'capo', invite('capo', 'anna')), 'l\'amministratore invita');
  no(canWrite(db, 'bruno', invite('anna', 'bruno')), 'invitare a nome di un altro');
  no(canWrite(db, 'bruno', invite('bruno', 'anna', { name: 'Capo' })), 'firmarsi con un altro nome');
  no(canWrite(db, 'bruno', invite('bruno', 'anna', { code: 'ZZZZZ' })), 'partita inesistente');
  no(canWrite(db, 'bruno', invite('bruno', 'anna', { testo: 'ciao' })), 'altri campi');
  no(canWrite(db, 'bruno', invite('bruno', 'bruno')), 'invitare se stessi');
  for (const uid of ['nuovo', 'cattivo']) {
    no(canWrite(db, uid, invite(uid, 'anna')), `${uid} invita`);
    no(canWrite(db, 'bruno', invite('bruno', uid)), `invitare ${uid}`);
  }
  const sent = { ...db, invites: { anna: { bruno: { code, name: 'Bruno', at: NOW } } } };
  yes(canRead(sent, 'anna', 'invites/anna'), 'leggere i propri');
  yes(canRead(sent, 'bruno', 'invites/anna/bruno'), 'seguire la risposta');
  no(canRead(sent, 'bruno', 'invites/anna'), 'leggere quelli di un altro');
  yes(canWrite(sent, 'anna', { 'invites/anna/bruno/no': true }), 'rifiutare');
  yes(canWrite(sent, 'anna', { 'invites/anna/bruno/no': 'busy' }), 'rifiutare perché si gioca');
  yes(canWrite(sent, 'anna', { 'invites/anna/bruno/got': true }), 'segnarlo arrivato');
  no(canWrite(sent, 'capo', { 'invites/anna/bruno/got': true }), 'segnarlo arrivato da estranei');
  no(canWrite(sent, 'anna', { 'invites/anna/bruno/no': 'ciao' }), 'risposta inventata');
  no(canWrite(sent, 'bruno', { 'invites/anna/capo/no': true }), 'rifiutare per un altro');
  no(canWrite(db, 'anna', { 'invites/anna/bruno/no': true }), 'rifiutare un invito che non c\'è');
  for (const uid of ['anna', 'bruno']) yes(canWrite(sent, uid, { 'invites/anna/bruno': null }), `${uid} lo toglie`);
});

test('chat: scrive chi è al tavolo, legge solo il destinatario', () => {
  const table = structuredClone(db);
  table.approved.dora = true;
  table.games.ABCDE.hands.capo = 'mano';
  const say = (from, to, extra = {}) => ({ [`${g}/chat/${to}/x`]: { uid: from, text: 'ciao', priv: true, at: NOW, ...extra } });
  yes(canWrite(table, 'bruno', say('bruno', 'capo')), 'scrivere a uno');
  yes(canWrite(table, 'bruno', { ...say('bruno', 'capo'), ...say('bruno', 'anna') }), 'scrivere a tutti');
  no(canWrite(table, 'bruno', say('capo', 'anna')), 'scrivere a nome di un altro');
  no(canWrite(table, 'dora', say('dora', 'anna')), 'scrivere da fuori');
  no(canWrite(table, 'bruno', say('bruno', 'dora')), 'scrivere a chi non è al tavolo');
  no(canWrite(table, 'cattivo', say('cattivo', 'anna')), 'scrivere da bloccati');
  no(canWrite(table, 'bruno', say('bruno', 'anna', { text: 'x'.repeat(201) })), 'messaggio troppo lungo');
  no(canWrite(table, 'bruno', say('bruno', 'anna', { foto: 'x' })), 'altri campi');
  no(canWrite({ ...table, settings: { chat: false } }, 'bruno', say('bruno', 'capo')), 'chat spenta dall\'amministratore');
  yes(canWrite({ ...table, settings: { chat: true } }, 'bruno', say('bruno', 'capo')), 'chat riaccesa');
  table.games.ABCDE.chat = { capo: { x: { uid: 'bruno', text: 'segreto', priv: true, at: NOW } } };
  yes(canRead(table, 'capo', `${g}/chat/capo`), 'leggere i propri');
  for (const uid of ['anna', 'bruno', 'dora', 'cattivo', null]) no(canRead(table, uid, `${g}/chat/capo`), `${uid} legge quelli di un altro`);
  no(canRead(table, 'anna', `${g}/chat`), 'chi ospita legge tutta la chat');
  for (const uid of ['capo', 'bruno']) yes(canWrite(table, uid, { [`${g}/chat/capo/x`]: null }), `${uid} lo cancella`);
  no(canWrite(table, 'bruno', { [`${g}/chat/capo/x`]: { uid: 'bruno', text: 'altro', priv: true, at: NOW } }), 'riscriverlo dopo');
});

test('trofei: ognuno scrive i suoi, una volta sola e solo se sono attivi', () => {
  const on = structuredClone(db);
  on.settings = { trophies: true };
  const win = (uid, id, at = NOW) => ({ [`trophies/${uid}/${id}`]: at });
  no(canWrite(db, 'anna', win('anna', 't1')), 'con i trofei spenti');
  yes(canWrite(on, 'anna', win('anna', 't1')), 'conquistarne uno');
  yes(canWrite(on, 'anna', win('anna', 't40')), 'quelli futuri');
  for (const id of ['t0', 't41', 'x', 't1a']) no(canWrite(on, 'anna', win('anna', id)), `nome ${id}`);
  no(canWrite(on, 'anna', win('bruno', 't1')), 'per un altro');
  no(canWrite(on, 'anna', win('anna', 't1', 'testo lungo')), 'altro al posto dell’ora');
  no(canWrite(on, 'cattivo', win('cattivo', 't1')), 'da bloccati');
  on.trophies = { anna: { t1: 5 } };
  no(canWrite(on, 'anna', win('anna', 't1')), 'riscriverlo');
  no(canWrite(on, 'anna', { 'trophies/anna/t1': null }), 'cancellarlo');
  yes(canWrite(on, 'capo', { 'trophies/anna': null }), 'l’amministratore rimuove l’utente');
  yes(canRead(on, 'anna', 'trophies/anna'), 'leggere i propri');
  no(canRead(on, 'bruno', 'trophies/anna'), 'leggere quelli di un altro');
  yes(canWrite(on, 'capo', { 'settings/trophies': false }), 'spegnerli');
  no(canWrite(on, 'anna', { 'settings/trophies': false }), 'spegnerli senza essere amministratore');
});

test('birra: ognuno segna una volta sola che l’email è partita, se il premio è attivo', () => {
  const on = structuredClone(db);
  on.settings = { beer: true };
  const sent = (uid, at = NOW) => ({ [`beers/${uid}`]: at });
  no(canWrite(db, 'anna', sent('anna')), 'con il premio spento');
  yes(canWrite(on, 'anna', sent('anna')), 'la propria');
  no(canWrite(on, 'anna', sent('bruno')), 'quella di un altro');
  no(canWrite(on, 'anna', sent('anna', 5)), 'un’ora inventata');
  for (const uid of ['nuovo', 'cattivo']) no(canWrite(on, uid, sent(uid)), uid);
  on.beers = { anna: 5 };
  no(canWrite(on, 'anna', sent('anna')), 'riscriverla');
  no(canWrite(on, 'anna', { 'beers/anna': null }), 'cancellarla');
  yes(canWrite(on, 'capo', { 'beers/anna': null }), 'l’amministratore rimuove l’utente');
  yes(canRead(on, 'anna', 'beers/anna'), 'leggere la propria');
  no(canRead(on, 'bruno', 'beers/anna'), 'leggere quella di un altro');
  yes(canRead(on, 'capo', 'beers'), 'l’amministratore vede a chi è partita');
  no(canRead(on, 'anna', 'beers'), 'leggerle tutte');
});

test('carte scoperte: ognuno scrive le sue, una volta sola', () => {
  const found = (uid, id, value = true) => ({ [`found/${uid}/${id}`]: value });
  for (const id of ['a_capro', 'm_massetteria', 'p_barone-f', 'f_plusvalenza-m']) yes(canWrite(db, 'anna', found('anna', id)), id);
  for (const id of ['x_capro', 'capro', 'a_', 'a_A1']) no(canWrite(db, 'anna', found('anna', id)), `voce ${id}`);
  no(canWrite(db, 'anna', found('anna', 'a_capro', 'testo lungo')), 'altro al posto di vero');
  no(canWrite(db, 'anna', found('bruno', 'a_capro')), 'per un altro');
  no(canWrite(db, 'cattivo', found('cattivo', 'a_capro')), 'da bloccati');
  const on = { ...structuredClone(db), found: { anna: { a_capro: true } } };
  no(canWrite(on, 'anna', { 'found/anna/a_capro': null }), 'cancellarla');
  yes(canWrite(on, 'capo', { 'found/anna': null }), 'l’amministratore rimuove l’utente');
  yes(canRead(on, 'anna', 'found/anna'), 'leggere le proprie');
  no(canRead(on, 'bruno', 'found/anna'), 'leggere quelle di un altro');
});
