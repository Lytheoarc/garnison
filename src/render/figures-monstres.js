// Les monstres des traques, un par un (data/monstres.json). Même encre et même ombre franche que les
// personnages, sur la même toile : la scène les agrandit (data/apparence.json, trois, figures,
// monstre). `brisees` : le nombre de parties déjà brisées, qui se voient sur le dessin.

import { melanger } from './couleurs.js';
import { ENCRE, OS, BOIS, SANG, forme, ell, poly, membre, filet, point } from './trace.js';
import { quadrupede, araignee } from './betes.js';

/** Un corps de serpent le long d'une suite de points, qui s'amincit de r0 à r1. */
function serpent(ctx, pts, r0, r1, couleur) {
  const cercles = [];
  for (let i = 0; i < pts.length - 1; i++) {
    for (let k = 0; k < 8; k++) {
      // Courbe douce entre les points (Catmull-Rom).
      const [a, b, c, d] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
      const t = k / 8;
      const val = (n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      const s = (i + t) / (pts.length - 1);
      cercles.push([val(0), val(1), r0 + (r1 - r0) * s]);
    }
  }
  for (const [x, y, r] of cercles) point(ctx, x, y, r + 2.2);
  const ombre = melanger(couleur, ENCRE, 0.42);
  for (const [x, y, r] of cercles) point(ctx, x, y, r, ombre);
  for (const [x, y, r] of cercles) point(ctx, x - r * 0.18, y - r * 0.2, r * 0.76, couleur);
}

/** Une blessure ouverte : deux ou trois entailles rouges. */
function entailles(ctx, x, y, n) {
  for (let i = 0; i < n * 2; i++) filet(ctx, [[x + i * 7, y + (i % 2) * 6], [x + i * 7 + 9, y + 11 + (i % 2) * 6]], 2.4, SANG);
}

/** Une aile de peau, tendue sur ses doigts ; déchirée, elle pend. */
function aile(ctx, x, y, taille, couleur, dechiree = false) {
  const k = taille;
  const s = dechiree ? 0.45 : 1;
  const bouts = [[-58 * k, -70 * k * s], [-70 * k, -30 * k * s], [-58 * k, 4 * k], [-30 * k, 16 * k]].map(([a, b]) => [x + a, y + b]);
  const pts = [[x, y], [x - 24 * k, y - 62 * k * s]];
  bouts.forEach((b, i) => {
    pts.push(b);
    const n = bouts[i + 1] ?? [x, y + 10 * k];
    pts.push([(b[0] + n[0]) / 2 + 12 * k, (b[1] + n[1]) / 2 - 2 * k]);
  });
  forme(ctx, poly(ctx, pts), couleur, { decal: 6 });
  for (const b of bouts) filet(ctx, [[x - 24 * k, y - 62 * k * s], b], 2.2);
  membre(ctx, [[x, y], [x - 24 * k, y - 62 * k * s], bouts[0]], 4.5 * k, melanger(couleur, ENCRE, 0.35));
  if (dechiree) entailles(ctx, x - 40 * k, y - 16 * k, 2);
}

/** Une tête de reptile, gueule ouverte, qui regarde à droite. */
function teteDeReptile(ctx, x, y, k, couleur, { crete = null, cornes = false, oeil = '#e6c24a', ferme = false } = {}) {
  if (crete) forme(ctx, poly(ctx, [[x - 14 * k, y - 4 * k], [x - 20 * k, y - 20 * k], [x - 9 * k, y - 14 * k], [x - 6 * k, y - 26 * k], [x + 1 * k, y - 14 * k], [x + 7 * k, y - 20 * k], [x + 8 * k, y - 6 * k]]), crete, { decal: 2, trait: 1.8 });
  if (cornes) for (const d of [0, 5]) membre(ctx, [[x - (4 + d) * k, y - 8 * k], [x - (18 + d) * k, y - 17 * k], [x - (27 + d) * k, y - 15 * k]], 3.4 * k, OS);
  const b = ferme ? 0.4 : 1;
  forme(ctx, poly(ctx, [[x - 8 * k, y + 5 * k], [x + 8 * k, y + 8 * k], [x + 24 * k, y + (6 + 8 * b) * k], [x + 20 * k, y + (9 + 8 * b) * k], [x + 4 * k, y + 14 * k], [x - 9 * k, y + 11 * k]]), melanger(couleur, ENCRE, 0.25), { decal: 2, trait: 1.8 });
  if (!ferme) forme(ctx, poly(ctx, [[x + 4 * k, y + 4 * k], [x + 24 * k, y + 4 * k], [x + 22 * k, y + 12 * k], [x + 6 * k, y + 9 * k]]), '#5c1c1a', { ombre: 0, trait: 0 });
  forme(ctx, poly(ctx, [[x - 13 * k, y + 5 * k], [x - 12 * k, y - 8 * k], [x - 1 * k, y - 12 * k], [x + 14 * k, y - 6 * k], [x + 29 * k, y - 3 * k], [x + 30 * k, y + 4 * k], [x + 10 * k, y + 6 * k]]), couleur, { decal: 4 * k });
  if (!ferme) for (const dx of [13, 18, 23, 27]) forme(ctx, poly(ctx, [[x + dx * k, y + 4 * k], [x + (dx + 3) * k, y + 4 * k], [x + (dx + 1.2) * k, y + 9 * k]]), OS, { ombre: 0, trait: 0.8 });
  point(ctx, x + 4 * k, y - 4 * k, 2.6 * k, oeil);
  point(ctx, x + 4.8 * k, y - 4 * k, 1.1 * k);
  filet(ctx, [[x - 2 * k, y - 9 * k], [x + 10 * k, y - 5.5 * k]], 2 * k);
  point(ctx, x + 26 * k, y - 0.5 * k, 1.1 * k);
}

// ---------- Les colosses ----------

/** Le corps commun des géants à deux jambes : jambes, bras du fond, tronc, bras de devant. */
function colosse(ctx, peau, { haut = 128, large = 44, panse = 8, jambe = 19, bras = 17, devant = null, derriere = null } = {}) {
  const sombre = melanger(peau, ENCRE, 0.32);
  const yh = -haut * 0.46;
  const ye = -haut;
  for (const [x, coul] of [[-17, sombre], [18, peau]]) {
    membre(ctx, [[x, yh], [x + Math.sign(x) * 7, yh / 2], [x + Math.sign(x) * 3, -5]], jambe, coul);
    forme(ctx, ell(ctx, x + Math.sign(x) * 3 + 6, -5, jambe * 0.82, 6), coul, { decal: 2, trait: 2 });
  }
  const poingD = derriere ?? [-large - 14, ye * 0.36];
  membre(ctx, [[-large + 4, ye + 12], [-large - 18, ye * 0.66], poingD], bras, sombre);
  forme(ctx, ell(ctx, ...poingD, bras * 0.72, bras * 0.66), sombre, { decal: 2 });
  forme(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-large, ye + 14);
    ctx.bezierCurveTo(-large * 0.6, ye - 12, large * 0.6, ye - 10, large, ye + 12);
    ctx.bezierCurveTo(large + 4, ye * 0.72, 30 + panse, yh - 16, 27 + panse * 0.6, yh + 6);
    ctx.bezierCurveTo(12, yh + 20, -18, yh + 20, -28, yh + 4);
    ctx.bezierCurveTo(-34, yh - 22, -large - 4, ye * 0.74, -large, ye + 14);
    ctx.closePath();
  }, peau, { decal: 9 });
  const poing = devant ?? [large + 10, ye * 0.36];
  const finir = () => {
    membre(ctx, [[large - 4, ye + 14], [large + 18, ye * 0.66], poing], bras, peau);
    forme(ctx, ell(ctx, ...poing, bras * 0.76, bras * 0.7), peau, { decal: 2.5 });
    for (const d of [-4, 1, 6]) filet(ctx, [[poing[0] + d, poing[1] + 3], [poing[0] + d + 1, poing[1] + 9]], 1.3);
  };
  return { ye, yh, large, sombre, poing, poingD, finir };
}

function pagne(ctx, yh, couleur, bas = 26) {
  const pts = [[-30, yh - 4], [34, yh - 2], [30, yh + bas]];
  for (let i = 1; i < 7; i++) pts.push([30 - i * 9, yh + bas + (i % 2 ? -9 : 3)]);
  forme(ctx, poly(ctx, pts), couleur, { decal: 4 });
}

const DESSINS = {
  'ogre-des-moulins': (ctx, c, brisees) => {
    const K = colosse(ctx, c.pelage, { haut: 126, large: 46, panse: 24, devant: [60, -92] });
    pagne(ctx, K.yh - 6, c.tissu, 30);
    forme(ctx, poly(ctx, [[-14, -112], [26, -112], [38, -52], [-20, -50]]), c.accent, { decal: 5 });
    for (const [x, y] of [[-4, -92], [14, -78], [2, -66], [24, -62]]) point(ctx, x, y, 3.4, SANG);
    if (brisees) entailles(ctx, 4, -84, 2);
    const [x, y] = [10, -134];
    forme(ctx, ell(ctx, x, y, 17, 16), c.pelage, { decal: 4 });
    forme(ctx, poly(ctx, [[x - 12, y + 4], [x + 18, y + 3], [x + 17, y + 14], [x - 8, y + 16]]), c.pelage, { decal: 2 });
    for (const dx of [-4, 12]) forme(ctx, poly(ctx, [[x + dx, y + 5], [x + dx + 5, y + 5], [x + dx + 2.5, y - 4]]), OS, { ombre: 0, trait: 1.2 });
    for (const dx of [0, 11]) point(ctx, x + dx, y - 4, 2.2, '#e6c24a');
    filet(ctx, [[x - 6, y - 9], [x + 15, y - 8]], 3.4);
    filet(ctx, [[x - 14, y - 8], [x - 20, y - 12]], 4, c.pelage);
    K.finir();
    // La meule, tenue par son trou ; le bras brisé ne la tient plus.
    if (brisees < 2) {
      const [mx, my] = [K.poing[0] + 2, K.poing[1] - 22];
      forme(ctx, ell(ctx, mx, my, 27, 27), '#77726a', { decal: 6 });
      for (let i = 0; i < 8; i++) filet(ctx, [[mx + Math.cos(i * 0.785) * 10, my + Math.sin(i * 0.785) * 10], [mx + Math.cos(i * 0.785 + 0.3) * 23, my + Math.sin(i * 0.785 + 0.3) * 23]], 1.6);
      forme(ctx, ell(ctx, mx, my, 6, 6), ENCRE, { ombre: 0, trait: 0 });
    }
    return { x, y, r: 21 };
  },
  'troll-des-gravats': (ctx, c, brisees) => {
    const K = colosse(ctx, c.pelage, { haut: 118, large: 50, panse: 4, bras: 19, devant: [64, -46], derriere: [-62, -18] });
    pagne(ctx, K.yh, c.tissu, 20);
    for (const [x, y, r] of [[-34, -112, 13], [-12, -122, 11], [-46, -96, 9], [22, -120, 8]]) forme(ctx, ell(ctx, x, y, r, r * 0.6), c.accent, { decal: 2, trait: 1.6 });
    for (const [x, y] of [[-20, -80], [10, -72], [-6, -96]]) forme(ctx, poly(ctx, [[x - 7, y], [x, y - 6], [x + 8, y - 1], [x + 3, y + 6], [x - 5, y + 5]]), '#8a857a', { decal: 2, trait: 1.4 });
    const [x, y] = [38, -122];
    forme(ctx, poly(ctx, [[x - 18, y - 4], [x - 10, y - 16], [x + 8, y - 15], [x + 17, y - 4], [x + 16, y + 12], [x - 4, y + 18], [x - 17, y + 10]]), c.pelage, { decal: 4 });
    forme(ctx, poly(ctx, [[x + 8, y - 6], [x + 27, y + 3], [x + 23, y + 10], [x + 8, y + 5]]), melanger(c.pelage, OS, 0.16), { decal: 2 });
    for (const dx of [2, 11]) point(ctx, x + dx, y - 6, 2, '#e6c24a');
    filet(ctx, [[x - 4, y - 11], [x + 14, y - 10]], 3.4);
    filet(ctx, [[x - 6, y + 11], [x + 13, y + 11]], 1.8);
    forme(ctx, poly(ctx, [[x, y + 11], [x + 5, y + 11], [x + 2.5, y + 3]]), OS, { ombre: 0, trait: 1.1 });
    forme(ctx, poly(ctx, [[x - 16, y - 4], [x - 31, y - 14], [x - 17, y + 5]]), c.pelage, { decal: 2, trait: 1.8 });
    if (brisees) entailles(ctx, 12, -30, 1);
    // La porte, tenue comme un battoir.
    ctx.save();
    ctx.translate(...K.poing);
    ctx.rotate(0.12);
    forme(ctx, poly(ctx, [[-16, -78], [18, -82], [20, 12], [-15, 14]]), BOIS, { decal: 5 });
    for (const dx of [-5, 6]) filet(ctx, [[dx, -79], [dx + 1, 12]], 1.6);
    for (const dy of [-62, -8]) forme(ctx, poly(ctx, [[-17, dy], [20, dy - 2], [20, dy + 5], [-16, dy + 7]]), c.metal, { ombre: 0.3, trait: 1.4 });
    ctx.restore();
    K.finir();
    if (brisees > 1) entailles(ctx, 40, -104, 1);
    return { x: x + 2, y, r: 22 };
  },
  'geant-aveugle': (ctx, c, brisees) => {
    const K = colosse(ctx, c.pelage, { haut: 140, large: 42, panse: 2, jambe: 20, bras: 16, devant: [66, -86], derriere: [-58, -50] });
    pagne(ctx, K.yh - 4, c.tissu, 34);
    forme(ctx, poly(ctx, [[-40, -134], [-8, -142], [30, -70], [22, -60], [-2, -66]]), c.cuir, { decal: 4 });
    for (let i = 0; i < 4; i++) filet(ctx, [[-28 + i * 14, -124 + i * 17], [-20 + i * 14, -128 + i * 17]], 1.8, OS);
    const [x, y] = [8, -153];
    forme(ctx, ell(ctx, x, y, 17, 18), c.pelage, { decal: 4 });
    forme(ctx, poly(ctx, [[x - 15, y + 3], [x + 17, y + 3], [x + 14, y + 22], [x + 4, y + 36], [x - 6, y + 26], [x - 13, y + 18]]), c.cheveux, { decal: 3 });
    forme(ctx, poly(ctx, [[x - 17, y - 9], [x + 17, y - 8], [x + 17, y], [x - 17, y - 1]]), OS, { decal: 1.5, trait: 1.8 });
    for (const dx of [1, 10]) filet(ctx, [[x + dx, y - 3], [x + dx, y + 7]], 2, SANG);
    filet(ctx, [[x - 17, y - 5], [x - 28, y + 4]], 3.4, OS);
    filet(ctx, [[x - 1, y + 10], [x + 12, y + 10]], 2.2);
    if (brisees) entailles(ctx, 16, -18, 1);
    if (brisees > 1) entailles(ctx, 10, -44, 1);
    // Un mât de clôture en guise de canne.
    membre(ctx, [[K.poing[0] + 2, -4], [K.poing[0] + 4, -166]], 9, BOIS);
    for (const dy of [-150, -120, -50]) filet(ctx, [[K.poing[0] - 3, dy], [K.poing[0] + 9, dy + 4]], 2.6, c.accent);
    K.finir();
    return { x, y: y + 4, r: 23 };
  },
  'sonneur-de-bronze': (ctx, c, brisees) => {
    const b = c.metal;
    const sombre = melanger(b, ENCRE, 0.35);
    for (const [x, coul] of [[-20, sombre], [22, b]]) {
      membre(ctx, [[x, -40], [x + 2, -8]], 17, coul);
      forme(ctx, poly(ctx, [[x - 12, 0], [x - 9, -12], [x + 14, -12], [x + 19, 0]]), coul, { decal: 3 });
    }
    membre(ctx, [[-36, -116], [-62, -90], [-60, -52]], 13, sombre);
    forme(ctx, ell(ctx, -60, -48, 12, 11), sombre, { decal: 2 });
    forme(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(-56, -30);
      ctx.bezierCurveTo(-40, -48, -42, -92, -34, -124);
      ctx.bezierCurveTo(-26, -146, 26, -146, 34, -124);
      ctx.bezierCurveTo(42, -92, 40, -48, 56, -30);
      ctx.closePath();
    }, b, { decal: 10, trait: 3 });
    forme(ctx, poly(ctx, [[-57, -38], [57, -38], [59, -27], [-59, -27]]), melanger(b, OS, 0.15), { decal: 4 });
    for (const y of [-58, -112]) { filet(ctx, [[-40, y], [40, y]], 2.4); filet(ctx, [[-40, y - 6], [40, y - 6]], 1.4); }
    for (let i = -2; i <= 2; i++) forme(ctx, poly(ctx, [[i * 14 - 4, -50], [i * 14, -55], [i * 14 + 4, -50], [i * 14, -45]]), c.accent, { ombre: 0, trait: 1.2 });
    const [x, y] = [4, -92];
    for (const dx of [-12, 12]) { forme(ctx, poly(ctx, [[x + dx - 7, y - 2], [x + dx + 6, y - 6], [x + dx + 5, y + 3], [x + dx - 6, y + 4]]), ENCRE, { ombre: 0, trait: 0 }); point(ctx, x + dx, y, 2.4, '#ff9a3c'); }
    forme(ctx, poly(ctx, [[x - 16, y + 14], [x + 16, y + 14], [x + 10, y + 22], [x - 10, y + 22]]), ENCRE, { ombre: 0, trait: 0 });
    for (let i = -2; i <= 2; i++) filet(ctx, [[x + i * 6, y + 14], [x + i * 5, y + 22]], 2, b);
    forme(ctx, poly(ctx, [[-13, -138], [-9, -158], [9, -158], [13, -138]]), b, { decal: 3 });
    forme(ctx, ell(ctx, 0, -162, 8, 8), ENCRE, { ombre: 0, trait: 4.4 });
    if (brisees) filet(ctx, [[-18, -134], [-8, -116], [-16, -100], [-4, -76], [-12, -58], [-6, -38]], 4);
    membre(ctx, [[34, -116], [60, -94], [58, -66]], 14, b);
    if (brisees < 2) {
      membre(ctx, [[58, -64], [64, -20]], 6, c.cuir);
      forme(ctx, ell(ctx, 66, -14, 13, 14), sombre, { decal: 4 });
    }
    forme(ctx, ell(ctx, 58, -64, 12, 11), b, { decal: 2 });
    return { x, y: y - 2, r: 30 };
  },
  'vieux-tortu': (ctx, c, brisees) => {
    const bois = c.pelage;
    const sombre = melanger(bois, ENCRE, 0.34);
    for (const [x, d] of [[-22, -30], [-8, -10], [12, 14], [26, 36]]) membre(ctx, [[x * 0.7, -42], [x, -20], [x + d, -3]], 12, Math.abs(x) < 15 ? sombre : bois);
    const feuilles = (x, y, n) => { for (let i = 0; i < n; i++) forme(ctx, ell(ctx, x + Math.cos(i * 2.4) * (6 + i * 1.8), y + Math.sin(i * 2.4) * (5 + i * 1.3), 8, 5, i), i % 3 ? c.tissu : c.accent, { decal: 2, trait: 1.3 }); };
    membre(ctx, [[-22, -112], [-50, -118], [-66, -86], [-70, -58]], 11, sombre);
    for (const d of [-8, 0, 8]) membre(ctx, [[-70, -58], [-72 + d, -40]], 3.4, sombre);
    forme(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(-30, -24);
      ctx.bezierCurveTo(-18, -60, -38, -90, -28, -134);
      ctx.lineTo(-16, -122); ctx.lineTo(-6, -146); ctx.lineTo(6, -126); ctx.lineTo(22, -140);
      ctx.bezierCurveTo(34, -100, 16, -70, 34, -24);
      ctx.bezierCurveTo(14, -34, -14, -34, -30, -24);
      ctx.closePath();
    }, bois, { decal: 9 });
    for (const [a, b, e, f] of [[-18, -40, -12, -74], [12, -38, 8, -66], [-22, -96, -20, -122], [20, -98, 16, -124], [0, -36, 2, -56]]) filet(ctx, [[a, b], [(a + e) / 2 + 3, (b + f) / 2], [e, f]], 2);
    if (brisees) forme(ctx, poly(ctx, [[-20, -62], [-8, -70], [4, -60], [-2, -44], [-16, -42]]), '#c9a878', { decal: 3 });
    const [x, y] = [4, -98];
    for (const dx of [-9, 11]) { forme(ctx, ell(ctx, x + dx, y, 7, 8, dx > 0 ? 0.3 : -0.3), ENCRE, { ombre: 0, trait: 0 }); point(ctx, x + dx + 1, y + 1, 2.5, '#d8b23a'); }
    filet(ctx, [[x - 18, y - 11], [x - 3, y - 5]], 4.6);
    filet(ctx, [[x + 20, y - 12], [x + 5, y - 5]], 4.6);
    forme(ctx, poly(ctx, [[x - 13, y + 18], [x - 4, y + 13], [x + 4, y + 17], [x + 14, y + 13], [x + 11, y + 26], [x + 2, y + 23], [x - 7, y + 28]]), ENCRE, { ombre: 0, trait: 0 });
    feuilles(-22, -142, 7);
    feuilles(22, -146, 6);
    if (brisees < 2) {
      membre(ctx, [[22, -114], [52, -128], [72, -100], [70, -70]], 12, bois);
      for (const d of [-9, 0, 9]) membre(ctx, [[70, -70], [70 + d, -48]], 3.8, bois);
      membre(ctx, [[52, -128], [60, -152]], 5, bois);
      feuilles(60, -154, 6);
    } else membre(ctx, [[22, -114], [36, -120]], 12, '#c9a878');
    return { x, y: y + 4, r: 28 };
  },
  // ---------- Les bêtes ----------
  'mere-des-toiles': (ctx, c, brisees) => {
    ctx.save();
    ctx.scale(1.42, 1.5);
    araignee(ctx, {}, c);
    ctx.restore();
    if (brisees < 2) {
      forme(ctx, ell(ctx, -52, -22, 19, 16), melanger(OS, c.pelage, 0.25), { decal: 4 });
      for (const [x, y] of [[-60, -26], [-48, -30], [-52, -16], [-42, -18]]) forme(ctx, ell(ctx, x, y, 5, 5), OS, { decal: 1.5, trait: 1.2 });
    }
    for (const [a, b] of [[-76, -2], [-34, -2], [-66, -44]]) filet(ctx, [[-52, -22], [a, b]], 1.2, OS);
    if (brisees) entailles(ctx, -30, -50, 1);
    return { x: 24, y: -26, r: 19 };
  },
  'roi-des-rats': (ctx, c, brisees) => {
    const petit = (x, y, k, sens) => { ctx.save(); ctx.translate(x, y); ctx.scale(k * sens, k); quadrupede(ctx, { espece: 'rat' }, c); ctx.restore(); };
    petit(-48, -2, 0.8, -1);
    ctx.save();
    ctx.translate(-4, -8);
    ctx.scale(1.95, 2.5);
    const r = quadrupede(ctx, { espece: 'rat', balafre: true }, c);
    ctx.restore();
    const [x, y] = [r.tete.x * 1.95 - 8, r.tete.y * 2.5 - 8];
    if (!brisees) {
      forme(ctx, poly(ctx, [[x - 18, y - 16], [x - 21, y - 36], [x - 12, y - 26], [x - 6, y - 42], [x + 1, y - 26], [x + 11, y - 36], [x + 9, y - 14]]), c.metal, { decal: 3 });
      for (const d of [-12, -4, 4]) point(ctx, x + d, y - 19, 1.8, SANG);
    } else entailles(ctx, x - 14, y - 22, 1);
    petit(50, 0, 0.72, 1);
    petit(8, 2, 0.66, -1);
    return { x, y, r: 22 };
  },
  'grand-cornu': (ctx, c, brisees) => {
    ctx.save();
    ctx.scale(1, 1);
    const r = quadrupede(ctx, { espece: 'cornu' }, c, brisees);
    ctx.restore();
    if (brisees > 1) entailles(ctx, 18, -38, 1);
    return { x: r.tete.x, y: r.tete.y - 6, r: 22 };
  },
  'basilic-des-caves': (ctx, c, brisees) => {
    const p = c.pelage;
    serpent(ctx, [[-74, -8], [-52, -20], [-26, -8], [4, -12], [26, -20]], 4, 17, p);
    for (const [x, coul] of [[-8, melanger(p, ENCRE, 0.3)], [30, p]]) {
      membre(ctx, [[x, -26], [x + 8, -14], [x + 4, -4]], 8, coul);
      for (const d of [0, 6, 12]) forme(ctx, poly(ctx, [[x + d, -5], [x + d + 5, -4], [x + d + 4, 1]]), OS, { ombre: 0, trait: 1 });
    }
    serpent(ctx, [[-20, -16], [-34, -44], [-8, -70], [22, -66], [26, -98], [22, -118]], 21, 12, p);
    for (const [x, y] of [[-30, -56], [-14, -76], [8, -82], [12, -100]]) forme(ctx, poly(ctx, [[x - 6, y + 5], [x - 11, y - 10], [x + 6, y - 2]]), c.accent, { decal: 2, trait: 1.6 });
    for (const [x, y] of [[-6, -34], [2, -52], [18, -54]]) filet(ctx, [[x - 8, y], [x + 8, y + 3]], 1.8);
    teteDeReptile(ctx, 24, -128, 1.35, p, { crete: brisees > 1 ? null : c.accent, oeil: brisees ? '#4a1c18' : '#f4e27a' });
    if (!brisees) { ctx.save(); ctx.globalAlpha = 0.35; point(ctx, 30, -133, 8, '#f4e27a'); ctx.restore(); }
    return { x: 32, y: -126, r: 26 };
  },
  strige: (ctx, c, brisees) => {
    const p = c.pelage;
    aile(ctx, -4, -96, 1.05, c.tissu, brisees > 0);
    for (const [x, coul] of [[-9, melanger(p, ENCRE, 0.35)], [12, p]]) {
      membre(ctx, [[x, -54], [x + 9, -30], [x - 1, -14], [x + 2, -5]], 7, coul);
      for (const d of [-5, 1, 7]) filet(ctx, [[x + 2, -5], [x + 4 + d, 0]], 3);
    }
    forme(ctx, poly(ctx, [[-16, -100], [12, -108], [20, -84], [12, -56], [14, -42], [-14, -42], [-10, -62], [-20, -82]]), p, { decal: 5 });
    for (const y of [-88, -80, -72]) filet(ctx, [[-8, y], [8, y - 3]], 1.7);
    forme(ctx, poly(ctx, [[-16, -52], [17, -54], [26, -26], [14, -32], [6, -18], [-4, -32], [-16, -22]]), c.accent, { decal: 3 });
    const [x, y] = [14, -122];
    forme(ctx, poly(ctx, [[x - 20, y - 6], [x - 12, y - 22], [x + 6, y - 20], [x + 2, y - 8], [x - 8, y + 4], [x - 16, y + 26], [x - 26, y + 18]]), c.cheveux, { decal: 3 });
    forme(ctx, poly(ctx, [[x - 10, y - 14], [x + 8, y - 15], [x + 15, y - 2], [x + 10, y + 13], [x + 2, y + 17], [x - 9, y + 6]]), '#d9cfc2', { decal: 3 });
    forme(ctx, poly(ctx, [[x - 9, y - 4], [x - 24, y - 20], [x - 10, y + 6]]), '#d9cfc2', { decal: 1.5, trait: 1.6 });
    for (const dx of [2, 10]) point(ctx, x + dx, y - 3, 2.4, '#d8463a');
    forme(ctx, poly(ctx, [[x + 1, y + 5], [x + 12, y + 4], [x + 7, y + 13]]), '#5c1c1a', { ombre: 0, trait: 1.2 });
    if (brisees < 2) for (const dx of [2, 8]) forme(ctx, poly(ctx, [[x + dx, y + 5], [x + dx + 2.6, y + 5], [x + dx + 1.3, y + 10.5]]), OS, { ombre: 0, trait: 0.7 });
    for (const [a, b] of [[[16, -98], [40, -84]], [[-14, -96], [22, -70]]]) {
      membre(ctx, [a, [(a[0] + b[0]) / 2 + 4, (a[1] + b[1]) / 2 + 12], b], 6, p);
      for (const d of [-7, 0, 7]) membre(ctx, [b, [b[0] + 17, b[1] + d - 4]], 2, OS);
    }
    return { x: x + 1, y, r: 20 };
  },
  'veuve-de-brume': (ctx, c, brisees) => {
    const v = c.tissu;
    ctx.save();
    ctx.globalAlpha = 0.5;
    for (const [x, y, r] of [[-30, -10, 26], [10, -6, 32], [42, -12, 20]]) point(ctx, x, y, r, melanger(v, OS, 0.2));
    ctx.restore();
    if (brisees < 1) forme(ctx, poly(ctx, [[-10, -146], [-34, -122], [-60, -84], [-72, -40], [-56, -50], [-50, -24], [-36, -46], [-20, -100]]), melanger(v, ENCRE, 0.28), { decal: 5 });
    const pts = [[4, -156], [22, -146], [28, -120], [38, -84], [44, -44], [50, -18]];
    for (let i = 1; i < 9; i++) pts.push([50 - i * 11, i % 2 ? -34 : -12 + (i % 3) * 5]);
    pts.push([-34, -70], [-22, -112], [-14, -142]);
    forme(ctx, poly(ctx, pts), v, { decal: 8 });
    for (const [a, b] of [[[-4, -108], [-16, -44]], [[10, -100], [8, -36]], [[22, -100], [30, -40]]]) filet(ctx, [a, [(a[0] + b[0]) / 2 - 3, (a[1] + b[1]) / 2], b], 2);
    const [x, y] = [9, -134];
    forme(ctx, ell(ctx, x, y, 12, 15), ENCRE, { ombre: 0, trait: 0 });
    forme(ctx, poly(ctx, [[x - 8, y - 5], [x + 8, y - 6], [x + 7, y + 6], [x + 1, y + 12], [x - 6, y + 6]]), '#b9c4c6', { decal: 2, trait: 0 });
    for (const dx of [-3.5, 4]) { point(ctx, x + dx, y - 1, 3.2); point(ctx, x + dx, y - 1, 1.4, '#9fe0ea'); }
    filet(ctx, [[x - 3, y + 7], [x + 4, y + 7]], 2.2);
    for (const [a, b] of [[[24, -108], [62, -100]], [[-12, -104], [46, -78]]]) {
      membre(ctx, [a, b], 5.4, '#b9c4c6');
      for (const d of [-8, -2, 5]) membre(ctx, [b, [b[0] + 16, b[1] + d + 4]], 1.8, '#b9c4c6');
    }
    if (brisees < 2) point(ctx, 72, -98, 2.4, c.accent);
    return { x, y, r: 21 };
  },
  'vouivre-des-clochers': (ctx, c, brisees) => {
    const p = c.pelage;
    ctx.save();
    ctx.translate(16, 4);
    aile(ctx, 2, -84, 0.92, melanger(c.tissu, ENCRE, 0.3));
    ctx.restore();
    serpent(ctx, [[-76, -34], [-66, -10], [-38, -16], [-16, -44]], 3, 15, p);
    forme(ctx, poly(ctx, [[-76, -34], [-82, -50], [-68, -44]]), OS, { decal: 1, trait: 1.5 });
    for (const [x, coul] of [[-12, melanger(p, ENCRE, 0.35)], [12, p]]) {
      membre(ctx, [[x, -48], [x + 13, -28], [x + 2, -14], [x + 5, -5]], 11, coul);
      for (const d of [-6, 2, 10]) forme(ctx, poly(ctx, [[x + d, -6], [x + d + 7, -5], [x + d + 8, 1]]), OS, { ombre: 0, trait: 1 });
    }
    serpent(ctx, [[-18, -46], [6, -66], [26, -86], [22, -112], [30, -130]], 24, 9, p);
    for (const [x, y] of [[-2, -86], [10, -104], [12, -122]]) forme(ctx, poly(ctx, [[x - 4, y + 7], [x - 12, y - 7], [x + 7, y - 2]]), c.accent, { decal: 1.5, trait: 1.5 });
    for (const [x, y] of [[8, -52], [22, -66], [32, -84]]) filet(ctx, [[x - 8, y - 4], [x + 5, y + 4]], 1.8);
    aile(ctx, 4, -82, 1.02, c.tissu, brisees > 0);
    teteDeReptile(ctx, 34, -140, 1.2, p, { cornes: true, oeil: '#ff8a3c', ferme: brisees > 1 });
    if (brisees < 2) for (const [x, y, r] of [[78, -136, 5], [86, -142, 3.4], [84, -130, 2.6]]) point(ctx, x, y, r, '#e8923a');
    return { x: 42, y: -138, r: 25 };
  },
  'hydre-des-marais': (ctx, c, brisees) => {
    const p = c.pelage;
    serpent(ctx, [[-78, -10], [-62, -26], [-40, -22], [-18, -34]], 3, 18, p);
    for (const x of [-26, 26]) { membre(ctx, [[x, -30], [x + 6, -6]], 14, melanger(p, ENCRE, x < 0 ? 0.35 : 0.12)); forme(ctx, ell(ctx, x + 10, -4, 13, 5), p, { decal: 2 }); }
    // Quatre cous ; chaque partie brisée laisse un moignon.
    const cous = [
      [[[-14, -50], [-40, -82], [-34, -116]], -38, -126, 0.82],
      [[[4, -56], [-6, -100], [6, -134]], 4, -146, 0.9],
      [[[22, -50], [46, -78], [46, -104]], 46, -114, 0.95],
      [[[20, -42], [52, -44], [62, -62]], 56, -70, 0.8],
    ];
    const ordre = [0, 3, 1];
    const perdues = new Set(ordre.slice(0, brisees));
    const corps = () => {
      forme(ctx, ell(ctx, 2, -38, 42, 25), p, { decal: 8 });
      for (const [x, y] of [[-22, -54], [-6, -61], [12, -60]]) forme(ctx, poly(ctx, [[x - 7, y + 4], [x - 4, y - 10], [x + 8, y + 2]]), c.accent, { decal: 2, trait: 1.5 });
      for (const [x, y] of [[-14, -28], [4, -24], [22, -30]]) filet(ctx, [[x - 9, y], [x + 9, y + 2]], 1.8);
    };
    const cou = (i) => {
      const [pts, x, y, k] = cous[i];
      if (perdues.has(i)) {
        serpent(ctx, pts.slice(0, 2), 12, 9, p);
        forme(ctx, ell(ctx, ...pts[1], 9, 6), SANG, { decal: 1.5 });
        return;
      }
      serpent(ctx, pts, 12, 7, p);
      teteDeReptile(ctx, x, y, k, p, { crete: c.accent, oeil: '#e6c24a' });
    };
    cou(0);
    cou(1);
    corps();
    cou(3);
    cou(2);
    return { x: 52, y: -112, r: 24 };
  },
  'chimere-du-cirque': (ctx, c, brisees) => {
    const p = c.pelage;
    if (brisees < 1) {
      serpent(ctx, [[-40, -50], [-66, -58], [-72, -90], [-52, -108]], 7, 5, '#5c7048');
      teteDeReptile(ctx, -46, -116, 0.62, '#5c7048', { oeil: '#f4e27a' });
    } else membre(ctx, [[-40, -50], [-54, -54]], 7, SANG);
    ctx.save();
    ctx.scale(1.08, 1.16);
    const r = quadrupede(ctx, { espece: 'lion' }, c);
    ctx.restore();
    // La tête de bouc, plantée au milieu du dos.
    const [bx, by] = [-8, -104];
    const bouc = brisees > 1 ? '#4a4642' : '#a39a8a';
    membre(ctx, [[-8, -66], [-12, -88], [bx - 2, by + 4]], 13, bouc);
    for (const d of [0, 6]) membre(ctx, [[bx - 6 + d, by - 8], [bx - 18 + d, by - 24], [bx - 32 + d, by - 22]], 3.6, OS);
    forme(ctx, poly(ctx, [[bx - 11, by - 8], [bx + 4, by - 11], [bx + 23, by + 4], [bx + 20, by + 12], [bx + 2, by + 10], [bx - 10, by + 6]]), bouc, { decal: 3 });
    forme(ctx, poly(ctx, [[bx + 5, by + 10], [bx + 14, by + 11], [bx + 6, by + 24]]), OS, { ombre: 0, trait: 1.3 });
    point(ctx, bx + 3, by - 2, 2.6, brisees > 1 ? ENCRE : '#ff6a3c');
    // La crinière, autour de la tête de lion redessinée par-dessus.
    const [x, y] = [r.tete.x * 1.08 - 4, r.tete.y * 1.16];
    const pts = [];
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; const k = i % 2 ? 22 : 31; pts.push([x - 6 + Math.cos(a) * k, y + 2 + Math.sin(a) * k]); }
    forme(ctx, poly(ctx, pts), c.cheveux, { decal: 5 });
    forme(ctx, poly(ctx, [[x - 15, y - 11], [x + 6, y - 14], [x + 20, y - 2], [x + 20, y + 8], [x + 8, y + 16], [x - 10, y + 13]]), p, { decal: 4 });
    forme(ctx, poly(ctx, [[x + 2, y + 6], [x + 19, y + 5], [x + 13, y + 14], [x + 4, y + 13]]), '#5c1c1a', { ombre: 0, trait: 1.4 });
    for (const dx of [4, 13]) forme(ctx, poly(ctx, [[x + dx, y + 6], [x + dx + 3.4, y + 6], [x + dx + 1.6, y + 12]]), OS, { ombre: 0, trait: 0.8 });
    point(ctx, x + 19, y, 3);
    point(ctx, x + 4, y - 4, 2.6, '#e6c24a');
    filet(ctx, [[x - 3, y - 10], [x + 10, y - 7]], 2.6);
    if (brisees > 2) entailles(ctx, x - 20, y - 12, 1);
    return { x, y, r: 25 };
  },
};

/** Peint un monstre ; rend la place de sa tête, pour son portrait. */
export function peindreMonstre(ctx, skin, c, brisees = 0) {
  return { tete: DESSINS[skin.dessin ?? skin.id](ctx, c, brisees) };
}
