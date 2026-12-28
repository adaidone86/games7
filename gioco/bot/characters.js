// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Il carattere dei sette personaggi quando li gioca il computer. Uomo e donna giocano allo stesso modo.
// Per cambiare come si comporta un bot basta ritoccare i numeri qui.
//   sette    quanto tiene ai Setteh™: sopra 1 compra anche a caro prezzo
//   riserva  quante monete tiene da parte per tasse e imprevisti
//   azzardo  quanto ama la Borsa e quanto punta (da 0 a 1)
//   attacco  quanto gli piace danneggiare gli altri (da 0 a 1)
//   rancore  quanto insiste contro chi lo ha colpito
//   furbo    quanto facilmente gioca una Bustarella (da 0 a 1)
//   affari   quanto spesso propone scambi agli altri (da 0 a 1)
//   lucro    quanto gli piace vendere quando il prezzo è alto, e puntare alle 77 monete
//   umore    quanto è imprevedibile
const base = { sette: 1, riserva: 1, azzardo: .2, attacco: .4, rancore: .5, furbo: .5, affari: .3, lucro: .3, umore: .4 };

export const CHARACTERS = {
  barone: { ...base, name: 'Prepotente', text: 'compra tutto, anche a caro prezzo', sette: 1.15, riserva: 1, attacco: .5, lucro: .15 },
  rendita: { ...base, name: 'Prudente', text: 'risparmia e non rischia mai', sette: 1.05, riserva: 1.4, azzardo: 0, attacco: .15, furbo: .3, affari: .15, umore: .15 },
  dividendo: { ...base, name: 'Calcolatore', text: 'sbaglia poco e tiene d\'occhio chi vince', attacco: .5, furbo: .7, lucro: .4, umore: .05 },
  startup: { ...base, name: 'Azzardato', text: 'punta forte in Borsa', azzardo: .8, riserva: .8, attacco: .3, umore: .7 },
  cambiale: { ...base, name: 'Vendicativo', text: 'corrompe, e non perdona chi lo colpisce', attacco: .8, rancore: 2.5, furbo: 1, affari: .4 },
  bonus: { ...base, name: 'Caotico', text: 'spende tutto e scatena disastri', riserva: .5, azzardo: .5, attacco: 1, umore: 1.6 },
  plusvalenza: { ...base, name: 'Affarista', text: 'compra a poco, rivende a tanto e propone scambi', sette: .95, affari: 1, lucro: 1, furbo: .6 },
};
export const characterOf = figure => CHARACTERS[figure.split('-')[0]];
