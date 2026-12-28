// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Controlla sul database di TEST che le regole siano pubblicate: un iscritto non approvato non deve poter fare nulla.
// Usa un account temporaneo, cancellato alla fine. I permessi di chi è approvato li prova tests/rules.test.js.
// Uso: npm run test:rules
import { randomUUID } from 'node:crypto';
import { APP_CONFIG } from '../config.js';

const { apiKey, databaseURL } = APP_CONFIG.databases.TEST;
const timeout = () => AbortSignal.timeout(10_000);
const account = async (method, body) => {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${method}?key=${apiKey}`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: timeout() });
  const data = await r.json();
  if (!r.ok) throw new Error(`Registrazione: ${data.error?.message}`);
  return data;
};
let failed = 0;
async function expect(allowed, label, user, method, path, body) {
  const { status } = await fetch(`${databaseURL}/${path}.json${user ? `?auth=${user.idToken}` : ''}`,
    { method, body: body === undefined ? undefined : JSON.stringify(body), signal: timeout() });
  const ok = allowed ? status === 200 : status === 401 || status === 403;
  if (!ok) failed++;
  console.log(`${ok ? 'ok     ' : 'FALLITO'} ${allowed ? 'permesso' : 'vietato '} ${label}${ok ? '' : ` (risposta ${status})`}`);
}

const now = { '.sv': 'timestamp' };
const name = `prova-${Math.random().toString(36).slice(2, 10)}`;
const game = uid => ({ 'games/ZZZZZ/host': uid, 'games/ZZZZZ/createdAt': now, 'games/ZZZZZ/state': 's', 'games/ZZZZZ/pub': '{}' });
let user;
try {
  user = await account('signUp', { email: `${name}@setteh.local`, password: randomUUID(), returnSecureToken: true });
  const uid = user.localId;
  await expect(false, 'leggere tutto senza accesso', null, 'GET', '');
  await expect(false, 'registrarsi con il nome di un altro', user, 'PUT', `users/${uid}`, { name: 'Capo', createdAt: now });
  // Solo dopo che la scrittura sbagliata è stata respinta: il profilo non si può più togliere senza amministratore.
  await expect(true, 'leggere il proprio profilo', user, 'GET', `users/${uid}`);
  await expect(false, 'leggere gli iscritti', user, 'GET', 'users');
  await expect(true, 'sapere se si è approvati', user, 'GET', `approved/${uid}`);
  await expect(false, 'approvarsi da soli', user, 'PUT', `approved/${uid}`, true);
  await expect(false, 'nominarsi amministratore', user, 'PUT', `roles/${uid}`, 'admin');
  await expect(false, 'creare una partita senza approvazione', user, 'PATCH', '', game(uid));
  await expect(false, 'leggere una partita senza approvazione', user, 'GET', 'games/ZZZZZ/pub');
} catch (e) {
  failed++;
  console.log(`FALLITO ${e.message}`);
} finally {
  if (user) await account('delete', { idToken: user.idToken }).catch(() => console.log(`Da cancellare a mano: ${name}`));
}
console.log(failed ? `\n${failed} prove fallite` : '\nTutte le regole funzionano');
process.exitCode = failed ? 1 : 0;
