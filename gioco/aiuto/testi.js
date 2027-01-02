// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Cosa dice l'Aiuto. Solo testi e conti, senza toccare la pagina: per cambiare una spiegazione basta ritoccarla qui.
// c = { pub, priv, uid } come li vede chi gioca, quindi l'Aiuto non sa nulla che il giocatore non possa vedere.
import { ACTION_CARDS, MARKET_BY_KEY, discardGain } from '../motore/cards.js';

const CARD = Object.fromEntries(ACTION_CARDS.map(d => [d.key, d]));
const mon = n => (n === 1 ? '1 moneta' : `${n} monete`);
const name = (c, u) => c.pub.players[u]?.name ?? 'il Mercato';
const me = c => c.pub.players[c.uid];
const myTurn = c => c.pub.turn.uid === c.uid && !c.pub.pending && c.pub.turn.actionsLeft > 0;
const TAX = 7; // dal settimo giro le tasse raddoppiano
const ASSESSMENT = 14;

// Le tasse del prossimo giro, con le regole di base.
export const taxesDue = c => me(c).setteh * (c.pub.giro + 1 >= TAX ? 2 : 1);

// Perché adesso una carta non si può giocare; stringa vuota se si può.
export function whyNot(c, key) {
  const d = CARD[key], p = me(c), { pub } = c;
  if (d.reaction === 'dice') return 'Si usa subito dopo un tiro di dado: quando si può, compare il riquadro con +1 e −1.';
  if (d.reaction) return 'Si usa quando un altro Capitalista gira una Carta Mercato: compare il riquadro da solo.';
  const mine = pub.pending?.type === 'quick' && pub.pending.uid === c.uid; // l'ha annunciata: ora la gioca
  if (pub.pending && !mine) return 'Aspetta che si chiuda l\'azione in corso.';
  if (pub.turn.uid !== c.uid) {
    if (!d.outOfTurn) return 'Si gioca solo nel tuo turno.';
    if (p.oot) return 'Hai già usato una carta ⚡ fuori turno in questo giro.';
  } else if (pub.turn.actionsLeft < 1) return 'Hai finito le azioni di questo turno.';
  else if (c.priv?.futureLeft) return 'Prima devi fare l\'offerta obbligatoria per legge.';
  if (key === 'difesa' && !p.front.querela && !p.front.denuncia) return 'Serve solo se hai davanti una Querela o una Denuncia.';
  if (key === 'innovazione' && p.setteh - p.plus < 1) return 'Ti serve un Setteh™ da trasformare.';
  const cost = Number(d.text.match(/^Paga (\d+) monet/)?.[1] ?? 0);
  if (p.coins < cost) return `Ti servono ${mon(cost)}, ne hai ${p.coins}.`;
  return '';
}

const CHOICES = {
  austerity: 'Scegli: <b>paghi 1 moneta</b> e tieni tutte le azioni, oppure <b>rinunci a un\'azione</b> e risparmi.',
  insider: 'Leggi la legge che hai spiato: <b>giocala</b> se ti conviene, altrimenti mettila in fondo e guadagni 1 moneta.',
  capro: 'Non hai abbastanza monete: ogni pulsante dice <b>con cosa resti</b>. Scegli quello che ti lascia meglio.',
  manipulate: 'Tocca <b>una delle tre leggi</b>, poi conferma: varrà subito per tutti.',
};

// Una frase su cosa conviene o si può fare in questo momento.
export function suggest(c) {
  const { pub, priv, uid } = c;
  const p = me(c), pd = pub.pending, t = pub.turn;
  if (!p || pub.status !== 'playing') return '';
  if (pd?.type === 'draw') return pd.uid === uid ? '<b>Pesca</b>: tocca il mazzo Azione finché hai 3 carte.' : `${name(c, pd.uid)} sta pescando.`;
  if (pd?.type === 'window') {
    if (!priv?.react?.length) return 'Qualcuno può rispondere con una carta ⚡: aspetta qualche secondo.';
    return pd.kind === 'dice' ? 'Puoi cambiare questo dado di 1 con la <b>Bustarella</b>, oppure <b>non reagire</b> e tenerla.' : 'Puoi usare <b>Merce che scotta</b> e farti dare un Setteh™, oppure <b>non reagire</b>.';
  }
  if (pd?.type === 'quick') return pd.uid === uid ? 'Scegli contro chi va la carta, se serve, poi premi <b>⚡ Gioca la carta</b>. Con <b>Annulla</b> la tieni e il gioco riprende.' : `${name(c, pd.uid)} sta per giocare una carta rapida: il gioco riprende appena decide.`;
  if (pd?.type === 'trade') {
    if (pd.to !== uid) return `Aspetta la risposta di ${name(c, pd.to)}.`;
    return `Ti propongono uno scambio a ${mon(pd.unit)}: il Mercato oggi ne chiede ${pub.market.price}. <b>Accetta</b> o <b>rifiuta</b>.`;
  }
  if (pd?.type === 'choice') return pd.uid === uid ? CHOICES[pd.kind] ?? 'Tocca a te scegliere: leggi il riquadro e premi uno dei pulsanti.' : `${name(c, pd.uid)} sta decidendo.`;
  if (p.bankrupt) return 'Sei in bancarotta: puoi solo guardare come finisce.';
  if (t.uid !== uid) {
    const quick = (priv?.hand || []).filter(h => CARD[h.key].outOfTurn);
    const who = t.uid && pub.players[t.uid] ? `Gioca ${name(c, t.uid)}.` : 'Gioca il Mercato.';
    if (!quick.length || p.role === 'super') return `${who} Tu aspetta il tuo turno.`;
    return p.oot ? `${who} Hai già usato una carta ⚡ in questo giro.` : `${who} Intanto puoi usare <b>una</b> carta ⚡: ${[...new Set(quick.map(h => CARD[h.key].name))].join(', ')}.`;
  }
  const left = t.actionsLeft === 1 ? 'Ti resta <b>1 azione</b>.' : `Hai <b>${t.actionsLeft} azioni</b>.`;
  if (p.role === 'super') return `${left} Ispeziona un Capitalista con <b>Anti-Corruzione</b> o cambia la legge con <b>Manipolazione</b>, oppure prova <b>Nuovo Prezzo</b> e <b>TorOrso</b>.`;
  if (priv?.futureLeft) return `La legge ti obbliga: tocca le <b>monete</b> e offri 2 monete a ${name(c, priv.futureLeft)}.`;
  const price = pub.market.price, due = taxesDue(c);
  const law = pub.market.active;
  const canBuy = !p.front.querela && p.coins >= price;
  const canSell = !p.front.denuncia && (law === 'crisi' ? p.plus : p.setteh) > 0;
  if (p.setteh === 7) return `${left} Hai <b>7 Setteh™</b>: se ne hai ancora 7 all'inizio del prossimo turno vinci. Tieni ${mon(due)} per le tasse e passa.`;
  if (p.coins === 77) return `${left} Hai <b>77 monete</b>: se le hai ancora all'inizio del prossimo turno vinci.`;
  if (p.setteh === 6 && canBuy) return `${left} Ti manca un 7: <b>compralo ora</b>, e se ne hai ancora 7 al prossimo turno vinci.`;
  if (p.setteh > 7 && canSell) return `${left} Hai ${p.setteh} Setteh™: per vincere devono essere 7, quindi <b>vendine ${p.setteh - 7}</b>.`;
  if (pub.giro + 1 >= ASSESSMENT) return `${left} Al prossimo giro c'è l'Assessment: perdi metà delle monete e ne paghi 1. Conviene <b>spendere adesso</b>, tenendo qualcosa per le tasse.`;
  if (p.coins < due) return `${left} Al prossimo giro pagherai ${mon(due)} di tasse e ne hai ${p.coins}: <b>scarta una carta</b>${canSell ? ' o <b>vendi un 7</b>' : ''}.`;
  if (canSell && price >= 6) return `${left} Il prezzo è alto (${price}): è un buon momento per <b>vendere un 7</b>.`;
  if (canBuy && price <= 3 && p.coins - price > due) return `${left} Il prezzo è basso (${price}): puoi <b>comprare un 7</b> toccando le monete.`;
  if (p.front.querela) return `${left} Hai una Querela, quindi non puoi comprare: gioca una carta o prova la Borsa.`;
  return `${left} Tocca le <b>monete</b>, i tuoi <b>7</b> o una <b>carta</b> per vedere cosa puoi farci.`;
}

const playerText = (c, u) => {
  const p = c.pub.players[u];
  if (p.role === 'super') return 'Fa il S.U.P.e.R. Mercato: vince se nessun Capitalista ha più Setteh™ o se fallite tutti.';
  if (p.bankrupt) return 'È in bancarotta: fuori dal gioco.';
  const out = [`${mon(p.coins)}, ${p.setteh} Setteh™ e ${p.handCount === 1 ? '1 carta' : `${p.handCount} carte`} in mano.`];
  if (p.setteh === 7 || p.coins === 77) out.push('<b>Attenzione: vince se resta così fino all\'inizio del suo turno.</b>');
  else if (p.setteh === 6) out.push('<b>Gli manca un solo 7 per vincere.</b>');
  if (p.front.querela) out.push('Ha una Querela: nel suo turno non può comprare.');
  if (p.front.denuncia) out.push('Ha una Denuncia: nel suo turno non può vendere.');
  if (p.front.paradiso) out.push('Ha il Paradiso Fiscale: non pagherà le prossime tasse.');
  if (p.front.capro) out.push('Ha un Capro Espiatorio pronto per un debito.');
  out.push('Il numero nel riquadro a sinistra dice con quale dado viene scelto.');
  return out.join(' ');
};

const off = (el, why) => (el.disabled ? ` <b>Ora non si può:</b> ${why}` : '');
const buyWhy = c => (me(c).front.querela ? 'hai una Querela.' : me(c).coins < c.pub.market.price ? `servono ${mon(c.pub.market.price)}.` : c.pub.market.active === 'statale' ? 'con Setteh™ Statale si compra solo dal Mercato.' : 'non ci sono le condizioni.');
const sellWhy = c => (me(c).front.denuncia ? 'hai una Denuncia.' : c.pub.market.active === 'crisi' ? 'con la Crisi del Setteh™ si vendono solo i Setteh™+.' : 'non hai Setteh™ da vendere.');

// Ogni riga: cosa si indica, titolo e spiegazione. Vale la prima che corrisponde, dalla più precisa alla più generica.
export const TOPICS = [
  // riquadro delle monete e dei 7
  ['[data-act=buy]', 'Compra dal Mercato', (c, el) => `Paghi ${mon(c.pub.market.price)} e ricevi un Setteh™. Costa 1 azione.${off(el, buyWhy(c))}`],
  ['[data-form=tradeBuy]', 'Compra da un Capitalista', (c, el) => `Scegli a chi chiederlo e il prezzo che offri. L'altro può rifiutare. Costa 1 azione.${off(el, buyWhy(c))}`],
  ['[data-form=borsa]', 'Gioca in Borsa', (c, el) => `Punti delle monete e tiri il dado: 2, 4, 6 raddoppi; 1, 3, 5 perdi; 7 riprendi la posta e vinci 7 monete.${off(el, 'non hai monete.')}`],
  ['[data-act=borsa]', 'Tira il dado', () => 'Conferma la puntata e tira. Costa 1 azione. Chi ha una Bustarella può cambiare il risultato di 1.'],
  ['[data-act=sellPlus]', 'Vendi un Setteh™+', (c, el) => `Il Mercato lo paga il doppio: ${mon(c.pub.market.price * 2)}.${off(el, sellWhy(c))}`],
  ['[data-act=sell]', 'Vendi al Mercato', (c, el) => `Dai un Setteh™ e ricevi monete, al prezzo scritto sul pulsante. Costa 1 azione.${off(el, sellWhy(c))}`],
  ['[data-form=tradeSell]', 'Vendi a un Capitalista', (c, el) => `Scegli a chi proporlo e a che prezzo. L'altro può rifiutare. Costa 1 azione.${off(el, sellWhy(c))}`],
  ['[data-act=trade], [data-act=future]', 'Invia la proposta', (c, el) => `L'altro Capitalista riceve l'offerta e decide.${off(el, 'prima tocca un Capitalista.')}`],
  // riquadro della carta
  ['[data-act=playCard]', 'Gioca la carta', (c, el) => `Usa l'effetto della carta. ${c.pub.turn.uid === c.uid ? 'Costa 1 azione.' : 'Fuori turno puoi farlo una volta per giro.'}${off(el, 'prima tocca un Capitalista, al tavolo o a sinistra.')}`],
  ['[data-act=discardCard]', 'Scarta', c => `Butti la carta e guadagni ${mon(discardGain(c.pub.market.active, me(c)))}. Costa 1 azione.`],
  ['[data-act=readCard]', 'Leggi la carta', () => 'La apre in grande. Non costa nulla.'],
  ['[data-act=deselect]', 'Lascia stare', () => 'Chiude il riquadro senza fare nulla.'],
  // risposte
  ['[data-act=react][data-delta="1"]', 'Bustarella +1', () => 'Alza il dado di 1 e poi peschi una carta.'],
  ['[data-act=react][data-delta="-1"]', 'Bustarella −1', () => 'Abbassa il dado di 1 e poi peschi una carta.'],
  ['[data-act=react]', 'Merce che scotta', () => 'Chi ha girato la legge ti regala un Setteh™ o, se non può, 2 monete.'],
  ['[data-act=windowPass]', 'Non reagire', () => 'Lasci il risultato com\'è e tieni la carta.'],
  ['[data-act=respond][data-accept="1"]', 'Accetta', c => `Lo scambio si fa subito. Il Mercato oggi chiede ${mon(c.pub.market.price)}.`],
  ['[data-act=respond]', 'Rifiuta', () => 'Non succede nulla, salvo la multa se è scritta sul pulsante.'],
  ['[data-act=choose], [data-act=manipConfirm]', 'La tua scelta', (c, el) => `Conferma questa scelta: la partita riprende subito.${off(el, 'prima tocca una delle carte.')}`],
  ['#pendingPanel .card', 'Una legge da attivare', () => 'Toccala per sceglierla, poi conferma con il pulsante sotto.'],
  // turno
  ['[data-act=pass]', 'Passa il turno', c => (me(c).role === 'super' ? 'Chiudi il turno: le azioni che restano vanno perse.' : 'Chiudi il turno: le azioni che restano vanno perse. Poi peschi fino ad avere 3 carte.')],
  ['[data-act=draw]', 'Pesca', () => 'Prendi una carta dal mazzo Azione, fino ad averne 3. Se aspetti troppo arrivano da sole.'],
  ['[data-form=inspect]', 'Anti-Corruzione', () => 'Guardi la mano di un Capitalista: per ogni Bustarella paga 3 monete, se è pulito ne riceve 1. Costa 1 azione.'],
  ['[data-act=inspect]', 'Ispeziona la mano', (c, el) => `Vedi le sue carte.${off(el, 'prima tocca un Capitalista.')}`],
  ['[data-act=manipulate]', 'Manipolazione del Mercato', () => 'Peschi 3 leggi e ne attivi una. Costa 1 azione. Membro della MasSETTEria non si può attivare.'],
  ['[data-act=newPrice]', 'Nuovo Prezzo di mercato', () => 'Ritiri il dado: il risultato è il prezzo di mercato per il resto del giro. Costa 1 azione.'],
  ['[data-form=torOrso]', 'TorOrso', () => 'Scommetti su basso (1, 2, 3) o alto (4, 5, 6) e tiri il dado. Se indovini ogni Capitalista versa 1 moneta nel Tesoro, se sbagli ne riceve 2. Con 7 ognuno perde un Setteh™. Costa 1 azione.'],
  ['[data-act=torOrso]', 'Tira il dado', () => 'Confermi la scommessa e tiri subito. Chi ha una Bustarella può cambiare il risultato di 1.'],
  ['[data-act=skipAfk]', 'Salta il giocatore', () => 'È fermo da troppo: il suo turno passa al prossimo.'],
  ['#turnInfo', 'Le azioni', c => (c.pub.turn.uid === c.uid ? `Ogni assegno intero è un'azione: te ne restano ${c.pub.turn.actionsLeft}.` : 'Gli assegni mostrano le azioni che restano a chi sta giocando.')],
  // ciò che hai
  ['.loot-item.coins', 'Le tue monete', c => `Ne hai ${me(c).coins}. ${myTurn(c) ? 'Toccale per comprare un 7 o giocare in Borsa.' : 'Le userai nel tuo turno per comprare o giocare in Borsa.'} Al prossimo giro pagherai ${mon(taxesDue(c))} di tasse.`],
  ['.loot-item.setteh', 'I tuoi Setteh™', c => { const n = me(c).setteh; return `${n === 7 ? 'Ne hai 7: tienili così!' : n < 7 ? `Ne hai ${n}: te ne ${7 - n === 1 ? 'manca 1' : `mancano ${7 - n}`} per vincere.` : `Ne hai ${n}: troppi, per vincere devono essere 7.`} ${myTurn(c) ? 'Toccali per venderli.' : 'Potrai venderli nel tuo turno.'}`; }],
  ['#hand .card', (c, el) => CARD[el.dataset.key].name, (c, el) => { const why = whyNot(c, el.dataset.key); return `${CARD[el.dataset.key].text} ${why ? `<b>Ora non si può giocare:</b> ${why}` : '<b>Puoi giocarla adesso:</b> toccala.'}`; }],
  // tavolo
  ['.prow[data-uid], #seats .seat[data-uid], #seats [data-who]', (c, el) => name(c, el.dataset.uid || el.dataset.who), (c, el) => playerText(c, el.dataset.uid || el.dataset.who)],
  ['[data-pile=action-deck]', 'Mazzo Azione', c => (c.pub.pending?.type === 'draw' && c.pub.pending.uid === c.uid ? 'Toccalo per pescare.' : 'Si pesca da qui a fine turno, fino ad avere 3 carte.')],
  ['[data-pile=market-deck]', 'Mazzo Mercato', () => 'Sono le leggi. Se ne gira una con Lobbying e con altre carte.'],
  ['.pile.discard', 'Scarti', () => 'Le carte già usate: toccale per vedere l\'ultima. Quando il mazzo finisce, si rimescolano.'],
  ['.ground span', 'Carta giocata', () => 'Resta a terra fino a fine turno. Toccala per leggerla.'],
  ['#marketCard :is(h2, p)', c => MARKET_BY_KEY[c.pub.market.active]?.name ?? 'Nessuna legge', c => { const d = MARKET_BY_KEY[c.pub.market.active]; return d ? `${d.text} Vale per tutti finché non arriva un'altra legge.` : 'Quando si gira una Carta Mercato, il suo effetto vale per tutti.'; }],
  ['#vault', 'Il forziere', c => `Il Tesoro della MasSETTEria: ora ci sono ${mon(c.pub.market.tesoro)}. Le prende chi pesca il Capo della MasSETTEria.`],
  ['#stand', 'Il Mercato', c => `Oggi compra e vende Setteh™ a ${mon(c.pub.market.price)}. Il prezzo cambia a ogni giro con un dado.`],
  // in alto e di lato
  ['.ticker dl div:nth-child(1)', 'Giro', c => (c.pub.giro < TAX ? 'Dal giro 7 le tasse raddoppiano, dal 14 arriva l\'Assessment.' : c.pub.giro < ASSESSMENT ? 'Le tasse sono raddoppiate: 2 monete per Setteh™. Dal giro 14 arriva l\'Assessment.' : 'A ogni giro perdi metà delle monete e ne paghi 1, poi arrivano le tasse.')],
  ['.ticker dl div:nth-child(2)', 'Prezzo', () => 'Quanto costa un Setteh™ in questo giro, per comprare e per vendere.'],
  ['.ticker dl div:nth-child(3)', 'Tesoro', () => 'Le monete nel forziere della MasSETTEria.'],
  ['.ticker dl div:nth-child(4)', 'Dado', () => 'L\'ultimo risultato. Il dado ha 7 facce.'],
  ['.help-toggle', 'Aiuto', () => 'Premi di nuovo per spegnerlo.'],
  ['.chat-toggle', 'Chat', () => 'Scrivi a tutti i giocatori. Per scrivere in privato a uno solo tocca il suo riquadro a sinistra. I messaggi non vengono salvati.'],
  ['.log-toggle', 'Cronaca', () => 'Apre e chiude il racconto della partita.'],
  ['#quitBtn', 'Esci', () => 'Sospendi la partita per riprenderla dal menù, oppure lasciala. Prima ti chiede quale delle due.'],
  ['[data-act=swapHands]', 'Cambia mano', () => 'Sposta le carte nell\'altra mano.'],
  ['#slowLink', 'Rallenta i bot', () => 'Aggiunge 3 secondi tra una giocata e l\'altra dei bot, per capire cosa fanno. Toccalo di nuovo per tornare alla velocità normale.'],
  ['[data-act=swapDeck]', 'Cambia carte', () => 'Passa da un aspetto delle carte al successivo: Inchiostro 1, Inchiostro 2, Prototipo 1, Prototipo 2.'],
  ['.options-toggle', 'Opzioni', () => 'Cambia nome, mano che tiene le carte, aspetto delle carte e velocità dei bot. Vale subito, senza uscire.'],
  ['.radio-toggle', 'Radio', () => 'Cambia la canzone, regola musica ed effetti, oppure silenzia tutto. La senti solo tu.'],
  ['#game [data-act=rules]', 'Regolamento', () => 'Tutte le regole, su carte da girare.'],
  ['.chronicle', 'Cronaca', () => 'Racconta cosa succede. Tocca il nome di una carta per rivederla.'],
];
