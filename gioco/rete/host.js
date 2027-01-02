// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Il browser di chi crea la partita fa da arbitro: riceve le mosse, applica le regole e
// pubblica il risultato.
//   games/{codice}/host             uid di chi ospita
//   games/{codice}/state            stato completo (mani e mazzi), leggibile solo da chi ospita
//   games/{codice}/pub              vista pubblica
//   games/{codice}/hands/{uid}      mano privata del giocatore
//   games/{codice}/inbox/{id}       mosse in arrivo (il nome è garantito dalle regole del database)
//   games/{codice}/replies/{uid}    esito delle mosse
import * as E from '../motore/engine.js';
import { tableChange, tableEntry } from '../admin/tables.js';
import { tally, save } from '../admin/stats.js';
import { report } from '../admin/usage.js';
import { Bots } from '../bot/players.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const COMMAND_TTL = 20_000;

function randomInt(n) {
  const limit = Math.floor(2 ** 32 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % n;
}

export function cleanName(raw) {
  const name = String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 20);
  if (!name) throw new E.GameError('Inserisci un nome.');
  return name;
}

function views(base, s) {
  const patch = { [`${base}/state`]: JSON.stringify(s), [`${base}/pub`]: JSON.stringify(E.projectPublic(s)) };
  for (const uid of s.seats) patch[`${base}/hands/${uid}`] = JSON.stringify(E.projectPrivate(s, uid));
  return patch;
}

// `bots`: quanti giocatori automatici far sedere subito, per giocare da soli.
export async function createGame(net, name, figure, bots = 0) {
  name = cleanName(name);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = Array.from({ length: 5 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    const base = `games/${code}`;
    if (await net.get(`${base}/host`)) continue;
    const s = E.withCtx({ now: net.now }, () => E.createGame(net.uid, name, code, figure));
    for (let i = 0; i < bots; i++) E.apply(s, net.uid, 'addBot', {}, { now: net.now, rand: randomInt });
    await net.update({ [`${base}/host`]: net.uid, [`${base}/createdAt`]: net.stamp(), ...views(base, s), ...tableEntry(net, code, s) });
    return code;
  }
  throw new Error('Non riesco a creare la partita, riprova.');
}

export class Host {
  constructor(net, code, onError = console.error) {
    this.net = net;
    this.code = code;
    this.base = `games/${code}`;
    this.onError = onError;
    this.ctx = { now: net.now, rand: randomInt };
    this.bots = new Bots();
  }

  // `takeover`: subentra a chi ospitava prima.
  async start(takeover) {
    const raw = await this.net.get(`${this.base}/state`);
    if (!raw) throw new Error('Partita inesistente.');
    this.s = JSON.parse(raw);
    if (takeover) this.publish(tableEntry(this.net, this.code, this.s));
    this.stopInbox = this.net.onAdd(`${this.base}/inbox`, (id, cmd) => this.receive(id, cmd));
    this.timer = setInterval(() => this.tick(), 500);
  }

  stop() {
    this.stopInbox?.();
    clearInterval(this.timer);
  }

  // Applica la mossa su una copia: se viene rifiutata a metà, lo stato vero resta intatto.
  apply(uid, type, params) {
    const s = structuredClone(this.s);
    E.apply(s, uid, type, type === 'join' ? { name: cleanName(params.name), figure: params.figure } : params, this.ctx);
    tally(this.s, s, uid, type, params, this.net.now());
    if (s.status === 'finished' && this.s.status === 'playing') save(this.net, s);
    const patch = { ...views(this.base, s), ...tableChange(this.net, this.code, this.s, s) };
    for (const u of this.s.seats) if (!s.players[u]) patch[`${this.base}/hands/${u}`] = null;
    this.bots.watch(this.s, s, uid);
    this.bots.rest(this.s, s, this.net.now());
    this.s = s;
    return patch;
  }

  publish(patch) {
    return this.net.update(patch).catch(e => this.onError(e));
  }

  // In sala d'attesa chi ospita può togliere un giocatore.
  remove(uid) {
    this.publish(this.apply(uid, 'leave', {}));
  }

  // Chi ospita lascia la partita: esce come gli altri e passa l'arbitro, meglio a chi è in linea.
  async handOver(online = {}) {
    const me = this.net.uid;
    const before = this.s;
    const others = before.seats.filter(u => u !== me && !before.players[u].left && !before.players[u].bot);
    const heir = others.find(u => online[u]) ?? others[0];
    const patch = this.apply(me, 'leave', { heir });
    patch[`${this.base}/host`] = heir;
    delete patch[`tables/${this.code}`]; // lo riscrive chi subentra
    this.stop();
    try { await this.net.update(patch); } catch (e) {
      await this.start();
      throw e;
    }
  }

  // Mossa di chi ospita: non passa dal database.
  local(type, params) {
    this.publish(this.apply(this.net.uid, type, params));
  }

  receive(id, cmd) {
    let patch = {};
    let reply = { ok: true };
    try {
      if (this.net.now() - cmd.at > COMMAND_TTL) throw new E.GameError('Mossa arrivata troppo tardi, riprova.');
      const params = JSON.parse(cmd.params || '{}');
      patch = this.apply(cmd.uid, String(cmd.type), cmd.type === 'join' ? { name: cmd.name, figure: params?.figure } : params && typeof params === 'object' ? params : {});
    } catch (e) {
      if (!(e instanceof E.GameError)) { console.error(e); report(e); }
      reply = { error: e instanceof E.GameError ? e.message : 'Mossa non valida.' };
    }
    this.publish({ ...patch, [`${this.base}/inbox/${id}`]: null, [`${this.base}/replies/${cmd.uid}/${id}`]: reply });
  }

  // Al tavolo c'è un'altra persona che può ospitare?
  get alone() { return !this.s.seats.some(u => u !== this.net.uid && !this.s.players[u].left && !this.s.players[u].bot); }

  // Chiude finestre di reazione e proposte scadute, poi fa muovere i bot.
  tick() {
    // Con soli bot al tavolo, chi legge una carta ferma tutto: alla ripresa i secondi ripartono da dov'erano.
    const now = this.net.now();
    if (this.alone && this.paused?.()) { this.stoppedAt ??= now; return; }
    if (this.stoppedAt) {
      const lost = now - this.stoppedAt;
      this.stoppedAt = null;
      this.bots.at += lost;
      if (this.s.pending?.deadline) { this.s.pending.deadline += lost; this.publish(views(this.base, this.s)); }
    }
    const deadline = this.s.pending?.deadline;
    if (deadline && this.net.now() >= deadline) this.publish(this.apply(this.net.uid, 'tick', {}));
    else if (!this.s.pending && this.hold?.()) return; // chi ospita sta leggendo una carta Mercato: i bot aspettano
    else if (this.net.now() >= this.bots.at) this.bots.step(this.s, (uid, type, params) => this.publish(this.apply(uid, type, params)));
  }
}
