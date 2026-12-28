// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// La partita vista da un giocatore: ascolta le viste pubblicate da chi ospita e invia le mosse.
// Se il giocatore è chi ospita, avvia anche l'arbitro (Host).
import { Host } from './host.js';
import { save } from '../admin/stats.js';

const REPLY_TIMEOUT = 8000;

export class Session {
  constructor(net, code, { onChange, onGone, onError }) {
    Object.assign(this, { net, code, onChange, onGone, onError });
    this.base = `games/${code}`;
    this.pub = null;
    this.priv = null;
    this.online = {};
    this.stops = [];
  }

  async open() {
    const { net, base } = this;
    this.hostUid = await net.get(`${base}/host`);
    if (!this.hostUid) throw new Error('Partita inesistente.');
    if (this.closed) return;
    this.stops.push(
      net.on(`${base}/pub`, raw => {
        const pub = raw && JSON.parse(raw);
        if (!pub?.players[net.uid]) return this.onGone(pub ? 'Non fai parte di questa partita.' : 'La partita è stata chiusa.');
        if (pub.players[net.uid].left) return this.onGone('Hai lasciato questa partita.');
        this.pub = pub;
        this.onChange();
      }, () => this.onGone('Impossibile leggere la partita.')),
      net.on(`${base}/hands/${net.uid}`, raw => { this.priv = raw && JSON.parse(raw); this.onChange(); }, () => {}),
      net.on(`${base}/presence`, value => { this.online = value || {}; this.onChange(); }, () => {}),
      net.presence(`${base}/presence/${net.uid}`),
    );
    if (this.hostUid === net.uid) this.becomeHost();
    // Se chi ospita lascia la partita, l'arbitro passa a un altro.
    this.stops.push(net.on(`${base}/host`, value => {
      if (!value || value === this.hostUid) return;
      this.hostUid = value;
      if (value === net.uid) this.becomeHost(true);
      this.onChange();
    }, () => {}));
  }

  // Se chi ospita apre la partita in due schede, una sola fa da arbitro; l'altra subentra
  // quando la prima si chiude.
  becomeHost(takeover) {
    const run = async () => {
      if (this.closed || this.hostUid !== this.net.uid) return;
      const host = new Host(this.net, this.code, this.onError);
      await host.start(takeover);
      this.host = host;
      await new Promise(release => { this.release = release; if (this.closed) release(); });
      host.stop();
    };
    const task = navigator.locks ? navigator.locks.request(`setteh-${this.code}`, run) : run();
    task.catch(this.onError);
  }

  get hostOnline() { return !!this.online[this.hostUid]; }

  async send(type, params = {}) {
    if (this.host) return this.host.local(type, params);
    const { net, base } = this;
    const id = net.newId(`${base}/inbox`);
    const inbox = `${base}/inbox/${id}`;
    const reply = `${base}/replies/${net.uid}/${id}`;
    let stop;
    let timer;
    try {
      await new Promise((resolve, reject) => {
        timer = setTimeout(() => {
          net.update({ [inbox]: null }).catch(() => {});
          reject(new Error('Chi ospita la partita non risponde. Riprova tra poco.'));
        }, REPLY_TIMEOUT);
        stop = net.on(reply, value => {
          if (!value) return;
          net.update({ [reply]: null }).catch(() => {});
          if (value.ok) resolve();
          else reject(new Error(value.error));
        }, reject);
        net.update({ [inbox]: { uid: net.uid, name: net.name, type, params: JSON.stringify(params), at: net.stamp() } }).catch(reject);
      });
    } finally {
      clearTimeout(timer);
      stop?.();
    }
  }

  // A partita iniziata: esce in bancarotta e gli altri continuano. Se restano solo bot, la partita si chiude.
  async quit() {
    if (this.hostUid !== this.net.uid) return this.send('leave');
    const { seats, players } = this.pub;
    if (seats.every(u => u === this.net.uid || players[u].bot || players[u].left)) return this.leave();
    if (!this.host) return; // l'arbitro è in un'altra scheda, che continua: questa torna alla home
    await this.host.handOver(this.online);
  }

  // In sala d'attesa: chi ospita chiude la partita, gli altri escono.
  async leave() {
    if (this.hostUid !== this.net.uid) return this.send('leave');
    this.host?.stop(); // un bot non deve riscrivere una partita appena cancellata
    this.stops.splice(0).forEach(stop => stop());
    if (this.host?.s.status === 'playing') save(this.net, this.host.s, 'interrotta'); // da soli contro i bot
    await this.net.update({ [this.base]: null, [`tables/${this.code}`]: null });
  }

  close() {
    this.closed = true;
    this.stops.splice(0).forEach(stop => stop());
    this.release?.();
  }
}
