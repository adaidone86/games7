// I passi del tutorial, in ordine. Per cambiare una spiegazione basta ritoccarla qui.
//   at     cosa indicare sul tavolo: il primo elemento visibile dell'elenco
//   prep   prepara il tavolo quando si arriva al passo (s = partita, t = Tutorial)
//   allow  le mosse che il giocatore può fare in questo passo; senza, si guarda soltanto
//   now    testo che prende il posto di `text` mentre la mossa è in corso
//   done   il passo è riuscito: compare `after`
//   seven  solo nel percorso a 7 giocatori (true) o solo in quello più piccolo (false)
const HAND = ['#cardDetail', '#hand'];
const LOOT = ['#cardDetail', '#loot'];
const mine = t => t.s.players[t.uid];
const idle = t => !t.s.pending && !t.s.queue.length;

export const STEPS = [
  { title: 'Come si vince', text: `Siete Capitalisti e il vostro unico prodotto è il numero 7. Vinci se all'inizio del tuo turno hai <b>esattamente 7 Setteh™</b> oppure <b>esattamente 77 monete</b>. Con 8 Setteh™ o 78 monete non basta: il numero deve essere quello.<br>Vinci anche se resti l'unico a non essere in bancarotta.` },
  { title: 'I numeri della partita', at: ['.ticker dl'], text: 'Qui leggi il <b>giro</b>, il <b>prezzo</b> di un Setteh™ in questo giro, le monete nel <b>Tesoro</b> della MasSETTEria e l\'ultimo <b>dado</b>. Il dado ha 7 facce.' },
  { title: 'I giocatori', at: ['#players'], text: 'Per ognuno vedi le monete e i Setteh™: i 7 accesi sono quelli che possiede. Qui compaiono anche le carte che ha davanti, come Querela o Paradiso Fiscale.<br>I <b>numeri del dado</b> dicono chi viene colpito quando una carta sceglie un Capitalista a caso.' },
  { title: 'Gli avversari', at: ['#seats'], text: 'Sono seduti di fronte a te con le loro carte coperte. Quando una mossa riguarda un avversario, lo scegli <b>toccandolo qui</b> oppure nel suo riquadro a sinistra.' },
  { title: 'La legge in vigore', at: ['#marketCard h2'], text: 'È la Carta Mercato scoperta e <b>vale per tutti</b> finché non ne arriva un\'altra. Tocca il nome per leggerla in grande.<br>Adesso c\'è <b>Il Setteh è affidabile</b>: a fine turno ricevi 1 moneta per ogni Setteh™ che hai.' },
  { title: 'I mazzi', at: ['#piles'], text: 'A sinistra le <b>carte Azione</b>, a destra le <b>carte Mercato</b>, cioè le leggi, ognuna con i suoi scarti. Le carte giocate restano a terra fino a fine turno: toccale per leggerle.' },
  { title: 'Il Mercato', at: ['#stand', '#market'], text: 'Vende e compra Setteh™ al prezzo del cartello, che cambia a ogni giro. È anche lui a riscuotere le tasse.' },
  { title: 'Il forziere', at: ['#vault'], text: 'È il <b>Tesoro della MasSETTEria</b>. Chi diventa Membro versa 1 moneta per 5 volte al posto delle tasse, e alla fine le monete finiscono qui. Se le prende tutte chi pesca il <b>Capo della MasSETTEria</b>.' },
  { title: 'Le tue azioni', at: ['#turnInfo'], text: 'Nel tuo turno hai <b>3 azioni</b>, una per assegno. Ogni mossa ne strappa uno: comprare, vendere, giocare in Borsa, giocare una carta o scartarla.' },

  { title: 'Compra un 7', at: LOOT, allow: ['buy'],
    text: 'Prova tu: <b>tocca le tue monete</b>, poi <b>Compra un 7 dal Mercato</b>.',
    prep: s => { s.turn.actionsLeft = 3; },
    done: t => mine(t).setteh > t.start.setteh,
    after: 'Fatto: 3 monete in meno, un Setteh™ in più e un assegno strappato.<br>Con le monete puoi anche comprare da un avversario. Toccando i tuoi <b>7</b> invece li vendi, al Mercato o a un altro Capitalista che può accettare o rifiutare.' },
  { title: 'Gioca in Borsa', at: ['#pendingPanel', ...LOOT], allow: ['borsa', 'windowPass', 'play'], cards: ['bustarella'],
    text: 'Tocca le monete, scegli <b>Gioca in Borsa</b>, decidi quanto puntare e tira il dado.',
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
    text: 'Una carta non ti serve? Toccala e premi <b>Scarta</b>: costa un\'azione, ma guadagni 1 moneta. Prova con il <b>Rebranding</b>.',
    prep: s => { s.turn.actionsLeft = 2; },
    done: t => t.s.turn.actionsLeft < 2 && idle(t),
    after: 'Solo Lobbying non si può scartare.' },
  { title: 'Chiudi il turno e pesca', at: ['#pendingPanel', '.turn-row'], allow: ['pass', 'draw'],
    text: 'Ti resta un\'azione, ma puoi fermarti: premi <b>Passa il turno</b>. Poi <b>pesca</b> toccando il mazzo Azione, fino ad avere 3 carte.',
    prep: s => { s.turn.actionsLeft = 1; },
    done: t => idle(t) && t.s.turn.uid !== t.uid,
    after: 'La legge ti ha dato 1 moneta per ogni Setteh™ e il turno è passato. In partita, se non peschi entro 20 secondi, le carte arrivano da sole.' },

  { title: 'Un giro nuovo', at: ['#stand', '#market'], round: true,
    text: 'Quando tutti hanno giocato, il Mercato riscuote <b>1 moneta di tasse per ogni Setteh™</b> e poi tira il dado del <b>prezzo</b>. È appena successo: guarda quanto costa ora un 7.' },
  { title: 'Il settimo e il quattordicesimo giro', at: ['.ticker dl'],
    text: '<b>Dal giro 7</b> le tasse raddoppiano: 2 monete per ogni Setteh™.<br><b>Dal giro 14</b> arriva l\'Assessment: a ogni giro perdi metà delle monete e ne paghi un\'altra, prima delle tasse. Meglio vincere in tempo.' },
  { title: 'Debiti e bancarotta', at: ['#loot'],
    text: 'Se non riesci a pagare, i tuoi Setteh™ si vendono da soli a <b>metà prezzo</b>. Se non basta, vai in <b>bancarotta</b> e sei fuori.<br>Tieni sempre qualche moneta da parte per le tasse: più Setteh™ hai, più paghi.' },

  { title: 'Il S.U.P.e.R. Mercato', seven: true, at: ['#stand', '#market'],
    text: 'In 7 giocatori uno di voi <b>fa il Mercato</b>: lo sceglie chi ospita prima di iniziare. Non ha monete, Setteh™ né carte, e gioca per primo in ogni giro con <b>2 azioni</b>.<br>Vince se dopo le tasse <b>nessun Capitalista ha più Setteh™</b>, o se vanno tutti in bancarotta.' },
  { title: 'Fai tu il Mercato: Anti-Corruzione', seven: true, asSuper: true, at: ['#pendingPanel', '.turn-row'], allow: ['inspect'],
    text: 'Premi <b>Anti-Corruzione</b>, tocca un avversario e poi <b>Ispeziona la mano</b>. Prova con <b>Rivale 1</b>.',
    prep: (s, t) => { t.give(s, 'T2', 'bustarella'); s.actionDeck.unshift(s.players.T2.hand.shift()); },
    done: t => t.s.turn.actionsLeft < 2 && !t.s.priv[t.uid].reveal,
    after: 'Per ogni <b>Bustarella</b> trovata il Capitalista paga 3 monete di multa. Se invece è pulito, riceve 1 moneta di premio.' },
  { title: 'Fai tu il Mercato: Manipolazione', seven: true, asSuper: true, at: ['#pendingPanel', '.turn-row'], allow: ['manipulate', 'choose'],
    text: 'Premi <b>Manipolazione del Mercato</b>: peschi 3 leggi, ne scegli una e la attivi. Le altre tornano in fondo al mazzo.',
    now: t => t.s.pending && 'Tocca la legge che preferisci, poi <b>Attiva la carta scelta</b> in fondo al riquadro.',
    prep: (s, t) => { s.turn.actionsLeft = 2; for (const k of ['etico', 'scandalo', 'sopravvalutato']) s.market.deck.push(t.take(s, k)); },
    done: t => idle(t) && t.s.turn.actionsLeft < 2,
    after: 'La nuova legge vale subito per tutti. È così che il Mercato mette in difficoltà i Capitalisti.' },
  { title: 'Contro il Mercato', seven: true, at: ['#players'],
    text: 'Sei di nuovo un Capitalista. Contro un Mercato comandato da un giocatore <b>non restate mai tutti senza Setteh™</b>: vincerebbe lui.' },
  { title: 'Chi comanda il Mercato', seven: false, at: ['#stand', '#market'],
    text: 'Fino a 6 giocatori il Mercato si muove da solo. Solo quando siete in 7 lo comanda uno di voi: trovi quel percorso nella prima schermata del tutorial.' },

  { title: 'Cronaca e uscita', at: ['.chronicle', '.log-toggle'],
    text: 'La <b>Cronaca</b> racconta tutto quello che succede: tocca il nome di una carta per rivederla. Il pulsante in alto la apre e la chiude.<br><b>Esci</b> serve a lasciare la partita, il <b>Regolamento</b> completo è sempre in fondo alla Cronaca.' },
  { title: 'Sei pronto!', end: true,
    text: 'Compra quando il prezzo è basso, tieni monete per le tasse e punta ai <b>7 Setteh™</b> o alle <b>77 monete</b>. Per fare pratica gioca contro i bot: con il pulsante <b>Aiuto</b>, in alto, il gioco ti spiega ogni cosa mentre giochi.' },
];
