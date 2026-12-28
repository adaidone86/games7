// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Riassunto delle partite aperte per la scheda "Partite" dell'amministratore: senza mani né mazzi.
//   tables/{codice}  { host, info, at }

const summary = s => JSON.stringify({ status: s.status, giro: s.giro, seats: s.seats.filter(u => !s.players[u].left), winner: s.winner ?? null });

export const tableEntry = (net, code, s) => ({ [`tables/${code}`]: { host: net.uid, info: summary(s), at: net.stamp() } });
// Da scrivere dopo una mossa: niente se il riassunto non cambia.
export const tableChange = (net, code, before, now) => (before && summary(before) === summary(now) ? {} : tableEntry(net, code, now));
