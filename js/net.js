// Accesso ai dati condivisi. Due versioni con la stessa interfaccia:
//   firebaseNet  Realtime Database + accesso anonimo
//   localNet     localStorage, per giocare tra schede dello stesso browser senza database
//
//   uid                     identificativo del giocatore
//   now()                   orario del server
//   stamp()                 valore da scrivere per ottenere l'orario del server
//   get(path)               lettura singola
//   on(path, cb, onError)   valore attuale e successivi; restituisce la funzione per smettere
//   onAdd(path, cb)         cb(id, valore) per ogni figlio presente o aggiunto
//   update({path: valore})  scrittura atomica di più percorsi (null = cancella)
//   newId(path)             nuovo id, ordinato nel tempo
//   presence(path)          segna il percorso finché la scheda è collegata
import { APP_CONFIG } from '../config.js';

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

async function firebaseNet(config) {
  const base = 'https://www.gstatic.com/firebasejs/11.0.2/';
  const [A, U, D] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-database.js'].map(f => import(base + f)));
  const app = A.initializeApp(config);
  const auth = U.getAuth(app);
  // Su localhost ogni scheda è un giocatore diverso: comodo per le prove.
  await U.setPersistence(auth, IS_LOCALHOST ? U.browserSessionPersistence : U.browserLocalPersistence);
  await auth.authStateReady();
  if (!auth.currentUser) await U.signInAnonymously(auth);
  const db = D.getDatabase(app);
  const ref = path => D.ref(db, path);
  let offset = 0;
  D.onValue(ref('.info/serverTimeOffset'), s => { offset = s.val() || 0; });

  return {
    uid: auth.currentUser.uid,
    now: () => Date.now() + offset,
    stamp: () => D.serverTimestamp(),
    get: async path => (await D.get(ref(path))).val(),
    on: (path, cb, onError) => D.onValue(ref(path), s => cb(s.val()), onError),
    onAdd: (path, cb) => D.onChildAdded(ref(path), s => cb(s.key, s.val())),
    update: patch => D.update(ref('/'), patch),
    newId: path => D.push(ref(path)).key,
    presence(path) {
      let mine = null;
      const stop = D.onValue(ref('.info/connected'), async s => {
        if (!s.val()) return;
        mine = D.push(ref(path));
        await D.onDisconnect(mine).remove();
        await D.set(mine, true);
      });
      return () => { stop(); if (mine) { D.onDisconnect(mine).cancel(); D.remove(mine).catch(() => {}); } };
    },
  };
}

function localNet() {
  const PREFIX = 'setteh.db/';
  let uid = sessionStorage.getItem('setteh.uid');
  if (!uid) sessionStorage.setItem('setteh.uid', uid = crypto.randomUUID().slice(0, 13));
  const listeners = new Set();
  const under = path => Object.keys(localStorage).filter(k => k.startsWith(`${PREFIX}${path}/`)).sort();
  const read = path => {
    const raw = localStorage.getItem(PREFIX + path);
    if (raw !== null) return JSON.parse(raw);
    const keys = under(path);
    if (!keys.length) return null;
    const tree = {};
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
    uid,
    now: () => Date.now(),
    stamp: () => Date.now(),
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
        else localStorage.setItem(PREFIX + path, JSON.stringify(value));
      }
      queueMicrotask(() => Object.keys(patch).forEach(notify));
    },
    newId: () => `${String(Date.now()).padStart(14, '0')}-${String(seq++).padStart(4, '0')}-${uid}`,
    presence(path) {
      const mine = `${path}/${net.newId()}`;
      const off = () => net.update({ [mine]: null });
      const on = () => net.update({ [mine]: true });
      on();
      addEventListener('pagehide', off);
      addEventListener('pageshow', on);
      return () => { removeEventListener('pagehide', off); removeEventListener('pageshow', on); off(); };
    },
  };
  return net;
}
