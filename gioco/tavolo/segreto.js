// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Segreto: a toccare chi fa il Mercato, o il Tesoriere, lui parla. Una frase per tocco, poi si ricomincia.
// Non va citato nell'Aiuto, nel Tutorial né nelle novità. Chi non ha frasi resta zitto.
import { note } from '../admin/usage.js';

// `id` è chi parla: il Mercato di turno (market.keeper) o 'tesoriere'. `key` è il nome nelle statistiche.
export const SPEAKERS = {
  moneta: { key: 'moneta', name: 'La moneta', lines: [
    'Magnate Sponge e Commendator Krogyn non mi pagano abbastanza per parlarti.',
  ] },
  'vip1-m': { key: 'sponge', name: 'Magnate Sponge', lines: [
    'Non sono un telecomando: non serve premere i tasti.',
    'Mani a posto: qui l\'unica cosa da toccare è il caffè.',
    'Non si tocca. Si guarda, si ammira, si va via.',
    'Se mi tocchi senza consenso, parte automaticamente la fattura.',
    'Se cercavi un peluche, hai sbagliato reparto.',
    'Hai presente il tasto "annulla"? Ecco, usalo.',
    'Vuoi barare? Alt+F4 e hai vinto la partita.',
    'Mi hai appena sbloccato un livello di fastidio mai visto.',
    'Complimenti per il coraggio, zero per il tempismo.',
    'Attenzione: contatto non autorizzato, riavvio in corso.',
    'Hai appena cliccato su un link sospetto.',
    'Non osare sfiorare la reliquia.',
    'Ho sentito un brivido, ma era solo il tuo dito fuori posto.',
    'Politica aziendale: guardare ma non toccare, nemmeno con lo sguardo.',
    'Touchscreen disattivato durante l\'orario di lavoro.',
  ] },
  'vip2-m': { key: 'krogyn', name: 'Commendator Krogyn', spaced: true, lines: [
    'Questo gioco è nato per scommessa, dopo una presentazione sul numero Sette.',
    'Toccare senza consenso è una molestia...',
    '...ma visto che mi è piaciuto va bene così.',
    'Le carte Bustarella usano bitcoins. I tuoi.',
    'Al prossimo aggiornamento dovrai aggiungere il tuo codice IBAN.',
    'Lo scopo del gioco è vincere. Incredibile.',
    'Questo è il Settimo messaggio!',
    'Nuova regola. Se ti chiami Pietro hai perso.',
    'In realtà queste frasi non si ripetono...',
    '... ad ogni giro metto uno spazio in più tra una frase e l\'altra. Quindi tecnicamente sono sempre diverse!',
    'L\'omino del tesoro della Massetteria è il Gran Maestro. Non lo paghiamo.',
    'Credo che in realtà sia un barbone.',
    'Ogni volta che un Capitalista va in bancarotta, facciamo lo stesso con un negoziante a caso nel mondo.',
    'Il Capro espiatorio usa un\'immagine di una pecora. Mi fa ridere e quindi lo lasceremo così!',
    'Non so perché ti sto parlando, di solito ignoro i pazzi che cliccano cose random.',
  ] },
  tesoriere: { key: 'tesoriere', name: 'Tesoriere', lines: [
    'Non... puoi... aprire!',
    'Un Gran Maestro non è mai in ritardo per chiudere il lucchetto, né in anticipo per il tuo prelievo.',
    'Sciocchi! Questo forziere non è una locanda, e il mio bastone ha una pessima opinione sulle tue dita.',
    'Fuggi, sciocco! Qui dentro c\'è solo un bilancio in rosso...',
    'Ho visto epoche cadere e regni crollare, ma mai una richiesta di rimborso così sfacciata.',
    'C\'è un fuoco più antico della memoria in questo scrigno. E no, non serve a scaldare il tuo portafoglio.',
    'Non ho l\'oro che cerchi, ma ho un\'ottima scorta di "No" antichi e ben stagionati.',
    'Anche il più piccolo click può cambiare il corso del bilancio... in peggio, per te.',
    'Parla, amico, ed entra — ma solo se hai un modulo firmato da Magnate Sponge o Commendator Krogyn e tre testimoni.',
    'Ho lottato per meno insistenza di quanta ne stai mettendo tu su questo coperchio.',
    'Ritorna quando avrai completato la quest: trovare una scusa decente.',
    'La mia barba è lunga e sono più testardo di un mulo... perché non vai a fare in culo?',
  ] },
};

// Come dice Krogyn, e vale solo per lui: a ogni giro completo c'è davvero uno spazio in più.
export const line = (lines, n) => ' '.repeat(Math.floor(n / lines.length)) + lines[n % lines.length];

const said = {};
let timer = 0;
let talking = null;

// Ogni frase conta la prima volta che un dispositivo la scopre: così si vede quanti arrivano fino in fondo.
const FOUND = 'setteh.segreti';
export const allFound = found => Object.values(SPEAKERS).every(s => (found[s.key] || 0) >= s.lines.length);
function discover(key, n) {
  let found = {};
  try { found = JSON.parse(localStorage.getItem(FOUND)) || {}; } catch { /* si riparte da capo */ }
  if (n <= (found[key] || 0)) return;
  found[key] = n;
  try { localStorage.setItem(FOUND, JSON.stringify(found)); } catch { return; } // senza memoria conterebbe ogni volta
  note(`seg_${key}_${n}`);
  if (allFound(found)) note('seg_tutti');
}

// `place`: il riquadro toccato, che contiene la testa. `counted`: falso nel Test e nel Tutorial.
export function speak(id, place, counted) {
  const who = SPEAKERS[id];
  if (!who?.lines.length || !place.querySelector('.p-head')) return;
  const n = said[id] ?? 0;
  said[id] = n + 1;
  if (counted) discover(who.key, n % who.lines.length + 1);
  say(place, who.spaced ? line(who.lines, n) : who.lines[n % who.lines.length]);
  return who.key;
}

// Krogyn quando qualcuno fallisce.
export const SHOUT = 'Neeeeeeeeeeeeeeeervooooo!!';
export const shout = (place, ms) => say(place, SHOUT, ms, 'shout');

function say(place, text, ms = 2200 + text.length * 55, cls = '') {
  const head = place.querySelector('.p-head')?.getBoundingClientRect();
  if (!head?.width) return;
  let bubble = document.getElementById('speech');
  if (!bubble) {
    bubble = Object.assign(document.createElement('p'), { id: 'speech', className: 'speech' });
    bubble.setAttribute('role', 'status');
    document.getElementById('game').append(bubble);
  }
  bubble.hidden = false;
  bubble.className = `speech ${cls}`;
  bubble.textContent = text;
  // Alla sinistra della testa, con la punta all'altezza della bocca, senza uscire dallo schermo.
  const mouth = head.top + head.height * .72;
  const top = Math.max(8, Math.min(mouth - bubble.offsetHeight / 2, innerHeight - bubble.offsetHeight - 8));
  bubble.style.cssText = `right:${innerWidth - head.left + 16}px;top:${top}px;--tip:${mouth - top}px`;
  bubble.style.animation = 'none';
  void bubble.offsetWidth; // fa ripartire l'entrata
  bubble.style.animation = '';
  talking?.classList.remove('talking');
  talking = place;
  place.classList.add('talking');
  clearTimeout(timer);
  timer = setTimeout(() => { bubble.hidden = true; place.classList.remove('talking'); }, ms);
}
