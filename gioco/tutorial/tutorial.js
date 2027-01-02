// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Il tutorial: una partita guidata che vive nel browser, con le regole e il tavolo veri.
// Nasce dal banco di prova, quindi non scrive nulla nel database. I passi sono in steps.js.
import * as E from '../motore/engine.js';
import { TestBench } from '../admin/testbench.js';
import { note } from '../admin/usage.js';
import { stepsFor } from './steps.js';

const { tools } = E;
const ME = 'T1';
const RIVALS = ['cambiale-f', 'bonus-m', 'rendita-f', 'startup-m', 'dividendo-f', 'plusvalenza-m'];
// Senza Bustarelle: nessuno risponde ai dadi di chi sta imparando.
const HANDS = [['rebranding', 'dividendi', 'lobbying'], ['dividendi', 'startup', 'inclusivo'], ['pubblicizzare', 'lobbying', 'startup']];

export class Tutorial extends TestBench {
  constructor(name, options) {
    super(name, options);
    this.at = -1; // -1 = si sceglie quanti si è
    this.steps = [];
    this.saved = [];
  }

  get step() { return this.steps[this.at]; }
  get isDone() { return !this.step?.done || this.step.done(this); }

  // Il tavolo da spiegare: in tre più te, oppure in sette con un rivale che fa il Mercato.
  build() {
    const total = this.seven ? 7 : 4;
    return E.withCtx(this.ctx, () => {
      const s = E.createGame(ME, this.playerName, 'TUTORIAL', this.figure);
      for (let i = 2; i <= total; i++) E.apply(s, `T${i}`, 'join', { name: i === 7 ? 'Il Mercato' : `Rivale ${i - 1}`, figure: RIVALS[i - 2] });
      E.apply(s, ME, 'start', { superUid: this.seven ? 'T7' : null, powers: this.powers });
      const caps = s.seats.filter(u => u !== s.superUid);
      for (const u of caps) { // le carte pescate a caso tornano nel mazzo
        s.actionDeck.unshift(...s.players[u].hand.splice(0));
        s.priv[u] = { log: [], reveal: null };
      }
      s.actionDeck.unshift(...s.actionDiscard.splice(0));
      caps.forEach((u, i) => {
        Object.assign(s.players[u], { coins: [14, 9, 17, 12, 8, 11][i], setteh: [1, 3, 2, 4, 2, 1][i], plus: 0, front: tools.emptyFront(), frontCards: {}, bankrupt: false, oot: false });
        for (const k of u === ME ? ['bustarella', 'querela', 'rebranding'] : HANDS[(i - 1) % 3]) s.players[u].hand.push(this.take(s, k));
      });
      // Le prossime da pescare, l'ultima per prima: niente che si giochi da solo o apra altre finestre.
      for (const k of ['dividendi', 'paradiso', 'rebranding', 'innovazione', 'takeover', 'inclusivo']) s.actionDeck.push(this.take(s, k));
      s.market.deck.unshift(s.market.active);
      Object.assign(s.market, { active: this.take(s, 'affidabile'), basePrice: 3, specBonus: 0, tesoro: 4 });
      s.order = [s.superUid || 'market', ...caps];
      Object.assign(s, { giro: 3, queue: [], pending: null, dice: null, log: [{ t: this.now(), text: 'Benvenuto al tavolo del tutorial.' }] });
      this.turnTo(s, ME);
      return s;
    });
  }

  begin(seven, powers = false) {
    this.seven = seven;
    this.powers = powers;
    this.die = 0;
    this.steps = stepsFor(seven, powers);
    this.saved = [];
    this.far = -1; // il passo più avanti raggiunto
    this.skipped = false; // basta un «Salta» per non avere il trofeo
    this.reset();
    this.go(0);
  }

  // Ogni passo ricorda com'era il tavolo al suo inizio: tornando indietro si riparte da lì.
  go(i) {
    if (i < 0) { this.at = -1; this.uid = ME; return; }
    const forward = i > this.at;
    if (i > this.far) { this.far = i; const n = stepsFor(this.seven).indexOf(this.steps[i]); if (n >= 0) note(`tut${this.seven ? 7 : 6}_${n + 1}`); } // stessi numeri con o senza i nuovi poteri
    this.at = i;
    const old = !forward && this.saved[i];
    if (old) Object.assign(this, { s: old.s, uid: old.uid, die: old.die });
    else {
      const p = this.step;
      if (forward && this.saved[i - 1] && !this.reached(i - 1)) this.skip(i - 1);
      this.uid = p.asSuper ? 'T7' : ME;
      if (p.round) {
        this.die = 5;
        this.change(s => { s.pending = null; s.queue = [{ op: 'giroStart' }]; tools.run(s);
          // Il dado del prezzo qui si guarda soltanto: nessuno risponde con una Bustarella.
          while (s.pending?.type === 'window') E.apply(s, s.pending.eligible.find(u => !s.pending.passed.includes(u)), 'windowPass', {}, this.ctx);
        });
        this.die = 0;
      }
      if (p.prep) this.change(s => p.prep(s, this));
      this.saved[i] = { s: this.s, uid: this.uid, die: this.die };
    }
    const me = this.s.players[this.uid];
    this.start = { coins: me.coins, setteh: me.setteh };
  }

  snapshot() { return { ...super.snapshot(), ...Object.fromEntries(['seven', 'powers', 'at', 'far', 'skipped', 'saved', 'start'].map(k => [k, this[k]])) }; }
  restore(saved) {
    super.restore(saved);
    if (this.at >= 0) this.steps = stepsFor(this.seven, this.powers);
  }

  reached(i) { return !this.steps[i].done || this.steps[i].done(this); }

  // Passo saltato a metà: si riparte dal tavolo pulito, senza azioni in sospeso.
  skip(i) { this.s = this.saved[i].s; this.die = 0; this.skipped = true; }

  async send(type, params = {}) {
    const p = this.step;
    if (type !== 'dismissReveal') {
      if (!p?.allow) throw new E.GameError('Adesso guarda e leggi: premi Avanti per continuare.');
      if (p.done(this)) throw new E.GameError('Questo passo è riuscito: premi Avanti.');
      const card = params.card && this.s.cards[params.card];
      if (!p.allow.includes(type) || (p.cards && card && !p.cards.includes(card))) throw new E.GameError('Una cosa alla volta: segui il riquadro del tutorial.');
    }
    return super.send(type, params);
  }
}

// ------------------------------------------------------------------ il riquadro che spiega

export function coachHTML(t) {
  if (t.at < 0) {
    return `<h2>Tutorial</h2><p>Ti spiego il tavolo e le mosse, una alla volta. In quanti giocate?</p>
      <div class="coach-pick"><button class="btn primary" data-act="tutorBegin" data-seven="">Da 2 a 6 giocatori<small>Il Mercato gioca da solo</small></button>
      <button class="btn primary" data-act="tutorBegin" data-seven="1">In 7 giocatori<small>Uno di voi fa il Mercato</small></button></div>
      <div class="coach-nav"><button class="btn small ghost" data-act="tutorEnd">Torna alla home</button></div>`;
  }
  const p = t.step;
  const done = !!p.done && t.isDone;
  const nav = p.end
    ? '<button class="btn small" data-act="tutorBack">Indietro</button><button class="btn small" data-act="tutorEnd">Home</button><button class="btn small primary" data-act="tutorSolo">Gioca contro i bot</button>'
    : `<button class="btn small" data-act="tutorBack">Indietro</button><button class="btn small ${t.isDone ? 'primary' : 'ghost'}" data-act="tutorNext">${t.isDone ? 'Avanti' : 'Salta'}</button>`;
  return `<small class="coach-count">Passo ${t.at + 1} di ${t.steps.length}</small><h2>${p.title}</h2>
    <p>${done ? `<b class="ok">✓</b> ${p.after}` : p.now?.(t) || p.text}</p><div class="coach-nav">${nav}</div>`;
}

const visible = el => el && !el.closest('[hidden]') && el.offsetWidth > 8 && el.offsetHeight > 8;
const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

// Mette il riquadro dove copre meno ciò che sta indicando, e cerchia l'elemento.
export function placeCoach(box, ring, t) {
  const p = t.step;
  const target = (p?.at || []).map(q => document.querySelector(q)).find(visible);
  const W = innerWidth, H = innerHeight, w = box.offsetWidth, h = box.offsetHeight, gap = 14;
  const r = target?.getBoundingClientRect();
  ring.hidden = !r;
  if (r) {
    Object.assign(ring.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
    ring.classList.toggle('dim', !p.allow);
  }
  // Nei passi da fare resta libero ciò che serve toccare, poi per quanto si può il resto del tavolo.
  const rects = (list, weight) => list.map(q => document.querySelector(q)).filter(visible).map(e => [e.getBoundingClientRect(), weight]);
  const keep = p?.allow ? [...rects(['#cardDetail', '#pendingPanel', '#actionPanel', '.actions .subform', '#players'], 6), ...rects(['#loot', '#hand', '#piles', '#seats'], 1)] : [];
  // Si provano tutte le posizioni: vince quella che copre meno, e a parità la più vicina.
  const cx = r ? (r.left + r.right) / 2 : W / 2, cy = r ? (r.top + r.bottom) / 2 : H / 2;
  const near = r && { left: r.left - gap, top: r.top - gap, right: r.right + gap, bottom: r.bottom + gap };
  const range = max => Array.from({ length: 41 }, (_, i) => 8 + Math.max(0, max - 16) * i / 40);
  let best = null;
  for (const left of range(W - w)) {
    for (const top of range(H - h)) {
      const at = { left, top, right: left + w, bottom: top + h };
      const cost = (r ? overlap(at, near) * 4 : 0) + keep.reduce((n, [k, weight]) => n + overlap(at, k) * weight, 0) + Math.hypot(left + w / 2 - cx, top + h / 2 - cy);
      if (!best || cost < best.cost) best = { cost, left, top };
    }
  }
  box.style.left = `${best.left}px`;
  box.style.top = `${best.top}px`;
}
