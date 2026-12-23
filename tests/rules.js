// Prova le regole di accesso sul database di TEST, con giocatori anonimi temporanei.
// Alla fine cancella la partita e gli utenti creati. Uso: npm run test:rules
import { APP_CONFIG } from '../config.js';

const { apiKey, databaseURL } = APP_CONFIG.databases.TEST;
const timeout = () => AbortSignal.timeout(10_000);
const account = async (method, body) => {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${method}?key=${apiKey}`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: timeout() });
  const data = await r.json();
  if (!r.ok) throw new Error(`Accesso anonimo: ${data.error?.message}`);
  return data;
};
const db = async (user, method, path, body) => (await fetch(
  `${databaseURL}/${path}.json${user ? `?auth=${user.idToken}` : ''}`,
  { method, body: body === undefined ? undefined : JSON.stringify(body), signal: timeout() })).status;

let failed = 0;
async function expect(allowed, label, ...request) {
  const status = await db(...request);
  const ok = allowed ? status === 200 : status === 401 || status === 403;
  if (!ok) failed++;
  console.log(`${ok ? 'ok     ' : 'FALLITO'} ${allowed ? 'permesso' : 'vietato '} ${label}${ok ? '' : ` (risposta ${status})`}`);
}

const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
const g = `games/${code}`;
const now = { '.sv': 'timestamp' };
const users = [];
try {
  users.push(...await Promise.all([1, 2, 3].map(() => account('signUp', { returnSecureToken: true }))));
  const [host, anna, bruno] = users;
  const h = host.localId, a = anna.localId, b = bruno.localId;
  const game = uid => ({ [`${g}/host`]: uid, [`${g}/createdAt`]: now, [`${g}/state`]: 'segreto', [`${g}/pub`]: '{}', [`${g}/hands/${h}`]: 'mano' });
  const cmd = uid => ({ uid, type: 'join', params: '{}', at: now });

  await expect(false, 'leggere tutto il database', null, 'GET', '');
  await expect(false, 'creare una partita senza accesso', null, 'PATCH', '', game(h));
  await expect(false, 'creare una partita a nome di un altro', anna, 'PATCH', '', game(h));
  await expect(true, 'creare una partita', host, 'PATCH', '', game(h));
  await expect(false, 'elencare le partite', anna, 'GET', 'games');
  await expect(false, 'rubare una partita', anna, 'PATCH', '', game(a));
  await expect(true, 'inviare una mossa', anna, 'PUT', `${g}/inbox/m1`, cmd(a));
  await expect(false, 'inviare una mossa a nome di un altro', anna, 'PUT', `${g}/inbox/m2`, cmd(b));
  await expect(false, 'modificare la mossa di un altro', bruno, 'PUT', `${g}/inbox/m1`, cmd(b));
  await expect(false, 'cancellare la mossa di un altro', bruno, 'DELETE', `${g}/inbox/m1`);
  await expect(false, 'mossa con orario falso', anna, 'PUT', `${g}/inbox/m3`, { ...cmd(a), at: 1 });
  await expect(false, 'leggere le mosse altrui', anna, 'GET', `${g}/inbox`);
  await expect(true, 'chi ospita legge le mosse', host, 'GET', `${g}/inbox`);
  await expect(true, 'chi ospita pubblica il risultato', host, 'PATCH', '', {
    [`${g}/state`]: 'segreto2', [`${g}/pub`]: '{"a":1}', [`${g}/hands/${a}`]: 'mano di anna', [`${g}/inbox/m1`]: null, [`${g}/replies/${a}/m1`]: { ok: true } });
  await expect(true, 'leggere la vista pubblica', bruno, 'GET', `${g}/pub`);
  await expect(true, 'leggere la propria mano', anna, 'GET', `${g}/hands/${a}`);
  await expect(false, 'leggere la mano di un altro', bruno, 'GET', `${g}/hands/${a}`);
  await expect(false, 'leggere tutte le mani', anna, 'GET', `${g}/hands`);
  await expect(false, 'leggere lo stato segreto', anna, 'GET', `${g}/state`);
  await expect(false, 'leggere la partita intera', anna, 'GET', g);
  await expect(false, 'riscrivere la propria mano', anna, 'PUT', `${g}/hands/${a}`, 'barare');
  await expect(false, 'riscrivere la vista pubblica', anna, 'PUT', `${g}/pub`, '{}');
  await expect(false, 'riscrivere lo stato', anna, 'PUT', `${g}/state`, 'barare');
  await expect(false, 'leggere le risposte di un altro', bruno, 'GET', `${g}/replies/${a}`);
  await expect(true, 'cancellare la propria risposta', anna, 'DELETE', `${g}/replies/${a}/m1`);
  await expect(true, 'segnare la propria presenza', anna, 'PUT', `${g}/presence/${a}/c1`, true);
  await expect(false, 'segnare la presenza di un altro', anna, 'PUT', `${g}/presence/${b}/c1`, true);
  await expect(true, 'leggere le presenze', bruno, 'GET', `${g}/presence`);
  await expect(false, 'chiudere la partita di un altro', anna, 'DELETE', g);
  await expect(true, 'chiudere la propria partita', host, 'DELETE', g);
  await expect(false, 'scrivere in una partita chiusa', anna, 'PUT', `${g}/inbox/m9`, cmd(a));
} catch (e) {
  failed++;
  console.log(`FALLITO ${e.message}`);
} finally {
  if (users[0]) await db(users[0], 'DELETE', g).catch(() => {});
  await Promise.all(users.map(u => account('delete', { idToken: u.idToken }).catch(() => console.log('Un utente di prova non è stato cancellato.'))));
}
console.log(failed ? `\n${failed} prove fallite` : '\nTutte le regole funzionano');
process.exitCode = failed ? 1 : 0;
