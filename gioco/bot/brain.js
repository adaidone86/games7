// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Come decide un bot. Vede solo ciò che vedrebbe una persona al suo posto: la vista pubblica e la propria mano.
// Ogni funzione restituisce le mosse possibili dalla migliore alla peggiore, con i punti espressi in monete.
import { ACTION_BY_KEY, discardGain } from '../motore/cards.js';

const DIE = [1, 2, 3, 4, 5, 6, 7];
const avg = list => list.reduce((a, b) => a + b, 0) / list.length;
const plain = p => p.setteh - p.plus;

export class Brain {
  // memo: ciò che il bot ricorda da una mossa all'altra, cioè i torti subiti e l'ultimo giro in cui ha proposto un affare.
  constructor(uid, character, pub, priv, memo, rand = Math.random) {
    Object.assign(this, { uid, c: character, pub, priv, memo, rand });
    this.me = pub.players[uid];
    this.law = pub.market.active;
    this.price = pub.market.price;
    this.rivals = pub.seats.filter(u => u !== uid && pub.players[u].role === 'cap' && !pub.players[u].bankrupt);
    this.tax = pub.giro >= 6 ? 2 : 1; // quella del prossimo giro
  }

  // Quanto dovrà pagare all'inizio del prossimo giro chi ha `n` Setteh™.
  due(n, p = this.me) {
    const extra = this.law === 'alternativo' ? 2 : 0;
    const taxes = p.front.massetteria ? 1 : p.front.paradiso ? 0 : n * this.tax + extra;
    return this.pub.giro >= 13 ? 2 * (taxes + 1) : taxes; // Assessment: metà delle monete se ne va
  }

  // Quanto vale per lui l'n-esimo Setteh™. Il settimo fa vincere, l'ottavo rovina tutto.
  worth(n) {
    if (n > 7) return -6;
    let v = (3.4 + n * .45) * this.c.sette;
    if (n === 7) v += 14;
    if (this.law === 'affidabile') v += 1;
    if (this.law === 'scandalo') v -= 1;
    if (this.pub.giro >= 12) v += 1.5; // le monete stanno per dimezzarsi
    return v;
  }

  // Quanto è vicino a vincere un rivale.
  danger(u) {
    const p = this.pub.players[u];
    if (p.role !== 'cap') return 0;
    return p.setteh === 7 || p.coins === 77 ? 14 : p.setteh === 6 ? 6 : p.setteh === 5 ? 2.5 : p.coins > 65 && p.coins < 90 ? 3 : 0;
  }
  // Quanto gli fa piacere colpirlo: pericolo, torti subiti, indole.
  spite(u) { return this.danger(u) + Math.min(6, (this.memo.wrongs[u] || 0) * this.c.rancore) * this.c.attacco + this.c.attacco; }

  // Restare con poche monete è un rischio: si finisce a svendere i Setteh™.
  short(coins, n) {
    const need = this.due(n) + 2 * this.c.riserva;
    return coins >= need ? 0 : (need - coins) * 1.1 * this.c.riserva;
  }
  // Punti di una mossa che lo lascia con `coins` monete e `n` Setteh™.
  after(coins, n) {
    const { me } = this;
    let v = coins - me.coins - this.short(coins, n) + this.short(me.coins, me.setteh);
    for (let i = me.setteh + 1; i <= n; i++) v += this.worth(i);
    for (let i = me.setteh; i > n; i--) v -= this.worth(i);
    const hits = (c, k) => c - this.due(k) === 77 && this.pub.giro < 13; // 77 monete esatte, tolte le tasse
    return v + (hits(coins, n) ? 14 : 0) - (hits(me.coins, me.setteh) ? 14 : 0);
  }

  sort(list) {
    return list.map(m => ({ ...m, score: m.score + (this.rand() - .5) * 2 * this.c.umore })).sort((a, b) => b.score - a.score);
  }

  // ---------------------------------------------------------------- il proprio turno
  turn() {
    if (this.me.role === 'super') return this.superTurn();
    if (this.priv.futureLeft) return [{ type: 'trade', params: { target: this.priv.futureLeft, dir: 'buy', price: 2 }, score: 0 }];
    const { me, price, law, c } = this;
    const moves = [{ type: 'pass', score: .2 }];
    const add = (score, type, params = {}) => moves.push({ type, params, score });
    const canBuy = !me.front.querela;
    const canSellPlus = !me.front.denuncia;
    const canSell = canSellPlus && law !== 'crisi';

    if (canBuy && me.coins >= price) add(this.after(me.coins - price, me.setteh + 1), 'buy');
    if (canSell && plain(me) > 0) {
      const gain = law === 'opi' && !this.pub.turn.opiUsed ? 5 : price;
      add(this.after(me.coins + gain, me.setteh - 1) + (me.setteh < 6 ? c.lucro * Math.max(0, gain - 4) * 1.6 : 0), 'sell');
    }
    if (canSellPlus && me.plus > 0 && law !== 'congelamento')
      add(this.after(me.coins + price * 2, me.setteh - 1) + (me.setteh < 6 ? c.lucro * Math.max(0, price - 2) : 0), 'sell', { plus: true });
    this.borsa(add);
    this.deals(add, canBuy, canSell);
    for (const { id, key } of this.priv.hand) {
      const def = ACTION_BY_KEY[key];
      const play = def.reaction || def.auto ? null : this.card(key);
      if (play) add(play.score, 'play', { card: id, ...play.params });
      if (!def.noDiscard) add(discardGain(law, me) - this.keep(key), 'discard', { card: id });
    }
    return this.sort(moves);
  }

  // Carte che conviene tenersi per il turno degli altri, invece di scartarle.
  keep(key) {
    if (key === 'bustarella') return .4 + this.c.furbo;
    if (key === 'merce') return 2.5;
    if (key === 'difesa') return .8;
    return { startup: 1, dividendi: 1, paradiso: .8, capro: .8, takeover: .6 }[key] ?? .3;
  }

  borsa(add) {
    const { me, c } = this;
    if (me.coins < 1) return;
    const spare = Math.max(0, me.coins - this.due(me.setteh));
    const bets = new Set([1, Math.floor(spare * (.15 + .5 * c.azzardo))]);
    const goal = 77 + this.due(me.setteh) - me.coins; // la puntata che, se va bene, porta a 77
    if (goal > 0) bets.add(goal);
    for (const bet of bets) {
      if (bet < 1 || bet > me.coins || (bet > 1 && c.azzardo === 0)) continue;
      const hope = avg(DIE.map(d => this.after(me.coins + (d === 7 ? 7 : d % 2 ? -bet : bet), me.setteh)));
      add(hope - 1.2 + 2.2 * c.azzardo - (1 - c.azzardo) * bet * .12, 'borsa', { bet });
    }
  }

  // Scambi con gli altri: al massimo una proposta per giro, per non tormentare nessuno.
  deals(add, canBuy, canSell) {
    const { me, price, law, c, pub } = this;
    if (law === 'essenziale' && canBuy && me.coins >= 7)
      for (const u of this.rivals) if (plain(pub.players[u]) > 0) add(this.after(me.coins - 4, me.setteh + 1) + this.spite(u) * .7, 'trade', { target: u, dir: 'buy', price: 0 });
    if (this.memo.dealt === pub.giro || this.rand() > c.affari) return;
    if (canBuy && law !== 'statale' && law !== 'essenziale') {
      const unit = Math.min(price - 1, 5);
      const seller = this.rivals.filter(u => plain(pub.players[u]) > 0).sort((a, b) => pub.players[a].coins - pub.players[b].coins)[0];
      if (seller && unit >= 2 && me.coins >= unit) add(this.after(me.coins - unit, me.setteh + 1) * .5 + c.affari, 'trade', { target: seller, dir: 'buy', price: unit });
    }
    if (canSell && plain(me) > 0 && me.setteh < 6) {
      const unit = price + (law === 'sussidi' ? 0 : 1);
      const buyer = this.rivals.filter(u => pub.players[u].coins >= unit + 4 && pub.players[u].setteh < 5).sort((a, b) => pub.players[b].coins - pub.players[a].coins)[0];
      if (buyer) add(this.after(me.coins + unit, me.setteh - 1) * .5 + c.lucro + (law === 'sussidi' ? 2 : 0), 'trade', { target: buyer, dir: 'sell', price: unit });
    }
  }

  // Quanto conviene giocare una carta adesso; null se non si può.
  card(key) {
    const { me, price, c, pub, rivals } = this;
    const { coins, setteh: n } = me;
    const need = k => coins >= k;
    const others = rivals.map(u => pub.players[u]);
    const harm = f => rivals.reduce((sum, u) => sum + f(pub.players[u], u), 0) / Math.max(1, rivals.length);
    const at = (score, params) => ({ score, params });
    switch (key) {
      case 'lobbying': return need(2) ? at(this.after(coins - 2, n) + 1 + c.attacco * .8 - this.mood(this.law)) : null;
      case 'paradiso': return me.front.paradiso ? null : at(me.front.massetteria ? .3 : Math.min(8, n * this.tax) * .9 + .3);
      case 'rebranding': return at(this.after(coins + 2, n) + .3);
      case 'pubblicizzare': return need(1) ? at(this.after(coins - 1 + others.length, n) + c.attacco * .5) : null;
      case 'startup': return need(2) ? at(this.after(coins - 2, n + 1)) : null;
      case 'takeover': {
        const t = this.priv.aim?.richest;
        return need(2) && t ? at(this.after(coins - 2, n + 1) * 3 / 7 + this.after(coins, n + 1) / 7 + this.spite(t) * 4 / 7) : null;
      }
      case 'insider': return at(1.5 - this.mood(this.law) * .5);
      case 'querela': case 'denuncia': {
        const best = this.suit(key);
        return best && need(2) ? at(best.score, { target: best.target }) : null;
      }
      case 'difesa': return me.front.querela || me.front.denuncia ? at(2.2, { lawsuit: me.front.querela ? 'querela' : 'denuncia' }) : null;
      case 'inflazione': return at(this.after(Math.ceil(coins / 2), n) + harm(p => p.coins / 2) * (.5 + c.attacco * .6));
      case 'deflazione': return at(this.after(coins * 2, n) - harm(p => p.coins) * (.5 + c.attacco * .3));
      case 'innovazione': return need(2) && plain(me) > 0 ? at(this.after(coins - 2, n) + 1.2 + c.lucro * (price - 2)) : null;
      case 'inclusivo': return at(this.priv.aim?.poorest === this.uid ? this.after(coins + 3, n + 1) : this.after(coins + 3, n) - 1);
      case 'dividendi': return at(this.after(coins + 2 * plain(me), n));
      case 'bolla': return need(4) && plain(me) > 0 && !me.front.denuncia && this.law !== 'crisi'
        ? at(this.after(coins - 4 + plain(me) * (price + 2), me.plus) + c.lucro * 3) : null;
      case 'cartello': return at(avg(DIE.map(d => {
        const u = this.counted(d);
        const k = u === this.uid ? 0 : Math.min(2, plain(pub.players[u]));
        return k ? this.after(coins, n + k) + this.spite(u) : 0;
      })));
      case 'crack': return at(this.after(coins - plain(me), n) + harm(p => plain(p)) * (.4 + c.attacco) + 1);
      case 'fusione': return at(avg(DIE.map(d => {
        const u = this.counted(d);
        if (u === this.uid) return 0;
        const p = pub.players[u];
        return this.after(Math.floor((coins + p.coins) / 2), Math.floor((plain(me) + plain(p)) / 2) + me.plus) + this.danger(u);
      })));
      case 'capro': return me.front.capro ? null : at(n < 4 ? 1.8 : .6);
      default: return null;
    }
  }

  // Il Capitalista indicato dal dado, contando da sé in senso orario.
  counted(d) {
    const i = this.pub.seats.indexOf(this.uid);
    const ring = [...this.pub.seats.slice(i), ...this.pub.seats.slice(0, i)].filter(u => u === this.uid || this.rivals.includes(u));
    return ring[(d - 1) % ring.length];
  }

  // Contro chi usare Querela o Denuncia.
  suit(key) {
    const targets = this.rivals.filter(u => !this.pub.players[u].front[key]).map(target => {
      const p = this.pub.players[target];
      const close = key === 'querela' ? (p.setteh === 6 ? 6 : p.setteh === 5 ? 2 : 0) : (p.setteh > 7 ? 5 : 0);
      return { target, score: close + Math.min(5, (this.memo.wrongs[target] || 0) * this.c.rancore) * this.c.attacco + this.c.attacco * 1.8 - 1.6 - this.short(this.me.coins - 2, this.me.setteh) };
    });
    return targets.sort((a, b) => b.score - a.score)[0];
  }

  // Quanto gli va bene una legge: positivo se gli conviene.
  mood(law) {
    const { me, c } = this;
    const n = me.setteh;
    switch (law) {
      case 'moda': return n > 3 ? .5 : -.5;
      case 'sopravvalutato': return n < 7 ? .7 : 0;
      case 'crisi': return -c.lucro;
      case 'alternativo': return -1.5;
      case 'etico': return .5;
      case 'monopolio': return n >= 3 ? this.rivals.length : -.8;
      case 'influencer': return this.rivals.every(u => plain(this.pub.players[u]) < plain(me)) ? 3 : -.5;
      case 'opi': return c.lucro;
      case 'culto': case 'liquidazione': return -1.5;
      case 'scoppia': return n >= 2 ? -2.5 : .5;
      case 'scandalo': return -n * .8;
      case 'affidabile': return n * .8;
      case 'liberalizzazione': return 1.2;
      case 'esproprio': return n > 0 ? -5 : 1;
      case 'arte': return n > 0 ? -1 : .3;
      case 'usucapione': return -1;
      case 'austerity': return -1;
      default: return 0;
    }
  }

  // Il S.U.P.e.R. Mercato: sceglie leggi scomode e fruga nelle mani più piene.
  superTurn() {
    const target = [...this.rivals].sort((a, b) => this.danger(b) + this.pub.players[b].handCount * this.rand() - this.danger(a) - this.pub.players[a].handCount * this.rand())[0];
    return this.sort([{ type: 'manipulate', score: this.pub.turn.actionsLeft > 1 ? 3 : .8 },
      // Un prezzo basso regala Setteh™ a poco: vale la pena ritirarlo.
      ...(this.pub.powers ? [{ type: 'newPrice', score: this.price <= 2 ? 2.2 : .4 },
        { type: 'torOrso', params: { side: this.rand() < .5 ? 'basso' : 'alto' }, score: .6 + this.rand() * 1.8 }] : []),
      ...(target ? [{ type: 'inspect', params: { target }, score: 1.5 }] : []), { type: 'pass', score: 0 }]);
  }

  // ---------------------------------------------------------------- nel turno degli altri
  // Fuori turno, a tavolo fermo: Difesa Legale, Querela e Denuncia. Null: aspetta.
  offTurn() {
    const { me, pub } = this;
    if (me.oot || me.role !== 'cap' || me.bankrupt) return null;
    const list = [];
    for (const { id, key } of this.priv.hand) {
      if (key === 'difesa' && (me.front.querela || me.front.denuncia)) list.push({ type: 'play', params: { card: id, ...this.card(key).params }, score: 2 });
      if ((key === 'querela' || key === 'denuncia') && me.coins >= 2) {
        const best = this.suit(key);
        // Contro chi sta giocando adesso ha effetto subito; contro gli altri, nel loro turno.
        if (best) list.push({ type: 'play', params: { card: id, target: best.target }, score: best.score + (best.target === pub.turn.uid ? .5 : 0) });
      }
    }
    return this.sort(list).filter(m => m.score > 1.2)[0] ?? null;
  }

  // ---------------------------------------------------------------- risposte
  respond(t) {
    const { me } = this;
    const k = t.plus ? 2 : 1;
    const other = t.from;
    let gain; // quanto ci guadagna accettando
    if (t.dir === 'buy') gain = this.after(me.coins + t.unit + (this.law === 'sussidi' ? 3 : 0), me.setteh - 1) - (k - 1) * this.price;
    else gain = me.coins >= t.unit ? this.after(me.coins - t.unit, me.setteh + 1) + (k - 1) * this.price * .5 : -99;
    if (t.dir === 'buy') { // con quel Setteh™ l'altro si avvicina alla vittoria
      const theirs = this.pub.players[other].setteh;
      if (theirs === 6) gain -= 30;
      else if (theirs === 5) gain -= 4;
    }
    if (t.future) gain += 3; // rifiutare costa 3 monete
    gain -= Math.min(4, (this.memo.wrongs[other] || 0) * this.c.rancore * .6);
    gain += (this.rand() - .5) * this.c.umore + (this.c.affari - .3);
    return { type: 'respond', params: { accept: gain > .3 } };
  }

  react(w) {
    const pass = { type: 'windowPass', params: {} };
    const card = this.priv.react[0];
    if (!card) return pass;
    if (w.kind === 'flip') return { type: 'play', params: { card } };
    const { value } = this.pub.dice;
    const now = this.outcome(value);
    const [delta, gain] = [1, -1].filter(d => value + d >= 1 && value + d <= 7).map(d => [d, this.outcome(value + d) - now]).sort((a, b) => b[1] - a[1])[0];
    return gain > 4.2 - 2.4 * this.c.furbo ? { type: 'play', params: { card, delta } } : pass;
  }

  // Quanto gli conviene che il dado mostri `v`.
  outcome(v) {
    const { purpose, by } = this.pub.dice;
    const mine = by === this.uid;
    const even = v % 2 === 0;
    const { me, c } = this;
    if (purpose === 'Prezzo di mercato') return me.setteh === 6 && me.coins < 9 ? -v * 2 : (c.lucro > .6 && me.setteh > 2 ? v : -v * .7);
    if (purpose.startsWith('Prezzo Bene')) return mine ? -v : v * .5;
    // Contro gli altri si muove solo se sono pericolosi o se ce l'ha con loro.
    const side = mine ? 1 : -Math.min(1, this.spite(by) / 5);
    if (purpose.startsWith('TorOrso')) return v === 7 ? (plain(me) ? -5 : 0) : (v <= 3) === purpose.endsWith('basso') ? (me.coins ? -1 : -4) : 2;
    if (purpose === 'Borsa') {
      const bet = Number(this.pub.log.findLast(l => l.text.includes('gioca in Borsa'))?.text.match(/(\d+) monet[ae]\.$/)?.[1] ?? 3);
      return side * (v === 7 ? 7 : even ? bet : -bet);
    }
    if (purpose.startsWith('Take-over')) return (v === 7 ? 7 : even ? 5 : 0) * (!mine && this.priv.aim && this.pub.players[this.uid].setteh >= Math.max(...this.rivals.map(u => this.pub.players[u].setteh)) ? -1 : side);
    if (purpose === 'Difesa Legale') return side * (v === 7 ? 7 : v > 3 ? 4 : -2);
    if (purpose.startsWith('Test di fede')) return side * (v <= 3 ? 4 : v === 7 ? 7 : 1);
    if (purpose === 'Esproprio' && mine) return -v;
    if (purpose === 'Liquidazione Forzata' && mine) return -v;
    if (purpose === 'Cartello del 7' && mine) { const u = this.counted(v); return u === this.uid ? 0 : Math.min(2, plain(this.pub.players[u])) * 5; }
    return 0;
  }

  choose(kind) {
    const cards = this.priv.reveal?.cards ?? [];
    if (kind === 'austerity') return { type: 'choose', params: { option: this.me.coins >= 2 + this.due(this.me.setteh) ? 'pay' : 'skip' } };
    if (kind === 'capro') { // conviene sacrificare i Setteh™ o venderne solo qualcuno?
      const { me, pub: { pending: { sale } } } = this;
      const sell = this.after(sale.left, me.setteh - sale.normal - sale.plus);
      return { type: 'choose', params: { option: sale.enough && sell > this.after(4, me.plus) ? 'sell' : 'capro' } };
    }
    if (kind === 'insider') return { type: 'choose', params: { option: this.mood(cards[0]?.key) > this.mood(this.law) + .8 ? 'play' : 'bottom' } };
    const nasty = { scandalo: 5, esproprio: 6, scoppia: 5, alternativo: 4, usucapione: 4, liquidazione: 3, austerity: 3, crisi: 2, statale: 1, affidabile: -3, liberalizzazione: -2 };
    const pick = cards.filter(c => c.key !== 'massetteria').sort((a, b) => (nasty[b.key] ?? 1) - (nasty[a.key] ?? 1))[0];
    return { type: 'choose', params: { pick: pick.id } };
  }
}
