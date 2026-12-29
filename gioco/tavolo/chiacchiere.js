// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// La chat al tavolo: quella di tutti si apre dal pulsante in alto, quella privata toccando il riquadro di un giocatore
// a sinistra. Sono separate, e chi parla ha un fumetto sopra la testa.
import { play } from '../suoni/suoni.js';

const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KEPT = 200; // messaggi sullo schermo
const ALL = ''; // la chat di tutti; le private hanno per nome lo uid dell'altra persona
let list = [];
let view = ALL;
let unread = {};
let drafts = {}; // quello che si stava scrivendo resta nella sua chat: un segreto non finisce mai in quella di tutti
let people = [];

const isOpen = () => $('game').classList.contains('chat-open');
export const recipient = () => view;

export function clearChat() {
  list = [];
  people = [];
  unread = {};
  drafts = {};
  view = ALL;
  $('chatInput').value = '';
  delete $('chatPanel').dataset.sig;
  document.querySelectorAll('.chat-bubble').forEach(b => b.remove());
  $('game').classList.remove('chat-open');
}

export function addMessage(m, uid, name) {
  const own = m.from === uid;
  const room = !m.priv ? ALL : own ? m.to : m.from;
  list.push({ ...m, room, own, name: name(m.from) });
  list = list.slice(-KEPT);
  if (!own) {
    if (!isOpen() || view !== room) unread[room] = (unread[room] || 0) + 1;
    play('flick');
    balloon(m, name(m.from));
  }
  paint();
}

// Apre la chat scelta; se è già aperta la chiude. Dice se ora è aperta.
export function openTalk(room = ALL) {
  const game = $('game').classList;
  if (isOpen() && view === room) { game.remove('chat-open'); paint(); return false; }
  if (view !== room) {
    drafts[view] = $('chatInput').value;
    $('chatInput').value = drafts[room] || '';
    view = room;
  }
  game.remove('open');
  game.add('chat-open');
  document.querySelectorAll('.chat-bubble').forEach(b => b.remove()); // il messaggio ora si legge nella chat
  paint();
  return true;
}

const count = n => (n > 9 ? '9+' : n || '');

function paint() {
  if (isOpen()) delete unread[view];
  const who = view === ALL ? null : people.find(p => p.uid === view);
  const box = $('chatLog');
  box.innerHTML = list.filter(m => m.room === view).map(m => `<p class="${m.own ? 'own' : ''}">${m.own ? '<b>Tu</b>'
    : view === ALL ? `<button type="button" class="link" data-act="talkTo" data-uid="${esc(m.from)}" title="Scrivi in privato">${esc(m.name)}</button>` : `<b>${esc(m.name)}</b>`}<span>${esc(m.text)}</span></p>`).join('')
    || `<p class="muted">${view === ALL ? 'Ancora nessun messaggio. Per scrivere in privato tocca un giocatore a sinistra.' : 'Ancora nessun messaggio. Qui leggete solo voi due.'}</p>`;
  box.scrollTop = box.scrollHeight;
  $('chatPanel').classList.toggle('secret', view !== ALL);
  $('chatTitle').textContent = view === ALL ? 'Chat di tutti' : who?.name ?? 'Chat privata';
  $('chatNote').textContent = view === ALL ? 'Non viene salvata' : 'In privato, non viene salvata';
  const shut = view !== ALL && (!who ? 'Non è più al tavolo' : !who.online && 'Non è in linea');
  $('chatInput').disabled = $('chatSend').disabled = !!shut;
  $('chatInput').placeholder = shut || 'Scrivi…';
  const toggle = document.querySelector('.chat-toggle');
  toggle.dataset.unread = count(unread[ALL]);
  toggle.classList.toggle('on', isOpen() && view === ALL);
  toggle.setAttribute('aria-label', unread[ALL] ? `Chat di tutti, ${unread[ALL]} da leggere` : 'Chat di tutti');
  markTalkers();
}

// Con chi si può parlare: le persone ancora al tavolo, non i bot. Chi non è collegato non riceve messaggi.
export function paintChat(others, online) {
  people = others.map(p => ({ ...p, online: !!online[p.uid] }));
  const toggle = document.querySelector('.chat-toggle');
  if (toggle.hidden !== !people.length) toggle.hidden = !people.length;
  if (!people.length) { $('game').classList.remove('chat-open'); return markTalkers(); }
  const sig = JSON.stringify(people);
  if ($('chatPanel').dataset.sig === sig) return markTalkers();
  $('chatPanel').dataset.sig = sig;
  paint();
}

// I riquadri a sinistra che aprono una chat. Mentre si sceglie il bersaglio di una carta servono a quello.
export function markTalkers() {
  const aiming = $('game').classList.contains('aiming');
  for (const row of document.querySelectorAll('#players .prow')) {
    const who = people.find(p => p.uid === row.dataset.uid);
    row.classList.toggle('talk', !!who);
    row.classList.toggle('talking-to', !!who && isOpen() && view === who.uid);
    if (!who) continue;
    const n = count(unread[who.uid]);
    if (row.dataset.unread !== String(n)) row.dataset.unread = n;
    if (aiming) continue;
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.title = `Scrivi in privato a ${who.name}`;
  }
}

function balloon(m, who) {
  if (isOpen() && getComputedStyle($('chatPanel')).position === 'absolute') return; // sul telefono coprirebbe la chat stessa
  const find = box => [...document.querySelectorAll(`${box} [data-uid]`)].find(s => s.dataset.uid === m.from);
  const row = find('#players');
  // Un riquadro aperto sul tavolo può avere pulsanti a tempo: allora si parla dalla colonna di sinistra.
  const busy = [$('pendingPanel'), $('cardDetail')].some(p => p.offsetHeight > 10);
  const seat = busy ? row : find('#seats') ?? row;
  const r = seat?.getBoundingClientRect();
  if (!r?.width) return;
  document.querySelectorAll('.chat-bubble').forEach(b => b.dataset.from === m.from && b.remove());
  const b = Object.assign(document.createElement('p'), { className: `chat-bubble ${m.priv ? 'priv' : ''}` });
  b.dataset.from = m.from;
  b.setAttribute('aria-hidden', 'true');
  const label = [seat === row && who, m.priv && 'in privato'].filter(Boolean).join(' · '); // nella colonna il fumetto copre il nome
  b.innerHTML = `${label && `<small>${esc(label)}</small>`}<span></span>`;
  b.lastChild.textContent = m.text;
  $('game').append(b);
  if (seat === row) {
    b.classList.add('in-row');
    b.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;min-height:${r.height}px`;
    return void setTimeout(() => b.remove(), 2600 + m.text.length * 55);
  }
  // Sopra la testa, senza uscire dallo schermo: la punta (--tip) resta su chi parla.
  const x = r.left + r.width / 2, half = b.offsetWidth / 2;
  const left = Math.max(8, Math.min(x - half, innerWidth - 2 * half - 8));
  const top = Math.max(6, r.top + r.height * .1 - b.offsetHeight);
  b.style.cssText = `left:${left}px;top:${top}px;--tip:${x - left}px`;
  setTimeout(() => b.remove(), 2600 + m.text.length * 55);
}
