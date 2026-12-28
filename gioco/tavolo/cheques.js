// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Gli assegni del turno: uno per azione. A ogni azione se ne strappa uno; passando, quelli rimasti volano via.
// Lo strappo finisce sempre prima di mostrare il turno di chi viene dopo, altrimenti l'ultimo non si vedrebbe.
import { play } from '../suoni/suoni.js';
const TEAR_MS = 1500;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const el = document.getElementById('turnInfo');

// Bordi dello strappo, in percentuale: la metà sinistra resta come matrice, la destra cade.
const EDGE = [[52, 0], [45, 14], [56, 28], [46, 43], [57, 57], [46, 72], [55, 86], [48, 100]];
const points = list => list.map(([x, y]) => `${x}% ${y}%`).join(',');
const LEFT = `polygon(0 0,${points(EDGE)},0 100%)`;
const RIGHT = `polygon(100% 0,${points(EDGE)},100% 100%)`;
const ART = `<svg viewBox="0 0 84 40" aria-hidden="true"><rect x="2" y="2" width="80" height="36" rx="3" fill="var(--paper)" stroke="var(--ink)" stroke-width="2.5"/>
  <path d="M5 34.5q3-3 6 0t6 0 6 0 6 0 6 0 6 0 6 0 6 0 6 0 6 0 6 0 6 0" fill="none" stroke="var(--ink)" stroke-width=".7" opacity=".55"/>
  <circle cx="14" cy="14" r="8" fill="#fffdf6" stroke="var(--ink)" stroke-width="1.6"/><path d="M10.5 10.5H17.5L13 18.5" fill="none" stroke="var(--ink)" stroke-width="2.4"/>
  <text x="26" y="10.5" font-size="6.2" font-weight="800" fill="var(--ink)">BANCA DEL 7</text>
  <rect x="26" y="13.5" width="51" height="11" fill="#fffdf6" stroke="var(--ink)" stroke-width="1.2"/><text x="51.5" y="22.3" text-anchor="middle" font-size="9" font-weight="800" fill="var(--ink)">1 AZIONE</text>
  <path d="M7 30.5H36" stroke="var(--ink)" stroke-width="1"/><path d="M46 31c3-7 5-5 4-1s3-5 5-3-1 4 2 2 3-4 5-2 2 2 4 1 4-2 8-2" fill="none" stroke="var(--ink)" stroke-width="1.4" stroke-linecap="round"/></svg>`;

let shown = null; // turno disegnato ora
let latest = null; // turno vero
let timer = 0;

const count = n => (n === 1 ? 'Ultima azione!' : n ? `${n} azioni rimaste` : 'Azioni finite');

function paint(t, { from = t.left, lost = false } = {}) {
  const cheque = i => {
    if (i < t.left) return `<i class="cheque">${ART}</i>`;
    if (i < from && lost) return `<i class="cheque lost" style="--i:${i - t.left}">${ART}</i>`;
    return `<i class="cheque used ${i < from ? 'tear' : ''}"><b style="clip-path:${LEFT}">${ART}</b>${i < from ? `<b class="falls" style="clip-path:${RIGHT}">${ART}</b>` : ''}</i>`;
  };
  const gone = from - t.left;
  el.innerHTML = `<div class="turn-who"><h3>${t.label}</h3>${t.total ? `<span class="${t.left === 1 ? 'last' : ''}">${count(t.left)}</span>` : ''}</div>
    ${t.total ? `<div class="cheques" role="img" aria-label="${t.left} azioni su ${t.total}">${Array.from({ length: t.total }, (_, i) => cheque(i)).join('')}
      ${gone > 0 ? `<em class="minus">−${gone} ${gone === 1 ? 'azione' : 'azioni'}${lost ? (gone === 1 ? ' persa' : ' perse') : ''}</em>` : ''}</div>` : ''}`;
}

const same = (a, b) => a.key === b.key && a.left === b.left && a.label === b.label && a.total === b.total;

// `settle`: lo strappo è finito, l'assegno usato diventa grigio.
function step(settle = false) {
  timer = 0;
  if (!latest || (shown && same(shown, latest))) return settle && paint(shown);
  const before = shown;
  const turnOver = before && before.key !== latest.key;
  const grown = before && !turnOver ? latest.total - before.total : 0; // un'azione guadagnata a metà turno
  const used = before && !turnOver && latest.left < before.left + grown;
  const animate = before && before.total && !calm.matches && !document.hidden && (used || (turnOver && before.left > 0));
  if (!animate) { shown = latest; return paint(shown); }
  shown = turnOver ? { ...before, left: 0 } : latest;
  paint(shown, { from: before.left + grown, lost: turnOver && latest.passed });
  play(turnOver && latest.passed ? 'whoosh' : 'tear');
  timer = setTimeout(step, TEAR_MS, true);
}

// `passed`: il turno precedente si è chiuso rinunciando alle azioni rimaste.
export function updateCheques({ key, label, left, base, passed }) {
  const before = latest?.key === key ? latest.total : 0;
  const total = left ? Math.max(base, left, before) : before; // il Mercato non ha azioni: niente assegni
  latest = { key, label, left, total, passed: passed || (latest?.key === key && latest.passed) };
  if (!timer) step();
}

export function resetCheques() {
  clearTimeout(timer);
  timer = 0;
  shown = latest = null;
}

// Anteprima per il banco di prova: poi torna tutto com'era.
export async function demoCheques(lost) {
  clearTimeout(timer);
  const now = latest;
  paint({ ...now, left: lost ? 0 : now.left - 1 }, { from: now.left, lost });
  play(lost ? 'whoosh' : 'tear');
  timer = setTimeout(() => { shown = null; step(); }, TEAR_MS);
  await new Promise(r => setTimeout(r, TEAR_MS + 300));
}
