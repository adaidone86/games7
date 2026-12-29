// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Definizioni delle carte del Setteh™ (regolamento 2026-10-08).
// `key` è l'identificativo stabile usato dal motore.
// `target`: parametri richiesti quando la carta viene giocata
//   'player' = un Capitalista avversario, 'richest' e 'poorest' = lo trova il motore, ecc.
// `draws`: dopo averla giocata si pesca un'altra carta. `noDiscard`: si può solo giocare.

const ACTION_CARDS = [
  { key: 'bustarella', name: 'Bustarella', copies: 6, outOfTurn: true, draws: true, reaction: 'dice',
    text: 'Aggiunge +1 o −1 a un dado appena tirato, che resta tra 1 e 7. Pesca una carta.' },
  { key: 'lobbying', name: 'Lobbying', copies: 8, noDiscard: true,
    text: 'Paga 2 monete per far girare una Carta Mercato. Non si può scartare.' },
  { key: 'paradiso', name: 'Paradiso Fiscale', copies: 3,
    text: 'Annulla la prossima tassa al Mercato. Resta davanti a te finché non hai una tassa da pagare. Non annulla il pagamento alla MasSETTEria.' },
  { key: 'rebranding', name: 'Rebranding', copies: 5,
    text: 'Ricevi 2 monete dal Mercato.' },
  { key: 'pubblicizzare', name: 'Pubblicizzare', copies: 5,
    text: 'Paga 1 moneta: tutti gli altri Capitalisti devono pagarti 1 moneta.' },
  { key: 'startup', name: 'Start-up del Setteh™', copies: 4,
    text: 'Paga 2 monete per ottenere subito un Setteh™ dal Mercato.' },
  { key: 'takeover', name: 'Take-over Amministrativo', copies: 4, target: 'richest',
    text: 'Tira il D7: con un pari scambi 2 monete con un Setteh™ del Capitalista con più Setteh™; con 7 lo prendi gratis.' },
  { key: 'insider', name: 'Insider Trading', copies: 3,
    text: 'Guarda la prossima Carta Mercato: giocala oppure mettila in fondo al mazzo e guadagna 1 moneta.' },
  { key: 'querela', name: 'Querela', copies: 3, outOfTurn: true, draws: true, target: 'player',
    text: 'Paga 2 monete: il Capitalista scelto non può comprare nel suo turno. Pesca una carta.' },
  { key: 'denuncia', name: 'Denuncia', copies: 3, outOfTurn: true, draws: true, target: 'player',
    text: 'Paga 2 monete: il Capitalista scelto non può vendere nel suo turno. Pesca una carta.' },
  { key: 'difesa', name: 'Difesa Legale', copies: 2, outOfTurn: true, draws: true, target: 'lawsuit',
    text: 'Annulla una Querela o Denuncia contro di te. D7: 1-3 paghi 2 monete al Mercato; 4-6 chi ti ha denunciato ti paga 4 monete; 7 te ne paga 7. Pesca una carta.' },
  { key: 'inflazione', name: 'Inflazione', copies: 2,
    text: 'Dimezza le monete di tutti i Capitalisti (arrotondato per eccesso).' },
  { key: 'deflazione', name: 'Deflazione', copies: 2,
    text: 'Raddoppia le monete di tutti i Capitalisti.' },
  { key: 'merce', name: 'Merce che scotta', copies: 2, outOfTurn: true, draws: true, reaction: 'flip',
    text: 'Quando un Capitalista gira una Carta Mercato, deve regalarti un Setteh™ o, se non può, 2 monete. Pesca una carta.' },
  { key: 'innovazione', name: 'Innovazione Inutile', copies: 2,
    text: 'Paga 2 monete: trasforma un Setteh™ in Setteh™+ (si vende a prezzo doppio; gli effetti che non lo citano non lo toccano).' },
  { key: 'inclusivo', name: 'Il 7 è Inclusivo', copies: 2, target: 'poorest',
    text: 'Il Capitalista con meno Setteh™ ne riceve 1 dal Mercato; tu guadagni 3 monete.' },
  { key: 'dividendi', name: 'Dividendi', copies: 2,
    text: 'Ricevi dal Mercato 2 monete per ogni Setteh™ che possiedi.' },
  { key: 'bolla', name: 'Bolla Finanziaria', copies: 1,
    text: 'Paga 4 monete: vendi tutti i tuoi Setteh™ al prezzo di mercato +2.' },
  { key: 'cartello', name: 'Cartello del 7', copies: 1,
    text: 'Ruba fino a 2 Setteh™ al Capitalista scelto con il D7 contando da te in senso orario (1 = tu).' },
  { key: 'crack', name: 'Crack Finanziario', copies: 1,
    text: 'Al prossimo giro il prezzo di mercato crolla a 1; tutti pagano subito 1 moneta al Mercato per ogni Setteh™.' },
  { key: 'fusione', name: 'Fusione Aziendale', copies: 1,
    text: 'Tu e il Capitalista scelto con il D7 (contando da te in senso orario, 1 = tu) unite e dividete in parti uguali monete e Setteh™. Gli avanzi vanno al Mercato, i Setteh™+ restano a chi li ha.' },
  { key: 'capo', name: 'Capo della MasSETTEria', copies: 1, auto: true,
    text: 'Ottieni tutto il Tesoro della MasSETTEria. Si gioca appena pescata e non consuma azioni. Rimescola questa carta e tutti gli scarti nel mazzo. Pesca una carta.' },
  { key: 'capro', name: 'Capro Espiatorio', copies: 1,
    text: 'Resta davanti a te. Se non hai monete per pagare, scegli: perdi i Setteh™ ma azzeri il debito e ricevi 4 monete, oppure vendi e paghi. Poi si scarta.' },
];

const MARKET_CARDS = [
  { key: 'massetteria', name: 'Membro della MasSETTEria', copies: 6,
    text: 'Si attiva davanti al Capitalista che l\'ha girata. Per 5 riscossioni versa 1 moneta sulla carta invece di pagare le tasse; poi le monete vanno nel Tesoro MasSETTEonico.' },
  { key: 'moda', name: 'Il 7 è di moda', copies: 1, text: 'Prezzo di mercato +1.' },
  { key: 'crisi', name: 'Crisi del Setteh™', copies: 1, text: 'Il Capitalista di turno non può vendere i propri Setteh™. I Setteh™+ invece sì.' },
  { key: 'alternativo', name: 'Scoperto il 7 alternativo (8)', copies: 1, text: 'Oltre alle tasse, ogni Capitalista paga 2 monete extra.' },
  { key: 'etico', name: 'Il 7 è Etico', copies: 1, text: 'Il Capitalista di turno con almeno 1 Setteh™ guadagna 1 moneta extra ogni volta che scarta una carta.' },
  { key: 'monopolio', name: 'Monopolio Temporaneo', copies: 1, text: 'A fine turno, il Capitalista di turno con almeno 3 Setteh™ riceve 1 moneta da ogni avversario.' },
  { key: 'futuro', name: 'Il 7 è il Futuro', copies: 1, text: 'Nel proprio turno, se ha almeno 2 monete e un\'azione disponibile, ogni Capitalista deve usare un\'azione per comprare un Setteh™ dal Capitalista alla sua sinistra per 2 monete; chi rifiuta la vendita paga 3 monete al Capitalista di turno.' },
  { key: 'influencer', name: 'Gli Influencer parlano del 7', copies: 1, text: 'A fine turno, il Capitalista di turno, se ha più Setteh™ di tutti, guadagna 3 monete. A pari merito nessuno guadagna.' },
  { key: 'opi', name: 'OPI del 7', copies: 1, text: 'Ogni Capitalista può vendere uno o più Setteh™. Nel suo turno, il primo venduto al Mercato frutta 5 monete.' },
  { key: 'culto', name: 'Il Culto del 7', copies: 1, text: 'A fine turno il Capitalista di turno tira il D7 della fede: 1-3 tiene il Setteh™; 4-6 lo cede per 1 moneta al Capitalista alla sua sinistra; 7 glielo cede per 7 monete.' },
  { key: 'scoppia', name: 'La bolla scoppia', copies: 1, text: 'A fine turno, il Capitalista di turno con almeno 2 Setteh™ ne vende uno al Mercato a metà prezzo (per eccesso).' },
  { key: 'sopravvalutato', name: 'Il Setteh è sopravvalutato', copies: 1, text: 'Prezzo di mercato -1 (minimo 1).' },
  { key: 'scandalo', name: 'Scandalo sul Setteh', copies: 1, text: 'A fine turno il Capitalista di turno perde 1 moneta per ogni Setteh™.' },
  { key: 'affidabile', name: 'Il Setteh è affidabile', copies: 1, text: 'A fine turno il Capitalista di turno guadagna 1 moneta per ogni Setteh™.' },
  { key: 'liberalizzazione', name: 'Liberalizzazione', copies: 1, text: 'Ogni Capitalista ha un\'azione extra nel proprio turno.' },
  { key: 'nuovetasse', name: 'Nuove Tasse', copies: 1, text: 'Ogni guadagno superiore a 2 monete costa 1 moneta di tassa al Mercato.' },
  { key: 'essenziale', name: 'Il Setteh è un Bene essenziale', copies: 1, text: 'Non si può rifiutare di vendere un Setteh™ a un Capitalista che lo chiede; il prezzo è dato dal D7.' },
  { key: 'sussidi', name: 'Sussidi al 7', copies: 1, text: 'Chi vende un Setteh™ a un altro Capitalista riceve 3 monete extra dal Mercato.' },
  { key: 'liquidazione', name: 'Liquidazione Forzata', copies: 1, text: 'A fine turno il Capitalista di turno cede un Setteh™ al giocatore che ne ha meno; se non ne ha, gli paga tante monete quante ne indica il D7.' },
  { key: 'congelamento', name: 'Congelamento Asset', copies: 1, text: 'I Setteh™+ sono bloccati: non si scambiano e non contano per le tasse.' },
  { key: 'arte', name: 'Il 7 è Arte', copies: 1, text: 'A fine turno il Capitalista di turno vende un Setteh™ per 5 monete al Capitalista scelto con il D7.' },
  { key: 'usucapione', name: 'Usucapione per abbandono', copies: 1, text: 'A fine turno, chi non ha fatto compravendite perde un Setteh™ (al Mercato) o, se non ne ha, 2 monete.' },
  { key: 'esproprio', name: 'Esproprio', copies: 1, text: 'A fine turno il Capitalista di turno vende al Mercato tanti Setteh™ quanti ne indica il D7, a 3 monete l\'uno.' },
  { key: 'speculativa', name: 'Bolla Speculativa', copies: 1, text: 'Ogni acquisto dal Mercato aumenta il prezzo di 1; si azzera all\'inizio di ogni turno.' },
  { key: 'austerity', name: 'Austerity', copies: 1, text: 'A inizio turno ogni Capitalista sceglie: pagare 1 moneta o perdere un\'azione.' },
  { key: 'statale', name: 'Setteh™ Statale', copies: 1, text: 'I Setteh™ si possono acquistare solo dal Mercato.' },
];

const ACTION_BY_KEY = Object.fromEntries(ACTION_CARDS.map(c => [c.key, c]));
const MARKET_BY_KEY = Object.fromEntries(MARKET_CARDS.map(c => [c.key, c]));

export { ACTION_CARDS, MARKET_CARDS, ACTION_BY_KEY, MARKET_BY_KEY };

// Quanto si guadagna scartando una carta: 1 moneta, 2 con Il 7 è Etico se si ha almeno un Setteh™.
export const discardGain = (law, p) => (law === 'etico' && p.setteh > 0 ? 2 : 1);
