// Le corps d'un personnage à l'encre illustrée : son squelette posé (gabarit, posture, pose), ses
// jambes, ses bras, ses mains, son habit et ce qui coiffe ses épaules. Chaque pièce se dessine de
// face comme de dos. Aucune règle : seulement du dessin.

import { pol, tourner, plus, mel, trace, ruban, ell } from './encre.js';

/** Les mesures de chaque gabarit, en unités du dessin : un humain debout en fait environ 180. `arme` : la carrure de ce qu'il tient. */
const GABARITS = {
  humain: { jambe: 84, torse: 58, cou: 4, tete: 14.4, epaule: 27, bassin: 14.5, bras: 64, cuisse: 10.5, mollet: 7.2, biceps: 8.4, poignet: 6, main: 7.8 },
  maigre: { jambe: 96, torse: 60, cou: 6, tete: 13.6, epaule: 22, bassin: 11.5, bras: 74, cuisse: 8, mollet: 5.8, biceps: 6.2, poignet: 4.8, main: 7 },
  decharne: { jambe: 88, torse: 56, cou: 6, tete: 14.4, epaule: 22, bassin: 11, bras: 70, cuisse: 7, mollet: 5, biceps: 5.5, poignet: 4.5, main: 6.5 },
  elfe: { jambe: 96, torse: 58, cou: 6, tete: 13.2, epaule: 23, bassin: 12, bras: 68, cuisse: 8.6, mollet: 6, biceps: 6.6, poignet: 5, main: 7 },
  nain: { arme: 0.92, jambe: 46, torse: 52, cou: 2, tete: 15.6, epaule: 31, bassin: 17.5, bras: 50, cuisse: 12.5, mollet: 9, biceps: 10.5, poignet: 7.4, main: 9 },
  lezard: { jambe: 80, torse: 60, cou: 5, tete: 15, epaule: 28, bassin: 15, bras: 64, cuisse: 11.5, mollet: 7.6, biceps: 8.8, poignet: 6.2, main: 8.2 },
  brute: { arme: 1.12, jambe: 88, torse: 74, cou: 3, tete: 14.6, epaule: 36, bassin: 18.5, bras: 72, cuisse: 13, mollet: 9, biceps: 11.5, poignet: 7.6, main: 9.4 },
  ogre: { arme: 1.36, jambe: 92, torse: 86, cou: 2, tete: 16, epaule: 46, bassin: 25, bras: 82, cuisse: 16.5, mollet: 11.5, biceps: 14.5, poignet: 9.6, main: 11.6 },
};
/** L'allure élancée (décision du 22 décembre) : les jambes un peu plus longues, la tête un peu plus petite. */
const ELANCE = { jambe: 1.04, tete: 0.98, main: 1.06 };
/** Les mesures d'un gabarit, élancées. Les morts décharnés ont le leur. */
export function gabaritDe(nom, os = false) {
  const g = { arme: 1, ...(GABARITS[os && nom === 'maigre' ? 'decharne' : nom] ?? GABARITS.humain) };
  for (const [k, v] of Object.entries(ELANCE)) g[k] *= v;
  return g;
}
export const POSTURES = {
  droit: { penche: 3, pieds: [-12, 15], flexion: 0, hocher: -2 },
  campe: { penche: 7, pieds: [-21, 22], flexion: 4, hocher: 2 },
  penche: { penche: 13, pieds: [-17, 18], flexion: 4, hocher: 5 },
  voute: { penche: 20, pieds: [-14, 13], flexion: 3, hocher: 10 },
};
export const POSES = {
  repos: { brasP: [-14, 62], brasL: [26, 80], arme: 150 },
  attaque: { ajout: 14, brasP: [72, 98], brasL: [-12, 44], arme: 102 },
  blesse: { ajout: -15, brasP: [-36, 8], brasL: [-22, 30], arme: 196 },
};

/** L'articulation d'un membre de deux os (L1 puis L2) tendu de `h` vers `a` : un genou, ou un coude avec `pli` = -1. */
export function genou(h, a, L1, L2, pli = 1) {
  const dx = a[0] - h[0];
  const dy = a[1] - h[1];
  const d = Math.max(Math.abs(L1 - L2) + 0.01, Math.min(Math.hypot(dx, dy), L1 + L2 - 0.01));
  const base = Math.atan2(dy, dx);
  const a1 = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d));
  return [h[0] + Math.cos(base - a1 * pli) * L1, h[1] + Math.sin(base - a1 * pli) * L1];
}

export function squelette(g, po) {
  const penche = po.penche + (po.ajout ?? 0);
  const bassin = [penche * 0.1, -(g.jambe - po.flexion)];
  const U = (a, b) => plus(bassin, tourner([a, -b], penche));
  const hancheP = plus(bassin, [-g.bassin * 0.5, 1]);
  const hancheL = plus(bassin, [g.bassin * 0.55, 1]);
  const chevP = [po.pieds[0], -5];
  const chevL = [po.pieds[1], -5];
  const L1 = g.jambe * 0.5;
  const L2 = g.jambe * 0.5 - 3;
  const epP = U(-g.epaule * 0.8, g.torse - 4);
  const epL = U(g.epaule * 0.76, g.torse - 5);
  const cou = U(3, g.torse + 2);
  const hoche = penche * 0.45 + po.hocher;
  const tete = plus(cou, tourner([3.5, -(g.cou + g.tete * 0.9)], hoche));
  const B1 = g.bras * 0.47;
  const B2 = g.bras * 0.5;
  const t = penche * 0.5;
  const coudeP = pol(epP, (po.brasPres ?? po.brasP)[0] + t, B1);
  const mainP = pol(coudeP, (po.brasPres ?? po.brasP)[1] + t, B2);
  const coudeL = pol(epL, (po.brasLoin ?? po.brasL)[0] + t, B1);
  const mainL = pol(coudeL, (po.brasLoin ?? po.brasL)[1] + t, B2);
  return { penche, bassin, hancheP, hancheL, chevP, chevL, genouP: genou(hancheP, chevP, L1, L2), genouL: genou(hancheL, chevL, L1, L2), epP, epL, cou, hoche, tete, coudeP, mainP, coudeL, mainL };
}

// ---------- Les pièces du corps ----------

/** Un pli en travers d'un membre, au point t entre a et b. */
function travers(S, a, b, t, w, ep = 0.8, creux = 2) {
  const c = mel(a, b, t);
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  const n = [(-dy / l) * w, (dx / l) * w];
  S.pli(trace([[c[0] - n[0], c[1] - n[1]], [c[0] + (dx / l) * creux, c[1] + (dy / l) * creux, 1], [c[0] + n[0], c[1] + n[1]]], false), ep);
}

/** Une pièce cousue : un bout d'étoffe et ses points de fil. */
export function piece(S, pts) {
  S.forme(trace(pts), 'piece', { decal: 2, trait: 0.9 });
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const n = tourner([b[0] - a[0], b[1] - a[1]], 90);
    const l = Math.hypot(n[0], n[1]) || 1;
    for (const t of [0.3, 0.7]) { const c = mel(a, b, t); S.pli(trace([[c[0] - (n[0] / l) * 1.7, c[1] - (n[1] / l) * 1.7], [c[0] + (n[0] / l) * 1.7, c[1] + (n[1] / l) * 1.7]], false), 0.6); }
  }
}

export function jambe(S, g, hanche, gen, chev, loin, d) {
  const o = { loin: loin ? 0.5 : 0, decal: 5 };
  const cx = chev[0];
  if (d.os) {
    S.forme(ruban([hanche, gen], [3.8, 2.6]), 'os', { ...o, decal: 1.6 });
    S.forme(ruban([gen, chev], [3.2, 2.2]), 'os', { ...o, decal: 1.6 });
    S.forme(ell(gen[0], gen[1], 4.2, 3.8), 'os', { ...o, decal: 1.6 });
    S.forme(trace([[cx - 5, -7], [cx + 3, -8.5], [cx + 17, -3.5, 1], [cx + 19, 0], [cx - 6, 0]]), 'os', { ...o, decal: 1.6 });
    for (const x of [7, 11, 15]) S.pli(trace([[cx + x, -5.6 + x * 0.16], [cx + x + 1.4, -0.4]], false), 0.6);
    return;
  }
  const armure = d.greves;
  S.forme(ruban([hanche, mel(hanche, gen, 0.5), gen, chev], [g.cuisse, g.cuisse * 1.03, g.mollet + 1.6, g.mollet - 0.8]), d.chausses ?? 'jambes', o);
  travers(S, hanche, gen, 0.84, g.mollet * 0.8, 0.8, 2.5);
  travers(S, hanche, gen, 0.3, g.cuisse * 0.7, 0.7, -2);
  if (d.piedsNus) {
    // Un pied nu : une bande de linge à la cheville, ou les griffes d'un homme-lézard.
    S.forme(trace([[cx - 6.5, -10], [cx + 5.5, -11], [cx + 13, -6, 1], [cx + 21, -3.4, 1], [cx + 21, 0], [cx - 8, 0], [cx - 7.5, -5]]), 'peau', { ...o, decal: 3 });
    if (d.tete === 'lezard') for (const x of [14, 18, 21.4]) S.forme(trace([[cx + x - 1.6, -2.6], [cx + x + 3.6, -0.3], [cx + x - 1, 0.2]]), 'os', { ombre: 0, trait: 0.7 });
    else {
      for (const x of [14, 17.4]) S.pli(trace([[cx + x, -2.8], [cx + x + 0.8, -0.3]], false), 0.5);
      S.forme(ruban([[cx - 5.6, -11.6], [cx + 5, -12.6]], [1.8, 1.8]), 'linge', { ...o, decal: 0.8, trait: 0.8 });
    }
    return;
  }
  const haut = mel(chev, gen, armure ? 0.7 : 0.62);
  const w = g.mollet + 2.4;
  // La botte, ses plis à la cheville, sa semelle et son talon.
  S.forme(trace([[haut[0] - w, haut[1]], [haut[0] + w, haut[1] - 1], [cx + 7.5, -13], [cx + 17, -10.5, 1], [cx + 22, -4, 1], [cx + 21.5, 0], [cx - 9.5, 0], [cx - 9, -9]]), 'bottes', o);
  S.pli(trace([[cx - 7.5, -16], [cx, -13.5, 1], [cx + 6.5, -15.5]], false), 0.8);
  S.pli(trace([[cx - 6.5, -20.5], [cx + 0.5, -18.5, 1], [cx + 6, -20]], false), 0.7);
  S.noir(trace([[cx - 10.5, -2.8], [cx + 22.5, -2.8], [cx + 22.5, 0.8], [cx + 3.5, 0.8], [cx + 1.5, -0.8], [cx - 3.5, -0.8], [cx - 4.5, 0.8], [cx - 10.5, 0.8]]));
  if (armure) {
    // La grève et la genouillère.
    S.forme(ruban([mel(chev, gen, 0.66), mel(chev, gen, 0.16)], [g.mollet + 2.8, g.mollet + 1.2]), 'metal', { ...o, metal: true, decal: 3 });
    S.pli(trace([mel(chev, gen, 0.64), mel(chev, gen, 0.2)], false), 0.7);
    const [kx, ky] = gen;
    const r = g.mollet + 3;
    S.forme(trace([[kx - r * 0.7, ky - r * 0.9, 1], [kx + r * 0.5, ky - r], [kx + r * 1.3, ky + 1], [kx + r * 0.5, ky + r], [kx - r * 0.7, ky + r * 0.9, 1]]), 'metal', { ...o, metal: true, decal: 3 });
    S.pli(trace([[kx + r * 0.5, ky - r], [kx + r * 0.15, ky], [kx + r * 0.5, ky + r]], false), 0.6);
    S.point(kx - r * 0.25, ky, 1, 'accent');
  } else {
    // Le revers, la bride et sa boucle.
    S.forme(trace([[haut[0] - w - 2.2, haut[1] - 3.5], [haut[0] + w + 2.6, haut[1] - 5], [haut[0] + w + 1.4, haut[1] + 5], [haut[0] + 1, haut[1] + 3.4], [haut[0] - w - 1.2, haut[1] + 6]]), 'revers', { ...o, decal: 2 });
    S.forme(trace([[cx - 9, -12.4], [cx + 8.4, -10.8], [cx + 8.2, -7.8], [cx - 9, -9.2]]), 'revers', { ...o, decal: 1.2, trait: 0.9 });
    if (!loin) S.point(cx + 2.5, -9.6, 1.3, 'accent');
  }
}

export function bras(S, g, ep, coude, main, d, loin) {
  const o = { loin: loin ? 0.5 : 0, decal: 4.6 };
  const b = g.biceps;
  const p = g.poignet;
  if (d.os) {
    S.forme(ruban([ep, coude], [3.2, 2.6]), 'os', { ...o, decal: 1.5 });
    S.forme(ruban([coude, main], [2.8, 2.1]), 'os', { ...o, decal: 1.5 });
    S.forme(ell(coude[0], coude[1], 3.6, 3.3), 'os', { ...o, decal: 1.5 });
    const m = mel(ep, coude, 0.82);
    S.forme(trace([[ep[0] - 7.5, ep[1] - 4, 1], [ep[0] + 7.5, ep[1] - 4, 1], [m[0] + 8, m[1] + 1], [m[0] + 3.5, m[1] - 6], [m[0] + 1, m[1] + 7], [m[0] - 2.5, m[1] - 4], [m[0] - 5, m[1] + 4], [m[0] - 8, m[1] - 3]]), 'tissu', { ...o, decal: 4 });
    return;
  }
  const h1 = mel(ep, coude, 0.5);
  const h2 = mel(coude, main, 0.45);
  if (d.manches === 'linge') {
    // Une manche bouffante, froncée au coude, et un gant à crispin.
    S.forme(ruban([ep, h1, coude, h2, main], [b * 1.06, b * 1.26, b * 1.02, b * 1.16, p + 0.6]), 'linge', o);
    travers(S, ep, coude, 0.94, b, 0.8, -2.5);
    travers(S, coude, main, 0.1, b * 0.9, 0.8, 2.5);
    // Deux crevés, à la couleur de la classe.
    const dx = coude[0] - ep[0];
    const dy = coude[1] - ep[1];
    const l = Math.hypot(dx, dy) || 1;
    for (const t of [0.34, 0.66]) {
      const c = mel(ep, coude, t);
      S.forme(trace([[c[0] - (dx / l) * 4.4, c[1] - (dy / l) * 4.4], [c[0] - (dy / l) * 1.7, c[1] + (dx / l) * 1.7], [c[0] + (dx / l) * 4.4, c[1] + (dy / l) * 4.4], [c[0] + (dy / l) * 1.7, c[1] - (dx / l) * 1.7]]), 'tissu', { ...o, decal: 0.8, trait: 0.7 });
    }
    S.forme(ruban([mel(coude, main, 0.56), mel(coude, main, 0.97)], [p + 3.8, p + 1.2]), 'gants', { ...o, decal: 3 });
    travers(S, coude, main, 0.64, p + 2.6, 0.6, 1);
  } else if (d.manches === 'maille') {
    // Une manche de mailles, un canon d'avant-bras, une cubitière.
    S.forme(ruban([ep, h1, coude, h2, main], [b, b * 1.06, b * 0.92, b * 0.84, p]), 'maille', o);
    S.forme(ruban([mel(coude, main, 0.2), mel(coude, main, 0.92)], [p + 3, p + 1.4]), 'metal', { ...o, metal: true, decal: 3.2 });
    S.pli(trace([mel(coude, main, 0.26), mel(coude, main, 0.88)], false), 0.6);
    S.forme(trace([[coude[0] - b, coude[1], 1], [coude[0], coude[1] - b * 1.2], [coude[0] + b, coude[1], 1], [coude[0], coude[1] + b * 1.2]]), 'metal', { ...o, metal: true, decal: 2.6 });
    S.point(coude[0], coude[1], 0.9, 'accent');
  } else if (d.manches === 'nu') {
    // Un bras nu, un bracelet de cuir au poignet.
    S.forme(ruban([ep, h1, coude, h2, main], [b * 0.96, b * 1.05, b * 0.84, b * 0.92, p]), 'peau', o);
    travers(S, ep, coude, 0.52, b * 0.7, 0.6, -2);
    S.forme(ruban([mel(coude, main, 0.68), mel(coude, main, 0.92)], [p + 1.7, p + 1.5]), 'cuir', { ...o, decal: 1.6, trait: 0.9 });
  } else {
    // Une manche de manteau, large au poignet, et son parement.
    S.forme(ruban([ep, h1, coude, h2, main], [b, b * 1.1, b * 0.98, b * 1.08, p + 2.6]), 'tissu', o);
    travers(S, ep, coude, 0.92, b * 0.9, 0.8, -2.5);
    travers(S, coude, main, 0.12, b * 0.85, 0.8, 2.5);
    S.forme(ruban([mel(coude, main, 0.72), mel(coude, main, 0.95)], [p + 3.2, p + 3.4]), S.c.piece ? 'piece' : 'cuir', { ...o, decal: 2 });
  }
}

/** Le poing, tourné dans l'axe de l'avant-bras. */
export function main(S, g, p, d, loin, coude) {
  const o = { loin: loin ? 0.5 : 0, decal: 2.4 };
  const rot = coude ? (Math.atan2(-(p[0] - coude[0]), p[1] - coude[1]) * 180) / Math.PI : 0;
  S.dans(p[0], p[1], rot, () => {
    if (d.os) {
      S.forme(trace([[-3.6, -3, 1], [3.6, -3, 1], [4.2, 3, 1], [-4.2, 3, 1]]), 'os', o);
      for (const x of [-2.6, 0, 2.6]) S.forme(ruban([[x, 2.5], [x * 1.3, 8.5]], [1.1, 0.8]), 'os', { ...o, decal: 0.8, trait: 0.8 });
      return;
    }
    const m = d.gants ?? 'peau';
    S.forme(trace([[-6.4, -5, 1], [6.4, -5, 1], [7.6, 2, 1], [5, 7.6, 1], [-4.4, 7.6, 1], [-7.4, 1.5, 1]]), m, o);
    S.forme(trace([[3.6, -4.6, 1], [9.4, -2.4, 1], [9, 3.4, 1], [5, 2.6, 1]]), m, { ...o, decal: 1.2, trait: 1 });
    for (const x of [-3.2, -0.2, 2.8]) S.pli(trace([[x, 3.2], [x + 0.3, 7]], false), 0.7);
  }, g.main / 7.8);
}

/** Un torse nu : les pectoraux, le sternum, les côtes. */
function torseNu(S, { E, B, H }, dos) {
  S.forme(trace([[-E * 0.96, -H + 3, 1], [-6, -H - 4], [10, -H - 4], [E * 0.9, -H + 4, 1], [E * 0.8, -H * 0.5], [B + 2, -2], [-B - 2, -2], [-E * 0.82, -H * 0.5]]), 'peau', { decal: 11 });
  if (dos) {
    S.pli(trace([[1, -H + 2], [-1, -6]], false), 0.9);
    S.pli(trace([[-E * 0.5, -H * 0.72], [-3, -H * 0.62]], false), 0.7);
    return;
  }
  S.pli(trace([[-E * 0.3, -H * 0.66], [4, -H * 0.58, 1], [E * 0.72, -H * 0.68]], false), 0.9);
  S.pli(trace([[5, -H * 0.9], [5.5, -H * 0.3]], false), 0.7);
  for (const k of [0.46, 0.36]) S.pli(trace([[1, -H * k], [9.5, -H * k - 1.5]], false), 0.55);
}

const HABITS = {
  /** Une tunique lacée au col, ceinturée, une bourse à la hanche, un liseré en bas. */
  tunique(S, { E, B, H }, dos) {
    S.forme(trace([[-E * 0.96, -H + 2, 1], [-6, -H - 5], [10, -H - 5], [E * 0.9, -H + 3, 1], [E * 0.82, -H * 0.5], [B + 3, -6], [B + 11, 30], [B + 3, 34], [2, 30], [-B - 4, 35], [-B - 10, 28], [-B - 2, -6], [-E * 0.84, -H * 0.5]]), 'tissu', { decal: 10 });
    if (!dos) {
      S.forme(trace([[-3, -H - 5], [9, -H - 5], [4, -H + 14]]), 'linge', { decal: 1.6, trait: 0.9 });
      for (const y of [4, 8, 12]) S.pli(trace([[1.5, -H + y], [6.5, -H + y - 1]], false), 0.6);
    } else S.pli(trace([[0, -H + 2], [-1, 28]], false), 0.9);
    S.pli(trace([[B + 1, 2], [B + 5, 30]], false), 0.9);
    S.pli(trace([[-B + 2, 4], [-B - 3, 30]], false), 0.8);
    S.forme(trace([[-B - 10, 28], [-B - 4, 35], [2, 30], [B + 3, 34], [B + 11, 30], [B + 10.2, 26], [B + 3, 30], [2, 26], [-B - 4, 31], [-B - 9.2, 24.5]]), 'accent', { decal: 1.2, trait: 0.8 });
    S.forme(trace([[-B - 3, -8.5], [B + 4.5, -10.5], [B + 5, -4], [-B - 3.4, -2]]), 'cuir', { decal: 1.6, trait: 1 });
    if (!dos) {
      S.forme(trace([[2, -10.4], [8, -10.8], [8.2, -3.6], [2.2, -3.2]]), 'accent', { decal: 1, trait: 0.9 });
      S.forme(trace([[-B + 1, -2], [-B + 9, -2.6], [-B + 10, 8, 1], [-B + 5, 11, 1], [-B, 8, 1]]), 'cuir', { decal: 2, trait: 1 });
    }
  },
  /** Une robe longue, ceinte d'une corde à nœuds. */
  robe(S, { E, B, H, bas }, dos) {
    const b = bas * 1.3;
    S.forme(trace([[-E * 0.98, -H + 2, 1], [-6, -H - 5], [10, -H - 5], [E * 0.92, -H + 3, 1], [E * 0.84, -H * 0.5], [B + 4, -4], [B + 13, b * 0.6], [B + 18, b], [B + 6, b - 3], [0, b + 2], [-B - 8, b - 2], [-B - 17, b], [-B - 10, b * 0.5], [-B - 3, -4], [-E * 0.86, -H * 0.5]]), 'tissu', { decal: 12 });
    S.pli(trace([[B, 2], [B + 5, b * 0.55, 1], [B + 8, b - 4]], false), 1);
    S.pli(trace([[-2, 4], [-3, b * 0.6, 1], [0, b - 1]], false), 0.9);
    S.pli(trace([[-B, 4], [-B - 6, b * 0.5, 1], [-B - 10, b - 4]], false), 0.9);
    if (!dos) S.forme(trace([[-4, -H - 5], [9, -H - 5], [3, -H + 10]]), 'linge', { decal: 1.4, trait: 0.9 });
    else S.pli(trace([[0, -H + 2], [-1, -8]], false), 0.9);
    S.forme(trace([[-B - 3.6, -7], [B + 4.8, -9], [B + 5.2, -5], [-B - 4, -3]]), 'corde', { decal: 1, trait: 0.9 });
    if (!dos) for (const [x, l] of [[3, 30], [7, 22]]) {
      S.forme(ruban([[x, -5], [x - 1.5, l * 0.5], [x, l]], [1.2, 1.1, 1.2]), 'corde', { decal: 0.8, trait: 0.9 });
      S.forme(ell(x, l, 2.3, 2.5), 'corde', { decal: 0.8, trait: 0.9 });
    }
  },
  /** Le linge de qui n'a pas d'armure : une chemise ample, échancrée, serrée d'une corde. */
  linge(S, { E, B, H }, dos) {
    S.forme(trace([[-E * 0.96, -H + 2, 1], [-6, -H - 4], [10, -H - 4], [E * 0.9, -H + 3, 1], [E * 0.84, -H * 0.5], [B + 5, -4], [B + 9, 20], [B + 2, 17], [3, 22], [-4, 18], [-B - 3, 22], [-B - 8, 16], [-B - 3, -4], [-E * 0.86, -H * 0.5]]), 'tissu', { decal: 10 });
    if (!dos) {
      S.forme(trace([[0, -H - 4], [9, -H - 4], [5, -H + 13]]), 'peau', { decal: 1.6, trait: 0.9 });
      S.pli(trace([[5, -H + 13], [5.5, -H * 0.4]], false), 0.7);
    } else S.pli(trace([[0, -H + 2], [-1, 14]], false), 0.9);
    S.pli(trace([[-B, 0], [-B - 3, 16]], false), 0.8);
    S.pli(trace([[B - 1, 0], [B + 4, 15]], false), 0.8);
    S.forme(trace([[-B - 3.4, -6.4], [B + 4.6, -8.4], [B + 5, -4.6], [-B - 3.8, -2.6]]), 'corde', { decal: 1, trait: 0.9 });
  },
  /** Un torse nu et un pagne, des dents à la ceinture. */
  pagne(S, P, dos) {
    const { B } = P;
    torseNu(S, P, dos);
    S.forme(trace([[-B - 4, -4], [B + 5, -6], [B + 9, 12], [B + 2, 9], [4, 34], [-3, 30], [-8, 36], [-B - 2, 10], [-B - 9, 14]]), 'tissu', { decal: 8 });
    S.pli(trace([[1, 2], [-1, 28]], false), 0.9);
    S.forme(trace([[-B - 4.4, -7], [B + 5.4, -9], [B + 5.8, -3.6], [-B - 4.8, -1.6]]), 'cuir', { decal: 1.4, trait: 1 });
    if (!dos) for (const x of [-6, 0, 6]) S.forme(trace([[x - 1.6, -3], [x + 1.6, -3.4], [x, 4]]), 'os', { decal: 0.8, trait: 0.8 });
  },
  /** Un torse nu sous un baudrier ferré, une large ceinture, des lanières de cuir jusqu'à mi-cuisse. */
  gladiateur(S, P, dos) {
    const { E, B, H } = P;
    torseNu(S, P, dos);
    for (let i = -3; i <= 3; i++) {
      const x = (i * (B + 6)) / 3.4;
      S.forme(trace([[x - 3.4, -3], [x + 3.4, -3.4], [x + 3 + i * 0.5, 22 - Math.abs(i) * 1.5], [x - 3 + i * 0.5, 23 - Math.abs(i) * 1.5]]), i % 2 ? 'cuir' : 'tissu', { decal: 2, trait: 0.9 });
    }
    S.forme(trace([[-E * 0.72, -H + 3], [-E * 0.44, -H], [B + 5, -12], [B + 2.5, -6]]), 'cuir', { decal: 2, trait: 1 });
    if (!dos) {
      S.forme(ell(3, -H * 0.56, 6.4, 6.4), 'metal', { metal: true, decal: 2 });
      S.point(3, -H * 0.56, 1.3, 'accent');
    }
    S.forme(trace([[-B - 4.6, -11], [B + 5.6, -13], [B + 6, -3], [-B - 5, -1]]), 'cuir', { decal: 2, trait: 1 });
    for (const x of [-B, -B * 0.4, B * 0.3, B]) S.point(x + 1, -7, 1.1, 'accent');
  },
  /** Un pourpoint de cuir à crevés, un baudrier, une ceinture à bourse. */
  cuir(S, { E, B, H }, dos) {
    S.forme(trace([[-E * 0.98, -H + 2, 1], [-7, -H - 5], [11, -H - 5], [E * 0.92, -H + 3, 1], [E * 0.86, -H * 0.52], [B + 2.5, -5], [B + 9.5, 17], [B + 2, 21], [5, 15.5], [0.5, 23], [-5, 16], [-B - 2, 22], [-B - 9, 17], [-B - 1.5, -5], [-E * 0.9, -H * 0.55]]), 'cuir', { decal: 12 });
    S.pli(trace([[5, -3], [5, 15.5]], false), 0.9);
    S.pli(trace([[-5, -3], [-5, 16]], false), 0.9);
    if (!dos) {
      S.forme(trace([[-9, -H - 6], [14, -H - 6], [16, -H + 3], [8, -H + 9], [3, -H + 3], [-4, -H + 8], [-11, -H + 1]]), 'linge', { decal: 2.4 });
      S.pli(trace([[4.5, -H + 9], [5.2, -8]], false), 1);
      for (const k of [0.72, 0.58, 0.44, 0.3]) { S.pli(trace([[1.8, -H * k], [8.2, -H * k - 1.6]], false), 0.7); S.point(8.4, -H * k - 1.6, 1.1, 'accent'); }
      for (const k of [0.68, 0.5]) S.forme(trace([[-E * 0.64, -H * k], [-E * 0.28, -H * k - 3.4], [-E * 0.2, -H * k + 2.4], [-E * 0.58, -H * k + 5]]), 'tissu', { decal: 1.4, trait: 0.9 });
      S.forme(trace([[-E * 0.8, -H + 4], [-E * 0.5, -H], [B + 5.5, -12], [B + 3, -5.5]]), 'bottes', { decal: 2, trait: 1 });
      S.forme(trace([[-2.4, -H * 0.47], [3.2, -H * 0.44], [1.6, -H * 0.35], [-4, -H * 0.38]]), 'accent', { decal: 1, trait: 0.9 });
    } else {
      S.pli(trace([[0, -H + 2], [-1, 14]], false));
      S.forme(trace([[E * 0.8, -H + 4], [E * 0.5, -H], [-B - 5.5, -12], [-B - 3, -5.5]]), 'bottes', { decal: 2, trait: 1 });
    }
    S.forme(trace([[-B - 2.8, -8.6], [B + 3.8, -9.6], [B + 4.4, -2.4], [-B - 3.4, -1.4]]), 'bottes', { decal: 2 });
    if (!dos) {
      S.forme(trace([[0.5, -11.2], [9.5, -11.6], [9.8, 0.2], [0.8, 0.6]]), 'accent', { decal: 1.6, trait: 1.1 });
      S.noir(trace([[3, -8.4], [7.2, -8.6], [7.4, -2.6], [3.2, -2.4]]));
      S.forme(trace([[-B - 3, -2], [-B + 8, -3], [-B + 9.5, 9, 1], [-B + 2, 12.5, 1], [-B - 4.5, 9, 1]]), 'revers', { decal: 2.6, trait: 1.1 });
      S.pli(trace([[-B - 3.6, 2.2], [-B + 2.5, 4.6, 1], [-B + 8.6, 1.4]], false), 0.8);
      S.point(-B + 2.5, 5.4, 1.1, 'accent');
    }
  },
  /** Un long manteau rapiécé, une corde en ceinture, une sacoche en bandoulière. */
  manteau(S, { E, B, H, bas }, dos) {
    S.forme(trace([[-E, -H + 2, 1], [-8, -H - 6], [12, -H - 6], [E * 0.92, -H + 3, 1], [E * 0.84, -H * 0.5], [B + 3, -4], [B + 12, bas - 8], [B + 7, bas - 2], [B + 3, bas - 9], [7, bas - 1], [4, bas - 8], [2.5, 6], [0, bas - 6], [-4, bas + 2], [-B + 4, bas - 7], [-B - 3, bas], [-B - 8, bas - 8], [-B - 16, bas - 1], [-B - 2.5, -4], [-E * 0.92, -H * 0.5]]), 'tissu', { decal: 12 });
    S.pli(trace([[-B - 1, 2], [-B - 9, bas - 12]], false), 0.9);
    S.pli(trace([[B + 2, 4], [B + 7, bas - 14]], false), 0.9);
    if (!dos) {
      S.pli(trace([[5, -H + 8], [3, 8]], false));
      for (const k of [0.6, 0.4, 0.2]) S.point(7.8, -H * k, 1.5, 'accent');
      S.forme(trace([[4, -H - 9], [16, -H - 15], [16.5, -H + 2], [8, -H + 11]]), 'tissu', { decal: 2.4 });
      piece(S, [[-10, 20], [1, 18], [2.5, 30], [-9, 32]]);
      piece(S, [[10, -H * 0.42], [19, -H * 0.46], [19.5, -H * 0.28], [11, -H * 0.25]]);
      S.forme(trace([[-E * 0.78, -H + 5], [-E * 0.5, -H + 1], [B + 6, -3], [B + 2.5, 2]]), 'cuir', { decal: 1.8, trait: 1 });
    } else {
      S.pli(trace([[0, -H + 2], [-2, bas - 8]], false));
      piece(S, [[-11, 14], [-1, 12], [0, 24], [-10, 26]]);
      S.forme(trace([[E * 0.78, -H + 5], [E * 0.5, -H + 1], [-B - 6, -3], [-B - 2.5, 2]]), 'cuir', { decal: 1.8, trait: 1 });
    }
    S.forme(trace([[-12, -H - 3], [-5, -H - 16], [5, -H - 9], [2, -H + 3]]), 'tissu', { decal: 2.4 });
    // La corde, son nœud et ses deux bouts.
    S.forme(trace([[-B - 3.4, -7.6], [B + 4, -8.6], [B + 4.4, -4], [-B - 3.8, -3]]), 'corde', { decal: 1.4, trait: 1 });
    for (let x = -B - 1; x < B + 3; x += 3.6) S.pli(trace([[x, -7.4], [x + 1.6, -3.6]], false), 0.6);
    if (!dos) {
      S.forme(ruban([[6, -4], [8, 6], [6.5, 16]], [1.3, 1.2, 1.5]), 'corde', { decal: 0.8, trait: 0.9 });
      S.forme(ruban([[8.5, -4], [11.5, 4], [11, 11]], [1.3, 1.2, 1.5]), 'corde', { decal: 0.8, trait: 0.9 });
      S.forme(ell(7, -5.6, 3.1, 2.7), 'corde', { decal: 1, trait: 1 });
      S.forme(trace([[B + 1, 0], [B + 13, -2], [B + 15, 12, 1], [B + 8, 16, 1], [B, 12, 1]]), 'cuir', { decal: 3, trait: 1.1 });
      S.pli(trace([[B + 0.6, 4.4], [B + 7.5, 7, 1], [B + 14, 3]], false), 0.9);
      S.point(B + 7.5, 8, 1.2, 'accent');
    }
  },
  /** Une cuirasse et son gorgerin, une jupe de mailles, des tassettes, un tabard ourlé. */
  armure(S, { E, B, H }, dos) {
    const ourlet = [[B + 11, 27], [B + 5, 23], [4, 28], [-2, 23], [-8, 29], [-B - 4, 23], [-B - 11, 27]];
    S.forme(trace([[-B - 3.5, -7], [B + 4.5, -8], ...ourlet]), 'tissu', { decal: 5 });
    S.trait(trace(ourlet.map(([x, y]) => [x * 0.96, y - 3]), false), 1.5, S.couleur('accent'));
    for (const x of [-9, -2, 6]) S.pli(trace([[x, 6], [x * 1.25 - 0.5, 20]], false), 0.9);
    S.forme(trace([[-B - 5, -11], [B + 6, -12], [B + 8.5, 4], [3, 7], [-B - 7.5, 5]]), 'maille', { decal: 4 });
    S.forme(trace([[-E * 0.88, -H + 3, 1], [-6, -H - 3], [10, -H - 3], [E * 0.86, -H + 3, 1], [E * 0.84, -H * 0.45], [B + 3.6, -11], [3, -4], [-B - 2.6, -11], [-E * 0.82, -H * 0.5]]), 'metal', { metal: true, decal: 12 });
    if (!dos) {
      S.pli(trace([[5, -H + 1], [3.5, -7]], false), 1);
      S.pli(trace([[-E * 0.72, -H * 0.3], [3, -H * 0.19, 1], [E * 0.74, -H * 0.3]], false), 0.8);
      S.pli(trace([[-E * 0.52, -H * 0.74], [-E * 0.28, -H * 0.6]], false), 0.6);
      S.pli(trace([[-E * 0.42, -H * 0.76], [-E * 0.3, -H * 0.68]], false), 0.5);
      S.forme(trace([[-10, -H - 6], [14, -H - 6], [16, -H + 3, 1], [3, -H + 8, 1], [-12, -H + 2, 1]]), 'metal', { metal: true, decal: 3 });
      for (const x of [-6, 10]) S.point(x, -H + 1, 0.9, 'accent');
    } else {
      S.pli(trace([[-E * 0.5, -H * 0.55], [E * 0.5, -H * 0.55]], false), 1);
      S.pli(trace([[0, -H + 2], [0, -8]], false), 0.8);
    }
    S.forme(trace([[-B - 5, -10], [0, -5], [-1.5, 14], [-B - 8, 10]]), 'metal', { metal: true, decal: 3 });
    S.forme(trace([[1.5, -5], [B + 6, -10], [B + 10, 10], [3.5, 14]]), 'metal', { metal: true, decal: 3 });
    S.point(-B - 2, -4, 0.9, 'accent');
    S.point(B + 3.5, -4, 0.9, 'accent');
    S.forme(trace([[-B - 3.4, -13], [B + 4.4, -14], [B + 4.8, -8.4], [-B - 3.8, -7.4]]), 'cuir', { decal: 1.6 });
    if (!dos) {
      S.forme(trace([[0, -15], [8, -15.4], [8.3, -6.6], [0.3, -6.2]]), 'accent', { decal: 1.4, trait: 1 });
      S.noir(trace([[2.4, -12.6], [5.8, -12.8], [6, -9], [2.6, -8.8]]));
    }
  },
  /** Un linceul en lambeaux, les côtes à jour, une flèche restée plantée. */
  haillons(S, { E, B, H, os }, dos) {
    S.forme(trace([[-E * 1.02, -H + 4, 1], [-6, -H - 4], [9, -H - 4], [E * 0.95, -H + 5, 1], [E * 0.78, -H * 0.5], [B + 5, -2], [B + 12, 38], [B + 5, 30], [7, 47], [3, 31], [-3, 52], [-7, 33], [-B - 5, 44], [-B - 6, 30], [-B - 14, 40], [-B - 3, -2], [-E * 0.86, -H * 0.5]]), 'tissu', { decal: 11 });
    if (!dos && os) {
      // Un mort : une flèche restée dans le dos, la cage des côtes à jour.
      S.forme(ruban([[-E * 0.4, -H * 0.62], [-E * 1.5, -H * 0.98]], [0.9, 0.9]), 'bois', { decal: 0.6, trait: 0.8 });
      S.forme(trace([[-E * 1.36, -H * 0.96], [-E * 1.66, -H * 1.14], [-E * 1.7, -H * 1.0], [-E * 1.62, -H * 0.9], [-E * 1.44, -H * 0.86]]), 'linge', { decal: 1, trait: 0.8 });
      S.noir(trace([[-3, -H + 7], [12, -H + 5], [10, -H * 0.36], [4, -H * 0.2], [1, -H * 0.3], [-5, -H * 0.5]]));
      for (let i = 0; i < 4; i++) S.forme(ruban([[-2.5 + i * 0.6, -H + 12 + i * 6], [10 - i * 0.4, -H + 10 + i * 6]], [1.6, 1.3]), 'os', { decal: 1, trait: 0.8 });
      S.trait(trace([[4, -H + 8], [4.6, -H * 0.24]], false), 1.6, S.couleur('os'));
    } else if (!dos) {
      // Un vivant : la poitrine maigre dans l'échancrure, un cordon au cou.
      S.forme(trace([[-3, -H + 7], [12, -H + 5], [10, -H * 0.36], [4, -H * 0.2], [1, -H * 0.3], [-5, -H * 0.5]]), 'peau', { decal: 3, trait: 1 });
      for (const k of [0.62, 0.5]) S.pli(trace([[1, -H * k], [9, -H * k - 1.4]], false), 0.55);
      S.pli(trace([[4.6, -H + 8], [5, -H * 0.3]], false), 0.6);
    } else S.pli(trace([[-1, -H + 4], [-3, 18]], false));
    S.noir(trace([[-B - 2, 13], [-B + 4, 9], [-B + 1.5, 21]]));
    S.noir(trace([[B - 2, 16], [B + 3, 12], [B + 2, 24]]));
    S.forme(trace([[-B - 3.4, -5.4], [B + 4.6, -7.4], [B + 5, -3.4], [-B - 3.8, -1.4]]), 'corde', { decal: 1, trait: 0.9 });
    if (!dos) S.forme(ruban([[-3, -3], [-5, 9], [-3.5, 17]], [1.2, 1.1, 1.4]), 'corde', { decal: 0.8, trait: 0.9 });
  },
};

/** Une armure légère passée sur l'habit : un gilet de cuir clouté, lacé devant. */
function gilet(S, { E, B, H }, dos) {
  S.forme(trace([[-E * 0.8, -H + 4, 1], [-7, -H - 2], [1, -H + 9], [9, -H - 2], [E * 0.76, -H + 5, 1], [E * 0.72, -H * 0.5], [B + 3.4, -10], [-B - 2.6, -9], [-E * 0.72, -H * 0.5]]), 'cuir', { decal: 9 });
  if (dos) { S.pli(trace([[0, -H + 3], [0, -10]], false), 0.9); return; }
  S.pli(trace([[1.6, -H + 9], [3, -10]], false), 0.9);
  for (const k of [0.74, 0.58, 0.42, 0.26]) S.pli(trace([[-1.4, -H * k], [5.6, -H * k - 1.2]], false), 0.6);
  for (const x of [-E * 0.5, E * 0.5]) for (const k of [0.7, 0.45]) S.point(x, -H * k, 1, 'accent');
}

/** L'habit, dans le repère du torse : l'origine au bassin, l'axe des y le long du dos. */
export function habit(S, g, s, d, dos) {
  S.dans(s.bassin[0], s.bassin[1], s.penche, () => {
    const P = { E: g.epaule, B: g.bassin, H: g.torse, bas: g.jambe * 0.66, os: d.os };
    (HABITS[d.habit] ?? HABITS.tunique)(S, P, dos);
    if (d.gilet) gilet(S, P, dos);
  });
}

/** Ce qui coiffe l'épaule : des lames de fer ou un bourrelet à crevés. */
export function epaule(S, g, ep, d, loin) {
  const o = { loin: loin ? 0.45 : 0 };
  if (d.epaules === 'plates') S.dans(ep[0], ep[1], loin ? 8 : -8, () => {
    S.forme(trace([[-12, 6], [-13, 15], [0, 18, 1], [13, 15], [12, 6]]), 'metal', { ...o, metal: true, decal: 4.4 });
    S.forme(trace([[-14, 7], [-13, -5], [-4, -12, 1], [8, -10], [15, -3], [14, 8], [0, 11, 1]]), 'metal', { ...o, metal: true, decal: 4.4 });
    S.pli(trace([[-11, 1], [0, 4.5, 1], [12, 1.5]], false), 0.6);
    S.point(-9, 5, 1, 'accent');
    S.point(10, 5.4, 1, 'accent');
  }, g.epaule / 25);
  if (d.epaules === 'bourrelets') S.dans(ep[0], ep[1], loin ? 10 : -10, () => {
    S.forme(trace([[-12, 5, 1], [-11, -6, 1], [0, -10, 1], [11, -6, 1], [12, 5, 1], [0, 9, 1]]), 'tissu', { ...o, decal: 3.4 });
    for (const x of [-6, 0, 6]) { const y = Math.abs(x) * 0.3; S.forme(trace([[x - 1.3, -7 + y], [x + 1.3, -7 + y], [x + 1.6, 6 - y * 0.5], [x - 1.6, 6 - y * 0.5]]), 'accent', { ...o, decal: 0.8, trait: 0.7 }); }
  }, g.epaule / 26);
}

/** Une cape accrochée aux épaules : courte, ou longue jusqu'aux mollets. */
export function cape(S, g, s, dos, longue = false) {
  const { epP, epL } = s;
  // Une cape longue tombe jusqu'aux mollets.
  const bassin = [s.bassin[0], s.bassin[1] + (longue ? g.jambe * 0.5 : 0)];
  if (!dos) {
    S.forme(trace([[epL[0] - 2, epL[1] - 2], [epP[0] - 4, epP[1] - 7, 1], [epP[0] - 27, epP[1] + 16, 1], [epP[0] - 46, bassin[1] + 12], [epP[0] - 37, bassin[1] + 6], [epP[0] - 32, bassin[1] + 15], [epP[0] - 24, bassin[1] + 3], [epP[0] - 17, bassin[1] + 20], [bassin[0] - 5, bassin[1] - 2]]), 'cape', { decal: 7 });
    S.noir(trace([[epP[0] - 24, bassin[1] + 3], [epP[0] - 17, bassin[1] + 20], [bassin[0] - 5, bassin[1] - 2], [epP[0] - 2, epP[1] + 20], [epP[0] - 16, epP[1] + 34]]));
    S.pli(trace([[epP[0] - 8, epP[1] + 2], [epP[0] - 26, epP[1] + 26, 1], [epP[0] - 40, bassin[1] + 8]], false), 1);
    S.pli(trace([[epP[0] - 12, epP[1] + 12], [epP[0] - 24, epP[1] + 34, 1], [epP[0] - 30, bassin[1] + 6]], false), 0.7);
    return;
  }
  S.forme(trace([[epP[0] - 5, epP[1] - 6, 1], [epL[0] + 3, epL[1] - 6, 1], [epL[0] + 6, epL[1] + 22], [bassin[0] + 14, bassin[1] + 10], [bassin[0] + 8, bassin[1] + 3], [bassin[0] + 2, bassin[1] + 12], [bassin[0] - 4, bassin[1] + 4], [bassin[0] - 8, bassin[1] + 16], [epP[0] - 20, bassin[1] + 4], [epP[0] - 40, bassin[1] + 14], [epP[0] - 24, epP[1] + 16, 1]]), 'cape', { decal: 8 });
  S.pli(trace([[epP[0] + 4, epP[1] + 4], [bassin[0] - 8, bassin[1] + 14]], false), 1);
  S.pli(trace([[epL[0] - 4, epL[1] + 4], [bassin[0] + 2, bassin[1] + 10]], false), 1);
  S.pli(trace([[epP[0] - 8, epP[1] + 8], [epP[0] - 26, bassin[1] + 4]], false), 0.7);
}
