// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Un elenco di conquiste che sta solo su Firebase, in {nodo}/{uid}/{voce}: lo usano i trofei e le carte scoperte.
// Sul dispositivo non resta nessuna copia da modificare, e una voce vale soltanto quando il database l'ha confermata.
// Se il salvataggio viene rifiutato si riprova finché la pagina è aperta. Senza rete l'elenco non c'è.
const RETRY = 60_000;

export function savedList(node, value, confirmed = () => {}) {
  let net = null;
  let got = null; // { voce: valore }, solo ciò che è su Firebase
  let pending = new Set();
  const read = online => online.get(`${node}/${online.uid}`).then(v => v || {});

  function send(id, online = net) {
    online.update({ [`${node}/${online.uid}/${id}`]: value(online) }).then(() => {
      if (net !== online) return; // nel frattempo si è scollegato
      pending.delete(id);
      got[id] ??= Date.now(); // basta che ci sia: l'ora esatta si rilegge al prossimo accesso
      confirmed(id);
    }, async e => {
      console.warn(`${node}/${id} non salvato`, e);
      const now = await read(online).catch(() => ({})); // forse l'ha già preso da un altro dispositivo
      if (net !== online) return;
      Object.assign(got, now);
      if (now[id]) return void pending.delete(id);
      const t = setTimeout(() => net === online && send(id), RETRY);
      t.unref?.();
    });
  }
  return {
    async load(online) {
      const saved = await read(online).catch(() => ({}));
      net = online; got = saved; pending = new Set();
    },
    forget() { net = got = null; pending = new Set(); },
    all: () => got,
    add(id) {
      if (!got || got[id] || pending.has(id)) return;
      pending.add(id);
      send(id);
    },
  };
}
