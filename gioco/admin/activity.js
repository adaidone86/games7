// Registro delle attività e riassunto delle partite, letti solo dall'amministratore.
//   log/{id}         { uid, type, at, who?, code? }: chi ha fatto cosa
//   tables/{codice}  { host, info, at }: partite aperte, senza mani né mazzi

export function logEntry(net, type, extra = {}) {
  return { [`log/${net.newId('log')}`]: { uid: net.uid, type, at: net.stamp(), ...extra } };
}

const summary = s => JSON.stringify({ status: s.status, giro: s.giro, seats: s.seats.filter(u => !s.players[u].left), winner: s.winner ?? null });

// Le scritture per l'amministratore dovute a una mossa: di solito nessuna.
export function track(net, code, before, now) {
  const patch = {};
  const add = (type, who) => Object.assign(patch, logEntry(net, type, who ? { code, who } : { code }));
  if (!before) add('crea');
  else {
    for (const u of now.seats) if (!before.players[u] && !now.players[u].bot) add('entra', u);
    for (const u of before.seats) if (!before.players[u].bot && (!now.players[u] || (now.players[u].left && !before.players[u].left))) add('esce', u);
    if (before.status !== now.status) {
      if (now.status === 'playing') add('avvia');
      else add('fine', typeof now.winner === 'string' ? now.winner : null);
    }
  }
  if (!before || summary(before) !== summary(now)) Object.assign(patch, tableEntry(net, code, now));
  return patch;
}

export const tableEntry = (net, code, s) => ({ [`tables/${code}`]: { host: net.uid, info: summary(s), at: net.stamp() } });
