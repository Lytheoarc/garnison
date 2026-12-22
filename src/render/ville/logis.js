// Le logis : une maison paramétrée, de face (pignon) ou de côté (le toit nous fait face), à pans de bois ou
// en pierre, avec ou sans étage. Presque toutes les bâtisses de la ville (batisses.js) sont un logis et ce
// qu'elles ont en propre : une enseigne, un four, un auvent. Mesures en centimètres, origine au milieu du pied
// de la façade ; la profondeur fuit vers la droite. Aucune forme ne s'éloigne de plus de 999 cm de son origine :
// au-delà, les trames de l'encre ne portent plus. Aucune règle : seulement du dessin.

import { TAU, trace, ruban, ell, mel, alea } from '../encre.js';
import { VITRE, NOIR, rect, ligne, arche, vitre } from './outils.js';

export const TR = 2.6; // le trait des bâtisses, plus appuyé que celui des objets : il doit tenir de loin
export const fuite = (p) => [p * 0.8, -p * 0.22];
export const vers = (a, v, k = 1) => [a[0] + v[0] * k, a[1] + v[1] * k];

/** Des lits de chaume, de tuiles ou d'ardoises : n traits entre le faîte (a0 a1) et l'égout (b0 b1). */
export function lits(S, a0, a1, b0, b1, n) { for (let i = 1; i <= n; i++) S.pli(ligne(mel(a0, b0, i / (n + 1)), mel(a1, b1, i / (n + 1))), 1.5); }
/** Des joints de pierre semés dans un rectangle. */
export function joints(S, x0, y0, x1, y1, n, h) {
  for (let i = 0; i < n; i++) { const x = x0 + h() * Math.max(1, x1 - x0 - 48), y = y0 + h() * (y1 - y0); S.pli(ligne([x, y], [x + 26 + h() * 22, y]), 1.3); if (h() < 0.6) S.pli(ligne([x + 12, y], [x + 12, y + 22]), 1.1); }
}
export const poutre = (S, pts, w = 8, loin = 0) => S.forme(ruban(pts, pts.map(() => w)), 'colombage', { trait: 1.3, decal: 2.4, loin });
export function fenetre(S, [x, y, w = 54, h = 72], loin = 0) { S.forme(rect(x - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12), 'colombage', { trait: 1.3, decal: 2.4, loin }); S.noir(rect(x - w / 2, y - h / 2, w, h)); }
export function porte(S, { x = 0, y = 0, l = 96, h = 204, arc = false, pierre = false, double = false }, loin = 0) {
  const forme = (dl, dh) => (arc ? arche(x, y, l + dl, h + dh) : rect(x - (l + dl) / 2, y - h - dh, l + dl, h + dh));
  S.forme(forme(18, 10), pierre ? 'pierreSombre' : 'colombage', { trait: 1.6, decal: 3, loin });
  S.forme(forme(0, 0), 'boisSombre', { trait: 1.2, decal: 7, loin });
  for (let i = 1; i < 4; i++) S.pli(ligne([x - l / 2 + (i * l) / 4, y - 6], [x - l / 2 + (i * l) / 4, y - h + (arc ? l * 0.42 : 8)]), i === 2 && double ? 2.2 : 1);
  S.forme(ell(x + (double ? 14 : l * 0.3), y - h * 0.46, 5, 5), 'fer', { trait: 0.8, decal: 1.5, metal: true });
}
/** Une torchère au mur : son fer. Sa braise et sa flamme se posent à part (vif, flammes). */
export const torchere = (S, x, y) => { S.forme(ruban([[x, y + 60], [x, y + 16]], [4, 4]), 'bois', { decal: 2, trait: 1 }); S.forme(rect(x - 11, y, 22, 18), 'fer', { decal: 2, metal: true, trait: 1 }); };

// ---------------------------------------------------------------- le logis : une maison, de face ou de côté

/** Les mesures d'un logis. pignon : la façade est le pignon (le faîte fuit) ; sinon le toit nous fait face. */
function mesures(o) {
  const q = { l: 400, hm: 250, hr: 210, p: 340, etage: 0, mur: 'torchis', toit: 'chaume', pans: true, pignon: true, cheminee: 0.55, fenetres: [], porte: null, loin: 0, graine: 3, ...o };
  const H = q.hm + q.etage, v = fuite(q.p);
  const C = q.pignon ? [0, -H - q.hr] : [-q.l / 2 + v[0] / 2, -H - q.hr + v[1] / 2];
  const F = q.pignon ? vers(C, v) : [q.l / 2 + v[0] / 2, C[1]];
  return { ...q, H, v, d: 24, C, F, souche: q.cheminee == null ? null : mel(C, F, q.cheminee) };
}
function facade(S, m) {
  const { l, hm, H, hr, loin, etage } = m, h = alea(m.graine + 7);
  if (m.pans) {
    for (const x of [-l / 2 + 9, l / 2 - 9]) poutre(S, [[x, 0], [x, -H]], 9, loin);
    for (const k of m.poteaux ?? [-0.2, 0.2]) poutre(S, [[l * k, 0], [l * k, -H]], 7, loin);
    poutre(S, [[-l / 2, -H], [l / 2, -H]], 9, loin);
    poutre(S, [[-l / 2, -hm * 0.5], [l / 2, -hm * 0.5]], 6, loin);
    for (const s of [-1, 1]) poutre(S, [[s * (l / 2 - 12), -hm * 0.97], [s * (l * 0.2 + 4), -hm * 0.53]], 6, loin);
    if (etage) { poutre(S, [[-l / 2 - 8, -hm], [l / 2 + 8, -hm]], 11, loin); poutre(S, [[-l / 2, -hm - etage * 0.5], [l / 2, -hm - etage * 0.5]], 6, loin); }
    if (m.pignon) { poutre(S, [[0, -H], [0, -H - hr + 16]], 7, loin); for (const s of [-1, 1]) poutre(S, [[s * l * 0.26, -H], [0, -H - hr * 0.56]], 6, loin); }
  } else if (m.mur === 'planche') { for (let x = -l / 2 + 34; x < l / 2 - 10; x += 34 + h() * 10) S.pli(ligne([x, -6], [x + (h() - 0.5) * 3, -H + 8]), 1.1); }
  else joints(S, -l / 2 + 10, -H + 14, l / 2 - 10, -14, Math.round((l * H) / 5200), h);
  for (let i = 0; i < 3; i++) S.ombrer(ell((h() - 0.5) * l * 0.6, -20 - h() * H * 0.8, 30 + h() * 40, 12 + h() * 14), 0.1);
  if (m.porte) porte(S, m.porte, loin);
  for (const f of m.fenetres) fenetre(S, f, loin);
}
function logis(S, m) {
  const { l, H, v, d, C, F, mur, toit, loin, souche } = m, o = (decal, plus = 0) => ({ trait: TR, decal, loin: loin + plus });
  const cheminee = () => { if (!souche) return; const [x, y] = souche; S.forme(rect(x - 24, y - 100, 48, 130), 'pierreSombre', o(8, 0.1)); S.forme(rect(x - 31, y - 112, 62, 18), 'pierre', o(3, 0.1)); };
  const cote = [[l / 2, 0], [l / 2 + v[0], v[1]], [l / 2 + v[0], -H + v[1]]];
  if (m.pignon) {
    const E = [l / 2 + d, -H + d * 0.7], G = [-l / 2 - d, -H + d * 0.7];
    S.forme(trace([...cote, [l / 2, -H]]), mur, o(14, 0.34));
    S.forme(trace([C, F, vers(E, v), E]), toit, o(16, 0.18)); lits(S, C, F, E, vers(E, v), 4);
    cheminee();
    S.forme(trace([[-l / 2, 0], [-l / 2, -H], C, [l / 2, -H], [l / 2, 0]]), mur, o(16));
    facade(S, m);
    S.forme(ruban([G, C], [10, 10]), 'colombage', o(3)); S.forme(ruban([C, E], [10, 10]), 'colombage', o(3));
  } else {
    const E = [l / 2 + d, -H + 12], G = [-l / 2 - d, -H + 12], C2 = [C[0] - 12, C[1]], F2 = [F[0] + 12, F[1]];
    S.forme(trace([...cote, F, [l / 2, -H]]), mur, o(14, 0.34));
    cheminee();
    S.forme(rect(-l / 2, -H, l, H), mur, o(16));
    facade(S, m);
    S.forme(trace([G, E, F2, C2]), toit, o(18)); lits(S, C2, F2, G, E, 4);
  }
}
/**
 * Fabrique une bâtisse autour d'un logis. base : ses mesures (ou une fonction des options) ; extra : ce qu'elle a
 * en propre (boite, apres : son dessin par-dessus le logis, vif, feux, flammes), chaque fois d'après ses mesures.
 * Une bâtisse éteinte (abîmée) n'a ni lumière ni fumée.
 */
export function batisse(base, extra = {}) {
  const lire = (o = {}) => mesures({ ...(typeof base === 'function' ? base(o) : base), ...o });
  return {
    boite(o) { const m = lire(o), b = [-m.l / 2 - m.d - 14, -(m.H + m.hr) - 130, m.l / 2 + m.v[0] + m.d + 14, 34]; return extra.boite ? extra.boite(b, m) : b; },
    ombre(o) { const m = lire(o); return [(m.l + m.v[0]) * 0.56, 36, m.v[0] * 0.4, -8]; },
    dessin(S, o) { const m = lire(o); logis(S, m); extra.apres?.(S, m); },
    vif(ctx, o, x) { const m = lire(o); if (m.eteinte) return; m.fenetres.forEach((f) => vitre(ctx, f)); extra.vif?.(ctx, m, x); },
    feux(o) { const m = lire(o), f = m.fenetres[0]; return m.eteinte ? [] : [...(f ? [{ x: f[0], y: f[1] + 30, r: 400, f: 0.5, g: m.graine % 4 }] : []), ...(extra.feux?.(m) ?? [])]; },
    fumees(o) { const m = lire(o); return m.souche && m.fume !== false && !m.eteinte ? [{ x: m.souche[0], y: m.souche[1] - 112 }] : []; },
    flammes(o) { const m = lire(o); return m.eteinte ? [] : extra.flammes?.(m) ?? []; },
  };
}
export const SORTES = {
  chaumiere: { l: 380, hm: 240, hr: 220, p: 330, porte: { x: -70 }, fenetres: [[84, -128]] },
  longere: { pignon: false, l: 520, hm: 232, hr: 200, p: 300, porte: { x: -130 }, fenetres: [[20, -128], [160, -128]] },
  bourgeoise: { l: 400, hm: 262, etage: 236, hr: 232, p: 340, toit: 'tuile', porte: { x: -78 }, fenetres: [[84, -134], [-92, -384], [84, -384]] },
  pierre: { pignon: false, l: 480, hm: 262, etage: 228, hr: 212, p: 320, mur: 'pierre', pans: false, toit: 'ardoise', porte: { x: 120, arc: true, pierre: true }, fenetres: [[-130, -134], [-10, -134], [-150, -374], [-10, -374], [130, -374]] },
};
/** Une vitre ronde éclairée : un oculus. */
export const oculus = (ctx, x, y, r) => { ctx.fillStyle = VITRE[0]; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.fillStyle = VITRE[1]; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, TAU); ctx.fill(); ctx.fillStyle = NOIR; ctx.fillRect(x - 2, y - r, 4, r * 2); ctx.fillRect(x - r, y - 2, r * 2, 4); };
