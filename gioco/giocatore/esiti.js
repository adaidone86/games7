// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Cosa dice il messaggio che compare dopo un dado. Chi è coinvolto legge "Hai vinto…",
// tutti gli altri "Anna ha vinto…". I fatti arrivano dal motore (outcomeOf), qui ci sono solo le parole.

const mon = n => `${n} monet${n === 1 ? 'a' : 'e'}`;

// Ogni voce riceve l'esito `o` e i nomi, e dice: `me` a chi ha tirato, `them` all'altro coinvolto, `all` a tutti gli altri.
// `good` è positivo per chi ha tirato; per l'altro vale il contrario. Senza `good` il messaggio è neutro.
const SAYS = {
  prezzo: o => ({ title: o.fresh ? 'Nuovo prezzo di mercato' : 'Prezzo di mercato', all: `Un Setteh™ costa ${mon(o.n)}!` }),
  // Tocca tutti i Capitalisti: `rest` è il tono per loro.
  tororso: o => ({
    sette: { title: 'TorOrso: è uscito 7', good: true, rest: false, me: 'Ogni Capitalista perde un Setteh™!', all: 'Ogni Capitalista perde un Setteh™!' },
    ok: { title: 'TorOrso: indovinato', good: true, rest: false, me: 'Hai indovinato: ogni Capitalista versa 1 moneta nel Tesoro!', all: 'Il Mercato indovina: ogni Capitalista versa 1 moneta nel Tesoro!' },
    no: { title: 'TorOrso: sbagliato', good: false, rest: true, me: 'Hai sbagliato: ogni Capitalista riceve 2 monete!', all: 'Il Mercato sbaglia: ogni Capitalista riceve 2 monete!' },
  }[o.how]),
  borsa: (o, a) => ({ title: 'Borsa', good: o.ok, me: `Hai ${o.ok ? 'vinto' : 'perso'} ${mon(o.n)}!`, all: `${a} ha ${o.ok ? 'vinto' : 'perso'} in Borsa ${mon(o.n)}!` }),
  difesa: (o, a, b) => (o.ok
    ? { title: 'Difesa Legale', good: true, me: `${b} ti paga ${mon(o.n)}!`, them: `Paghi ${mon(o.n)} a ${a}!`, all: `${b} paga ${mon(o.n)} a ${a}!` }
    : { title: 'Difesa Legale', good: false, me: `Paghi ${mon(o.n)} al Mercato!`, all: `${a} paga ${mon(o.n)} al Mercato!` }),
  takeover: (o, a, b) => (o.ok
    ? { title: 'Take-over', good: true, me: `Prendi un Setteh™ da ${b}${o.n ? ` per ${mon(o.n)}` : ' gratis'}!`, them: `${a} ti prende un Setteh™${o.n ? ` per ${mon(o.n)}` : ' gratis'}!`, all: `${a} prende un Setteh™ da ${b}${o.n ? ` per ${mon(o.n)}` : ' gratis'}!` }
    : { title: 'Take-over', good: false, me: 'Take-over fallito!', them: `Il Take-over di ${a} contro di te è fallito!`, all: `Il Take-over di ${a} è fallito!` }),
  cartello: (o, a, b) => ({ title: 'Cartello del 7', good: o.n > 0 || undefined, me: `Rubi ${o.n} Setteh™ a ${b}!`, them: `${a} ti ruba ${o.n} Setteh™!`, all: `${a} ruba ${o.n} Setteh™ a ${b}!` }),
  fusione: (o, a, b) => {
    const each = `${mon(o.n)} e ${o.setteh} Setteh™ a testa`;
    return { title: 'Fusione Aziendale', me: `Ti fondi con ${b}: ${each}!`, them: `${a} si fonde con te: ${each}!`, all: `${a} si fonde con ${b}: ${each}!` };
  },
  culto: (o, a, b) => (o.ok
    ? { title: 'Culto del 7', good: true, me: 'Superi il test di fede: non vendi!', all: `${a} supera il test di fede!` }
    : { title: 'Culto del 7', me: `Cedi un Setteh™ a ${b} per ${mon(o.n)}!`, them: `Compri un Setteh™ da ${a} per ${mon(o.n)}!`, all: `${a} cede un Setteh™ a ${b} per ${mon(o.n)}!` }),
  liquidazione: (o, a, b) => ({ title: 'Liquidazione Forzata', good: false, me: `Paghi ${mon(o.n)} ${b ? `a ${b}` : 'al Mercato'}!`, them: `${a} ti paga ${mon(o.n)}!`, all: `${a} paga ${mon(o.n)} ${b ? `a ${b}` : 'al Mercato'}!` }),
  arte: (o, a, b) => ({ title: 'Il 7 è Arte', me: `Vendi un Setteh™ a ${b} per ${mon(o.n)}!`, them: `Compri un Setteh™ da ${a} per ${mon(o.n)}!`, all: `${a} vende un Setteh™ a ${b} per ${mon(o.n)}!` }),
  esproprio: (o, a) => ({ title: 'Esproprio', me: `Vendi ${o.setteh} Setteh™ al Mercato per ${mon(o.n)}!`, all: `${a} vende ${o.setteh} Setteh™ al Mercato per ${mon(o.n)}!` }),
  essenziale: (o, a, b) => (o.ok
    ? { title: 'Bene essenziale', me: `Compri un Setteh™ da ${b} per ${mon(o.n)}!`, them: `Vendi un Setteh™ a ${a} per ${mon(o.n)}!`, all: `${a} compra un Setteh™ da ${b} per ${mon(o.n)}!` }
    : { title: 'Bene essenziale', good: false, me: `Costa ${mon(o.n)}: non puoi comprarlo!`, all: `Costa ${mon(o.n)}: ${a} non può comprarlo!` }),
  niente: (o, a) => ({ title: o.title, me: 'Il dado indica te: non succede nulla!', all: `Il dado indica ${a}: non succede nulla!` }),
};

// → { title, text, tone }, con tone 'good', 'bad' o 'calm' dal punto di vista di chi legge.
export function sayOutcome(o, uid, nameOf) {
  const s = SAYS[o.kind](o, o.uid && nameOf(o.uid), o.other && nameOf(o.other));
  const tone = good => (good === undefined ? 'calm' : good ? 'good' : 'bad');
  if (uid === o.uid && s.me) return { title: s.title, text: s.me, tone: tone(s.good) };
  if (uid === o.other && s.them) return { title: s.title, text: s.them, tone: tone(s.good === undefined ? undefined : !s.good) };
  return { title: s.title, text: s.all, tone: tone(s.rest) };
}
