// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Motore delle regole del Setteh™.
// Lo stato completo (mani, mazzi) vive solo nel browser che ospita la partita; `project*` produce le viste
// pubblica e private. Tutto è sincrono e serializzabile in JSON: il flusso di gioco è
// una coda di task (`s.queue`) che si ferma quando serve un input (`s.pending`).

import { ACTION_CARDS, MARKET_CARDS, ACTION_BY_KEY, MARKET_BY_KEY, discardGain } from './cards.js';
import { FIGURES, freeFigure, known, nameOf, KEEPERS } from '../personaggi/roster.js';

const MAX_PLAYERS = 7;
const START_COINS = 14;
const HAND_SIZE = 3;
const ASSESSMENT = 14; // da questo giro si perde metà delle monete, più una
const ACTIONS = 3; // a turno, per i Capitalisti
const REACTION_MS = 10_000;
const TRADE_MS = 60_000;
const DRAW_MS = 20_000; // poi le carte arrivano da sole, così nessuno resta ad aspettare
const CAPRO_MS = 30_000;
const QUICK_MS = 20_000; // per scegliere contro chi va la carta rapida annunciata
const QUICK_REGRETS = 2; // quante volte ci si può ripensare nel turno di un altro: poi non si ferma più il gioco
const AFK_MS = 180_000;
const LOG_MAX = 80;

class GameError extends Error {}

// Contesto della singola chiamata (orario e generatore casuale). apply() è sincrono,
// quindi una variabile di modulo è sicura anche con richieste concorrenti.
let CTX = { now: () => Date.now(), rand: n => Math.floor(Math.random() * n) };

function fail(msg) { throw new GameError(msg); }
function check(cond, msg) { if (!cond) fail(msg); }

// ---------------------------------------------------------------- utilità

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = CTX.rand(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const mon = n => `${n} monet${n === 1 ? 'a' : 'e'}`;

const DIE = 7;
function rollDie() { return CTX.rand(DIE) + 1; }
function key(s, id) { return s.cards[id]; }
function name(s, uid) { return uid === 'market' ? 'il Mercato' : (s.players[uid]?.name ?? '?'); }
function cardName(s, id) {
  const k = key(s, id);
  return (ACTION_BY_KEY[k] || MARKET_BY_KEY[k]).name;
}

function log(s, text, to) {
  if (to) {
    const p = s.priv[to] || (s.priv[to] = { log: [], reveal: null });
    p.log.push({ t: CTX.now(), text });
    if (p.log.length > LOG_MAX) p.log.shift();
  } else {
    s.log.push({ t: CTX.now(), text });
    if (s.log.length > LOG_MAX) s.log.shift();
  }
}

function next(s, ...tasks) { s.queue.unshift(...tasks); }

const isCap = (s, uid) => s.players[uid]?.role === 'cap';
const alive = (s, uid) => isCap(s, uid) && !s.players[uid].bankrupt;
const aliveCaps = s => s.seats.filter(uid => alive(s, uid));
const activeMarket = s => (s.market.active ? key(s, s.market.active) : null);

// Capitalisti vivi in senso orario a partire da `uid` (incluso).
function clockwiseFrom(s, uid) {
  const caps = s.seats.filter(u => isCap(s, u));
  const i = caps.indexOf(uid);
  const ordered = [...caps.slice(i), ...caps.slice(0, i)];
  return ordered.filter(u => u === uid || alive(s, u));
}

function leftOf(s, uid) {
  const ring = clockwiseFrom(s, uid).filter(u => alive(s, u));
  return ring.length > 1 ? ring[1] : null;
}

// I Setteh™+ non sono Setteh™: contano solo per tasse e vittoria e nessun effetto li tocca se non li cita.
function frozen(s) { return activeMarket(s) === 'congelamento'; }
const plain = p => p.setteh - p.plus;

// Chi ha più (o meno) Setteh™. A pari merito, il primo alla sinistra di chi gioca la carta.
function richest(s, uid) {
  const [, ...others] = clockwiseFrom(s, uid);
  const max = Math.max(0, ...others.map(o => plain(s.players[o])));
  return max > 0 ? others.find(o => plain(s.players[o]) === max) : null;
}
function poorest(s, uid, self = true) {
  const [me, ...others] = clockwiseFrom(s, uid);
  const all = self ? [...others, me] : others;
  const min = Math.min(...all.map(o => plain(s.players[o])));
  return all.find(o => plain(s.players[o]) === min) ?? null;
}

// ---------------------------------------------------------------- economia

function price(s) {
  let p = s.market.basePrice;
  const a = activeMarket(s);
  if (a === 'moda') p += 1;
  if (a === 'sopravvalutato') p -= 1;
  if (a === 'speculativa') p += s.market.specBonus;
  return Math.max(1, p);
}

// Con l'OPI vale 5 solo il primo Setteh™ venduto al Mercato nel turno; gli altri vanno a prezzo normale.
function marketSellPrice(s, plus) {
  if (plus) return price(s) * 2; // l'OPI non cita i Setteh™+
  return activeMarket(s) === 'opi' && !s.turn.opiUsed ? 5 : price(s);
}

// Quando la stessa mossa fa spendere e guadagnare, il tavolo mostra i due passaggi separati: si segna qui
// quanto è stato pagato prima (`first`) o dopo (`last`). I conti non cambiano.
let flow = null; // quello della mossa in corso
function split(s, phase, uid, coins) {
  if (!flow || s.flow !== flow) flow = s.flow = { n: (s.flow?.n || 0) + 1, first: {}, last: {} };
  flow[phase][uid] = (flow[phase][uid] || 0) + coins;
}

// Le monete passate da un Capitalista a un altro nella mossa in corso: al tavolo si vede chi le spinge e verso chi.
let given = null;
function passed(s, from, to, coins) {
  if (coins <= 0 || typeof to !== 'string' || !s.players[to] || !alive(s, to)) return;
  if (!given || s.given !== given) given = s.given = { n: (s.given?.n || 0) + 1, list: [] };
  const same = given.list.find(g => g.from === from && g.to === to);
  if (same) same.coins += coins; else given.list.push({ from, to, coins });
}

function receive(s, uid, amount, why) {
  if (amount <= 0 || !alive(s, uid)) return;
  const p = s.players[uid];
  p.coins += amount;
  if (why) log(s, `${p.name} riceve ${mon(amount)} (${why}).`);
  if (amount > 2 && activeMarket(s) === 'nuovetasse') {
    p.coins -= 1;
    split(s, 'last', uid, 1);
    log(s, `${p.name} paga 1 moneta di Nuove Tasse.`);
  }
}

function credit(s, to, amount) {
  if (to === 'market' || amount <= 0) return;
  if (to === 'tesoro') { s.market.tesoro += amount; return; }
  if (to.massetteria) { s.players[to.massetteria].front.massetteria.coins += amount; return; }
  if (alive(s, to)) s.players[to].coins += amount;
}

// Quanto si deve vendere per pagare `amount`: prima i Setteh™ a metà prezzo, poi i Setteh™+ a prezzo pieno.
function debtSale(s, p, amount) {
  const half = Math.ceil(price(s) / 2), full = price(s);
  const need = (coins, unit, have) => Math.min(have, Math.max(0, Math.ceil((amount - coins) / unit)));
  const normal = need(p.coins, half, plain(p));
  const plus = need(p.coins + normal * half, full, frozen(s) ? 0 : p.plus);
  const coins = p.coins + normal * half + plus * full;
  return { half, full, normal, plus, left: coins - amount, enough: coins >= amount };
}

// Pagamento: se le monete non bastano si vendono i Setteh™, poi c'è la BANCAROTTA.
// Chi ha davanti il Capro Espiatorio versa quello che ha e decide del resto appena finito l'effetto in corso.
function pay(s, uid, amount, to = 'market', why) {
  if (amount <= 0 || !alive(s, uid)) return true;
  const p = s.players[uid];
  if (p.coins < amount && p.front.capro) {
    log(s, `${p.name} deve pagare ${mon(amount)}${why ? ` (${why})` : ''} e ne ha ${p.coins}: decide se usare il Capro Espiatorio.`);
    const owed = amount - p.coins;
    credit(s, to, p.coins);
    passed(s, uid, to, p.coins);
    p.coins = 0;
    next(s, { op: 'caproDebt', uid, owed, to, why: why || null, by: s.culprit ?? null });
    return true;
  }
  if (p.coins < amount) {
    const sale = debtSale(s, p, amount);
    if (sale.normal) log(s, `📉 ${p.name} è in debito: vende ${sale.normal} Setteh™ al Mercato a metà prezzo, ${mon(sale.half)} l'uno.`);
    if (sale.plus) log(s, `📉 ${p.name} è in debito: vende ${sale.plus} Setteh™+ al Mercato al prezzo di mercato, ${mon(sale.full)} l'uno.`);
    p.setteh -= sale.normal + sale.plus;
    sold(s, uid, sale.normal + sale.plus);
    p.plus -= sale.plus;
    p.coins = sale.left + amount;
  }
  if (p.coins >= amount) {
    p.coins -= amount;
    credit(s, to, amount);
    passed(s, uid, to, amount);
    if (why) log(s, `${p.name} paga ${mon(amount)} ${to === 'market' ? 'al Mercato' : to === 'tesoro' ? 'nel Tesoro' : typeof to === 'string' ? `a ${name(s, to)}` : 'alla MasSETTEria'} (${why}).`);
    return true;
  }
  bankrupt(s, uid, to, why);
  return false;
}

// Per i trofei: quanti Setteh™ ha venduto ognuno in questa partita, e quanti altri ha mandato in bancarotta.
function sold(s, uid, n) { s.players[uid].sold = (s.players[uid].sold || 0) + n; }
// Quello che si paga dentro `effect` è colpa di `uid`, anche se le monete vanno al Mercato.
function blame(s, uid, effect) {
  s.culprit = uid;
  try { return effect(); } finally { delete s.culprit; }
}

function bankrupt(s, uid, to, why) {
  const p = s.players[uid];
  log(s, `💥 ${p.name} non può pagare${why ? ` (${why})` : ''}: BANCAROTTA!`);
  p.fell = why; // per le statistiche
  p.broke = true;
  const by = typeof to === 'string' && s.players[to] ? to : s.culprit;
  if (by && by !== uid && isCap(s, by)) s.players[by].ruined = (s.players[by].ruined || 0) + 1;
  eliminate(s, uid, to);
}

// Fuori dal gioco: monete al creditore, carte agli scarti, Setteh™ rimasti al Mercato.
function eliminate(s, uid, to = 'market') {
  const p = s.players[uid];
  credit(s, to, p.coins);
  passed(s, uid, to, p.coins);
  p.coins = 0;
  p.bankrupt = true;
  s.actionDiscard.push(...p.hand);
  p.hand = [];
  for (const [k, id] of Object.entries(p.frontCards)) {
    if (k === 'massetteria') {
      s.market.tesoro += p.front.massetteria.coins;
      s.market.discard.push(id);
    } else s.actionDiscard.push(id);
  }
  p.frontCards = {};
  p.front = emptyFront();
  p.setteh = 0; p.plus = 0;
}

// Sposta Setteh™, oppure Setteh™+ se `plus`. from/to: uid o 'market'. Restituisce quanti ne ha spostati.
function moveSetteh(s, from, to, n, plus = false) {
  let moved = 0;
  const src = from === 'market' ? null : s.players[from];
  for (let i = 0; i < n; i++) {
    if (src) {
      if (plus ? src.plus < 1 || frozen(s) : plain(src) < 1) break;
      src.setteh--; if (plus) src.plus--;
    }
    if (to !== 'market' && alive(s, to)) { s.players[to].setteh++; if (plus) s.players[to].plus++; }
    moved++;
  }
  return moved;
}

// ---------------------------------------------------------------- mazzi

// Le carte giocate restano a terra, in vista di tutti, finché chi gioca non passa il turno.
// Se il turno finisce da solo restano fino alla mossa successiva, così si leggono anche le ultime.
// È solo ciò che si vede: per le regole ogni carta è già negli scarti o davanti al giocatore.
function lay(s, uid, id) {
  if (!s.ground || s.ground.over) clearGround(s);
  s.ground.cards.push({ id, uid });
}
function clearGround(s) { s.ground = { cards: [], over: false }; }
function freeDiscard(s) {
  const down = new Set(s.ground?.cards.map(c => c.id));
  return s.actionDiscard.filter(id => !down.has(id));
}

function drawAction(s, uid, n) {
  const p = s.players[uid];
  if (!alive(s, uid)) return;
  const gather = () => { // gli scarti tornano nel mazzo; le carte ancora a terra nel turno restano dove sono
    const free = freeDiscard(s);
    s.actionDiscard = s.actionDiscard.filter(id => !free.includes(id));
    s.actionDeck = shuffle([...s.actionDeck, ...free]);
    return free.length;
  };
  let chief = null; // il Capo entra nel mazzo rimescolato solo a fine pescata: non può uscire due volte di fila
  for (let i = 0; i < n; i++) {
    if (!s.actionDeck.length) {
      if (!gather()) break;
      log(s, 'Il mazzo Azioni viene rimescolato.');
    }
    const id = s.actionDeck.pop();
    if (key(s, id) === 'capo') {
      const t = s.market.tesoro;
      s.market.tesoro = 0;
      chief = id;
      p.chief = true;
      log(s, `👑 ${p.name} pesca il Capo della MasSETTEria e incassa il Tesoro MasSETTEonico (${mon(t)})!`);
      if (t > 0) receive(s, uid, t);
      if (s.ground?.over) clearGround(s); // a turno finito si raccolgono anche le carte a terra
      gather();
      log(s, 'Il Capo e tutti gli scarti tornano nel mazzo Azioni.');
      n++;
      continue;
    }
    p.hand.push(id);
    log(s, `Hai pescato: ${cardName(s, id)}.`, uid);
  }
  if (chief) s.actionDeck.splice(CTX.rand(s.actionDeck.length + 1), 0, chief);
}

function mustDraw(s, uid) {
  return alive(s, uid) && s.players[uid].hand.length < HAND_SIZE && (s.actionDeck.length > 0 || freeDiscard(s).length > 0);
}

function refillHand(s, uid) {
  const p = s.players[uid];
  if (!alive(s, uid) || p.hand.length >= HAND_SIZE) return;
  if (s.ground) s.ground.over = true; // si pesca a turno finito
  drawAction(s, uid, HAND_SIZE - p.hand.length);
}

function drawMarket(s) {
  if (!s.market.deck.length) {
    if (!s.market.discard.length) return null;
    s.market.deck = shuffle(s.market.discard);
    s.market.discard = [];
    log(s, 'Il mazzo Mercato viene rimescolato.');
  }
  return s.market.deck.pop();
}

// Il turno di un Capitalista: con la Liberalizzazione ha un'azione in più.
function newTurn(s, uid) {
  const extra = activeMarket(s) === 'liberalizzazione';
  s.turn = { uid, actionsLeft: ACTIONS + (extra ? 1 : 0), extra, traded: false, futureDone: false, startedAt: CTX.now() };
}

const playableLaw = (s, id) => key(s, id) !== 'massetteria';

// Attiva una Carta Mercato. `flipper` è chi l'ha fatta girare (uid o 'super').
function activateMarket(s, id, flipper, owner) {
  const k = key(s, id);
  // Le ultime carte girate, numerate: ognuno le vede a schermo una per una, anche quando ne esce più di una insieme.
  const shown = s.market.shown ?? [];
  s.market.shown = [...shown, { n: (shown.at(-1)?.n ?? 0) + 1, key: k }].slice(-4);
  if (k === 'massetteria') {
    owner = owner || (alive(s, flipper) ? flipper : null);
    if (!owner || !alive(s, owner)) {
      s.market.discard.push(id);
      log(s, 'Una carta MasSETTEria viene girata ma non ha un Capitalista a cui legarsi: scartata.');
      return;
    }
    const o = s.players[owner];
    if (o.front.massetteria) {
      const coins = o.front.massetteria.coins;
      s.market.tesoro += coins;
      s.market.deck.unshift(o.frontCards.massetteria); // in fondo al mazzo
      log(s, `🔺 ${o.name} aveva già una MasSETTEria: la prima va in fondo al mazzo e ${mon(coins)} nel Tesoro.`);
    }
    o.front.massetteria = { coins: 0, left: 5 };
    o.frontCards.massetteria = id;
    log(s, `🔺 ${o.name} diventa Membro della MasSETTEria.`);
    return;
  }
  if (s.market.active) s.market.discard.push(s.market.active);
  s.market.active = id;
  log(s, `📜 Nuova Carta Mercato attiva: «${cardName(s, id)}».`);
  // Vale subito anche per chi è di turno, una volta sola per turno.
  const t = s.turn;
  if (k === 'liberalizzazione' && isCap(s, t.uid) && alive(s, t.uid) && !t.extra && !t.ending) {
    t.extra = true;
    t.actionsLeft++;
    log(s, `➕ ${name(s, t.uid)} ha un'azione in più in questo turno.`);
  }
}

function flipMarket(s, uid, id) {
  id = id || drawMarket(s);
  if (!id) { log(s, 'Il mazzo Mercato è vuoto.'); return; }
  activateMarket(s, id, uid);
  if (alive(s, uid)) openWindow(s, 'flip', { flipper: uid });
}

// ---------------------------------------------------------------- finestre di reazione

function reactionCards(s, uid, kind) {
  const p = s.players[uid];
  return p.hand.filter(id => ACTION_BY_KEY[key(s, id)].reaction === kind);
}

// Può giocare una carta ⚡ adesso? Nel proprio turno costa un'azione,
// nel turno altrui consuma il "fuori turno" del giro.
function canSpendCard(s, uid) {
  if (!alive(s, uid)) return false;
  if (s.turn.uid === uid) return s.turn.actionsLeft > 0;
  return !s.players[uid].oot;
}

function spendCard(s, uid) {
  if (s.turn.uid === uid) { s.turn.actionsLeft--; s.turn.declared = false; }
  else s.players[uid].oot = true;
}

const LAW_MS = 7000; // la carta girata resta a schermo: il tempo per rispondere non si consuma mentre la si legge
function openWindow(s, kind, extra = {}) {
  const eligible = aliveCaps(s).filter(uid =>
    uid !== extra.flipper && canSpendCard(s, uid) && reactionCards(s, uid, kind).length > 0);
  if (!eligible.length) return;
  s.pending = { type: 'window', kind, deadline: CTX.now() + REACTION_MS + (kind === 'flip' ? LAW_MS : 0), eligible, passed: [], ...extra };
}

function closeWindowIfDone(s) {
  const w = s.pending;
  if (w?.type === 'window' && w.eligible.every(u => w.passed.includes(u) || !canSpendCard(s, u)))
    s.pending = null;
}

// ---------------------------------------------------------------- task

const TASKS = {
  giroStart(s) {
    s.giro++;
    s.turnIndex = 0;
    for (const uid of s.seats) s.players[uid].oot = false;
    log(s, `═══ GIRO ${s.giro}${s.giro === 7 ? ' — da ora le tasse raddoppiano!' : s.giro === ASSESSMENT ? ' — da ora c\'è l\'Assessment!' : ''} ═══`);
    if (s.superUid) next(s, { op: 'superTurnStart' });
    else next(s, { op: 'marketAuto' });
  },

  marketAuto(s) {
    s.turn = { uid: 'market', actionsLeft: 0 };
    next(s, { op: 'taxes' }, { op: 'rollPrice' }, { op: 'nextTurn' });
  },

  superTurnStart(s) {
    s.turn = { uid: s.superUid, actionsLeft: 2, startedAt: CTX.now() };
    log(s, `🏛️ Turno del S.U.P.e.R. Mercato (${name(s, s.superUid)}).`);
    next(s, { op: 'taxes' }, { op: 'superCheck' }, { op: 'rollPrice' });
  },

  superCheck(s) {
    if (aliveCaps(s).every(u => s.players[u].setteh === 0))
      return finish(s, s.superUid, 'Il S.U.P.e.R. Mercato possiede tutti i Setteh™: Egemone dei Setteh™!', 'mercato');
  },

  rollPrice(s) {
    s.market.specBonus = 0;
    if (s.market.crackNext) {
      s.market.crackNext = false;
      s.market.basePrice = 1;
      log(s, '📉 Crack Finanziario: il prezzo di mercato crolla a 1.');
      return;
    }
    next(s, { op: 'roll', purpose: 'Prezzo di mercato', by: 'market', then: { op: 'setPrice' } });
  },

  setPrice(s) {
    s.market.basePrice = s.dice.value;
    log(s, `💲 Prezzo di mercato del giro: ${price(s)}.`);
  },

  // TorOrso: `boss` e non `uid`, perché il S.U.P.e.R. Mercato non è un Capitalista in gioco.
  torOrsoResolve(s, { side }) {
    const how = torOrso(side, s.dice.value);
    if (how === 'sette') {
      log(s, '🐂🐻 TorOrso: è uscito 7, ogni Capitalista perde un Setteh™.');
      for (const u of aliveCaps(s)) moveSetteh(s, u, 'market', 1);
    } else if (how === 'ok') {
      log(s, `🐂🐻 TorOrso: il S.U.P.e.R. Mercato indovina (${side}), ogni Capitalista versa 1 moneta nel Tesoro.`);
      for (const u of aliveCaps(s)) pay(s, u, 1, 'tesoro', 'TorOrso');
    } else {
      log(s, `🐂🐻 TorOrso: il S.U.P.e.R. Mercato sbaglia (${side}), ogni Capitalista riceve 2 monete.`);
      for (const u of aliveCaps(s)) receive(s, u, 2);
    }
  },

  taxes(s) {
    // Si comincia davvero con 14 monete: la prima riscossione arriva quando tutti hanno giocato.
    if (s.giro === 1) return log(s, '🎁 Primo giro: niente tasse.');
    next(s, { op: 'taxesDue' }); // dopo l'eventuale scelta sul Capro Espiatorio
    // Prima l'Assessment per tutti: Paradiso Fiscale e MasSETTEria valgono solo per le tasse che seguono.
    if (s.giro >= ASSESSMENT) for (const uid of aliveCaps(s)) {
      const p = s.players[uid];
      const lost = Math.floor(p.coins / 2);
      p.coins -= lost;
      log(s, `🏦 Assessment: ${p.name} perde ${mon(lost)}, la metà.`);
      pay(s, uid, 1, 'market', 'Assessment');
    }
  },

  taxesDue(s) {
    const rate = s.giro >= 7 ? 2 : 1;
    const extra = activeMarket(s) === 'alternativo' ? 2 : 0;
    for (const uid of aliveCaps(s)) {
      const p = s.players[uid];
      if (!alive(s, uid)) continue;
      if (p.front.massetteria) {
        // Non dipende dagli altri giocatori, quindi può aspettare la fine delle tasse.
        next(s, { op: 'massetteriaPaid', uid });
        pay(s, uid, 1, { massetteria: uid }, 'MasSETTEria');
        continue;
      }
      const counted = p.setteh - (frozen(s) ? p.plus : 0);
      const tax = counted * rate + extra;
      if (tax <= 0) continue; // niente da pagare: il Paradiso Fiscale resta davanti al giocatore
      if (p.front.paradiso) {
        s.actionDiscard.push(p.frontCards.paradiso);
        delete p.frontCards.paradiso;
        p.front.paradiso = false;
        log(s, `🏝️ ${p.name} usa il Paradiso Fiscale e non paga ${mon(tax)} di tasse.`);
        continue;
      }
      pay(s, uid, tax, 'market', 'tasse');
    }
  },

  massetteriaPaid(s, { uid }) {
    const p = s.players[uid];
    const m = p.front.massetteria;
    if (!m) return; // è fallito
    m.left--;
    log(s, `🔺 ${p.name}: la MasSETTEria sostituisce le tasse (${m.left} riscossioni rimaste).`);
    if (m.left > 0) return;
    s.market.tesoro += m.coins;
    s.market.discard.push(p.frontCards.massetteria);
    delete p.frontCards.massetteria;
    p.front.massetteria = null;
    log(s, `🔺 La MasSETTEria di ${p.name} si chiude: ${mon(m.coins)} nel Tesoro MasSETTEonico.`);
  },

  // Un debito che le monete non coprono, con il Capro Espiatorio davanti: decide il giocatore.
  caproDebt(s, { uid, owed, to, why, by }) {
    if (!alive(s, uid)) return;
    const p = s.players[uid];
    if (!p.front.capro || p.coins >= owed) return void blame(s, by, () => pay(s, uid, owed, to, why));
    s.pending = { type: 'choice', kind: 'capro', uid, owed, to, why, by: by ?? null, deadline: CTX.now() + CAPRO_MS };
  },

  caproResolve(s, { uid, owed, to, why, by, option }) {
    const p = s.players[uid];
    s.actionDiscard.push(p.frontCards.capro);
    delete p.frontCards.capro;
    p.front.capro = false;
    if (option === 'sell') {
      log(s, `${p.name} rinuncia al Capro Espiatorio e paga con i suoi Setteh™.`);
      return void blame(s, by, () => pay(s, uid, owed, to, why));
    }
    log(s, `🐐 ${p.name} usa il Capro Espiatorio: ${plain(p) ? `perde ${plain(p)} Setteh™, ` : ''}il debito si azzera e riceve 4 monete.`);
    p.setteh = p.plus;
    p.coins += 4;
  },

  nextTurn(s) {
    s.turnIndex++;
    while (s.turnIndex < s.order.length && !alive(s, s.order[s.turnIndex])) s.turnIndex++;
    if (s.turnIndex >= s.order.length) return next(s, { op: 'giroStart' });
    next(s, { op: 'capTurnStart', uid: s.order[s.turnIndex] });
  },

  capTurnStart(s, { uid }) {
    const p = s.players[uid];
    const a = activeMarket(s);
    s.market.specBonus = 0;
    newTurn(s, uid);
    log(s, `▶️ Turno di ${p.name}.`);
    if (p.coins === 77) return finish(s, uid, `${p.name} possiede esattamente 77 monete: vittoria per Ricchezza!`, 'monete');
    if (p.setteh === 7) return finish(s, uid, `${p.name} possiede esattamente 7 Setteh™: vittoria per Accumulo!`, 'sette');
    if (a === 'austerity') next(s, { op: 'austerity', uid });
  },

  austerity(s, { uid }) {
    s.pending = { type: 'choice', kind: 'austerity', uid };
  },

  cultoResolve(s, { uid }) {
    const v = s.dice.value;
    const left = leftOf(s, uid);
    if (v <= 3 || !left) return log(s, `🙏 ${name(s, uid)} supera il test di fede e non vende.`);
    const cost = v === 7 ? 7 : 1;
    next(s, { op: 'sevenSold', uid, target: left, text: `🙏 ${name(s, uid)} cede un Setteh™ a ${name(s, left)} (Culto del 7).` });
    pay(s, left, cost, uid, 'Culto del 7');
  },

  endTurn(s) {
    if (s.ground) s.ground.over = true;
    const uid = s.turn.uid;
    if (uid === s.superUid) return next(s, { op: 'nextTurn' });
    const effects = [];
    if (alive(s, uid)) {
      const a = activeMarket(s);
      if (a) effects.push({ op: 'endEffect', uid, card: a });
      effects.push({ op: 'endCleanup', uid });
    }
    next(s, ...effects, { op: 'nextTurn' });
  },

  endEffect(s, { uid, card }) {
    if (!alive(s, uid)) return;
    const p = s.players[uid];
    const others = aliveCaps(s).filter(u => u !== uid);
    switch (card) {
      case 'monopolio':
        if (plain(p) >= 3) {
          log(s, `🎩 Monopolio Temporaneo: tutti pagano 1 moneta a ${p.name}.`);
          for (const o of others) pay(s, o, 1, uid);
        }
        break;
      case 'influencer':
        if (plain(p) > 0 && others.every(o => plain(s.players[o]) < plain(p))) receive(s, uid, 3, 'Influencer');
        break;
      case 'culto':
        if (plain(p) > 0 && others.length)
          next(s, { op: 'roll', purpose: 'Test di fede (Culto del 7)', by: uid, then: { op: 'cultoResolve', uid } });
        break;
      case 'scoppia':
        if (plain(p) >= 2) {
          moveSetteh(s, uid, 'market', 1);
          const gain = Math.ceil(price(s) / 2);
          log(s, `🫧 La bolla scoppia: ${p.name} svende un Setteh™ per ${mon(gain)}.`);
          receive(s, uid, gain);
        }
        break;
      case 'scandalo':
        if (plain(p) > 0) pay(s, uid, plain(p), 'market', 'Scandalo sul Setteh');
        break;
      case 'affidabile':
        if (plain(p) > 0) receive(s, uid, plain(p), 'Il Setteh è affidabile');
        break;
      case 'liquidazione': {
        if (!others.length) break;
        const target = poorest(s, uid, false);
        if (plain(p) > 0) {
          moveSetteh(s, uid, target, 1);
          log(s, `📦 Liquidazione Forzata: ${p.name} cede un Setteh™ a ${name(s, target)}.`);
        } else {
          next(s, { op: 'roll', purpose: 'Liquidazione Forzata', by: uid, then: { op: 'liquidazioneResolve', uid, target } });
        }
        break;
      }
      case 'arte':
        if (plain(p) > 0 && others.length)
          next(s, { op: 'roll', purpose: 'Il 7 è Arte', by: uid, then: { op: 'arteResolve', uid } });
        break;
      case 'usucapione':
        if (!s.turn.traded) {
          if (plain(p) > 0) {
            moveSetteh(s, uid, 'market', 1);
            s.market.laughs = (s.market.laughs || 0) + 1; // al tavolo il Mercato ride
            log(s, `🏚️ Usucapione: ${p.name} non ha fatto compravendite e perde un Setteh™.`);
          } else pay(s, uid, 2, 'market', 'Usucapione');
        }
        break;
      case 'esproprio':
        if (plain(p) > 0)
          next(s, { op: 'roll', purpose: 'Esproprio', by: uid, then: { op: 'esproprioResolve', uid } });
        break;
    }
  },

  liquidazioneResolve(s, { uid, target }) {
    pay(s, uid, s.dice.value, alive(s, target) ? target : 'market', 'Liquidazione Forzata');
  },

  arteResolve(s, { uid }) {
    const ring = clockwiseFrom(s, uid);
    const target = ring[(s.dice.value - 1) % ring.length];
    if (target === uid || !alive(s, target)) return log(s, `🎨 Il 7 è Arte: il dado indica ${name(s, uid)} stesso, nessuna vendita.`);
    next(s, { op: 'sevenSold', uid, target, text: `🎨 ${name(s, uid)} vende un Setteh™ d'arte a ${name(s, target)}.` });
    pay(s, target, 5, uid, 'Il 7 è Arte');
  },

  // Il Setteh™ venduto per forza passa di mano solo dopo che il debito è chiuso.
  sevenSold(s, { uid, target, text }) {
    if (alive(s, target) && moveSetteh(s, uid, target, 1)) log(s, text);
  },

  esproprioResolve(s, { uid }) {
    const moved = moveSetteh(s, uid, 'market', s.dice.value);
    sold(s, uid, moved);
    log(s, `🏛️ Esproprio: ${name(s, uid)} vende ${moved} Setteh™ al Mercato a 3 monete l'uno.`);
    receive(s, uid, moved * 3);
  },

  endCleanup(s, { uid }) {
    const p = s.players[uid];
    for (const k of ['querela', 'denuncia']) {
      if (p.front[k]) {
        s.actionDiscard.push(p.frontCards[k]);
        delete p.frontCards[k];
        p.front[k] = null;
      }
    }
    // Chi gioca pesca con le sue mani dal mazzo; i bot non fanno aspettare.
    if (p.bot) refillHand(s, uid);
    else if (mustDraw(s, uid)) s.pending = { type: 'draw', uid, deadline: CTX.now() + DRAW_MS };
  },

  roll(s, { purpose, by, then }) {
    const v = rollDie();
    s.dice = { value: v, rolled: v, purpose, by, mods: [], at: CTX.now() };
    log(s, `🎲 ${name(s, by)} tira il dado (${purpose}): ${v}.`);
    next(s, then);
    openWindow(s, 'dice');
  },

  borsaResolve(s, { uid, bet }) {
    const v = s.dice.value;
    if (v === 7) {
      log(s, `🍀 ${name(s, uid)} fa 7 in Borsa: riprende ${mon(bet)} e ne vince 7!`);
      receive(s, uid, bet + 7);
    } else if (v % 2 === 0) {
      log(s, `📈 ${name(s, uid)} vince in Borsa: incassa ${mon(bet * 2)}!`);
      receive(s, uid, bet * 2);
    } else log(s, `📉 ${name(s, uid)} perde ${mon(bet)} in Borsa.`);
  },

  takeoverResolve(s, { uid, target }) {
    const free = s.dice.value === 7;
    if (s.dice.value % 2 && !free) return log(s, 'Take-over fallito (dispari).');
    if (!alive(s, target) || plain(s.players[target]) < 1) return log(s, 'Take-over fallito: nessun Setteh™ da prendere.');
    if (!free && s.players[uid].coins < 2) return log(s, 'Take-over fallito: monete insufficienti.');
    if (!free) pay(s, uid, 2, target);
    moveSetteh(s, target, uid, 1);
    log(s, `🏢 Take-over riuscito: ${name(s, uid)} prende un Setteh™ da ${name(s, target)} ${free ? 'gratis' : 'per 2 monete'}.`);
  },

  difesaResolve(s, { uid, by }) {
    if (s.dice.value <= 3) pay(s, uid, 2, 'market', 'Difesa Legale persa');
    else if (alive(s, by)) {
      const due = s.dice.value === 7 ? 7 : 4;
      log(s, `⚖️ Difesa Legale vinta: ${name(s, by)} deve ${mon(due)} a ${name(s, uid)}.`);
      pay(s, by, due, uid, 'Difesa Legale');
    }
  },

  cartelloResolve(s, { uid }) {
    const ring = clockwiseFrom(s, uid);
    const target = ring[(s.dice.value - 1) % ring.length];
    if (target === uid || !alive(s, target)) return log(s, `🕵️ Cartello del 7: il dado indica ${name(s, uid)} stesso, nessun furto.`);
    const moved = moveSetteh(s, target, uid, 2);
    log(s, `🕵️ Cartello del 7: ${name(s, uid)} ruba ${moved} Setteh™ a ${name(s, target)}.`);
  },

  fusioneResolve(s, { uid }) {
    const ring = clockwiseFrom(s, uid);
    const target = ring[(s.dice.value - 1) % ring.length];
    if (target === uid || !alive(s, target)) return log(s, `🤝 Fusione Aziendale: il dado indica ${name(s, uid)} stesso, nessuna fusione.`);
    const a = s.players[uid], b = s.players[target];
    const coins = a.coins + b.coins, normal = plain(a) + plain(b);
    const half = x => Math.floor(x / 2);
    a.coins = b.coins = half(coins);
    a.setteh = half(normal) + a.plus;
    b.setteh = half(normal) + b.plus;
    log(s, `🤝 Fusione Aziendale tra ${a.name} e ${b.name}: ${mon(half(coins))} e ${half(normal)} Setteh™ ciascuno` +
      `${coins % 2 || normal % 2 ? ' (gli avanzi vanno al Mercato)' : ''}.`);
  },

  tradeExec(s, { from, to, dir, plus, unit, future }) {
    const buyer = dir === 'buy' ? from : to;
    const seller = dir === 'buy' ? to : from;
    if (!alive(s, buyer) || !alive(s, seller)) return log(s, 'Compravendita annullata.');
    const sp = s.players[seller];
    const have = plus ? (frozen(s) ? 0 : sp.plus) : plain(sp);
    if (have < 1 || s.players[buyer].coins < unit) return log(s, '❌ Compravendita fallita: condizioni non più valide.');
    pay(s, buyer, unit, seller);
    moveSetteh(s, seller, buyer, 1, plus);
    sold(s, seller, 1);
    log(s, `🤝 ${name(s, seller)} vende un Setteh™${plus ? '+' : ''} a ${name(s, buyer)} per ${mon(unit)}.`);
    if (unit > 2 && activeMarket(s) === 'nuovetasse') { pay(s, seller, 1, 'market', 'Nuove Tasse'); split(s, 'last', seller, 1); }
    if (activeMarket(s) === 'sussidi') receive(s, seller, 3, 'Sussidi al 7');
    if (future) s.turn.futureDone = true;
  },

  essenzialeResolve(s, t) {
    next(s, { ...t, op: 'tradeExec', unit: s.dice.value });
  },

  insider(s, { uid }) {
    const id = drawMarket(s);
    if (!id) return log(s, 'Il mazzo Mercato è vuoto.');
    s.priv[uid].reveal = { kind: 'insider', cards: [id] };
    s.pending = { type: 'choice', kind: 'insider', uid, card: id };
  },

  // I Membri della MasSETTEria qui non si possono attivare: se escono solo quelli si scartano e si ripesca gratis.
  manipulate(s, { uid }) {
    let cards, redrawn = false;
    for (let tries = 0; ; tries++) {
      cards = [];
      for (let i = 0; i < 3; i++) { const id = drawMarket(s); if (id) cards.push(id); }
      if (cards.some(id => playableLaw(s, id))) break;
      s.market.discard.push(...cards);
      if (!cards.length || tries === 20) return log(s, 'Nel mazzo Mercato non ci sono leggi da attivare.');
      redrawn = true;
      log(s, `🔺 Il S.U.P.e.R. Mercato pesca solo Membri della MasSETTEria: li scarta e ripesca senza spendere un'azione.`);
    }
    s.priv[uid].reveal = { kind: 'manipulate', cards, redrawn };
    s.pending = { type: 'choice', kind: 'manipulate', uid, cards };
  },
};

// `how`: il tipo di vittoria, per le statistiche.
function finish(s, winner, text, how) {
  s.how = how;
  s.status = 'finished';
  s.winner = winner;
  s.result = text;
  s.queue = [];
  dropChoice(s);
  log(s, `🏆 ${text}`);
}

// Com'è andata: 'sette', 'ok' se la scommessa è giusta, 'no' se è sbagliata.
const torOrso = (side, v) => (v === 7 ? 'sette' : (v <= 3) === (side === 'basso') ? 'ok' : 'no');

function checkElimination(s) {
  if (s.status !== 'playing') return;
  // Debiti e tasse ancora aperti: chi è rimasto potrebbe fallire anche lui.
  if (s.pending?.kind === 'capro' || s.queue.some(t => ['caproDebt', 'taxesDue'].includes(t.op))) return;
  const caps = aliveCaps(s);
  const total = s.seats.filter(u => isCap(s, u)).length;
  if (caps.length === 0)
    s.superUid ? finish(s, s.superUid, 'Tutti i Capitalisti sono in BANCAROTTA: vince il S.U.P.e.R. Mercato!', 'mercato')
      : finish(s, null, 'Tutti i Capitalisti sono in BANCAROTTA: non vince nessuno.', 'nessuno');
  else if (caps.length === 1 && total > 1)
    finish(s, caps[0], `${name(s, caps[0])} è l'ultimo Capitalista rimasto: Monopolio!`, 'ultimo');
}

// Cosa comporta il dado di adesso, detto in fatti: chi, contro chi, quante monete. Non cambia nulla:
// serve al messaggio che compare dopo il tiro e, mentre si può ancora reagire, a dire come finirebbe.
const OUTCOMES = {
  setPrice(s, t, v) {
    const { basePrice } = s.market;
    s.market.basePrice = v;
    const n = price(s);
    s.market.basePrice = basePrice;
    return { kind: 'prezzo', n, fresh: !!t.fresh };
  },
  torOrsoResolve: (s, t, v) => ({ kind: 'tororso', uid: t.boss, how: torOrso(t.side, v) }),
  borsaResolve: (s, t, v) => ({ kind: 'borsa', ok: v === 7 || v % 2 === 0, n: v === 7 ? 7 : t.bet }),
  difesaResolve(s, t, v) {
    if (v <= 3) return { kind: 'difesa', ok: false, n: 2 };
    return alive(s, t.by) ? { kind: 'difesa', ok: true, other: t.by, n: v === 7 ? 7 : 4 } : null;
  },
  takeoverResolve(s, t, v) {
    const n = v === 7 ? 0 : 2;
    const ok = (v === 7 || v % 2 === 0) && alive(s, t.target) && plain(s.players[t.target]) > 0 && s.players[t.uid].coins >= n;
    return { kind: 'takeover', ok, other: t.target, n };
  },
  cartelloResolve: (s, t, v) => pointed(s, t, v, 'Cartello del 7', other => ({ kind: 'cartello', other, n: Math.min(2, plain(s.players[other])) })),
  fusioneResolve: (s, t, v) => pointed(s, t, v, 'Fusione Aziendale', other => {
    const [a, b] = [s.players[t.uid], s.players[other]];
    return { kind: 'fusione', other, n: Math.floor((a.coins + b.coins) / 2), setteh: Math.floor((plain(a) + plain(b)) / 2) };
  }),
  arteResolve: (s, t, v) => pointed(s, t, v, 'Il 7 è Arte', other => ({ kind: 'arte', other, n: 5 })),
  cultoResolve(s, t, v) {
    const other = leftOf(s, t.uid);
    return v <= 3 || !other ? { kind: 'culto', ok: true } : { kind: 'culto', ok: false, other, n: v === 7 ? 7 : 1 };
  },
  liquidazioneResolve: (s, t, v) => ({ kind: 'liquidazione', other: alive(s, t.target) ? t.target : null, n: v }),
  esproprioResolve(s, t, v) {
    const setteh = Math.min(v, plain(s.players[t.uid]));
    return { kind: 'esproprio', setteh, n: setteh * 3 };
  },
  essenzialeResolve(s, t, v) {
    const seller = s.players[t.to];
    const ok = alive(s, t.to) && (t.plus ? (frozen(s) ? 0 : seller.plus) : plain(seller)) > 0 && s.players[t.from].coins >= v;
    return { kind: 'essenziale', ok, other: t.to, n: v };
  },
};
// Il dado sceglie un Capitalista contando da chi gioca: può indicare anche lui.
function pointed(s, { uid }, v, title, tell) {
  const ring = clockwiseFrom(s, uid);
  const other = ring[(v - 1) % ring.length];
  return other === uid || !alive(s, other) ? { kind: 'niente', title } : tell(other);
}
function outcomeOf(s, task) {
  const uid = task?.uid ?? task?.from ?? null;
  if (!s.dice || !OUTCOMES[task?.op] || (uid && !alive(s, uid))) return null;
  const facts = OUTCOMES[task.op](s, task, s.dice.value);
  return facts && { uid, ...facts };
}

function run(s) {
  const trace = [];
  for (let guard = 0; guard < 2000; guard++) {
    if (s.status !== 'playing') return;
    closeWindowIfDone(s);
    if (s.pending) return;
    if (!s.queue.length) {
      const t = s.turn;
      if (t.uid !== s.superUid && t.uid !== 'market' && !alive(s, t.uid)) { s.queue.push({ op: 'nextTurn' }); continue; }
      if (t.actionsLeft <= 0 && !t.ending) { t.ending = true; s.queue.push({ op: 'endTurn' }); continue; }
      return;
    }
    const task = s.queue.shift();
    trace.push(task.op);
    // Chi è uscito o fallito mentre il dado era in sospeso non ne incassa l'effetto.
    const actor = task.op.endsWith('Resolve') && (task.uid ?? task.from);
    if (actor && s.players[actor] && !alive(s, actor)) continue;
    const outcome = outcomeOf(s, task);
    if (outcome) {
      s.outcomeCount = (s.outcomeCount || 0) + 1;
      s.outcomes = [...(s.outcomes || []), { n: s.outcomeCount, facts: outcome }].slice(-6);
    }
    TASKS[task.op](s, task);
    checkElimination(s);
  }
  throw new Error(`Ciclo del motore non terminato: ${trace.slice(-12).join(' > ')}`);
}

// ---------------------------------------------------------------- lobby

function emptyFront() {
  return { paradiso: false, capro: false, massetteria: null, querela: null, denuncia: null };
}

function newPlayer(uid, playerName, figure) {
  return {
    uid, name: playerName, figure, role: 'cap', coins: 0, setteh: 0, plus: 0, bankrupt: false,
    hand: [], front: emptyFront(), frontCards: {}, oot: false,
  };
}

function createGame(uid, playerName, code, figure) {
  const s = {
    v: 1, code, hostUid: uid, status: 'lobby', seats: [uid], players: { [uid]: newPlayer(uid, playerName, freeFigure([], figure)) },
    superUid: null, giro: 0, turnIndex: 0, order: [], turn: { uid: null, actionsLeft: 0 },
    market: { basePrice: 0, specBonus: 0, crackNext: false, active: null, deck: [], discard: [], tesoro: 0 },
    actionDeck: [], actionDiscard: [], cards: {}, queue: [], pending: null, dice: null,
    log: [], priv: { [uid]: { log: [], reveal: null } }, winner: null, result: null,
    lastActivity: CTX.now(),
  };
  log(s, `${playerName} ha creato la partita.`);
  return s;
}

const figuresTaken = (s, except) => s.seats.filter(u => u !== except).map(u => s.players[u].figure);

function join(s, uid, playerName, figure) {
  check(!s.players[uid]?.left, 'Hai lasciato questa partita: non puoi rientrare.');
  if (s.players[uid]) { s.players[uid].name = playerName; return; }
  check(s.status === 'lobby', 'La partita è già iniziata.');
  check(s.seats.length < MAX_PLAYERS, 'La partita è piena (7 giocatori).');
  s.players[uid] = newPlayer(uid, playerName, freeFigure(figuresTaken(s), figure));
  s.seats.push(uid);
  s.priv[uid] = { log: [], reveal: null };
  log(s, `${playerName} entra nella partita.`);
}

// In sala d'attesa chi ospita può aggiungere giocatori automatici: portano il nome del loro personaggio.
function addBot(s, uid, wanted) {
  check(s.status === 'lobby', 'La partita è già iniziata.');
  check(uid === s.hostUid, 'Solo chi ha creato la partita può aggiungere un bot.');
  check(s.seats.length < MAX_PLAYERS, 'La partita è piena (7 giocatori).');
  const taken = figuresTaken(s);
  check(!wanted || !taken.includes(wanted), 'Questo personaggio è già preso.');
  const free = FIGURES.filter(f => !taken.includes(f));
  // A caso, meglio un carattere che al tavolo non c'è ancora.
  const fresh = free.filter(f => !taken.some(t => t.split('-')[0] === f.split('-')[0]));
  const pool = fresh.length ? fresh : free;
  const figure = FIGURES.includes(wanted) ? wanted : pool[CTX.rand(pool.length)];
  const id = `bot-${figure}`;
  s.players[id] = { ...newPlayer(id, nameOf(figure), figure), bot: true };
  s.seats.push(id);
  s.priv[id] = { log: [], reveal: null };
  log(s, `${nameOf(figure)} si siede al tavolo (bot).`);
}

// In sala d'attesa si può cambiare personaggio; ognuno è di un solo giocatore.
function chooseFigure(s, uid, figure) {
  check(s.status === 'lobby' && s.players[uid], 'Il personaggio si sceglie prima di iniziare.');
  check(known(figure), 'Personaggio sconosciuto.');
  check(!figuresTaken(s, uid).includes(figure), 'Questo personaggio è già preso.');
  s.players[uid].figure = figure;
}

// A partita iniziata chi esce resta nell'elenco, ma fuori dal gioco. Se ospitava, indica chi subentra.
function quit(s, uid, heir) {
  const p = s.players[uid];
  check(s.status === 'playing' && p && !p.left, 'Non sei in gioco.');
  if (uid === s.hostUid) {
    check(s.players[heir] && heir !== uid && !s.players[heir].left && !s.players[heir].bot, 'Scegli chi ospita al tuo posto.');
    s.hostUid = heir;
  }
  p.left = true;
  log(s, `🚪 ${p.name} lascia la partita.`);
  releasePending(s, uid);
  if (uid === s.superUid) {
    s.superUid = null;
    s.order[0] = 'market';
  } else if (alive(s, uid)) eliminate(s, uid);
  checkElimination(s);
  run(s);
}

// Nessuno deve restare ad aspettare chi è uscito.
function releasePending(s, uid) {
  const w = s.pending;
  if (!w) return;
  if (w.type === 'window' && w.eligible.includes(uid) && !w.passed.includes(uid)) w.passed.push(uid);
  else if (w.type === 'trade' && (w.uid === uid || w.from === uid)) s.pending = null;
  else if (['draw', 'quick'].includes(w.type) && w.uid === uid) s.pending = null;
  else if (w.type === 'choice' && w.uid === uid) {
    dropChoice(s);
  }
}

// Una scelta annullata rimette in fondo al mazzo le carte spiate.
function dropChoice(s) {
  const w = s.pending;
  if (w?.type === 'choice') {
    s.market.deck.unshift(...(w.cards || (w.card ? [w.card] : [])));
    s.priv[w.uid].reveal = null;
  }
  s.pending = null;
}

function leave(s, uid, { heir } = {}) {
  if (s.status !== 'lobby') return quit(s, uid, heir);
  if (!s.players[uid]) return;
  log(s, `${s.players[uid].name} esce dalla partita.`);
  s.seats = s.seats.filter(u => u !== uid);
  delete s.players[uid];
  delete s.priv[uid];
  if (s.hostUid === uid) s.hostUid = s.seats[0] || null;
}

function start(s, uid, opts = {}) {
  check(s.status === 'lobby', 'La partita è già iniziata.');
  check(uid === s.hostUid, 'Solo chi ha creato la partita può avviarla.');
  check(s.seats.length >= 2, 'Servono almeno 2 giocatori.');
  if (s.seats.length === MAX_PLAYERS) {
    s.superUid = opts.superUid && s.players[opts.superUid] ? opts.superUid : s.seats[MAX_PLAYERS - 1];
    s.players[s.superUid].role = 'super';
  }
  const caps = s.seats.filter(u => isCap(s, u));
  let n = 0;
  const mk = (prefix, k) => { const id = `${prefix}${++n}`; s.cards[id] = k; return id; };
  for (const c of ACTION_CARDS) for (let i = 0; i < c.copies; i++) s.actionDeck.push(mk('A', c.key));
  for (const c of MARKET_CARDS) {
    const copies = c.key === 'massetteria' ? caps.length : c.copies;
    for (let i = 0; i < copies; i++) s.market.deck.push(mk('M', c.key));
  }
  shuffle(s.actionDeck);
  shuffle(s.market.deck);
  s.powers = !!(s.superUid && opts.powers); // Nuovo Prezzo e TorOrso: li accende l'amministratore
  s.status = 'playing';
  s.order = [s.superUid || 'market', ...caps];
  for (const u of caps) {
    const p = s.players[u];
    p.coins = START_COINS;
    p.setteh = 1;
    drawAction(s, u, HAND_SIZE);
  }
  // Prima Carta Mercato scoperta: una MasSETTEria non avrebbe proprietario, va in fondo.
  let guard = s.market.deck.length;
  while (guard-- > 0 && key(s, s.market.deck.at(-1)) === 'massetteria') s.market.deck.unshift(s.market.deck.pop());
  activateMarket(s, s.market.deck.pop(), null);
  log(s, `La partita inizia con ${caps.length} Capitalisti${s.superUid ? ` e ${name(s, s.superUid)} come S.U.P.e.R. Mercato` : ''}.`);
  // Chi interpreta il Mercato: la moneta o uno dei due riservati, se nessuno al tavolo lo sta usando.
  const free = KEEPERS.filter(k => !figuresTaken(s).includes(k));
  s.market.keeper = free[CTX.rand(free.length)];
  if (s.market.keeper !== KEEPERS[0]) log(s, `Il Mercato è nelle mani di ${nameOf(s.market.keeper)}.`);
  s.queue.push({ op: 'giroStart' });
  run(s);
}

// ---------------------------------------------------------------- comandi in partita

function requirePowers(s, uid) {
  requireIdleTurn(s, uid);
  check(uid === s.superUid, 'Solo il S.U.P.e.R. Mercato può farlo.');
  check(s.powers, 'Questo potere non è attivo in questa partita.');
}

function requireIdleTurn(s, uid) {
  check(s.status === 'playing', 'La partita non è in corso.');
  check(s.turn.uid === uid, 'Non è il tuo turno.');
  check(!s.pending && !s.queue.length, 'C\'è un\'azione in sospeso.');
  check(s.turn.actionsLeft > 0, 'Non hai più azioni.');
}

// Vale appena il Capitalista di turno ha 2 monete e un'azione, anche a turno iniziato; altrimenti è libero.
function futureObligation(s, uid) {
  if (activeMarket(s) !== 'futuro' || s.turn.futureDone || s.turn.actionsLeft < 1 || !isCap(s, uid)) return null;
  const left = leftOf(s, uid);
  const p = s.players[uid];
  if (!left || plain(s.players[left]) < 1 || p.coins < 2 || p.front.querela) return null;
  return left;
}

function useAction(s) {
  if (s.ground?.over) clearGround(s);
  s.turn.actionsLeft--;
  s.turn.declared = false;
}

function removeFromHand(s, uid, id) {
  const p = s.players[uid];
  const i = p.hand.indexOf(id);
  check(i >= 0, 'Non hai questa carta.');
  p.hand.splice(i, 1);
}

function placeFront(s, uid, slot, id, value = true) {
  const p = s.players[uid];
  p.front[slot] = value;
  p.frontCards[slot] = id;
}

const COMMANDS = {
  buy(s, uid) {
    requireIdleTurn(s, uid);
    check(isCap(s, uid), 'Il Mercato non compra da sé stesso.');
    check(!futureObligation(s, uid), 'Il 7 è il Futuro: devi prima tentare l\'acquisto dal Capitalista alla tua sinistra.');
    const p = s.players[uid];
    check(!p.front.querela, 'Hai una Querela: non puoi comprare in questo turno.');
    const cost = price(s);
    check(p.coins >= cost, `Servono ${mon(cost)}.`);
    useAction(s);
    s.turn.traded = true;
    pay(s, uid, cost);
    moveSetteh(s, 'market', uid, 1);
    log(s, `🛒 ${p.name} compra un Setteh™ dal Mercato per ${mon(cost)}.`);
    if (activeMarket(s) === 'speculativa') s.market.specBonus++;
  },

  sell(s, uid, { plus = false } = {}) {
    requireIdleTurn(s, uid);
    check(isCap(s, uid), 'Azione non disponibile.');
    check(!futureObligation(s, uid), 'Il 7 è il Futuro: devi prima tentare l\'acquisto dal Capitalista alla tua sinistra.');
    const p = s.players[uid];
    check(!p.front.denuncia, 'Hai una Denuncia: non puoi vendere in questo turno.');
    check(plus || activeMarket(s) !== 'crisi', 'Crisi del Setteh™: nel tuo turno puoi vendere solo i Setteh™+.');
    if (plus) check(p.plus > 0 && !frozen(s), 'Nessun Setteh™+ vendibile.');
    else check(plain(p) > 0, 'Nessun Setteh™ da vendere.');
    useAction(s);
    s.turn.traded = true;
    const gain = marketSellPrice(s, plus);
    if (activeMarket(s) === 'opi' && !plus) s.turn.opiUsed = true;
    moveSetteh(s, uid, 'market', 1, plus);
    sold(s, uid, 1);
    log(s, `💰 ${p.name} vende un Setteh™${plus ? '+' : ''} al Mercato per ${mon(gain)}.`);
    receive(s, uid, gain);
  },

  trade(s, uid, { target, dir, price: unit = 0, plus = false }) {
    requireIdleTurn(s, uid);
    check(isCap(s, uid), 'Azione non disponibile.');
    check(alive(s, target) && target !== uid, 'Scegli un Capitalista in gioco.');
    check(dir === 'buy' || dir === 'sell', 'Direzione non valida.');
    unit = Math.floor(unit);
    check(unit >= 0 && unit <= 999, 'Prezzo non valido.');
    const p = s.players[uid];
    const a = activeMarket(s);
    const left = futureObligation(s, uid);
    const future = !!left;
    if (left) check(target === left && dir === 'buy' && unit === 2 && !plus,
      `Il 7 è il Futuro: devi offrire 2 monete per 1 Setteh™ a ${name(s, left)}.`);
    if (dir === 'buy') {
      check(!p.front.querela, 'Hai una Querela: non puoi comprare in questo turno.');
      check(a !== 'statale', 'Setteh™ Statale: si compra solo dal Mercato.');
    } else {
      check(!p.front.denuncia, 'Hai una Denuncia: non puoi vendere in questo turno.');
      check(plus || a !== 'crisi', 'Crisi del Setteh™: nel tuo turno puoi vendere solo i Setteh™+.');
      const have = plus ? (frozen(s) ? 0 : p.plus) : plain(p);
      check(have > 0, 'Non hai abbastanza Setteh™.');
    }
    if (plus) check(!frozen(s), 'Congelamento Asset: i Setteh™+ sono bloccati.');
    useAction(s);
    s.turn.traded = true;
    if (future) s.turn.futureDone = true;
    const t = { from: uid, to: target, dir, plus, unit, future };
    if (dir === 'buy' && a === 'essenziale') {
      log(s, `🧺 ${p.name} chiede un Setteh™ a ${name(s, target)}: è un Bene essenziale, il prezzo lo decide il dado.`);
      next(s, { op: 'roll', purpose: 'Prezzo Bene essenziale', by: uid, then: { op: 'essenzialeResolve', ...t } });
      return;
    }
    if (dir === 'buy') check(p.coins >= unit, 'Non hai abbastanza monete per questa offerta.');
    log(s, `📨 ${p.name} propone a ${name(s, target)} di ${dir === 'buy' ? 'comprare' : 'vendere'} un Setteh™${plus ? '+' : ''} per ${mon(unit)}.`);
    s.pending = { type: 'trade', ...t, uid: target, deadline: CTX.now() + TRADE_MS };
  },

  respond(s, uid, { accept }) {
    const t = s.pending;
    check(t?.type === 'trade' && t.uid === uid, 'Nessuna proposta da valutare.');
    s.pending = null;
    if (accept) return next(s, { op: 'tradeExec', ...t });
    log(s, `🙅 ${name(s, uid)} rifiuta la proposta.`);
    if (t.future) pay(s, uid, 3, t.from, 'rifiuto: Il 7 è il Futuro');
  },

  borsa(s, uid, { bet }) {
    requireIdleTurn(s, uid);
    check(isCap(s, uid), 'Azione non disponibile.');
    check(!futureObligation(s, uid), 'Il 7 è il Futuro: devi prima tentare l\'acquisto dal Capitalista alla tua sinistra.');
    bet = Math.floor(bet);
    const p = s.players[uid];
    check(bet >= 1 && bet <= p.coins, 'Puntata non valida.');
    useAction(s);
    pay(s, uid, bet);
    log(s, `🎰 ${p.name} gioca in Borsa ${mon(bet)}.`);
    next(s, { op: 'roll', purpose: 'Borsa', by: uid, then: { op: 'borsaResolve', uid, bet } });
  },

  discard(s, uid, { card }) {
    requireIdleTurn(s, uid);
    check(isCap(s, uid), 'Azione non disponibile.');
    check(!futureObligation(s, uid), 'Il 7 è il Futuro: devi prima tentare l\'acquisto dal Capitalista alla tua sinistra.');
    check(!ACTION_BY_KEY[key(s, card)]?.noDiscard, 'Questa carta non si può scartare: va giocata.');
    removeFromHand(s, uid, card);
    useAction(s);
    s.actionDiscard.push(card);
    const p = s.players[uid];
    const gain = discardGain(activeMarket(s), p);
    log(s, `🗑️ ${p.name} scarta «${cardName(s, card)}» e guadagna ${mon(gain)}.`);
    receive(s, uid, gain);
  },

  pass(s, uid) {
    check(s.status === 'playing' && !s.pending && !s.queue.length, 'C\'è un\'azione in sospeso.');
    check(s.turn.uid === uid, 'Non è il tuo turno.');
    check(!futureObligation(s, uid), 'Il 7 è il Futuro: devi prima tentare l\'acquisto dal Capitalista alla tua sinistra.');
    log(s, `⏭️ ${name(s, uid)} passa.`);
    clearGround(s);
    s.turn.actionsLeft = 0;
    s.turn.declared = false;
  },

  // A fine turno: una carta alla volta dal mazzo Azione, fino ad averne 3.
  draw(s, uid) {
    const w = s.pending;
    check(w?.type === 'draw' && w.uid === uid, 'Si pesca alla fine del proprio turno.');
    drawAction(s, uid, 1);
    if (mustDraw(s, uid)) w.deadline = CTX.now() + DRAW_MS;
    else s.pending = null;
  },

  // Chi è di turno ha preso in mano le monete o i Setteh™: sta per comprare o vendere.
  declare(s, uid, { on }) {
    check(s.turn.uid === uid, 'Non è il tuo turno.');
    s.turn.declared = !!on;
  },

  // Carta rapida nel turno di un altro: prima si annuncia, e il gioco aspetta che venga giocata o ritirata.
  quick(s, uid, { card }) {
    check(alive(s, uid), 'Solo i Capitalisti in gioco hanno carte.');
    const k = key(s, card), def = ACTION_BY_KEY[k];
    check(def && s.players[uid].hand.includes(card), 'Non hai questa carta.');
    check(s.turn.uid !== uid && def.outOfTurn && !def.reaction, 'Questa carta non va annunciata.');
    check(!s.players[uid].oot, 'Hai già giocato una carta fuori turno in questo giro.');
    checkInTime(s, k);
    check(!s.pending && !s.queue.length, 'C\'è un\'azione in sospeso.');
    if (k === 'difesa') validateCard(s, uid, k, {});
    else {
      check(s.players[uid].coins >= 2, `Servono ${mon(2)}.`);
      check(aliveCaps(s).some(u => u !== uid && !s.players[u].front[k]), 'Hanno già tutti questa carta davanti.');
    }
    check((s.turn.regrets?.[uid] || 0) < QUICK_REGRETS, 'Ci hai già ripensato due volte: riprova nel prossimo turno.');
    s.pending = { type: 'quick', uid, deadline: CTX.now() + QUICK_MS };
    log(s, `⚡ ${name(s, uid)} sta per giocare una carta rapida.`);
  },

  quickCancel(s, uid) {
    check(s.pending?.type === 'quick' && s.pending.uid === uid, 'Nessuna carta rapida annunciata.');
    regret(s);
  },

  play(s, uid, params) {
    check(s.status === 'playing', 'La partita non è in corso.');
    check(alive(s, uid), 'Solo i Capitalisti in gioco hanno carte.');
    const { card } = params;
    const k = key(s, card);
    const def = ACTION_BY_KEY[k];
    check(def && s.players[uid].hand.includes(card), 'Non hai questa carta.');
    const own = s.turn.uid === uid;
    const w = s.pending;

    if (def.reaction) {
      check(w?.type === 'window' && w.kind === def.reaction && w.eligible.includes(uid) && !w.passed.includes(uid),
        'Questa carta si gioca solo nella finestra di reazione.');
      check(canSpendCard(s, uid), own ? 'Non hai più azioni.' : 'Hai già giocato una carta fuori turno in questo giro.');
      return playReaction(s, uid, card, k, params);
    }

    const announced = !own && w?.type === 'quick' && w.uid === uid;
    if (!own) check(def.outOfTurn, 'Questa carta si gioca solo nel tuo turno.');
    if (announced) s.pending = null;
    else if (!own) checkInTime(s, k);
    check(!s.pending && !s.queue.length, 'C\'è un\'azione in sospeso.');
    if (!own) {
      check(!s.players[uid].oot, 'Hai già giocato una carta fuori turno in questo giro.');
    } else {
      check(s.turn.actionsLeft > 0, 'Non hai più azioni.');
      check(!futureObligation(s, uid), 'Il 7 è il Futuro: devi prima tentare l\'acquisto dal Capitalista alla tua sinistra.');
    }
    validateCard(s, uid, k, params);
    removeFromHand(s, uid, card);
    spendCard(s, uid);
    log(s, `🃏 ${name(s, uid)} gioca «${def.name}»${own ? '' : ' fuori turno ⚡'}.`);
    lay(s, uid, card);
    blame(s, uid, () => applyCard(s, uid, card, k, params));
    if (def.draws) drawAction(s, uid, 1);
  },

  windowPass(s, uid) {
    const w = s.pending;
    check(w?.type === 'window' && w.eligible.includes(uid), 'Nessuna reazione in corso.');
    if (!w.passed.includes(uid)) w.passed.push(uid);
  },

  choose(s, uid, params) {
    const c = s.pending;
    check(c?.type === 'choice' && c.uid === uid, 'Nessuna scelta in sospeso.');
    if (c.kind === 'austerity') {
      check(['pay', 'skip'].includes(params.option), 'Scelta non valida.');
      s.pending = null;
      if (params.option === 'pay') pay(s, uid, 1, 'market', 'Austerity');
      else { s.turn.actionsLeft--; log(s, `✂️ ${name(s, uid)} rinuncia a un'azione (Austerity).`); }
    } else if (c.kind === 'capro') {
      check(['capro', 'sell'].includes(params.option), 'Scelta non valida.');
      s.pending = null;
      next(s, { op: 'caproResolve', uid, owed: c.owed, to: c.to, why: c.why, by: c.by, option: params.option });
    } else if (c.kind === 'insider') {
      check(['play', 'bottom'].includes(params.option), 'Scelta non valida.');
      s.pending = null;
      s.priv[uid].reveal = null;
      if (params.option === 'play') {
        log(s, `🔍 ${name(s, uid)} usa l'Insider Trading e gioca la carta scoperta.`);
        flipMarket(s, uid, c.card);
      } else {
        s.market.deck.unshift(c.card);
        log(s, `🔍 ${name(s, uid)} rimette in fondo la carta spiata.`);
        receive(s, uid, 1);
      }
    } else if (c.kind === 'manipulate') {
      check(c.cards.includes(params.pick), 'Scegli una delle carte pescate.');
      check(playableLaw(s, params.pick), 'Con la Manipolazione non si può attivare un Membro della MasSETTEria.');
      s.pending = null;
      s.priv[uid].reveal = null;
      for (const id of c.cards) if (id !== params.pick) s.market.deck.unshift(id);
      log(s, `🎛️ Il S.U.P.e.R. Mercato manipola il mercato.`);
      activateMarket(s, params.pick, 'super');
    }
  },

  inspect(s, uid, { target }) {
    requireIdleTurn(s, uid);
    check(uid === s.superUid, 'Solo il S.U.P.e.R. Mercato può farlo.');
    check(alive(s, target), 'Scegli un Capitalista in gioco.');
    useAction(s);
    const t = s.players[target];
    s.priv[uid].reveal = { kind: 'inspect', target, cards: [...t.hand] };
    const bribes = t.hand.filter(id => key(s, id) === 'bustarella');
    if (bribes.length) {
      t.hand = t.hand.filter(id => !bribes.includes(id));
      s.actionDiscard.push(...bribes);
      log(s, `🚔 Anti-Corruzione: ${t.name} aveva ${bribes.length} Bustarell${bribes.length > 1 ? 'e' : 'a'}! Multa di ${mon(3 * bribes.length)}.`);
      if (pay(s, target, 3 * bribes.length, 'market', 'multa Anti-Corruzione')) drawAction(s, target, bribes.length);
    } else {
      log(s, `🚔 Anti-Corruzione: ${t.name} è pulito e riceve 1 moneta come premio integrità.`);
      receive(s, target, 1);
    }
  },

  manipulate(s, uid) {
    requireIdleTurn(s, uid);
    check(uid === s.superUid, 'Solo il S.U.P.e.R. Mercato può farlo.');
    useAction(s);
    next(s, { op: 'manipulate', uid });
  },

  newPrice(s, uid) {
    requirePowers(s, uid);
    useAction(s);
    log(s, '💲 Il S.U.P.e.R. Mercato ritira il prezzo di mercato.');
    s.market.specBonus = 0;
    next(s, { op: 'roll', purpose: 'Prezzo di mercato', by: uid, then: { op: 'setPrice', fresh: true } });
  },

  torOrso(s, uid, { side }) {
    requirePowers(s, uid);
    check(['basso', 'alto'].includes(side), 'Scegli basso o alto.');
    useAction(s);
    log(s, `🐂🐻 TorOrso: il S.U.P.e.R. Mercato scommette su ${side}.`);
    next(s, { op: 'roll', purpose: `TorOrso, ${side}`, by: uid, then: { op: 'torOrsoResolve', boss: uid, side } });
  },

  dismissReveal(s, uid) {
    if (s.priv[uid] && s.priv[uid].reveal?.kind === 'inspect') s.priv[uid].reveal = null;
  },

  // Un giocatore assente blocca tutti: dopo AFK_MS chiunque può far avanzare il turno.
  skipAfk(s, uid) {
    check(s.status === 'playing' && s.players[uid], 'Non sei in questa partita.');
    check(CTX.now() - s.lastActivity >= AFK_MS, 'Aspetta ancora un po\' prima di saltare il turno.');
    const c = s.pending;
    if (c?.type === 'choice') {
      if (c.kind === 'austerity') COMMANDS.choose(s, c.uid, { option: 'skip' });
      else if (c.kind === 'capro') COMMANDS.choose(s, c.uid, { option: 'capro' });
      else if (c.kind === 'insider') COMMANDS.choose(s, c.uid, { option: 'bottom' });
      else if (c.kind === 'manipulate') {
        COMMANDS.choose(s, c.uid, { pick: c.cards.find(id => playableLaw(s, id)) });
      }
    }
    if (!s.pending && !s.queue.length && s.turn.actionsLeft > 0) {
      log(s, `⏰ ${name(s, s.turn.uid)} è inattivo: il turno viene saltato.`);
      clearGround(s);
      s.turn.actionsLeft = 0;
      s.turn.futureDone = true;
    }
  },

  // Chiunque può chiamarlo: chiude finestre/proposte/aste scadute.
  tick(s) {
    const p = s.pending;
    if (!p || !p.deadline || CTX.now() < p.deadline) return;
    if (p.type === 'trade') {
      log(s, `⌛ ${name(s, p.uid)} non risponde: proposta rifiutata.`);
      COMMANDS.respond(s, p.uid, { accept: false });
    } else if (p.kind === 'capro') {
      log(s, `⌛ ${name(s, p.uid)} non decide in tempo.`);
      COMMANDS.choose(s, p.uid, { option: 'capro' });
    } else {
      if (p.type === 'draw') refillHand(s, p.uid);
      if (p.type === 'quick') regret(s);
      s.pending = null;
    }
  },
};

// Querela e Denuncia non fermano più chi ha già cominciato a comprare o vendere.
function checkInTime(s, k) {
  const trading = s.pending?.type === 'trade' && s.pending.from === s.turn.uid;
  check(k === 'difesa' || !(s.turn.declared || trading), `Troppo tardi! ${name(s, s.turn.uid)} ha già dichiarato la sua azione! Aspetta che finisca e riprova!`);
}

// La carta rapida annunciata non viene giocata: il turno riprende.
function regret(s) {
  const { uid } = s.pending;
  (s.turn.regrets ??= {})[uid] = (s.turn.regrets[uid] || 0) + 1;
  log(s, `⚡ ${name(s, uid)} ci ripensa: niente carta rapida.`);
  s.pending = null;
}

function validateCard(s, uid, k, params) {
  const p = s.players[uid];
  const others = aliveCaps(s).filter(u => u !== uid);
  if (ACTION_BY_KEY[k].target === 'richest') params.target = richest(s, uid);
  if (ACTION_BY_KEY[k].target === 'poorest') params.target = poorest(s, uid);
  const need = n => check(p.coins >= n, `Servono ${mon(n)}.`);
  switch (k) {
    case 'capo': fail('Il Capo della MasSETTEria si gioca da solo.'); break;
    case 'lobbying': need(2); check(s.market.deck.length + s.market.discard.length > 0, 'Il mazzo Mercato è vuoto.'); break;
    case 'paradiso': check(!p.front.paradiso, 'Hai già un Paradiso Fiscale davanti.'); break;
    case 'pubblicizzare': need(1); break;
    case 'startup': need(2); break;
    case 'takeover': need(2); check(params.target, 'Nessun avversario ha Setteh™ da prendere.'); break;
    case 'insider': check(s.market.deck.length + s.market.discard.length > 0, 'Il mazzo Mercato è vuoto.'); break;
    case 'querela': case 'denuncia':
      need(2);
      check(others.includes(params.target), 'Scegli un Capitalista avversario.');
      check(!s.players[params.target].front[k], 'Ha già questa carta davanti.');
      break;
    case 'difesa': {
      const which = params.lawsuit || (p.front.querela ? 'querela' : 'denuncia');
      check(['querela', 'denuncia'].includes(which) && p.front[which], 'Non hai Querele o Denunce da annullare.');
      params.lawsuit = which;
      break;
    }
    case 'innovazione': need(2); check(plain(p) > 0, 'Non hai Setteh™ da innovare.'); break;
    case 'bolla':
      need(4);
      check(!p.front.denuncia && activeMarket(s) !== 'crisi', 'In questo momento non puoi vendere.');
      check(plain(p) > 0, 'Non hai Setteh™ da vendere.');
      break;
    case 'capro': check(!p.front.capro, 'Hai già un Capro Espiatorio davanti.'); break;
  }
}

function applyCard(s, uid, id, k, params) {
  const p = s.players[uid];
  const discard = () => s.actionDiscard.push(id);
  switch (k) {
    case 'lobbying': discard(); pay(s, uid, 2); flipMarket(s, uid); break;
    case 'paradiso': placeFront(s, uid, 'paradiso', id); break;
    case 'rebranding': discard(); receive(s, uid, 2, 'Rebranding'); break;
    case 'pubblicizzare':
      discard();
      pay(s, uid, 1);
      split(s, 'first', uid, 1);
      for (const o of aliveCaps(s).filter(u => u !== uid)) pay(s, o, 1, uid, 'Pubblicizzare');
      break;
    case 'startup':
      discard(); pay(s, uid, 2); moveSetteh(s, 'market', uid, 1);
      log(s, `🚀 ${p.name} ottiene un Setteh™ dalla Start-up.`);
      break;
    case 'takeover':
      discard();
      next(s, { op: 'roll', purpose: 'Take-over (pari o 7 = riuscito)', by: uid, then: { op: 'takeoverResolve', uid, target: params.target } });
      break;
    case 'insider': discard(); next(s, { op: 'insider', uid }); break;
    case 'querela': case 'denuncia': {
      pay(s, uid, 2);
      const t = s.players[params.target];
      t.front[k] = { by: uid };
      t.frontCards[k] = id;
      log(s, `⚖️ ${t.name} riceve una ${k === 'querela' ? 'Querela: non può comprare' : 'Denuncia: non può vendere'} nel suo turno.`);
      break;
    }
    case 'difesa': {
      discard();
      const which = params.lawsuit;
      const by = p.front[which].by;
      s.actionDiscard.push(p.frontCards[which]);
      delete p.frontCards[which];
      p.front[which] = null;
      log(s, `⚖️ ${p.name} annulla la ${which === 'querela' ? 'Querela' : 'Denuncia'}.`);
      next(s, { op: 'roll', purpose: 'Difesa Legale', by: uid, then: { op: 'difesaResolve', uid, by } });
      break;
    }
    case 'inflazione':
      discard();
      for (const u of aliveCaps(s)) s.players[u].coins = Math.ceil(s.players[u].coins / 2);
      log(s, '🔥 Inflazione: le monete di tutti i Capitalisti si dimezzano.');
      break;
    case 'deflazione':
      discard();
      for (const u of aliveCaps(s)) s.players[u].coins *= 2;
      log(s, '❄️ Deflazione: le monete di tutti i Capitalisti raddoppiano.');
      break;
    case 'innovazione':
      discard(); pay(s, uid, 2); p.plus++;
      log(s, `✨ ${p.name} trasforma un Setteh™ in Setteh™+.`);
      break;
    case 'inclusivo':
      discard();
      moveSetteh(s, 'market', params.target, 1);
      log(s, `🤗 ${name(s, params.target)} riceve un Setteh™ dal Mercato.`);
      receive(s, uid, 3);
      break;
    case 'dividendi': discard(); receive(s, uid, 2 * plain(p), 'Dividendi'); break;
    case 'bolla': {
      discard();
      pay(s, uid, 4);
      if (!alive(s, uid)) break;
      split(s, 'first', uid, 4);
      const unit = price(s) + 2;
      const n = plain(p), gain = n * unit;
      p.setteh = p.plus;
      sold(s, uid, n);
      s.turn.traded = s.turn.uid === uid ? true : s.turn.traded;
      log(s, `🫧 Bolla Finanziaria: ${p.name} vende ${n} Setteh™ per ${mon(gain)}.`);
      receive(s, uid, gain);
      break;
    }
    case 'cartello':
      discard();
      next(s, { op: 'roll', purpose: 'Cartello del 7', by: uid, then: { op: 'cartelloResolve', uid } });
      break;
    case 'crack':
      discard();
      s.market.crackNext = true;
      log(s, '📉 Crack Finanziario: al prossimo giro il prezzo crolla a 1. Tutti pagano 1 moneta per Setteh™.');
      for (const u of aliveCaps(s)) if (plain(s.players[u])) pay(s, u, plain(s.players[u]), 'market', 'Crack Finanziario');
      break;
    case 'fusione':
      discard();
      next(s, { op: 'roll', purpose: 'Fusione Aziendale', by: uid, then: { op: 'fusioneResolve', uid } });
      break;
    case 'capro': placeFront(s, uid, 'capro', id); break;
    default: discard();
  }
}

function playReaction(s, uid, id, k, params) {
  const w = s.pending;
  if (k === 'bustarella') {
    const to = s.dice.value + (params.delta === -1 ? -1 : 1);
    check(to >= 1 && to <= DIE, `Il dado resta tra 1 e ${DIE}: la Bustarella andrebbe sprecata.`);
  }
  removeFromHand(s, uid, id);
  spendCard(s, uid);
  w.passed.push(uid);
  s.actionDiscard.push(id);
  lay(s, uid, id);
  if (k === 'bustarella') {
    const delta = params.delta === -1 ? -1 : 1;
    const before = s.dice.value;
    s.dice.value = before + delta;
    s.dice.mods.push({ uid, delta });
    log(s, `💸 ${name(s, uid)} gioca una Bustarella: il dado passa da ${before} a ${s.dice.value}.`);
    w.deadline = CTX.now() + REACTION_MS;
  } else if (k === 'merce') {
    const f = w.flipper;
    log(s, `🔥 ${name(s, uid)} gioca «Merce che scotta» contro ${name(s, f)}.`);
    if (alive(s, f) && moveSetteh(s, f, uid, 1)) log(s, `${name(s, f)} regala un Setteh™ a ${name(s, uid)}.`);
    else if (alive(s, f)) pay(s, f, 2, uid, 'Merce che scotta');
  }
  drawAction(s, uid, 1); // le carte ⚡ fanno pescare
  // Risposta a catena: chi aveva passato può ripensarci. Chi è di turno ne gioca finché ha carte e azioni;
  // gli altri una sola, perché fuori turno se ne usa una per giro (canSpendCard).
  if (k === 'bustarella') w.passed = w.eligible.filter(u => !canSpendCard(s, u) || !reactionCards(s, u, w.kind).length);
}

// ---------------------------------------------------------------- API

function apply(s, uid, type, params = {}, ctx) {
  const prev = CTX;
  if (ctx) CTX = { ...CTX, ...ctx };
  flow = given = null;
  try {
    if (type === 'join') join(s, uid, params.name, params.figure);
    else if (type === 'figure') chooseFigure(s, uid, params.figure);
    else if (type === 'addBot') addBot(s, uid, params.figure);
    else if (type === 'leave') leave(s, uid, params);
    else if (type === 'start') start(s, uid, params);
    else {
      const cmd = Object.hasOwn(COMMANDS, type) && COMMANDS[type];
      check(cmd, 'Comando sconosciuto.');
      check(s.status === 'playing', 'La partita non è in corso.');
      if (type !== 'tick') check(s.players[uid], 'Non sei in questa partita.');
      cmd(s, uid, params);
      run(s);
    }
    if (type !== 'tick') s.lastActivity = CTX.now();
    return s;
  } finally {
    CTX = prev;
  }
}

function withCtx(ctx, fn) {
  const prev = CTX;
  CTX = { ...CTX, ...ctx };
  try { return fn(); } finally { CTX = prev; }
}

// Vista pubblica: niente mani, mazzi o informazioni riservate.
// Degli scarti si vedono numero e ultima carta; dei mazzi da pescare solo il numero.
const pileOf = (s, ids) => ({ count: ids.length, top: ids.length ? key(s, ids.at(-1)) : null });

function projectPublic(s) {
  const players = {};
  for (const uid of s.seats) {
    const p = s.players[uid];
    players[uid] = {
      name: p.name, figure: p.figure, role: p.role, coins: p.coins, setteh: p.setteh, plus: p.plus,
      bankrupt: p.bankrupt, left: !!p.left, bot: !!p.bot, handCount: p.hand.length, oot: p.oot, front: p.front,
      broke: !!p.broke, sold: p.sold || 0, ruined: p.ruined || 0, chief: !!p.chief,
    };
  }
  let pending = null;
  const pd = s.pending;
  if (pd) {
    if (pd.type === 'window') pending = { type: 'window', kind: pd.kind, deadline: pd.deadline, flipper: pd.flipper || null, outcome: pd.kind === 'dice' ? outcomeOf(s, s.queue[0]) : null };
    else if (['trade', 'quick'].includes(pd.type)) pending = { ...pd };
    else if (pd.type === 'choice') pending = { type: 'choice', kind: pd.kind, uid: pd.uid };
    if (pd.kind === 'capro') Object.assign(pending, { owed: pd.owed, why: pd.why, deadline: pd.deadline, sale: debtSale(s, s.players[pd.uid], pd.owed) });
    else if (pd.type === 'draw') pending = { ...pd, left: HAND_SIZE - s.players[pd.uid].hand.length };
  }
  return {
    code: s.code, status: s.status, hostUid: s.hostUid, seats: s.seats, superUid: s.superUid, powers: !!s.powers,
    giro: s.giro, turn: { uid: s.turn.uid, actionsLeft: s.turn.actionsLeft, extra: !!s.turn.extra, futureDone: !!s.turn.futureDone, opiUsed: !!s.turn.opiUsed, declared: !!s.turn.declared },
    players,
    market: {
      price: s.status === 'playing' || s.status === 'finished' ? price(s) : null,
      keeper: s.market.keeper ?? KEEPERS[0], basePrice: s.market.basePrice, active: activeMarket(s), tesoro: s.market.tesoro,
      deckCount: s.market.deck.length, discard: pileOf(s, s.market.discard), crackNext: s.market.crackNext, laughs: s.market.laughs || 0, shown: s.market.shown ?? [],
    },
    actionDeckCount: s.actionDeck.length, actionDiscard: pileOf(s, freeDiscard(s)),
    ground: (s.ground?.cards || []).map(c => ({ ...c, key: key(s, c.id) })),
    dice: s.dice, outcomes: s.outcomes || [], flow: s.flow || null, given: s.given || null, pending, log: s.log, winner: s.winner, result: s.result,
    how: s.how === 'mercato' ? (aliveCaps(s).length ? 'egemone' : 'bancarotte') : s.how ?? null, // com'è finita
    lastActivity: s.lastActivity, afkMs: AFK_MS,
  };
}

// Vista privata del singolo giocatore.
function projectPrivate(s, uid) {
  const p = s.players[uid];
  const priv = s.priv[uid] || { log: [], reveal: null };
  const pd = s.pending;
  const hand = p ? p.hand.map(id => ({ id, key: key(s, id) })) : [];
  let react = [];
  if (pd?.type === 'window' && pd.eligible.includes(uid) && !pd.passed.includes(uid) && canSpendCard(s, uid))
    react = reactionCards(s, uid, pd.kind);
  const reveal = priv.reveal && {
    ...priv.reveal, cards: priv.reveal.cards.map(id => ({ id, key: key(s, id) })),
  };
  return {
    hand, reveal, react, log: priv.log,
    aim: s.status === 'playing' && alive(s, uid) ? { richest: richest(s, uid), poorest: poorest(s, uid) } : null,
    futureLeft: s.status === 'playing' && s.turn.uid === uid ? futureObligation(s, uid) : null,
  };
}

// Per il banco di prova delle carte (js/testbench.js): in partita non si usano.
const tools = { run, flipMarket, drawAction, emptyFront, newTurn, DIE };

export { GameError, createGame, apply, projectPublic, projectPrivate, withCtx, price, MAX_PLAYERS, tools };
