// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// I quattordici Capitalisti tra cui scegliere: sette personaggi, ognuno uomo (-m) o donna (-f).
// Per cambiare un nome o un motto basta cambiarlo qui. `mottoF` è quello della donna, se è diverso.
export const ROSTER = {
  barone: { m: 'Barone Contanti', f: 'Baronessa Contanti', motto: 'Sigaro, cilindro e nessun rimorso', mottoF: 'Smeraldi, guanti bianchi e lacrime finte' },
  rendita: { m: 'Cavalier Rendita', f: 'Donna Rendita', motto: 'Vive di interessi dal 1962', mottoF: 'Ha un commercialista anche per il caffè' },
  dividendo: { m: 'Rag. Dividendo', f: 'Rag.ra Dividendo', motto: 'Arrotonda sempre per difetto. Per gli altri.', mottoF: 'Ha più fiducia nelle fatture che nelle persone' },
  startup: { m: 'Mister Startup', f: 'Miss Startup', motto: 'Rivoluziona il mercato. Anche se non sa bene quale.', mottoF: 'Perde milioni, vale miliardi' },
  cambiale: { m: 'Don Cambiale', f: 'Donna Cambiale', motto: 'La banca presta; la Famiglia espropria', mottoF: 'La sua parola vale più di un contratto' },
  bonus: { m: 'Zio Bonus', f: 'Zia Bonus', motto: 'Licenzia tutti, poi brinda', mottoF: 'Premia il dipendente dell’anno con un buono pasto. Scaduto ieri.' },
  plusvalenza: { m: 'Conte Plusvalenza', f: 'Contessa Plusvalenza', motto: 'Compra arte, vende amici', mottoF: 'Crede che quanto scritto nello statuto dei lavoratori sia un errore di stampa' },
};
// Riservati agli amministratori: una versione sola, e non li usano i bot.
export const RESERVED = {
  vip1: { m: 'Magnate Sponge', motto: 'Avanti SEMPRE, indietro MAI' },
  vip2: { m: 'Commendator Krogyn', motto: 'Neeeeeeeeervooo!!' },
};
const EVERYONE = { ...ROSTER, ...RESERVED };
const WHO = Object.keys(ROSTER);
export const FIGURES = [...WHO.map(w => `${w}-m`), ...WHO.map(w => `${w}-f`)];
export const nameOf = id => { const [who, sex] = id.split('-'); return EVERYONE[who][sex]; };
export const mottoOf = id => { const [who, sex] = id.split('-'), p = EVERYONE[who]; return (sex === 'f' && p.mottoF) || p.motto; };
export const VIPS = Object.keys(RESERVED).map(w => `${w}-m`);
export const KEEPERS = ['moneta', ...VIPS]; // chi può fare il Mercato
export const known = id => FIGURES.includes(id) || VIPS.includes(id);

// Quello chiesto, se è libero; altrimenti il primo libero, possibilmente dello stesso sesso.
export function freeFigure(taken, wanted) {
  if (!known(wanted)) wanted = FIGURES[0];
  const free = FIGURES.filter(id => !taken.includes(id));
  return !taken.includes(wanted) ? wanted : free.find(id => id.at(-1) === wanted.at(-1)) ?? free[0];
}

// Le partite iniziate prima che ci fossero i personaggi ne danno uno a ogni posto.
export const figureOf = (pub, uid) => pub.players[uid].figure ?? FIGURES[pub.seats.indexOf(uid) % FIGURES.length];
