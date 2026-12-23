// Motore delle regole del Setteh™.
// Lo stato completo (mani, mazzi) vive solo nel browser che ospita la partita; `project*` produce le viste
// pubblica e private. Tutto è sincrono e serializzabile in JSON: il flusso di gioco è
// una coda di task (`s.queue`) che si ferma quando serve un input (`s.pending`).

import { ACTION_CARDS, MARKET_CARDS, ACTION_BY_KEY, MARKET_BY_KEY } from './cards.js';

const MAX_PLAYERS = 7;
const START_COINS = 14;
const HAND_SIZE = 3;
const REACTION_MS = 10_000;
const TRADE_MS = 60_000;
const AUCTION_MS = 60_000;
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

function d6() { return CTX.rand(6) + 1; }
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

// Setteh™ scambiabili: i Setteh™+ sono bloccati con "Congelamento Asset".
function frozen(s) { return activeMarket(s) === 'congelamento'; }
function tradable(s, p) { return (p.setteh - p.plus) + (frozen(s) ? 0 : p.plus); }

// ---------------------------------------------------------------- economia

function price(s) {
  let p = s.market.basePrice;
  const a = activeMarket(s);
  if (a === 'moda') p += 1;
  if (a === 'sopravvalutato') p -= 1;
  if (a === 'speculativa') p += s.market.specBonus;
  return Math.max(1, p);
}

function marketSellPrice(s, plus) {
  const base = activeMarket(s) === 'opi' ? 5 : price(s);
  return plus ? base * 2 : base;
}

function receive(s, uid, amount, why) {
  if (amount <= 0 || !alive(s, uid)) return;
  const p = s.players[uid];
  p.coins += amount;
  if (why) log(s, `${p.name} riceve ${mon(amount)} (${why}).`);
  if (amount > 2 && activeMarket(s) === 'nuovetasse') {
    p.coins -= 1;
    log(s, `${p.name} paga 1 moneta di Nuove Tasse.`);
  }
}

function credit(s, to, amount) {
  if (to === 'market' || amount <= 0) return;
  if (typeof to === 'object' && to.massetteria) { s.players[to.massetteria].front.massetteria.coins += amount; return; }
  if (alive(s, to)) s.players[to].coins += amount;
}

// Pagamento: se non si può pagare scatta il Capro Espiatorio o la BANCAROTTA.
function pay(s, uid, amount, to = 'market', why) {
  if (amount <= 0 || !alive(s, uid)) return true;
  const p = s.players[uid];
  if (p.coins < amount && p.front.capro) {
    p.front.capro = null;
    s.actionDiscard.push(p.frontCards.capro);
    delete p.frontCards.capro;
    log(s, `${p.name} sacrifica il Capro Espiatorio: perde ${p.setteh} Setteh™ e riceve 4 monete.`);
    p.setteh = 0; p.plus = 0;
    p.coins += 4;
  }
  if (p.coins >= amount) {
    p.coins -= amount;
    credit(s, to, amount);
    if (why) log(s, `${p.name} paga ${mon(amount)} ${to === 'market' ? 'al Mercato' : typeof to === 'string' ? `a ${name(s, to)}` : 'alla MasSETTEria'} (${why}).`);
    return true;
  }
  bankrupt(s, uid, to, why);
  return false;
}

function bankrupt(s, uid, to, why) {
  const p = s.players[uid];
  log(s, `💥 ${p.name} non può pagare${why ? ` (${why})` : ''}: BANCAROTTA!`);
  eliminate(s, uid, to);
}

// Fuori dal gioco: monete al creditore, carte agli scarti, Setteh™ all'asta.
function eliminate(s, uid, to = 'market') {
  const p = s.players[uid];
  credit(s, to, p.coins);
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
  const lot = { setteh: p.setteh, plus: p.plus };
  p.setteh = 0; p.plus = 0;
  if (lot.setteh > 0) next(s, { op: 'auction', from: uid, ...lot });
}

// Sposta Setteh™ (prima i normali, poi i "+" se non congelati). from/to: uid o 'market'.
function moveSetteh(s, from, to, n, onlyPlus = false) {
  let moved = 0, movedPlus = 0;
  const src = from === 'market' ? null : s.players[from];
  for (let i = 0; i < n; i++) {
    let plus = onlyPlus;
    if (src) {
      const normal = src.setteh - src.plus;
      if (onlyPlus) { if (src.plus < 1 || frozen(s)) break; }
      else if (normal < 1) { if (src.plus < 1 || frozen(s)) break; plus = true; }
      src.setteh--; if (plus) src.plus--;
    }
    if (to !== 'market' && alive(s, to)) { s.players[to].setteh++; if (plus) s.players[to].plus++; }
    moved++; if (plus) movedPlus++;
  }
  return { moved, movedPlus };
}

// ---------------------------------------------------------------- mazzi

function drawAction(s, uid, n) {
  const p = s.players[uid];
  for (let i = 0; i < n; i++) {
    if (!s.actionDeck.length) {
      if (!s.actionDiscard.length) return;
      s.actionDeck = shuffle(s.actionDiscard);
      s.actionDiscard = [];
      log(s, 'Il mazzo Azioni viene rimescolato.');
    }
    const id = s.actionDeck.pop();
    if (key(s, id) === 'capo') {
      const t = s.market.tesoro;
      s.market.tesoro = 0;
      s.actionDiscard.push(id);
      log(s, `👑 ${p.name} pesca il Capo della MasSETTEria e incassa il Tesoro MasSETTEonico (${mon(t)})!`);
      if (t > 0) receive(s, uid, t);
      n++;
      continue;
    }
    p.hand.push(id);
    log(s, `Hai pescato: ${cardName(s, id)}.`, uid);
  }
}

function refillHand(s, uid) {
  const p = s.players[uid];
  if (alive(s, uid) && p.hand.length < HAND_SIZE) drawAction(s, uid, HAND_SIZE - p.hand.length);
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

// Attiva una Carta Mercato. `flipper` è chi l'ha fatta girare (uid o 'super').
function activateMarket(s, id, flipper, owner) {
  const k = key(s, id);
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
      s.market.discard.push(id, o.frontCards.massetteria);
      delete o.frontCards.massetteria;
      o.front.massetteria = null;
      log(s, `🔺 ${o.name} aveva già una MasSETTEria: entrambe scartate, ${mon(coins)} vanno nel Tesoro.`);
      return;
    }
    o.front.massetteria = { coins: 0, left: 5 };
    o.frontCards.massetteria = id;
    log(s, `🔺 ${o.name} diventa Membro della MasSETTEria.`);
    return;
  }
  if (s.market.active) s.market.discard.push(s.market.active);
  s.market.active = id;
  log(s, `📜 Nuova Carta Mercato attiva: «${cardName(s, id)}».`);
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
  if (s.turn.uid === uid) s.turn.actionsLeft--;
  else s.players[uid].oot = true;
}

function openWindow(s, kind, extra = {}) {
  const eligible = aliveCaps(s).filter(uid =>
    uid !== extra.flipper && canSpendCard(s, uid) && reactionCards(s, uid, kind).length > 0);
  if (!eligible.length) return;
  s.pending = { type: 'window', kind, deadline: CTX.now() + REACTION_MS, eligible, passed: [], ...extra };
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
    log(s, `═══ GIRO ${s.giro}${s.giro === 7 ? ' — da ora le tasse raddoppiano!' : ''} ═══`);
    if (s.superUid) next(s, { op: 'superTurnStart' });
    else next(s, { op: 'marketAuto' });
  },

  marketAuto(s) {
    s.turn = { uid: 'market', actionsLeft: 0 };
    if (aliveCaps(s).every(u => s.players[u].setteh === 0))
      return finish(s, 'market', 'Il Mercato possiede tutti i Setteh™: Egemonia del Mercato.');
    next(s, { op: 'rollPrice' }, { op: 'taxes' }, { op: 'nextTurn' });
  },

  superTurnStart(s) {
    s.turn = { uid: s.superUid, actionsLeft: 2, startedAt: CTX.now() };
    log(s, `🏛️ Turno del S.U.P.e.R. Mercato (${name(s, s.superUid)}).`);
    if (aliveCaps(s).every(u => s.players[u].setteh === 0))
      return finish(s, s.superUid, 'Il S.U.P.e.R. Mercato possiede tutti i Setteh™: Egemone dei Setteh™!');
    next(s, { op: 'rollPrice' }, { op: 'taxes' });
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

  taxes(s) {
    const rate = s.giro >= 7 ? 2 : 1;
    const extra = activeMarket(s) === 'alternativo' ? 2 : 0;
    for (const uid of aliveCaps(s)) {
      const p = s.players[uid];
      if (!alive(s, uid)) continue;
      if (p.front.massetteria) {
        if (pay(s, uid, 1, { massetteria: uid }, 'MasSETTEria')) {
          const m = p.front.massetteria;
          m.left--;
          log(s, `🔺 ${p.name} versa 1 moneta sulla MasSETTEria invece delle tasse (${m.left} rimaste).`);
          if (m.left <= 0) {
            s.market.tesoro += m.coins;
            s.market.discard.push(p.frontCards.massetteria);
            delete p.frontCards.massetteria;
            p.front.massetteria = null;
            log(s, `🔺 La MasSETTEria di ${p.name} si chiude: ${mon(m.coins)} nel Tesoro MasSETTEonico.`);
          }
        }
        continue;
      }
      if (p.front.paradiso) {
        s.actionDiscard.push(p.frontCards.paradiso);
        delete p.frontCards.paradiso;
        p.front.paradiso = false;
        log(s, `🏝️ ${p.name} usa il Paradiso Fiscale e non paga le tasse.`);
        continue;
      }
      const counted = p.setteh - (frozen(s) ? p.plus : 0);
      const tax = counted * rate + extra;
      if (tax > 0) pay(s, uid, tax, 'market', 'tasse');
    }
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
    s.turn = {
      uid, actionsLeft: a === 'liberalizzazione' ? 3 : 2, traded: false,
      futureDone: false, startedAt: CTX.now(),
    };
    log(s, `▶️ Turno di ${p.name}.`);
    if (p.coins === 77) return finish(s, uid, `${p.name} possiede esattamente 77 monete: vittoria per Ricchezza!`);
    if (p.setteh === 7) return finish(s, uid, `${p.name} possiede esattamente 7 Setteh™: vittoria per Accumulo!`);
    if (a === 'austerity') next(s, { op: 'austerity', uid });
    if (a === 'culto' && tradable(s, p) > 0 && leftOf(s, uid))
      next(s, { op: 'roll', purpose: 'Test di fede (Culto del 7)', by: uid, then: { op: 'cultoResolve', uid } });
  },

  austerity(s, { uid }) {
    s.pending = { type: 'choice', kind: 'austerity', uid };
  },

  cultoResolve(s, { uid }) {
    const v = s.dice.value;
    const left = leftOf(s, uid);
    if (v <= 3 || !left) return log(s, `🙏 ${name(s, uid)} supera il test di fede e non vende.`);
    if (moveSetteh(s, uid, left, 1).moved) {
      log(s, `🙏 ${name(s, uid)} cede un Setteh™ a ${name(s, left)} per 1 moneta (Culto del 7).`);
      pay(s, left, 1, uid, 'Culto del 7');
    }
  },

  endTurn(s) {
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
        if (p.setteh >= 3) {
          log(s, `🎩 Monopolio Temporaneo: tutti pagano 1 moneta a ${p.name}.`);
          for (const o of others) pay(s, o, 1, uid);
        }
        break;
      case 'influencer':
        if (p.setteh > 0 && others.every(o => s.players[o].setteh <= p.setteh)) receive(s, uid, 3, 'Influencer');
        break;
      case 'scoppia':
        if (p.setteh >= 2) {
          const { movedPlus } = moveSetteh(s, uid, 'market', 1);
          const gain = Math.ceil(price(s) / 2) * (movedPlus ? 2 : 1);
          log(s, `🫧 La bolla scoppia: ${p.name} svende un Setteh™ per ${mon(gain)}.`);
          receive(s, uid, gain);
        }
        break;
      case 'scandalo':
        if (p.setteh > 0) pay(s, uid, p.setteh, 'market', 'Scandalo sul Setteh');
        break;
      case 'affidabile':
        if (p.setteh > 0) receive(s, uid, p.setteh, 'Il Setteh è affidabile');
        break;
      case 'liquidazione': {
        if (!others.length) break;
        const min = Math.min(...others.map(o => s.players[o].setteh));
        const target = clockwiseFrom(s, uid).find(o => o !== uid && s.players[o].setteh === min);
        if (tradable(s, p) > 0) {
          moveSetteh(s, uid, target, 1);
          log(s, `📦 Liquidazione Forzata: ${p.name} cede un Setteh™ a ${name(s, target)}.`);
        } else {
          next(s, { op: 'roll', purpose: 'Liquidazione Forzata', by: uid, then: { op: 'liquidazioneResolve', uid, target } });
        }
        break;
      }
      case 'arte':
        if (tradable(s, p) > 0 && others.length)
          next(s, { op: 'roll', purpose: 'Il 7 è Arte', by: uid, then: { op: 'arteResolve', uid } });
        break;
      case 'usucapione':
        if (!s.turn.traded) {
          if (tradable(s, p) > 0) {
            moveSetteh(s, uid, 'market', 1);
            log(s, `🏚️ Usucapione: ${p.name} non ha fatto compravendite e perde un Setteh™.`);
          } else pay(s, uid, 2, 'market', 'Usucapione');
        }
        break;
      case 'esproprio':
        if (tradable(s, p) > 0)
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
    if (pay(s, target, 5, uid, 'Il 7 è Arte')) {
      moveSetteh(s, uid, target, 1);
      log(s, `🎨 ${name(s, uid)} vende un Setteh™ d'arte a ${name(s, target)}.`);
    }
  },

  esproprioResolve(s, { uid }) {
    const { moved } = moveSetteh(s, uid, 'market', s.dice.value);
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
    refillHand(s, uid);
  },

  roll(s, { purpose, by, then }) {
    const v = d6();
    s.dice = { value: v, rolled: v, purpose, by, mods: [], at: CTX.now() };
    log(s, `🎲 ${name(s, by)} tira il dado (${purpose}): ${v}.`);
    next(s, then);
    openWindow(s, 'dice');
  },

  borsaResolve(s, { uid, bet }) {
    if (s.dice.value >= 4) {
      log(s, `📈 ${name(s, uid)} vince in Borsa: incassa ${mon(bet * 2)}!`);
      receive(s, uid, bet * 2);
    } else log(s, `📉 ${name(s, uid)} perde ${mon(bet)} in Borsa.`);
  },

  takeoverResolve(s, { uid, target }) {
    if (s.dice.value % 2) return log(s, `Take-over fallito (dispari).`);
    if (!alive(s, target) || tradable(s, s.players[target]) < 1) return log(s, 'Take-over fallito: nessun Setteh™ da prendere.');
    if (s.players[uid].coins < 2) return log(s, 'Take-over fallito: monete insufficienti.');
    pay(s, uid, 2, target);
    moveSetteh(s, target, uid, 1);
    log(s, `🏢 Take-over riuscito: ${name(s, uid)} prende un Setteh™ da ${name(s, target)} per 2 monete.`);
  },

  difesaResolve(s, { uid, by }) {
    if (s.dice.value <= 3) pay(s, uid, 2, 'market', 'Difesa Legale persa');
    else if (alive(s, by)) {
      log(s, `⚖️ Difesa Legale vinta: ${name(s, by)} deve 4 monete a ${name(s, uid)}.`);
      pay(s, by, 4, uid, 'Difesa Legale');
    }
  },

  cartelloResolve(s, { uid }) {
    const ring = clockwiseFrom(s, uid);
    const target = ring[(s.dice.value - 1) % ring.length];
    if (target === uid || !alive(s, target)) return log(s, `🕵️ Cartello del 7: il dado indica ${name(s, uid)} stesso, nessun furto.`);
    const { moved } = moveSetteh(s, target, uid, 2);
    log(s, `🕵️ Cartello del 7: ${name(s, uid)} ruba ${moved} Setteh™ a ${name(s, target)}.`);
  },

  fusioneResolve(s, { uid }) {
    const ring = clockwiseFrom(s, uid);
    const target = ring[(s.dice.value - 1) % ring.length];
    if (target === uid || !alive(s, target)) return log(s, `🤝 Fusione Aziendale: il dado indica ${name(s, uid)} stesso, nessuna fusione.`);
    const a = s.players[uid], b = s.players[target];
    const coins = a.coins + b.coins, normal = (a.setteh - a.plus) + (b.setteh - b.plus), plus = a.plus + b.plus;
    const half = x => Math.floor(x / 2);
    a.coins = b.coins = half(coins);
    a.plus = b.plus = half(plus);
    a.setteh = b.setteh = half(normal) + half(plus);
    log(s, `🤝 Fusione Aziendale tra ${a.name} e ${b.name}: ${mon(half(coins))} e ${a.setteh} Setteh™ ciascuno` +
      `${coins % 2 || normal % 2 || plus % 2 ? ' (gli avanzi vanno al Mercato)' : ''}.`);
  },

  tradeExec(s, { from, to, dir, qty, plus, unit, future }) {
    const buyer = dir === 'buy' ? from : to;
    const seller = dir === 'buy' ? to : from;
    const total = unit * qty;
    if (!alive(s, buyer) || !alive(s, seller)) return log(s, 'Compravendita annullata.');
    const sp = s.players[seller];
    const have = plus ? (frozen(s) ? 0 : sp.plus) : sp.setteh - sp.plus;
    if (have < qty || s.players[buyer].coins < total) return log(s, '❌ Compravendita fallita: condizioni non più valide.');
    pay(s, buyer, total, seller);
    moveSetteh(s, seller, buyer, qty, plus);
    log(s, `🤝 ${name(s, seller)} vende ${qty} Setteh™${plus ? '+' : ''} a ${name(s, buyer)} per ${mon(total)}.`);
    if (total > 2 && activeMarket(s) === 'nuovetasse') pay(s, seller, 1, 'market', 'Nuove Tasse');
    if (activeMarket(s) === 'sussidi') receive(s, seller, 3, 'Sussidi al 7');
    if (future) s.turn.futureDone = true;
  },

  essenzialeResolve(s, t) {
    next(s, { ...t, op: 'tradeExec', unit: s.dice.value });
  },

  auction(s, { from, setteh, plus }) {
    const bidders = aliveCaps(s);
    if (!bidders.length) return;
    log(s, `🔨 Asta a busta chiusa per ${setteh} Setteh™${plus ? ` (di cui ${plus} Setteh™+)` : ''} di ${name(s, from)}. Offerta minima 1 moneta.`);
    s.pending = { type: 'auction', from, setteh, plus, eligible: bidders, bids: {}, deadline: CTX.now() + AUCTION_MS };
  },

  insider(s, { uid }) {
    const id = drawMarket(s);
    if (!id) return log(s, 'Il mazzo Mercato è vuoto.');
    s.priv[uid].reveal = { kind: 'insider', cards: [id] };
    s.pending = { type: 'choice', kind: 'insider', uid, card: id };
  },

  manipulate(s, { uid }) {
    const cards = [];
    for (let i = 0; i < 3; i++) { const id = drawMarket(s); if (id) cards.push(id); }
    if (!cards.length) return log(s, 'Il mazzo Mercato è vuoto.');
    s.priv[uid].reveal = { kind: 'manipulate', cards };
    s.pending = { type: 'choice', kind: 'manipulate', uid, cards };
  },
};

function finish(s, winner, text) {
  s.status = 'finished';
  s.winner = winner;
  s.result = text;
  s.queue = [];
  dropChoice(s);
  log(s, `🏆 ${text}`);
}

function checkElimination(s) {
  if (s.status !== 'playing') return;
  const caps = aliveCaps(s);
  const total = s.seats.filter(u => isCap(s, u)).length;
  if (caps.length === 0)
    finish(s, s.superUid || 'market', 'Tutti i Capitalisti sono in BANCAROTTA: vince il Mercato!');
  else if (caps.length === 1 && total > 1)
    finish(s, caps[0], `${name(s, caps[0])} è l'ultimo Capitalista rimasto: Monopolio!`);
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
    TASKS[task.op](s, task);
    checkElimination(s);
  }
  throw new Error(`Ciclo del motore non terminato: ${trace.slice(-12).join(' > ')}`);
}

// ---------------------------------------------------------------- lobby

function emptyFront() {
  return { paradiso: false, capro: false, massetteria: null, querela: null, denuncia: null };
}

function newPlayer(uid, playerName) {
  return {
    uid, name: playerName, role: 'cap', coins: 0, setteh: 0, plus: 0, bankrupt: false,
    hand: [], front: emptyFront(), frontCards: {}, oot: false,
  };
}

function createGame(uid, playerName, code) {
  const s = {
    v: 1, code, hostUid: uid, status: 'lobby', seats: [uid], players: { [uid]: newPlayer(uid, playerName) },
    superUid: null, giro: 0, turnIndex: 0, order: [], turn: { uid: null, actionsLeft: 0 },
    market: { basePrice: 0, specBonus: 0, crackNext: false, active: null, deck: [], discard: [], tesoro: 0 },
    actionDeck: [], actionDiscard: [], cards: {}, queue: [], pending: null, dice: null,
    log: [], priv: { [uid]: { log: [], reveal: null } }, winner: null, result: null,
    lastActivity: CTX.now(),
  };
  log(s, `${playerName} ha creato la partita.`);
  return s;
}

function join(s, uid, playerName) {
  check(!s.players[uid]?.left, 'Hai lasciato questa partita: non puoi rientrare.');
  if (s.players[uid]) { s.players[uid].name = playerName; return; }
  check(s.status === 'lobby', 'La partita è già iniziata.');
  check(s.seats.length < MAX_PLAYERS, 'La partita è piena (7 giocatori).');
  s.seats.push(uid);
  s.players[uid] = newPlayer(uid, playerName);
  s.priv[uid] = { log: [], reveal: null };
  log(s, `${playerName} entra nella partita.`);
}

// A partita iniziata chi esce resta nell'elenco, ma fuori dal gioco. Se ospitava, indica chi subentra.
function quit(s, uid, heir) {
  const p = s.players[uid];
  check(s.status === 'playing' && p && !p.left, 'Non sei in gioco.');
  if (uid === s.hostUid) {
    check(s.players[heir] && heir !== uid && !s.players[heir].left, 'Scegli chi ospita al tuo posto.');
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
  else if (w.type === 'choice' && w.uid === uid) {
    dropChoice(s);
  } else if (w.type === 'auction') {
    w.eligible = w.eligible.filter(u => u !== uid);
    delete w.bids[uid];
    if (w.eligible.every(u => u in w.bids)) resolveAuction(s);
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
  s.queue.push({ op: 'giroStart' });
  run(s);
}

// ---------------------------------------------------------------- comandi in partita

function requireIdleTurn(s, uid) {
  check(s.status === 'playing', 'La partita non è in corso.');
  check(s.turn.uid === uid, 'Non è il tuo turno.');
  check(!s.pending && !s.queue.length, 'C\'è un\'azione in sospeso.');
  check(s.turn.actionsLeft > 0, 'Non hai più azioni.');
}

function futureObligation(s, uid) {
  if (activeMarket(s) !== 'futuro' || s.turn.futureDone || !isCap(s, uid)) return null;
  const left = leftOf(s, uid);
  const p = s.players[uid];
  if (!left || tradable(s, s.players[left]) < 1 || p.coins < 2 || p.front.querela) return null;
  return left;
}

function useAction(s) { s.turn.actionsLeft--; }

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
    check(activeMarket(s) !== 'crisi', 'Crisi del Setteh™: non puoi vendere nel tuo turno.');
    if (plus) check(p.plus > 0 && !frozen(s), 'Nessun Setteh™+ vendibile.');
    else check(p.setteh - p.plus > 0, 'Nessun Setteh™ da vendere.');
    useAction(s);
    s.turn.traded = true;
    const gain = marketSellPrice(s, plus);
    moveSetteh(s, uid, 'market', 1, plus);
    log(s, `💰 ${p.name} vende un Setteh™${plus ? '+' : ''} al Mercato per ${mon(gain)}.`);
    receive(s, uid, gain);
  },

  trade(s, uid, { target, dir, qty = 1, price: unit = 0, plus = false }) {
    requireIdleTurn(s, uid);
    check(isCap(s, uid), 'Azione non disponibile.');
    check(alive(s, target) && target !== uid, 'Scegli un Capitalista in gioco.');
    check(dir === 'buy' || dir === 'sell', 'Direzione non valida.');
    qty = Math.floor(qty); unit = Math.floor(unit);
    check(qty >= 1 && qty <= 7 && unit >= 0 && unit <= 999, 'Quantità o prezzo non validi.');
    const p = s.players[uid];
    const a = activeMarket(s);
    const left = futureObligation(s, uid);
    const future = !!left;
    if (left) check(target === left && dir === 'buy' && qty === 1 && unit >= 2 && !plus,
      `Il 7 è il Futuro: devi offrire almeno 2 monete per 1 Setteh™ a ${name(s, left)}.`);
    if (dir === 'buy') {
      check(!p.front.querela, 'Hai una Querela: non puoi comprare in questo turno.');
      check(a !== 'statale', 'Setteh™ Statale: si compra solo dal Mercato.');
    } else {
      check(!p.front.denuncia, 'Hai una Denuncia: non puoi vendere in questo turno.');
      check(a !== 'crisi', 'Crisi del Setteh™: non puoi vendere nel tuo turno.');
      const have = plus ? (frozen(s) ? 0 : p.plus) : p.setteh - p.plus;
      check(have >= qty, 'Non hai abbastanza Setteh™.');
    }
    if (plus) check(!frozen(s), 'Congelamento Asset: i Setteh™+ sono bloccati.');
    useAction(s);
    s.turn.traded = true;
    if (future) s.turn.futureDone = true;
    const t = { from: uid, to: target, dir, qty, plus, unit, future };
    if (dir === 'buy' && a === 'essenziale') {
      log(s, `🧺 ${p.name} chiede ${qty} Setteh™ a ${name(s, target)}: è un Bene essenziale, il prezzo lo decide il dado.`);
      next(s, { op: 'roll', purpose: 'Prezzo Bene essenziale', by: uid, then: { op: 'essenzialeResolve', ...t } });
      return;
    }
    if (dir === 'buy') check(p.coins >= unit * qty, 'Non hai abbastanza monete per questa offerta.');
    log(s, `📨 ${p.name} propone a ${name(s, target)} di ${dir === 'buy' ? 'comprare' : 'vendere'} ${qty} Setteh™${plus ? '+' : ''} a ${mon(unit)} l'uno.`);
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
    removeFromHand(s, uid, card);
    useAction(s);
    s.actionDiscard.push(card);
    const p = s.players[uid];
    const bonus = activeMarket(s) === 'etico' && p.setteh > 0 ? 1 : 0;
    log(s, `🗑️ ${p.name} scarta «${cardName(s, card)}» e guadagna ${1 + bonus} moneta${bonus ? 'e' : ''}.`);
    receive(s, uid, 1 + bonus);
  },

  pass(s, uid) {
    check(s.status === 'playing' && !s.pending && !s.queue.length, 'C\'è un\'azione in sospeso.');
    check(s.turn.uid === uid, 'Non è il tuo turno.');
    check(!futureObligation(s, uid), 'Il 7 è il Futuro: devi prima tentare l\'acquisto dal Capitalista alla tua sinistra.');
    log(s, `⏭️ ${name(s, uid)} passa.`);
    s.turn.actionsLeft = 0;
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

    check(!w && !s.queue.length, 'C\'è un\'azione in sospeso.');
    if (!own) {
      check(def.outOfTurn, 'Questa carta si gioca solo nel tuo turno.');
      check(!s.players[uid].oot, 'Hai già giocato una carta fuori turno in questo giro.');
    } else {
      check(s.turn.actionsLeft > 0, 'Non hai più azioni.');
      check(!futureObligation(s, uid), 'Il 7 è il Futuro: devi prima tentare l\'acquisto dal Capitalista alla tua sinistra.');
    }
    validateCard(s, uid, k, params);
    removeFromHand(s, uid, card);
    spendCard(s, uid);
    log(s, `🃏 ${name(s, uid)} gioca «${def.name}»${own ? '' : ' fuori turno ⚡'}.`);
    applyCard(s, uid, card, k, params);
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
      const k = key(s, params.pick);
      if (k === 'massetteria') check(alive(s, params.target), 'Scegli il Capitalista che diventa Membro della MasSETTEria.');
      s.pending = null;
      s.priv[uid].reveal = null;
      for (const id of c.cards) if (id !== params.pick) s.market.deck.unshift(id);
      log(s, `🎛️ Il S.U.P.e.R. Mercato manipola il mercato.`);
      activateMarket(s, params.pick, 'super', params.target);
    }
  },

  bid(s, uid, { amount }) {
    const a = s.pending;
    check(a?.type === 'auction' && a.eligible.includes(uid), 'Nessuna asta in corso per te.');
    amount = Math.floor(amount);
    check(amount === 0 || (amount >= 1 && amount <= s.players[uid].coins), 'Offerta non valida (0 = nessuna offerta).');
    a.bids[uid] = amount;
    if (a.eligible.every(u => u in a.bids)) resolveAuction(s);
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
      else if (c.kind === 'insider') COMMANDS.choose(s, c.uid, { option: 'bottom' });
      else if (c.kind === 'manipulate') {
        const pick = c.cards.find(id => key(s, id) !== 'massetteria') || c.cards[0];
        COMMANDS.choose(s, c.uid, { pick, target: aliveCaps(s)[0] });
      }
    }
    if (!s.pending && !s.queue.length && s.turn.actionsLeft > 0) {
      log(s, `⏰ ${name(s, s.turn.uid)} è inattivo: il turno viene saltato.`);
      s.turn.actionsLeft = 0;
      s.turn.futureDone = true;
    }
  },

  // Chiunque può chiamarlo: chiude finestre/proposte/aste scadute.
  tick(s) {
    const p = s.pending;
    if (!p || !p.deadline || CTX.now() < p.deadline) return;
    if (p.type === 'window') s.pending = null;
    else if (p.type === 'trade') {
      log(s, `⌛ ${name(s, p.uid)} non risponde: proposta rifiutata.`);
      COMMANDS.respond(s, p.uid, { accept: false });
    } else if (p.type === 'auction') resolveAuction(s);
  },
};

function resolveAuction(s) {
  const a = s.pending;
  s.pending = null;
  let bids = Object.entries(a.bids).filter(([u, b]) => b >= 1 && alive(s, u) && s.players[u].coins >= b);
  if (!bids.length) {
    log(s, `🔨 Nessuna offerta: i Setteh™ di ${name(s, a.from)} tornano al Mercato.`);
    return;
  }
  const max = Math.max(...bids.map(([, b]) => b));
  let tied = bids.filter(([, b]) => b === max).map(([u]) => u);
  while (tied.length > 1) {
    const rolls = tied.map(u => [u, d6()]);
    log(s, `🎲 Spareggio d'asta: ${rolls.map(([u, v]) => `${name(s, u)} ${v}`).join(', ')}.`);
    const min = Math.min(...rolls.map(([, v]) => v));
    const losers = rolls.filter(([, v]) => v === min);
    if (losers.length < tied.length) tied = tied.filter(u => !losers.some(([l]) => l === u));
  }
  const w = tied[0];
  pay(s, w, max, 'market');
  const p = s.players[w];
  p.setteh += a.setteh;
  p.plus += a.plus;
  log(s, `🔨 ${p.name} si aggiudica ${a.setteh} Setteh™ per ${mon(max)}.`);
}

function validateCard(s, uid, k, params) {
  const p = s.players[uid];
  const others = aliveCaps(s).filter(u => u !== uid);
  const need = n => check(p.coins >= n, `Servono ${mon(n)}.`);
  switch (k) {
    case 'capo': fail('Il Capo della MasSETTEria si gioca da solo.'); break;
    case 'lobbying': need(3); check(s.market.deck.length + s.market.discard.length > 0, 'Il mazzo Mercato è vuoto.'); break;
    case 'paradiso': check(!p.front.paradiso, 'Hai già un Paradiso Fiscale davanti.'); break;
    case 'pubblicizzare': need(1); break;
    case 'startup': need(2); break;
    case 'takeover': {
      need(2);
      const max = Math.max(0, ...others.map(o => tradable(s, s.players[o])));
      check(max > 0, 'Nessun avversario ha Setteh™ da prendere.');
      check(others.includes(params.target) && tradable(s, s.players[params.target]) === max,
        'Scegli il Capitalista con più Setteh™.');
      break;
    }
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
    case 'innovazione': need(2); check(p.setteh - p.plus > 0, 'Non hai Setteh™ da innovare.'); break;
    case 'inclusivo': {
      const all = aliveCaps(s);
      const min = Math.min(...all.map(o => s.players[o].setteh));
      check(all.includes(params.target) && s.players[params.target].setteh === min, 'Scegli il Capitalista con meno Setteh™.');
      break;
    }
    case 'bolla':
      need(4);
      check(!p.front.denuncia && activeMarket(s) !== 'crisi', 'In questo momento non puoi vendere.');
      check(tradable(s, p) > 0, 'Non hai Setteh™ da vendere.');
      break;
    case 'capro': check(!p.front.capro, 'Hai già un Capro Espiatorio davanti.'); break;
  }
}

function applyCard(s, uid, id, k, params) {
  const p = s.players[uid];
  const discard = () => s.actionDiscard.push(id);
  switch (k) {
    case 'lobbying': discard(); pay(s, uid, 3); flipMarket(s, uid); break;
    case 'paradiso': placeFront(s, uid, 'paradiso', id); break;
    case 'rebranding': discard(); receive(s, uid, 2, 'Rebranding'); break;
    case 'pubblicizzare':
      discard();
      pay(s, uid, 1);
      for (const o of aliveCaps(s).filter(u => u !== uid)) pay(s, o, 1, uid, 'Pubblicizzare');
      break;
    case 'startup':
      discard(); pay(s, uid, 2); moveSetteh(s, 'market', uid, 1);
      log(s, `🚀 ${p.name} ottiene un Setteh™ dalla Start-up.`);
      break;
    case 'takeover':
      discard();
      next(s, { op: 'roll', purpose: 'Take-over (pari = riuscito)', by: uid, then: { op: 'takeoverResolve', uid, target: params.target } });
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
    case 'dividendi': discard(); receive(s, uid, 2 * p.setteh, 'Dividendi'); break;
    case 'bolla': {
      discard();
      pay(s, uid, 4);
      if (!alive(s, uid)) break;
      const unit = price(s) + 2;
      const normal = p.setteh - p.plus, plus = frozen(s) ? 0 : p.plus;
      const gain = normal * unit + plus * unit * 2;
      p.setteh -= normal + plus; p.plus -= plus;
      s.turn.traded = s.turn.uid === uid ? true : s.turn.traded;
      log(s, `🫧 Bolla Finanziaria: ${p.name} vende ${normal + plus} Setteh™ per ${mon(gain)}.`);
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
      for (const u of aliveCaps(s)) if (s.players[u].setteh) pay(s, u, s.players[u].setteh, 'market', 'Crack Finanziario');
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
  removeFromHand(s, uid, id);
  spendCard(s, uid);
  w.passed.push(uid);
  s.actionDiscard.push(id);
  if (k === 'bustarella') {
    const delta = params.delta === -1 ? -1 : 1;
    const before = s.dice.value;
    s.dice.value = Math.min(6, Math.max(1, before + delta));
    s.dice.mods.push({ uid, delta });
    log(s, `💸 ${name(s, uid)} gioca una Bustarella: il dado passa da ${before} a ${s.dice.value}.`);
  } else if (k === 'merce') {
    const f = w.flipper;
    log(s, `🔥 ${name(s, uid)} gioca «Merce che scotta» contro ${name(s, f)}.`);
    if (alive(s, f) && moveSetteh(s, f, uid, 1).moved) log(s, `${name(s, f)} regala un Setteh™ a ${name(s, uid)}.`);
    else if (alive(s, f)) pay(s, f, 2, uid, 'Merce che scotta');
    drawAction(s, uid, 1);
  }
}

// ---------------------------------------------------------------- API

function apply(s, uid, type, params = {}, ctx) {
  const prev = CTX;
  if (ctx) CTX = { ...CTX, ...ctx };
  try {
    if (type === 'join') join(s, uid, params.name);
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
function projectPublic(s) {
  const players = {};
  for (const uid of s.seats) {
    const p = s.players[uid];
    players[uid] = {
      name: p.name, role: p.role, coins: p.coins, setteh: p.setteh, plus: p.plus,
      bankrupt: p.bankrupt, left: !!p.left, handCount: p.hand.length, oot: p.oot, front: p.front,
    };
  }
  let pending = null;
  const pd = s.pending;
  if (pd) {
    if (pd.type === 'window') pending = { type: 'window', kind: pd.kind, deadline: pd.deadline, flipper: pd.flipper || null };
    else if (pd.type === 'trade') pending = { ...pd };
    else if (pd.type === 'auction') pending = {
      type: 'auction', from: pd.from, setteh: pd.setteh, plus: pd.plus, eligible: pd.eligible,
      done: Object.keys(pd.bids), deadline: pd.deadline,
    };
    else if (pd.type === 'choice') pending = { type: 'choice', kind: pd.kind, uid: pd.uid };
  }
  return {
    code: s.code, status: s.status, hostUid: s.hostUid, seats: s.seats, superUid: s.superUid,
    giro: s.giro, turn: { uid: s.turn.uid, actionsLeft: s.turn.actionsLeft, futureDone: !!s.turn.futureDone },
    players,
    market: {
      price: s.status === 'playing' || s.status === 'finished' ? price(s) : null,
      basePrice: s.market.basePrice, active: activeMarket(s), tesoro: s.market.tesoro,
      deckCount: s.market.deck.length, crackNext: s.market.crackNext,
    },
    actionDeckCount: s.actionDeck.length,
    dice: s.dice, pending, log: s.log, winner: s.winner, result: s.result,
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
    bid: pd?.type === 'auction' ? (pd.bids[uid] ?? null) : null,
    futureLeft: s.status === 'playing' && s.turn.uid === uid ? futureObligation(s, uid) : null,
  };
}

// Per il banco di prova delle carte (js/testbench.js): in partita non si usano.
const tools = { run, flipMarket, drawAction, emptyFront };

export { GameError, createGame, apply, projectPublic, projectPrivate, withCtx, price, MAX_PLAYERS, tools };
