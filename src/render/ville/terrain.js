// Le sol de la ville à l'encre : l'herbe, le sous-bois derrière l'enceinte, la terre battue de la place et
// ses sentes, le pavé quand la ville est grande. Le site du camp s'y lit (un gué, des dalles de ruine), la
// saison aussi (neige, feuilles, fleurs). Mesures en centimètres, dans le cadre de l'étape. Aucune règle.

import { TAU, trace, ruban, ell, alea } from '../encre.js';
import { rect } from './outils.js';

const PLAT = { trait: 0, ombre: 0, eclat: 0 };

/** Le gué : la rivière coupe le coin avant droit du cadre, des pierres la traversent. */
function gue(S, W, H, h) {
  const a = [W - 700, H + 30], b = [W + 30, H - 420], lit = [[a[0], a[1]], [W - 460, H - 110, 1], [W - 210, H - 250, 1], [b[0], b[1]], [W + 30, H + 30]];
  S.forme(trace([[a[0] - 70, a[1]], [W - 510, H - 150, 1], [W - 240, H - 300, 1], [b[0], b[1] - 60], [W + 30, H + 30]]), 'terre', PLAT);
  S.forme(trace(lit), 'eau', PLAT);
  for (let i = 0; i < 16; i++) { const t = h(), x = a[0] + (b[0] - a[0]) * t + 90 + h() * 220, y = a[1] + (b[1] - a[1]) * t + 60 + h() * 120; if (x < W && y < H) S.trait(trace([[x - 30, y], [x - 10, y - 6, 1], [x + 12, y, 1], [x + 34, y - 5]], false), 1.6, '#5d7a8c'); }
  for (let i = 0; i < 6; i++) { const t = 0.2 + i * 0.1, x = a[0] + (b[0] - a[0]) * t + 150 + (i % 2) * 26, y = a[1] + (b[1] - a[1]) * t + 96 + (i % 2) * 20; S.forme(ell(x, y, 34 + h() * 14, 13 + h() * 5), i % 2 ? 'pierre' : 'pierreSombre', { trait: 1.1, decal: 4, eclat: 0 }); }
}
/** Les dalles d'une ancienne salle, à demi enterrées. */
function dalles(S, x0, y0, h) {
  for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) {
    if (h() < 0.3) continue;
    const x = x0 + c * 62 + r * 20 + h() * 6, y = y0 + r * 31;
    S.forme(trace([[x, y], [x + 52, y - 2], [x + 58, y + 22], [x + 4, y + 24]]), 'dalle', { trait: 0.9, decal: 3, eclat: 0 });
  }
}

/**
 * Peint le sol d'une étape. cadre : { l, h } ; t : { lisiere (où finit le sous-bois), feu [x, y], terre [x, y, rx,
 * ry] (la place), sentes et rues [[points, demi-largeur]], pave { x, y, rx, ry } ou rien, saison, site, graine }.
 */
export function peindreTerrain(S, { l: W, h: H }, { lisiere, feu, terre: [tx, ty, trx, tr], sentes = [], rues = [], pave = null, saison = 'ete', site = null, ruines = [], graine = 5 }) {
  const h = alea(graine), k = (W * H) / 1.2e6, hiver = saison === 'hiver';
  const tache = (x, y, rx, ry, m, rot = 0) => S.forme(ell(x, y, rx, ry, rot), m, PLAT);
  S.forme(rect(-20, -20, W + 40, H + 40), 'herbe', PLAT);
  for (let i = 0; i < 46 * k; i++) tache(h() * W, lisiere + h() * (H - lisiere), 60 + h() * 130, 16 + h() * 30, i % 3 ? 'herbeSombre' : saison === 'automne' ? 'ble' : 'herbeClaire', (h() - 0.5) * 14);
  if (hiver) for (let i = 0; i < 60 * k; i++) tache(h() * W, lisiere + h() * (H - lisiere), 70 + h() * 150, 18 + h() * 30, 'neige', (h() - 0.5) * 10);
  const bord = [[-20, -20], [W + 20, -20], [W + 20, lisiere - 10]];
  for (let x = W - 90; x > 0; x -= 180) bord.push([x, lisiere + (h() - 0.5) * 36, 1]);
  S.forme(trace([...bord, [-20, lisiere]]), 'sousBois', PLAT);
  if (site === 'gue') gue(S, W, H, h);
  // la terre battue de la place, ses sentes
  tache(tx, ty, trx, tr, 'terre');
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; tache(tx + Math.cos(a) * trx * 0.97, ty + Math.sin(a) * tr * 0.95, 50 + h() * 80, 16 + h() * 22, 'terre'); }
  for (const [pts, w] of sentes) S.forme(ruban(pts, pts.map(() => w)), 'terre', PLAT);
  tache(tx, ty, trx * 0.62, tr * 0.6, 'terreClaire');
  for (let i = 0; i < 30 * k; i++) tache(tx + (h() - 0.5) * trx * 1.7, ty + (h() - 0.5) * tr * 1.6, 14 + h() * 34, 5 + h() * 9, i % 2 ? 'terreClaire' : 'herbeSombre');
  for (const [x, y] of ruines) dalles(S, x, y, h);
  if (pave) {
    tache(pave.x, pave.y, pave.rx, pave.ry, 'pave');
    for (const [pts, w] of rues) S.forme(ruban(pts, pts.map(() => w)), 'pave', PLAT);
    const pierre = (x, y, i) => (i % 4 === 0 ? tache(x, y, 16 + h() * 10, 7 + h() * 4, 'paveSombre') : S.pli(trace([[x - 14, y], [x - 6, y - 7, 1], [x + 8, y - 6, 1], [x + 15, y + 1]], false), 1.1));
    for (const [pts, w] of rues) for (let j = 0; j + 1 < pts.length; j++) {
      const [a, b] = [pts[j], pts[j + 1]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / long, ny = (b[0] - a[0]) / long;
      for (let i = 0; i < long / 9; i++) { const t = h(), e = (h() - 0.5) * 1.7 * w; pierre(a[0] + (b[0] - a[0]) * t + nx * e, a[1] + (b[1] - a[1]) * t + ny * e, i); }
    }
    for (let i = 0; i < 1100; i++) {
      const x = pave.x + (h() - 0.5) * 2 * pave.rx, y = pave.y + (h() - 0.5) * 2 * pave.ry;
      if (((x - pave.x) / pave.rx) ** 2 + ((y - pave.y) / pave.ry) ** 2 > 0.9) continue;
      pierre(x, y, i);
    }
  }
  tache(feu[0], feu[1], 96, 32, 'cendre');
  // les touffes, les cailloux, ce que la saison sème
  const surTerre = (x, y) => ((x - tx) / trx) ** 2 + ((y - ty) / tr) ** 2 < 1;
  const semis = saison === 'automne' ? ['ocre', 'tuile', 'ble'] : saison === 'printemps' ? ['os', 'or', 'rouge'] : null;
  for (let i = 0; i < 230 * k; i++) {
    const x = h() * W, y = lisiere + 20 + h() * (H - lisiere - 10); if (surTerre(x, y)) continue;
    S.forme(trace([[x - 5, y], [x - 8, y - 12], [x - 2, y - 4], [x, y - 17], [x + 2, y - 4], [x + 8, y - 11], [x + 5, y]]), hiver ? 'herbeSombre' : i % 3 ? 'herbeClaire' : 'mousse', PLAT);
    if (semis && i % 2) tache(x + 16, y - 3, 4.5, 3.2, semis[i % 3]);
  }
  for (let i = 0; i < 70 * k; i++) tache(h() * W, lisiere + 20 + h() * (H - lisiere), 4 + h() * 6, 3 + h() * 3, i % 2 ? 'pierre' : 'pierreSombre');
  // le fond se perd, le premier plan aussi
  S.ombrer(rect(-20, -20, W + 40, lisiere + 110), 0.26); S.ombrer(rect(-20, -20, W + 40, lisiere), 0.34); S.ombrer(rect(-20, H - 80, W + 40, 110), 0.2);
}
