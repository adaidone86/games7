// Interfaccia di SETTEH™: disegna la partita e trasforma i tocchi in mosse.
import { connect, IS_LOCALHOST } from './net.js';
import { createGame } from './host.js';
import { Session } from './session.js';
import { ACTION_CARDS, MARKET_CARDS } from './cards.js';

// ------------------------------------------------------------------ stato

const ACTION = Object.fromEntries(ACTION_CARDS.map(c => [c.key, c]));
const MARKET = Object.fromEntries(MARKET_CARDS.map(c => [c.key, c]));
// Su localhost ogni scheda è un giocatore diverso, quindi ricorda per conto suo.
const store = IS_LOCALHOST ? sessionStorage : localStorage;
let net = null;
let session = null;
let uid = null;
let pub = null;
let priv = null;
let busy = false;
let leaving = false;
const ui = { form: null, selected: null, manipPick: null, lastDiceAt: null, shownReveal: null, endClosed: false };

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const serverNow = () => net.now();
const coins = n => `${n} ${n === 1 ? 'moneta' : 'monete'}`;
const pname = u => (u === 'market' ? 'il Mercato' : pub?.players[u]?.name ?? '?');
const me = () => pub?.players[uid];
const aliveCaps = () => pub.seats.filter(u => pub.players[u].role === 'cap' && !pub.players[u].bankrupt);

// ------------------------------------------------------------------ mosse e collegamento

// Una mossa alla volta: un doppio tocco non deve comprare due volte.
async function guarded(task) {
  if (busy) return false;
  busy = true;
  const timer = setTimeout(() => ($('loading').hidden = false), 350);
  try {
    await task();
    return true;
  } catch (e) {
    toast(e.message || 'Errore di rete');
    return false;
  } finally {
    clearTimeout(timer);
    busy = false;
    $('loading').hidden = true;
  }
}

const act = (type, params = {}) => guarded(() => session.send(type, params));

function toast(text, ok = false) {
  const t = $('toast');
  t.textContent = text;
  t.className = ok ? 'toast ok' : 'toast';
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 3500);
}

function openSession(code) {
  session?.close();
  const s = new Session(net, code, {
    onChange: () => {
      if (session !== s) return;
      pub = s.pub;
      priv = s.priv;
      render();
    },
    onGone: msg => { if (session === s) leaveLocal(leaving ? null : msg); },
    onError: e => { console.error(e); toast('Problema di collegamento con la partita.'); },
  });
  session = s;
  return s;
}

async function enter(code, { name } = {}) {
  const s = openSession(code);
  try {
    if (name) await s.send('join', { name });
    await s.open();
  } catch (e) {
    if (session === s) { s.close(); session = null; }
    throw e;
  }
  store.setItem('setteh.game', code);
  history.replaceState(null, '', `?g=${code}`);
}

function leaveLocal(msg) {
  session?.close();
  session = pub = priv = null;
  Object.assign(ui, { form: null, selected: null, manipPick: null, shownReveal: null, endClosed: false });
  store.removeItem('setteh.game');
  history.replaceState(null, '', location.pathname);
  if (msg) toast(msg);
  render();
}

// ------------------------------------------------------------------ carte

function cardHTML(kind, k, { cls = '', id = '' } = {}) {
  const def = kind === 'action' ? ACTION[k] : MARKET[k];
  if (!def) return '';
  const notes = [def.outOfTurn && '⚡', def.draws && '+1 carta', def.auto && 'automatica'].filter(Boolean).join(' · ');
  const tag = id ? 'button' : 'div';
  return `<${tag} class="card ${kind} ${cls}" ${id ? `data-card="${esc(id)}" aria-pressed="${cls.includes('selected')}"` : ''}>
    <span class="cname">${esc(def.name)}</span><span class="ctext">${esc(def.text)}</span><span class="cfoot">${notes}</span></${tag}>`;
}

// ------------------------------------------------------------------ render

// Ricostruisce una sezione solo se i dati che mostra sono cambiati (così i campi in
// cui si sta scrivendo non vengono azzerati a ogni aggiornamento).
function patch(el, sig, build) {
  if (el.dataset.sig === sig) return false;
  el.dataset.sig = sig;
  el.innerHTML = build();
  return true;
}

function show(screen) {
  for (const s of ['home', 'lobby', 'game']) $(s).hidden = s !== screen;
}

function render(force) {
  if (force) document.querySelectorAll('[data-sig]').forEach(el => delete el.dataset.sig);
  if (!pub) return show('home');
  if (pub.status === 'lobby') { show('lobby'); return renderLobby(); }
  show('game');
  renderGame();
}

function renderLobby() {
  $('lobbyCode').textContent = pub.code;
  $('lobbyCount').textContent = `(${pub.seats.length}/7)`;
  $('lobbyPlayers').innerHTML = pub.seats.map((u, i) => `<li>
      <span>${i + 1}. ${esc(pub.players[u].name)}${u === uid ? ' <span class="muted">(tu)</span>' : ''}</span>
      ${u === pub.hostUid ? '<span class="muted">ospita</span>' : ''}</li>`).join('');
  const host = pub.hostUid === uid;
  const seven = pub.seats.length === 7;
  $('superPick').hidden = !(host && seven);
  if (host && seven) {
    const sel = $('superSelect');
    const prev = sel.value || pub.seats[6];
    sel.innerHTML = pub.seats.map(u => `<option value="${u}">${esc(pub.players[u].name)}</option>`).join('');
    sel.value = pub.seats.includes(prev) ? prev : pub.seats[6];
  }
  $('startBtn').hidden = !host;
  $('startBtn').disabled = pub.seats.length < 2;
  $('lobbyHint').textContent = host
    ? (pub.seats.length < 2 ? 'Condividi il codice: servono almeno 2 giocatori.' : 'Quando ci siete tutti, avvia la partita.')
    : `In attesa che ${pname(pub.hostUid)} avvii la partita…`;
  $('leaveBtn').textContent = host ? 'Chiudi la partita' : 'Esci';
}

function renderGame() {
  const p = me();
  const isSuper = p.role === 'super';
  $('gameCode').textContent = pub.code;
  $('statGiro').textContent = pub.giro || '–';
  $('statPrice').textContent = pub.market.price ?? '–';
  $('statTesoro').textContent = pub.market.tesoro;
  $('statDecks').textContent = `Mazzi: ${pub.actionDeckCount} azione, ${pub.market.deckCount} mercato`;
  const die = $('statDice');
  die.textContent = pub.dice ? pub.dice.value : '·';
  if (pub.dice && pub.dice.at !== ui.lastDiceAt) {
    ui.lastDiceAt = pub.dice.at;
    die.classList.remove('rolled'); void die.offsetWidth; die.classList.add('rolled');
  }

  patch($('players'), JSON.stringify([pub.players, pub.turn.uid, pub.seats]), renderPlayers);
  if (patch($('marketCard'), String(pub.market.active), renderHeadline)) {
    $('marketCard').classList.remove('fresh'); void $('marketCard').offsetWidth; $('marketCard').classList.add('fresh');
  }
  const hostGone = pub.status === 'playing' && !session.hostOnline;
  $('hostBanner').hidden = !hostGone;
  $('hostBanner').textContent = hostGone ? `${pname(session.hostUid)} ospita la partita ma non è in linea: si riprende al suo rientro.` : '';
  patch($('pendingPanel'), JSON.stringify([pub.pending, pub.turn, pub.dice, priv?.react, priv?.bid, priv?.reveal, ui.manipPick]), renderPending);
  patch($('actionPanel'), JSON.stringify([pub.turn, !!pub.pending, p, pub.market, ui.form, priv?.futureLeft, aliveCaps()]), renderActions);
  $('actionPanel').hidden = p.bankrupt;
  $('handWrap').hidden = isSuper || p.bankrupt;
  const handSig = JSON.stringify([priv?.hand, ui.selected, pub.pending, pub.turn, p.front, p.oot, aliveCaps()]);
  patch($('hand'), handSig, renderHand);
  patch($('cardDetail'), handSig, renderCardDetail);
  $('cardDetail').hidden = !ui.selected;
  $('ootBadge').textContent = p.oot ? '⚡ già usata in questo giro' : '⚡ una per giro, anche fuori turno';
  renderLog();
  renderReveal();
  renderEnd();
}

function renderHeadline() {
  const def = MARKET[pub.market.active];
  if (!def) return '<h2>Nessuna legge in vigore</h2>';
  return `<p class="kicker">Legge in vigore</p><h2>${esc(def.name)}</h2><p>${esc(def.text)}</p>`;
}

// Sette cifre: quelle accese sono i Setteh™ posseduti, con sette esatti si vince.
function sevens(p) {
  const digits = Array.from({ length: 7 }, (_, i) =>
    i < p.plus ? '<b class="plus">7</b>' : i < p.setteh ? '<b>7</b>' : '7').join('');
  return `<span class="sevens" role="img" aria-label="${p.setteh} Setteh™, di cui ${p.plus} Setteh™+">${digits}${p.setteh > 7 ? `<i> +${p.setteh - 7}</i>` : ''}</span>`;
}

function renderPlayers() {
  const rows = pub.seats.map(u => {
    const p = pub.players[u];
    const f = p.front || {};
    const tags = [];
    if (p.role === 'super') tags.push('<span class="seal">S.U.P.e.R. Mercato</span>');
    if (p.bankrupt) tags.push('<span class="bad">Bancarotta</span>');
    if (f.querela) tags.push(`<span class="bad">Querela di ${esc(pname(f.querela.by))}: non compra</span>`);
    if (f.denuncia) tags.push(`<span class="bad">Denuncia di ${esc(pname(f.denuncia.by))}: non vende</span>`);
    if (f.paradiso) tags.push('<span class="good">Paradiso Fiscale</span>');
    if (f.capro) tags.push('<span class="good">Capro Espiatorio</span>');
    if (f.massetteria) tags.push(`<span class="seal">MasSETTEria: ${coins(f.massetteria.coins)}, ancora ${f.massetteria.left} turni</span>`);
    const isCap = p.role === 'cap';
    return `<div class="prow ${pub.turn.uid === u ? 'turn' : ''} ${u === uid ? 'me' : ''} ${p.bankrupt ? 'bankrupt' : ''}">
      <span class="pname">${esc(p.name)}</span><span class="coins">${isCap ? p.coins : '∞'}</span>
      ${isCap ? sevens(p) : '<span></span>'}<span>${isCap ? p.handCount : ''}</span>
      ${tags.length ? `<div class="tags">${tags.join('')}</div>` : ''}</div>`;
  });
  return `<div class="prow head"><span>Capitalista</span><span>Monete</span><span>Setteh™</span><span>Carte</span></div>${rows.join('')}`;
}

function countdown(deadline, total) {
  return `<div class="row"><span class="muted">Tempo:</span><span class="countdown" data-deadline="${deadline}">–</span></div>
    <div class="bar"><i data-deadline="${deadline}" data-total="${total}"></i></div>`;
}

function renderPending() {
  const pd = pub.pending;
  if (!pd) {
    if (pub.status !== 'playing') return '';
    if (pub.turn.uid === uid) return '';
    const who = pub.turn.uid === 'market' ? 'il Mercato' : pname(pub.turn.uid);
    return `<div class="box calm"><div class="title">Turno di ${esc(who)}</div>
      <div class="muted">Azioni rimaste: ${pub.turn.actionsLeft}</div></div>`;
  }
  if (pd.type === 'window') {
    const react = priv?.react || [];
    const head = pd.kind === 'dice'
      ? `${esc(pub.dice?.purpose)}: <b>${pub.dice?.value}</b>${pub.dice && pub.dice.value !== pub.dice.rolled ? ` <span class="muted">(tirato ${pub.dice.rolled})</span>` : ''}`
      : `${esc(pname(pd.flipper))} ha girato una Carta Mercato`;
    let body;
    if (react.length && pd.kind === 'dice') body = `<div class="row">
        <button class="btn primary" data-act="react" data-card="${react[0]}" data-delta="1">Bustarella +1</button>
        <button class="btn primary" data-act="react" data-card="${react[0]}" data-delta="-1">Bustarella −1</button>
        <button class="btn ghost" data-act="windowPass">Non reagire</button></div>`;
    else if (react.length) body = `<div class="row">
        <button class="btn primary" data-act="react" data-card="${react[0]}">Merce che scotta</button>
        <button class="btn ghost" data-act="windowPass">Non reagire</button></div>`;
    else body = '<div class="muted">Finestra di reazione: qualcuno potrebbe giocare una carta…</div>';
    return `<div class="box ${react.length ? 'urgent' : ''}"><div class="title">${head}</div>${body}${countdown(pd.deadline, 10000)}</div>`;
  }
  if (pd.type === 'trade') {
    const verb = pd.dir === 'buy' ? 'comprare da' : 'vendere a';
    const what = `${pd.qty} Setteh™${pd.plus ? '+' : ''} a ${pd.unit} monete l'uno (totale ${pd.unit * pd.qty})`;
    const text = `${esc(pname(pd.from))} vuole ${verb} ${esc(pname(pd.to))} ${what}.`;
    const body = pd.to === uid ? `<div class="row">
        <button class="btn primary" data-act="respond" data-accept="1">Accetta</button>
        <button class="btn danger" data-act="respond" data-accept="0">Rifiuta${pd.future ? ' (paghi 3 monete)' : ''}</button></div>`
      : `<div class="muted">In attesa della risposta di ${esc(pname(pd.to))}…</div>`;
    return `<div class="box ${pd.to === uid ? 'urgent' : ''}"><div class="title">Proposta di compravendita</div><div>${text}</div>
      ${pd.future ? '<div class="notice">Il 7 è il Futuro: chi rifiuta paga 3 monete.</div>' : ''}${body}${countdown(pd.deadline, 60000)}</div>`;
  }
  if (pd.type === 'auction') {
    const canBid = pd.eligible.includes(uid) && priv?.bid == null;
    const body = canBid ? `<div class="subform">
        <label>Offerta <input type="number" id="bidInput" min="0" max="${me().coins}" value="1"></label>
        <button class="btn primary" data-act="bid">Offri in busta chiusa</button>
        <button class="btn ghost" data-act="bid0">Nessuna offerta</button></div>`
      : priv?.bid != null ? `<div class="muted">Hai offerto ${priv.bid} monete. In attesa degli altri…</div>`
      : '<div class="muted">Asta in corso tra i Capitalisti…</div>';
    return `<div class="box ${canBid ? 'urgent' : ''}"><div class="title">Asta per ${pd.setteh} Setteh™${pd.plus ? ` (${pd.plus}+)` : ''} di ${esc(pname(pd.from))}</div>
      <div class="muted">Hanno già offerto: ${pd.done.map(u => esc(pname(u))).join(', ') || 'nessuno'}</div>
      ${body}${countdown(pd.deadline, 60000)}</div>`;
  }
  if (pd.type === 'choice') {
    if (pd.uid !== uid) {
      const what = { austerity: 'decida per l\'Austerity', insider: 'usi l\'Insider Trading', manipulate: 'manipoli il mercato' }[pd.kind];
      return `<div class="box calm"><div class="title">In attesa che ${esc(pname(pd.uid))} ${what}…</div></div>`;
    }
    if (pd.kind === 'austerity') return `<div class="box urgent"><div class="title">Austerity</div>
      <div>Paga 1 moneta o rinuncia a una delle tue azioni.</div><div class="row">
      <button class="btn primary" data-act="choose" data-option="pay">Paga 1 moneta</button>
      <button class="btn" data-act="choose" data-option="skip">Rinuncia a un'azione</button></div></div>`;
    const cards = priv?.reveal?.cards || [];
    if (pd.kind === 'insider') return `<div class="box urgent"><div class="title">Insider Trading — solo tu vedi questa carta</div>
      <div class="card-row">${cards.map(c => cardHTML('market', c.key)).join('')}</div><div class="row">
      <button class="btn primary" data-act="choose" data-option="play">Giocala</button>
      <button class="btn" data-act="choose" data-option="bottom">In fondo al mazzo (+1 moneta)</button></div></div>`;
    if (pd.kind === 'manipulate') {
      const pick = cards.find(c => c.id === ui.manipPick);
      const needTarget = pick?.key === 'massetteria';
      return `<div class="box urgent"><div class="title">Manipolazione del Mercato — scegli la carta da attivare</div>
        <div class="card-row">${cards.map(c => cardHTML('market', c.key, { cls: `clickable ${c.id === ui.manipPick ? 'selected' : ''}`, id: c.id })).join('')}</div>
        ${needTarget ? `<label class="field"><span>Chi diventa Membro della MasSETTEria?</span>${targetSelect('manipTarget', aliveCaps())}</label>` : ''}
        <div class="row"><button class="btn primary" data-act="manipConfirm" ${pick ? '' : 'disabled'}>Attiva la carta scelta</button></div></div>`;
    }
  }
  return '';
}

function targetSelect(id, uids) {
  return `<select id="${id}">${uids.map(u => `<option value="${u}">${esc(pname(u))}</option>`).join('')}</select>`;
}

function renderActions() {
  const p = me();
  const t = pub.turn;
  const mine = t.uid === uid && !pub.pending && pub.status === 'playing';
  const afk = pub.status === 'playing' && serverNow() - pub.lastActivity > pub.afkMs && t.uid !== uid;
  const afkBtn = afk ? `<button class="btn small ghost" data-act="skipAfk">Salta il giocatore inattivo</button>` : '';
  if (!mine) {
    return `<div class="head"><h3>Azioni</h3>${afkBtn}</div>
      <div class="muted">${t.uid === uid ? 'Attendi la risoluzione in corso…' : 'Non è il tuo turno.'}${p.role === 'cap' && !p.bankrupt && !p.oot ? ' Puoi comunque giocare una carta ⚡ (Querela, Denuncia, Difesa Legale) dalla tua mano.' : ''}</div>`;
  }
  const pips = Array.from({ length: Math.max(t.actionsLeft, 2) }, (_, i) => `<i class="${i < t.actionsLeft ? '' : 'off'}"></i>`).join('');
  const head = `<div class="head"><h3>Tocca a te</h3><div class="pips" title="Azioni rimaste">${pips}</div></div>`;
  const others = aliveCaps().filter(u => u !== uid);

  if (p.role === 'super') {
    return `${head}<div class="action-grid">
      <button class="btn" data-form="inspect">Anti-Corruzione</button>
      <button class="btn" data-act="manipulate">Manipolazione del Mercato</button>
      <button class="btn ghost" data-act="pass">Passa il turno</button></div>
      ${ui.form === 'inspect' ? `<div class="subform"><label>Ispeziona ${targetSelect('inspectTarget', others.concat(aliveCaps().filter(u => u !== uid && !others.includes(u))))}</label>
        <button class="btn primary" data-act="inspect">Ispeziona la mano</button></div>` : ''}`;
  }

  const a = pub.market.active;
  const price = pub.market.price;
  if (priv?.futureLeft) {
    return `${head}<div class="notice">Il 7 è il Futuro: prima di tutto devi offrire almeno 2 monete per 1 Setteh™ a <b>${esc(pname(priv.futureLeft))}</b>.</div>
      <div class="subform"><label>Prezzo <input type="number" id="futurePrice" min="2" max="${p.coins}" value="2"></label>
      <button class="btn primary" data-act="future">Proponi l'acquisto</button></div>`;
  }
  const normal = p.setteh - p.plus;
  const canSell = !p.front.denuncia && a !== 'crisi';
  const sellPrice = a === 'opi' ? 5 : price;
  let form = '';
  if (ui.form === 'trade') {
    form = `<div class="subform">
      <label>Con ${targetSelect('tradeTarget', others)}</label>
      <label><select id="tradeDir">${a === 'statale' ? '' : '<option value="buy">Compro</option>'}<option value="sell">Vendo</option></select></label>
      <label>Quantità <input type="number" id="tradeQty" min="1" max="7" value="1"></label>
      <label>Prezzo cad. <input type="number" id="tradePrice" min="0" value="${price}"></label>
      ${p.plus ? '<label><input type="checkbox" id="tradePlus"> Setteh™+</label>' : ''}
      <button class="btn primary" data-act="trade">Invia proposta</button></div>
      ${a === 'statale' ? '<div class="muted">Setteh™ Statale: puoi solo vendere agli altri Capitalisti.</div>' : ''}
      ${a === 'essenziale' ? '<div class="muted">Bene essenziale: se compri, l\'altro non può rifiutare e il prezzo lo decide il dado.</div>' : ''}`;
  } else if (ui.form === 'borsa') {
    form = `<div class="subform"><label>Puntata <input type="number" id="borsaBet" min="1" max="${p.coins}" value="${Math.min(3, p.coins)}"></label>
      <button class="btn primary" data-act="borsa">Tira il dado</button>
      <span class="muted">1-3 perdi tutto · 4-6 raddoppi</span></div>`;
  }
  return `${head}<div class="action-grid">
    <button class="btn" data-act="buy" ${p.front.querela || p.coins < price ? 'disabled' : ''}>Compra dal Mercato (${price})</button>
    <button class="btn" data-act="sell" ${!canSell || normal < 1 ? 'disabled' : ''}>Vendi al Mercato (${sellPrice})</button>
    ${p.plus ? `<button class="btn" data-act="sellPlus" ${!canSell || a === 'congelamento' ? 'disabled' : ''}>Vendi Setteh™+ (${sellPrice * 2})</button>` : ''}
    <button class="btn" data-form="trade" ${others.length ? '' : 'disabled'}>Tratta con un Capitalista</button>
    <button class="btn" data-form="borsa" ${p.coins < 1 ? 'disabled' : ''}>Gioca in Borsa</button>
    <button class="btn ghost" data-act="pass">Passa il turno</button>
  </div>${form}
  <div class="muted">Oppure tocca una carta per giocarla o scartarla.</div>`;
}

function renderHand() {
  const hand = priv?.hand || [];
  if (me().role === 'super') return '';
  if (!hand.length) return '<p class="muted">Nessuna carta</p>';
  if (ui.selected && !hand.some(c => c.id === ui.selected)) ui.selected = null;
  return hand.map(c => cardHTML('action', c.key, { cls: `clickable ${c.id === ui.selected ? 'selected' : ''}`, id: c.id })).join('');
}

function renderCardDetail() {
  const c = (priv?.hand || []).find(x => x.id === ui.selected);
  if (!c) return '';
  const def = ACTION[c.key];
  const p = me();
  const t = pub.turn;
  const idle = !pub.pending && pub.status === 'playing';
  const ownTurn = idle && t.uid === uid && t.actionsLeft > 0 && !priv?.futureLeft;
  const others = aliveCaps().filter(u => u !== uid);
  let body = '';
  let canPlay = false;
  if (def.reaction) {
    body = `<div class="muted">${def.reaction === 'dice'
      ? 'Si gioca subito dopo un tiro di dado, dal riquadro della finestra di reazione.'
      : 'Si gioca quando un altro Capitalista gira una Carta Mercato, dal riquadro della finestra di reazione.'}</div>`;
  } else if (def.auto) {
    body = '<div class="muted">Si gioca da sola appena pescata.</div>';
  } else {
    canPlay = ownTurn || (idle && t.uid !== uid && def.outOfTurn && !p.oot && !p.bankrupt);
    if (def.target === 'player') body = `<label class="field"><span>Contro</span>${targetSelect('cardTarget', others)}</label>`;
    if (def.target === 'richest') {
      const max = Math.max(0, ...others.map(u => pub.players[u].setteh));
      body = `<label class="field"><span>Capitalista con più Setteh™</span>${targetSelect('cardTarget', others.filter(u => pub.players[u].setteh === max && max > 0))}</label>`;
    }
    if (def.target === 'poorest') {
      const all = aliveCaps();
      const min = Math.min(...all.map(u => pub.players[u].setteh));
      body = `<label class="field"><span>Capitalista con meno Setteh™</span>${targetSelect('cardTarget', all.filter(u => pub.players[u].setteh === min))}</label>`;
    }
    if (def.target === 'lawsuit') {
      const opts = ['querela', 'denuncia'].filter(k => p.front[k]);
      body = opts.length
        ? `<label class="field"><span>Annulla</span><select id="cardLawsuit">${opts.map(k => `<option value="${k}">${k === 'querela' ? 'Querela' : 'Denuncia'}</option>`).join('')}</select></label>`
        : '<div class="muted">Non hai Querele o Denunce da annullare.</div>';
    }
  }
  const outOfTurn = canPlay && t.uid !== uid;
  return `<div class="title"><b>${esc(def.name)}</b></div><div>${esc(def.text)}</div>${body}
    <div class="row">
      ${canPlay ? `<button class="btn primary" data-act="playCard">${outOfTurn ? '⚡ Gioca fuori turno' : 'Gioca la carta'}</button>` : ''}
      ${ownTurn ? `<button class="btn" data-act="discardCard">Scarta (+1 moneta)</button>` : ''}
      <button class="btn ghost" data-act="deselect">Annulla</button>
    </div>`;
}

function renderLog() {
  const items = [...(pub.log || []).map(l => ({ ...l, priv: false })), ...(priv?.log || []).map(l => ({ ...l, priv: true }))]
    .sort((a, b) => a.t - b.t);
  const sig = `${items.length}:${items.at(-1)?.t}:${items.at(-1)?.text}`;
  const el = $('log');
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  // Le più recenti in alto. Le icone che il motore mette davanti alle righe qui non servono.
  el.innerHTML = items.reverse().map(l => {
    const giro = l.text.startsWith('═══');
    const text = giro ? l.text.replaceAll('═', '').trim() : l.text.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '');
    return `<p class="${l.priv ? 'priv' : ''} ${giro ? 'giro' : ''}">${esc(text.charAt(0).toUpperCase() + text.slice(1))}</p>`;
  }).join('');
}

function renderReveal() {
  const r = priv?.reveal;
  if (r?.kind !== 'inspect') return;
  const sig = JSON.stringify(r);
  if (ui.shownReveal === sig) return;
  ui.shownReveal = sig;
  openModal(`<h2>Mano di ${esc(pname(r.target))}</h2>
    <div class="card-row">${r.cards.map(c => cardHTML('action', c.key)).join('') || '<span class="muted">Mano vuota.</span>'}</div>`,
    () => act('dismissReveal'));
}

function renderEnd() {
  const el = $('endBanner');
  el.hidden = pub.status !== 'finished' || ui.endClosed;
  if (el.hidden) return;
  const w = pub.winner;
  patch(el, `${w}:${pub.result}`, () => `<div class="modal-box end"><p class="kicker">Edizione straordinaria</p>
    <h2>${w === uid ? 'Hai vinto!' : `Vince ${esc(pname(w))}`}</h2><p>${esc(pub.result)}</p>
    <div class="row"><button class="btn" data-act="closeEnd">Guarda il tavolo</button>
    <button class="btn primary" data-act="home">Torna alla home</button></div></div>`);
}

let modalOnClose = null;
function openModal(html, onClose) {
  $('modalBody').innerHTML = html;
  $('modal').hidden = false;
  $('modalClose').focus();
  modalOnClose = onClose;
}
$('modalClose').onclick = () => { $('modal').hidden = true; modalOnClose?.(); modalOnClose = null; };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden) $('modalClose').click(); });

// ------------------------------------------------------------------ eventi

const val = id => $(id)?.value;
const num = id => Number($(id)?.value || 0);

const HANDLERS = {
  buy: () => act('buy'),
  sell: () => act('sell'),
  sellPlus: () => act('sell', { plus: true }),
  pass: () => act('pass'),
  manipulate: () => act('manipulate'),
  inspect: () => { ui.form = null; return act('inspect', { target: val('inspectTarget') }); },
  trade: () => {
    ui.form = null;
    return act('trade', { target: val('tradeTarget'), dir: val('tradeDir'), qty: num('tradeQty'), price: num('tradePrice'), plus: !!$('tradePlus')?.checked });
  },
  future: () => act('trade', { target: priv.futureLeft, dir: 'buy', qty: 1, price: num('futurePrice') }),
  borsa: () => { ui.form = null; return act('borsa', { bet: num('borsaBet') }); },
  respond: el => act('respond', { accept: el.dataset.accept === '1' }),
  windowPass: () => act('windowPass'),
  react: el => act('play', { card: el.dataset.card, delta: Number(el.dataset.delta || 1) }),
  bid: () => act('bid', { amount: num('bidInput') }),
  bid0: () => act('bid', { amount: 0 }),
  choose: el => act('choose', { option: el.dataset.option }),
  manipConfirm: () => { const pick = ui.manipPick; ui.manipPick = null; return act('choose', { pick, target: val('manipTarget') }); },
  playCard: () => {
    const card = ui.selected;
    ui.selected = null;
    return act('play', { card, target: val('cardTarget'), lawsuit: val('cardLawsuit') });
  },
  discardCard: () => { const card = ui.selected; ui.selected = null; return act('discard', { card }); },
  deselect: () => { ui.selected = null; render(); },
  skipAfk: () => act('skipAfk'),
  closeEnd: () => { ui.endClosed = true; },
  rules: () => openModal($('rulesText').innerHTML),
  home: () => leaveLocal(),
};

document.addEventListener('click', e => {
  const btn = e.target.closest('button[data-act], button[data-form]');
  if (btn && !btn.disabled) {
    if (btn.dataset.form) {
      ui.form = ui.form === btn.dataset.form ? null : btn.dataset.form;
      return render();
    }
    const h = HANDLERS[btn.dataset.act];
    if (h) { Promise.resolve(h(btn)).then(() => render()); }
    return;
  }
  const card = e.target.closest('.card.clickable[data-card]');
  if (card) {
    if (card.closest('#hand')) ui.selected = ui.selected === card.dataset.card ? null : card.dataset.card;
    else if (card.closest('#pendingPanel')) ui.manipPick = card.dataset.card;
    render();
  }
});

const CODE = /^[A-HJ-NP-Z2-9]{5}$/;

function readName() {
  const name = $('nameInput').value.trim();
  if (!name) { $('nameInput').focus(); throw new Error('Inserisci il tuo nome.'); }
  store.setItem('setteh.name', name);
  return name;
}

$('createBtn').onclick = () => guarded(async () => {
  const code = await createGame(net, readName());
  // La partita precedente creata da qui non serve più: non resta nel database.
  const old = store.getItem('setteh.hosted');
  if (old) net.update({ [`games/${old}`]: null }).catch(() => {});
  store.setItem('setteh.hosted', code);
  await enter(code);
});

$('joinBtn').onclick = () => guarded(async () => {
  const name = readName();
  const code = $('codeInput').value.trim().toUpperCase();
  if (!CODE.test(code)) throw new Error('Il codice non è valido: sono 5 lettere o numeri.');
  if (!(await net.get(`games/${code}/host`))) throw new Error('Partita inesistente: controlla il codice.');
  await enter(code, { name });
});

$('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
$('startBtn').onclick = () => act('start', { superUid: $('superPick').hidden ? null : $('superSelect').value });
$('leaveBtn').onclick = async () => {
  leaving = true;
  const done = await guarded(() => session.leave());
  if (done && session) leaveLocal();
  leaving = false;
};
$('copyLinkBtn').onclick = async () => {
  const link = `${location.origin}${location.pathname}?g=${pub.code}`;
  try { await navigator.clipboard.writeText(link); toast('Link copiato', true); } catch { toast(link, true); }
};

// Conto alla rovescia e pulsante per saltare chi è inattivo.
setInterval(() => {
  if (!pub) return;
  const now = serverNow();
  document.querySelectorAll('.countdown[data-deadline]').forEach(el => {
    el.textContent = `${Math.max(0, Math.ceil((+el.dataset.deadline - now) / 1000))}s`;
  });
  document.querySelectorAll('.bar i[data-deadline]').forEach(el => {
    el.style.width = `${Math.max(0, Math.min(100, ((+el.dataset.deadline - now) / +el.dataset.total) * 100))}%`;
  });
  if (pub.status === 'playing' && now - pub.lastActivity > pub.afkMs && pub.turn.uid !== uid) {
    const el = $('actionPanel');
    if (!el.querySelector('[data-act="skipAfk"]')) { delete el.dataset.sig; render(); }
  }
}, 500);

// Se il telefono di chi ospita si spegne la partita si ferma: teniamo acceso lo schermo.
let wakeLock = null;
async function keepAwake() {
  if (pub?.status !== 'playing' || document.hidden || !navigator.wakeLock || (wakeLock && !wakeLock.released)) return;
  wakeLock = await navigator.wakeLock.request('screen').catch(() => null);
}
document.addEventListener('visibilitychange', keepAwake);
document.addEventListener('click', keepAwake);

// ------------------------------------------------------------------ avvio

$('nameInput').value = store.getItem('setteh.name') || '';
const linked = (new URLSearchParams(location.search).get('g') || '').toUpperCase();
if (CODE.test(linked)) $('codeInput').value = linked;

try {
  net = await connect();
  uid = net.uid;
  const code = [linked, store.getItem('setteh.game')].find(c => CODE.test(c || ''));
  const saved = code && await net.get(`games/${code}/pub`);
  // Chi è già nella partita la riprende, gli altri restano nella home con il codice pronto.
  if (saved && JSON.parse(saved).players[uid]) await enter(code);
} catch (e) {
  console.error(e);
  $('createBtn').disabled = $('joinBtn').disabled = true;
  $('home').querySelector('.or').textContent = e.message;
}
if (!pub) render();
