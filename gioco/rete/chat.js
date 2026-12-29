// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// La chat della partita. Nessuno la conserva: ogni messaggio passa dal database in games/{codice}/chat/{chi legge},
// una copia per ciascuno, e chi lo riceve lo cancella subito. Se nessuno lo ritira lo cancella chi l'ha scritto.
// Dopo resta solo sullo schermo di chi c'era, finché non chiude la partita o ricarica la pagina.
export const LIFE = 60_000;
export const MAX = 200;
const PAUSE = 600; // tra un messaggio e l'altro

export class Chat {
  constructor(net, code, onMessage) {
    this.net = net;
    this.base = `games/${code}/chat`;
    this.last = -Infinity;
    const mine = `${this.base}/${net.uid}`;
    this.stop = net.onAdd(mine, (id, m) => {
      net.update({ [`${mine}/${id}`]: null }).catch(() => {});
      if (m?.text && net.now() - m.at < LIFE) onMessage({ from: m.uid, text: String(m.text), priv: !!m.priv, at: m.at });
    });
  }

  // `to`: chi lo riceve. Un messaggio privato ha un solo destinatario, e solo lui può leggerlo.
  async send(text, to, priv) {
    const { net, base } = this;
    text = text.replace(/\s+/g, ' ').trim().slice(0, MAX);
    if (!text || !to.length) return null;
    if (net.now() - this.last < PAUSE) throw new Error('Un attimo: un messaggio alla volta.');
    this.last = net.now();
    const paths = to.map(u => `${base}/${u}/${net.newId(`${base}/${u}`)}`);
    await net.update(Object.fromEntries(paths.map(p => [p, { uid: net.uid, text, priv, at: net.stamp() }])));
    const timer = setTimeout(() => net.update(Object.fromEntries(paths.map(p => [p, null]))).catch(() => {}), LIFE);
    timer.unref?.(); // nelle prove con Node
    return { from: net.uid, text, priv, to: priv ? to[0] : null, at: net.now() };
  }
}
