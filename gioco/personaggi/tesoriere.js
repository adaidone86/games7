// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Il Tesoriere della MasSETTEria: incappucciato, barba bianca e chiave, sta dietro al forziere (vault.js).
// Le braccia "-lift", "-take" e "-give" si vedono solo mentre apre, incassa o consegna.
import { pen, HANDS, K, W, G } from './ink.js';

const hand = (p, m, k) => p.hand(m, HANDS[k][0], HANDS[k][1]);
function sleeve(p, pts, t = 32) {
  p.limbs([[pts, t]], { fill: K, line: W, w: 1.4 });
  const [a, b] = pts.slice(-2);
  p.limbs([[[[a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75], b], t + 5]], { fill: K, line: W, w: 1.4 }); // manica larga
}

export function sackSVG() {
  return `<path d="M-9 -17Q-28 2 -21 17Q0 26 21 17Q28 2 9 -17Z" fill="${G}" stroke="${K}" stroke-width="3" stroke-linejoin="round"/><path d="M-9 -17L-15 -28L-4 -24L2 -30L6 -24L15 -27L9 -17Z" fill="${G}" stroke="${K}" stroke-width="2.6" stroke-linejoin="round"/><path d="M-11 -17H11" stroke="${K}" stroke-width="4" stroke-linecap="round"/><text y="14" text-anchor="middle" font-size="25" font-weight="900" font-family="Arial,sans-serif" fill="${K}">7</text>`;
}

let drawn;
export function treasurer() { // riquadro 200 x 250
  if (drawn) return drawn;
  const p = pen('ts', 131);
  p.part('body', () => {
    const robe = p.blob([[22, 252], [28, 190], [44, 156], [72, 142], [124, 142], [152, 156], [168, 190], [174, 252]], { fill: K, line: W, w: 2 });
    p.cloth(robe, [26, 150, 80, 250]); p.cloth(robe, [120, 150, 172, 250], { skip: .35 });
    p.part('head', () => {
      const hood = p.blob([[36, 156], [34, 96], [48, 48], [80, 18], [112, 4], [120, 22], [146, 52], [160, 98], [158, 156], [98, 168]], { fill: K, line: W, w: 2 });
      p.cloth(hood, [36, 20, 74, 156]); p.cloth(hood, [130, 40, 160, 156], { skip: .3 });
      const face = p.blob([[60, 104], [62, 74], [78, 56], [98, 52], [118, 56], [133, 74], [136, 104], [98, 132]], { w: 2.6 });
      p.hatch(face, [116, 56, 136, 110], 1.2, 5);
      [[[74, 66], [98, 62], [120, 66]], [[82, 59], [98, 56], [112, 59]]].forEach(l => p.ink(l, 1.5));
      p.part('eyes', () => { for (const x of [82, 114]) { p.blob([[x - 9, 86], [x, 80], [x + 9, 86], [x, 92]], { w: 2 }); p.dot(x + 1, 86, 3.2); } });
      p.part('brows', () => { for (const s of [-1, 1]) p.blob([[98 + s * 8, 78], [98 + s * 18, 70], [98 + s * 34, 72], [98 + s * 40, 80], [98 + s * 26, 78]], { w: 2 }); });
      // barba a punta, lunga fin sul petto
      const beard = p.blob([[58, 100], [70, 108], [98, 108], [126, 108], [138, 100], [138, 128], [124, 160], [98, 196], [72, 160], [58, 128]], { w: 2.8 });
      p.hatch(beard, [104, 110, 138, 176], 1.9, 5, { len: 18 });
      [[[70, 118], [76, 146], [90, 172]], [[84, 126], [88, 150], [97, 180]], [[112, 128], [108, 152], [99, 182]]].forEach(l => p.ink(l, 1.6));
      p.part('laugh', () => p.raw(`<path d="M82 118Q98 124 114 118Q112 138 98 139Q84 138 82 118Z" fill="${K}"/><path d="M86 122Q98 127 110 122L108 127Q98 131 88 127Z" fill="${W}"/>`));
      for (const s of [-1, 1]) p.blob([[98, 107], [98 + s * 16, 104], [98 + s * 34, 112], [98 + s * 46, 104], [98 + s * 36, 121], [98 + s * 16, 119]], { w: 2.4 });
      p.blob([[92, 80], [104, 80], [108, 98], [116, 108], [104, 115], [88, 112], [86, 102]], { w: 2.6 }); // naso adunco
      p.ink([[90, 106], [94, 103], [97, 107]], 1.6);
    });
    // medaglione: il triangolo della loggia, con il 7
    p.ink([[62, 158], [78, 190], [98, 204]], 2.4, W, .8); p.ink([[136, 158], [118, 190], [98, 204]], 2.4, W, .8);
    p.raw(`<path d="M98 200L117 234H79Z" fill="${G}" stroke="${W}" stroke-width="3" stroke-linejoin="round"/><text x="98" y="230" text-anchor="middle" font-size="21" font-weight="900" font-family="Arial,sans-serif" fill="${K}">7</text>`);
  });
  // a riposo: una mano con la chiave, l'altra sul petto
  p.part('rest-l', () => { sleeve(p, [[42, 172], [18, 214], [50, 226]]); hand(p, [66, 224, 1.05, 78], 'fist'); });
  p.part('rest-r', () => {
    p.raw(`<g fill="none" stroke="${K}" stroke-width="11" stroke-linecap="round"><circle cx="150" cy="112" r="13"/><path d="M150 126V186M150 146H166M150 160H163"/></g><g fill="none" stroke="${G}" stroke-width="5.5" stroke-linecap="round"><circle cx="150" cy="112" r="13"/><path d="M150 126V186M150 146H166M150 160H163"/></g>`);
    sleeve(p, [[156, 176], [184, 214], [160, 204]]); hand(p, [150, 188, 1.05, -8, -1], 'fist');
  });
  p.part('lift', () => { sleeve(p, [[150, 172], [178, 146], [196, 108]]); hand(p, [203, 90, 1.05, 14, -1], 'open'); });
  p.part('take', () => { sleeve(p, [[46, 170], [20, 188], [2, 164]]); hand(p, [-6, 148, 1.05, -62], 'open'); });
  p.part('give', () => { sleeve(p, [[46, 170], [18, 176], [-6, 146]]); p.raw(`<g class="p-sack" transform="translate(-18 142) scale(1.25)">${sackSVG()}</g>`); hand(p, [-16, 116, 1.05, -28], 'fist'); });
  return drawn = `<defs>${p.defs.join('')}</defs>${p.out.join('')}`;
}
