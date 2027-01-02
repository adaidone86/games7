// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Fa giocare i bot, nel browser di chi ospita: decide a chi tocca, lascia il tempo di guardare e invia la mossa
// all'arbitro come farebbe una persona.
import { GameError, projectPublic, projectPrivate } from '../motore/engine.js';
import { Brain } from './brain.js';
import { characterOf } from './characters.js';
import { extra } from './ritmo.js';

const THINK = 2300; // tra una mossa e l'altra
const DIE_TIME = 4600; // dopo un dado: il tiro si deve vedere
const NOTICE = 2400; // dopo l'annuncio di una carta rapida: si deve leggere
const QUICK = 1200; // risposte, e tutto quando in gioco restano solo bot

export class Bots {
  constructor() { this.memo = {}; this.at = 0; }

  memoOf(uid) { return this.memo[uid] ??= { wrongs: {}, dealt: 0, seen: '' }; }

  brain(s, uid, rand) {
    return new Brain(uid, characterOf(s.players[uid].figure), projectPublic(s), projectPrivate(s, uid), this.memoOf(uid), rand);
  }

  // Dopo ogni mossa: chi ha perso qualcosa per colpa di un altro se lo ricorda.
  watch(before, now, by) {
    if (before.status !== 'playing' || !now.players[by]) return;
    for (const u of now.seats) {
      if (u === by || !now.players[u].bot || !before.players[u]) continue;
      const a = before.players[u], b = now.players[u];
      const sued = ['querela', 'denuncia'].some(k => !a.front[k] && b.front[k]?.by === by);
      if (before.turn.uid === now.turn.uid && before.pending?.type !== 'trade' && (sued || b.setteh < a.setteh)) this.memoOf(u).wrongs[by] = (this.memoOf(u).wrongs[by] || 0) + 1;
    }
  }

  // Quando sarà il momento della prossima mossa.
  rest(before, now, time) {
    const rolled = now.dice && JSON.stringify(now.dice) !== JSON.stringify(before.dice);
    const people = now.seats.some(u => !now.players[u].bot && !now.players[u].bankrupt && !now.players[u].left);
    this.at = time + (people ? (rolled ? DIE_TIME : now.pending?.type === 'quick' ? NOTICE : now.pending ? QUICK : THINK) : QUICK);
    // Più lenti solo tra una giocata e l'altra: le risposte hanno i secondi contati.
    if (!now.pending || now.pending.type === 'quick') this.at += extra();
  }

  // Le mosse da provare adesso, dalla migliore: { uid, moves }, oppure null se non tocca a un bot.
  think(s, rand) {
    if (s.status !== 'playing') return null;
    const bot = u => s.players[u]?.bot && !s.players[u].left;
    const w = s.pending;
    if (w?.type === 'window') {
      const uid = w.eligible.find(u => bot(u) && !w.passed.includes(u));
      return uid ? { uid, moves: [this.brain(s, uid, rand).react(w), { type: 'windowPass', params: {} }] } : null;
    }
    if (w?.type === 'trade') return bot(w.uid) ? { uid: w.uid, moves: [this.brain(s, w.uid, rand).respond(w), { type: 'respond', params: { accept: false } }] } : null;
    if (w?.type === 'choice') return bot(w.uid) ? { uid: w.uid, moves: [this.brain(s, w.uid, rand).choose(w.kind)] } : null;
    if (w?.type === 'quick' && bot(w.uid)) {
      const card = this.memoOf(w.uid).quick; // la mossa pensata quando l'ha annunciata
      return { uid: w.uid, moves: [...(card ? [card] : []), { type: 'quickCancel' }] };
    }
    if (w || s.queue.length) return null;
    // Fuori turno ognuno ci pensa una volta sola per turno altrui.
    const turn = `${s.giro}/${s.turn.uid}`;
    for (const u of s.turn.declared ? [] : s.seats) { // se chi è di turno sta già comprando o vendendo, aspettano
      if (!bot(u) || u === s.turn.uid || this.memoOf(u).seen === turn) continue;
      this.memoOf(u).seen = turn;
      const move = this.brain(s, u, rand).offTurn();
      if (move) {
        this.memoOf(u).quick = move;
        return { uid: u, moves: [{ type: 'quick', params: { card: move.params.card } }], optional: true };
      }
    }
    return bot(s.turn.uid) ? { uid: s.turn.uid, moves: this.brain(s, s.turn.uid, rand).turn() } : null;
  }

  // Una mossa, se tocca a un bot. `play(uid, type, params)` la applica o lancia GameError.
  step(s, play, rand) {
    const plan = this.think(s, rand);
    if (!plan) return false;
    for (const { type, params = {} } of plan.moves) {
      try {
        play(plan.uid, type, params);
        if (type === 'trade') this.memoOf(plan.uid).dealt = s.giro;
        return true;
      } catch (e) { if (!(e instanceof GameError)) throw e; }
    }
    if (!plan.optional) throw new Error(`Il bot ${plan.uid} non trova una mossa.`);
    return false;
  }
}
