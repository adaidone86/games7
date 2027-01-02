// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// I passi del tutorial, in ordine. Per cambiare una spiegazione basta ritoccarla qui.
//   at     cosa indicare sul tavolo: il primo elemento visibile dell'elenco
//   prep   prepara il tavolo quando si arriva al passo (s = partita, t = Tutorial)
//   allow  le mosse che il giocatore può fare in questo passo; senza, si guarda soltanto
//   now    testo che prende il posto di `text` mentre la mossa è in corso
//   done   il passo è riuscito: compare `after`
//   powers solo se l'amministratore ha acceso i nuovi poteri del S.U.P.e.R. Mercato
//   round  all'arrivo comincia un giro nuovo
// Il percorso da 2 a 6 giocatori è BASE + END, quello in 7 è SEVEN + END.
const HAND = ['#cardDetail', '#hand'];
const LOOT = ['#cardDetail', '#loot'];
const mine = t => t.s.players[t.uid];
const idle = t => !t.s.pending && !t.s.queue.length;

// Nessuno risponde al dado con una Bustarella.
const noBribes = s => { for (const p of Object.values(s.players)) for (const id of p.hand.filter(c => s.cards[c] === 'bustarella')) { p.hand.splice(p.hand.indexOf(id), 1); s.actionDeck.unshift(id); } };

const BASE = [
  { title: 'Come si vince', text: 'Siete Capitalisti e il vostro unico prodotto è il numero 7. Vinci se all\'inizio del tuo turno hai <b>esattamente 7 Setteh™</b> oppure <b>esattamente 77 monete</b>.<br>Vinci anche se resti l\'unico a non essere in bancarotta.' },
  { title: 'I numeri della partita', at: ['.ticker dl'], text: 'Qui leggi il <b>giro</b>, il <b>prezzo di mercato</b> di un Setteh™ in questo giro, le monete nel <b>Tesoro</b> della MasSETTEria e l\'esito dell\'ultimo lancio di <b>dado</b> (D7).' },
  { title: 'I giocatori', at: ['#players'], text: 'Ogni giocatore è chiamato <b>Capitalista</b>, e questa schermata mostra quante monete, Setteh™ (di colore nero) e Setteh™+ (di colore verde) possiede.<br>Qui vengono mostrate anche le carte che lo stanno influenzando con i relativi effetti, come Querela o Paradiso Fiscale.' },
  { title: 'I numeri del dado', at: ['#players'], text: 'L\'icona nell\'angolo in alto a destra del proprio riquadro mostra al Capitalista <b>quali tiri di dado</b> lo renderebbero l\'obiettivo di una carta che sceglie il proprio bersaglio con un tiro di dado.' },
  { title: 'Gli avversari', at: ['#seats'], text: 'Sono seduti di fronte a te con le loro carte coperte. Quando una Carta Azione può colpire un Capitalista, o vuoi fare uno scambio, lo scegli <b>toccandolo qui</b> oppure nel suo relativo riquadro a sinistra.' },
  { title: 'La legge in vigore', at: ['#marketCard h2'], text: 'È la Carta Mercato scoperta e <b>vale per tutti</b> finché non viene sostituita da un\'altra grazie a Carte Azione particolari (Lobbying o Insider Trading). Tocca il nome per leggerla in grande.<br>Attualmente è attiva la Carta Mercato <b>“Il Setteh è affidabile”</b>: a fine turno ricevi 1 moneta per ogni Setteh™ che hai.' },
  { title: 'I mazzi', at: ['#piles'], text: 'Qui vengono riposti i due mazzi del gioco. A sinistra le <b>Carte Azione</b> e a destra le <b>Carte Mercato</b>, cioè le leggi di cui abbiamo parlato prima. Per entrambi i mazzi sono presenti i relativi scarti ed è possibile vedere solo l\'ultima carta scartata.<br>Le carte giocate restano a terra fino a fine turno: toccale per leggerle.' },
  { title: 'Il Mercato', at: ['#stand .stall', '#market'], text: 'Vende e compra Setteh™ al <b>prezzo di mercato</b>, che cambia a ogni giro. È anche lui a riscuotere le tasse.' },
  { title: 'Il forziere', at: ['#vault'], text: 'Questo è il <b>Tesoro della MasSETTEria</b>. Nel mazzo delle leggi del Mercato esistono delle carte con regole uniche, chiamate <b>Membro della MasSETTEria</b>, pari al numero di Capitalisti in gioco. Chi diventa Membro versa 1 moneta per 5 volte al posto delle tasse, e alla fine le monete finiscono qui.<br>Se le prende tutte chi pesca la Carta Azione <b>Capo della MasSETTEria</b>.' },
  { title: 'Le tue azioni', at: ['#turnInfo'], text: 'Nel tuo turno hai <b>3 azioni</b>, rappresentate dai tre assegni evidenziati. Ogni azione, come comprare, vendere, giocare in Borsa, giocare una Carta Azione o scartarla, te ne fa perdere una. Quando sono finite peschi, e il turno passa da solo.' },

  { title: 'Compra un 7', at: LOOT, allow: ['buy'],
    text: 'Prova tu: <b>tocca le tue monete</b>, poi <b>Compra un 7 dal Mercato</b>.',
    prep: s => { s.turn.actionsLeft = 3; },
    done: t => mine(t).setteh > t.start.setteh,
    after: 'Fatto: 3 monete in meno, un Setteh™ in più e un assegno strappato.<br>Con le monete puoi anche comprare da un avversario. Toccando i tuoi <b>7</b> invece li vendi, al Mercato o a un altro Capitalista che può accettare o rifiutare.<br><b>ATTENZIONE:</b> se provi a comprare da un altro Capitalista, o a vendergli, e lui rifiuta, perderai lo stesso l\'azione!' },
  { title: 'Gioca in Borsa', at: ['#pendingPanel', ...LOOT], allow: ['borsa', 'windowPass', 'play'], cards: ['bustarella'],
    text: 'Prova tu: tocca le monete, scegli <b>Gioca in Borsa</b>, decidi quanto puntare e tira il dado.<br><b>ATTENZIONE:</b> con 1, 3, 5 perdi · 2, 4, 6 raddoppi · 7 riprendi la posta e vinci 7 monete!',
    now: t => t.s.pending && 'È uscito 3 e perderesti la posta. Usa la <b>Bustarella ⚡ +1</b>: il dado diventa 4 e la raddoppi.',
    prep: (s, t) => { t.die = 3; s.turn.actionsLeft = 3; },
    done: t => idle(t) && t.s.turn.actionsLeft < 3,
    after: 'Le carte ⚡ si possono giocare anche <b>nel turno degli altri</b>, ma una sola per giro. Nel tuo turno costano un\'azione, come le altre. Dopo averne giocata una ne peschi un\'altra.' },
  { title: 'Leggi e gioca una carta', at: ['#pendingPanel', ...HAND], allow: ['play'], cards: ['querela'],
    text: 'Tocca la <b>Querela</b> nella tua mano: con <b>Leggi la carta</b> la vedi in grande. Poi scegli l\'avversario toccandolo e premi <b>Gioca la carta</b>.',
    prep: (s, t) => { t.die = 0; s.turn.actionsLeft = 3; },
    done: t => idle(t) && t.s.seats.some(u => t.s.players[u].front.querela),
    after: 'L\'avversario scelto non potrà comprare nel suo prossimo turno, e la Querela resta davanti a lui.' },
  { title: 'Scarta una carta', at: HAND, allow: ['discard'],
    text: 'Una carta non ti serve? Toccala e premi <b>Scarta</b>: costa un\'azione, ma guadagni 1 moneta. Prova con il <b>Rebranding</b>, anche se giocarla ti converrebbe di più.',
    prep: s => { s.turn.actionsLeft = 2; },
    done: t => t.s.turn.actionsLeft < 2 && idle(t),
    after: 'Solo Lobbying non si può scartare.' },
  { title: 'Chiudi il turno e pesca', at: ['#pendingPanel', '.turn-row'], allow: ['pass', 'draw'],
    text: 'Ti resta un\'azione, ma puoi fermarti: premi <b>Passa il turno</b>. Poi <b>pesca</b> toccando il mazzo Azione, fino ad avere 3 carte.',
    prep: s => { s.turn.actionsLeft = 1; },
    done: t => idle(t) && t.s.turn.uid !== t.uid,
    after: 'La legge ti ha dato 1 moneta per ogni Setteh™ e il turno è passato. In partita, se non peschi entro 20 secondi, le carte arrivano da sole.' },

  { title: 'Un giro nuovo', at: ['#stand .stall', '#market'], round: true,
    text: 'Quando tutti hanno giocato, il Mercato riscuote <b>1 moneta di tasse per ogni Setteh™ e Setteh™+</b> e poi tira il dado per stabilire il <b>prezzo di mercato</b>. È appena successo: guarda quanto costa ora un 7.' },
  { title: 'Il settimo e il quattordicesimo giro', at: ['.ticker dl'],
    text: '<b>Dal giro 7</b> le tasse raddoppiano: 2 monete per ogni Setteh™.<br><b>Dal giro 14</b> arriva l\'Assessment: a ogni giro perdi metà delle monete e ne paghi un\'altra, prima delle tasse. Meglio vincere in tempo.' },
  { title: 'Debiti e bancarotta', at: ['#loot'],
    text: 'Se non riesci a pagare i tuoi debiti, i tuoi Setteh™ prima e i Setteh™+ dopo si vendono da soli: i primi a <b>metà del prezzo di mercato</b> attuale, i secondi a prezzo intero. Se nonostante la vendita non puoi saldare i debiti, vai in <b>bancarotta</b> e hai perso.<br>Tieni sempre qualche moneta da parte per le tasse: più Setteh™ hai, più paghi.' },
  { title: 'Chi comanda il Mercato', at: ['#stand .stall', '#market'],
    text: 'Fino a 6 Capitalisti il Mercato si muove da solo. Solo quando siete in 7 lo comanda uno di voi, e avrà obiettivi e regole diversi da quelli dei Capitalisti: trovi quel percorso nella prima schermata del tutorial.' },
];

const SEVEN = [
  { title: 'Tutorial avanzato', text: 'Questo è un tutorial avanzato che non copre le basi del gioco. Nel caso in cui non lo si sia fatto, è meglio usare prima il tutorial per <b>2-6 Capitalisti</b>.' },
  { title: 'Il S.U.P.e.R. Mercato', at: ['#stand .stall', '#market'], round: true,
    text: 'In 7 giocatori uno di voi diventa il Mercato e si chiama <b>Sistema Unitario Prestiti e Riscossioni</b>, in breve <b>S.U.P.e.R. Mercato</b>. Può essere affidato a un Capitalista a vostra scelta: lo indica chi ospita la partita.<br>Non ha monete, Setteh™ né carte, e gioca per primo in ogni giro con <b>2 azioni</b> a sua disposizione.' },
  { title: 'Come vince il S.U.P.e.R. Mercato', at: ['#stand .stall', '#market'],
    text: 'Le condizioni di vittoria del S.U.P.e.R. Mercato sono diverse da quelle dei Capitalisti. Vince se dopo le tasse <b>non è presente sul tavolo alcun Setteh™ o Setteh™+</b>, o se <b>tutti i Capitalisti vanno in bancarotta</b>.' },
  { title: 'Fai tu il Mercato: Anti-Corruzione', asSuper: true, at: ['#pendingPanel', '.turn-row'], allow: ['inspect'],
    text: 'Premi <b>Anti-Corruzione</b>, tocca un avversario e poi <b>Ispeziona la mano</b>. Prova con <b>Rivale 1</b>.',
    prep: (s, t) => { t.give(s, 'T2', 'bustarella'); s.actionDeck.unshift(s.players.T2.hand.shift()); },
    done: t => t.s.turn.actionsLeft < 2 && !t.s.priv[t.uid].reveal,
    after: 'Per ogni <b>Bustarella</b> trovata il Capitalista paga 3 monete di multa. Se invece è pulito, riceve 1 moneta di premio.' },
  { title: 'Fai tu il Mercato: Manipolazione', asSuper: true, at: ['#pendingPanel', '.turn-row'], allow: ['manipulate', 'choose'],
    text: 'Premi <b>Manipolazione del Mercato</b>: peschi 3 leggi, ne scegli una e la attivi. Le altre tornano in fondo al mazzo. Membro della MasSETTEria non si può attivare: se escono solo quelle, si scartano e ripeschi gratis.',
    now: t => t.s.pending && 'Tocca la legge che preferisci, poi <b>Attiva la carta scelta</b> in fondo al riquadro.',
    prep: (s, t) => { s.turn.actionsLeft = 2; for (const k of ['etico', 'scandalo', 'sopravvalutato']) s.market.deck.push(t.take(s, k)); },
    done: t => idle(t) && t.s.turn.actionsLeft < 2,
    after: 'La nuova legge vale subito per tutti. È così che il Mercato mette in difficoltà i Capitalisti.' },
  { title: 'Fai tu il Mercato: Nuovo Prezzo', powers: true, asSuper: true, at: ['.turn-row'], allow: ['newPrice', 'windowPass'],
    text: 'Il prezzo di questo giro non ti piace? Premi <b>Nuovo Prezzo di mercato</b> e ritira il dado.',
    prep: (s, t) => { noBribes(s); s.turn.actionsLeft = 2; t.die = 2; },
    done: t => idle(t) && t.s.turn.actionsLeft < 2,
    after: 'È uscito 2: è il <b>prezzo di mercato per tutto il giro</b>, per chi compra e per chi vende.' },
  { title: 'Fai tu il Mercato: TorOrso', powers: true, asSuper: true, at: ['.turn-row'], allow: ['torOrso', 'windowPass'],
    text: 'Premi <b>TorOrso</b>, scommetti su <b>basso</b> (1, 2, 3) o <b>alto</b> (4, 5, 6) e tira il dado.',
    prep: (s, t) => { noBribes(s); s.turn.actionsLeft = 2; t.die = 0; },
    done: t => idle(t) && t.s.turn.actionsLeft < 2,
    after: 'Il messaggio a schermo dice com\'è andata. Se <b>indovini</b>, ogni Capitalista versa 1 moneta nel Tesoro della MasSETTEria. Se <b>sbagli</b>, ognuno ne riceve 2 da te. Se esce <b>7</b>, ognuno perde un Setteh™.' },
  { title: 'Contro il Mercato', at: ['#players'],
    text: 'Sei di nuovo un Capitalista. Come detto prima, una delle due condizioni di vittoria del S.U.P.e.R. Mercato è rimuovere tutti i Setteh™ dal tavolo: <b>presta particolare attenzione a questo punto!</b><br>Nonostante tutto, puoi comprare un Setteh™ dal S.U.P.e.R. Mercato normalmente! Come tutti ama i soldi e <b>non può rifiutarsi</b> di comprare o vendere a un Capitalista al prezzo di mercato!' },
];

const END = [
  { title: 'Cronaca e uscita', at: ['.chronicle', '.log-toggle'],
    text: 'La <b>Cronaca</b> racconta tutto quello che succede: tocca il nome di una carta per rivederla. Il pulsante in alto la apre e la chiude.<br><b>Esci</b> serve a lasciare la partita, il <b>Regolamento</b> completo è sempre in fondo alla Cronaca.' },
  { title: 'Sei pronto!',
    text: 'Compra quando il prezzo è basso, tieni monete per le tasse e punta ai <b>7 Setteh™</b> o alle <b>77 monete</b>. Per fare pratica gioca contro i bot.<br>Quando sei da solo con loro puoi leggere con calma: se apri una carta, <b>i bot restano in attesa</b> finché non la chiudi. I giocatori veri invece no, non ti aspettano.' },
  { title: 'L\'Aiuto in partita', end: true, at: ['.help-toggle'],
    text: 'È possibile attivare e disattivare l\'opzione <b>Aiuto</b> con il bottone in alto a destra, vicino a Cronaca ed Esci, per ricevere questi aiuti durante una partita. Sul telefono è il bottone <b>?</b>.' },
];

export const stepsFor = (seven, powers) => [...(seven ? SEVEN.filter(p => powers || !p.powers) : BASE), ...END];
