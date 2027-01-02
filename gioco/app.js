// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Interfaccia di SETTEH™: disegna la partita e trasforma i tocchi in mosse.
import './rete/sede.js'; // sempre per primo: fuori dal sito ufficiale il gioco si ferma qui
import { mailReady, sendMail } from './rete/posta.js';
import { connect, offlineNet, IS_LOCALHOST } from './rete/net.js';
import { createGame } from './rete/host.js';
import { Session } from './rete/session.js';
import { ACTION_CARDS, MARKET_CARDS, discardGain } from './motore/cards.js';
import * as effects from './giocatore/effects.js';
import { sayOutcome } from './giocatore/esiti.js';
import { isSlow, paintSlow, setSlow } from './bot/ritmo.js';
import { pageAt, cardBack, showCard, showPages, toBlocks, viewing } from './giocatore/cardview.js';
import { discover, forgetFound, foundSig, howTo, isFound, loadFound } from './giocatore/scoperte.js';
import { creditsAt, showCredits } from './giocatore/titoli.js';
import { demoCheques, resetCheques, updateCheques } from './tavolo/cheques.js';
import { save, VERSION } from './admin/stats.js';
import { note, report, startUsage } from './admin/usage.js';
import { errorsHTML, feedbackHTML, statsHTML } from './admin/statsview.js';
import { closePaper, openPaper, paperAt, startPaper, tearPaper, warmPaper } from './giocatore/giornale.js';
import { holds, setHolds, paintHolds } from './giocatore/holds.js';
import { art, browseDeck, browsedDeck, deck, inGallery, setDeck, swapDeck, paintDeck } from './carte/deck.js';
import { followPrice, marketHTML } from './tavolo/tycoon.js';
import * as vault from './tavolo/vault.js';
import { lootHTML } from './tavolo/loot.js';
import { seatsHTML, dieNumbers, numbersHTML } from './tavolo/seats.js';
import { pilesHTML, backHTML } from './tavolo/piles.js';
import { figure, liveFigure } from './personaggi/cast.js';
import { startGates } from './personaggi/ingresso.js';
import { startShowcase } from './personaggi/vetrina.js';
import * as moods from './personaggi/moods.js';
import { FIGURES, VIPS, figureOf, mottoOf, nameOf } from './personaggi/roster.js';
import { characterOf } from './bot/characters.js';
import { myFigure, setFigure, pickerHTML, unlockReserved } from './personaggi/picker.js';
import { musicFor, startMusic, noMusic } from './suoni/musica.js';
import { closeRadio, limitRadio, openRadio, startRadio } from './suoni/radio.js';
import { play, startSounds } from './suoni/suoni.js';
import { helping, refreshHelp, startHelp, toggleHelp } from './aiuto/aiuto.js';
import { whyNot } from './aiuto/testi.js';
import { Tutorial, coachHTML, placeCoach } from './tutorial/tutorial.js';
import { ANIMATIONS, TestBench, benchHTML, paintBench } from './admin/testbench.js';
import { speak, shout } from './tavolo/segreto.js';
import { Invites, dropCall, refuseCall, watchCalls } from './rete/inviti.js';
import { award, awardGame, awardPoke, beerHTML, champion, forgetTrophies, hasAll, lastWon, loadTrophies, myBeer, myDates, newTrophies, previewTrophy, SAMPLES, secretHTML, setTrophies, TROPHIES, trophiesHTML, trophiesOn, trophyCount, trophySig, trophyTabs } from './giocatore/trofei.js';
import { Chat } from './rete/chat.js';
import { addMessage, clearChat, markTalkers, openTalk, paintChat, recipient } from './tavolo/chiacchiere.js';
import { crash, deliver, flyAway } from './giocatore/aeroplanino.js';
import { canSave, forgetOffline, identity, isSaved, isSaving, reachable, rename, saveOffline } from './webapp/offline.js';
import { atTable, install, isApp, paintInstall } from './webapp/webapp.js';

// ------------------------------------------------------------------ stato

const ACTION = Object.fromEntries(ACTION_CARDS.map(c => [c.key, c]));
const MARKET = Object.fromEntries(MARKET_CARDS.map(c => [c.key, c]));
// Su localhost ogni scheda è un giocatore diverso, quindi ricorda per conto suo.
const memory = IS_LOCALHOST ? sessionStorage : localStorage;
const slot = key => (offline ? `${key}.offline` : key); // la partita senza rete non fa dimenticare quella online
const store = { getItem: k => memory.getItem(slot(k)), setItem: (k, v) => memory.setItem(slot(k), v), removeItem: k => memory.removeItem(slot(k)) };
let net = null;
let invites = null;     // gli inviti mandati da qui
let calls = [];         // quelli ricevuti
let stopCalls = null;
let session = null;
let chat = null;        // la chat della partita, solo tra persone
let uid = null;
let pub = null;
let priv = null;
let busy = false;
let leaving = false;
let access = null;      // null = non collegato, 'waiting', 'blocked', 'ok'
let isAdmin = false;
let adminNet = null;     // solo con l'offline scelto dall'amministratore: Amministrazione resta collegata a internet
const desk = () => adminNet ?? net;
let online = null;       // il collegamento a internet, uno solo; se fallisce si può riprovare
const goOnline = () => (online ??= connect().catch(e => { online = null; throw e; }));
let offline = false;    // senza rete: solo contro i bot, tutto resta su questo dispositivo
let adminOpen = false;
let paused = null;     // la partita sospesa da questo dispositivo: { code }
let trophyGroup = 'passi'; // la scheda aperta
let trophyRoom = false; // la sezione dei trofei è aperta
let gallery = null;     // la raccolta delle carte: null = chiusa, 'action' o 'market'
const people = { users: null, approved: {}, blocked: {}, roles: {}, online: {}, seen: {}, tables: {} };
const panel = { tab: 'users', champs: null, champsDenied: false, stats: { sub: 'partite', period: 'sempre', n: '', who: 'persone' } };
// Statistiche, errori e pareri: `n` cambia a ogni lettura e fa ridisegnare la scheda.
const insight = { n: 0, games: null, uso: {}, errors: {}, feedback: {}, denied: false };
let stopOnline = null;
const ui = { form: null, grab: null, selected: null, target: null, aimKey: null, manipPick: null, lastDiceAt: null, shownReveal: null, endClosed: false };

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
    if (e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError) report(e);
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
    onError: e => { console.error(e); report(e); toast('Problema di collegamento con la partita.'); },
  });
  session = s;
  openChat(code);
  return s;
}

function openChat(code) {
  chat?.stop();
  clearChat();
  chat = offline ? null : new Chat(net, code, m => { if (rules.chat && pub?.players[m.from] && !pub.players[m.from].bot) addMessage(m, uid, pname); });
}

async function enter(code, { join = false } = {}) {
  const s = openSession(code);
  try {
    if (join) await s.send('join', { figure: myFigure() });
    await s.open();
  } catch (e) {
    if (session === s) { s.close(); session = null; }
    throw e;
  }
  store.setItem('setteh.game', code);
  if (paused?.code === code) forgetPaused();
  if (!offline) history.replaceState(null, '', `?g=${code}`);
}

function leaveLocal(msg) {
  resetCheques();
  if (isBench()) adminOpen = true; // il test si apre da lì
  session?.close();
  chat?.stop();
  chat = null;
  clearChat();
  session = pub = priv = stage = marketShow = vaultShow = null;
  uid = net.uid; // nel banco di prova si gioca come altri
  effects.reset();
  $('game').classList.remove('open', 'bench-open');
  Object.assign(ui, { form: null, grab: null, selected: null, manipPick: null, shownReveal: null, endClosed: false });
  store.removeItem('setteh.game');
  history.replaceState(null, '', location.pathname);
  if (msg) toast(msg);
  render();
}

// ------------------------------------------------------------------ carte

// Il colore dice a colpo d'occhio a cosa serve la carta.
const FAMILIES = {
  guadagno: ['rebranding', 'pubblicizzare', 'dividendi', 'bolla', 'inclusivo', 'capo'],
  attacco: ['querela', 'denuncia', 'takeover', 'cartello', 'merce', 'fusione'],
  mercato: ['lobbying', 'startup', 'insider', 'innovazione', 'crack', 'inflazione', 'deflazione'],
  furbata: ['bustarella', 'paradiso', 'difesa', 'capro'],
};
const familyOf = k => Object.keys(FAMILIES).find(f => FAMILIES[f].includes(k)) || 'mercato';

// I due simboli delle carte: si gioca anche fuori turno, fa pescare una carta.
const BOLT = '<svg viewBox="0 0 24 30" role="img" aria-label="Carta rapida"><path d="M14.5 2 4 17h7l-2 11L20 12h-7.2z" fill="#17130f" stroke="#17130f" stroke-width="2.4" stroke-linejoin="round"/></svg>';
const DRAWS = '<svg viewBox="0 0 26 30" role="img" aria-label="Pesca una carta"><path d="M4 4.5 21.5 3 23 26 5 27.5z" fill="#fffdf6" stroke="#17130f" stroke-width="2.4" stroke-linejoin="round"/><path d="M13.4 9.5v11.4M7.8 15.2h11.3" stroke="#17130f" stroke-width="3.4" stroke-linecap="round"/></svg>';

function cardHTML(kind, k, { cls = '', id = '', i = 0 } = {}) {
  const def = kind === 'action' ? ACTION[k] : MARKET[k];
  if (!def) return '';
  const family = kind === 'action' ? familyOf(k) : 'legge';
  const marks = kind === 'action' && (def.outOfTurn || def.draws) ? `<span class="marks">${def.outOfTurn ? BOLT : ''}${def.draws ? DRAWS : ''}</span>` : '';
  const tag = id ? 'button' : 'div';
  return `<${tag} class="card ${family} ${cls}" data-key="${k}" style="${art(k)};--i:${i}" ${id ? `data-card="${esc(id)}" aria-pressed="${cls.includes('selected')}"` : ''}>
    <span class="cname">${esc(def.name)}</span>${marks}<span class="ctext">${esc(def.text)}</span></${tag}>`;
}

// La carta Mercato in grande: un foglio orizzontale, come quando viene annunciata.
const lawHTML = k => `<div class="newspaper" style="${art(k)}"><i class="law-art" aria-hidden="true"></i><p class="masthead-line">SETTEH™ · Ultim'ora dal Mercato</p><h2>${esc(MARKET[k].name)}</h2><p>${esc(MARKET[k].text)}</p></div>`;

// Le carte dei personaggi: solo da guardare, uguali con ogni aspetto.
const figureCards = () => [...FIGURES.filter(id => id.endsWith('-m')).flatMap(id => [id, id.replace('-m', '-f')]), ...VIPS];
const figureCardHTML = id => `<img class="figure-card" src="gioco/carte/personaggi/${id}.webp?v=${$('version').textContent}" alt="" width="744" height="1039" draggable="false">`;

// La raccolta: di ogni carta si vede il retro finché non la si scopre giocando (scoperte.js). Con un tocco si aprono in grande.
// Con la regola «Tutte le carte scoperte» gli amministratori, e solo loro, le vedono tutte.
const seesAll = () => isAdmin && rules.allCards;
const lockedHTML = (kind, reserved) => `<button type="button" class="locked" data-act="viewBack" data-kind="${kind}" ${reserved ? 'data-reserved="1"' : ''} aria-label="Carta ${{ action: 'Azione', market: 'Mercato', figure: 'Personaggio' }[kind]} da scoprire">${cardBack(kind, 'lid')}</button>`;
let galleryShown = null;
function renderGallery() {
  const lists = { action: Object.values(ACTION), market: Object.values(MARKET) };
  const total = l => l.reduce((n, c) => n + c.copies, 0);
  const open = (kind, key) => seesAll() || isFound(kind, key);
  const tally = (kind, keys, all) => (seesAll() ? all : `${keys.filter(k => open(kind, k)).length} di ${keys.length}<span class="wide"> scoperte</span>`);
  const sig = [gallery, seesAll(), foundSig()].join();
  patch($('galleryTabs'), sig, () => Object.entries({ action: 'Azione', market: 'Mercato' }).map(([k, text]) =>
    `<button data-act="galleryTab" data-tab="${k}" aria-pressed="${k === gallery}">${text}: ${tally(k, lists[k].map(c => c.key), `${lists[k].length} diverse, ${total(lists[k])} in tutto`)}</button>`).join('') + `<button data-act="galleryTab" data-tab="figure" aria-pressed="${gallery === 'figure'}">Personaggi: ${tally('figure', figureCards(), figureCards().length)}</button>`);
  patch($('galleryBody'), sig, () => {
    if (galleryShown !== gallery) $('galleryBody').scrollTop = 0;
    galleryShown = gallery;
    if (gallery === 'figure') {
      return `<div class="gallery figures">${figureCards().map(id => !open('figure', id) ? lockedHTML('figure', VIPS.includes(id)) : `<button type="button" data-act="viewCard" data-kind="figure" data-key="${id}" data-name="${esc(nameOf(id))}" aria-label="${esc(nameOf(id))}. ${esc(mottoOf(id))}">${figureCardHTML(id)}</button>`).join('')}</div>`;
    }
    return `<div class="gallery ${gallery}">${lists[gallery].map(c => !open(gallery, c.key) ? lockedHTML(gallery) : `<button type="button" data-act="viewCard" data-kind="${gallery}" data-key="${c.key}" data-name="${esc(c.name)}" aria-label="${esc(c.name)}, ${c.copies} nel mazzo. ${esc(c.text)}">
      ${gallery === 'market' ? lawHTML(c.key) : cardHTML('action', c.key)}<b class="copies" title="Copie nel mazzo">×${c.copies}</b></button>`).join('')}</div>`;
  });
}

// La pagina Trofei nuova: la accende un amministratore per tutti (settings/trophyPage). Solo gli amministratori la provano con trofei finti.
const newPage = () => rules.trophyPage;
const trophyTry = { tab: 'mancano', sample: 'miei' };
function renderNewTrophies() {
  const { tab } = trophyTry, sample = isAdmin ? trophyTry.sample : 'miei', beer = rules.beer && (sample !== 'miei' || champion());
  const page = newTrophies(tab, sample, beer), sig = JSON.stringify(['nuova', tab, sample, beer]) + trophySig();
  $('trophyCount').textContent = page.count;
  patch($('trophyTabs'), sig, () => page.tabs);
  patch($('trophyList'), sig, () => page.list);
  $('trophyList').className = `trophies pages ${page.look}`;
  patch($('trophyTry'), sig, () => `Prova con <select data-trophies aria-label="Trofei con cui provare la pagina">${Object.entries(SAMPLES).map(([id, name]) => `<option value="${id}" ${id === sample ? 'selected' : ''}>${name}</option>`).join('')}</select>`);
}
function renderTrophies() {
  $('trophyTry').hidden = !newPage() || !isAdmin;
  $('beerBtn').hidden = !(rules.beer && champion());
  if (newPage()) return renderNewTrophies();
  $('trophyList').className = 'trophies';
  $('trophyCount').textContent = trophyCount();
  patch($('trophyTabs'), trophyGroup + trophySig(), () => trophyTabs(trophyGroup));
  patch($('trophyList'), trophyGroup + trophySig() + rules.beer, () => trophiesHTML(trophyGroup) + secretHTML(rules.beer && champion()));
}

// Una carta a terra: piccola, si apre in grande con un tocco.
function groundCard({ id, key: k }, who) {
  const def = ACTION[k];
  const title = esc(`${who} ${def.name}`);
  return `<button type="button" class="card ${familyOf(k)}" style="${art(k)}" data-act="viewCard" data-kind="action" data-key="${k}" data-name="${esc(def.name)}" data-ground="${esc(id)}" aria-label="${title}. Leggi la carta" title="${title}. Tocca per leggerla"><span class="cname">${esc(def.name)}</span></button>`;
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

let shownScreen = null;
function show(screen) {
  for (const s of ['login', 'waiting', 'home', 'trophies', 'gallery', 'admin', 'lobby', 'game']) $(s).hidden = s !== screen;
  const label = document.querySelector('.version'); // il giornale si legge solo dal menù
  label.disabled = screen !== 'home' || offline;
  label.classList.toggle('torn', offline && screen === 'home'); // le notizie si scaricano: senza rete resta un giornale strappato
  label.title = !label.disabled ? 'Vedi le novità di questa versione' : screen === 'home' ? 'Le novità si leggono solo con la rete' : '';
  if (label.disabled) closePaper();
  else warmNotes();
  inGallery(screen === 'gallery');
  atTable(screen === 'game');
  musicFor(screen === 'game' ? 'partita' : 'menu');
  if (screen !== shownScreen) closeRadio();
  shownScreen = screen;
  limitRadio(screen !== 'game' || offline); // la radio solo al tavolo, altrove la cassa
  checkNet();
}

function render(force) {
  invites?.keep(pub?.status === 'lobby' ? pub.code : null);
  renderCall();
  if (force) document.querySelectorAll('[data-sig]').forEach(el => delete el.dataset.sig);
  if (!access) return show('login');
  if (access !== 'ok') { show('waiting'); return renderWaiting(); }
  if (offline && !(isAdmin && netUp)) { if (paintForced()) return show('admin'); }
  else if (isAdmin) {
    renderAdmin();
    $('testBtn').hidden = !!session; // non durante una partita
    if (adminOpen) return show('admin');
  }
  if (!pub) {
    if (rules.beer) setTimeout(offerBeer, 600);
    if (gallery) { renderGallery(); return show('gallery'); }
    if (trophyRoom && trophiesOn()) { renderTrophies(); return show('trophies'); }
    $('resumeBtn').hidden = !paused;
    $('createBtn').classList.toggle('primary', !paused);
    $('trophyBtn').hidden = !trophiesOn();
    $('galleryBtn').hidden = offline; // carte scoperte e trofei stanno solo su Firebase
    $('galleryBtn').classList.toggle('left', !trophiesOn()); // le immaginette restano alternate
    $('hello').textContent = `Ciao, ${net.name}`;
    return show('home');
  }
  if (pub.status === 'lobby') { show('lobby'); return renderLobby(); }
  show('game');
  renderGame();
}

// Avversari dietro il tavolo: si ridisegnano solo quando cambia qualcosa che si vede.
let stage = null; // nel test, il tavolo finto con cui si provano gli umori
function renderSeats(el) {
  const view = stage || pub;
  const sig = JSON.stringify([uid, view.status, view.turn.uid, view.superUid, view.seats.map(u => { const p = view.players[u]; return [u, p.name, p.figure, p.handCount, p.left, p.bankrupt, moods.moodKey(u)]; })]);
  if (patch(el, sig, () => seatsHTML(view, uid))) markAims();
}
let marketShow = null; // nel test, la situazione del Mercato che si sta provando
let shouted = null; // la bancarotta per cui Krogyn ha già urlato
let vaultShow = null; // il forziere mostrato dal Test
function renderMarket() {
  const chest = vaultShow ?? vault.follow(pub);
  patch($('vault'), chest.key, () => vault.vaultHTML(chest));
  patch($('stand'), JSON.stringify([marketShow, pub.code, pub.giro, pub.market, pub.superUid, pub.turn.uid === (pub.superUid || moods.MARKET), moods.moodKey(moods.MARKET)]), () => marketHTML(pub, marketShow?.mood));
  const cry = moods.moodOf(moods.MARKET) === 'crack' && pub.market.keeper === 'vip2-m' ? moods.moodKey(moods.MARKET) : null;
  if (cry && cry !== shouted) shout($('stand'), moods.MOODS.crack);
  shouted = cry;
}
vault.onRelease(() => { if (session && pub) renderMarket(); });
moods.onMood(() => {
  if (!session || !['playing', 'finished'].includes(pub?.status)) return;
  renderSeats($('seats'));
  renderMarket();
  renderEnd();
});

// Il volto di un giocatore, accanto al nome.
const face = u => `<i class="face" style="background-image:url(${figure(figureOf(pub, u))})" aria-hidden="true"></i>`;

function renderLobby() {
  const landed = invites?.arrived(pub.seats) ?? [];
  if (landed.length) award('t1'); // l'invito vale solo se viene accettato
  renderSeats($('lobbySeats'));
  const taken = Object.fromEntries(pub.seats.filter(u => u !== uid).map(u => [figureOf(pub, u), esc(pub.players[u].name)]));
  patch($('lobbyFigure'), JSON.stringify([figureOf(pub, uid), taken]), () => pickerHTML(figureOf(pub, uid), taken));
  $('lobbyCode').textContent = offline ? 'Offline' : pub.code;
  $('codeKicker').textContent = offline ? 'Senza rete, contro i bot' : 'Codice partita';
  $('lobbyCount').textContent = `(${pub.seats.length}/7)`;
  const hosting = pub.hostUid === uid;
  $('lobbyPlayers').innerHTML = pub.seats.map(u => `<li data-uid="${esc(u)}">
      <span>${face(u)}${esc(pub.players[u].name)}${u === uid ? ' <span class="muted">(tu)</span>' : ''}${pub.players[u].bot ? `<small class="muted" title="${esc(characterOf(pub.players[u].figure).text)}">bot ${characterOf(pub.players[u].figure).name.toLowerCase()}</small>` : ''}</span>
      ${u === pub.hostUid ? '<span class="muted">ospita</span>' : hosting ? `<button class="link" data-act="kick" data-uid="${esc(u)}">Togli</button>` : ''}</li>`).join('')
    + [...(invites?.pending.values() ?? [])].map(v => `<li class="invited"><span><i class="paper-plane"></i>${esc(v.name)}<small class="muted">in attesa</small></span><button class="link" data-act="uninvite" data-uid="${esc(v.to)}">Annulla</button></li>`).join('');
  const host = pub.hostUid === uid;
  const seven = pub.seats.length === 7;
  $('botRow').hidden = !host || seven;
  const used = pub.seats.map(u => figureOf(pub, u));
  patch($('botSelect'), JSON.stringify(used), () => '<option value="">Bot a caso</option>' + FIGURES.filter(f => !used.includes(f))
    .map(f => `<option value="${f}">${nameOf(f)}: ${characterOf(f).text}</option>`).join(''));
  $('superPick').hidden = !(host && seven);
  if (host && seven) {
    const sel = $('superSelect');
    const prev = sel.value || pub.seats[6];
    sel.innerHTML = pub.seats.map(u => `<option value="${u}">${esc(pub.players[u].name)}</option>`).join('');
    sel.value = pub.seats.includes(prev) ? prev : pub.seats[6];
  }
  $('joinRow').hidden = !host || seven || pub.seats.some(u => u !== uid && !pub.players[u].bot); // con qualcuno in sala non lo si lascia a piedi
  $('startBtn').hidden = !host;
  $('startBtn').disabled = pub.seats.length < 2;
  $('lobbyHint').textContent = host
    ? (pub.seats.length < 2 ? offline ? 'Aggiungi almeno un bot: senza rete si gioca contro di loro.' : 'Invita qualcuno o aggiungi un bot: servono almeno 2 giocatori.' : 'Quando ci siete tutti, avvia la partita.')
    : `In attesa che ${pname(pub.hostUid)} avvii la partita…`;
  $('leaveBtn').textContent = host ? 'Chiudi' : 'Esci';
  $('inviteBtn').disabled = seven || offline;
  $('codeInput').disabled = $('joinBtn').disabled = offline;
  if (seven) openInvite(false);
  for (const { to, name } of landed) { deliver(to); toast(`${name} si unisce alla partita!`, true); }
}

// ------------------------------------------------------------------ inviti

function openInvite(on) {
  if (on === !$('inviteForm').hidden) return;
  $('inviteForm').hidden = !on;
  $('inviteBtn').setAttribute('aria-expanded', on);
  $('inviteError').textContent = '';
  if (on) { $('inviteInput').value = ''; $('inviteInput').focus(); }
}

// Controlla che l'utente esista e gli manda l'invito.
async function invite(typed) {
  const name = typed.trim().replace(/\s+/g, ' ');
  if (!/^[A-Za-z0-9 ._-]{3,16}$/.test(name)) throw new Error('Scrivi il nome che usa nel gioco.');
  const failed = why => e => { console.warn(e); throw new Error(why); };
  const to = await net.get(`names/${nameKey(name)}`).catch(failed('Non riesco a cercarlo: riprova.'));
  if (!to) throw new Error(`Nessun utente si chiama ${name}.`);
  if (to === uid) throw new Error('Questo sei tu!');
  if (pub.seats.includes(to)) throw new Error(`${name} è già in sala.`);
  if (invites.pending.has(to)) throw new Error(`${name} ha già il tuo invito: aspetta la risposta.`);
  if (pub.seats.length + invites.pending.size >= 7) throw new Error('Non ci sono altri posti liberi.');
  await invites.send(to, name, pub.code).catch(failed(isAdmin ? 'Invito non partito: l’utente non è approvato, oppure vanno ripubblicate le regole di Firebase.' : `${name} non può ricevere inviti.`));
}

function inviteEnded(why, { name }) {
  if (pub?.status === 'lobby') {
    crash();
    toast(`${name} ${{ refused: 'ha rifiutato l’invito', busy: 'sta giocando un’altra partita', away: 'non è in linea', silent: 'non ha risposto all’invito' }[why]}.`);
  }
  render();
}

// L'invito ricevuto si vede ovunque, anche nel tutorial e nel test. Chi sta giocando davvero lo rifiuta senza accorgersene.
function renderCall() {
  const alone = session instanceof TestBench;
  if (!alone && pub?.status === 'playing') {
    const missed = calls;
    calls = [];
    for (const call of missed) refuseCall(net, call, 'busy').catch(e => console.warn('Rifiuto non inviato', e));
  }
  const call = access === 'ok' ? currentCall() : null;
  const box = $('call');
  const cost = !call || (pub?.status !== 'lobby' && !alone) ? '' : alone ? `Se accetti, esci dal ${isBench() ? 'test' : 'tutorial'}.` : pub.hostUid === uid ? 'Se accetti, la tua sala si chiude.' : 'Se accetti, esci da questa sala.';
  const fresh = patch(box, call ? JSON.stringify([call.from, call.at, cost]) : '', () => (call ? `<i class="paper-plane"></i>
    <p><b>${esc(call.name)}</b> ti invita a giocare.${cost ? `<small>${cost}</small>` : ''}</p>
    <div class="row"><button class="btn" data-act="refuseCall">Rifiuta</button><button class="btn primary" data-act="acceptCall">Accetta</button></div>` : ''));
  if (fresh && call && box.hidden) play('ask');
  box.hidden = !call;
}
const currentCall = () => calls.find(c => c.code !== pub?.code);

// ------------------------------------------------------------------ banco di prova

const narrow = () => matchMedia('(max-width: 1199px), (max-height: 559px)').matches;

const isBench = () => session instanceof TestBench && !(session instanceof Tutorial);

// Il tutorial, per tutti: lo stesso tavolo, con un riquadro che spiega un passo alla volta.
function openTutorial() {
  if (session) return;
  session = new Tutorial(net.name, { figure: myFigure(), now: net.now, onChange: showBench });
  showBench();
}
const tutorStep = move => {
  if (!(session instanceof Tutorial)) return;
  Object.assign(ui, { form: null, grab: null, selected: null, target: null, manipPick: null });
  move(session);
  if (session.step?.end && !session.skipped) award(session.seven ? 't5' : 't4');
  showBench();
};
function renderCoach() {
  const on = session instanceof Tutorial;
  $('coach').hidden = !on;
  $('game').classList.toggle('tutoring', on);
  $('game').classList.toggle('tutor-end', on && !!session.step?.end); // l'ultimo passo mostra il pulsante Aiuto
  if (!on) { $('coachRing').hidden = true; return; }
  patch($('coach'), `${session.seven}/${session.at}/${session.isDone}/${!!session.s.pending}`, () => coachHTML(session));
  // I riquadri del tavolo prendono posto dopo il disegno.
  placeCoach($('coach'), $('coachRing'), session);
  requestAnimationFrame(() => session instanceof Tutorial && placeCoach($('coach'), $('coachRing'), session));
}
addEventListener('resize', () => session instanceof Tutorial && renderCoach());

function openBench() {
  if (!isAdmin || session) return;
  adminOpen = false;
  session = new TestBench(net.name, { figure: myFigure(), now: net.now, onChange: showBench });
  $('benchPanel').innerHTML = benchHTML();
  $('game').classList.toggle('bench-open', !narrow());
  showBench();
}

function showBench() {
  ({ uid, pub, priv } = session);
  render();
}

// Anteprima delle animazioni: la partita di prova resta com'è.
let fxRun = 0; // cambia a ogni comando: ferma la sequenza "Tutte in fila"

async function playFx(name, key) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  if (name === 'vaultChief') { // la carta, poi il Tesoriere: nel frattempo il forziere resta pieno
    const run = fxRun;
    const full = { inside: 24, coming: 0 };
    const mine = vaultShow = { ...full, from: full, key: `fx${Date.now()}` };
    renderMarket();
    await effects.demo('chief', { pub, uid, card: cardHTML('action', 'capo') });
    if (run !== fxRun || vaultShow !== mine || !session) return;
    return playFx('vaultEmpty');
  }
  if (name.startsWith('vault')) {
    const [before, now] = { // [nel forziere, in arrivo] prima e dopo
      vaultTake: [[6, 2], [6, 3]], vaultFill: [[6, 5], [11, 0]], vaultEmpty: [[24, 0], [0, 0]], vaultFull: [[28, 5], [45, 0]],
    }[name].map(([inside, coming]) => ({ inside, coming }));
    const mine = vaultShow = { ...now, from: before, key: `fx${Date.now()}` };
    renderMarket();
    if (name === 'vaultEmpty') vault.handOver(uid);
    await wait(4000);
    if (vaultShow !== mine) return;
    vaultShow = null;
    if (session) renderMarket();
    return;
  }
  if (name.startsWith('market')) {
    const el = $('market');
    const mood = name.slice(6).toLowerCase();
    const feels = { up: 'joy', down: 'anger', bankrupt: 'crack', laugh: 'laugh', turn: 'busy' }[mood];
    const mine = marketShow = { mood, at: Date.now() };
    if (feels) moods.play(moods.MARKET, feels);
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    renderMarket();
    await wait(moods.MOODS[feels] ?? 5000);
    if (marketShow !== mine) return; // nel frattempo ne è partita un'altra
    marketShow = null;
    if (session) render();
    return;
  }
  if (name === 'trophy_beer') { play('sevenUp'); return openModal(beerHTML(esc(net.name), Date.now())); }
  if (name.startsWith('trophy')) return previewTrophy(name.split('_')[1]);
  if (name.startsWith('cast')) return demoMood(name.slice(4).toLowerCase());
  if (name.startsWith('cheque')) return demoCheques(name === 'chequesLost');
  const hand = (priv?.hand || []).map(c => c.id);
  if (name === 'deal' && !hand.length) throw new Error('Non hai carte in mano: premi prima “Aggiungi al tavolo”.');
  const law = MARKET[key] || MARKET[pub.market.active] || MARKET.crisi;
  await effects.demo(name, {
    pub, uid, hand, rival: pub.seats.find(u => u !== uid), die: session.die || 1 + Math.floor(Math.random() * 7),
    card: cardHTML('action', ACTION[key] ? key : 'rebranding'),
    back: backHTML,
    news: lawHTML(law.key),
  });
}

// Il personaggio scelto, uomo e donna, prende per un momento il posto dei rivali.
async function demoMood(mood) {
  const rivals = pub.seats.filter(u => u !== uid).slice(0, 2);
  const players = { ...pub.players };
  const who = $('benchPanel').querySelector('[data-bench="cast"]').value;
  rivals.forEach((u, i) => { players[u] = { ...players[u], figure: who === 'vip' ? `vip${i + 1}-m` : `${who}-${'mf'[i]}`, handCount: 3, bankrupt: mood === 'ruin', left: false }; });
  const mine = stage = { ...pub, players, turn: { ...pub.turn, uid: mood === 'turn' ? rivals[0] : null } };
  $('seats').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  if (moods.MOODS[mood]) rivals.forEach(u => moods.play(u, mood));
  renderSeats($('seats'));
  await new Promise(r => setTimeout(r, moods.MOODS[mood] ?? 5000));
  if (stage !== mine) return; // nel frattempo ne è partita un'altra
  stage = null;
  if (session) render();
}

async function playAllFx(key) {
  const run = ++fxRun;
  effects.reset();
  for (const name of Object.keys(ANIMATIONS)) {
    if (run !== fxRun || !session) return;
    if (name === 'deal' && !priv?.hand?.length) continue;
    await playFx(name, key);
  }
}

function benchCommand(cmd, el) {
  const card = $('benchPanel').querySelector('[data-bench="card"]').value;
  if (cmd === 'exit') return leaveLocal();
  if (cmd !== 'fxAll') fxRun++;
  if (cmd.startsWith('fx')) { // non si aspettano: durante le animazioni i pulsanti restano attivi
    if (cmd === 'fxStop') { $('trophyPop').hidden = true; stage = marketShow = vaultShow = null; effects.reset(); return showBench(); }
    if (narrow()) $('game').classList.remove('bench-open'); // sul telefono coprirebbe l'animazione
    if (cmd === 'fx') effects.stop(); // l'ultima premuta parte subito
    const show = cmd === 'fx' ? playFx(el.dataset.fx, card) : playAllFx(card);
    show.catch(e => toast(e.message));
    return;
  }
  const fresh = ['prepare', 'reset', 'boss', 'noBoss', 'undo', 'as'].includes(cmd); // il tavolo cambia di colpo: niente animazioni
  if (fresh) { stage = marketShow = vaultShow = null; effects.reset(); resetCheques(); vault.reset(); }
  if (fresh || cmd === 'turn') Object.assign(ui, { form: null, grab: null, selected: null, manipPick: null, shownReveal: null, endClosed: false });
  if (cmd === 'prepare') ui.selected = session.prepare(card);
  if (cmd === 'add') session.add(card);
  if (cmd === 'as') session.uid = el.dataset.uid;
  if (cmd === 'undo') session.undo();
  if (cmd === 'reset') session.reset();
  if (cmd === 'boss') session.asBoss();
  if (cmd === 'noBoss') session.noBoss();
  if (cmd === 'turn') session.giveTurn();
  if (cmd === 'round') session.nextRound();
  showBench();
  if (cmd === 'prepare' && card === 'capo') playFx('vaultChief').catch(e => toast(e.message)); // si è già giocata da sola
}

$('benchPanel').addEventListener('change', e => {
  const field = e.target.dataset.bench;
  if (!field || field === 'card' || field === 'cast') return;
  if (field === 'count') { // il tavolo si rifà: niente animazioni e niente di lasciato a metà
    stage = marketShow = vaultShow = null; effects.reset(); resetCheques(); vault.reset();
    Object.assign(ui, { form: null, grab: null, selected: null, target: null, manipPick: null, shownReveal: null, endClosed: false });
  }
  session.edit(field, e.target.value);
  e.target.blur();
  showBench();
});

// ------------------------------------------------------------------ accessi

function renderWaiting() {
  const blocked = access === 'blocked';
  $('waitingTitle').textContent = blocked ? 'Accesso bloccato' : `Ciao ${net.name}, manca poco`;
  $('waitingText').textContent = blocked
    ? 'L\'amministratore ha bloccato questo account: non puoi giocare.'
    : 'Il tuo account è registrato. Appena l\'amministratore ti approva, questa pagina si apre da sola.';
  $('waitingUid').textContent = uid;
}

const stateOf = u => (people.blocked[u] ? 'blocked' : people.roles[u] === 'admin' ? 'admin' : people.approved[u] ? 'ok' : 'waiting');

const when = t => (t ? new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'mai');
// Il nome scelto nelle Opzioni; senza, è lo username. Con lo username si accede sempre.
const shownName = u => u.nick || u.name;
const nameKey = name => name.toLowerCase().replaceAll('.', ','); // Firebase non vuole punti nei percorsi
const userName = id => (id === 'market' ? 'il Mercato' : id?.startsWith('bot-') ? `${nameOf(id.slice(4))} (bot)` : people.users?.[id]? shownName(people.users[id]) : 'utente rimosso');
const STATES = { waiting: 'In attesa', ok: 'Approvato', admin: 'Amministratore', blocked: 'Bloccato' };

// Le azioni senza ritorno chiedono un secondo tocco.
function sure(el, task) {
  if (el.dataset.sure) return guarded(task);
  const text = el.textContent;
  el.dataset.sure = '1';
  el.textContent = 'Sicuro? Tocca ancora';
  setTimeout(() => { delete el.dataset.sure; el.textContent = text; }, 4000);
}

function tableList() {
  return Object.entries(people.tables).map(([code, t]) => ({ code, host: t.host, at: t.at, live: !!people.online[t.host], ...JSON.parse(t.info) }))
    .sort((a, b) => b.at - a.at);
}

function userRows(list, tables) {
  const button = (act, id, text, cls = '') => `<button class="btn small ${cls}" data-act="${act}" data-uid="${esc(id)}">${text}</button>`;
  return list.map(u => {
    const table = u.online && tables.find(t => t.status === 'playing' && t.seats.includes(u.id));
    const where = table ? `In partita ${table.code}` : u.online ? 'Online' : `Ultimo accesso: ${when(people.seen[u.id])}`;
    return `<div class="user-row">
      <div><b>${esc(shownName(u))}</b>${u.nick ? `<span class="muted"> username ${esc(u.name)}</span>` : ''}<span class="state ${u.state}">${STATES[u.state]}</span>
        <div class="${u.online ? 'here' : 'muted'}">${where}</div>
        <div class="muted">Iscritto il ${new Date(u.createdAt).toLocaleDateString('it-IT')}</div></div>
      <div class="row">${u.state === 'waiting' ? button('approve', u.id, 'Approva', 'primary') : ''}
        ${u.state === 'waiting' || u.state === 'ok' ? button('block', u.id, 'Blocca', 'danger') : ''}
        ${u.state === 'blocked' ? button('unblock', u.id, 'Sblocca') + button('removeUser', u.id, 'Rimuovi', 'danger') : ''}</div></div>`;
  }).join('') || '<p class="muted">Nessun iscritto.</p>';
}

function tableRows(tables) {
  return tables.map(t => {
    const state = t.status === 'lobby' ? 'In sala' : t.status === 'playing' ? `Giro ${t.giro}` : t.winner ? `Finita: ha vinto ${esc(userName(t.winner))}` : 'Finita';
    const stopped = t.status !== 'finished' && !t.live ? '<div class="muted">Ferma: chi ospita non è collegato</div>' : '';
    return `<div class="user-row"><div><b>${t.code}</b><span class="state">${state}</span>
        <div>${t.seats.map(u => esc(userName(u))).join(', ')}</div>${stopped}
        <div class="muted">Ospita ${esc(userName(t.host))}, ultimo cambiamento ${when(t.at)}</div></div>
      <button class="btn small danger" data-act="closeTable" data-code="${t.code}">Chiudi</button></div>`;
  }).join('') || '<p class="muted">Nessuna partita aperta.</p>';
}

// Chi ha tutti i trofei, dal primo che ci è riuscito. Si legge quando si apre la scheda Regole.
// Chi ha tutti i trofei, dal primo che ci è riuscito, e a chi è già partita l'email della birra.
async function loadChamps() {
  if (!adminOpen || (panel.champs && !['rules', 'beers'].includes(panel.tab))) return;
  let denied = false;
  const [all, sent] = await Promise.all(['trophies', 'beers'].map(node => desk().get(node).catch(() => { denied = true; return null; })));
  panel.champsDenied = denied;
  if (all || !panel.champs) panel.champs = Object.entries(all || {}).filter(([, won]) => hasAll(won)).map(([id, won]) =>
    ({ id, last: lastWon(won), first: Math.min(...TROPHIES.map(t => won[t.id])), mailed: sent?.[id] || null })).sort((a, b) => a.last - b.last);
  render();
}
const champRows = () => `${panel.champsDenied ? DENIED : ''}${rules.beer ? '' : '<p class="notice">Birra in premio è spenta: chi è qui ha tutti i trofei, ma non ha ancora visto il messaggio e l\'email non è partita.</p>'}`
  + (panel.champs === null ? '<p class="muted">Sto leggendo…</p>' : panel.champs.map(({ id, first, last, mailed }, i) => {
    const quick = last - first < 36e5; // tutti i trofei in meno di un'ora non si vincono giocando
    return `<div class="user-row"><div><b>${i + 1}. ${esc(userName(id))}</b>${quick ? '<span class="state">Da controllare</span>' : ''}
    <div>Ultimo trofeo: <b>${when(last)}</b> · Primo trofeo: ${when(first)}</div>
    <div class="muted">${mailed ? `Email partita: ${when(mailed)}` : 'Email non ancora partita'}${quick ? '. Tutti i trofei in meno di un\'ora: prima di offrire conviene controllare.' : ''}</div></div></div>`;
  }).join('') || '<p class="muted">Per ora nessuno ha conquistato tutti i trofei.</p>');
// La birra si annuncia da sola una volta per dispositivo, mai durante una partita; poi resta nella sezione Trofei.
// Chi ha creato il gioco lo sa per email, una volta sola per giocatore: beers/{uid} ricorda che è già partita.
let beerMail = false;
async function tellBeer() {
  if (beerMail || !rules.beer || !champion() || session || offline || !mailReady()) return;
  beerMail = true;
  try {
    if (await net.get(`beers/${uid}`)) return; // già avvisati: per questa visita basta così
    const [first, last] = myDates().map(t => new Date(t).toLocaleString('it-IT', { dateStyle: 'long', timeStyle: 'short' }));
    await sendMail({
      nome: `${net.name}, che ha vinto una birra`,
      messaggio: `BIRRA VINTA! ${net.name}${net.login !== net.name ? ` (username ${net.login})` : ''} ha conquistato tutti i ${TROPHIES.length} trofei.\n\nPrimo trofeo: ${first}\nUltimo trofeo: ${last}\n\nSe le due date sono vicinissime, prima di offrire conviene controllare.`,
      versione: VERSION, dispositivo: 'messaggio automatico',
    });
    await net.update({ [`beers/${uid}`]: net.stamp() });
  } catch (e) {
    console.warn('Email della birra non partita', e);
    setTimeout(() => { beerMail = false; tellBeer(); }, 60_000);
  }
}
function offerBeer() {
  tellBeer();
  if (!rules.beer || !champion() || session || !['home', 'trophies'].includes(shownScreen) || localStorage.getItem('setteh.birra') === uid) return;
  if (!$('trophyPop').hidden || !$('modal').hidden) return void setTimeout(offerBeer, 1500);
  localStorage.setItem('setteh.birra', uid);
  HANDLERS.beer();
}
const DENIED = '<p class="notice">Il database non accetta ancora questi dati: ripubblica le regole di Firebase (firebase/database.rules.json).</p>';
// Gli interruttori dell'amministratore, in settings/. Se le regole del database non sono aggiornate restano spenti.
//   superPowers  i nuovi poteri del S.U.P.e.R. Mercato, dalle partite avviate dopo
//   beta         il timbro BETA accanto al titolo, nella home e all'accesso: lo legge anche chi non è ancora entrato
//   trophies     la sezione Trofei; spenta, non si conquista e non si salva nulla
//   trophyPage   la pagina Trofei in due parti, al posto di quella a schede
//   beer         il premio per chi ha tutti i trofei: si accende dopo l'uscita ufficiale
//   chat         la chat in partita: è l'unico acceso di partenza
//   allCards     Tutte le carte già scoperte, soltanto per gli amministratori
const rules = { superPowers: false, beta: false, trophies: false, trophyPage: false, beer: false, chat: true, allCards: false, denied: {} };
const powersOn = async () => (await net.get('settings/superPowers').catch(() => null)) === true;
const switchHTML = (key, name, info, on = 'Attivi', off = 'Spenti') => `${rules.denied[key] ? DENIED : ''}<div class="user-row"><div><b>${name}</b><span class="state ${rules[key] ? 'ok' : ''}">${rules[key] ? on : off}</span>
    ${info}</div>
    <button class="btn small ${rules[key] ? '' : 'primary'}" data-act="setRule" data-key="${key}" ${rules.denied[key] ? 'disabled' : ''}>${rules[key] ? 'Disattiva' : 'Attiva'}</button></div>`;
// Questa vale solo per chi la accende, e si spegne da qui: con la modalità accesa l'Amministrazione mostra soltanto questa riga.
const offlineRow = on => `<div class="user-row"><div><b>Modalità offline</b><span class="state ${on ? 'ok' : ''}">${on ? 'Attiva' : 'Spenta'}</span>
    <div>Prova il gioco come se mancasse la rete: solo contro i bot.</div>
    <div class="muted">Vale solo per te, su questo dispositivo. ${on ? 'Amministrazione resta collegata a internet.' : 'Per spegnerla torna qui, da Amministrazione, o chiudi il gioco.'}</div></div>
    <button class="btn small ${on ? '' : 'primary'}" data-act="${on ? 'backOnline' : 'tryOffline'}">${on ? 'Disattiva' : 'Attiva'}</button></div>`;
const rulesHTML = () => switchHTML('superPowers', 'Nuovi poteri del S.U.P.e.R. Mercato', `<div><b>Nuovo Prezzo di mercato</b> e <b>TorOrso</b>, solo nelle partite in 7.</div>
    <div class="muted">Vale per tutti, dalle partite avviate da ora in poi. Quelle già iniziate non cambiano. Attivi, compaiono anche nel tutorial in 7.</div>`)
  + switchHTML('beta', 'Versione beta', `<div>Mostra a tutti il timbro <b>BETA</b> accanto al titolo, nel menù e nella schermata di accesso.</div>
    <div class="muted">Chi lo tocca legge che il gioco è in prova e può lasciare un parere. Cambia subito, anche per chi è già collegato.</div>`, 'Attiva', 'Spenta')
  + switchHTML('trophies', 'Trofei', `<div>Mostra a tutti la sezione <b>Trofei</b> nel menù, tra Tutorial e Tutte le carte.</div>
    <div class="muted">Da spenti non se ne conquistano di nuovi. Quelli già conquistati restano salvati e tornano quando li riattivi.</div>`)
  + switchHTML('trophyPage', 'Nuova pagina Trofei', `<div>Un elenco dei trofei da scoprire, senza disegni, e una seconda pagina con quelli conquistati.</div>
    <div class="muted">Vale per tutti. Solo gli amministratori vedono in alto «Prova con», per guardarla con più o meno trofei.${rules.trophies ? '' : ' Serve la sezione Trofei attiva.'}</div>`, 'Attiva', 'Spenta')
  + switchHTML('beer', 'Birra in premio', `<div>Chi ha tutti i ${TROPHIES.length} trofei vede il messaggio che ha vinto <b>una birra</b> offerta da voi, e a voi arriva un'email.</div>
    <div class="muted">Da attivare dopo l'uscita ufficiale.${rules.trophies ? '' : ' Serve anche la sezione Trofei attiva.'} Chi ha già vinto è nella scheda Vincitori.</div>`, 'Attiva', 'Spenta')
  + switchHTML('chat', 'Chat', `<div>Mostra il pulsante <b>Chat</b> in partita e permette i messaggi privati.</div>
    <div class="muted">Vale per tutti e cambia subito, anche nelle partite in corso. Da spenta nessuno può scrivere.</div>`, 'Attiva', 'Spenta')
  + switchHTML('allCards', 'Tutte le carte scoperte', `<div>In <b>Tutte le carte</b> gli amministratori vedono ogni carta, anche quelle che non hanno ancora scoperto.</div>
    <div class="muted">Vale solo per gli amministratori: i giocatori continuano a scoprirle giocando. Da spenta anche voi vedete solo le vostre.</div>`, 'Attiva', 'Spenta')
  + offlineRow(offline);
function followRule(key) {
  desk().on(`settings/${key}`, value => { rules[key] = key === 'chat' ? value !== false : value === true; if (key === 'beta') { paintBeta(); localStorage.setItem('setteh.beta', rules.beta ? '1' : ''); } if (key === 'trophies') setTrophies(rules.trophies);
    render(); }, () => { rules.denied[key] = true; render(); });
}
let rulesFollowed = false;
const noNet = () => (offline || !navigator.onLine ? 'disabled title="Serve la rete"' : '');
const betaHTML = () => `<h2>Versione beta</h2><p>SETTEH™ è completo, ma lo stiamo ancora provando: regole e carte possono cambiare e qualcosa può non funzionare.</p>
    ${access !== 'ok' ? '<p>Se trovi un errore o hai un\'idea, dopo l\'accesso tocca di nuovo questo timbro.</p>' : mailReady() ? `<label class="field">Hai trovato un errore o hai un'idea? Scrivici<textarea id="mailText" maxlength="1500" rows="5" ${noNet()}></textarea></label>
    <p class="muted">${noNet() ? 'Senza rete non si può inviare: riprova quando sei di nuovo online.' : 'Ci arriva per email, insieme al tuo nome nel gioco.'}</p>
    <div class="row ask"><button class="btn primary" data-act="sendMail" ${noNet()}>Invia</button></div>`
    : isAdmin ? '<p class="notice">I messaggi per email non sono ancora attivi: mancano i codici di EmailJS in config.js.</p>' : ''}`;
const mailBeta = () => guarded(async () => {
  const messaggio = $('mailText').value.trim();
  if (!messaggio) throw new Error('Scrivi prima il messaggio.');
  await sendMail({ nome: net.name, messaggio, versione: VERSION, dispositivo: `${matchMedia('(pointer: coarse)').matches ? 'telefono' : 'PC'}${isApp() ? ', app installata' : ''}, schermo ${innerWidth}×${innerHeight}` });
  $('modal').hidden = true;
  toast('Grazie, messaggio inviato!', true);
});
const INSIGHTS = {
  stats: () => (insight.games ? statsHTML(insight, panel.stats) : '<p class="muted">Leggo i dati…</p>'),
  errors: () => errorsHTML(insight.errors, when, userName),
  feedback: () => feedbackHTML(insight.feedback, userName, when),
};
const denied = () => { insight.denied = true; render(); };

// Si leggono solo aprendo la scheda. Restano le ultime partite: le più vecchie si tolgono da sole.
const KEEP_GAMES = 500;
async function loadStats() {
  try {
    const [games, uso] = [await desk().get('stats/games') || {}, await desk().get('stats/uso') || {}];
    const ids = Object.keys(games).sort();
    const old = ids.splice(0, Math.max(0, ids.length - KEEP_GAMES));
    if (old.length) desk().update(Object.fromEntries(old.map(id => [`stats/games/${id}`, null]))).catch(console.warn);
    Object.assign(insight, { n: insight.n + 1, games: ids.map(id => ({ ...JSON.parse(games[id].info), at: games[id].at })), uso, denied: false });
    render();
  } catch (e) { console.warn(e); denied(); }
}

// Prenota gli username di tutti: chi non è più rientrato non deve trovare il suo nome preso da un altro.
async function keepNames() {
  const [users, names] = [await desk().get('users') || {}, await desk().get('names') || {}];
  const missing = Object.entries(users).filter(([, u]) => !names[nameKey(u.name)]);
  if (missing.length) await desk().update(Object.fromEntries(missing.map(([id, u]) => [`names/${nameKey(u.name)}`, id])));
}

// Nel database resta l'essenziale: via le partite finite da un'ora, quelle ferme da un mese e il vecchio registro delle attività.
async function tidy() {
  const tables = await desk().get('tables') || {};
  const age = t => desk().now() - t.at;
  const gone = Object.entries(tables).filter(([, t]) => age(t) > (JSON.parse(t.info).status === 'finished' ? 3600_000 : 30 * 86400_000)).map(([code]) => code);
  await desk().update(Object.fromEntries(['log', ...gone.flatMap(c => [`games/${c}`, `tables/${c}`])].map(path => [path, null])));
}

function renderAdmin() {
  const order = { waiting: 0, ok: 1, admin: 1, blocked: 2 };
  const list = Object.entries(people.users || {}).map(([id, u]) => ({ id, ...u, state: stateOf(id), online: !!people.online[id] }))
    .sort((a, b) => order[a.state] - order[b.state] || b.online - a.online || shownName(a).localeCompare(shownName(b)));
  const tables = tableList();
  const waiting = list.filter(u => u.state === 'waiting').length;
  document.querySelectorAll('.admin-btn').forEach(b => {
    b.hidden = false;
    b.textContent = waiting ? `Amministrazione (${waiting})` : 'Amministrazione';
    b.title = waiting ? `Utenti in attesa di approvazione: ${waiting}` : '';
    b.classList.toggle('alert', waiting > 0);
  });
  if (!adminOpen) return;
  const playing = tables.filter(t => t.status === 'playing' && t.live).length;
  $('adminSummary').textContent = `${list.filter(u => u.online).length} online, ${playing} ${playing === 1 ? 'partita' : 'partite'} in corso, ${waiting} in attesa`;
  const tabs = [['users', `Utenti (${list.length})`], ['rules', 'Regole'], ['tables', `Partite (${tables.length})`], ['stats', 'Statistiche'],
    ['beers', `Vincitori${panel.champs ? ` (${panel.champs.length})` : ''}`],
    ['feedback', `Pareri (${Object.keys(insight.feedback).length})`],
    ['errors', `Errori (${Object.keys(insight.errors).length})`]]; // Errori resta sempre l'ultima: le schede nuove vanno prima
  patch($('adminTabs'), JSON.stringify([panel.tab, tabs]), () => tabs.map(([id, text]) =>
    `<button data-act="adminTab" data-tab="${id}" aria-pressed="${id === panel.tab}">${text}</button>`).join(''));
  patch($('adminBody'), INSIGHTS[panel.tab] ? JSON.stringify([panel.tab, panel.stats, insight.n, insight.denied]) : JSON.stringify([panel, list, tables, people.seen, rules]), () =>
    (INSIGHTS[panel.tab] ? insight.denied ? DENIED : INSIGHTS[panel.tab]() : panel.tab === 'rules' ? rulesHTML() : panel.tab === 'beers' ? champRows() : panel.tab === 'users' ? userRows(list, tables) : tableRows(tables)));
}

// L'amministratore vede gli iscritti in tempo reale, anche durante una partita.
function watchPeople() {
  for (const key of Object.keys(people)) {
    desk().on(key, value => {
      if (key === 'users' && people.users) {
        for (const id of Object.keys(value || {})) if (!people.users[id]) toast(`${value[id].name} chiede di entrare: approvalo in Amministrazione.`, true);
      }
      people[key] = value || {};
      render();
    }, () => toast('Non riesco a leggere i dati di amministrazione.'));
  }
  for (const key of ['errors', 'feedback']) desk().on(key, value => { insight[key] = value || {}; insight.n++; render(); }, denied);
  followRule('superPowers');
  keepNames().catch(() => {}); // finché le regole non sono ripubblicate viene rifiutato
  tidy().catch(e => console.warn('Pulizia non riuscita', e));
}

// ------------------------------------------------------------------ dove si era

// Ricaricando la pagina si resta dove si era: lasciandola si annota la schermata aperta, e la finestra sopra, in questa scheda
// del browser. La partita vera e la sala d'attesa si riprendono già da sole (resume).
const PLACE = 'setteh.posto';
const WINDOWS = { // per ogni finestra: a che punto è, oppure null se è chiusa
  credits: creditsAt, rules: pageAt, notes: paperAt,
  ...Object.fromEntries(['options', 'opinion', 'beta'].map(k => [k, () => ($('modal').hidden ? null : 0)])),
};
let lastWindow = null;
let place = JSON.parse(sessionStorage.getItem(PLACE) || 'null'); // ancora da riaprire
let placing = true;
const forgetPlace = () => { placing = false; sessionStorage.removeItem(PLACE); };
const draftBox = () => document.querySelector('#modal:not([hidden]) :is(#mailText, #opinionText)');
addEventListener('pagehide', () => {
  if (!placing || place) return; // ricaricata di nuovo prima di aver riaperto: vale quello di prima
  const at = WINDOWS[lastWindow]?.() ?? null;
  const now = access !== 'ok' ? { signingUp } : {
    name: net.name, gallery, seen: browsedDeck(), trophyRoom, trophyGroup, trophyTab: trophyTry.tab, trophySample: trophyTry.sample,
    admin: adminOpen && { tab: panel.tab, sub: panel.stats.sub },
    table: session instanceof TestBench ? { tutorial: session instanceof Tutorial, open: $('game').classList.contains('bench-open'), state: session.snapshot() } : null,
    window: at === null ? null : { act: lastWindow, at, draft: draftBox()?.value },
  };
  try { sessionStorage.setItem(PLACE, JSON.stringify(now)); } catch (e) { console.warn('Posto non salvato', e); }
});
addEventListener('pageshow', e => { if (e.persisted) sessionStorage.removeItem(PLACE); });

// Solo con l'accesso già fatto. Chi arriva da un invito o ha una partita aperta va lì.
function backToPlace() {
  const p = place;
  place = null;
  sessionStorage.removeItem(PLACE);
  if (!p || p.name !== net.name) return;
  const game = CODE.test(linked) || store.getItem('setteh.game');
  if (!game) {
    if (!offline) ({ gallery, trophyRoom } = p); // senza rete quelle pagine non ci sono
    browseDeck(p.seen);
    trophyGroup = p.trophyGroup;
    Object.assign(trophyTry, { tab: p.trophyTab, sample: p.trophySample });
    if (p.admin && isAdmin) {
      panel.stats.sub = p.admin.sub;
      adminOpen = true;
      HANDLERS.adminTab({ dataset: { tab: p.admin.tab } });
    }
    try { if (p.table) backToTable(p.table); } catch (e) { console.warn('Tavolo non ripreso', e); session = null; }
  }
  if (p.window) setTimeout(() => backToWindow(p.window)); // dopo il disegno della pagina sotto
}
function backToTable({ tutorial, open, state }) {
  if (!tutorial && !isAdmin) return;
  const table = new (tutorial ? Tutorial : TestBench)(net.name, { figure: myFigure(), now: net.now, onChange: showBench });
  table.restore(state);
  session = table;
  ({ uid, pub, priv } = session);
  if (tutorial) return;
  $('benchPanel').innerHTML = benchHTML();
  $('game').classList.toggle('bench-open', open);
}
async function backToWindow({ act, at, draft }) {
  const from = [...document.querySelectorAll(`[data-act="${act}"]`)].find(b => b.offsetParent) ?? document.querySelector('.version');
  lastWindow = act;
  await HANDLERS[act](from, at);
  if (draft && draftBox()) draftBox().value = draft;
}

// ------------------------------------------------------------------ nome

async function changeName() {
  const name = $('nameInput').value.trim().replace(/\s+/g, ' ');
  if (name === net.name) { $('modal').hidden = true; return; }
  if (!/^[A-Za-z0-9 ._-]{3,16}$/.test(name)) throw new Error('Il nome va da 3 a 16 caratteri: lettere senza accento, numeri, spazi, punti, trattini o _.');
  const failed = e => { console.warn(e); throw new Error(isAdmin ? 'Non salvato: prima ripubblica le regole di Firebase.' : 'Il nome non è stato salvato. Riprova più tardi.'); };
  const owner = await net.get(`names/${nameKey(name)}`).catch(failed);
  if (owner && owner !== uid) throw new Error('Questo nome è già di un altro giocatore.');
  const old = nameKey(net.name);
  const patch = { [`users/${uid}/nick`]: name === net.login ? null : name, [`names/${nameKey(name)}`]: uid };
  if (old !== nameKey(name) && old !== nameKey(net.login)) patch[`names/${old}`] = null; // quello di prima torna libero
  await net.update(patch).catch(failed);
  net.name = name;
  rename(name);
  $('modal').hidden = true;
  if (pub?.status === 'lobby') await session.send('join', { name }); // in sala lo vedono subito tutti
  render();
  toast(`Ora ti chiami ${name}.`, true);
}

// ------------------------------------------------------------------ parere sul gioco, solo per chi lo vuole dare

let opinion = null; // { vote: 1 o -1, text, at, v }: uno per giocatore, si può cambiare
let thumb = 1;
function paintThumb() { $('thumbBtn').setAttribute('aria-pressed', String(!!opinion)); }
function askOpinion() {
  thumb = opinion?.vote ?? 1;
  openModal(`<h2>Ti piace SETTEH?</h2><div class="thumbs" role="group" aria-label="Il tuo voto">
      <button type="button" data-act="thumb" data-vote="1" aria-pressed="${thumb === 1}"><i class="thumb"></i>Mi piace</button>
      <button type="button" data-act="thumb" data-vote="-1" aria-pressed="${thumb === -1}"><i class="thumb down"></i>Non mi piace</button></div>
    <label class="field">Vuoi aggiungere qualcosa? (facoltativo)<textarea id="opinionText" maxlength="300" rows="3">${esc(opinion?.text || '')}</textarea></label>
    <p class="muted">Lo legge l'amministratore, insieme al tuo nome. Puoi cambiarlo quando vuoi.</p>
    <div class="row ask"><button class="btn primary" data-act="sendOpinion">${opinion ? 'Aggiorna' : 'Invia'}</button></div>`);
}
const sendOpinion = () => guarded(async () => {
  const mine = { vote: thumb, text: $('opinionText').value.trim(), v: VERSION };
  await net.update({ [`feedback/${uid}`]: { ...mine, at: net.stamp() } }).catch(e => { console.warn(e); throw new Error('Non riesco a inviarlo ora. Riprova più tardi.'); });
  opinion = mine;
  paintThumb();
  $('modal').hidden = true;
  toast('Grazie, parere inviato!', true);
});

function setAccess(value) {
  if (access === value) return;
  access = value;
  stopCalls?.();
  invites?.keep(null);
  calls = [];
  if (value !== 'ok') {
    forgetOffline().catch(console.warn);
    return session ? leaveLocal() : render();
  }
  invites = new Invites(net, inviteEnded);
  stopCalls = watchCalls(net, list => { calls = list; render(); });
  startUsage(net, () => [matchMedia('(pointer: coarse)').matches ? 'tel' : 'pc', isApp() ? 'app' : 'web', `carte_${deck()}`]);
  if (!rulesFollowed) {
    rulesFollowed = true;
    followRule('trophies');
    followRule('beer');
    followRule('trophyPage');
    followRule('chat');
    followRule('allCards');
    if (rules.denied.beta) { rules.denied.beta = false; followRule('beta'); } // con le regole vecchie si legge solo dopo l'accesso
  }
  loadTrophies(net).then(() => render());
  loadFound(net).then(() => render());
  net.get(`feedback/${uid}`).then(v => { opinion = v; paintThumb(); }).catch(() => {});
  backToPlace();
  render();
  resume().catch(e => toast(e.message));
  if (installed()) setTimeout(keepOffline, 4000); // prima il gioco, poi i file per giocare senza rete
}

// ------------------------------------------------------------------ senza rete

// L'offline c'è solo nell'app installata: aperto nel browser il gioco non lo mostra e non ci passa. Un browser a tutto schermo
// somiglia a un'app, ma non lo è. Resta la prova dell'amministratore (FORCED), che funziona ovunque.
const installed = () => isApp() && !document.fullscreenElement;

// Tiene pronti, e aggiornati alla versione in uso, i file per giocare offline.
async function keepOffline(told) {
  if (offline || access !== 'ok' || !canSave()) return;
  const task = saveOffline(net.name, deck());
  paintOffline();
  try {
    if (await task && told) toast('Fatto: ora puoi giocare anche senza rete.', true);
  } catch (e) {
    console.warn('File offline non salvati', e);
    if (told) toast(/versione|browser/.test(e.message) ? e.message : 'Non sono riuscito a scaricare tutto. Riprova.');
    return paintOffline();
  }
  if (identity() && !isSaved(deck())) return keepOffline(); // nel frattempo è stato scelto un altro aspetto
  paintOffline();
}

function paintOffline() {
  const box = $('offlinePick');
  if (!box) return;
  const ready = offline || isSaved(deck());
  box.innerHTML = `<span>Gioco offline</span>${ready ? '<b>Pronto: puoi giocare contro i bot anche senza rete.</b>'
    : !canSave() ? '<b>Questo browser non lo permette.</b>'
      : isSaving() ? `<b>${identity() ? 'Aggiorno le carte per giocare senza rete…' : 'Sto scaricando…'}</b>` : `<button type="button" class="btn small" data-act="saveOffline">Scarica (circa ${{ gioco: '1,6', inchiostro: '2,1', originali: '2,9', originali2: '5,0' }[deck()]} MB)</button>`}`;
}

function openOffline() {
  offline = true;
  noMusic();
  tearPaper();
  net = offlineNet(identity().name);
  uid = net.uid;
  unlockReserved(false); // senza rete niente di riservato agli amministratori
  document.documentElement.classList.add('offline');
  rules.beta = !!localStorage.getItem('setteh.beta'); // com'era l'ultima volta con la rete
  paintBeta();
  document.querySelectorAll('#home [data-act=signOut], #thumbBtn').forEach(b => { b.disabled = true; b.title = 'Serve la rete'; });
  document.querySelectorAll('[data-act=install]').forEach(b => { b.hidden = true; });
  access = 'ok';
  backToPlace();
  render();
  followForced();
  resume().catch(e => toast(e.message));
}

// Quando la rete manca o torna si passa da soli all'altra modalità, ricaricando la pagina. Mai durante una partita o con
// un riquadro aperto: si aspetta il menù. Online si passa anche dalla sala d'attesa, che senza rete non serve.
const FORCED = 'setteh.offline.scelto'; // l'amministratore ha scelto Offline: vale finché non torna online lui o chiude il gioco
const forced = () => !!sessionStorage.getItem(FORCED);
const canSwitch = () => installed() && !forced() && !!identity() && $('modal').hidden && (offline ? !session && shownScreen === 'home' : !session || pub?.status === 'lobby');
let switching = false;
async function checkNet() {
  if (switching || document.hidden || !canSwitch() || (!offline && navigator.onLine)) return;
  switching = true;
  await new Promise(r => setTimeout(r, offline ? 0 : 2500)); // un'interruzione di un attimo non conta
  if (await reachable() === offline && canSwitch()) {
    sessionStorage.setItem('setteh.passaggio', '1');
    location.reload();
  } else switching = false;
}
function tellSwitch() {
  if (!sessionStorage.getItem('setteh.passaggio')) return;
  sessionStorage.removeItem('setteh.passaggio');
  toast(offline ? forced() ? 'Modalità offline: si spegne da Amministrazione.' : 'Non c’è rete: ora giochi offline, contro i bot.' : 'Sei di nuovo online.', true);
}
// Offline scelto dall'amministratore: finché la rete c'è davvero Amministrazione funziona per intero, con un collegamento suo.
// Se l'accesso non si riesce a leggere resta la sola riga per spegnerlo (paintForced).
let netUp = false;
async function followForced() {
  if (!offline || !forced() || document.hidden) return;
  const up = await reachable();
  if (up && !adminNet) await openDesk().catch(e => console.warn('Amministrazione non collegata', e));
  if (up !== netUp) { netUp = up; render(); }
}
let opening = null;
const openDesk = () => opening ??= (async () => {
  const real = await goOnline();
  if (!real.uid || await real.get(`roles/${real.uid}`) !== 'admin') return;
  adminNet = real;
  isAdmin = true;
  watchPeople();
  for (const key of ['beta', 'trophies', 'trophyPage', 'beer', 'chat', 'allCards']) followRule(key);
})().finally(() => { if (!adminNet) opening = null; });
function paintForced() {
  const mine = forced() && netUp;
  document.querySelectorAll('.admin-btn').forEach(b => { b.hidden = !mine; b.textContent = 'Amministrazione'; });
  if (!mine || session) adminOpen = false;
  if (!adminOpen) return false;
  $('testBtn').hidden = true;
  $('adminSummary').textContent = 'Stai provando il gioco offline.';
  patch($('adminTabs'), 'offline', () => '<button aria-pressed="true">Regole</button>');
  patch($('adminBody'), 'offline', () => offlineRow(true));
  return true;
}
const watchNet = () => { checkNet(); followForced(); };
for (const type of ['online', 'offline']) addEventListener(type, watchNet);
document.addEventListener('visibilitychange', watchNet);
setInterval(watchNet, 10_000);

function paintBeta() { document.querySelectorAll('.beta').forEach(b => { b.hidden = !rules.beta; }); }

// Segna chi è collegato e quando è passato l'ultima volta.
function notePresence() {
  try { stopOnline = net.presence(`online/${uid}`, `seen/${uid}`); } catch (e) { console.warn('Presenza non registrata', e); }
}

// Dopo l'accesso: completa il profilo e segue approvazione e blocco in tempo reale.
async function openAccount() {
  uid = net.uid;
  isAdmin = (await net.get(`roles/${uid}`)) === 'admin';
  unlockReserved(isAdmin);
  let profile = await net.get(`users/${uid}`);
  if (!profile) {
    profile = { name: net.username, createdAt: net.stamp() };
    await net.update({ [`users/${uid}`]: profile });
  }
  net.name = shownName(profile);
  net.login = profile.name;
  // Prenota lo username: nessuno potrà sceglierlo come nome.
  const key = `names/${nameKey(profile.name)}`;
  net.get(key).then(owner => owner ?? net.update({ [key]: uid })).catch(() => {});
  if (isAdmin) watchPeople();
  const state = {};
  notePresence();
  const follow = key => net.on(`${key}/${uid}`, value => {
    state[key] = !!value;
    if ('approved' in state && 'blocked' in state) setAccess(state.blocked ? 'blocked' : isAdmin || state.approved ? 'ok' : 'waiting');
  }, () => toast('Non riesco a verificare il tuo accesso.'));
  follow('approved');
  follow('blocked');
}

function renderGame() {
  const bench = isBench();
  $('benchPanel').hidden = !bench;
  $('game').classList.toggle('testing', bench);
  if (bench) paintBench($('benchPanel'), session, esc);
  const p = me();
  const isSuper = p.role === 'super';
  $('gameCode').textContent = offline ? 'Offline' : pub.code;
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

  $('players').style.setProperty('--n', pub.seats.length);
  patch($('players'), JSON.stringify([uid, pub.players, pub.turn.uid, pub.seats]), renderPlayers);
  patch($('marketCard'), String(pub.market.active), renderHeadline);
  moods.follow(pub);
  renderSeats($('seats'));
  patch($('piles'), JSON.stringify([pub.code, pub.actionDeckCount, pub.actionDiscard, pub.market.deckCount, pub.market.discard, pub.ground]),
    () => pilesHTML(pub, (kind, k) => (kind === 'action' ? familyOf(k) : 'legge'), groundCard));
  followPrice(pub);
  renderMarket();
  const hostGone = pub.status === 'playing' && !session.hostOnline;
  $('hostBanner').hidden = !hostGone;
  $('hostBanner').textContent = hostGone ? `${pname(session.hostUid)} ospita la partita ma non è in linea: si riprende al suo rientro.` : '';
  const lodges = lodgesOut();
  patch($('pendingPanel'), JSON.stringify([uid, pub.pending, pub.turn, pub.dice, priv?.react, priv?.reveal, ui.manipPick, lodges]), () => renderPending() + answerAs());
  renderTurn();
  patch($('actionPanel'), JSON.stringify([pub.turn, pub.pending?.type === 'draw' ? pub.pending : !!pub.pending, p, pub.market, ui.form, priv?.futureLeft, aliveCaps()]), renderActions);
  $('actionPanel').hidden = p.bankrupt;
  $('piles').classList.toggle('to-draw', myDraw());
  $('handWrap').hidden = isSuper || p.bankrupt;
  if (isSuper || p.bankrupt) ui.grab = null;
  const grabSig = JSON.stringify([p.coins, p.setteh, p.plus, ui.grab]);
  const handSig = JSON.stringify([priv?.hand, ui.selected, pub.pending, pub.turn, p.front, p.oot, aliveCaps()]);
  const lootMoved = patch($('loot'), grabSig, () => lootHTML(p, ui.grab));
  if (patch($('hand'), handSig, renderHand) || lootMoved) effects.placeHands();
  patch($('cardDetail'), handSig + grabSig + JSON.stringify([ui.form, pub.market, priv?.futureLeft]), ui.grab ? renderGrab : renderCardDetail);
  $('cardDetail').hidden = !ui.selected && !ui.grab;
  markAims();
  $('ootBadge').textContent = p.oot ? '⚡ già usata in questo giro' : '⚡ fuori turno: una per giro';
  renderLog();
  paintChat(chat && rules.chat && !(session instanceof TestBench) ? listeners() : [], session.online || {});
  renderReveal();
  if (!(session instanceof TestBench)) { discover(pub, uid); awardGame(pub, uid); }
  renderEnd();
  effects.update(pub, uid, priv?.hand, {
    card: name => cardHTML('action', ACTION_CARDS.find(c => c.name === name)?.key),
    back: backHTML,
    news: lawHTML,
    opening: !(session instanceof TestBench),
  });
  if (session.host) Object.assign(session.host, { hold: effects.reading, paused: viewing });
  $('slowLink').hidden = !(session.host && pub.seats.some(u => pub.players[u].bot));
  paintSlow();
  tellHost();
  renderCoach();
  refreshHelp();
  // Un richiamo quando il gioco aspetta una mia risposta.
  const asking = document.querySelector('#pendingPanel .urgent') ? `${pub.code}:${pub.pending?.type}:${pub.pending?.kind}:${pub.pending?.deadline}` : null;
  if (asking && asking !== lastAsk) play('ask');
  lastAsk = asking;
}

// La legge in vigore, sopra gli avversari: il nome apre la carta in 3D.
function renderHeadline() {
  const def = MARKET[pub.market.active];
  if (!def) return '<h2>Nessuna legge in vigore</h2>';
  return `<h2><button type="button" data-act="viewCard" data-kind="market" data-key="${def.key}" data-name="${esc(def.name)}" title="${esc(def.text)}" aria-label="Legge in vigore: ${esc(def.name)}. Leggi la carta"><small>Legge in vigore</small><span>${esc(def.name)}</span></button></h2>
    <p>${esc(def.text)}</p>`;
}

// Sette cifre: quelle accese sono i Setteh™ posseduti, con sette esatti si vince.
function sevens(p) {
  const digits = Array.from({ length: 7 }, (_, i) =>
    i < p.plus ? '<b class="plus">7</b>' : i < p.setteh ? '<b>7</b>' : '7').join('');
  return `<span class="sevens" role="img" aria-label="${p.setteh} Setteh™, di cui ${p.plus} Setteh™+">${digits}${p.setteh > 7 ? `<i> +${p.setteh - 7}</i>` : ''}</span>`;
}

function renderPlayers() {
  const numbers = dieNumbers(pub);
  const rows = pub.seats.map(u => {
    const p = pub.players[u];
    const f = p.front || {};
    const tags = [];
    if (p.role === 'super') tags.push('<span class="seal">S.U.P.e.R. Mercato</span>');
    if (p.left) tags.push('<span data-icon="🚪" data-short="Uscito" class="bad">Ha lasciato la partita</span>');
    else if (p.bankrupt) tags.push('<span data-icon="💥" data-short="Bancarotta" class="bad">Bancarotta</span>');
    const both = f.querela && f.denuncia; // in sei o sette c'è poco posto: con tutte e due restano i nomi
    if (f.querela) tags.push(`<span data-icon="${both ? 'Q.' : 'Quer.'}" data-short="Querela${both ? '' : ': non compra'}" class="bad word">Querela di ${esc(pname(f.querela.by))}: non compra</span>`);
    if (f.denuncia) tags.push(`<span data-icon="${both ? 'D.' : 'Den.'}" data-short="Denuncia${both ? '' : ': non vende'}" class="bad word">Denuncia di ${esc(pname(f.denuncia.by))}: non vende</span>`);
    if (f.paradiso) tags.push('<span data-icon="🏝️" data-short="Paradiso" class="good">Paradiso Fiscale</span>');
    if (f.capro) tags.push('<span data-icon="Capro" data-short="Capro" class="good word">Capro Espiatorio</span>');
    if (f.massetteria) tags.push(`<span data-icon="🔺" data-short="MasSETTEria ${f.massetteria.coins}" class="seal">MasSETTEria: ${coins(f.massetteria.coins)}, ancora ${f.massetteria.left} turni</span>`);
    const isCap = p.role === 'cap';
    return `<div class="prow ${pub.turn.uid === u ? 'turn' : ''} ${u === uid ? 'me' : ''} ${p.bankrupt ? 'bankrupt' : ''} ${isCap ? '' : 'super'}" data-uid="${esc(u)}">
      <span class="pname">${face(u)}${esc(p.name)}</span><span class="coins">${isCap ? `<span data-digits="${String(p.coins).length}">${p.coins}</span>` : '∞'}</span>
      ${isCap ? sevens(p) : '<span></span>'}<span${isCap ? ` title="Carte in mano">${p.handCount}` : '>'}</span>
      ${tags.length ? `<div class="tags">${tags.join('')}</div>` : ''}${numbersHTML(numbers[u])}</div>`;
  });
  return rows.join('');
}

function countdown(deadline, total) {
  return `<div class="row"><span class="muted">Tempo:</span><span class="countdown" data-deadline="${deadline}">–</span></div>
    <div class="bar"><i data-deadline="${deadline}" data-total="${total}"></i></div>`;
}

// Nel test chi prova gioca per tutti: se tocca a un altro, un pulsante porta da lui.
function answerAs() {
  if (!isBench() || !pub.pending) return '';
  const waiting = session.waitingFor();
  if (waiting.includes(uid)) return '';
  return `<div class="row answer-as">${waiting.map(u => `<button class="btn primary" data-act="bench" data-cmd="as" data-uid="${u}">${pub.pending.type === 'draw' ? 'Pesca' : 'Rispondi'} come ${esc(pname(u))}</button>`).join('')}</div>`;
}

function renderPending() {
  const pd = pub.pending;
  if (!pd || pd.type === 'draw') return ''; // turno e pescata stanno nella riga delle azioni: il mazzo resta libero
  if (pd.type === 'window') {
    const react = priv?.react || [];
    const head = pd.kind === 'dice'
      ? `${esc(pub.dice?.purpose)}: <b>${pub.dice?.value}</b>${pub.dice && pub.dice.value !== pub.dice.rolled ? ` <span class="muted">(tirato ${pub.dice.rolled})</span>` : ''}${pd.outcome ? `<div class="so-far">Per ora: ${esc(sayOutcome(pd.outcome, uid, pname).text)}</div>` : ''}`
      : `${esc(pname(pd.flipper))} ha girato una Carta Mercato`;
    let body;
    if (react.length && pd.kind === 'dice') body = `<div class="row">
        <button class="btn primary" data-act="react" data-card="${react[0]}" data-delta="1" ${pub.dice.value > 6 ? 'disabled' : ''}>Bustarella +1</button>
        <button class="btn primary" data-act="react" data-card="${react[0]}" data-delta="-1" ${pub.dice.value < 2 ? 'disabled' : ''}>Bustarella −1</button>
        <button class="btn ghost" data-act="windowPass">Non reagire</button></div>`;
    else if (react.length) body = `<div class="row">
        <button class="btn primary" data-act="react" data-card="${react[0]}">Merce che scotta</button>
        <button class="btn ghost" data-act="windowPass">Non reagire</button></div>`;
    else body = '<div class="muted">Finestra di reazione: qualcuno potrebbe giocare una carta…</div>';
    return `<div class="box ${react.length ? 'urgent' : ''}"><div class="title">${head}</div>${body}${countdown(pd.deadline, pd.kind === 'flip' ? 17000 : 10000)}</div>`;
  }
  if (pd.type === 'quick') {
    if (pd.uid === uid) return ''; // il tempo che resta è nel riquadro della carta
    return `<div class="box calm"><div class="title">⚡ ${esc(pname(pd.uid))} sta per giocare una carta rapida!</div>
      ${countdown(pd.deadline, 20000)}</div>`;
  }
  if (pd.type === 'trade') {
    const verb = pd.dir === 'buy' ? 'comprare da' : 'vendere a';
    const what = `un Setteh™${pd.plus ? '+' : ''} per ${coins(pd.unit)}`;
    const text = `${esc(pname(pd.from))} vuole ${verb} ${esc(pname(pd.to))} ${what}.`;
    const body = pd.to === uid ? `<div class="row">
        <button class="btn primary" data-act="respond" data-accept="1">Accetta</button>
        <button class="btn danger" data-act="respond" data-accept="0">Rifiuta${pd.future ? ' (paghi 3 monete)' : ''}</button></div>`
      : `<div class="muted">In attesa della risposta di ${esc(pname(pd.to))}…</div>`;
    return `<div class="box ${pd.to === uid ? 'urgent' : ''}"><div class="title">Proposta di compravendita</div><div>${text}</div>
      ${pd.future ? '<div class="notice">Il 7 è il Futuro: chi rifiuta paga 3 monete.</div>' : ''}${body}${countdown(pd.deadline, 60000)}</div>`;
  }
  if (pd.type === 'choice') {
    if (pd.uid !== uid) {
      const what = { capro: 'decida se usare il Capro Espiatorio', austerity: 'decida per l\'Austerity', insider: 'usi l\'Insider Trading', manipulate: 'manipoli il mercato' }[pd.kind];
      return `<div class="box calm"><div class="title">In attesa che ${esc(pname(pd.uid))} ${what}…</div></div>`;
    }
    if (pd.kind === 'austerity') return `<div class="box urgent"><div class="title">Austerity</div>
      <div>Paga 1 moneta o rinuncia a una delle tue azioni.</div><div class="row">
      <button class="btn primary" data-act="choose" data-option="pay">Paga 1 moneta</button>
      <button class="btn" data-act="choose" data-option="skip">Rinuncia a un'azione</button></div></div>`;
    if (pd.kind === 'capro') return caproBox(pd);
    const cards = priv?.reveal?.cards;
    // Tavolo e carte private viaggiano separati: il tavolo può arrivare un attimo prima.
    if (!cards) return '<div class="box calm"><div class="title">Arrivano le carte…</div></div>';
    if (pd.kind === 'insider') return `<div class="box urgent"><div class="title">Insider Trading — solo tu vedi questa carta</div>
      <div class="card-row">${cards.map(c => cardHTML('market', c.key)).join('')}</div><div class="row">
      <button class="btn primary" data-act="choose" data-option="play">Giocala</button>
      <button class="btn" data-act="choose" data-option="bottom">In fondo al mazzo (+1 moneta)</button></div></div>`;
    if (pd.kind === 'manipulate') {
      if (lodgesOut()) return `<div class="box urgent"><div class="title">Manipolazione del Mercato</div><div>Sono usciti solo Membri della MasSETTEria: si scartano e ripeschi, senza spendere un'altra azione.</div>
        <div class="card-row lodges-out">${cardHTML('market', 'massetteria').repeat(3)}</div></div>`;
      const pick = cards.find(c => c.id === ui.manipPick);
      const lodge = c => c.key === 'massetteria'; // si vede ma non si può attivare
      const note = priv.reveal.redrawn ? 'Erano usciti solo Membri della MasSETTEria: li hai scartati e hai ripescato, senza spendere un\'altra azione.'
        : cards.some(lodge) ? 'Membro della MasSETTEria non si può attivare: torna in fondo al mazzo.' : '';
      return `<div class="box urgent"><div class="title">Manipolazione del Mercato — scegli la carta da attivare</div>${note ? `<div>${note}</div>` : ''}
        <div class="card-row">${cards.map(c => cardHTML('market', c.key, { cls: lodge(c) ? 'banned' : `clickable ${c.id === ui.manipPick ? 'selected' : ''}`, id: c.id })).join('')}</div>
        <div class="row"><button class="btn primary" data-act="manipConfirm" ${pick ? '' : 'disabled'}>Attiva la carta scelta</button></div></div>`;
    }
  }
  return '';
}

// Tre Membri della MasSETTEria: prima si vedono uscire e finire negli scarti, poi arrivano le carte nuove.
const LODGES_MS = 3000;
let lodgeShow = null; // { of, until }: le carte nuove che aspettano
function lodgesOut() {
  const r = pub?.pending?.kind === 'manipulate' && pub.pending.uid === uid ? priv?.reveal : null;
  if (!r?.redrawn) { lodgeShow = null; return false; }
  const of = r.cards.map(c => c.id).join();
  if (lodgeShow?.of !== of) {
    lodgeShow = { of, until: performance.now() + LODGES_MS };
    setTimeout(() => { if (pub && lodgeShow?.of === of) render(); }, LODGES_MS + 30);
  }
  return performance.now() < lodgeShow.until;
}

// Il debito non coperto: ogni pulsante dice come si finisce.
function caproBox({ owed, why, sale, deadline }) {
  const p = pub.players[uid];
  const normal = p.setteh - p.plus;
  const left = n => `resti con ${coins(n)}`;
  const sold = [sale.normal && `${sale.normal} Setteh™`, sale.plus && `${sale.plus} Setteh™+`].filter(Boolean).join(' e ');
  return `<div class="box urgent"><div class="title">Capro Espiatorio</div>
    <div>Ti mancano <b>${coins(owed)}</b>${why ? ` per pagare: ${esc(why)}` : ' per pagare'}. La carta si scarta comunque.</div>
    <div class="row two">
      <button class="btn primary" data-act="choose" data-option="capro">Usa il Capro<small>${normal ? `perdi ${normal} Setteh™, ` : ''}debito a zero, ${left(4)}</small></button>
      <button class="btn ${sale.enough ? '' : 'danger'}" data-act="choose" data-option="sell">${sale.enough ? `Vendi e paga<small>vendi ${sold}, ${left(sale.left)}</small>` : 'Vendi tutto<small>non basta: bancarotta</small>'}</button>
    </div>${countdown(deadline, 30000)}</div>`;
}

// ------------------------------------------------------------------ scelta di un Capitalista
// Si tocca il personaggio al tavolo o il suo riquadro a sinistra; il pulsante del pannello conferma.

const canPlayCard = def => {
  return ownTurnNow() || (announced() && def.outOfTurn && !def.reaction);
};
// Ho annunciato una carta rapida nel turno di un altro: il gioco aspetta me.
const announced = () => pub.pending?.type === 'quick' && pub.pending.uid === uid;
const quickCard = () => { const c = priv?.hand?.find(h => h.id === ui.selected); return c && ACTION[c.key].outOfTurn && !ACTION[c.key].reaction ? c : null; };
// La carta scelta si può annunciare adesso? Se una compravendita è già partita ci pensa l'arbitro a dire "Troppo tardi!".
function canAnnounce() {
  const c = quickCard();
  if (!c || pub.status !== 'playing' || pub.turn.uid === uid || me().bankrupt) return false;
  const tradeOn = pub.pending?.type === 'trade' && c.key !== 'difesa';
  return !whyNot({ pub: tradeOn ? { ...pub, pending: null } : pub, priv, uid }, c.key) && !announced();
}
const announce = () => act('quick', { card: ui.selected });

// Tiene allineato l'arbitro con quello che ho in mano: monete o Setteh™ presi nel mio turno, carta rapida posata.
let telling = false;
function tellHost() {
  if (busy || telling || !session || session instanceof Tutorial || pub?.status !== 'playing' || !me() || me().left) return;
  const grabbed = !!ui.grab;
  let msg = null;
  if (pub.turn.uid === uid && me().role === 'cap' && grabbed !== !!pub.turn.declared) msg = ['declare', { on: grabbed }];
  else if (announced() && !quickCard()) msg = ['quickCancel'];
  if (!msg) return;
  telling = true;
  session.send(...msg).catch(() => {}).finally(() => { telling = false; });
}
const ownTurnNow = () => !pub.pending && pub.status === 'playing' && pub.turn.uid === uid && pub.turn.actionsLeft > 0 && !priv?.futureLeft;

// Chi si può scegliere adesso: { key, uids }, oppure null se non c'è niente da scegliere.
function aims() {
  if (!pub || pub.status !== 'playing' || !me()) return null;
  const others = aliveCaps().filter(u => u !== uid);
  const pd = pub.pending;
  if (pd && !announced()) return null;
  const card = priv?.hand?.find(c => c.id === ui.selected);
  if (card) {
    if (ACTION[card.key].target !== 'player' || !canPlayCard(ACTION[card.key])) return null;
    return { key: card.id, uids: others.filter(u => !pub.players[u].front?.[card.key]) };
  }
  return ownTurnNow() && (ui.form === 'inspect' || (ui.grab && /^trade/.test(ui.form))) ? { key: ui.form, uids: others } : null;
}
const aimSlot = label => `<div class="aim-slot" data-label="${label}"></div>`;

function markAims() {
  const aim = aims();
  const key = aim && `${uid}:${aim.key}`;
  if (key !== ui.aimKey) { ui.aimKey = key; ui.target = null; }
  if (!aim?.uids.includes(ui.target)) ui.target = aim?.uids.length === 1 ? aim.uids[0] : null;
  $('game').classList.toggle('aiming', !!aim);
  for (const el of document.querySelectorAll('#seats .seat, #seats [data-who], #players .prow')) {
    const u = el.dataset.uid || el.dataset.who;
    const ok = !!aim?.uids.includes(u);
    el.classList.toggle('aim', ok);
    el.classList.toggle('aimed', ok && u === ui.target);
    if (!el.classList.contains('prow')) continue;
    if (ok) { el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-pressed', u === ui.target); }
    else for (const a of ['tabindex', 'role', 'aria-pressed']) el.removeAttribute(a);
  }
  for (const slot of document.querySelectorAll('#game .aim-slot')) {
    const html = ui.target ? `${slot.dataset.label}: ${face(ui.target)}<b>${esc(pname(ui.target))}</b>`
      : aim?.uids.length ? `${slot.dataset.label}: <b>tocca un Capitalista</b> al tavolo o a sinistra` : 'Nessun Capitalista da scegliere: hanno già tutti questa carta davanti.';
    if (slot.dataset.html !== html) { slot.dataset.html = html; slot.innerHTML = html; }
    slot.classList.toggle('todo', !ui.target);
  }
  for (const b of document.querySelectorAll('#game [data-needs="target"]')) b.disabled = !ui.target;
  markTalkers();
}

// ------------------------------------------------------------------ moduli delle azioni

const futureForm = '<div class="row"><button class="btn primary" data-act="future">Offri 2 monete</button></div>';

const borsaForm = p => `<div class="subform"><label>Puntata <input type="number" id="borsaBet" min="1" max="${p.coins}" value="${Math.min(3, p.coins)}"></label>
  <button class="btn primary" data-act="borsa">Tira il dado</button>
  <span class="muted">1, 3, 5 perdi · 2, 4, 6 raddoppi · 7 riprendi la posta e vinci 7 monete</span></div>`;

// `dir` è già deciso quando si parte dalle monete (compro) o dai 7 (vendo).
function tradeForm(p, dir) {
  const a = pub.market.active;
  const direction = dir ? `<input type="hidden" id="tradeDir" value="${dir}">`
    : `<label><select id="tradeDir">${a === 'statale' ? '' : '<option value="buy">Compro</option>'}<option value="sell">Vendo</option></select></label>`;
  return `<div class="subform">
    ${aimSlot('Con')}${direction}
    <label>Prezzo <input type="number" id="tradePrice" min="0" value="${pub.market.price}"></label>
    ${p.plus || dir === 'buy' ? `<label><input type="checkbox" id="tradePlus" ${a === 'crisi' && dir === 'sell' ? 'checked disabled' : ''}> Setteh™+</label>` : ''}
    <button class="btn primary" data-act="trade" data-needs="target" disabled>Invia proposta</button></div>
    ${a === 'statale' && !dir ? '<div class="muted">Setteh™ Statale: puoi solo vendere agli altri Capitalisti.</div>' : ''}
    ${a === 'essenziale' && dir !== 'sell' ? '<div class="muted">Bene essenziale: se compri, l\'altro non può rifiutare e il prezzo lo decide il dado.</div>' : ''}`;
}

// Cosa si può fare con quello che la mano ha afferrato.
function renderGrab() {
  const p = me();
  const t = pub.turn;
  const a = pub.market.active;
  const price = pub.market.price;
  const others = aliveCaps().filter(u => u !== uid);
  const withCoins = ui.grab === 'coins';
  const panel = body => `<div class="title"><b>${withCoins ? 'Le tue monete' : 'I tuoi Setteh™'}</b></div>${body}
    <div class="row put-down"><button class="btn ghost" data-act="deselect">Posa sul tavolo</button></div>`;
  if (t.uid !== uid) return panel('<div class="muted">Le potrai usare nel tuo turno.</div>'.replace('Le', withCoins ? 'Le' : 'Li'));
  if (pub.pending || pub.status !== 'playing') return panel('<div class="muted">C\'è un\'azione in sospeso: aspetta che si chiuda.</div>');
  if (t.actionsLeft < 1) return panel('<div class="muted">Hai finito le azioni di questo turno.</div>');
  if (priv?.futureLeft) {
    return panel(withCoins ? `<div>Offri a <b>${esc(pname(priv.futureLeft))}</b> 2 monete per 1 Setteh™.</div>${futureForm}`
      : '<div class="muted">Prima devi fare l\'offerta obbligatoria: afferra le monete.</div>');
  }
  const button = (attr, text, off) => `<button class="btn" ${attr} ${off ? 'disabled' : ''}>${text}</button>`;
  const formButton = (id, text, off) => button(`data-form="${id}" aria-expanded="${ui.form === id}"`, text, off);
  if (withCoins) {
    const why = p.front.querela ? 'Hai una Querela: in questo turno non puoi comprare.' : a === 'statale' ? 'Setteh™ Statale: si compra solo dal Mercato.' : p.coins < price ? `Per comprare dal Mercato servono ${coins(price)}.` : '';
    return panel(`<div class="action-grid">
      ${button('data-act="buy"', `Compra un 7 dal Mercato (${price})`, p.front.querela || p.coins < price)}
      ${formButton('tradeBuy', 'Compra da un Capitalista', p.front.querela || a === 'statale' || !others.length)}
      ${formButton('borsa', 'Gioca in Borsa', p.coins < 1)}</div>
      ${why ? `<div class="muted">${why}</div>` : ''}${ui.form === 'tradeBuy' ? tradeForm(p, 'buy') : ui.form === 'borsa' ? borsaForm(p) : ''}`);
  }
  const blocked = p.front.denuncia;
  const crisi = a === 'crisi'; // ferma i Setteh™ normali, non i Setteh™+
  const sellPrice = a === 'opi' && !t.opiUsed ? 5 : price;
  const why = p.front.denuncia ? 'Hai una Denuncia: in questo turno non puoi vendere.' : a === 'crisi' ? 'Crisi del Setteh™: nel tuo turno puoi vendere solo i Setteh™+.' : !p.setteh ? 'Non hai Setteh™ da vendere.'
    : a === 'opi' ? (t.opiUsed ? 'OPI del 7: il primo l\'hai già venduto, ora vale il prezzo di mercato.' : 'OPI del 7: il primo che vendi al Mercato vale 5 monete.') : '';
  return panel(`<div class="action-grid">
    ${button('data-act="sell"', `Vendi un 7 al Mercato (${sellPrice})`, blocked || crisi || p.setteh - p.plus < 1)}
    ${p.plus ? button('data-act="sellPlus"', `Vendi un Setteh™+ (${price * 2})`, blocked || a === 'congelamento') : ''}
    ${formButton('tradeSell', 'Vendi a un Capitalista', blocked || !(crisi ? p.plus : p.setteh) || !others.length)}</div>
    ${why ? `<div class="muted">${why}</div>` : ''}${ui.form === 'tradeSell' ? tradeForm(p, 'sell') : ''}`);
}

// Di chi è il turno e quante azioni gli restano: un assegno per azione.
let passSeen;
function renderTurn() {
  const { uid: who, actionsLeft, extra } = pub.turn;
  const playing = pub.status === 'playing';
  if (!playing) resetCheques();
  const pass = pub.log.findLast(l => /^(⏭️|⏰)/u.test(l.text))?.t; // ha passato, o è stato saltato
  updateCheques({
    key: `${pub.code}:${who}:${playing}`, left: playing ? actionsLeft : 0, base: who === pub.superUid ? 2 : extra ? 4 : 3,
    label: !playing ? 'Partita finita' : who === uid ? 'Tocca a te' : who === 'market' ? 'Turno del Mercato' : `<small>Turno di <b>${esc(pname(who))}</b></small>`,
    passed: !!pass && pass !== passSeen,
  });
  passSeen = pass;
}

// A fine turno chi ha giocato pesca toccando il mazzo Azione.
const myDraw = () => pub?.pending?.type === 'draw' && pub.pending.uid === uid;

function renderActions() {
  const p = me();
  const t = pub.turn;
  if (pub.pending?.type === 'draw') {
    const { uid: who, left, deadline } = pub.pending;
    if (who !== uid) return `<div class="muted">${esc(pname(who))} pesca le carte…</div>`;
    return `<button class="btn primary pass" data-act="draw">Pesca una carta<small>${left === 1 ? 'ne manca 1' : `ne mancano ${left}`}${session instanceof TestBench ? '' : ` · <span class="countdown" data-deadline="${deadline}">–</span>`}</small></button>`;
  }
  const mine = t.uid === uid && !pub.pending && pub.status === 'playing';
  const afk = pub.status === 'playing' && serverNow() - pub.lastActivity > pub.afkMs && t.uid !== uid;
  const afkBtn = afk ? `<button class="btn small ghost" data-act="skipAfk">Salta il giocatore inattivo</button>` : '';
  if (!mine) {
    return `<div class="muted">${t.uid === uid ? 'Attendi la risoluzione in corso…' : p.role === 'cap' && !p.bankrupt && !p.oot ? 'Puoi giocare una carta ⚡.' : 'Non è il tuo turno.'}</div>${afkBtn}`;
  }
  const pass = `<button class="btn pass" data-act="pass">Passa il turno<small>${t.actionsLeft === 1 ? 'perdi 1 azione' : `perdi ${t.actionsLeft} azioni`}</small></button>`;

  if (p.role === 'super') {
    return `<div class="action-grid">
      <button class="btn" data-form="inspect">Anti-Corruzione</button>
      <button class="btn" data-act="manipulate">Manipolazione del Mercato</button>
      ${pub.powers ? `<button class="btn tall" data-act="newPrice">Nuovo Prezzo di mercato</button>
      <button class="btn" data-form="torOrso" aria-expanded="${ui.form === 'torOrso'}">TorOrso</button>` : ''}
      ${pass}</div>
      ${ui.form === 'inspect' ? `<div class="subform">${aimSlot('Ispeziona')}
        <button class="btn primary" data-act="inspect" data-needs="target" disabled>Ispeziona la mano</button></div>` : ''}
      ${pub.powers && ui.form === 'torOrso' ? `<div class="subform sides"><span>Il dado sarà…</span>
        <button class="btn small primary" data-act="torOrso" data-side="basso">Basso 1-3</button>
        <button class="btn small primary" data-act="torOrso" data-side="alto">Alto 4-6</button></div>` : ''}`;
  }

  const a = pub.market.active;
  const price = pub.market.price;
  if (priv?.futureLeft) {
    return `<div class="duty"><b>Afferra le monete:</b> per legge ne offri 2 a <b>${esc(pname(priv.futureLeft))}</b> per un Setteh™.</div>`;
  }
  // Le azioni si trovano afferrando monete e 7.
  return `<div class="table-hint"><span class="muted">Afferra le monete o i 7 sul tavolo, oppure una carta.${p.oot ? ' ⚡ già usata in questo giro.' : ''}</span>
    ${pass}</div>`;
}

function renderHand() {
  const hand = priv?.hand || [];
  $('hand').parentElement.style.setProperty('--n', hand.length);
  if (me().role === 'super') return '';
  if (!hand.length) return '<p class="muted">Nessuna carta</p>';
  if (ui.selected && !hand.some(c => c.id === ui.selected)) ui.selected = null;
  return hand.map((c, i) => cardHTML('action', c.key, { i, cls: `clickable ${c.id === ui.selected ? 'selected' : ''}`, id: c.id })).join('');
}

// Perché adesso la carta rapida non si può annunciare.
function quickNote(c) {
  const why = announced() || canAnnounce() ? '' : whyNot({ pub, priv, uid }, c.key);
  return why ? `<div class="muted">${why}</div>` : '';
}
function renderCardDetail() {
  const c = (priv?.hand || []).find(x => x.id === ui.selected);
  if (!c) return '';
  const def = ACTION[c.key];
  const p = me();
  const t = pub.turn;
  const ownTurn = ownTurnNow();
  let body = '';
  let canPlay = false;
  let rapid = false; // carta rapida nel turno di un altro
  if (def.reaction) {
    body = `<div class="muted">${def.reaction === 'dice'
      ? 'Si gioca subito dopo un tiro di dado, dal riquadro della finestra di reazione.'
      : 'Si gioca quando un altro Capitalista gira una Carta Mercato, dal riquadro della finestra di reazione.'}</div>`;
  } else if (def.auto) {
    body = '<div class="muted">Si gioca da sola appena pescata.</div>';
  } else {
    canPlay = canPlayCard(def);
    rapid = def.outOfTurn && t.uid !== uid && pub.status === 'playing';
    if (def.target === 'player' && canPlay) body = aimSlot('Contro');
    if (def.target === 'richest') {
      body = priv.aim?.richest ? `<div>Capitalista con più Setteh™: <b>${esc(pname(priv.aim.richest))}</b></div>` : '<div class="muted">Nessun avversario ha Setteh™ da prendere.</div>';
    }
    if (def.target === 'poorest') {
      body = `<div>Capitalista con meno Setteh™: <b>${priv.aim?.poorest === uid ? 'tu' : esc(pname(priv.aim?.poorest))}</b></div>`;
    }
    if (def.target === 'lawsuit') {
      const opts = ['querela', 'denuncia'].filter(k => p.front[k]);
      body = opts.length
        ? `<label class="field"><span>Annulla</span><select id="cardLawsuit">${opts.map(k => `<option value="${k}">${k === 'querela' ? 'Querela' : 'Denuncia'}</option>`).join('')}</select></label>`
        : '<div class="muted">Non hai Querele o Denunce da annullare.</div>';
    }
  }
  return `<div class="title"><b>${esc(def.name)}</b></div><div>${esc(def.text)}</div>
    ${def.outOfTurn ? '<div class="muted">⚡ Nel tuo turno costa un\'azione; fuori turno puoi giocare una sola carta ⚡ per giro.</div>' : ''}${body}${rapid ? quickNote(c) : ''}${rapid && canPlay ? `<div><b>⚡ Gli altri aspettano te.</b></div>${countdown(pub.pending.deadline, 20000)}` : ''}
    <div class="row">
      ${canPlay ? `<button class="btn primary" data-act="playCard" ${def.target === 'player' ? 'data-needs="target" disabled' : ''}>${rapid ? '⚡ ' : ''}Gioca la carta</button>` : ''}
      ${rapid && !canPlay ? `<button class="btn primary" data-act="quick" ${canAnnounce() ? '' : 'disabled'}>⚡ Gioca fuori turno</button>` : ''}
      ${ownTurn && !def.noDiscard ? `<button class="btn" data-act="discardCard">Scarta (+${coins(discardGain(pub.market.active, p))})</button>` : ''}
      <button class="btn" data-act="readCard">Leggi la carta</button>
      <button class="btn ghost" data-act="deselect">Annulla</button>
    </div>`;
}

// La Cronaca si legge dall'alto in basso: l'ultima riga è in fondo e resta in vista, a meno
// che chi gioca non sia risalito a rileggere quelle vecchie.
let logFollows = true;
let logHeight = 0;
const atEnd = el => el.scrollHeight - el.scrollTop - el.clientHeight < 24;
const logToEnd = () => { const el = $('log'); if (logFollows) el.scrollTop = el.scrollHeight; };
$('log').addEventListener('scroll', e => {
  const el = e.target;
  if (el.clientHeight && el.clientHeight === logHeight) logFollows = atEnd(el);
});
new ResizeObserver(() => {
  if (!logHeight) logFollows = true; // era chiusa: riaprendola si riparte dal fondo
  logHeight = $('log').clientHeight;
  logToEnd();
}).observe($('log'));

// I nomi delle carte nella Cronaca aprono la carta in 3D.
const CARD_BY_NAME = new Map([...ACTION_CARDS.map(c => [esc(c.name), ['action', c.key]]), ...Object.entries(MARKET).map(([k, c]) => [esc(c.name), ['market', k]])]);
const linkCards = text => esc(text).replace(/«([^»]+)»\.?|^(Hai pescato: )((.+)\.)$/g, (all, played, drawn = '', line, own) => {
  const card = CARD_BY_NAME.get(played ?? own);
  return card ? `${drawn}<button type="button" class="card-link" data-act="viewCard" data-kind="${card[0]}" data-key="${card[1]}" title="Vedi la carta">${played ? all : line}</button>` : all;
});

function renderLog() {
  const items = [...(pub.log || []).map(l => ({ ...l, priv: false })), ...(priv?.log || []).map(l => ({ ...l, priv: true }))]
    .sort((a, b) => a.t - b.t);
  const sig = `${items.length}:${items.at(-1)?.t}:${items.at(-1)?.text}`;
  const el = $('log');
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  // Le icone che il motore mette davanti alle righe qui non servono.
  const top = el.scrollTop;
  logFollows = atEnd(el);
  el.innerHTML = items.map(l => {
    const giro = l.text.startsWith('═══');
    const text = giro ? l.text.replaceAll('═', '').trim() : l.text.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '');
    return `<p class="${l.priv ? 'priv' : ''} ${giro ? 'giro' : ''}">${linkCards(text.charAt(0).toUpperCase() + text.slice(1))}</p>`;
  }).join('');
  if (logFollows) logToEnd(); else el.scrollTop = top;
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

const winnerHTML = id => `<div class="winner live mood-win">${liveFigure(id)}</div>`;

let lastAsk = null;
function renderEnd() {
  const el = $('endBanner');
  // prima si vedono Sponge e Krogyn deridere chi ha perso
  const shouting = ['vip1-m', 'vip2-m'].includes(pub.market.keeper) && moods.moodOf(moods.MARKET) === 'crack';
  el.hidden = pub.status !== 'finished' || ui.endClosed || shouting;
  if (el.hidden) return;
  const w = pub.winner;
  patch(el, `${w}:${pub.result}`, () => `${w === uid ? effects.moneyHTML() : ''}<div class="modal-box end"><p class="kicker">Fine della partita</p>
    ${w ? winnerHTML(figureOf(pub, w)) : ''}<h2>${!w ? 'Non vince nessuno' : w === uid ? 'Hai vinto!' : `Vince ${esc(pname(w))}`}</h2><p>${esc(pub.result)}</p>
    <div class="row"><button class="btn" data-act="closeEnd">Guarda il tavolo</button>
    <button class="btn primary" data-act="home">Torna alla home</button></div></div>${w === uid ? effects.moneyHTML(true) : ''}`);
}

// Le note di versione sono testo impaginato a mano: titolo, data, sezioni, voci rientrate ed elenchi con •.
function notesHTML(text) {
  let html = '', date = '', items = null, after = true; // after: la riga prima era vuota
  const close = () => { if (items) html += `<ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`; items = null; };
  text.split(/\r?\n/).forEach((line, n) => {
    const s = line.trim();
    if (!s) { after = true; return; }
    if (s.startsWith('•')) (items ||= []).push(s.slice(1).trim());
    else if (!items && !after && !line.startsWith(' ') && html.endsWith('</h3>')) html = html.replace(/<h3>([^<]*)<\/h3>$/, `<p>$1 ${esc(s)}</p>`); // frase su due righe
    else if (items && !after) items.push(`${items.pop()} ${s}`); // l'elenco continua a capo
    else {
      close();
      if (n === 0) return; // il titolo: la versione si sa già
      if (s.startsWith('📅')) date = esc(s);
      else html += line.startsWith(' ') ? `<h4>${esc(s)}</h4>` : `<h3>${esc(s)}</h3>`;
    }
    after = false;
  });
  close();
  return { date, html };
}

// Le novità sul giornale: prima la versione in uso, poi le precedenti elencate in version/elenco.json.
const readRelease = async file => {
  const res = await fetch(`version/${file}`, { cache: 'no-cache' }).catch(() => null);
  return res?.ok ? res.text() : null;
};
async function readReleases() {
  const now = $('version').textContent;
  let list = [];
  try { list = JSON.parse(await readRelease('elenco.json')) || []; } catch { /* resta solo la versione in uso */ }
  let whole = list.length > 0;
  const chapters = await Promise.all((list.includes(now) ? list.slice(0, list.indexOf(now) + 1).reverse() : [now]).map(async v => {
    const text = await readRelease(v);
    whole &&= !!text;
    const { date, html } = text ? notesHTML(text) : { date: '', html: '<p>Novità non disponibili: controlla la connessione e riprova.</p>' };
    return { name: `Versione ${v}`, note: date.replace('📅', '').trim(), blocks: toBlocks(html) };
  }));
  if (!whole) releases = null; // senza connessione: al prossimo clic si riprova
  return chapters;
}
// Si leggono una volta sola, già dal menù: al clic il giornale è pronto.
let releases = null;
const allReleases = () => (releases ||= readReleases());
let openingNotes = false;
async function openNotes(from, start) {
  if (openingNotes) return; // un secondo clic mentre si caricano
  openingNotes = true;
  const chapters = await allReleases();
  openingNotes = false;
  if (!document.querySelector('.version').disabled) openPaper(chapters, from, start);
}
let warmed = false;
function warmNotes() {
  if (warmed) return;
  warmed = true;
  setTimeout(() => allReleases().then(warmPaper).catch(console.warn), 1200);
}

let modalOnClose = null;
function openModal(html, onClose) {
  $('modalBody').innerHTML = html;
  $('modal').hidden = false;
  $('modalClose').focus({ preventScroll: true });
  $('modal').firstElementChild.scrollTop = 0; // i testi lunghi si leggono dall'inizio
  modalOnClose = onClose;
}
$('modalClose').onclick = () => { $('modal').hidden = true; modalOnClose?.(); modalOnClose = null; };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden) $('modalClose').click(); });

// ------------------------------------------------------------------ eventi

const val = id => $(id)?.value;
const num = id => Number($(id)?.value || 0);

// Azioni fatte con monete o 7: la mano li posa.
const spend = (type, params) => { ui.form = ui.grab = null; return act(type, params); };

const HANDLERS = {
  grab: el => { ui.grab = ui.grab === el.dataset.grab ? null : el.dataset.grab; ui.selected = ui.form = null; },
  buy: () => spend('buy'),
  sell: () => spend('sell'),
  sellPlus: () => spend('sell', { plus: true }),
  pass: () => act('pass'),
  draw: () => act('draw'),
  manipulate: () => { ui.form = null; return act('manipulate'); },
  newPrice: () => { ui.form = null; return act('newPrice'); },
  torOrso: el => { ui.form = null; return act('torOrso', { side: el.dataset.side }); },
  inspect: () => { ui.form = null; return act('inspect', { target: ui.target }); },
  trade: () => {
    return spend('trade', { target: ui.target, dir: val('tradeDir'), price: num('tradePrice'), plus: !!$('tradePlus')?.checked });
  },
  future: () => spend('trade', { target: priv.futureLeft, dir: 'buy', price: 2 }),
  borsa: () => spend('borsa', { bet: num('borsaBet') }),
  respond: el => act('respond', { accept: el.dataset.accept === '1' }),
  windowPass: () => act('windowPass'),
  react: el => act('play', { card: el.dataset.card, delta: Number(el.dataset.delta || 1) }),
  choose: el => act('choose', { option: el.dataset.option }),
  manipConfirm: () => { const pick = ui.manipPick; ui.manipPick = null; return act('choose', { pick }); },
  quick: announce,
  playCard: () => {
    const card = ui.selected;
    ui.selected = null;
    return act('play', { card, target: ui.target ?? undefined, lawsuit: val('cardLawsuit') });
  },
  discardCard: () => { const card = ui.selected; ui.selected = null; return act('discard', { card }); },
  deselect: () => { ui.selected = ui.grab = ui.form = null; render(); },
  skipAfk: () => act('skipAfk'),
  closeEnd: () => { ui.endClosed = true; },
  rules: (el, start) => {
    note('regolamento');
    const [title, ...rest] = $('rulesText').content.children;
    showPages([{ name: title.textContent, blocks: toBlocks(rest.map(e => e.outerHTML).join('')) }], el, start);
  },
  beta: () => openModal(betaHTML()),
  sendMail: () => mailBeta(),
  credits: (el, start) => showCredits(el, start),
  notes: (el, start) => { note('novita'); return openNotes(el, start); },
  home: () => leaveLocal(),
  askQuit: () => {
    if (pub.status === 'finished' || session instanceof TestBench) return leaveLocal();
    const alone = pub.seats.every(u => u === uid || pub.players[u].bot || pub.players[u].left);
    const effect = me().role === 'super' ? 'Il Mercato torna a giocare da solo.'
      : me().bankrupt ? '' : 'Esci dal gioco come in bancarotta: le tue carte si scartano e i tuoi Setteh™ tornano al Mercato.';
    const pause = alone ? '' : session.hostUid === uid ? 'La ospiti tu: finché non rientri si fermano tutti.' : 'Gli altri continuano: se tocca a te, dopo 3 minuti possono saltarti il turno.';
    openModal(`<h2>Esci dalla partita</h2><div class="leave-ways">
      <div><p><b>La riprendi più tardi</b> dal menù, da questo dispositivo${offline ? '' : ' ed entro un mese'}. ${pause}</p><button class="btn primary" data-act="suspend">Sospendi</button></div>
      <div><p><b>La lasci per sempre.</b> ${alone ? 'Con te ci sono solo bot: la partita viene cancellata.' : `${effect} Gli altri continuano e tu non potrai rientrare.`}</p><button class="btn danger" data-act="quit">Lascia la partita</button></div></div>`);
  },
  suspend: () => {
    $('modal').hidden = true;
    if (pub?.status !== 'playing' || session instanceof TestBench) return;
    paused = { code: pub.code };
    store.setItem('setteh.paused', pub.code);
    leaveLocal();
    toast('Partita sospesa: la ritrovi qui, in «Riprendi partita».', true);
  },
  resumePaused: () => {
    $('modal').hidden = true;
    modalOnClose = null;
    return guarded(async () => {
      await checkPaused();
      if (!paused) { render(); throw new Error('Quella partita non c’è più.'); }
      await enter(paused.code);
    });
  },
  quit: async () => {
    $('modal').hidden = true;
    // Senza chi ospita nessuno può registrare l'uscita: si torna comunque alla home.
    if (!session.hostOnline && session.hostUid !== uid) {
      return leaveLocal('Sei uscito, ma chi ospita non è in linea: per gli altri risulti ancora in partita.');
    }
    leaving = true;
    const hosted = session.hostUid === uid;
    if (await guarded(() => session.quit())) {
      if (hosted) store.removeItem('setteh.hosted');
      if (session) leaveLocal();
    }
    leaving = false;
  },
  addBot: () => guarded(() => session.send('addBot', { figure: $('botSelect').value || undefined })),
  kick: el => guarded(async () => session.host?.remove(el.dataset.uid)),
  admin: () => { adminOpen = true; loadChamps(); },
  install: () => { note('installa'); return install(openModal, toast); },
  help: () => { toggleHelp(); if (helping()) { note('aiuto'); award('t20'); } },
  options: () => {
    note('opzioni');
    openModal(`<h2>Opzioni</h2><div class="options">
      <div class="name-pick"><label for="nameInput">Il tuo nome</label>
        <input id="nameInput" maxlength="16" autocomplete="off" spellcheck="false" value="${esc(net.name)}">
        <button class="btn small" data-act="saveName">Salva</button></div>
      <p class="muted name-note">È quello che vedono gli altri. ${offline ? 'Senza rete non si può cambiare.' : `Per accedere usi sempre <b>${esc(net.login)}</b>.`}</p>
      <div class="holds-pick" role="group" aria-label="Mano che tiene le carte"></div>
      <div class="holds-pick deck-pick" role="group" aria-label="Aspetto delle carte"></div>
      <div class="holds-pick slow-pick" role="group" aria-label="Velocità dei bot"></div>
      ${installed() ? '<div id="offlinePick" class="holds-pick offline-pick"></div>' : ''}</div>`);
    paintHolds();
    paintDeck();
    paintSlow();
    paintOffline();
    if (offline) document.querySelectorAll('.name-pick :is(input, button), .options [data-deck][aria-pressed=false]').forEach(b => { b.disabled = true; b.title = 'Serve la rete'; });
  },
  slowBots: el => { setSlow(el.dataset.slow ? el.dataset.slow === '1' : !isSlow()); if (!el.dataset.slow) toast(isSlow() ? 'Bot più lenti: 3 secondi in più a giocata' : 'Bot a velocità normale', true); },
  saveName: () => guarded(changeName),
  tutorial: () => openTutorial(),
  tutorBegin: el => guarded(async () => { const seven = !!el.dataset.seven, powers = seven && await powersOn(); tutorStep(t => t.begin(seven, powers)); award('t3'); }),
  setRule: el => guarded(() => desk().update({ [`settings/${el.dataset.key}`]: !rules[el.dataset.key] }).catch(e => { console.warn(e); throw new Error('Non salvato: prima ripubblica le regole di Firebase.'); })),
  tutorNext: () => tutorStep(t => t.go(t.at + 1)),
  tutorBack: () => tutorStep(t => t.go(t.at - 1)),
  tutorEnd: () => leaveLocal(),
  tutorSolo: () => { leaveLocal(); return create(3); },
  acceptCall: async () => await freeSeat('unirti a un’altra') && guarded(async () => {
    const call = currentCall();
    if (!call) throw new Error('L’invito non è più valido.');
    calls = calls.filter(c => c !== call);
    try { await joinOther(call.code); } catch (e) { refuseCall(net, call).catch(() => {}); throw e; }
    dropCall(net, call).catch(() => {});
    adminOpen = false;
    gallery = null;
    if (!$('modal').hidden) $('modalClose').click();
  }),
  refuseCall: () => {
    const call = currentCall();
    if (!call) return;
    calls = calls.filter(c => c !== call);
    refuseCall(net, call).catch(e => console.warn('Rifiuto non inviato', e));
  },
  uninvite: el => { invites.end(el.dataset.uid); },
  trophies: () => { trophyRoom = true; note('trofei'); },
  trophyPage: el => { trophyTry.tab = el.dataset.tab; },
  trophyTab: el => { trophyGroup = el.dataset.tab; },
  closeTrophies: () => { trophyRoom = false; },
  gallery: () => { gallery = 'action'; note('galleria'); },
  galleryTab: el => { gallery = el.dataset.tab; },
  closeGallery: () => { gallery = null; },
  figure: el => {
    const id = el.dataset.figure;
    if (!pub) return setFigure(id);
    return guarded(async () => { await session.send('figure', { figure: id }); setFigure(id); });
  },
  holds: el => setHolds(el.dataset.holds),
  deck: el => { if (offline) return el.dataset.deck === deck() || toast('Gli altri aspetti si scaricano solo con la rete.'); setDeck(el.dataset.deck); paintOffline(); if (installed()) keepOffline(); },
  browseDeck: el => browseDeck(el.dataset.deck),
  swapDeck: () => { if (offline) return toast('Gli altri aspetti si scaricano solo con la rete.'); swapDeck(); if (installed()) keepOffline(); },
  saveOffline: () => keepOffline(true),
  tryOffline: async () => {
    if (!isAdmin || session) return;
    if (!identity()) { toast('Preparo i file per giocare senza rete…', true); await keepOffline(); }
    if (!identity()) return toast(canSave() ? 'Non sono riuscito a scaricare i file. Riprova.' : 'Questo browser non permette di giocare offline.');
    forgetPlace();
    sessionStorage.setItem(FORCED, '1');
    sessionStorage.setItem('setteh.passaggio', '1');
    location.reload();
  },
  backOnline: () => { forgetPlace(); sessionStorage.removeItem(FORCED); sessionStorage.setItem('setteh.passaggio', '1'); location.reload(); },
  radio: openRadio,
  swapHands: () => { setHolds(holds() === 'destra' ? 'sinistra' : 'destra'); effects.placeHands(); },
  deckInfo: el => el.dataset.kind === 'action' && myDraw() ? act('draw') : toast(el.dataset.kind === 'action' ? 'Peschi da qui alla fine del tuo turno, fino ad avere 3 carte.' : 'Le leggi escono a inizio giro o con le carte che ne girano una.'),
  // La carta scelta si apre in 3D partendo dal ventaglio, e lì ritorna.
  readCard: () => {
    const card = priv.hand.find(c => c.id === ui.selected);
    showCard(cardHTML('action', card.key), ACTION[card.key].name, document.querySelector(`#hand [data-card="${CSS.escape(card.id)}"]`));
  },
  viewCard: el => showCard(el.dataset.kind === 'figure' ? figureCardHTML(el.dataset.key) : el.dataset.kind === 'market' ? lawHTML(el.dataset.key) : cardHTML('action', el.dataset.key), el.dataset.name || el.textContent, el),
  viewBack: el => showCard('', el.getAttribute('aria-label'), el, howTo(el.dataset.kind, el.dataset.reserved)),
  // sugli schermi piccoli si apre un pannello alla volta
  // Dove c'è posto la Cronaca è già aperta e il tasto la chiude; altrimenti si apre sopra il tavolo.
  // Nel Test vale anche per il Banco di prova: Cronaca e Test stanno nello stesso posto, uno alla volta.
  toggleLog: () => {
    const game = $('game').classList;
    if (narrow()) game.toggle('open');
    else game.toggle('log-closed', !game.contains('bench-open') && !game.contains('chat-open') && !game.contains('log-closed'));
    game.remove('bench-open', 'chat-open');
    markTalkers();
    $('log').scrollTop = $('log').scrollHeight;
  },
  toggleChat: () => {
    if (openTalk() && !narrow()) $('chatInput').focus(); // sul telefono la tastiera coprirebbe i messaggi
  },
  talkTo: el => { if (openTalk(el.dataset.uid) && !narrow()) $('chatInput').focus(); },
  toggleBench: () => { $('game').classList.remove('open'); $('game').classList.toggle('bench-open'); },
  test: () => openBench(),
  bench: el => guarded(async () => benchCommand(el.dataset.cmd, el)),
  adminTab: el => { panel.tab = el.dataset.tab; if (panel.tab === 'stats') loadStats(); loadChamps(); },
  beer: () => { play('sevenUp'); openModal(myBeer(esc(net.name))); },
  statsTab: el => { panel.stats.sub = el.dataset.tab; },
  fixError: el => guarded(() => desk().update({ [`errors/${el.dataset.id}`]: null })),
  dropFeedback: el => sure(el, () => desk().update({ [`feedback/${el.dataset.id}`]: null })),
  opinion: () => askOpinion(),
  thumb: el => { thumb = +el.dataset.vote; document.querySelectorAll('.thumbs button').forEach(b => b.setAttribute('aria-pressed', String(b === el))); },
  sendOpinion,
  closeAdmin: () => { adminOpen = false; },
  approve: el => guarded(() => desk().update({ [`approved/${el.dataset.uid}`]: true })),
  block: el => guarded(() => desk().update({ [`blocked/${el.dataset.uid}`]: true })),
  unblock: el => guarded(() => desk().update({ [`blocked/${el.dataset.uid}`]: null })),
  removeUser: el => sure(el, () => {
    const id = el.dataset.uid;
    const mine = [people.users[id]?.name, people.users[id]?.nick].filter(Boolean);
    return desk().update({ [`users/${id}`]: null, [`approved/${id}`]: null, [`blocked/${id}`]: null, [`seen/${id}`]: null }).then(() => { desk().update({ [`feedback/${id}`]: null }).catch(() => {}); for (const node of ['trophies', 'beers', 'found']) desk().update({ [`${node}/${id}`]: null }).catch(() => {}); desk().update(Object.fromEntries(mine.map(n => [`names/${nameKey(n)}`, null]))).catch(() => {}); });
  }),
  closeTable: el => sure(el, () => desk().update({ [`games/${el.dataset.code}`]: null, [`tables/${el.dataset.code}`]: null })),
  signOut: async () => { forgetPlace(); session?.close(); stopOnline?.(); await net.signOut(); forgetTrophies(); forgetFound(); await forgetOffline().catch(console.warn); location.href = location.pathname; },
};

function aimAt(el) {
  const spot = el.closest('#seats .aim, #players .aim');
  if (!spot) return false;
  ui.target = spot.dataset.uid || spot.dataset.who;
  markAims();
  effects.pointAt(spot);
  return true;
}
// Toccare un giocatore a sinistra apre la chat privata con quella persona.
function talkAt(el) {
  const row = !$('game').classList.contains('aiming') && el.closest('#players .prow.talk');
  if (row) HANDLERS.talkTo(row);
  return !!row;
}
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.prow.aim, .prow.talk') && (aimAt(e.target) || talkAt(e.target))) e.preventDefault(); });

document.addEventListener('click', e => {
  const btn = e.target.closest('button[data-act], button[data-form]');
  if (btn && !btn.disabled) {
    if (btn.dataset.form) {
      ui.form = ui.form === btn.dataset.form ? null : btn.dataset.form;
      return render();
    }
    const h = HANDLERS[btn.dataset.act];
    if (btn.dataset.act in WINDOWS) lastWindow = btn.dataset.act;
    if (h) { Promise.resolve(h(btn)).then(() => render()); }
    return;
  }
  if (aimAt(e.target) || talkAt(e.target)) return;
  const card = e.target.closest('.card.clickable[data-card]');
  if (card) {
    const inHand = !!card.closest('#hand'); // prima di ridisegnare: dopo, questa carta non è più nella pagina
    if (inHand) ui.grab = null;
    if (inHand) ui.selected = ui.selected === card.dataset.card ? null : card.dataset.card;
    else if (card.closest('#pendingPanel')) ui.manipPick = card.dataset.card;
    render();
    if (inHand && canAnnounce()) announce().then(() => render()); // un tocco basta: gli altri vengono avvisati
  }
});

document.addEventListener('change', e => { if ('trophies' in (e.target.dataset ?? {})) { trophyTry.sample = e.target.value; render(); } });
document.addEventListener('change', e => { const key = e.target.dataset?.filter; if (key) { panel.stats[key] = e.target.value; render(); } });

const CODE = /^[A-HJ-NP-Z2-9]{5}$/;

// ------------------------------------------------------------------ la partita sospesa: una sola per volta

function forgetPaused() { paused = null; store.removeItem('setteh.paused'); }

// Nel frattempo può essere stata chiusa, o finita: se è finita si rientra per vedere com'è andata.
async function checkPaused() {
  const code = store.getItem('setteh.paused');
  paused = null;
  if (!CODE.test(code || '')) return;
  const saved = JSON.parse(await net.get(`games/${code}/pub`) || 'null');
  const seat = saved?.players[uid];
  if (seat && !seat.left) paused = { code, over: saved.status === 'finished' };
  else if (!saved || seat) forgetPaused(); // di un altro utente dello stesso dispositivo: resta sua
}

// Prima di cominciare o raggiungere un'altra partita: quella sospesa si riprende o si lascia. Dice se si può andare avanti.
async function freeSeat(what) {
  if (!paused) return true;
  await checkPaused().catch(() => {});
  if (!paused || paused.over) { forgetPaused(); return true; }
  const go = await new Promise(resolve => {
    openModal(`<h2>Hai una partita sospesa</h2><p>Se ne può tenere una sola: per ${what} devi lasciarla, e non potrai più riprenderla.</p>
      <div class="row ask"><button class="btn primary" data-act="resumePaused">Riprendi quella</button><button id="dropPaused" class="btn danger">Lasciala</button></div>`, () => resolve(false));
    $('dropPaused').onclick = () => { $('modal').hidden = true; modalOnClose = null; resolve(true); };
  });
  return go && guarded(dropPaused);
}

// Si esce come con «Lascia la partita», senza riaprire il tavolo.
async function dropPaused() {
  const { code } = paused;
  const quiet = new Session(net, code, { onChange() {}, onGone() {}, onError: console.warn });
  const until = async ok => { for (let i = 0; i < 30 && !ok(); i++) await new Promise(r => setTimeout(r, 100)); };
  try {
    await quiet.open();
    await until(() => quiet.pub && (quiet.hostUid === uid ? quiet.host : quiet.hostOnline));
    if (quiet.pub && (quiet.hostUid === uid || quiet.hostOnline)) await quiet.quit(); // senza chi ospita nessuno può registrare l'uscita
    if (store.getItem('setteh.hosted') === code) store.removeItem('setteh.hosted');
  } catch (e) { console.warn('Uscita non registrata', e); } finally { quiet.close(); }
  forgetPaused();
}

const create = async bots => await freeSeat('crearne un’altra') && guarded(async () => {
  const code = await createGame(net, net.name, myFigure(), bots);
  // La partita precedente creata da qui non serve più: non resta nel database.
  const old = store.getItem('setteh.hosted');
  if (old) {
    const left = await net.get(`games/${old}/state`).then(JSON.parse).catch(() => null);
    if (left?.status === 'playing') save(net, left, 'interrotta');
    net.update({ [`games/${old}`]: null, [`tables/${old}`]: null }).catch(() => {});
  }
  store.setItem('setteh.hosted', code);
  await enter(code);
});
$('createBtn').onclick = () => create(0);

// Dalla propria sala, finché si è soli, si passa a quella di un altro: la propria si chiude solo se di là si può entrare.
async function joinOther(code) {
  if (!CODE.test(code)) throw new Error('Il codice non è valido: sono 5 lettere o numeri.');
  if (code === pub?.code) throw new Error('Questo è il codice della tua partita: mandalo a chi vuoi invitare.');
  const other = JSON.parse(await net.get(`games/${code}/pub`) || 'null');
  if (!other) throw new Error('Partita inesistente: controlla il codice.');
  if (other.status !== 'lobby') throw new Error('Quella partita è già iniziata.');
  if (other.seats.length >= 7) throw new Error('Quella partita è al completo.');
  if (session) {
    leaving = true;
    // tutorial, test e partite finite si lasciano e basta
    try { if (!(session instanceof TestBench) && pub?.status === 'lobby') await session.leave(); if (session) leaveLocal(); } finally { leaving = false; }
  }
  await enter(code, { join: true });
  $('codeInput').value = '';
}
$('joinBtn').onclick = () => guarded(() => joinOther($('codeInput').value.trim().toUpperCase()));

$('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
$('startBtn').onclick = () => guarded(async () => {
  const seven = !$('superPick').hidden;
  await session.send('start', { superUid: seven ? $('superSelect').value : null, powers: seven && await powersOn() });
  award('t2'); // conta la partita avviata, non la sala d'attesa aperta
});
$('leaveBtn').onclick = async () => {
  leaving = true;
  const done = await guarded(() => session.leave());
  if (done && session) leaveLocal();
  leaving = false;
};
// Le persone con cui parlare: non i bot né chi ha lasciato la partita.
const listeners = () => pub.seats.filter(u => u !== uid && !pub.players[u].bot && !pub.players[u].left).map(u => ({ uid: u, name: pub.players[u].name }));
$('chatForm').onsubmit = async e => {
  e.preventDefault();
  const input = $('chatInput'), to = recipient(), text = input.value;
  if (!chat || !rules.chat || !text.trim()) return;
  input.value = '';
  try {
    const sent = await chat.send(text, to ? [to] : listeners().map(p => p.uid), !!to);
    if (sent) addMessage(sent, uid, pname);
  } catch (err) {
    input.value ||= text;
    toast(/attimo/.test(err.message) ? err.message : isAdmin ? 'Messaggio non inviato: vanno ripubblicate le regole di Firebase.' : 'Messaggio non inviato. Riprova.');
  }
};
$('inviteBtn').onclick = () => openInvite($('inviteForm').hidden);
document.addEventListener('pointerdown', e => { if (!e.target.closest('.code-row')) openInvite(false); });
$('inviteForm').addEventListener('keydown', e => { if (e.key === 'Escape') { openInvite(false); $('inviteBtn').focus(); } });
$('inviteForm').onsubmit = async e => {
  e.preventDefault();
  if ($('inviteSend').disabled) return;
  $('inviteError').textContent = '';
  $('inviteSend').disabled = true;
  try {
    await invite($('inviteInput').value);
    openInvite(false);
    render();
    flyAway($('inviteBtn'));
  } catch (err) {
    $('inviteError').textContent = err.message;
  } finally {
    $('inviteSend').disabled = false;
  }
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
for (const id of ['stand', 'vault']) $(id).addEventListener('click', () => {
  if (!pub) return;
  const real = !(session instanceof TestBench);
  const who = speak(id === 'vault' ? 'tesoriere' : pub.market.keeper, $(id), real);
  if (real) awardPoke(who);
});

// ------------------------------------------------------------------ avvio

startGates();
startShowcase($('showcase'), ACTION_CARDS.filter(c => c.key !== 'capo'), k => cardHTML('action', k)); // il Capo non si gioca: scatta da solo
paintHolds();
paintDeck();
startSounds();
startRadio();
startPaper($('version').textContent, el => { lastWindow = 'notes'; return HANDLERS.notes(el); });
startMusic();
startHelp(() => (session && pub && priv ? { pub, priv, uid } : null));
const linked = (new URLSearchParams(location.search).get('g') || '').toUpperCase();
if (CODE.test(linked)) {
  $('inviteNote').hidden = false;
  $('inviteNote').textContent = `Ti hanno invitato alla partita ${linked}. Accedi o registrati per giocare.`;
}

// Chi è già in una partita la riprende, chi arriva da un link d'invito entra subito in quella sala.
async function resume() {
  const guest = offline ? '' : linked;
  const code = [guest, store.getItem('setteh.game')].find(c => CODE.test(c || ''));
  const saved = code && await net.get(`games/${code}/pub`);
  const seat = saved && JSON.parse(saved).players[uid];
  if (!(seat && !seat.left && code === store.getItem('setteh.game'))) await checkPaused().then(() => render());
  if (seat && !seat.left) await enter(code);
  else if (!seat && !session && CODE.test(guest) && await freeSeat('unirti a un’altra')) await guarded(() => joinOther(guest));
}

let signingUp = false;
$('switchBtn').onclick = () => {
  signingUp = !signingUp;
  $('loginTitle').textContent = $('loginBtn').textContent = signingUp ? 'Registrati' : 'Accedi';
  $('switchBtn').textContent = signingUp ? 'Hai già un account? Accedi' : 'Non hai un account? Registrati';
  $('confirmField').hidden = $('signupNote').hidden = !signingUp;
  $('passInput').autocomplete = signingUp ? 'new-password' : 'current-password';
  $('loginError').textContent = '';
};

$('loginForm').onsubmit = async e => {
  e.preventDefault();
  if ($('loginBtn').disabled) return;
  const name = $('userInput').value.trim();
  const password = $('passInput').value;
  const problem = !/^[A-Za-z0-9._-]{3,16}$/.test(name) ? ['userInput', 'Username: da 3 a 16 lettere, numeri, punti, trattini o _, senza spazi.']
    : password.length < 6 ? ['passInput', 'Password: almeno 6 caratteri.']
    : signingUp && password !== $('confirmInput').value ? ['confirmInput', 'Le due password non coincidono.'] : null;
  $('loginError').textContent = problem?.[1] ?? '';
  if (problem) return $(problem[0]).focus();
  $('loginBtn').disabled = true;
  try {
    await (signingUp ? net.signUp(name, password) : net.signIn(name, password));
    $('passInput').value = $('confirmInput').value = '';
    await openAccount();
  } catch (err) {
    console.error(err);
    $('loginError').textContent = err.message;
  } finally {
    $('loginBtn').disabled = false;
  }
};

paintInstall();
$('loginBtn').disabled = true;
try {
  const link = goOnline();
  link.catch(() => {}); // l'errore, se c'è, lo mostra la riga qui sotto
  if (identity() && (forced() || (installed() && !await reachable()))) openOffline();
  else {
    net = await link;
    followRule('beta');
    if (net.uid) await openAccount();
    else { if (place?.signingUp) $('switchBtn').click(); place = null; render(); }
  }
  $('loginBtn').disabled = false;
  tellSwitch();
} catch (e) {
  console.error(e);
  show('login');
  $('loginError').textContent = navigator.onLine ? e.message : 'Non c’è rete: collegati a internet e ricarica la pagina.';
}
