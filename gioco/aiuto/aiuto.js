// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// L'Aiuto: acceso, spiega ciò che si indica e suggerisce cosa si può fare adesso.
// Con il mouse basta passare sopra. Con il dito il primo tocco spiega e il secondo fa la mossa.
import { TOPICS, suggest, whyNot } from './testi.js';

const $ = id => document.getElementById(id);
const KEY = 'setteh.help';
let context = () => null; // { pub, priv, uid } della partita aperta
let on = false;
let shown = null; // l'elemento che si sta spiegando
let touch = false;
try { on = localStorage.getItem(KEY) === '1'; } catch { /* senza memoria parte spento */ }

function topicFor(node) {
  if (!node?.closest?.('#game') || node.closest('#coach, #benchPanel, .rotate, #endBanner')) return null;
  for (const [selector, title, text] of TOPICS) {
    const el = node.closest(selector);
    // #stand non ha una misura sua: si inquadra la bancarella che contiene
    if (el) return { el: el.id === 'stand' ? el.querySelector('.stall') ?? el : el, title, text };
  }
  return null;
}

// Gli avversari non ricevono il puntatore (sopra c'è la zona della legge): si cercano per posizione.
function under(x, y) {
  const node = document.elementFromPoint(x, y);
  if (!node?.matches('#marketCard, #seats, .col-main, .board')) return node;
  return [...document.querySelectorAll('#seats .seat[data-uid]')].find(s => {
    const r = s.getBoundingClientRect();
    return x > r.left && x < r.right && y > r.top && y < r.bottom;
  }) ?? node;
}

function hideTip() {
  shown = null;
  $('helpTip').hidden = true;
  document.querySelector('.explained')?.classList.remove('explained');
}

function explain(topic) {
  const c = context();
  if (!c) return hideTip();
  const { el, title, text } = topic;
  document.querySelector('.explained')?.classList.remove('explained');
  shown = el;
  el.classList.add('explained');
  const tip = $('helpTip');
  tip.hidden = false;
  tip.querySelector('b').textContent = typeof title === 'function' ? title(c, el) : title;
  tip.querySelector('p').innerHTML = text(c, el) + (touch && el.matches('button, .aim, .card') && !el.disabled ? ' <i>Tocca di nuovo per usarlo.</i>' : '');
  // Sotto o sopra l'elemento, dove c'è posto; di lato se è alto.
  const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, gap = 12;
  const sides = [[r.right + gap, r.top], [r.left - w - gap, r.top]];
  const beside = ([x]) => x >= 4 && x + w <= innerWidth - 4;
  const fits = (el.matches('.prow') && sides.find(beside)) || [[r.left + (r.width - w) / 2, r.top - h - gap], [r.left + (r.width - w) / 2, r.bottom + gap]]
    .find(([, y]) => y >= 4 && y + h <= innerHeight - 4) || sides.find(beside) || [innerWidth - w - 8, 8];
  tip.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, fits[0]))}px`;
  tip.style.top = `${Math.min(innerHeight - h - 8, Math.max(8, fits[1]))}px`;
}

const active = () => on && !$('game').hidden && !$('game').classList.contains('tutoring') && $('modal').hidden && !document.querySelector('.card-view');

function point(node) {
  if (!active()) return;
  const topic = topicFor(node);
  if (!topic) return shown && hideTip();
  if (topic.el !== shown) explain(topic);
}

export const helping = () => on;
export function toggleHelp() {
  on = !on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* vale per questa visita */ }
  hideTip();
  $('helpNow').dataset.text = '';
}

let timer = 0;
// Chiamata a ogni disegno del tavolo.
export function refreshHelp() {
  const c = on && context();
  const game = $('game');
  const show = !!c && !game.classList.contains('tutoring');
  game.classList.toggle('helping', show);
  document.querySelector('.help-toggle').setAttribute('aria-pressed', on);
  const bar = $('helpNow');
  if (!show) { bar.hidden = true; return hideTip(); }
  const text = suggest(c);
  bar.hidden = !text;
  if (bar.dataset.text !== text) {
    bar.dataset.text = text;
    bar.innerHTML = `<span>${text}</span>`;
    // Dove non c'è posto in alto il suggerimento compare sul tavolo e dopo un po' si toglie.
    bar.classList.remove('gone');
    clearTimeout(timer);
    timer = setTimeout(() => bar.classList.add('gone'), 7000);
  }
  // Ciò che si può usare adesso è evidenziato.
  const free = c.pub.turn.uid === c.uid && !c.pub.pending && c.pub.turn.actionsLeft > 0 && c.pub.status === 'playing';
  document.querySelectorAll('.loot-item').forEach(el => el.classList.toggle('usable', free && c.pub.players[c.uid][el.dataset.grab] > 0));
  document.querySelectorAll('#hand .card').forEach(el => el.classList.toggle('usable', c.pub.status === 'playing' && !whyNot(c, el.dataset.key)));
  if (shown?.matches('.stall') && !shown.isConnected) explain(topicFor($('stand')));
  // Il tavolo è stato ridisegnato: la spiegazione segue l'elemento, o sparisce con lui.
  if (shown && !(shown.isConnected && shown.offsetWidth)) hideTip();
}

export function startHelp(getContext) {
  context = getContext;
  addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; }, true);
  addEventListener('pointermove', e => { if (on && e.pointerType === 'mouse') { touch = false; point(under(e.clientX, e.clientY)); } });
  document.addEventListener('focusin', e => { if (on && !touch && e.target.matches(':focus-visible')) point(e.target); });
  // Con il dito: il primo tocco spiega, senza fare la mossa.
  addEventListener('click', e => {
    if (!touch || !active()) return;
    const topic = topicFor(under(e.clientX, e.clientY));
    if (!topic) return hideTip();
    if (topic.el === shown || topic.el.matches('.help-toggle, .log-toggle')) return hideTip();
    e.preventDefault();
    e.stopImmediatePropagation();
    explain(topic);
  }, true);
  // Sul telefono i pulsanti spenti non ricevono il tocco: si spiega comunque perché non si può.
  addEventListener('pointerup', e => {
    const node = touch && active() && document.elementFromPoint(e.clientX, e.clientY)?.closest('button:disabled');
    const topic = node && topicFor(node);
    if (topic) explain(topic);
  }, true);
}
