// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Accesso ai dati condivisi. Due versioni con la stessa interfaccia:
//   firebaseNet  Realtime Database + account con username e password
//   localNet     localStorage, per giocare tra schede dello stesso browser senza database
//
//   uid, username           account collegato (null se non si è fatto l'accesso)
//   signIn, signUp, signOut accesso, registrazione, uscita
//   now()                   orario del server
//   stamp()                 valore da scrivere per ottenere l'orario del server
//   add(n)                  valore da scrivere per aumentare un contatore di n
//   get(path)               lettura singola
//   on(path, cb, onError)   valore attuale e successivi; restituisce la funzione per smettere
//   onAdd(path, cb)         cb(id, valore) per ogni figlio presente o aggiunto
//   update({path: valore})  scrittura atomica di più percorsi (null = cancella)
//   newId(path)             nuovo id, ordinato nel tempo
//   presence(path, seen)    segna il percorso finché la scheda è collegata; in seen resta l'ultimo orario
import { APP_CONFIG } from '../../config.js';

export const IS_LOCALHOST = ['localhost', '127.0.0.1'].includes(globalThis.location?.hostname);

export async function connect() {
  if (APP_CONFIG.ENV === 'LOCAL') {
    if (!IS_LOCALHOST) throw new Error('Il gioco non è ancora collegato a un database (config.js è su LOCAL).');
    return localNet();
  }
  const config = APP_CONFIG.databases[APP_CONFIG.ENV];
  if (!config?.databaseURL) throw new Error(`Manca la configurazione Firebase di ${APP_CONFIG.ENV} in config.js.`);
  return firebaseNet(config);
}

// Firebase vuole un'email: lo username diventa un indirizzo finto, mai mostrato né usato per scrivere.
// Lo stesso dominio è nelle regole del database.
const toEmail = username => `${username.toLowerCase()}@setteh.local`;

const AUTH_ERRORS = {
  'auth/email-already-in-use': 'Questo username è già registrato: accedi oppure scegline un altro.',
  'auth/invalid-credential': 'Username o password sbagliati.',
  'auth/user-not-found': 'Username o password sbagliati.',
  'auth/wrong-password': 'Username o password sbagliati.',
  'auth/weak-password': 'Password troppo corta: almeno 6 caratteri.',
  'auth/too-many-requests': 'Troppi tentativi: aspetta qualche minuto e riprova.',
  'auth/network-request-failed': 'Sei senza connessione.',
  'auth/user-disabled': 'Questo account è disattivato.',
  'auth/operation-not-allowed': 'La registrazione non è ancora attiva (Firebase: Email/Password).',
};

async function firebaseNet(config) {
  const base = 'https://www.gstatic.com/firebasejs/11.0.2/';
  const [A, U, D] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-database.js'].map(f => import(base + f)));
  const app = A.initializeApp(config);
  const auth = U.getAuth(app);
  // Su localhost ogni scheda è un giocatore diverso: comodo per le prove.
  await U.setPersistence(auth, IS_LOCALHOST ? U.browserSessionPersistence : U.browserLocalPersistence);
  await auth.authStateReady();
  if (auth.currentUser?.isAnonymous) await U.signOut(auth);
  const account = async task => {
    try { return await task; } catch (e) { throw new Error(AUTH_ERRORS[e.code] || e.message); }
  };
  let typed = null; // lo username come è stato scritto, con le maiuscole
  const db = D.getDatabase(app);
  const ref = path => D.ref(db, path);
  let offset = 0;
  D.onValue(ref('.info/serverTimeOffset'), s => { offset = s.val() || 0; });

  return {
    get uid() { return auth.currentUser?.uid ?? null; },
    get username() { return typed ?? auth.currentUser?.email?.split('@')[0] ?? null; },
    signIn: (username, password) => account(U.signInWithEmailAndPassword(auth, toEmail(username), password)),
    async signUp(username, password) {
      await account(U.createUserWithEmailAndPassword(auth, toEmail(username), password));
      typed = username;
    },
    signOut: () => U.signOut(auth),
    now: () => Date.now() + offset,
    stamp: () => D.serverTimestamp(),
    add: n => D.increment(n),
    get: async path => (await D.get(ref(path))).val(),
    on: (path, cb, onError) => D.onValue(ref(path), s => cb(s.val()), onError),
    onAdd: (path, cb) => D.onChildAdded(ref(path), s => cb(s.key, s.val())),
    update: patch => D.update(ref('/'), patch),
    newId: path => D.push(ref(path)).key,
    presence(path, seen) {
      let mine = null;
      const stop = D.onValue(ref('.info/connected'), async s => {
        if (!s.val()) return;
        mine = D.push(ref(path));
        await D.onDisconnect(mine).remove();
        await D.set(mine, true);
        if (seen) {
          await D.onDisconnect(ref(seen)).set(D.serverTimestamp());
          await D.set(ref(seen), D.serverTimestamp());
        }
      });
      return () => { stop(); if (mine) { D.onDisconnect(mine).cancel(); D.remove(mine).catch(() => {}); } };
    },
  };
}

// Senza rete: tutto resta su questo dispositivo, che ospita la partita contro i bot. Si scrivono solo le partite.
export function offlineNet(name) {
  const net = localNet('setteh.senzarete/', 'io');
  const { update } = net;
  net.update = patch => update(Object.fromEntries(Object.entries(patch).filter(([path]) => path.startsWith('games/'))));
  net.name = net.login = name;
  return net;
}

function localNet(PREFIX = 'setteh.db/', owner = null) {
  // Account finti per le prove: la password non viene controllata né salvata, il primo iscritto è amministratore.
  let uid = owner ?? sessionStorage.getItem('setteh.uid');
  let username = null;
  const enter = id => { uid = id; sessionStorage.setItem('setteh.uid', id); };
  const find = name => Object.entries(read('users') || {}).find(([, u]) => u.name.toLowerCase() === name.toLowerCase());
  const listeners = new Set();
  const under = path => Object.keys(localStorage).filter(k => k.startsWith(`${PREFIX}${path}/`)).sort();
  const read = path => {
    const raw = localStorage.getItem(PREFIX + path);
    const whole = raw === null ? null : JSON.parse(raw);
    const keys = under(path);
    if (!keys.length) return whole;
    const tree = whole && typeof whole === 'object' ? whole : {}; // i valori scritti dopo, uno per uno, completano quello intero
    for (const k of keys) {
      const parts = k.slice(PREFIX.length + path.length + 1).split('/');
      const last = parts.pop();
      parts.reduce((o, p) => (o[p] ??= {}), tree)[last] = JSON.parse(localStorage.getItem(k));
    }
    return tree;
  };
  const notify = path => listeners.forEach(l => {
    if (path === l.path || path.startsWith(`${l.path}/`) || l.path.startsWith(`${path}/`)) l.fire();
  });
  addEventListener('storage', e => { if (e.key?.startsWith(PREFIX)) notify(e.key.slice(PREFIX.length)); });
  const listen = (path, fire) => {
    const l = { path, fire };
    listeners.add(l);
    queueMicrotask(() => listeners.has(l) && fire());
    return () => listeners.delete(l);
  };
  let seq = 0;
  const net = {
    get uid() { return uid; },
    get username() { return username; },
    async signIn(name) {
      const user = find(name);
      if (!user) throw new Error(AUTH_ERRORS['auth/invalid-credential']);
      enter(user[0]);
    },
    async signUp(name) {
      if (find(name)) throw new Error(AUTH_ERRORS['auth/email-already-in-use']);
      const first = !read('users');
      enter(crypto.randomUUID().slice(0, 13));
      username = name;
      if (first) await net.update({ [`roles/${uid}`]: 'admin' });
    },
    async signOut() { uid = null; sessionStorage.removeItem('setteh.uid'); },
    now: () => Date.now(),
    stamp: () => Date.now(),
    add: n => ({ add: n }),
    get: async path => read(path),
    on(path, cb) {
      let last;
      return listen(path, () => {
        const value = read(path);
        const sig = JSON.stringify(value);
        if (sig !== last) { last = sig; cb(value); }
      });
    },
    onAdd(path, cb) {
      const seen = new Set();
      return listen(path, () => {
        for (const [id, value] of Object.entries(read(path) || {})) if (!seen.has(id)) { seen.add(id); cb(id, value); }
      });
    },
    async update(patch) {
      for (const [path, value] of Object.entries(patch)) {
        if (value === null) [PREFIX + path, ...under(path)].forEach(k => localStorage.removeItem(k));
        else localStorage.setItem(PREFIX + path, JSON.stringify(value?.add ? (read(path) || 0) + value.add : value));
      }
      queueMicrotask(() => Object.keys(patch).forEach(notify));
    },
    newId: () => `${String(Date.now()).padStart(14, '0')}-${String(seq++).padStart(4, '0')}-${uid}`,
    presence(path, seen) {
      const mine = `${path}/${net.newId()}`;
      const time = () => (seen ? { [seen]: Date.now() } : {});
      const off = () => net.update({ [mine]: null, ...time() });
      const on = () => net.update({ [mine]: true, ...time() });
      on();
      addEventListener('pagehide', off);
      addEventListener('pageshow', on);
      return () => { removeEventListener('pagehide', off); removeEventListener('pageshow', on); off(); };
    },
  };
  if (!owner && uid && !read(`users/${uid}`)) uid = null; // identità rimasta da dati cancellati
  return net;
}
