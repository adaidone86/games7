// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Inviti tra utenti: chi è in sala scrive in invites/{invitato}/{chi invita}, l'invitato lo legge ovunque sia nel gioco.
// Appena arriva lo segna `got`: se non succede, l'invitato non è collegato. Se rifiuta segna `no` (`busy` se sta giocando);
// se accetta entra in sala e l'invito sparisce. Senza risposta scade da solo.
export const LIFE = 120_000;
export const ARRIVAL = 5_000;

export class Invites {
  // onEnd(esito, invito): 'refused' ha detto di no, 'busy' sta giocando, 'away' non è collegato, 'silent' non ha risposto.
  constructor(net, onEnd) { this.net = net; this.me = net.uid; this.onEnd = onEnd; this.pending = new Map(); }

  async send(to, name, code) {
    const path = `invites/${to}/${this.me}`;
    await this.net.update({ [path]: { code, name: this.net.name, at: this.net.stamp() } });
    this.end(to, null, false);
    const invite = { to, name, code };
    this.pending.set(to, invite);
    invite.timer = setTimeout(() => this.end(to, 'silent'), LIFE);
    invite.arrival = setTimeout(() => this.end(to, 'away'), ARRIVAL);
    invite.stop = this.net.on(path, v => {
      if (v?.code !== code) return;
      if (v.got || v.no) clearTimeout(invite.arrival);
      if (v.no) this.end(to, v.no === 'busy' ? 'busy' : 'refused');
    });
  }

  end(to, why, wipe = true) {
    const invite = this.pending.get(to);
    if (!invite) return null;
    this.pending.delete(to);
    clearTimeout(invite.timer);
    clearTimeout(invite.arrival);
    invite.stop?.();
    if (wipe) this.net.update({ [`invites/${to}/${this.me}`]: null }).catch(() => {});
    if (why) this.onEnd(why, invite);
    return invite;
  }

  // Gli inviti valgono finché si resta in quella sala.
  keep(code) { for (const { to, code: c } of [...this.pending.values()]) if (c !== code) this.end(to); }

  // Chi è arrivato tra gli invitati.
  arrived(seats) { return [...this.pending.keys()].filter(u => seats.includes(u)).map(u => this.end(u)); }
}

// Gli inviti ricevuti e ancora validi, dal più recente.
export function watchCalls(net, cb) {
  const base = `invites/${net.uid}`;
  let all = {}, timer = null;
  const tell = () => {
    clearTimeout(timer);
    const age = v => net.now() - v.at;
    const list = Object.entries(all).map(([from, v]) => ({ from, ...v })).filter(v => v.code && v.at);
    const old = list.filter(v => age(v) >= LIFE);
    if (old.length) net.update(Object.fromEntries(old.map(v => [`${base}/${v.from}`, null]))).catch(() => {});
    const live = list.filter(v => !v.no && age(v) < LIFE).sort((a, b) => b.at - a.at);
    if (live.length) timer = setTimeout(tell, Math.max(500, LIFE - age(live.at(-1))));
    cb(live);
    const fresh = live.filter(v => !v.got);
    if (fresh.length) net.update(Object.fromEntries(fresh.map(v => [`${base}/${v.from}/got`, true]))).catch(() => {});
  };
  const stop = net.on(base, v => { all = v || {}; tell(); }, () => {}); // regole non ancora pubblicate: nessun invito
  return () => { clearTimeout(timer); stop(); };
}
export const refuseCall = (net, call, why = true) => net.update({ [`invites/${net.uid}/${call.from}/no`]: why });
export const dropCall = (net, call) => net.update({ [`invites/${net.uid}/${call.from}`]: null });
