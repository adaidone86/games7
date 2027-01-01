// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Le carte scoperte: in "Tutte le carte" si vede solo il retro finché non si incontrano giocando.
//   a_{carta}       carta Azione giocata da te
//   m_{carta}       legge entrata in vigore in una tua partita (la MasSETTEria quando qualcuno ne diventa Membro)
//   p_{personaggio} partita iniziata con quel personaggio
//   f_{personaggio} partita finita, vinta o persa, con quel personaggio: con tutti si scoprono le carte riservate
// Su Firebase ognuno ha solo found/{uid}/{voce}: true. Si legge una volta all'accesso e ogni voce si scrive una volta
// sola: circa 1,5 KB a persona con tutto scoperto. Tutorial e Banco di prova non contano.
import { savedList } from './salvati.js';
import { FIGURES, VIPS, figureOf } from '../personaggi/roster.js';

const list = savedList('found', () => true);
export const loadFound = list.load;
export const forgetFound = list.forget;

// Ciò che si scopre guardando la partita com'è adesso.
export function foundIn(pub, uid) {
  const p = pub.players?.[uid];
  if (!p || p.left || !['playing', 'finished'].includes(pub.status)) return [];
  const who = figureOf(pub, uid);
  return [
    ...pub.ground.filter(c => c.uid === uid).map(c => `a_${c.key}`),
    p.chief && 'a_capo', // il Capo si gioca da solo appena pescato e non passa dal tavolo
    pub.market.active && `m_${pub.market.active}`,
    Object.values(pub.players).some(x => x.front?.massetteria) && 'm_massetteria',
    ...(FIGURES.includes(who) ? [`p_${who}`, (pub.status === 'finished' || p.broke) && `f_${who}`] : []),
  ].filter(Boolean);
}
export function discover(pub, uid) { if (list.all()) foundIn(pub, uid).forEach(list.add); }

export const finishedWith = (found = list.all()) => FIGURES.filter(id => found?.[`f_${id}`]).length;
export const isFound = (kind, key, found = list.all()) => (VIPS.includes(key) ? finishedWith(found) === FIGURES.length : !!found?.[`${{ action: 'a', market: 'm', figure: 'p' }[kind]}_${key}`]);
export const foundSig = () => Object.keys(list.all() ?? {}).length;
// Cosa fare per scoprirla, senza dire quale carta è.
export const howTo = (kind, reserved) => (reserved ? `Carta riservata: finisci una partita, vinta o persa, con tutti i ${FIGURES.length} personaggi. Sei a ${finishedWith()} su ${FIGURES.length}.`
  : { action: 'Da scoprire: gioca questa carta in una partita.', market: 'Da scoprire: deve entrare in vigore in una tua partita.', figure: 'Da scoprire: inizia una partita con questo personaggio.' }[kind]);
