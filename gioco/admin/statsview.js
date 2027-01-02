// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Le schede Statistiche, Errori e Pareri dell'Amministrazione. I conti sono in stats.js.
import { ACTION_CARDS, MARKET_CARDS } from '../motore/cards.js';
import { nameOf } from '../personaggi/roster.js';
import { stepsFor } from '../tutorial/steps.js';
import { SPEAKERS } from '../tavolo/segreto.js';
import { count, monthOf, pick, summarize } from './stats.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = n => n.toLocaleString('it-IT', { maximumFractionDigits: 1 });
const pct = (a, b) => (b ? `${Math.round(100 * a / b)}%` : '–');
const FEW = 30; // sotto, le percentuali dicono poco

// Barre orizzontali di una sola serie: il valore è sempre scritto accanto.
function bars(title, rows, { note = '', of = Math.max(1, ...rows.map(r => r[1])) } = {}) {
  return `<section class="stat-block"><h3>${title}</h3>${note ? `<p class="muted">${note}</p>` : ''}${rows.length
    ? `<dl class="bars">${rows.map(([label, value, text = num(value), tip = '']) => `<div${tip ? ` title="${esc(tip)}"` : ''}><dt>${esc(label)}</dt><dd><i style="--v:${Math.min(1, value / of).toFixed(3)}"></i><b>${text}</b></dd></div>`).join('')}</dl>`
    : '<p class="muted">Ancora nessun dato.</p>'}</section>`;
}
const sorted = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
const share = (o, total) => sorted(o).map(([k, v]) => [k, v, `${v} (${pct(v, total)})`]);
const tile = (label, value, hint = '') => `<div class="tile"><span>${label}</span><b>${value}</b><small>${hint}</small></div>`;

const ENDS = { sette: 'Con 7 Setteh™', monete: 'Con 77 monete', ultimo: 'Ultimo rimasto', mercato: 'Vince il Mercato', nessuno: 'Non vince nessuno', abbandono: 'Gli altri hanno lasciato' };

function gamesHTML(d) {
  const when = count(d.falls, ([g]) => (g < 4 ? 'Giri 1-3' : g < 7 ? 'Giri 4-6' : g < 11 ? 'Giri 7-10' : g < 14 ? 'Giri 11-13' : 'Dal giro 14'));
  return `<div class="tiles-row">${tile('Partite', num(d.total), `${num(d.over)} finite`)}
      ${tile('Durata tipica', `${num(d.giri)} giri`, `${num(d.minutes)} minuti`)}
      ${tile('Interrotte', num(d.stopped), pct(d.stopped, d.total))}
      ${tile('Bancarotte', num(d.falls.length), `${num(d.total ? d.falls.length / d.total : 0)} a partita`)}</div>
    <div class="stat-grid">${bars('Come finiscono', share(Object.fromEntries(Object.entries(d.ends).map(([k, v]) => [ENDS[k] || k, v])), d.over))}
    ${bars('Chi inizia è avvantaggiato?', d.first.map((x, i) => [`${i + 1}° a giocare`, x.won / x.of, `${pct(x.won, x.of)} <small>attesa ${pct(x.fair, x.of)}</small>`, `${x.won} vittorie su ${x.of} partite`]),
      { of: Math.max(.01, ...d.first.map(x => x.won / x.of)), note: 'Quante partite vince ogni posto. "Attesa" è il valore di una partita equilibrata.' })}
    ${bars('Quando si fallisce', ['Giri 1-3', 'Giri 4-6', 'Giri 7-10', 'Giri 11-13', 'Dal giro 14'].filter(k => when[k]).map(k => [k, when[k], `${when[k]} (${pct(when[k], d.falls.length)})`]))}
    ${bars('Perché si fallisce', share(count(d.falls, f => f[1]), d.falls.length).slice(0, 8))}
    ${bars('A che giro qualcuno lascia', Object.entries(count(d.quits, g => g)).map(([g, v]) => [`Giro ${g}`, v]))}
    ${d.supers.of ? bars('S.U.P.e.R. Mercato', [['Partite vinte', d.supers.won, `${d.supers.won} su ${d.supers.of} (${pct(d.supers.won, d.supers.of)})`]], { of: d.supers.of }) : ''}</div>`;
}

function cardsHTML(d) {
  const rows = ACTION_CARDS.map(c => ({ ...c, ...(d.cards[c.key] || { played: 0, thrown: 0, by: 0, won: 0, fair: 0 }) })).filter(c => !c.auto)
    .sort((a, b) => b.played - a.played || b.thrown - a.thrown);
  const top = Math.max(1, ...rows.map(r => Math.max(r.played, r.thrown)));
  const cell = v => `<td class="meter"><i style="width:${70 * v / top}%"></i><b>${num(v)}</b></td>`;
  const laws = MARKET_CARDS.filter(c => c.key !== 'massetteria').map(c => [c.name, d.laws[c.key] || [0, 0, 0]]).sort((a, b) => b[1][0] - a[1][0]);
  const [used, refused] = d.capro;
  return `<h3>Carte Azione</h3><p class="muted">Contano solo le mosse delle persone. "Vince" dice quante volte vince chi l'ha giocata; tra parentesi il valore atteso se la carta non cambiasse nulla.</p>
    <div class="stat-table"><table><thead><tr><th>Carta</th><th>Giocata</th><th>Scartata</th><th>Vince</th></tr></thead><tbody>${rows.map(r =>
      `<tr><th scope="row">${esc(r.name)} <small>×${r.copies}</small></th>${cell(r.played)}${cell(r.thrown)}<td title="${r.won} su ${r.by}">${r.by ? `${pct(r.won, r.by)} <small>(${pct(r.fair, r.by)})</small>` : '–'}</td></tr>`).join('')}</tbody></table></div>
    <p>Capro Espiatorio: usato <b>${used}</b> volte, rifiutato <b>${refused}</b>.</p>
    <h3>Leggi del Mercato</h3>
    <div class="stat-table"><table><thead><tr><th>Legge</th><th>Uscita</th><th>Giri in vigore</th><th>Bancarotte</th></tr></thead><tbody>${laws.map(([name, [t, g, b]]) =>
      `<tr><th scope="row">${esc(name)}</th><td>${num(t)}</td><td>${t ? `${num(g / t)} <small>di media</small>` : '–'}</td><td>${num(b)}</td></tr>`).join('')}</tbody></table></div>`;
}

function useHTML(d, uso) {
  const v = k => uso[k] || 0;
  const group = (title, list, note) => bars(title, list.map(([k, label]) => [label, v(k)]).filter(r => r[1]), { note });
  const funnel = (n, name, seven) => {
    const steps = stepsFor(seven);
    const start = v(`tut${n}_1`);
    return bars(name, start ? steps.map((s, i) => [`${i + 1}. ${s.title.replace(/&[a-z]+;/g, ' ')}`, v(`tut${n}_${i + 1}`), `${v(`tut${n}_${i + 1}`)} (${pct(v(`tut${n}_${i + 1}`), start)})`]) : [],
      { of: Math.max(1, start), note: start ? `Iniziato ${start} volte, finito ${v(`tut${n}_${steps.length}`)}. Dove la barra cala, lì si sono fermati.` : '' });
  };
  // chi ha toccato i personaggi che parlano, e a che frase si è fermato
  const talkers = Object.values(SPEAKERS).filter(s => s.lines.length);
  const found = (s, i) => v(`seg_${s.key}_${i}`);
  const ends = s => found(s, s.lines.length);
  const all = v('seg_tutti'), touched = Math.max(1, ...talkers.map(s => found(s, 1)));
  const secrets = bars('Chi tocca i personaggi', talkers.map(s => [s.name, found(s, 1)]), { of: touched, note: 'Su quanti dispositivi è stato toccato almeno una volta durante una partita.' })
    + bars('Chi ha visto tutte le frasi', [...talkers.map(s => [`${s.name} (${s.lines.length})`, ends(s), found(s, 1) ? `${ends(s)} su ${found(s, 1)} (${pct(ends(s), found(s, 1))})` : '0']), ['Tutti e quattro', all]], { of: touched, note: 'Su quanti lo hanno toccato. Tra parentesi, quante frasi ha. Ogni dispositivo conta una volta.' })
    + talkers.filter(s => s.lines.length > 1 && found(s, 1)).map(s => bars(`Dove si fermano: ${s.name}`, s.lines.map((text, i) => [`${i + 1}. ${text}`, found(s, i + 1), `${found(s, i + 1)} (${pct(found(s, i + 1), found(s, 1))})`, text]), { of: found(s, 1) })).join('');
  return `<div class="tiles-row">${tile('Visite', num(v('apre')))}${tile('Da telefono', pct(v('tel'), v('tel') + v('pc')))}${tile('Con l\'app', pct(v('app'), v('app') + v('web')))}${tile('Contro i bot', num(d.solo), 'partite da soli')}</div>
    <div class="stat-grid">${group('Sezioni aperte', [['regolamento', 'Regolamento'], ['galleria', 'Tutte le carte'], ['trofei', 'Trofei'], ['aiuto', 'Aiuto acceso'], ['opzioni', 'Opzioni'], ['novita', 'Novità delle versioni'], ['installa', 'Installa l\'app']].sort((a, b) => v(b[0]) - v(a[0])))}
    ${group('Aspetto delle carte', [['carte_gioco', 'Inchiostro 1'], ['carte_inchiostro', 'Inchiostro 2'], ['carte_originali', 'Prototipo 1'], ['carte_originali2', 'Prototipo 2']], 'Quello scelto a ogni visita.')}
    ${bars('Personaggi più scelti', share(Object.fromEntries(sorted(d.figures).slice(0, 8).map(([k, n]) => [nameOf(k), n])), Object.values(d.figures).reduce((a, b) => a + b, 0)))}
    ${funnel(6, 'Tutorial da 2 a 6', false)}${funnel(7, 'Tutorial in 7', true)}${secrets}</div>`;
}

const SECTIONS = { partite: 'Partite', carte: 'Carte', uso: 'Uso del gioco' };

export function statsHTML({ games, uso }, f) {
  const now = new Date();
  const month = f.period === 'mese' ? monthOf(now) : f.period === 'scorso' ? monthOf(new Date(now.getFullYear(), now.getMonth() - 1, 1)) : null;
  const d = summarize(pick(games, { month, n: f.n, who: f.who }));
  const hidden = games.length - d.total;
  const used = {};
  for (const [m, list] of Object.entries(uso)) if (!month || m === month) for (const [k, v] of Object.entries(list)) used[k] = (used[k] || 0) + v;
  const select = (key, label, options) => `<label>${label}<select data-filter="${key}">${options.map(([k, t]) => `<option value="${k}" ${k === f[key] ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  return `<div class="stat-filters"><div class="row" role="group" aria-label="Sezione">${Object.entries(SECTIONS).map(([k, t]) => `<button class="btn small ${k === f.sub ? 'primary' : ''}" data-act="statsTab" data-tab="${k}" aria-pressed="${k === f.sub}">${t}</button>`).join('')}</div>
      ${select('period', 'Periodo', [['sempre', 'Sempre'], ['mese', 'Questo mese'], ['scorso', 'Mese scorso']])}
      ${select('n', 'Giocatori', [['', 'Tutti'], ...[2, 3, 4, 5, 6, 7].map(n => [String(n), `In ${n}`])])}
      ${select('who', 'Partite', [['tutte', 'Tutte'], ['persone', 'Solo persone'], ['bot', 'Con i bot']])}</div>
    <p class="${d.total < FEW ? 'few' : 'muted'}">${d.total === 1 ? 'Calcolato su 1 partita.' : `Calcolato su ${d.total} partite.`}${hidden ? ` ${hidden === 1 ? '1 partita nascosta' : `${hidden} partite nascoste`} dai filtri.` : ''}${d.total < FEW ? ` Sotto le ${FEW} le percentuali sono solo indicative.` : ''}${f.sub === 'uso' ? ' Visite, sezioni, tutorial e frasi segrete dipendono solo dal periodo.' : ''}</p>
    ${f.sub === 'carte' ? cardsHTML(d) : f.sub === 'uso' ? useHTML(d, used) : gamesHTML(d)}
    ${games.length || Object.keys(uso).length ? '<div class="row wipe"><button class="btn small danger" data-act="clearStats">Azzera tutte le statistiche</button><span class="muted">Partite, carte e uso del gioco. Non si possono recuperare.</span></div>' : ''}`;
}

const PLACES = { login: 'accesso', waiting: 'attesa di approvazione', home: 'home', gallery: 'Tutte le carte', admin: 'Amministrazione', lobby: 'sala d\'attesa', game: 'partita', avvio: 'avvio' };

export function errorsHTML(errors, when, userName) {
  const whom = who => Object.entries(who || {}).sort((a, b) => b[1] - a[1]).map(([id, at]) => `${esc(userName(id))} (${when(at)})`).join(', ');
  const list = Object.entries(errors).sort((a, b) => b[1].at - a[1].at);
  return `<p class="muted">Errori capitati ai giocatori, raccolti da soli. "Risolto" toglie la riga: se ricapita, torna.</p>${list.map(([id, e]) =>
    `<div class="user-row"><div class="grow"><b>${esc(e.text)}</b><div>${e.n === 1 ? '1 volta' : `${e.n} volte`} · ${esc(PLACES[e.where] || e.where)} · ${esc(e.device)}</div>
      <div>${e.who ? `Capitato a: ${whom(e.who)}` : 'Giocatore non registrato'}</div>
      <div class="muted">Versione ${esc(e.v)}, ultima volta ${when(e.at)}</div></div><button class="btn small" data-act="fixError" data-id="${esc(id)}">Risolto</button></div>`).join('') || '<p>Nessun errore registrato.</p>'}`;
}

export function feedbackHTML(feedback, userName, when) {
  const list = Object.entries(feedback).sort((a, b) => b[1].at - a[1].at);
  const up = list.filter(([, x]) => x.vote === 1).length;
  return `<div class="tiles-row">${tile('Pollice in su', up, pct(up, list.length))}${tile('Pollice in giù', list.length - up, pct(list.length - up, list.length))}</div>${list.map(([id, x]) =>
    `<div class="user-row"><div class="grow"><b>${x.vote === 1 ? 'Gli piace' : 'Non gli piace'}</b> · ${esc(userName(id))}${x.text ? `<p class="opinion">${esc(x.text)}</p>` : ''}
      <div class="muted">Versione ${esc(x.v)}, ${when(x.at)}</div></div><button class="btn small danger" data-act="dropFeedback" data-id="${esc(id)}">Elimina</button></div>`).join('') || '<p>Nessuno ha ancora dato un parere.</p>'}${list.length ? '<div class="row wipe"><button class="btn small danger" data-act="clearFeedback">Azzera tutti i pareri</button><span class="muted">Non si possono recuperare.</span></div>' : ''}`;
}
