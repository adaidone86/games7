# SETTEH™

Gioco di carte live per 2–7 Capitalisti senza scrupoli. HTML, CSS e JavaScript, senza build, con Firebase Realtime Database.

## Provarlo subito, senza database

Con `ENV: 'LOCAL'` in `config.js` le schede dello stesso browser giocano tra loro:

```powershell
npm start
```

Apri http://localhost:8000 in due o più schede: ognuna è un giocatore diverso. Crea la partita in una ed entra con il codice dalle altre.

## Collegarlo a Firebase

Conviene avere due progetti, uno di TEST e uno di PROD. Per ognuno, su https://console.firebase.google.com:

1. Crea il progetto (basta il piano gratuito).
2. **Realtime Database**: crea il database in `europe-west1`, in modalità bloccata.
3. **Realtime Database → Regole**: incolla `firebase/database.rules.json` e pubblica.
4. **Authentication → Metodo di accesso**: abilita **Anonimo**.
5. **Authentication → Impostazioni → Domini autorizzati**: aggiungi il dominio di GitHub Pages.
6. **Impostazioni progetto → Le tue app**: registra un'app web e copia `firebaseConfig` in `config.js`, sotto `TEST` o `PROD`.
7. Imposta `ENV` in `config.js`.

Per pubblicarlo su GitHub Pages: **Settings → Pages → Deploy from a branch**.

## Come è fatto

| File | Cosa fa |
|---|---|
| `js/engine.js` | Tutte le regole: turni, tasse, carte, aste, vittorie. Non sa nulla di rete o grafica |
| `js/cards.js` | Nomi, testi e copie delle carte |
| `js/host.js` | L'arbitro: gira nel browser di chi crea la partita, applica le mosse e pubblica il risultato |
| `js/session.js` | La partita vista da un giocatore: ascolta e invia le mosse |
| `js/net.js` | Accesso ai dati: Firebase oppure `localStorage` in modalità `LOCAL` |
| `js/app.js`, `css/style.css` | Interfaccia |
| `firebase/database.rules.json` | Chi può leggere e scrivere cosa |

### Chi ospita

Non c'è un server: chi crea la partita fa da arbitro. Quindi:

- se chiude la pagina o blocca il telefono la partita si ferma, e riprende quando rientra dallo stesso browser;
- mazzi e mani passano dal suo browser, quindi se è esperto può leggerli. Gli altri vedono solo la propria mano.

Per togliere questi limiti basta spostare `js/host.js` su un server: motore e interfaccia restano uguali.

## Test

```powershell
npm test
```

Simula 360 partite con giocatori casuali e controlla l'arbitro. `tests/bot.js` gioca invece dall'interfaccia, cliccando i pulsanti.

## Interpretazioni del regolamento

Valgono le regole del 17 gennaio 2026. Dove lasciano dubbi:

- Con 7 giocatori: 6 Capitalisti e un S.U.P.e.R. Mercato. Con meno, il Mercato è automatico.
- Le vittorie per 77 monete o 7 Setteh™ si controllano a inizio del proprio turno.
- Con il Mercato si compra o vende 1 Setteh™ per azione. Il Setteh™+ vale doppio solo quando si vende.
- Dopo ogni dado (Bustarella) e ogni Carta Mercato girata (Merce che scotta) ci sono 10 secondi per reagire.
- Proposte di scambio e aste scadono dopo 60 secondi.
- In bancarotta le monete rimaste vanno al creditore, i Setteh™ all'asta.
- Dopo 3 minuti di inattività chiunque può saltare il turno di chi è fermo.
