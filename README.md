# SETTEH™

Gioco di carte live per 2–7 Capitalisti senza scrupoli. HTML, CSS e JavaScript, senza build, con Firebase Realtime Database.

## Provarlo subito, senza database

Con `ENV: 'LOCAL'` in `config.js` le schede dello stesso browser giocano tra loro:

```powershell
npm start
```

Apri http://localhost:8000 in due o più schede: ognuna è un giocatore diverso. Registrati in ognuna: in `LOCAL` gli account sono finti (la password non viene controllata) e il primo iscritto è l'amministratore.

## Collegarlo a Firebase

Conviene avere due progetti, uno di TEST e uno di PROD. Per ognuno, su https://console.firebase.google.com:

1. Crea il progetto (basta il piano gratuito).
2. **Realtime Database**: crea il database in `europe-west1`, in modalità bloccata.
3. **Realtime Database → Regole**: incolla `firebase/database.rules.json` e pubblica.
4. **Authentication → Metodo di accesso**: abilita **Email/Password** (solo la prima voce) e disattiva **Anonimo**.
5. **Authentication → Impostazioni → Domini autorizzati**: aggiungi il dominio di GitHub Pages.
6. **Impostazioni progetto → Le tue app**: registra un'app web e copia `firebaseConfig` in `config.js`, sotto `TEST` o `PROD`.
7. Imposta `ENV` in `config.js`.

### Il primo amministratore

1. Registrati nel gioco: la pagina di attesa mostra il tuo **codice utente**.
2. Nella console Firebase, **Realtime Database → Dati**, aggiungi `roles/{codice utente}` con valore `admin` (testo).
3. Ricarica il gioco: compare **Amministrazione**.

Dal gioco nessuno può nominare amministratori: si fa solo dalla console.

## Accessi

Per giocare serve un account approvato. Chi si registra resta in attesa finché l'amministratore non lo approva in **Amministrazione**, dove può anche bloccarlo: chi è bloccato esce subito, anche a metà partita. I controlli sono nelle regole del database, non solo nella pagina.

La pagina **Amministrazione** ha tre schede: Utenti (chi è online, ultimo accesso, approvazione e blocco), Partite (aperte o finite, con chi gioca; si possono chiudere) e Attività (registro di accessi, partite e decisioni). Le singole mosse e le mani non sono registrate.

In **Amministrazione** il pulsante **Test delle carte** apre una partita finta che non scrive nulla nel database: si sceglie una carta, il tavolo si prepara da solo, e si gioca a turno come tutti e tre i Capitalisti. Si possono cambiare monete, Setteh™, prezzo, giro e risultato del dado, e annullare ogni mossa. La sezione **Animazioni** le fa partire una alla volta o tutte in fila.

- Il nome che vedono gli altri si cambia nelle **Opzioni**; lo username per accedere resta quello. `names/` tiene l'elenco dei nomi già presi.
- Dalla sala d'attesa si invita un utente per nome: l'invito sta in `invites/{invitato}/{chi invita}` e scade dopo due minuti.
- Firebase vuole un'email: lo username diventa `username@setteh.local`, un indirizzo finto. Quindi non esiste il recupero password.
- Password dimenticata: in **Authentication → Utenti** elimina l'account, e in **Amministrazione** blocca e rimuovi il vecchio utente. Poi la persona si registra di nuovo e va riapprovata.

Per pubblicarlo su GitHub Pages: **Settings → Pages → Deploy from a branch**.

## Trofei

L'elenco è in `gioco/giocatore/trofei.js`. Su Firebase ogni utente ha solo `trophies/{uid}/{t1…t40}`, con l'ora della conquista: circa 600 byte con i 21 attuali. Si attivano in **Amministrazione → Regole**.

In prova c'è una pagina nuova (`newTrophies`), che un amministratore accende per tutti da **Regole → Nuova pagina Trofei** (`settings/trophyPage`). «Prova con», per vederla con trofei finti, lo vedono solo gli amministratori.

In fondo c'è un trofeo misterioso (`secretHTML`), che non si salva e non si conta. Chi li ha tutti vince una birra vera: il messaggio compare solo se è attiva **Birra in premio** (`settings/beer`), da accendere dopo l'uscita ufficiale. Chi li ha tutti è in **Amministrazione → Vincitori**, con le date e l'email partita. Alla prima apparizione parte anche un'email, con lo stesso modello EmailJS della beta; `beers/{uid}` ricorda che è già partita.

Per aggiungerne uno: una riga in `TROPHIES` con un numero nuovo, e `award('t10')` dove si conquista. Fino a `t40` non serve ripubblicare le regole.

## Carte da scoprire

Come i trofei, stanno solo su Firebase (`gioco/giocatore/salvati.js`): niente copie sul dispositivo, e una conquista vale quando il database l'ha confermata. Per questo offline Trofei e Tutte le carte non si vedono.

In **Tutte le carte** si vede il retro finché la carta non si scopre (`gioco/giocatore/scoperte.js`): le Azione giocandole, le Mercato quando entrano in vigore in una propria partita, i personaggi iniziando una partita con loro. Le due carte riservate si scoprono finendo una partita, vinta o persa, con tutti i 14 personaggi. Tutorial, Banco di prova e partite offline non contano. Su Firebase ogni utente ha solo `found/{uid}/{voce}: true`, circa 1,5 KB con tutto scoperto.

**Amministrazione → Regole → Tutte le carte scoperte** (`settings/allCards`) le mostra tutte, solo agli amministratori.

## Chat

I messaggi passano da `games/{codice}/chat/{chi legge}`, una copia per destinatario, e chi li riceve li cancella subito: nel database non resta nulla e nemmeno chi ospita o l'amministratore può leggerli dal gioco. Se nessuno li ritira li cancella dopo un minuto chi li ha scritti.

## Giocare senza rete

`sw.js` e `gioco/webapp/offline.js` permettono di giocare contro i bot senza rete. Vale solo per l'app installata, che scarica da sola circa 1,5 MB: aperto nel browser il gioco non mostra nulla dell'offline. La musica resta fuori. Se la rete manca il gioco passa offline da solo, e torna online quando la rete ritorna, ma mai durante una partita. Per provarlo con la rete: **Amministrazione → Regole → Modalità offline**, che si spegne da lì.

- Può farlo solo chi è già entrato da quel dispositivo ed era approvato. Chi viene bloccato perde la copia al primo collegamento.
- Le partite offline restano sul dispositivo e non entrano nelle statistiche.
- Un file nuovo del gioco entra da solo nella copia se è un modulo, uno stile o un'immagine citata in uno stile; gli altri vanno aggiunti in `offline.js`.

## Messaggi per email

Chi tocca il timbro BETA può scrivere un messaggio, che arriva per email con [EmailJS](https://www.emailjs.com).

1. Crea un account e, in **Email Services**, collega la casella che spedirà i messaggi.
2. In **Email Templates** crea un modello. In **To Email** scrivi l'indirizzo che li riceve: resta su EmailJS, non nel codice.
   - Oggetto: `SETTEH beta: messaggio di {{nome}}`
   - Testo: `{{messaggio}}`, poi `Da {{nome}}, versione {{versione}}, {{dispositivo}}`
3. Copia in `config.js`, alla voce `emailjs`, **Public Key** (Account → General), **Service ID** e **Template ID**. La Private Key non va mai nel gioco.

Finché i codici mancano il modulo non compare.

## Come è fatto

Il gioco sta in `gioco/`, una cartella per argomento.

| Cartella | A cosa serve | File |
|---|---|---|
| `gioco/motore/` | Le regole, senza rete né grafica | `engine.js` turni, tasse, effetti delle carte, vittorie · `cards.js` nomi, testi e copie delle carte |
| `gioco/rete/` | Partite online | `sede.js` gli indirizzi da cui il gioco può partire: se cambia sito, va aggiunto lì · `posta.js` i messaggi per email · `net.js` Firebase, oppure `localStorage` in modalità `LOCAL` · `host.js` l'arbitro, nel browser di chi crea la partita · `session.js` la partita vista da un giocatore |
| `gioco/personaggi/` | I Capitalisti | `roster.js` nomi e motti, si cambiano solo qui · `cast.js` i disegni, anche di sedia, banca e chi fa il Mercato · `ink.js` la penna che li traccia · `picker.js` la scelta in sala d'attesa · `vetrina.js` chi gioca una carta nel menù · `personaggi.css` |
| `gioco/bot/` | I giocatori automatici | `characters.js` il carattere di ogni personaggio, si ritocca solo qui · `brain.js` come decidono, vedendo solo tavolo e propria mano · `players.js` quando muovono, nel browser di chi ospita |
| `gioco/carte/` | I disegni delle carte | `<chiave>.webp`, uno per carta: solo l'inchiostro, ritagliato dagli originali in `gioco/img/` · `originali/` le prime carte intere · `originali2/` quelle nuove, da `gioco/img/NEW/` · `inchiostro/` i disegni in bianco e nero · `deck.js` la scelta tra i quattro |
| `gioco/tavolo/` | Ciò che sta sul tavolo e intorno | `seats.js` avversari seduti · `tycoon.js` il Mercato (moneta, Sponge o Krogyn), con il prezzo · `vault.js` il forziere con il Tesoro della MasSETTEria (il Tesoriere è in `personaggi/tesoriere.js`) · `loot.js` monete e 7 · `cheques.js` gli assegni delle azioni · `piles.js` mazzi e scarti |
| `gioco/giocatore/` | Le mani e i movimenti | `mani.js` il disegno delle mani e le pose delle dita · `effects.js` quando si muovono: mouse, dado, carte, monete · `cardview.js` la carta in 3D · `titoli.js` Ringraziamenti & Licenza che scorrono · `giornale.js` il giornale delle versioni · `esiti.js` i messaggi dopo il dado · `holds.js` scelta della mano · `mano-*.svg` |
| `gioco/aspetto/` | Grafica e sfondo | `style.css` base comune · `tavolo.css` disposizione del tavolo, misure per PC e telefono · `vignetta.css` colori e tratto a inchiostro · `schermate.css` accesso, home, sala e amministrazione su PC |
| `gioco/aiuto/` | L'Aiuto durante la partita | `testi.js` spiegazioni e suggerimenti, si ritoccano solo qui · `aiuto.js` cosa si sta indicando · `aiuto.css` |
| `gioco/suoni/` | I suoni, creati dal codice, la musica e la radiolina che li comanda | `suoni.js`, `musica.js`, `radio.js`, `volume.js` |
| `music/` | I brani, in tre cartelle: basta aggiungere o togliere un file, il gioco se ne accorge da solo | `menu/`, `partita/`, `ringraziamenti/`, `LEGGIMI.txt` |
| `gioco/webapp/` | L'app da installare: icone e istruzioni | `webapp.js` · le impostazioni sono in `manifest.json` (telefono) e `manifest-pc.json` (PC) |
| `gioco/tutorial/` | Il tutorial | `steps.js` i passi con i loro testi, si ritoccano solo qui · `tutorial.js` il tavolo guidato e il riquadro che spiega · `tutorial.css` |
| `gioco/admin/` | Solo per l'amministratore | `testbench.js` test delle carte · `tables.js` partite aperte · `stats.js` e `statsview.js` statistiche · `usage.js` uso del gioco ed errori |

`gioco/app.js` mette insieme le parti e gestisce le schermate.

| Fuori da `gioco/` | Cosa contiene |
|---|---|
| `testi/LICENSE` | Copyright: tutti i diritti riservati. Si legge anche nel gioco, in **Ringraziamenti & Licenza** |
| `testi/RINGRAZIAMENTI` | Il testo dei ringraziamenti, mostrato nel gioco così come è scritto |
| `testi/PREMESSA` | Il testo che scorre prima dei ringraziamenti; `{sette}` e `{conto}` diventano il conto finale |
| `index.html`, `config.js` | La pagina e il collegamento a Firebase |
| `firebase/database.rules.json` | Chi può leggere e scrivere cosa |
| `version/` | Le novità di ogni versione, lette anche dal gioco. A ogni rilascio la versione nuova va aggiunta in fondo a `elenco.json` |
| `tests/` | Le prove automatiche |

### Chi ospita

Non c'è un server: chi crea la partita fa da arbitro. Quindi:

- se preme **Esci** l'arbitro passa a un altro giocatore, meglio se in linea, e gli altri continuano;
- se chiude la pagina o blocca il telefono la partita si ferma, e riprende quando rientra dallo stesso browser;
- mazzi e mani passano dal suo browser, quindi se è esperto può leggerli. Gli altri vedono solo la propria mano.

Per togliere questi limiti basta spostare `gioco/rete/host.js` su un server: motore e interfaccia restano uguali.

## Test

```powershell
npm test
```

Simula 360 partite con giocatori casuali, controlla l'arbitro e le regole di accesso. `npm run test:rules` controlla che le regole siano pubblicate sul database di TEST. `tests/bot.js` gioca invece dall'interfaccia, cliccando i pulsanti.

## Interpretazioni del regolamento

Valgono le regole dell'8 ottobre 2026. Dove lasciano dubbi:

- Con 7 giocatori: 6 Capitalisti e un S.U.P.e.R. Mercato. Con meno, il Mercato è automatico.
- Le vittorie per 77 monete o 7 Setteh™ si controllano a inizio del proprio turno.
- Il Setteh™+ conta solo per tasse e vittoria: Dividendi, Scandalo, Influencer e simili guardano i Setteh™ normali.
- Per saldare un debito si vendono prima i Setteh™ normali a metà prezzo (per eccesso), poi i Setteh™+ al prezzo di mercato (non con Congelamento Asset, che li blocca).
- Capro Espiatorio: se le monete non bastano si versa quello che si ha, poi si sceglie. O si perdono i Setteh™ normali, il resto del debito si azzera e si ricevono 4 monete, oppure si vende per pagare. La carta si scarta sempre; dopo 30 secondi senza risposta viene usata.
- Una seconda MasSETTEria: la prima va in fondo al mazzo Mercato, le sue monete nel Tesoro, e la seconda si attiva da capo.
- In Borsa con 7 si riprende la posta e si vincono 7 monete, invece di perderla come nel testo dell'8 ottobre.
- Le leggi "a fine turno" valgono per chi ha appena giocato.
- Assessment: vale a ogni giro dal quattordicesimo. Restano le monete dimezzate per eccesso; Paradiso Fiscale e MasSETTEria proteggono solo dalle tasse.
- Dopo ogni dado (Bustarella) e ogni Carta Mercato girata (Merce che scotta) ci sono 10 secondi per reagire.
- Le proposte di scambio scadono dopo 60 secondi.
- In bancarotta le monete rimaste vanno al creditore. I Setteh™ di chi lascia la partita tornano al Mercato.
- Dopo 3 minuti di inattività chiunque può saltare il turno di chi è fermo.

## Copyright

© 2026 Giuseppe Daidone e Antonino Daidone. Tutti i diritti riservati: è vietato ripubblicare il gioco o parti di esso senza permesso scritto. Vedi [LICENSE](testi/LICENSE).
