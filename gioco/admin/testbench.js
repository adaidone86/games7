// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Banco di prova delle carte, solo per gli amministratori: una partita finta che vive nel browser,
// con le regole e il tavolo veri. Non scrive nulla nel database.
// Si usa al posto di Session, quindi il tavolo non sa di essere in prova.
import * as E from '../motore/engine.js';
import { ACTION_CARDS, MARKET_CARDS, MARKET_BY_KEY } from '../motore/cards.js';
import { TROPHIES } from '../giocatore/trofei.js';
import { KEEPERS, nameOf, ROSTER } from '../personaggi/roster.js';

const { tools } = E;
const PLAYERS = ['T1', 'T2', 'T3', 'T5', 'T6', 'T7']; // i Capitalisti che si possono sedere
const BOSS = 'T4'; // il S.U.P.e.R. Mercato, quando c'è
const RIVALS = ['cambiale-f', 'bonus-m', 'startup-m', 'dividendo-f', 'plusvalenza-f'];
const SETTEH = [3, 4, 2, 3, 3, 3]; // il Rivale 1 ne ha di più, il Rivale 2 di meno: serve alle carte che li scelgono così
export const MIN_CAPS = 2, MAX_CAPS = PLAYERS.length;
const UNDO_MAX = 50;
const NO_TIMEOUT = 24 * 3600_000; // in prova nessuno ha fretta

// Cosa fare per vedere l'effetto, quando non basta giocare la carta.
const HINTS = {
  bustarella: 'Tira un dado (per esempio con Gioca in Borsa): appena esce compaiono i pulsanti +1 e −1.',
  merce: 'Il Rivale 1 ha appena girato una Carta Mercato: gioca Merce che scotta dal riquadro delle reazioni.',
  difesa: 'Il Rivale 1 ti ha fatto Querela e Denuncia: gioca la Difesa Legale contro una delle due. Funziona anche nel turno di un altro.',
  querela: 'Si gioca anche nel turno di un altro. Dopo averla giocata passa il turno e gioca come il Rivale scelto: non può comprare.',
  denuncia: 'Si gioca anche nel turno di un altro. Dopo averla giocata passa il turno e gioca come il Rivale scelto: non può vendere.',
  paradiso: 'Dopo averla giocata premi Prossimo giro: non paghi le tasse e la carta si scarta. Senza Setteh™ non c\'è nulla da pagare e resta.',
  crack: 'Dopo averla giocata premi Prossimo giro: il prezzo crolla a 1.',
  capro: 'Dopo averla giocata porta le tue monete a 0 e premi Prossimo giro: non puoi pagare le tasse e decidi se usarla.',
  capo: 'Si è giocata da sola appena pescata: hai incassato il Tesoro la carta e tutti gli scarti sono tornati nel mazzo, e ne hai pescata un\'altra.',
  insider: 'Dopo averla giocata scegli se attivare la carta vista o metterla in fondo al mazzo.',
  massetteria: 'È davanti a te. Premi Prossimo giro: versi 1 moneta sulla carta invece di pagare le tasse.',
  moda: 'Il prezzo in alto è aumentato di 1.',
  sopravvalutato: 'Il prezzo in alto è diminuito di 1.',
  crisi: 'Prova a vendere un Setteh™: non si può. Un Setteh™+ invece sì.',
  alternativo: 'Premi Prossimo giro: con le tasse si pagano 2 monete in più.',
  etico: 'Scarta una carta dalla mano: guadagni 1 moneta in più.',
  futuro: 'Prova a comprare dal Mercato: devi prima fare un\'offerta al Rivale 1. Poi gioca come lui per rispondere.',
  opi: 'Vendi due Setteh™ al Mercato: il primo frutta 5 monete, il secondo il prezzo di mercato.',
  austerity: 'Il turno è appena iniziato: scegli se pagare o perdere un\'azione.',
  liberalizzazione: 'Hai 4 azioni invece di 3. Vale subito anche per chi la gira nel suo turno.',
  nuovetasse: 'Gioca Dividendi, già in mano: il guadagno supera 2 monete e ne paghi 1.',
  essenziale: 'Chiedi un Setteh™ a un Rivale con Tratta: non può rifiutare e il prezzo lo decide il dado.',
  sussidi: 'Vendi un Setteh™ a un Rivale con Tratta e accetta giocando come lui: ricevi 3 monete in più.',
  innovazione: 'Dopo averla giocata hai un Setteh™+: vale doppio alla vendita e carte come Cartello o Fusione non lo toccano.',
  congelamento: 'Hai un Setteh™+: è bloccato, non si vende e non conta per le tasse.',
  speculativa: 'Compra dal Mercato: il prezzo sale di 1 a ogni acquisto.',
  statale: 'Prova a comprare da un Rivale: non si può.',
};
const END_OF_TURN = ['culto', 'monopolio', 'influencer', 'scoppia', 'scandalo', 'affidabile', 'liquidazione', 'arte', 'usucapione', 'esproprio'];
for (const k of END_OF_TURN) HINTS[k] = 'Premi Passa il turno: l\'effetto arriva alla fine del turno.';
const START_OF_TURN = ['austerity', 'liberalizzazione'];

export const isLaw = k => !!MARKET_BY_KEY[k];

export class TestBench {
  constructor(playerName, { now, onChange, figure }) {
    Object.assign(this, { playerName, now, onChange, figure });
    this.hostUid = PLAYERS[0];
    this.hostOnline = true;
    this.uid = PLAYERS[0];
    this.count = 3; // Capitalisti al tavolo
    this.die = 0; // 0 = a caso, altrimenti il risultato di ogni dado
    this.rig = ['', '', '']; // carte che escono con la Manipolazione: vuoto = a caso
    this.hint = '';
    this.ctx = { now, rand: n => (n === tools.DIE && this.die ? this.die - 1 : Math.floor(Math.random() * n)) };
    this.reset();
  }

  get caps() { return PLAYERS.slice(0, this.count); }
  get players() { return this.boss ? [...this.caps, BOSS] : this.caps; }
  get pub() { return E.withCtx(this.ctx, () => E.projectPublic(this.s)); }
  get priv() { return E.withCtx(this.ctx, () => E.projectPrivate(this.s, this.uid)); }

  // Tutte le modifiche passano da qui: su una copia, così si possono annullare e un errore non lascia tracce.
  change(fn, { undo = true } = {}) {
    const s = structuredClone(this.s);
    E.withCtx(this.ctx, () => fn(s));
    if (s.pending?.deadline) s.pending.deadline = this.now() + NO_TIMEOUT;
    s.lastActivity = this.now() + NO_TIMEOUT;
    if (undo) this.history = [...this.history.slice(1 - UNDO_MAX), this.s];
    this.s = s;
  }

  // Il nome cambiato dalle Opzioni vale subito, anche tornando indietro con Annulla.
  rename(name) {
    this.playerName = name;
    for (const s of [this.s, ...this.history]) s.players[PLAYERS[0]].name = name;
    this.onChange();
  }

  // Tavolo di partenza: i Capitalisti scelti, senza carte in mano, nessuna legge, tocca al primo.
  build() {
    return E.withCtx(this.ctx, () => {
      const s = E.createGame(PLAYERS[0], this.playerName, 'PROVA', this.figure);
      this.caps.slice(1).forEach((u, i) => E.apply(s, u, 'join', { name: `Rivale ${i + 1}`, figure: RIVALS[i] }));
      if (this.boss) E.apply(s, BOSS, 'join', { name: 'Rivale 6', figure: 'rendita-f' });
      E.apply(s, PLAYERS[0], 'start', { superUid: BOSS });
      if (this.boss) { // in partita serve essere in 7: qui si può provare anche in meno
        const p = s.players[BOSS];
        s.actionDeck.unshift(...p.hand);
        Object.assign(p, { role: 'super', coins: 0, setteh: 0, hand: [] });
        Object.assign(s, { superUid: BOSS, order: [BOSS, ...this.caps] });
      }
      this.caps.forEach((u, i) => {
        const p = s.players[u];
        s.actionDeck.unshift(...p.hand, ...s.actionDiscard.splice(0));
        Object.assign(p, { coins: 14, setteh: SETTEH[i], plus: 0, hand: [], front: tools.emptyFront(), frontCards: {}, bankrupt: false, oot: false });
        s.priv[u] = { log: [], reveal: null };
      });
      if (s.market.active) s.market.deck.unshift(s.market.active);
      Object.assign(s.market, { active: null, basePrice: 3, specBonus: 0, tesoro: 0 });
      Object.assign(s, { giro: 1, queue: [], pending: null, dice: null, log: [{ t: this.now(), text: 'Tavolo di prova pronto.' }] });
      if (this.keeper) s.market.keeper = this.keeper; // altrimenti è a caso, come in partita
      this.turnTo(s, PLAYERS[0]);
      return s;
    });
  }

  // Com'è il tavolo adesso, per ritrovarlo dopo aver ricaricato la pagina (app.js). Solo dati: le mosse annullabili si perdono.
  snapshot() { return Object.fromEntries(['s', 'uid', 'count', 'die', 'rig', 'boss', 'keeper', 'hint'].map(k => [k, this[k]])); }
  restore(saved) { Object.assign(this, saved); }

  turnTo(s, uid) {
    if (s.ground) s.ground.over = true;
    s.turnIndex = s.order.indexOf(uid);
    if (uid === s.superUid) s.turn = { uid, actionsLeft: 2, startedAt: this.now() };
    else tools.newTurn(s, uid);
  }

  reset() {
    this.s = this.build();
    this.s.lastActivity = this.now() + NO_TIMEOUT;
    this.history = [];
    this.uid = PLAYERS[0];
    this.hint = '';
  }

  // Tavolo nuovo in cui si fa il S.U.P.e.R. Mercato, con tutti i suoi poteri.
  asBoss() {
    this.boss = true;
    this.reset();
    this.uid = BOSS;
    this.change(s => this.turnTo(s, BOSS), { undo: false });
    this.hint = 'Sei il S.U.P.e.R. Mercato: prova un potere. Il risultato del dado si sceglie in “Giro e dado”, le azioni tornano con Dammi il turno.';
  }

  // Il S.U.P.e.R. Mercato si alza e torna il Mercato automatico.
  noBoss() { this.boss = false; this.reset(); }

  // Cambiare quanti si è rifà il tavolo; si resta nel ruolo che si stava provando.
  setCount(n) {
    const count = Math.min(MAX_CAPS, Math.max(MIN_CAPS, Math.floor(Number(n)) || 3));
    if (count === this.count) return;
    const wasBoss = this.uid === BOSS;
    this.count = count;
    if (wasBoss) this.asBoss(); else this.reset();
  }

  undo() {
    if (this.history.length) this.s = this.history.pop();
    if (this.keeper) this.s.market.keeper = this.keeper;
  }

  // Toglie una copia della carta dai mazzi, o ne crea una se sono finite.
  take(s, k) {
    for (const pile of [s.actionDeck, s.actionDiscard, s.market.deck, s.market.discard]) {
      const i = pile.findIndex(id => s.cards[id] === k);
      if (i < 0) continue;
      const [id] = pile.splice(i, 1);
      if (s.ground) s.ground.cards = s.ground.cards.filter(c => c.id !== id); // non è più a terra
      return id;
    }
    const id = `T${Object.keys(s.cards).length + 1}`;
    s.cards[id] = k;
    return id;
  }

  // Mette in cima al mazzo Mercato le leggi scelte per la Manipolazione, nell'ordine Carta 1, 2 e 3: si pesca dal fondo.
  stack(s) {
    const chosen = this.rig.map(k => k && this.take(s, k));
    const top = chosen.map(id => id || s.market.deck.pop()).filter(Boolean);
    s.market.deck.push(...top.reverse());
  }

  give(s, uid, k) {
    const id = this.take(s, k);
    if (k === 'capo') {
      s.actionDeck.push(id);
      s.market.tesoro ||= 5;
      tools.drawAction(s, uid, 1);
    } else s.players[uid].hand.push(id);
    return id;
  }

  // Aggiunge la carta al tavolo così com'è: in mano, oppure in vigore se è una legge.
  add(k) {
    this.change(s => {
      if (s.pending || s.queue.length) throw new E.GameError('Prima chiudi l\'azione in sospeso.');
      if (isLaw(k)) { tools.flipMarket(s, this.uid, this.take(s, k)); tools.run(s); } else this.give(s, this.uid, k);
    });
    this.hint = HINTS[k] || '';
  }

  // Rifà il tavolo e prepara la situazione in cui la carta ha effetto. Restituisce l'id della carta in mano.
  prepare(k) {
    const [me, rival] = PLAYERS;
    let card = null;
    this.reset();
    this.change(s => {
      const p = s.players[me];
      if (k === 'influencer') p.setteh = 5;
      if (k === 'congelamento') p.plus = 1;
      if (k === 'difesa') {
        for (const suit of ['querela', 'denuncia']) {
          p.front[suit] = { by: rival };
          p.frontCards[suit] = this.take(s, suit);
        }
      }
      if (k === 'etico') this.give(s, me, 'rebranding');
      if (k === 'nuovetasse') this.give(s, me, 'dividendi');
      if (!isLaw(k)) card = this.give(s, me, k);
      if (k === 'merce') {
        this.turnTo(s, rival);
        tools.flipMarket(s, rival, this.take(s, 'opi'));
      }
      if (isLaw(k)) tools.flipMarket(s, me, this.take(s, k));
      if (START_OF_TURN.includes(k)) s.queue.push({ op: 'capTurnStart', uid: me });
      tools.run(s);
    }, { undo: false });
    this.hint = HINTS[k] || 'Tocca la carta nella mano, poi Gioca la carta.';
    return k === 'capo' || k === 'merce' ? null : card;
  }

  nextRound() {
    this.change(s => {
      if (s.pending) throw new E.GameError('Prima chiudi l\'azione in sospeso.');
      s.queue = [{ op: 'giroStart' }];
      tools.run(s);
    });
  }

  giveTurn() {
    this.change(s => {
      if (s.pending) throw new E.GameError('Prima chiudi l\'azione in sospeso.');
      s.queue = [];
      this.turnTo(s, this.uid);
    });
  }

  edit(field, value) {
    if (field === 'count') return this.setCount(value);
    if (/^rig[0-2]$/.test(field)) { this.rig[field[3]] = isLaw(value) ? value : ''; return; }
    if (field === 'keeper') {
      this.keeper = value; // resta anche provando un'altra carta o ricominciando
      return this.change(s => { s.market.keeper = value; }, { undo: false });
    }
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return;
    const between = (min, max) => Math.min(max, Math.max(min, n));
    if (field === 'die') { this.die = between(0, 7); return; }
    this.change(s => {
      const p = s.players[this.uid];
      if (p.role === 'super' && ['coins', 'setteh', 'plus'].includes(field)) return;
      if (field === 'coins') p.coins = between(0, 999);
      if (field === 'setteh') { p.setteh = between(0, 99); p.plus = Math.min(p.plus, p.setteh); }
      if (field === 'plus') p.plus = Math.min(between(0, 99), p.setteh);
      if (field === 'price') s.market.basePrice = between(1, 7);
      if (field === 'giro') s.giro = between(1, 99);
      if (field === 'tesoro') s.market.tesoro = between(0, 99);
    });
  }

  // Chi deve fare qualcosa adesso.
  waitingFor() {
    const { pending: d, turn, status } = this.s;
    if (status !== 'playing') return [];
    if (!d) return [turn.uid];
    if (d.type === 'window') return d.eligible.filter(u => !d.passed.includes(u));
    return [d.type === 'trade' ? d.to : d.uid];
  }

  // Come Session.
  async send(type, params = {}) {
    this.change(s => {
      if (type === 'manipulate') this.stack(s);
      E.apply(s, this.uid, type, params, this.ctx);
    }, { undo: type !== 'declare' });
    this.onChange();
  }

  close() {}
}

// ------------------------------------------------------------------ comandi

const option = c => `<option value="${c.key}">${c.name}</option>`;
const byName = list => [...list].sort((a, b) => a.name.localeCompare(b.name)).map(option).join('');
const number = (field, label, min, max) =>
  `<label class="field"><span>${label}</span><input type="number" inputmode="numeric" min="${min}" max="${max}" data-bench="${field}"></label>`;
const button = (cmd, text, cls = '') => `<button class="btn small ${cls}" data-act="bench" data-cmd="${cmd}">${text}</button>`;

export const ANIMATIONS = {
  dice: 'Dado', diceRival: 'Dado di un rivale', mine: 'Carta giocata da te', spendGain: 'Paghi e poi incassi', pay: 'Paghi il Mercato', payRival: 'Paghi un rivale', paid: 'I rivali ti pagano', paidRival: 'Pagano un altro', point: 'Indichi un rivale', rival: 'Carta di un rivale', news: 'Nuova legge', turn: 'Tocca a te', turnRival: 'Tocca a un rivale', giro7: 'Annuncio turno 7', giro14: 'Annuncio turno 14', outcomeGood: 'Esito: hai vinto', outcomeBad: 'Esito: hai perso', outcomeRival: 'Esito di un rivale', cheque: 'Azione usata', chequesLost: 'Azioni perse',
  deal: 'Carte pescate', drawn: 'Un rivale pesca', discard: 'Carta scartata', shuffle: 'Mazzo Azione rimescolato', shuffleMarket: 'Mazzo Mercato rimescolato', coinsUp: 'Monete +3', coinsDown: 'Monete −2', settehUp: 'Un 7 in più', settehDown: 'Un 7 in meno',
  price: 'Prezzo che cambia', bankrupt: 'Bancarotta', win: 'Vittoria',
  marketUp: 'Mercato felice', marketDown: 'Mercato triste', marketWorried: 'Mercato che trema', marketTurn: 'Turno del Mercato', marketBankrupt: 'Bancarotta di un capitalista', marketLaugh: 'Usucapione per abbandono', 
  vaultChief: 'Esce il Capo della MasSETTEria', vaultTake: 'Riceve una moneta', vaultFill: 'Incassa nel forziere', vaultEmpty: 'Consegna il Tesoro', vaultFull: 'Forziere colmo',
  castIdle: 'In attesa', castTurn: 'Di turno', castJoy: 'Esulta', castAnger: 'Si arrabbia', castRuin: 'Fallisce', castWin: 'Festeggia',
  ...Object.fromEntries(TROPHIES.map(t => [`trophy_${t.id}`, t.name])),
  trophy_beer: 'Premio: la birra',
};
// ------------------------------------------------------------------ schede

const icon = d => `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${d}</svg>`;
export const TABS = {
  mercato: ['Mercato', icon('<path d="M4 12L16 4L28 12ZM7 12V25M13 12V25M19 12V25M25 12V25M3 28H29"/>')],
  tesoriere: ['Tesoriere', icon('<path d="M4 15Q4 7 11 7H21Q28 7 28 15V27H4ZM4 16H28M13 13H19V20H13Z"/>')],
  giocatori: ['Giocatori', icon('<path d="M10 11V4H22V11M6 11H26M10 11V15Q10 21 16 21Q22 21 22 15V11M5 29Q6 21 16 21Q26 21 27 29"/>')],
  carte: ['Carte', icon('<path d="M5 9L15 6L20 25L10 28ZM17 6L27 8L24 26L20 25"/>')],
  dado: ['Giro e dado', icon('<path d="M6 6H26V26H6Z"/><path stroke-width="4" d="M11 11H11.1M21 11H21.1M16 16H16.1M11 21H11.1M21 21H21.1"/>')],
  altro: ['Trofei e altro', icon('<path d="M10 4H22V13Q22 19 16 19Q10 19 10 13ZM10 7H5Q5 14 11 14M22 7H27Q27 14 21 14M16 19V25M10 28H22"/>')],
};
const PANE = Object.fromEntries(Object.entries({
  mercato: 'marketTurn marketUp marketDown marketWorried marketLaugh marketBankrupt price',
  tesoriere: 'vaultTake vaultFill vaultEmpty vaultFull vaultChief',
  giocatori: 'pay payRival paid paidRival spendGain coinsUp coinsDown settehUp settehDown point bankrupt',
  carte: 'mine rival news deal drawn discard shuffle shuffleMarket',
  dado: 'dice diceRival outcomeGood outcomeBad outcomeRival turn turnRival giro7 giro14 cheque chequesLost',
}).flatMap(([pane, ids]) => ids.split(' ').map(id => [id, pane])));
const paneOf = id => PANE[id] ?? (id.startsWith('cast') ? 'cast' : id.startsWith('trophy') ? 'trofei' : 'altro');
// Le stesse reazioni, dette con quello che fa davvero chi sta al Mercato.
const NAMES = {
  marketTurn: { moneta: 'Turno: si sfrega le mani', 'vip1-m': 'Turno: sbuccia la banana', 'vip2-m': 'Turno: si addormenta' },
  marketLaugh: { moneta: 'Usucapione: ride', 'vip1-m': 'Usucapione: alza il Setteh™', 'vip2-m': 'Usucapione: ride' },
  marketBankrupt: { moneta: 'Bancarotta: ride', 'vip1-m': 'Bancarotta: prende in giro', 'vip2-m': 'Bancarotta: urla' },
};
const fxButton = ([id, text]) => `<button class="btn small" data-act="bench" data-cmd="fx" data-fx="${id}">${text}</button>`;
const fx = pane => `<div class="fx-list">${Object.entries(ANIMATIONS).filter(([id]) => paneOf(id) === pane).map(fxButton).join('')}</div>`;
const CHANGE = '<h3>Cambia il tavolo</h3>', WATCH = '<h3>Guarda soltanto</h3>';
const bossButton = button('boss', 'Fai il S.U.P.e.R. Mercato');
const mini = (c, art) => `<button class="mini" data-act="bench" data-cmd="pick" data-key="${c.key}" aria-pressed="false" style="${art(c.key)}"><i></i><span>${c.name}</span></button>`;
const minis = (list, art) => `<div class="minis">${[...list].sort((a, b) => a.name.localeCompare(b.name)).map(c => mini(c, art)).join('')}</div>`;

// `art` (nome della carta → i suoi disegni) arriva da fuori: qui non si tocca la pagina.
export function benchHTML(art = () => '') {
  const panes = {
    mercato: `${CHANGE}
      <label class="field wide"><span>Chi fa il Mercato</span><select data-bench="keeper">${KEEPERS.map(k => `<option value="${k}">${k === KEEPERS[0] ? 'La moneta' : nameOf(k)}</option>`).join('')}</select></label>
      <div class="bench-row">${number('price', 'Prezzo base', 1, 7)}${bossButton}</div>
      <div class="bench-pane" data-slot="stand">${WATCH}${fx('mercato')}
      <p class="muted">Toccalo sul tavolo per sentire le sue frasi.</p></div>
      <p class="muted" data-slot="noStand">Lo fa un giocatore: al banco non c'è nessuno, solo i cartelli con il suo nome.</p>`,
    tesoriere: `${CHANGE}<div class="bench-row">${number('tesoro', 'Monete nel Tesoro', 0, 99)}</div>
      ${WATCH}${fx('tesoriere')}
      <p class="muted">Toccalo sul tavolo per sentire le sue frasi.</p>`,
    giocatori: `${CHANGE}
      <p>Giochi come</p><div class="row" data-slot="players"></div>
      <div class="bench-row trio">${number('coins', 'Monete', 0, 999)}${number('setteh', 'Setteh™', 0, 99)}${number('plus', 'di cui 7+', 0, 99)}</div>
      <div class="bench-row"><label class="field"><span>Capitalisti</span><select data-bench="count">${Array.from({ length: MAX_CAPS - MIN_CAPS + 1 }, (_, i) => `<option>${i + MIN_CAPS}</option>`).join('')}</select></label>${bossButton}</div>
      <p class="muted">Cambiare quanti siete, o chi fa il Mercato, rimette il tavolo da capo.</p>
      ${WATCH}
      <label class="field wide"><span>Reazioni di</span><select data-bench="cast">${Object.entries(ROSTER).map(([id, c]) => `<option value="${id}">${c.m} e ${c.f}</option>`).join('')}<option value="vip">Magnate Sponge e Commendator Krogyn</option></select></label>
      ${fx('cast')}<p>Monete e Setteh™</p>${fx('giocatori')}`,
    carte: `<input type="hidden" data-bench="card" value="">
      <div class="picked"><p data-slot="picked"></p><div class="row">${button('prepare', 'Provala', 'primary')}${button('add', 'Mettila sul tavolo')}</div></div>
      <div data-slot="rig" hidden>
        <p>Con la Manipolazione escono</p>
        ${[0, 1, 2].map(i => `<label class="field"><span>Carta ${i + 1}</span><select data-bench="rig${i}"><option value="">A caso</option>${byName(MARKET_CARDS)}</select></label>`).join('')}
        <p class="muted">Poi premi Manipolazione del Mercato. Con tre Membri della MasSETTEria si scartano e si ripesca gratis.</p>
      </div>
      <input type="search" data-bench="find" placeholder="Cerca una carta…" aria-label="Cerca una carta">
      <p>Azione</p>${minis(ACTION_CARDS, art)}<p>Mercato</p>${minis(MARKET_CARDS, art)}
      ${WATCH}${fx('carte')}
      <div data-slot="noRig"><p class="muted">Per scegliere le carte della Manipolazione:</p>${bossButton}</div>`,
    dado: `${CHANGE}
      <div class="bench-row"><label class="field"><span>Il dado fa</span><select data-bench="die"><option value="0">A caso</option>${[1, 2, 3, 4, 5, 6, 7].map(n => `<option value="${n}">Sempre ${n}</option>`).join('')}</select></label>${number('giro', 'Giro', 1, 99)}</div>
      ${WATCH}${fx('dado')}`,
    altro: `${WATCH}${fx('altro')}<p>Trofei <span class="muted">(non conquisti nulla)</span></p>${fx('trofei')}`,
  };
  return `<div class="bench-tabs">${Object.entries(TABS).map(([id, [name, svg]]) => `<button data-act="bench" data-cmd="tab" data-bench-tab="${id}" aria-pressed="false">${svg}<span>${name}</span></button>`).join('')}</div>
    <p class="bench-hint" data-slot="hint" role="status"></p>
    ${Object.entries(panes).map(([id, html]) => `<section class="bench-pane" data-pane="${id}" hidden>${html}</section>`).join('')}
    <div class="bench-commands">${button('again', 'Rivedi')}${button('fxStop', 'Ferma')}${button('undo', 'Annulla')}${button('turn', 'Dammi il turno')}${button('round', 'Prossimo giro')}${button('reset', 'Ricomincia')}</div>`;
}

const ALL = Object.fromEntries([...ACTION_CARDS, ...MARKET_CARDS].map(c => [c.key, c.name]));
// Aggiorna ciò che dipende dalla scheda aperta, dalla carta scelta e dall'ultima animazione vista.
export function paintTabs(el, { tab, card, seen }) {
  for (const b of el.querySelectorAll('[data-bench-tab]')) b.setAttribute('aria-pressed', b.dataset.benchTab === tab);
  for (const s of el.querySelectorAll('[data-pane]')) s.hidden = s.dataset.pane !== tab;
  for (const b of el.querySelectorAll('.mini')) b.setAttribute('aria-pressed', b.dataset.key === card);
  el.querySelector('[data-bench="card"]').value = card;
  el.querySelector('[data-slot="picked"]').textContent = ALL[card];
  const again = el.querySelector('[data-cmd="again"]');
  again.disabled = !seen;
  again.title = seen ? `Rivedi: ${ANIMATIONS[seen]}` : '';
}
export function findCard(el, text) {
  const words = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const b of el.querySelectorAll('.mini')) b.hidden = !words(b.textContent).includes(words(text.trim()));
}

export function paintBench(el, bench, esc) {
  const { s, uid } = bench;
  const waiting = bench.waitingFor();
  el.querySelector('[data-slot="hint"]').textContent = bench.hint;
  const players = bench.players.map(u => `<button class="btn small" data-act="bench" data-cmd="as" data-uid="${u}" aria-pressed="${u === uid}">${esc(s.players[u].name)}${u === s.superUid ? ' (Mercato)' : ''}${waiting.includes(u) ? ' <span class="todo">tocca qui</span>' : ''}</button>`).join('');
  const slot = el.querySelector('[data-slot="players"]');
  if (slot.dataset.html !== players) { slot.dataset.html = players; slot.innerHTML = players; }
  const p = s.players[uid];
  const values = { coins: p.coins, setteh: p.setteh, plus: p.plus, price: s.market.basePrice, giro: s.giro, tesoro: s.market.tesoro, die: bench.die, keeper: s.market.keeper, count: bench.count, rig0: bench.rig[0], rig1: bench.rig[1], rig2: bench.rig[2] };
  el.querySelector('[data-slot="rig"]').hidden = !bench.boss;
  el.querySelector('[data-slot="noRig"]').hidden = bench.boss;
  el.querySelector('[data-slot="stand"]').hidden = bench.boss;
  el.querySelector('[data-slot="noStand"]').hidden = !bench.boss;
  el.querySelector('[data-bench="keeper"]').disabled = bench.boss;
  for (const boss of el.querySelectorAll('[data-cmd="boss"], [data-cmd="noBoss"]')) {
    boss.dataset.cmd = bench.boss ? 'noBoss' : 'boss';
    boss.textContent = bench.boss ? 'Togli il S.U.P.e.R. Mercato' : 'Fai il S.U.P.e.R. Mercato';
  }
  for (const [id, names] of Object.entries(NAMES)) el.querySelector(`[data-fx="${id}"]`).textContent = names[s.market.keeper ?? KEEPERS[0]];
  el.querySelector('[data-bench-tab="giocatori"]').classList.toggle('waiting', waiting.some(u => u !== uid)); // qualcun altro deve rispondere
  for (const [field, value] of Object.entries(values)) {
    const input = el.querySelector(`[data-bench="${field}"]`);
    if (input !== document.activeElement) input.value = value;
  }
  el.querySelector('[data-cmd="undo"]').disabled = !bench.history.length;
}
