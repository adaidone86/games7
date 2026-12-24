// I quattordici Capitalisti tra cui scegliere: sette personaggi, ognuno uomo (-m) o donna (-f).
// Per cambiare un nome o un motto basta cambiarlo qui.
export const ROSTER = {
  barone: { m: 'Barone Contanti', f: 'Baronessa Contanti', motto: 'Sigaro, cilindro e nessun rimorso' },
  rendita: { m: 'Cavalier Rendita', f: 'Donna Rendita', motto: 'Vive di interessi dal 1962' },
  dividendo: { m: 'Rag. Dividendo', f: 'Rag.ra Dividendo', motto: 'Conta tutto, soprattutto i tuoi' },
  startup: { m: 'Mister Startup', f: 'Miss Startup', motto: 'Perde milioni, vale miliardi' },
  cambiale: { m: 'Don Cambiale', f: 'Donna Cambiale', motto: 'Presta volentieri, riscuote meglio' },
  bonus: { m: 'Zio Bonus', f: 'Zia Bonus', motto: 'Licenzia tutti, poi brinda' },
  plusvalenza: { m: 'Conte Plusvalenza', f: 'Contessa Plusvalenza', motto: 'Compra arte, vende amici' },
};
const WHO = Object.keys(ROSTER);
export const FIGURES = [...WHO.map(w => `${w}-m`), ...WHO.map(w => `${w}-f`)];
export const nameOf = id => { const [who, sex] = id.split('-'); return ROSTER[who][sex]; };

// Quello chiesto, se è libero; altrimenti il primo libero, possibilmente dello stesso sesso.
export function freeFigure(taken, wanted) {
  if (!FIGURES.includes(wanted)) wanted = FIGURES[0];
  const free = FIGURES.filter(id => !taken.includes(id));
  return free.includes(wanted) ? wanted : free.find(id => id.at(-1) === wanted.at(-1)) ?? free[0];
}

// Le partite iniziate prima che ci fossero i personaggi ne danno uno a ogni posto.
export const figureOf = (pub, uid) => pub.players[uid].figure ?? FIGURES[pub.seats.indexOf(uid) % FIGURES.length];
