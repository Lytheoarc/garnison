// Les bâtisses de la ville, dessinées à l'encre (direction artistique, étape 12) : aplats sourds,
// ombre franche à gauche (la lune est à droite), fenêtres et lanternes chaudes. Chaque bâtisse est
// tracée autour de son pied (0, 0), vers le haut, pour le niveau 1 ou 2 ; le plan les pose et les
// met à l'échelle. Tout est tracé ici : rien n'est repris d'un jeu ou d'une banque d'images.

import { GLYPHES } from '../render/icones.js';

/** Les teintes : [face éclairée, face dans l'ombre]. */
export const C = {
  encre: '#0a0807',
  os: '#d8ccac',
  bois: ['#6f5031', '#432f1c'],
  boisVieux: ['#5a4833', '#352a1d'],
  platre: ['#a99b7c', '#6c624d'],
  pierre: ['#7b766d', '#4b4741'],
  brique: ['#7d5846', '#51392e'],
  chaume: ['#8a733f', '#5a492b'],
  tuile: ['#7a3a2c', '#4d251e'],
  ardoise: ['#46515a', '#2c333a'],
  toile: ['#a39676', '#6d634d'],
  sang: ['#96302a', '#611e1a'],
  ocre: ['#a8843a', '#6f5626'],
  feu: ['#f5bd55', '#e07f2c'],
  fer: ['#34353a', '#222327'],
  feuillage: ['#2b3a26', '#1a2418'],
  terre: '#2e271d',
  nuit: '#150f0a',
};

// ---------- Petits outils de tracé ----------
export const r1 = (v) => Math.round(v * 10) / 10;
const pts = (l) => l.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');
export const forme = (l, fill, plus = '') => `<polygon points="${pts(l)}" fill="${fill}"${plus}/>`;
// Un rectangle, tracé en chemin : l'ancien style du plan visait les « rect » des zones, on n'en pose plus.
export const boite = (x, y, l, h, fill, plus = '') => `<path d="M${r1(x)} ${r1(y)}h${r1(l)}v${r1(h)}h${r1(-l)}z" fill="${fill}"${plus}/>`;
export const trait = (d, plus = '') => `<path d="${d}" fill="none"${plus}/>`;
export const plein = (d, fill, plus = '') => `<path d="${d}" fill="${fill}"${plus}/>`;
export const rond = (x, y, r, fill, plus = '') => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${fill}"${plus}/>`;
export const ovale = (x, y, rx, ry, fill, plus = '') => `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="${fill}"${plus}/>`;
export const SANS = ' stroke="none"';
export const FIN = ' stroke-width="1.1"';
export const MOYEN = ' stroke-width="1.7"';
const couleur = (c, l = 1.7) => ` stroke="${c}" stroke-width="${l}"`;

/** Une icône du jeu (src/render/icones.js), centrée en (x, y), de côté t. */
export const glyphe = (nom, x, y, t, fill = C.os) => `<path d="${GLYPHES[nom]}" transform="translate(${r1(x - t / 2)} ${r1(y - t / 2)}) scale(${(t / 24).toFixed(3)})" fill="${fill}" stroke="none"/>`;

/** Un halo chaud (lanterne, feu, fenêtre). */
export const lueur = (x, y, r) => `<circle class="lueur" cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="url(#ville-lueur)" stroke="none" pointer-events="none"/>`;
/** L'ombre portée au pied d'une bâtisse. */
export const ombre = (l, x = 0) => ovale(x - 5, 1, l / 2, 5, '#000', `${SANS} opacity="0.38"`);

/**
 * Un corps de bâtiment : mur, ombre franche à gauche, toit. `pignon` : le pignon fait face (toit en
 * chevron) ; sinon le long pan fait face (grand toit visible). Textures : colombage, planches,
 * rondins, pierres.
 */
export function maison({ x = 0, l, h, t, mur = C.platre, toit = C.tuile, pignon = false, colombage = false, planches = false, rondins = false, pierres = false }) {
  const g = x - l / 2;
  const d = x + l / 2;
  const o = g + l * 0.36;
  let s = '';
  const contour = pignon ? [[g, 0], [g, -h], [x, -h - t], [d, -h], [d, 0]] : [[g, 0], [g, -h], [d, -h], [d, 0]];
  s += forme(contour, mur[0], SANS);
  s += pignon ? forme([[g, 0], [g, -h], [o, -h - t * 0.72], [o, 0]], mur[1], SANS) : boite(g, -h, l * 0.36, h, mur[1], SANS);
  if (planches) for (let i = g + 6; i < d - 2; i += 6) s += trait(`M${r1(i)} -1V${r1(-h + 1)}`, `${FIN} opacity="0.55"`);
  if (rondins) for (let j = -5; j > -h; j -= 5) s += trait(`M${r1(g + 1)} ${j}H${r1(d - 1)}`, `${FIN} opacity="0.6"`);
  if (pierres) for (let j = -6, k = 0; j > -h + 3; j -= 7, k++) s += trait(`M${r1(g + 5 + (k % 2) * 7)} ${j}h6M${r1(x + 2 + (k % 2) * 6)} ${j}h7M${r1(d - 14 + (k % 2) * 4)} ${j}h5`, `${FIN} opacity="0.5"`);
  if (colombage) {
    const b = couleur(C.bois[1], 2);
    s += trait(`M${r1(g)} ${r1(-h * 0.52)}H${r1(d)}M${r1(g + l / 3)} 0V${r1(-h)}M${r1(d - l / 3)} 0V${r1(-h)}M${r1(g + 1)} ${r1(-h * 0.52)}L${r1(g + l / 3)} ${r1(-h)}M${r1(d - 1)} ${r1(-h * 0.52)}L${r1(d - l / 3)} ${r1(-h)}`, b);
    if (pignon) s += trait(`M${r1(g)} ${-h}H${r1(d)}M${r1(x)} ${-h}V${r1(-h - t + 4)}`, b);
  }
  s += forme(contour, 'none');
  if (pignon) {
    s += forme([[g - 6, -h + 5], [x, -h - t - 7], [d + 6, -h + 5], [d - 1, -h + 5], [x, -h - t + 2], [g + 1, -h + 5]], toit[0]);
    s += forme([[g - 6, -h + 5], [x, -h - t - 7], [x, -h - t + 2], [g + 1, -h + 5]], toit[1]);
  } else {
    const f = t * 0.34;
    const pan = [[g - 5, -h + 1], [g + f, -h - t], [d - f, -h - t], [d + 5, -h + 1]];
    s += forme(pan, toit[0], SANS);
    s += forme([[g - 5, -h + 1], [g + f, -h - t], [o + 3, -h - t], [o, -h + 1]], toit[1], SANS);
    s += trait(`M${r1(g - 2)} ${r1(-h - t * 0.33)}H${r1(d + 2)}M${r1(g + 2)} ${r1(-h - t * 0.66)}H${r1(d - 2)}`, `${FIN} opacity="0.5"`);
    s += forme(pan, 'none');
  }
  return s;
}

/** Une porte cintrée, sombre ou éclairée. */
export const porte = (x, l = 10, h = 16, fill = C.nuit) => plein(`M${r1(x - l / 2)} 0V${r1(-h + l / 2)}A${r1(l / 2)} ${r1(l / 2)} 0 0 1 ${r1(x + l / 2)} ${r1(-h + l / 2)}V0Z`, fill, MOYEN);
/** Une porte en ogive. */
const ogive = (x, l, h, fill = C.nuit) => plein(`M${r1(x - l / 2)} 0V${r1(-h * 0.55)}Q${r1(x - l / 2)} ${r1(-h * 0.88)} ${r1(x)} ${r1(-h)}Q${r1(x + l / 2)} ${r1(-h * 0.88)} ${r1(x + l / 2)} ${r1(-h * 0.55)}V0Z`, fill, MOYEN);
/** Une fenêtre : allumée (chaude, avec son halo) ou éteinte. */
export function fenetre(x, y, l = 7, h = 9, allumee = true) {
  return (allumee ? lueur(x, y, l * 1.7) : '') + boite(x - l / 2, y - h / 2, l, h, allumee ? C.feu[0] : C.nuit, MOYEN) + trait(`M${r1(x)} ${r1(y - h / 2)}V${r1(y + h / 2)}M${r1(x - l / 2)} ${r1(y)}H${r1(x + l / 2)}`, FIN);
}
const cheminee = (x, y, l = 7, h = 12, c = C.pierre) => boite(x - l / 2, y - h, l, h, c[1]) + boite(x - l / 2 - 1.5, y - h - 2.5, l + 3, 3, c[0], MOYEN);
export const fumee = (x, y) => trait(`M${r1(x)} ${r1(y)}c-5 -6 5 -10 0 -17c-4 -6 4 -9 1 -15`, ' class="fumee" stroke="#6b6a63" stroke-width="2.6" opacity="0.5"');
/** Une enseigne pendue à sa potence, avec une icône du jeu. `sens` : 1 vers la droite, -1 vers la gauche. */
function enseigne(x, y, nom, sens = 1) {
  const cx = x + sens * 9;
  return trait(`M${r1(x)} ${r1(y)}H${r1(x + sens * 16)}M${r1(cx)} ${r1(y)}v3`, MOYEN) + boite(cx - 7, y + 3, 14, 13, C.nuit, MOYEN) + glyphe(nom, cx, y + 9.5, 9);
}
/** Une lanterne sur son poteau. */
export const lanterne = (x, y, h = 22) => trait(`M${r1(x)} ${r1(y)}V${r1(y - h)}h5v3`, MOYEN) + lueur(x + 5, y - h + 6, 17) + boite(x + 2.5, y - h + 3, 5, 6, C.feu[0], MOYEN);
/** Un mât et sa flamme à deux pointes. */
export const banniere = (x, y, h, c = C.sang, l = 15) => trait(`M${r1(x)} ${r1(y)}V${r1(y - h)}`, MOYEN) + forme([[x, y - h], [x + l, y - h + 1.5], [x + l - 4, y - h + 5], [x + l, y - h + 9], [x, y - h + 9]], c[0], MOYEN);
/** Un étendard pendu le long d'un mur. */
const etendard = (x, y, l = 7, h = 16, c = C.sang) => forme([[x - l / 2, y], [x + l / 2, y], [x + l / 2, y + h], [x, y + h - 4], [x - l / 2, y + h]], c[0], MOYEN);
const tonneau = (x, y) => plein(`M${r1(x - 4)} ${r1(y)}q-1.5 -5.500 0 -11h8q1.500 5.500 0 11z`, C.bois[0], MOYEN) + trait(`M${r1(x - 4.800)} ${r1(y - 3.500)}h9.600M${r1(x - 4.800)} ${r1(y - 7.500)}h9.600`, FIN);
const caisse = (x, y, t = 9) => boite(x - t / 2, y - t, t, t, C.boisVieux[0], MOYEN) + trait(`M${r1(x - t / 2)} ${r1(y - t)}l${t} ${t}`, FIN);
const meule = (x, y, r) => plein(`M${r1(x - r)} ${r1(y)}Q${r1(x - r)} ${r1(y - r * 1.500)} ${r1(x)} ${r1(y - r * 1.700)}Q${r1(x + r)} ${r1(y - r * 1.500)} ${r1(x + r)} ${r1(y)}Z`, C.chaume[0]) + trait(`M${r1(x - r * 0.400)} ${r1(y - 2)}Q${r1(x - r * 0.500)} ${r1(y - r)} ${r1(x - 1)} ${r1(y - r * 1.500)}M${r1(x + r * 0.400)} ${r1(y - 2)}Q${r1(x + r * 0.500)} ${r1(y - r)} ${r1(x + 1)} ${r1(y - r * 1.500)}`, `${FIN} opacity="0.6"`);
/** Un tas de bûches vues en bout : `rangs` rangées en pyramide. */
function buches(x, y, rangs = 3) {
  let s = '';
  for (let j = 0; j < rangs; j++) for (let i = 0; i < rangs - j; i++) {
    const cx = x + (i - (rangs - j - 1) / 2) * 8;
    const cy = y - 4 - j * 7;
    s += rond(cx, cy, 4, C.bois[0], MOYEN) + rond(cx, cy, 1.5, C.bois[1], SANS);
  }
  return s;
}
/** Des pieux taillés, plantés serrés de x1 à x2. */
export function pieux(x1, x2, y, h = 12, c = C.bois) {
  let s = '';
  for (let x = x1; x < x2 - 1; x += 5) s += forme([[x, y], [x, y - h + 3], [x + 2.5, y - h], [x + 5, y - h + 3], [x + 5, y]], x - x1 < (x2 - x1) * 0.36 ? c[1] : c[0], FIN);
  return s;
}
/** Une tente de toile. */
export const tente = (x, y, l, h, c = C.toile) => forme([[x - l / 2, y], [x, y - h], [x + l / 2, y]], c[0]) + forme([[x - l / 2, y], [x, y - h], [x - l * 0.1, y]], c[1], SANS) + forme([[x - l * 0.1, y], [x, y - h * 0.62], [x + l * 0.12, y]], C.nuit, MOYEN) + forme([[x - l / 2, y], [x, y - h], [x + l / 2, y]], 'none') + trait(`M${r1(x)} ${r1(y - h)}v-5`, MOYEN);
/** Un feu de camp et son grand halo. */
export const feuDeCamp = (x, y, r = 34) => lueur(x, y - 6, r) + trait(`M${r1(x - 8)} ${r1(y)}l16 -4M${r1(x - 8)} ${r1(y - 4)}l16 4`, couleur(C.bois[1], 3)) + glyphe('flamme', x, y - 9, 15, C.feu[1]) + glyphe('flamme', x, y - 7, 9, C.feu[0]);
/** Une silhouette encapuchonnée, avec ou sans lance. */
export const silhouette = (x, y, lance = false) => (lance ? trait(`M${r1(x + 5)} ${r1(y)}V${r1(y - 22)}`, MOYEN) : '') + plein(`M${r1(x - 3.500)} ${r1(y)}L${r1(x - 4)} ${r1(y - 9)}Q${r1(x - 4)} ${r1(y - 16)} ${r1(x)} ${r1(y - 16)}Q${r1(x + 4)} ${r1(y - 16)} ${r1(x + 4)} ${r1(y - 9)}L${r1(x + 3.500)} ${r1(y)}Z`, '#2a2119', MOYEN);
/** Un sapin, en trois étages d'encre. */
export const sapin = (x, y, h, c = C.feuillage) => boite(x - 1.5, y - h * 0.18, 3, h * 0.18, C.bois[1], FIN) + [0, 1, 2].map((i) => forme([[x - h * (0.3 - i * 0.07), y - h * (0.16 + i * 0.24)], [x, y - h * (0.62 + i * 0.19)], [x + h * (0.3 - i * 0.07), y - h * (0.16 + i * 0.24)]], c[i % 2 ? 1 : 0], MOYEN)).join('');
/** Un cadre de séchage où une peau est tendue. */
const sechoir = (x, y, c = '#8a6e4c') => trait(`M${r1(x - 7)} ${r1(y)}V${r1(y - 19)}H${r1(x + 7)}V${r1(y)}`, MOYEN) + forme([[x - 5, y - 16], [x - 1.5, y - 15], [x + 1.5, y - 15], [x + 5, y - 16], [x + 4, y - 10], [x + 5, y - 4], [x, y - 6], [x - 5, y - 4], [x - 4, y - 10]], c, FIN);
/** Une cuve de bois. */
const cuve = (x, y, fill = '#3b2a1e') => boite(x - 7, y - 8, 14, 8, C.bois[1], MOYEN) + ovale(x, y - 8, 7, 2.5, fill, MOYEN);

// ---------- Les bâtisses : [largeur au sol, hauteur, dessin(niveau)] ----------
const fermes = {
  ferme: [86, 82, (n) => {
    const l = n > 1 ? 84 : 70;
    const h = n > 1 ? 30 : 26;
    const t = n > 1 ? 32 : 27;
    let s = ombre(l + 30);
    if (n > 1) s += maison({ x: -l / 2 - 11, l: 24, h: 17, t: 12, mur: C.bois, toit: C.chaume, planches: true }) + fenetre(-l / 2 - 12, -9, 7, 7);
    s += maison({ l, h, t, mur: C.bois, toit: C.chaume, planches: true });
    s += porte(2, 24, h - 4) + trait(`M2 0V${-h + 5}`, FIN) + fenetre(-l / 2 + 11, -h + 10, 8, 7, n > 1);
    s += meule(l / 2 + 12, 2, 9);
    if (n > 1) s += trait(`M0 ${-h - t}v-11m-5 2l10 5m-10 0l4 -2.5`, MOYEN) + lanterne(l / 2 - 2, 0, 20);
    return s;
  }],
  boulangerie: [72, 100, (n) => {
    const l = n > 1 ? 56 : 46;
    const h = n > 1 ? 30 : 26;
    const r = n > 1 ? 13 : 11;
    const fx = l / 2 + r - 1;
    let s = ombre(l + 30, 8);
    s += cheminee(l / 5, -h - 14, 7, 16) + fumee(l / 5, -h - 32);
    s += maison({ l, h, t: 22, mur: C.platre, toit: C.tuile, colombage: true });
    s += porte(-l / 4, 10, 16) + fenetre(l / 4 - 2, -h * 0.26 - 4, 8, 9) + (n > 1 ? fenetre(l / 4 - 2, -h * 0.76, 7, 7) : '');
    // Le four : un dôme de pierre, la gueule rougeoyante.
    s += plein(`M${r1(fx - r)} 0V${r1(-r * 0.6)}A${r} ${r} 0 0 1 ${r1(fx + r)} ${r1(-r * 0.6)}V0Z`, C.pierre[0]) + lueur(fx, -5, r * 1.5) + porte(fx, r * 0.9, r * 0.9, C.feu[1]);
    s += enseigne(-l / 2, -h + 3, 'pain', -1);
    return s;
  }],
  cantine: [84, 84, (n) => {
    const l = n > 1 ? 78 : 64;
    const h = 22;
    let s = ombre(l + 24);
    s += cheminee(l / 3, -h - 12, 7, 14) + fumee(l / 3, -h - 28) + (n > 1 ? cheminee(-l / 4, -h - 12, 7, 14) : '');
    s += maison({ l, h, t: 18, mur: C.bois, toit: C.chaume, planches: true });
    // Le comptoir ouvert sous son auvent de toile.
    const cg = -l / 2 + 7;
    const cl = l * 0.46;
    s += lueur(cg + cl / 2, -10, 20) + boite(cg, -h + 6, cl, 10, C.feu[1], MOYEN) + trait(`M${r1(cg + cl / 3)} ${-h + 6}v10M${r1(cg + cl * 0.66)} ${-h + 6}v10`, FIN);
    s += forme([[cg - 2, -h + 4], [cg + cl + 2, -h + 4], [cg + cl + 6, -h + 10], [cg - 6, -h + 10]], C.toile[0], MOYEN);
    s += porte(l / 4 + 2, 10, 16);
    // La marmite sur son trépied.
    const mx = l / 2 + 11;
    s += lueur(mx, -4, 16) + trait(`M${r1(mx - 8)} 0l8 -19l8 19M${r1(mx)} -19v7`, MOYEN) + glyphe('flamme', mx, -3, 8, C.feu[1]) + plein(`M${r1(mx - 5)} -12h10q0 7 -5 7q-5 0 -5 -7z`, C.fer[0], MOYEN);
    if (n > 1) s += boite(-l / 2 - 17, -6, 13, 2.5, C.bois[0], MOYEN) + trait(`M${r1(-l / 2 - 15)} -4v5m9 -5v5`, MOYEN) + enseigne(-l / 2, -h - 3, 'marmite', -1);
    return s;
  }],
  puits: [38, 54, (n) => {
    let s = ombre(40);
    s += boite(-12, n > 1 ? -34 : -30, 3, n > 1 ? 26 : 22, C.bois[1], MOYEN) + boite(9, n > 1 ? -34 : -30, 3, n > 1 ? 26 : 22, C.bois[0], MOYEN);
    s += plein('M-13 0V-9A13 4 0 0 1 13 -9V0A13 4 0 0 1 -13 0Z', C.pierre[0]) + plein('M-13 0V-9A13 4 0 0 1 -4 -5.3V3.7A13 4 0 0 1 -13 0Z', C.pierre[1], SANS) + trait('M-13 -4.5A13 4 0 0 0 13 -4.5', FIN) + ovale(0, -9, 13, 4, '#07090a');
    s += trait(`M0 ${n > 1 ? -31 : -28}V-17`, FIN) + boite(-3, -18, 6, 6, C.bois[0], MOYEN);
    if (n > 1) s += forme([[-19, -32], [0, -46], [19, -32]], C.tuile[0]) + forme([[-19, -32], [0, -46], [-5, -32]], C.tuile[1], SANS) + forme([[-19, -32], [0, -46], [19, -32]], 'none') + lueur(13, -22, 12) + boite(11, -26, 4, 5, C.feu[0], FIN);
    else s += boite(-15, -32, 30, 3.5, C.bois[0], MOYEN);
    return s;
  }],
  'cabane-de-chasseur': [62, 58, (n) => {
    const l = n > 1 ? 50 : 40;
    const h = 22;
    const t = 19;
    let s = ombre(l + 26, 6);
    if (n > 1) s += maison({ x: -l / 2 - 9, l: 15, h: 8, t: 7, mur: C.boisVieux, toit: C.bois, pignon: true }) + porte(-l / 2 - 9, 6, 6);
    s += maison({ l, h, t, mur: C.boisVieux, toit: C.bois, pignon: true, rondins: true });
    s += porte(n > 1 ? -6 : 0, 10, 15) + (n > 1 ? fenetre(11, -11, 7, 8) : '');
    // Les bois de cerf au-dessus de la porte.
    s += trait(`M0 ${-h - 1}v-4q-6 -1 -8 -8m4 5l-1 -5M0 ${-h - 5}q6 -1 8 -8m-4 5l1 -5`, couleur(C.os, 1.6));
    s += sechoir(l / 2 + 11, 1) + (n > 1 ? sechoir(l / 2 + 27, 2, '#6e5a44') : '');
    return s;
  }],
};

const chantiers = {
  bucheron: [84, 52, (n) => {
    const l = n > 1 ? 70 : 56;
    let s = ombre(l + 34, 10);
    // Le hangar ouvert de la scierie : un toit sur ses poteaux.
    s += boite(-l / 2 + 4, -24, l - 8, 24, '#17110c', SANS);
    s += boite(-l / 2 + 2, -26, 4, 26, C.bois[1], MOYEN) + boite(l / 2 - 6, -26, 4, 26, C.bois[0], MOYEN) + (n > 1 ? boite(-2, -26, 4, 26, C.bois[0], MOYEN) : '');
    const pan = [[-l / 2 - 5, -24], [-l / 2 + 8, -40], [l / 2 - 8, -40], [l / 2 + 5, -24]];
    s += forme(pan, C.bois[0]) + forme([[-l / 2 - 5, -24], [-l / 2 + 8, -40], [-l * 0.12, -40], [-l * 0.15, -24]], C.bois[1], SANS) + trait(`M${r1(-l / 2 + 1)} -32H${r1(l / 2 - 1)}`, `${FIN} opacity="0.5"`) + forme(pan, 'none');
    // Le tronc sur son chevalet, la scie plantée dedans.
    const cx = n > 1 ? -l / 4 : -4;
    s += trait(`M${r1(cx - 11)} 0l6 -11M${r1(cx - 5)} 0l-6 -11M${r1(cx + 7)} 0l6 -11M${r1(cx + 13)} 0l-6 -11`, MOYEN) + boite(cx - 17, -15, 36, 7, C.bois[0]) + rond(cx + 19, -11.5, 3.5, C.platre[0], MOYEN) + trait(`M${r1(cx + 2)} -15l5 -9l3 1l-4 8`, MOYEN);
    s += buches(l / 2 + 17, 1, n > 1 ? 4 : 3);
    // La souche et la hache.
    s += boite(-l / 2 - 15, -6, 11, 6, C.bois[1], MOYEN) + ovale(-l / 2 - 9.5, -6, 5.5, 2, C.platre[0], MOYEN) + trait(`M${r1(-l / 2 - 9)} -7l7 -11`, MOYEN) + forme([[-l / 2 - 4, -19], [-l / 2 + 1, -18], [-l / 2 - 1, -13]], C.fer[0], FIN);
    if (n > 1) s += boite(l / 4 - 6, -5, 20, 2.5, C.platre[0], FIN) + boite(l / 4 - 4, -7.5, 20, 2.5, C.platre[1], FIN) + boite(l / 4 - 6, -10, 20, 2.5, C.platre[0], FIN) + lanterne(l / 2 - 4, -24, -10);
    return s;
  }],
  carriere: [96, 94, (n) => {
    const l = n > 1 ? 94 : 78;
    const h = n > 1 ? 58 : 46;
    const g = -l / 2;
    const d = l / 2;
    let s = ombre(l + 10);
    // La paroi taillée en gradins.
    s += forme([[g, 0], [g + 5, -h * 0.58], [g + 20, -h * 0.62], [g + 24, -h], [d - 22, -h * 0.94], [d - 15, -h * 0.56], [d - 2, -h * 0.5], [d + 3, 0]], C.pierre[1]);
    s += forme([[g + 24, -h], [d - 22, -h * 0.94], [d - 15, -h * 0.56], [g + 30, -h * 0.5]], C.pierre[0], SANS);
    s += forme([[g + 30, -h * 0.5], [d - 15, -h * 0.56], [d - 2, -h * 0.5], [d + 3, 0], [g + 36, 0]], '#64605a', SANS);
    s += trait(`M${r1(g + 30)} ${r1(-h * 0.5)}L${r1(d - 15)} ${r1(-h * 0.56)}M${r1(g + 30)} ${r1(-h * 0.5)}L${r1(g + 36)} 0M${r1(g + 24)} ${r1(-h)}L${r1(g + 30)} ${r1(-h * 0.5)}M${r1(g + 34)} ${r1(-h * 0.26)}L${r1(d)} ${r1(-h * 0.27)}M${r1(g + 9)} ${r1(-h * 0.3)}l18 -2`, FIN);
    s += forme([[g, 0], [g + 5, -h * 0.58], [g + 20, -h * 0.62], [g + 24, -h], [d - 22, -h * 0.94], [d - 15, -h * 0.56], [d - 2, -h * 0.5], [d + 3, 0]], 'none');
    // Les blocs taillés.
    s += boite(g + 6, -8, 14, 8, C.pierre[0], MOYEN) + boite(g + 22, -8, 13, 8, '#8a857b', MOYEN) + boite(g + 13, -15, 13, 7, C.pierre[0], MOYEN);
    // La chèvre de levage.
    const cx = d - 18;
    s += trait(`M${r1(cx - 11)} 0L${r1(cx)} -34L${r1(cx + 11)} 0M${r1(cx - 6)} -16h12`, couleur(C.bois[0], 2.6)) + trait(`M${r1(cx)} -33v18`, FIN) + boite(cx - 5, -15, 10, 7, '#8a857b', MOYEN);
    if (n > 1) s += trait(`M${r1(g + 28)} ${r1(-h)}V${r1(-h - 26)}l26 8M${r1(g + 28)} ${r1(-h - 14)}l12 -8`, couleur(C.bois[0], 2.6)) + trait(`M${r1(g + 54)} ${r1(-h - 18)}v16`, FIN) + boite(g + 50, -h - 3, 8, 6, '#8a857b', FIN) + boite(-8, -9, 18, 6, C.bois[0], MOYEN) + rond(-4, -2.5, 3, C.bois[1], MOYEN) + rond(6, -2.5, 3, C.bois[1], MOYEN) + lanterne(g - 6, 0, 20);
    return s;
  }],
};

/** Un étal : comptoir, montants, auvent rayé. */
function etal(x, c, l = 30) {
  const g = x - l / 2;
  let s = trait(`M${r1(g + 1.500)} -9V-25M${r1(g + l - 1.500)} -9V-25`, MOYEN);
  s += boite(g, -10, l, 10, C.bois[1], MOYEN) + rond(g + 6, -12.5, 2.5, C.ocre[0], FIN) + rond(g + 11, -12.5, 2.5, C.sang[0], FIN) + boite(g + l - 13, -15, 8, 5, C.platre[0], FIN);
  const haut = [[g - 4, -21], [g + 2, -30], [g + l - 2, -30], [g + l + 4, -21]];
  s += forme(haut, c[0], SANS);
  for (let i = 0; i < 4; i += 2) s += forme([[g - 4 + (l + 8) * i / 4, -21], [g + 2 + (l - 4) * i / 4, -30], [g + 2 + (l - 4) * (i + 1) / 4, -30], [g - 4 + (l + 8) * (i + 1) / 4, -21]], C.os, `${SANS} opacity="0.75"`);
  return s + forme(haut, 'none');
}

const autres = {
  marche: [150, 62, (n) => {
    let s = ombre(n > 1 ? 160 : 110);
    if (n > 1) {
      // La halle : un grand toit de tuiles sur ses poteaux, une lanterne pendue.
      s += boite(-24, -30, 48, 30, '#17110c', SANS) + boite(-27, -31, 4, 31, C.bois[1], MOYEN) + boite(23, -31, 4, 31, C.bois[0], MOYEN) + boite(-2, -31, 4, 31, C.bois[0], MOYEN);
      s += lueur(-12, -19, 22) + trait('M-12 -30v7', FIN) + boite(-14.5, -23, 5, 6, C.feu[0], MOYEN) + lueur(12, -19, 22) + trait('M12 -30v7', FIN) + boite(9.5, -23, 5, 6, C.feu[0], MOYEN);
      const pan = [[-33, -29], [-20, -52], [20, -52], [33, -29]];
      s += forme(pan, C.tuile[0]) + forme([[-33, -29], [-20, -52], [-8, -52], [-11, -29]], C.tuile[1], SANS) + trait('M-29 -37H29M-25 -45H25', `${FIN} opacity="0.5"`) + forme(pan, 'none');
      s += etal(-56, C.sang) + etal(57, C.ocre) + tonneau(-8, 1) + tonneau(1, 2) + caisse(13, 1) + caisse(-33, 2, 8);
      s += lanterne(-78, 0, 24);
    } else {
      s += etal(-32, C.sang) + etal(6, C.ocre) + tonneau(30, 1) + caisse(41, 1) + caisse(38, -8, 7) + lanterne(52, 0, 24);
    }
    return s;
  }],
  herboriste: [58, 58, (n) => {
    const l = n > 1 ? 46 : 38;
    const h = 22;
    let s = ombre(l + 26, 8);
    s += maison({ l, h, t: 20, mur: C.platre, toit: C.chaume, pignon: true, colombage: true });
    s += porte(l / 5, 9, 15) + (n > 1 ? fenetre(0, -h - 5, 6, 6) : '');
    // Les bouquets pendus à sécher sous l'avant-toit.
    for (let i = 0; i <= 1; i++) s += trait(`M${r1(i * l / 4 + 2)} ${-h + 1}v5m-1.500 -1l1.500 2l1.500 -2`, couleur('#5d7a45', 1.6));
    // Le carré de simples.
    const bx = l / 2 + 4;
    const bl = n > 1 ? 20 : 15;
    s += boite(bx, -4, bl, 4, '#2c2318', MOYEN);
    for (let i = 3; i < bl; i += 4.5) s += trait(`M${r1(bx + i)} -4v-5m-2 1l2 2l2 -2`, couleur('#5d7a45', 1.5));
    s += enseigne(-l / 2 + 1, -h + 1, 'feuille');
    return s;
  }],
  chapelle: [70, 128, (n) => {
    const l = n > 1 ? 52 : 44;
    const h = n > 1 ? 38 : 32;
    const t = n > 1 ? 30 : 26;
    let s = ombre(l + (n > 1 ? 34 : 14), n > 1 ? -8 : 0);
    if (n > 1) {
      // Le Temple : une tour à flèche d'ardoise épaule la nef.
      const tx = -l / 2 - 7;
      s += boite(tx - 10, -76, 20, 76, C.pierre[0], SANS) + boite(tx - 10, -76, 7, 76, C.pierre[1], SANS) + boite(tx - 10, -76, 20, 76, 'none');
      s += forme([[tx - 13, -75], [tx, -108], [tx + 13, -75]], C.ardoise[0]) + forme([[tx - 13, -75], [tx, -108], [tx - 3, -75]], C.ardoise[1], SANS) + forme([[tx - 13, -75], [tx, -108], [tx + 13, -75]], 'none');
      s += fenetre(tx, -60, 5, 10) + fenetre(tx, -34, 5, 9) + trait(`M${r1(tx)} -108v-8`, MOYEN) + rond(tx, -118, 2.5, C.ocre[0], FIN);
    }
    s += maison({ l, h, t, mur: C.pierre, toit: C.ardoise, pignon: true, pierres: true });
    s += ogive(0, 13, 21) + lueur(0, -h - 3, 15) + rond(0, -h - 3, n > 1 ? 7 : 5, C.feu[0], MOYEN) + trait(n > 1 ? `M-7 ${-h - 3}h14M0 ${-h - 10}v14M-5 ${-h - 8}l10 10M5 ${-h - 8}l-10 10` : `M-5 ${-h - 3}h10M0 ${-h - 8}v10`, FIN);
    if (n > 1) s += forme([[l / 2, 0], [l / 2, -h * 0.7], [l / 2 + 6, -h * 0.4], [l / 2 + 6, 0]], C.pierre[0], MOYEN) + lueur(-11, -7, 9) + lueur(11, -7, 9) + boite(-12, -8, 2, 8, C.os, FIN) + boite(10, -8, 2, 8, C.os, FIN) + rond(-11, -10, 1.6, C.feu[0], SANS) + rond(11, -10, 1.6, C.feu[0], SANS);
    else s += boite(-4, -h - t - 15, 8, 11, C.pierre[0], MOYEN) + forme([[-6.5, -h - t - 14], [0, -h - t - 25], [6.5, -h - t - 14]], C.ardoise[0], MOYEN) + rond(0, -h - t - 9, 2, C.ocre[0], FIN);
    return s;
  }],
  forge: [80, 106, (n) => {
    const l = n > 1 ? 66 : 54;
    const h = n > 1 ? 31 : 27;
    const t = 21;
    let s = ombre(l + 28, 6);
    s += cheminee(l / 4, -h - 8, 13, 26) + fumee(l / 4 + 1, -h - 37) + rond(l / 4 - 3, -h - 40, 1.3, C.feu[0], SANS) + rond(l / 4 + 5, -h - 46, 1.1, C.feu[1], SANS) + rond(l / 4 - 1, -h - 52, 1, C.feu[0], SANS);
    if (n > 1) s += cheminee(-l / 4, -h - 8, 9, 20) + fumee(-l / 4, -h - 31);
    s += maison({ l, h, t, mur: C.pierre, toit: C.ardoise, pierres: true });
    // Le foyer : une large arche qui rougeoie.
    const fx = -l / 6;
    s += lueur(fx, -9, n > 1 ? 34 : 28) + porte(fx, 24, 21, C.feu[1]) + plein(`M${r1(fx - 7)} 0q1 -9 7 -15q6 6 7 15z`, C.feu[0], SANS) + trait(`M${r1(fx - 12)} 0h24`, MOYEN);
    s += fenetre(l / 2 - 10, -h * 0.55, 7, 8, n > 1);
    // L'enclume sur son billot.
    const ex = l / 2 + 11;
    s += boite(ex - 5, -6, 10, 6, C.bois[1], MOYEN) + plein(`M${r1(ex - 5)} -6v-2.500h2.500v-2.500h-5.500l-3 -3.500h18v3.500h-4.500v2.500h2.500v2.500z`, C.fer[0], MOYEN);
    s += enseigne(l / 2, -h + 1, 'marteau');
    if (n > 1) s += boite(ex + 9, -5, 15, 5, C.bois[1], MOYEN) + boite(ex + 10.5, -5, 12, 2, '#23353b', SANS) + trait(`M${r1(l / 2 - 20)} 0v-15m5 15v-13m5 13v-15M${r1(l / 2 - 22)} -6h14`, MOYEN);
    return s;
  }],
  tannerie: [70, 56, (n) => {
    const l = n > 1 ? 52 : 44;
    const h = 24;
    let s = ombre(l + 30, 8);
    s += maison({ l, h, t: 19, mur: C.bois, toit: C.boisVieux, planches: true });
    s += porte(-l / 3.2, 10, 16) + fenetre(-2, -h / 2 - 3, 8, 8);
    s += sechoir(l / 2 - 3, 2) + (n > 1 ? '' : cuve(l / 2 + 13, 2));
    if (n > 1) s += sechoir(l / 2 - 19, 3, '#75603f') + cuve(l / 2 + 11, -8, '#4a3222') + cuve(l / 2 + 13, 4);
    return s;
  }],
  caserne: [124, 98, (n) => {
    const l = 80;
    const h = n > 1 ? 40 : 28;
    let s = ombre(l + 50, 10);
    if (n > 1) {
      // La tour d'angle, crénelée.
      const tx = -l / 2 - 5;
      s += boite(tx - 11, -64, 22, 64, C.pierre[0], SANS) + boite(tx - 11, -64, 8, 64, C.pierre[1], SANS) + plein(`M${r1(tx - 11)} 0V-70h5v5h4v-5h4v5h4v-5h5V0Z`, 'none') + boite(tx - 11, -70, 5, 6, C.pierre[1], SANS) + plein(`M${r1(tx - 11)} -64V-70h5v5h4v-5h4v5h4v-5h5v6`, C.pierre[0]) + fenetre(tx, -46, 4, 10) + banniere(tx, -68, 20, C.sang, 16);
    }
    s += maison({ l, h, t: 20, mur: C.pierre, toit: C.tuile, pierres: true });
    s += porte(0, 13, 19) + etendard(-13, -22, 6, 15) + etendard(13, -22, 6, 15);
    s += fenetre(-28, -15, 7, 9) + fenetre(28, -15, 7, 9);
    if (n > 1) s += trait(`M${-l / 2} -28H${l / 2}`, FIN) + fenetre(-28, -34, 6, 7) + fenetre(-10, -34, 6, 7) + fenetre(10, -34, 6, 7) + fenetre(28, -34, 6, 7);
    // La cour d'exercice : palissade courte, mannequin de paille, râtelier.
    const cx = l / 2 + 4;
    s += pieux(cx, cx + 35, 0, 15);
    s += trait(`M${r1(cx + 14)} 3v-20m-7 6h14`, couleur(C.bois[0], 2.6)) + rond(cx + 14, -19, 3.5, C.chaume[0], MOYEN) + rond(cx + 9, -9, 4, C.sang[0], MOYEN);
    s += trait(`M${r1(cx + 25)} 4v-22m6 22v-24m-9 14h12`, MOYEN) + forme([[cx + 23.5, -18], [cx + 25, -23], [cx + 26.5, -18]], C.fer[0], FIN) + forme([[cx + 29.5, -20], [cx + 31, -25], [cx + 32.5, -20]], C.fer[0], FIN);
    return s;
  }],
  'hotel-de-ville': [70, 144, (n) => {
    const l = n > 1 ? 64 : 54;
    const h = n > 1 ? 40 : 34;
    const t = n > 1 ? 32 : 28;
    let s = ombre(l + 16);
    if (n > 1) {
      // Le beffroi et son cadran.
      const y = -h - t;
      s += boite(-9, y - 24, 18, 44, C.platre[0], SANS) + boite(-9, y - 24, 6.5, 44, C.platre[1], SANS) + boite(-9, y - 24, 18, 44, 'none');
      s += forme([[-12, y - 23], [0, y - 48], [12, y - 23]], C.ardoise[0]) + forme([[-12, y - 23], [0, y - 48], [-3, y - 23]], C.ardoise[1], SANS) + forme([[-12, y - 23], [0, y - 48], [12, y - 23]], 'none');
      s += rond(0, y - 12, 5.5, C.os, MOYEN) + trait(`M0 ${y - 12}v-3.500M0 ${y - 12}h2.500`, FIN) + banniere(0, y - 47, 16, C.sang, 13);
    } else {
      const y = -h - t;
      s += boite(-4.5, y - 16, 9, 14, C.platre[1], MOYEN) + forme([[-7, y - 15], [0, y - 27], [7, y - 15]], C.ardoise[0], MOYEN) + rond(0, y - 9, 2, C.ocre[0], FIN);
    }
    s += maison({ l, h, t, mur: C.platre, toit: C.tuile, pignon: true, colombage: true });
    s += boite(-11, -2.5, 22, 2.5, C.pierre[0], FIN) + porte(0, 15, 21) + trait('M0 -2.500V-20', FIN);
    s += fenetre(-l / 3.1, -h * 0.26, 8, 9) + fenetre(l / 3.1, -h * 0.26, 8, 9) + fenetre(-l / 3.1, -h * 0.76, 7, 8) + fenetre(l / 3.1, -h * 0.76, 7, 8) + fenetre(0, -h - 8, 7, 9);
    if (n > 1) s += etendard(-l / 6 - 3, -h + 2, 6, 15) + etendard(l / 6 + 3, -h + 2, 6, 15) + lanterne(-l / 2 - 5, 0, 20);
    return s;
  }],
  guilde: [56, 96, (n) => {
    const l = n > 1 ? 50 : 42;
    const h = n > 1 ? 38 : 31;
    const k = n > 1 ? 4 : 3;
    const pas = l / (2 * k + 2);
    const g = -l / 2;
    // Le pignon à redents.
    const haut = [[g, -h]];
    for (let i = 1; i <= k; i++) haut.push([g + i * pas, -h - (i - 1) * 7], [g + i * pas, -h - i * 7]);
    const contour = [[g, 0], ...haut, ...haut.map(([x, y]) => [-x, y]).reverse(), [-g, 0]];
    let s = ombre(l + 14);
    s += forme(contour, C.brique[0], SANS) + forme([[g, 0], ...haut.filter(([x]) => x <= g + l * 0.36), [g + l * 0.36, -h - 7 * Math.min(k, Math.floor(l * 0.36 / pas))], [g + l * 0.36, 0]], C.brique[1], SANS);
    for (let j = -7, i = 0; j > -h; j -= 7, i++) s += trait(`M${r1(g + 4 + (i % 2) * 6)} ${j}h6M${r1(2 + (i % 2) * 5)} ${j}h7`, `${FIN} opacity="0.45"`);
    s += forme(contour, 'none');
    s += porte(0, 11, 17) + fenetre(-l / 3.4, -h * 0.34, 7, 9) + fenetre(l / 3.4, -h * 0.34, 7, 9) + fenetre(-l / 3.4, -h * 0.78, 6, 7) + fenetre(l / 3.4, -h * 0.78, 6, 7) + fenetre(0, -h - 6, 6, 8);
    s += enseigne(l / 2, -h * 0.62, 'diplome');
    if (n > 1) s += rond(0, -h - k * 7 + 9, 4, C.ocre[0], MOYEN) + lanterne(g - 4, 0, 20) + trait(`M0 ${-h - k * 7}v-9`, MOYEN) + rond(0, -h - k * 7 - 10, 2, C.ocre[0], FIN);
    return s;
  }],
  ambassade: [70, 82, (n) => {
    const l = n > 1 ? 64 : 54;
    const h = n > 1 ? 34 : 28;
    const t = 18;
    const drapeaux = [['#3f607c', '#2a4156'], ['#51714a', '#364c31'], C.ocre, ['#66496f', '#45314b']];
    let s = ombre(l + 14);
    const mats = n > 1 ? [-l / 2 + 9, -l / 6, l / 6, l / 2 - 9] : [-l / 4, l / 4];
    mats.forEach((x, i) => { s += banniere(x, -h - t + 2, 20, drapeaux[i % drapeaux.length], 13); });
    s += maison({ l, h, t, mur: C.pierre, toit: C.ardoise, pierres: true });
    // Le porche à colonnes.
    const pl = n > 1 ? 30 : 20;
    s += forme([[-pl / 2 - 3, -20], [0, -28], [pl / 2 + 3, -20]], C.ardoise[0], MOYEN) + boite(-pl / 2, -20, 3.5, 20, C.os, FIN) + boite(pl / 2 - 3.5, -20, 3.5, 20, C.os, FIN) + (n > 1 ? boite(-pl / 2 + 7, -20, 3, 20, C.os, FIN) + boite(pl / 2 - 10, -20, 3, 20, C.os, FIN) : '');
    s += porte(0, 9, 15, C.feu[1]) + lueur(0, -8, 14);
    s += fenetre(-l / 2 + 9, -h * 0.5, 7, 10) + fenetre(l / 2 - 9, -h * 0.5, 7, 10);
    if (n > 1) s += fenetre(-l / 2 + 9, -h + 7, 6, 6) + fenetre(l / 2 - 9, -h + 7, 6, 6) + fenetre(0, -h + 2, 6, 5);
    return s;
  }],
  'tour-de-guet': [34, 110, (n) => {
    let s = ombre(40);
    if (n > 1) {
      s += forme([[-13, 0], [-10, -50], [10, -50], [13, 0]], C.pierre[0], SANS) + forme([[-13, 0], [-10, -50], [-3, -50], [-4, 0]], C.pierre[1], SANS) + trait('M-8 -12h6M2 -22h7M-7 -34h6M1 -42h6', `${FIN} opacity="0.5"`) + forme([[-13, 0], [-10, -50], [10, -50], [13, 0]], 'none');
      s += porte(0, 8, 12) + fenetre(0, -30, 4, 9);
      s += boite(-15, -64, 30, 15, C.bois[0], SANS) + boite(-15, -64, 10, 15, C.bois[1], SANS) + lueur(0, -57, 18) + boite(-8, -61, 16, 8, C.feu[1], MOYEN) + trait('M-3 -61v8M3 -61v8', FIN) + boite(-15, -64, 30, 15, 'none');
      s += forme([[-18, -63], [0, -86], [18, -63]], C.ardoise[0]) + forme([[-18, -63], [0, -86], [-4, -63]], C.ardoise[1], SANS) + forme([[-18, -63], [0, -86], [18, -63]], 'none') + banniere(0, -85, 15, C.sang, 13);
    } else {
      // Quatre montants, une plate-forme, un petit toit, une lanterne de veille.
      s += trait('M-12 0L-8 -54M12 0L8 -54M-11 -14L9 -36M11 -14L-9 -36M-10 -26H10', couleur(C.bois[0], 2.8));
      s += trait('M-3 0V-54M3 0V-54M-3 -8h6M-3 -17h6M-3 -26h6M-3 -35h6M-3 -44h6', FIN);
      s += boite(-13, -57, 26, 4, C.bois[1], MOYEN) + lueur(0, -64, 16) + boite(-2.5, -67, 5, 6, C.feu[0], FIN) + boite(-12, -66, 24, 9, 'none', MOYEN) + trait('M-11 -66V-74M11 -66V-74', MOYEN);
      s += forme([[-16, -73], [0, -85], [16, -73]], C.chaume[0]) + forme([[-16, -73], [0, -85], [-4, -73]], C.chaume[1], SANS) + forme([[-16, -73], [0, -85], [16, -73]], 'none');
    }
    return s;
  }],
  'relais-des-eclaireurs': [64, 80, (n) => {
    const l = n > 1 ? 44 : 36;
    const h = 20;
    let s = ombre(l + 28, 6);
    s += maison({ l, h, t: 16, mur: C.bois, toit: C.chaume, planches: true });
    s += porte(-l / 5, 9, 14) + fenetre(l / 5 + 1, -11, 7, 7);
    // La barre où l'on attache les chevaux, et le fanion des éclaireurs.
    s += trait(`M${r1(-l / 2 - 16)} 0v-9h11v9`, couleur(C.bois[0], 2.4));
    s += banniere(l / 2 + 9, 1, n > 1 ? 30 : 34, C.ocre, 15);
    if (n > 1) s += trait(`M${r1(l / 2 + 22)} 2V-58h7v4`, MOYEN) + lueur(l / 2 + 29, -50, 20) + boite(l / 2 + 26, -54, 6, 7, C.feu[0], MOYEN) + glyphe('oeil', l / 2 + 29, -66, 9, C.ocre[0]);
    return s;
  }],
};

/** Les défenses, vues de près (jeton sur le plan quand un autre mur tient l'enceinte, vignette des panneaux). */
const defenses = {
  palissade: [44, 40, (n) => ombre(44) + pieux(-18, 18, 0, 22) + trait('M-19 -9H19', MOYEN) + (n > 1 ? [-16, -6, 4, 14].map((x) => forme([[x, 2], [x + 4, 2], [x - 4, 12]], C.bois[0], FIN)).join('') : '')],
  murailles: [48, 56, (n) => ombre(48) + boite(-20, -26, 40, 26, C.pierre[0], SANS) + boite(-20, -26, 14, 26, C.pierre[1], SANS) + plein('M-20 0V-33h7v7h6v-7h7v7h6v-7h7v7h7V0Z', 'none') + plein('M-20 -26V-33h7v7h6v-7h7v7h6v-7h7v7h7v1', C.pierre[0]) + boite(-20, -33, 7, 7, C.pierre[1], SANS) + boite(-20, -33, 7, 7, 'none') + trait('M-14 -8h7M2 -8h8M-6 -17h8M10 -17h6', `${FIN} opacity="0.5"`) + (n > 1 ? trait('M-20 -22H20', MOYEN) + lanterne(0, -33, 14) : '')],
};

/** Un bâtiment sans dessin à lui (après la V1) : une maison à colombage, son enseigne. */
const batisse = [50, 70, (n) => {
  const l = n > 1 ? 46 : 38;
  const h = n > 1 ? 32 : 24;
  return ombre(l + 12) + maison({ l, h, t: 20, mur: C.platre, toit: C.tuile, pignon: true, colombage: true }) + porte(-l / 5, 9, 15) + fenetre(l / 5, -11, 7, 8) + (n > 1 ? fenetre(0, -h - 3, 6, 7) : '') + enseigne(l / 2, -h + 4, 'maison');
}];

const BATISSES = { ...fermes, ...chantiers, ...autres, ...defenses };
/** Le dessin d'un bâtiment à son niveau (1 ou 2), autour de son pied en (0, 0). */
export const dessinBatisse = (id, niveau) => (BATISSES[id] ?? batisse)[2](niveau);
/** La largeur au sol de sa parcelle. */
export const largeurBatisse = (id) => (BATISSES[id] ?? batisse)[0];
/** Sa hauteur, fumées et bannières comprises (pour cadrer une vignette). */
export const hauteurBatisse = (id) => (BATISSES[id] ?? batisse)[1];

/** Une chaumière de décor, pour l'arrière-plan : la ville se remplit quand elle grandit. */
export function chaumiere(i) {
  const l = 26 + (i * 7) % 12;
  const h = 15 + (i * 5) % 7;
  const toits = [C.chaume, C.tuile, C.ardoise, C.boisVieux];
  const murs = [C.platre, C.bois, C.platre, C.pierre];
  return maison({ l, h, t: 15 + (i * 3) % 6, mur: murs[i % 4], toit: toits[(i * 3 + 1) % 4], pignon: i % 3 === 0, colombage: i % 4 === 0 || i % 4 === 2 }) + fenetre((i % 2 ? 1 : -1) * l / 5, -h / 2, 6, 7) + (i % 2 ? porte(-l / 5, 7, 10) : '');
}

/** La maison de la garnison, selon le rang de la ville : tente de commandement, maison forte, donjon. */
export function quartierGeneral(rang) {
  let s = '';
  if (rang <= 0) {
    s += ombre(86, -4) + tente(-40, 0, 26, 22) + tente(-6, 0, 50, 40) + banniere(-32, -1, 44, C.sang, 20);
  } else if (rang <= 2) {
    const h = rang > 1 ? 34 : 28;
    s += ombre(84, -8) + banniere(-44, 0, 60, C.sang, 22);
    s += maison({ x: -10, l: 60, h, t: 24, mur: rang > 1 ? C.pierre : C.bois, toit: rang > 1 ? C.tuile : C.chaume, planches: rang === 1, pierres: rang > 1 });
    s += porte(-10, 14, 19) + fenetre(-30, -15, 7, 9) + fenetre(10, -15, 7, 9) + etendard(-22, -25, 6, 14) + etendard(2, -25, 6, 14);
    if (rang > 1) s += fenetre(-30, -28, 6, 6) + fenetre(-10, -28, 6, 6) + fenetre(10, -28, 6, 6);
  } else {
    // Le donjon de pierre et son logis.
    s += ombre(96, -8);
    s += maison({ x: 12, l: 46, h: 30, t: 20, mur: C.pierre, toit: C.tuile, pierres: true }) + porte(14, 12, 18) + fenetre(28, -16, 7, 9) + fenetre(0, -16, 7, 9);
    s += boite(-44, -70, 38, 70, C.pierre[0], SANS) + boite(-44, -70, 14, 70, C.pierre[1], SANS) + trait('M-38 -12h7M-22 -24h8M-36 -38h6M-20 -50h7', `${FIN} opacity="0.5"`);
    s += plein('M-44 0V-77h7v6h6v-6h6v6h6v-6h6v6h7V0Z', 'none') + plein('M-44 -70V-77h7v6h6v-6h6v6h6v-6h6v6h7v1', C.pierre[0]) + boite(-44, -77, 7, 7, C.pierre[1], SANS) + boite(-44, -77, 7, 7, 'none');
    s += porte(-25, 12, 18) + fenetre(-33, -34, 5, 10) + fenetre(-17, -34, 5, 10) + fenetre(-25, -56, 5, 10) + etendard(-25, -30, 7, 16);
    s += banniere(-25, -75, 17, C.sang, 20) + (rang > 3 ? banniere(22, -48, 18, C.ocre, 14) : '');
  }
  return s;
}
