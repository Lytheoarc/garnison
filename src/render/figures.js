// Figures dessinées (direction artistique, étape 12) : chaque archétype, chaque type d'ennemi et
// chaque créature a son personnage, peint sur un canvas 2D à partir de data/skins.json. Encre noire
// autour de chaque forme, ombre franche d'un seul côté, couleur au second plan. L'arme tenue est
// celle de l'équipement. Une trentaine de variations de couleurs par skin distinguent deux
// personnages du même type. Rien n'est copié d'un jeu existant : tout est tracé ici.
// Aucune règle : seulement du dessin.

import { nuancer, melanger } from './couleurs.js';

const ENCRE = '#0e0c0a';
const OS = '#cfc3a8';
const BOIS = '#5a3d24';
const SANG = '#8a2a22';
const TAU = Math.PI * 2;

/** La toile d'une figure, en unités : un humain debout mesure 100 unités, pieds en (piedsX, piedsY). */
export const TOILE = { largeur: 160, hauteur: 200, piedsX: 80, piedsY: 186, unite: 100 };

// Côté de la lumière : 1 quand la figure regarde à droite, -1 en miroir (la lumière reste à gauche de l'écran).
let SENS = 1;
// La pose en cours de dessin : repos, attaque (penché en avant, l'arme lancée) ou blesse (rejeté en arrière).
let POSE = 'repos';

/** Un nombre entier stable tiré d'un texte. */
export function hacherTexte(texte = '') {
  let h = 2166136261;
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Le skin d'un personnage : celui de son archétype, sinon celui par défaut de son camp. */
export function skinDe(skins, u) {
  const id = skins.skins[u.archetype] ? u.archetype : u.camp === 'ennemis' ? skins.defauts.ennemi : skins.defauts.joueur;
  return { id, ...skins.skins[id] };
}

/**
 * La variation de couleurs d'un personnage (0 à nombre - 1 ; 0 = les couleurs du skin telles
 * qu'écrites). Les ennemis numérotés d'un même type prennent chacun la suivante (« Pillard 1 » la
 * première, « Pillard 2 » la deuxième) ; un personnage du groupe garde la sienne toute la campagne,
 * tirée de son visage (fixé à sa création, même si on le renomme).
 */
export function variationDe(skins, u) {
  const n = skins.variations.nombre;
  if (Number.isInteger(u.variation)) return ((u.variation % n) + n) % n;
  if (u.camp === 'ennemis' || u.role === 'invocation') return Math.max(0, Number(u.nom?.match(/(\d+)$/)?.[1] ?? 1) - 1) % n;
  return hacherTexte(u.visage ?? `${u.nom}|${u.surnom ?? ''}`) % n;
}

/** Les couleurs d'un skin pour une variation donnée. */
export function paletteDe(skins, skin, variation = 0) {
  const V = skins.variations;
  const table = V[skin.nuances ?? 'etoffes'];
  const teinte = table.teintes[variation % table.teintes.length];
  const clarte = table.clartes[Math.floor(variation / table.teintes.length) % table.clartes.length];
  const d = skins.defauts.couleurs;
  const de = (nom) => skin[nom] ?? d[nom];
  return {
    tissu: nuancer(de('tissu'), teinte, clarte),
    accent: nuancer(de('accent'), -teinte * 0.5, clarte * 0.5),
    cuir: nuancer(de('cuir'), teinte * 0.2, clarte * 0.4),
    metal: de('metal'),
    jambes: nuancer(de('jambes'), teinte * 0.3, clarte * 0.3),
    pelage: nuancer(de('pelage'), teinte, clarte),
    peau: skin.peau ? nuancer(skin.peau, teinte * 0.25, clarte * 0.5) : V.peaux[(variation * 7 + 3) % V.peaux.length],
    cheveux: skin.cheveux ?? V.cheveux[(variation * 5 + 1) % V.cheveux.length],
  };
}

/** Ce qui change le dessin d'un personnage : skin, variation, équipement. */
export function cleDeFigure(skins, u) {
  return `${skinDe(skins, u).id}|${variationDe(skins, u)}|${(u.equipement ?? []).join('+')}`;
}

// ---------- Outils de tracé ----------

function P(ctx, pts, ferme = true) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (ferme) ctx.closePath();
}

/**
 * Une forme pleine : sa couleur, une ombre franche du côté opposé à la lumière, un trait d'encre.
 * `tracer` construit le chemin (il commence par beginPath).
 */
function forme(ctx, tracer, couleur, { ombre = 0.5, trait = 2.4, decal = 5 } = {}) {
  ctx.save();
  tracer();
  ctx.fillStyle = couleur;
  ctx.fill();
  if (ombre) {
    ctx.clip();
    ctx.fillStyle = `rgba(8, 6, 5, ${ombre})`;
    ctx.fillRect(-400, -400, 800, 800);
    ctx.translate(-decal * SENS, -decal * 0.45);
    tracer();
    ctx.fillStyle = couleur;
    ctx.fill();
  }
  ctx.restore();
  if (trait) {
    tracer();
    ctx.strokeStyle = ENCRE;
    ctx.lineWidth = trait;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

const ell = (ctx, x, y, rx, ry, rot = 0) => () => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); };
const poly = (ctx, pts) => () => P(ctx, pts);

/** Un membre : un trait épais cerné d'encre, un filet d'ombre sur un côté. */
function membre(ctx, pts, largeur, couleur) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  P(ctx, pts, false);
  ctx.strokeStyle = ENCRE;
  ctx.lineWidth = largeur + 4.4;
  ctx.stroke();
  P(ctx, pts, false);
  ctx.strokeStyle = couleur;
  ctx.lineWidth = largeur;
  ctx.stroke();
  if (largeur >= 4) {
    ctx.save();
    ctx.translate(largeur * 0.22 * SENS, largeur * 0.1);
    P(ctx, pts, false);
    ctx.strokeStyle = 'rgba(8, 6, 5, 0.3)';
    ctx.lineWidth = largeur * 0.5;
    ctx.stroke();
    ctx.restore();
  }
}

/** Un trait d'encre fin (pli, couture, cicatrice). */
function filet(ctx, pts, epaisseur = 1.5, couleur = ENCRE) {
  ctx.lineCap = 'round';
  P(ctx, pts, false);
  ctx.strokeStyle = couleur;
  ctx.lineWidth = epaisseur;
  ctx.stroke();
}

function point(ctx, x, y, r, couleur = ENCRE) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = couleur;
  ctx.fill();
}

// ---------- Armes ----------

const PROTECTIONS = new Set(['casque', 'armure-legere', 'armure-lourde', 'bouclier', 'rondache', 'maille-de-fer-roc']);

/** Comment une arme se tient : à la main, plantée comme une hampe, dressée comme un arc, pointée comme un tir. */
const TENUES = {
  lance: 'hampe', hallebarde: 'hampe', baton: 'hampe', crosse: 'hampe',
  'arc-court': 'arc', arc: 'arc', 'arc-long': 'arc', 'arc-des-forets': 'arc',
  arbalete: 'tir', 'arbalete-de-poing': 'tir', 'arbalete-a-repetition': 'tir', pistolet: 'tir', arquebuse: 'tir',
};

/** Les armes que le dessin connaît (les autres se dessinent comme un gourdin). */
export const ARMES_DESSINEES = ['dague', 'gourdin', 'hache', 'epee', 'lance', 'hallebarde', 'arme-lourde', 'fleau', 'fronde', 'arc-court', 'arc', 'arc-long',
  'couteaux-de-lancer', 'arbalete', 'pistolet', 'arquebuse', 'boule-a-pointes', 'arc-des-forets', 'lame-elfique', 'epee-d-acier-nain', 'arbalete-de-poing',
  'arbalete-a-repetition', 'baton', 'crosse', 'masse'];

/**
 * Une arme, la poignée à l'origine, la pointe vers le haut. `sol` : distance de la main au sol
 * (une hampe y descend). `c` : la palette du personnage.
 */
function arme(ctx, id, c, sol = 30) {
  const fer = c.metal;
  const lame = (pts, couleur = fer, o = {}) => forme(ctx, poly(ctx, pts), couleur, { decal: 1.6, trait: 2, ...o });
  const manche = (y0, y1, l = 3, couleur = BOIS) => membre(ctx, [[0, y0], [0, y1]], l, couleur);
  const garde = (y, l = 5) => lame([[-l, y - 1.3], [l, y - 1.3], [l, y + 1.3], [-l, y + 1.3]], c.accent, { ombre: 0 });
  switch (id) {
    case 'dague':
      manche(5, -2, 2.6);
      lame([[-2.6, -3], [0, -19], [2.6, -3]]);
      garde(-3, 4.5);
      break;
    case 'couteaux-de-lancer':
      for (const a of [-0.45, 0, 0.45]) {
        ctx.save();
        ctx.rotate(a);
        lame([[-2, -2], [0, -15], [2, -2]]);
        ctx.restore();
      }
      break;
    case 'epee':
      manche(7, -2, 2.8);
      lame([[-3, -4], [-2.4, -36], [0, -42], [2.4, -36], [3, -4]]);
      garde(-4, 7);
      point(ctx, 0, 8, 2.4, c.accent);
      break;
    case 'lame-elfique':
      manche(7, -2, 2.4);
      lame([[-2.2, -4], [-3.4, -26], [1.5, -46], [2.2, -24], [2.2, -4]], '#c9d2d0');
      garde(-4, 5);
      break;
    case 'epee-d-acier-nain':
      manche(7, -2, 3.4);
      lame([[-4.6, -4], [-4.6, -30], [0, -37], [4.6, -30], [4.6, -4]], '#9aa4b0');
      garde(-4, 8);
      break;
    case 'hache':
      manche(9, -30, 3);
      lame([[0, -31], [10, -37], [13, -27], [10, -17], [0, -21]]);
      break;
    case 'masse':
      manche(8, -26, 3);
      lame([[-6, -24], [-4, -36], [0, -39], [4, -36], [6, -24], [3, -21], [-3, -21]]);
      filet(ctx, [[0, -22], [0, -38]], 1.4);
      break;
    case 'gourdin':
    default:
      lame([[-2, 9], [-4.6, -26], [0, -31], [4.6, -26], [2, 9]], BOIS);
      for (const [x, y] of [[-2.2, -22], [2, -17], [-0.5, -12]]) point(ctx, x, y, 1.3, fer);
      break;
    case 'boule-a-pointes':
      manche(8, -22, 3);
      for (let i = 0; i < 8; i++) lame([[Math.cos(i * 0.785) * 5, -28 + Math.sin(i * 0.785) * 5], [Math.cos(i * 0.785 + 0.39) * 11, -28 + Math.sin(i * 0.785 + 0.39) * 11], [Math.cos(i * 0.785 + 0.785) * 5, -28 + Math.sin(i * 0.785 + 0.785) * 5]], fer, { ombre: 0, trait: 1.6 });
      forme(ctx, ell(ctx, 0, -28, 6.5, 6.5), fer, { decal: 2 });
      break;
    case 'fleau':
      manche(8, -20, 3);
      for (let i = 0; i < 4; i++) forme(ctx, ell(ctx, 3 + i * 3.4, -22 + i * 2.2, 2.2, 1.6, 0.6), '#6a6c70', { ombre: 0, trait: 1.5 });
      for (let i = 0; i < 6; i++) lame([[18 + Math.cos(i * 1.05) * 4, -13 + Math.sin(i * 1.05) * 4], [18 + Math.cos(i * 1.05 + 0.5) * 9, -13 + Math.sin(i * 1.05 + 0.5) * 9], [18 + Math.cos(i * 1.05 + 1.05) * 4, -13 + Math.sin(i * 1.05 + 1.05) * 4]], fer, { ombre: 0, trait: 1.5 });
      forme(ctx, ell(ctx, 18, -13, 5.2, 5.2), fer, { decal: 1.6 });
      break;
    case 'arme-lourde':
      manche(14, -44, 3.6);
      lame([[-11, -52], [11, -52], [12, -38], [-12, -38]], '#6f7278');
      filet(ctx, [[-6, -39], [-6, -51]], 1.3);
      filet(ctx, [[6, -39], [6, -51]], 1.3);
      break;
    case 'lance':
      manche(sol, -60, 2.8);
      lame([[-3.6, -58], [0, -78], [3.6, -58], [0, -54]]);
      forme(ctx, poly(ctx, [[1, -52], [10, -49], [1, -45]]), c.accent, { ombre: 0, trait: 1.5 });
      break;
    case 'hallebarde':
      manche(sol, -62, 3);
      lame([[0, -64], [0, -82], [2.6, -64]]);
      lame([[1, -62], [12, -68], [14, -56], [10, -47], [1, -51]]);
      lame([[-1, -60], [-8, -57], [-1, -54]]);
      break;
    case 'baton':
      manche(sol, -62, 3, '#4a3424');
      forme(ctx, ell(ctx, 0, -68, 5.5, 6.5), c.accent, { decal: 2 });
      filet(ctx, [[-5, -60], [0, -64], [5, -60]], 2, BOIS);
      point(ctx, -1.5, -70, 1.6, '#fff1c9');
      break;
    case 'crosse':
      manche(sol, -58, 3, '#4a3424');
      filet(ctx, [[0, -58], [0, -66], [6, -71], [11, -66], [9, -60]], 6.4, ENCRE);
      filet(ctx, [[0, -58], [0, -66], [6, -71], [11, -66], [9, -60]], 2.6, c.accent);
      break;
    case 'fronde':
      filet(ctx, [[0, 0], [-3, 16], [1, 24]], 3.6, ENCRE);
      filet(ctx, [[0, 0], [-3, 16], [1, 24]], 1.4, OS);
      forme(ctx, ell(ctx, 1, 25, 4, 2.6), c.cuir, { ombre: 0, trait: 1.6 });
      break;
    case 'arc-court':
    case 'arc':
    case 'arc-long':
    case 'arc-des-forets': {
      const R = { 'arc-court': 17, arc: 22, 'arc-long': 29, 'arc-des-forets': 26 }[id];
      const bois = id === 'arc-des-forets' ? '#3d5a34' : BOIS;
      filet(ctx, [[-3, -R], [-3, R]], 1, OS);
      for (const [l, couleur] of [[5.6, ENCRE], [2.6, bois]]) {
        ctx.beginPath();
        ctx.moveTo(-3, -R);
        ctx.quadraticCurveTo(R * 0.62, 0, -3, R);
        ctx.strokeStyle = couleur;
        ctx.lineWidth = l;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      break;
    }
    case 'arbalete':
    case 'arbalete-de-poing':
    case 'arbalete-a-repetition': {
      const s = id === 'arbalete-de-poing' ? 0.7 : 1;
      membre(ctx, [[-10 * s, 2], [18 * s, -1]], 3.6 * s, BOIS);
      if (id === 'arbalete-a-repetition') lame([[0, -7], [10, -7], [10, -2], [0, -2]], BOIS);
      for (const [l, couleur] of [[5.2, ENCRE], [2.4, fer]]) {
        ctx.beginPath();
        ctx.moveTo(14 * s, -12 * s);
        ctx.quadraticCurveTo(22 * s, -1, 14 * s, 10 * s);
        ctx.strokeStyle = couleur;
        ctx.lineWidth = l * s;
        ctx.stroke();
      }
      filet(ctx, [[14 * s, -12 * s], [3 * s, 0], [14 * s, 10 * s]], 1, OS);
      break;
    }
    case 'pistolet':
      membre(ctx, [[0, 0], [-3, 8]], 3.2, BOIS);
      membre(ctx, [[0, -1], [16, -3]], 2.8, fer);
      break;
    case 'arquebuse':
      membre(ctx, [[-13, 6], [0, 0]], 4.4, BOIS);
      membre(ctx, [[0, -1], [30, -5]], 2.8, fer);
      break;
  }
}

// ---------- Humanoïdes ----------

/** Les proportions de chaque gabarit : taille, largeur d'épaules, rayon de tête, longueur de jambes. */
const GABARITS = {
  humain: { h: 100, epaules: 30, tete: 11.5, jambes: 42 },
  maigre: { h: 98, epaules: 25, tete: 11, jambes: 44 },
  brute: { h: 112, epaules: 42, tete: 12, jambes: 40 },
  nain: { h: 72, epaules: 37, tete: 12.5, jambes: 22 },
  halfelin: { h: 62, epaules: 24, tete: 11.5, jambes: 22 },
  elfe: { h: 106, epaules: 26, tete: 10.5, jambes: 48 },
  lezard: { h: 102, epaules: 34, tete: 12, jambes: 40 },
};
const PENCHES = { droit: 0.03, campe: 0, penche: 0.2, voute: 0.3 };

/** Les repères d'un humanoïde : hanches H, base du cou E, centre de la tête T. */
function squelette(s) {
  const g = GABARITS[s.gabarit] ?? GABARITS.humain;
  const a = (PENCHES[s.posture] ?? 0.03) + (POSE === 'attaque' ? 0.2 : POSE === 'blesse' ? -0.26 : 0);
  const t = g.tete;
  const torse = g.h - g.jambes - 2 * t - 1;
  const H = [0, -g.jambes];
  const E = [H[0] + Math.sin(a) * torse, H[1] - Math.cos(a) * torse];
  const T = [E[0] + Math.sin(a * 1.5) * (t + 2) + 1.5, E[1] - Math.cos(a * 1.5) * (t + 1)];
  return { g, a, t, torse, H, E, T, ep: g.epaules, k: Math.max(0.6, torse / 34), ecart: (s.posture === 'campe' ? 13 : s.posture === 'penche' ? 11 : 8) + (POSE === 'attaque' ? 6 : 0) };
}

function humanoide(ctx, s, c, equipement) {
  const q = squelette(s);
  const { t, H, E, ep, k, ecart, torse } = q;
  const extras = new Set(s.extras ?? []);
  const armes = equipement.filter((id) => id !== 'morsure' && !PROTECTIONS.has(id)).map((id) => s.armes?.[id] ?? id);
  const principale = armes[0] ?? null;
  const seconde = armes[1] ?? null;
  const deuxDagues = principale === 'dague' && seconde === 'dague';
  const bouclier = equipement.includes('bouclier') ? 'bouclier' : equipement.includes('rondache') ? 'rondache' : null;
  const lourde = equipement.includes('armure-lourde') || equipement.includes('maille-de-fer-roc');
  const legere = equipement.includes('armure-legere');
  const tenue = principale ? TENUES[principale] ?? 'melee' : 'rien';
  const nu = ['gladiateur', 'pagne', 'haillons'].includes(s.habit);
  const manche = nu ? c.peau : c.tissu;
  const lm = 6 * Math.sqrt(ep / 30);
  const epAv = [E[0] + ep * 0.4, E[1] + 4];
  const epAr = [E[0] - ep * 0.42, E[1] + 4];
  const sombre = melanger(c.tissu, ENCRE, 0.35);

  // 1. Derrière le corps : queue, cape, carquois, pioche.
  if (extras.has('queue')) {
    membre(ctx, [[H[0] - 4, H[1] + 4], [-24, H[1] + 18], [-40, -9]], 9, c.peau);
    membre(ctx, [[-40, -9], [-53, -13]], 4.5, c.peau);
  }
  if (extras.has('cape')) forme(ctx, poly(ctx, [[E[0] - ep * 0.5, E[1] + 1], [E[0] + ep * 0.3, E[1] + 1], [H[0] - ep * 0.15, -20], [H[0] - ep * 0.72, -15], [H[0] - ep, -9], [H[0] - ep * 0.78, H[1]]]), melanger(c.accent, ENCRE, 0.3));
  if (extras.has('cape-courte')) forme(ctx, poly(ctx, [[E[0] - ep * 0.5, E[1] + 1], [E[0] + ep * 0.2, E[1] + 1], [H[0] - ep * 0.3, H[1] + 6], [H[0] - ep * 0.95, H[1] - 1]]), c.accent);
  if (extras.has('carquois')) {
    ctx.save();
    ctx.translate(epAr[0] - 2, epAr[1] + 8);
    ctx.rotate(-0.5 * SENS * SENS);
    for (const x of [-2.5, 0, 2.5]) {
      filet(ctx, [[x, -14], [x, -24]], 1.4, OS);
      forme(ctx, poly(ctx, [[x - 1.6, -23], [x, -28], [x + 1.6, -23]]), c.accent, { ombre: 0, trait: 1.2 });
    }
    forme(ctx, poly(ctx, [[-4.5, -16], [4.5, -16], [3.5, 12], [-3.5, 12]]), c.cuir, { decal: 2 });
    ctx.restore();
  }
  if (extras.has('pioche')) {
    membre(ctx, [[epAr[0] - 12, E[1] + 28], [epAr[0] + 1, E[1] - 12]], 2.8, BOIS);
    forme(ctx, poly(ctx, [[epAr[0] - 12, E[1] - 9], [epAr[0], E[1] - 17], [epAr[0] + 13, E[1] - 13], [epAr[0] + 1, E[1] - 12]]), c.metal, { decal: 1.6, trait: 2 });
  }

  // 2. Le bras du fond et ce qu'il tient.
  const mainAr = tenue === 'tir' ? [epAv[0] + 5 * k, E[1] + 14 * k] : deuxDagues ? [epAr[0] - 9 * k, epAr[1] + 19 * k] : [epAr[0] + 2, epAr[1] + 25 * k];
  if (deuxDagues) {
    ctx.save();
    ctx.translate(mainAr[0], mainAr[1]);
    ctx.rotate(-0.7);
    arme(ctx, 'dague', c);
    ctx.restore();
  }
  membre(ctx, [epAr, [epAr[0] - 3 * k, epAr[1] + 13 * k], mainAr], lm, manche);
  forme(ctx, ell(ctx, mainAr[0], mainAr[1], 3.4, 3.4), c.peau, { ombre: 0, trait: 1.8 });

  // 3. Les jambes et les bottes.
  const jambe = nu && s.habit !== 'haillons' ? c.peau : c.jambes;
  const botte = s.gabarit === 'lezard' ? c.peau : s.habit === 'gladiateur' ? c.metal : c.cuir;
  const pieds = [[-ecart, H[0] - ep * 0.14, 1], [ecart * 0.9 + 2, H[0] + ep * 0.14, 3]];
  for (const [fx, hx, genou] of pieds) {
    if (s.habit !== 'robe') membre(ctx, [[hx, H[1]], [(hx + fx) / 2 + genou, H[1] / 2], [fx, -5]], 7.5 * Math.sqrt(ep / 30), jambe);
    forme(ctx, poly(ctx, [[fx - 4.5, -8], [fx + 3.5, -8], [fx + 9, -1.5], [fx + 9, 1], [fx - 4.5, 1]]), botte, { decal: 2, trait: 2.2 });
  }

  // 4. Le torse et l'habit.
  const corps = (lw, lh, yb, dents = false) => () => {
    ctx.beginPath();
    ctx.moveTo(E[0] - ep / 2, E[1] + 3);
    ctx.lineTo(E[0] - 4, E[1] - 1);
    ctx.lineTo(E[0] + 4, E[1] - 1);
    ctx.lineTo(E[0] + ep / 2, E[1] + 3);
    ctx.quadraticCurveTo(H[0] + ep * 0.5, (E[1] + H[1]) / 2, H[0] + lw * ep, H[1]);
    ctx.quadraticCurveTo(H[0] + lh * ep * 1.04, (H[1] + yb) / 2, H[0] + lh * ep, yb);
    if (dents) {
      const n = 7;
      for (let i = 1; i < n; i++) ctx.lineTo(H[0] + lh * ep - (2 * lh * ep * i) / n, yb + (i % 2 ? -6 : 1.5));
    }
    ctx.lineTo(H[0] - lh * ep, yb);
    ctx.quadraticCurveTo(H[0] - lh * ep * 1.04, (H[1] + yb) / 2, H[0] - lw * ep, H[1]);
    ctx.quadraticCurveTo(H[0] - ep * 0.5, (E[1] + H[1]) / 2, E[0] - ep / 2, E[1] + 3);
    ctx.closePath();
  };
  const ceinture = (y = H[1] - 1, lw = 0.4) => {
    filet(ctx, [[H[0] - lw * ep, y], [H[0] + lw * ep, y]], 5.6);
    filet(ctx, [[H[0] - lw * ep, y], [H[0] + lw * ep, y]], 3, c.cuir);
    forme(ctx, poly(ctx, [[H[0] + 1, y - 2.6], [H[0] + 6, y - 2.6], [H[0] + 6, y + 2.6], [H[0] + 1, y + 2.6]]), c.accent, { ombre: 0, trait: 1.4 });
  };
  const plastron = () => {
    forme(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(E[0] - ep * 0.47, E[1] + 4);
      ctx.lineTo(E[0] - 4, E[1]);
      ctx.lineTo(E[0] + 4, E[1]);
      ctx.lineTo(E[0] + ep * 0.47, E[1] + 4);
      ctx.quadraticCurveTo(H[0] + ep * 0.52, (E[1] + H[1]) / 2, H[0] + ep * 0.4, H[1] + 1);
      ctx.lineTo(H[0] - ep * 0.4, H[1] + 1);
      ctx.quadraticCurveTo(H[0] - ep * 0.5, (E[1] + H[1]) / 2, E[0] - ep * 0.47, E[1] + 4);
      ctx.closePath();
    }, c.metal);
    filet(ctx, [[E[0] + 1, E[1] + 3], [H[0] + 2, H[1]]], 1.4);
  };
  switch (s.habit) {
    case 'manteau':
      forme(ctx, corps(0.4, 0.6, -15), c.tissu);
      filet(ctx, [[E[0] + 2, E[1] + 4], [H[0] + 3, -15]], 1.7);
      forme(ctx, poly(ctx, [[E[0] - 5, E[1]], [E[0] + 2, E[1] + 9], [E[0] - 9, E[1] + 7]]), sombre, { ombre: 0, trait: 1.6 });
      forme(ctx, poly(ctx, [[E[0] + 5, E[1]], [E[0] + 2, E[1] + 9], [E[0] + 11, E[1] + 6]]), sombre, { ombre: 0, trait: 1.6 });
      ceinture();
      break;
    case 'robe':
      forme(ctx, corps(0.42, 0.64, -3), c.tissu);
      filet(ctx, [[H[0] - 3, H[1] + 4], [H[0] - 6, -5]], 1.4);
      filet(ctx, [[H[0] + 6, H[1] + 4], [H[0] + 10, -5]], 1.4);
      filet(ctx, [[H[0] - 0.42 * ep, H[1] - 1], [H[0] + 0.42 * ep, H[1] - 1]], 4.6);
      filet(ctx, [[H[0] - 0.42 * ep, H[1] - 1], [H[0] + 0.42 * ep, H[1] - 1]], 2.2, OS);
      break;
    case 'haillons':
      forme(ctx, corps(0.38, 0.47, H[1] + 16, true), c.tissu);
      filet(ctx, [[E[0] - 5, E[1] + 9], [E[0] + 1, E[1] + 15]], 1.3);
      ceinture(H[1] - 1, 0.38);
      break;
    case 'cuir':
      forme(ctx, corps(0.38, 0.43, H[1] + 7), c.tissu);
      forme(ctx, poly(ctx, [[E[0] - ep * 0.36, E[1] + 5], [E[0] + ep * 0.36, E[1] + 5], [H[0] + ep * 0.33, H[1] - 4], [H[0] - ep * 0.33, H[1] - 4]]), c.cuir, { decal: 3 });
      for (const y of [0.3, 0.55, 0.8]) point(ctx, E[0] + 2, E[1] + 5 + (H[1] - E[1] - 9) * y, 1.2, c.accent);
      ceinture();
      break;
    case 'armure':
      forme(ctx, corps(0.4, 0.5, H[1] + 12), c.tissu);
      for (const x of [-0.25, 0, 0.25]) filet(ctx, [[H[0] + x * ep, H[1] + 2], [H[0] + x * ep * 1.2, H[1] + 12]], 1.3);
      plastron();
      ceinture();
      break;
    case 'gladiateur':
      forme(ctx, corps(0.38, 0.36, H[1] + 1), c.peau);
      membre(ctx, [[E[0] - ep * 0.4, E[1] + 5], [H[0] + ep * 0.34, H[1] - 4]], 3.2, c.cuir);
      for (let i = -2; i <= 2; i++) forme(ctx, poly(ctx, [[H[0] + i * ep * 0.16 - 3, H[1]], [H[0] + i * ep * 0.16 + 3, H[1]], [H[0] + i * ep * 0.19 + 3, H[1] + 14], [H[0] + i * ep * 0.19 - 3, H[1] + 14]]), c.tissu, { decal: 1.5, trait: 1.6 });
      filet(ctx, [[H[0] - 0.4 * ep, H[1] - 1], [H[0] + 0.4 * ep, H[1] - 1]], 7.4);
      filet(ctx, [[H[0] - 0.4 * ep, H[1] - 1], [H[0] + 0.4 * ep, H[1] - 1]], 4.6, c.accent);
      break;
    case 'pagne':
      forme(ctx, corps(0.38, 0.36, H[1] + 1), c.peau);
      for (const y of [0.35, 0.55, 0.75]) filet(ctx, [[E[0] - ep * 0.2, E[1] + torse * y], [E[0] + ep * 0.25, E[1] + torse * y + 1]], 1.2, melanger(c.peau, ENCRE, 0.5));
      forme(ctx, poly(ctx, [[H[0] - ep * 0.36, H[1] - 2], [H[0] + ep * 0.36, H[1] - 2], [H[0] + ep * 0.2, H[1] + 16], [H[0] - ep * 0.24, H[1] + 13]]), c.tissu, { decal: 2 });
      ceinture(H[1] - 2, 0.37);
      break;
    case 'bicolore': {
      const tracer = corps(0.38, 0.5, H[1] + 13, true);
      forme(ctx, tracer, c.tissu, { trait: 0 });
      ctx.save();
      tracer();
      ctx.clip();
      ctx.fillStyle = c.accent;
      ctx.fillRect(E[0] + 1, -200, 100, 300);
      for (const [x, y, couleur] of [[-6, 0.3, c.accent], [-6, 0.7, c.accent], [8, 0.5, c.tissu], [8, 0.9, c.tissu]]) {
        const cy = E[1] + 4 + (H[1] + 13 - E[1]) * y;
        P(ctx, [[E[0] + x, cy - 5], [E[0] + x + 3.4, cy], [E[0] + x, cy + 5], [E[0] + x - 3.4, cy]]);
        ctx.fillStyle = couleur;
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(8, 6, 5, 0.3)';
      ctx.fillRect(E[0] + ep * 0.22, -200, 100, 300);
      ctx.restore();
      tracer();
      ctx.strokeStyle = ENCRE;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ceinture(H[1] - 1, 0.38);
      break;
    }
    case 'tunique':
    default:
      forme(ctx, corps(0.38, 0.48, H[1] + 13), c.tissu);
      filet(ctx, [[E[0] - 3, E[1] + 1], [E[0] + 1, E[1] + 9], [E[0] + 5, E[1] + 1]], 1.4);
      ceinture();
      break;
  }
  if (extras.has('rapieces')) {
    for (const [x, y, couleur] of [[-ep * 0.18, 0.4, melanger(c.tissu, OS, 0.3)], [ep * 0.12, 0.75, sombre]]) {
      const cy = E[1] + torse * y;
      forme(ctx, poly(ctx, [[E[0] + x - 3.5, cy - 3], [E[0] + x + 3.5, cy - 3.6], [E[0] + x + 3, cy + 3.4], [E[0] + x - 3.6, cy + 3]]), couleur, { ombre: 0, trait: 1.1 });
    }
  }
  if (lourde && s.habit !== 'armure') plastron();
  else if (legere && s.habit !== 'armure' && s.habit !== 'cuir') forme(ctx, poly(ctx, [[E[0] - ep * 0.4, E[1] + 4], [E[0] + ep * 0.4, E[1] + 4], [E[0] + ep * 0.34, E[1] + torse * 0.62], [E[0] - ep * 0.34, E[1] + torse * 0.62]]), c.cuir, { decal: 3 });

  // 5. Ce qui se porte sur le torse.
  if (extras.has('tablier')) {
    const y0 = E[1] + torse * 0.5;
    forme(ctx, poly(ctx, [[H[0] - ep * 0.2, y0], [H[0] + ep * 0.3, y0], [H[0] + ep * 0.36, H[1] + 19], [H[0] - ep * 0.26, H[1] + 19]]), melanger(OS, c.cuir, 0.3), { decal: 3 });
    point(ctx, H[0] + 3, H[1] + 5, 2.4, SANG);
    point(ctx, H[0] - 2, H[1] + 12, 1.5, SANG);
  }
  if (extras.has('bandouliere')) {
    const a = [E[0] - ep * 0.42, E[1] + 5];
    const b = [H[0] + ep * 0.36, H[1] - 3];
    membre(ctx, [a, b], 3, c.cuir);
    if (extras.has('fioles')) [0.3, 0.52, 0.74].forEach((f, i) => forme(ctx, poly(ctx, [[a[0] + (b[0] - a[0]) * f - 2, a[1] + (b[1] - a[1]) * f - 1], [a[0] + (b[0] - a[0]) * f + 2, a[1] + (b[1] - a[1]) * f - 1], [a[0] + (b[0] - a[0]) * f + 2.4, a[1] + (b[1] - a[1]) * f + 7], [a[0] + (b[0] - a[0]) * f - 2.4, a[1] + (b[1] - a[1]) * f + 7]]), [c.accent, '#a3302a', '#d9b23e'][i], { ombre: 0, trait: 1.4 }));
  }
  if (extras.has('chaine-office')) {
    for (const [l, couleur] of [[4.4, ENCRE], [2, c.accent]]) {
      ctx.beginPath();
      ctx.moveTo(E[0] - ep * 0.34, E[1] + 5);
      ctx.quadraticCurveTo(E[0] + 1, E[1] + 22, E[0] + ep * 0.36, E[1] + 5);
      ctx.strokeStyle = couleur;
      ctx.lineWidth = l;
      ctx.stroke();
    }
    forme(ctx, ell(ctx, E[0] + 1, E[1] + 15, 3.2, 3.2), c.accent, { ombre: 0, trait: 1.5 });
  }
  if (extras.has('os')) for (let i = 0; i < 5; i++) forme(ctx, poly(ctx, [[E[0] - 8 + i * 4.4 - 1.5, E[1] + 5 + Math.sin((i / 4) * Math.PI) * 3], [E[0] - 8 + i * 4.4 + 1.5, E[1] + 5 + Math.sin((i / 4) * Math.PI) * 3], [E[0] - 8 + i * 4.4, E[1] + 11 + Math.sin((i / 4) * Math.PI) * 3]]), OS, { ombre: 0, trait: 1.2 });
  if (extras.has('chapelet')) {
    for (let i = 0; i < 6; i++) point(ctx, H[0] + ep * 0.22 + Math.sin(i * 0.5) * 1.5, H[1] + 2 + i * 3, 1.6, i % 2 ? OS : ENCRE);
    filet(ctx, [[H[0] + ep * 0.22, H[1] + 19], [H[0] + ep * 0.22, H[1] + 26]], 1.8, OS);
    filet(ctx, [[H[0] + ep * 0.22 - 2.5, H[1] + 21.5], [H[0] + ep * 0.22 + 2.5, H[1] + 21.5]], 1.8, OS);
  }
  if (extras.has('couteaux')) for (let i = 0; i < 3; i++) forme(ctx, poly(ctx, [[H[0] - 9 + i * 5.5, H[1] + 1], [H[0] - 6 + i * 5.5, H[1] + 1], [H[0] - 7.5 + i * 5.5, H[1] + 10]]), c.metal, { ombre: 0, trait: 1.3 });
  if (extras.has('sacoche')) {
    forme(ctx, poly(ctx, [[H[0] - ep * 0.42 - 9, H[1] - 3], [H[0] - ep * 0.42 + 3, H[1] - 3], [H[0] - ep * 0.42 + 4, H[1] + 9], [H[0] - ep * 0.42 - 10, H[1] + 9]]), c.cuir, { decal: 2.4 });
    filet(ctx, [[H[0] - ep * 0.42 - 9, H[1] + 1.5], [H[0] - ep * 0.42 + 3, H[1] + 1.5]], 1.3);
  }
  if (extras.has('livre')) {
    forme(ctx, poly(ctx, [[H[0] + ep * 0.16, H[1] + 1], [H[0] + ep * 0.16 + 9, H[1] + 2], [H[0] + ep * 0.16 + 8, H[1] + 14], [H[0] + ep * 0.16 - 1, H[1] + 13]]), melanger(c.accent, ENCRE, 0.45), { decal: 2 });
    point(ctx, H[0] + ep * 0.16 + 4, H[1] + 7.5, 1.6, c.accent);
  }
  if (extras.has('lanterne')) {
    const lx = H[0] + ep * 0.44 + 3;
    filet(ctx, [[lx, H[1] - 1], [lx, H[1] + 4]], 1.4);
    forme(ctx, poly(ctx, [[lx - 3.4, H[1] + 4], [lx + 3.4, H[1] + 4], [lx + 3.4, H[1] + 13], [lx - 3.4, H[1] + 13]]), c.metal, { ombre: 0, trait: 1.6 });
    point(ctx, lx, H[1] + 8.5, 2.4, '#f6b24a');
  }
  if (extras.has('echarpe')) {
    forme(ctx, poly(ctx, [[E[0] - ep * 0.24, E[1] + 3], [E[0] - ep * 0.5, E[1] + 17], [E[0] - ep * 0.34, E[1] + 19], [E[0] - ep * 0.1, E[1] + 5]]), c.accent, { decal: 2, trait: 1.8 });
    forme(ctx, ell(ctx, E[0] + 1, E[1] + 2, ep * 0.3, 4.6, 0.06), c.accent, { decal: 2, trait: 1.8 });
  }
  if (extras.has('fourrure')) {
    const pts = [[E[0] - ep * 0.56, E[1] + 2], [E[0] - 5, E[1] - 3], [E[0] + 5, E[1] - 3], [E[0] + ep * 0.56, E[1] + 2]];
    const n = 8;
    for (let i = 0; i <= n; i++) pts.push([E[0] + ep * 0.58 - (ep * 1.16 * i) / n, E[1] + (i % 2 ? 14 : 8)]);
    forme(ctx, poly(ctx, pts), c.pelage, { decal: 3 });
  }

  // 6. Le bouclier, puis l'arme rangée à la ceinture.
  if (bouclier === 'bouclier') {
    const bx = E[0] - ep * 0.5;
    const by = E[1] + torse * 0.6;
    forme(ctx, poly(ctx, [[bx - 9, by - 13], [bx + 9, by - 13], [bx + 9, by + 2], [bx, by + 14], [bx - 9, by + 2]]), c.accent, { decal: 3.4, trait: 2.8 });
    filet(ctx, [[bx, by - 12], [bx, by + 12]], 2.4, c.metal);
    filet(ctx, [[bx - 8, by - 4], [bx + 8, by - 4]], 2.4, c.metal);
  } else if (bouclier === 'rondache') {
    const bx = E[0] - ep * 0.52;
    const by = E[1] + torse * 0.62;
    forme(ctx, ell(ctx, bx, by, 9.5, 9.5), c.metal, { decal: 3, trait: 2.6 });
    forme(ctx, ell(ctx, bx, by, 3.4, 3.4), c.accent, { ombre: 0, trait: 1.6 });
  }
  if (seconde && !deuxDagues) {
    ctx.save();
    ctx.translate(H[0] - ep * 0.16, H[1] + 1);
    ctx.rotate(Math.PI * 0.86);
    ctx.scale(0.8, 0.8);
    arme(ctx, TENUES[seconde] ? 'dague' : seconde, c);
    ctx.restore();
  }

  // 7. La tête.
  tete(ctx, s, c, q, equipement.includes('casque'), extras);
  if (extras.has('rat')) {
    const rx = epAr[0] - 1;
    const ry = epAr[1] - 5;
    filet(ctx, [[rx - 5, ry + 1], [rx - 11, ry + 4], [rx - 14, ry]], 1.5, '#b08a7a');
    forme(ctx, ell(ctx, rx, ry, 6, 4.2), '#6a625a', { decal: 1.6, trait: 1.8 });
    forme(ctx, ell(ctx, rx + 5.4, ry - 1.6, 3, 2.6), '#6a625a', { ombre: 0, trait: 1.6 });
    point(ctx, rx + 4, ry - 4.4, 1.6, '#b08a7a');
    point(ctx, rx + 6.6, ry - 2, 0.7);
  }

  // 8. Le bras de devant et l'arme tenue.
  let mainAv = { melee: [epAv[0] + 13 * k, epAv[1] + 9 * k], hampe: [epAv[0] + 11 * k, epAv[1] + 11 * k], arc: [epAv[0] + 15 * k, epAv[1] + 7 * k], tir: [epAv[0] + 13 * k, epAv[1] + 9 * k], rien: [epAv[0] + 4, epAv[1] + 25 * k] }[tenue];
  let angle = { melee: principale === 'arme-lourde' ? 0.28 : 0.5, hampe: 0.05, arc: 0.08, tir: -0.06, rien: 0 }[tenue];
  let coude = [epAv[0] + 2 * k, epAv[1] + 13 * k];
  let sol = -mainAv[1];
  if (POSE === 'attaque' && tenue !== 'arc' && tenue !== 'tir') {
    // Le bras se tend vers l'avant, l'arme s'abat ou pique.
    mainAv = tenue === 'hampe' ? [epAv[0] + 17 * k, epAv[1] + 3 * k] : tenue === 'rien' ? [epAv[0] + 19 * k, epAv[1] + 1 * k] : [epAv[0] + 20 * k, epAv[1] - 2 * k];
    angle = tenue === 'hampe' ? 1.2 : principale === 'arme-lourde' ? 1.15 : 1.35;
    coude = [epAv[0] + 10 * k, epAv[1] + 5 * k];
    sol = 30;
  } else if (POSE === 'blesse') {
    // Le bras retombe, l'arme pend.
    mainAv = [epAv[0] + 8 * k, epAv[1] + 19 * k];
    coude = [epAv[0] + 6 * k, epAv[1] + 10 * k];
    angle += tenue === 'hampe' ? 0.3 : 0.7;
    sol = 30;
  }
  if (principale) {
    ctx.save();
    ctx.translate(mainAv[0], mainAv[1]);
    ctx.rotate(angle);
    arme(ctx, principale, c, sol);
    ctx.restore();
  }
  membre(ctx, [epAv, coude, mainAv], lm, manche);
  forme(ctx, ell(ctx, mainAv[0], mainAv[1], 3.6, 3.6), c.peau, { ombre: 0, trait: 1.8 });
  if (extras.has('epaulieres') || lourde) {
    forme(ctx, ell(ctx, epAv[0] - 1, epAv[1] - 1, 7.5 * Math.sqrt(ep / 30), 5.4, 0.2), c.metal, { decal: 2.4 });
    forme(ctx, ell(ctx, epAr[0] + 1, epAr[1] - 1, 6.5 * Math.sqrt(ep / 30), 4.8, -0.2), c.metal, { decal: 2.4 });
  }
  if (extras.has('chaines')) {
    for (const [x, y] of [mainAv, mainAr]) for (let i = 0; i < 4; i++) forme(ctx, ell(ctx, x + (i % 2 ? 1.2 : -1.2), y + 5 + i * 4, 2, 2.6), '#77797d', { ombre: 0, trait: 1.5 });
  }
  return { tete: { x: q.T[0], y: q.T[1], r: t } };
}

/** La tête d'un humanoïde et ce qui la couvre. */
function tete(ctx, s, c, q, casqueEquipe, extras) {
  const [x, y] = q.T;
  const t = q.t;
  let type = s.tete ?? 'nu';
  if (casqueEquipe && ['nu', 'bandeau', 'tonsure', 'crane', 'tresses', 'oreilles'].includes(type)) type = 'casque';
  const couvert = ['capuche', 'cagoule', 'heaume', 'lezard'].includes(type);
  const cheveux = ['nu', 'bandeau', 'tresses', 'oreilles', 'chapeau', 'chapeau-plume', 'chapeau-mou', 'chapeau-pointu', 'tricorne', 'bonnet-grelots', 'bandeau-yeux', 'foulard'].includes(type);
  const visage = () => {
    forme(ctx, ell(ctx, x, y, t * 0.9, t), c.peau, { decal: 3 });
    forme(ctx, poly(ctx, [[x + t * 0.78, y - t * 0.18], [x + t * 1.22, y + t * 0.26], [x + t * 0.74, y + t * 0.36]]), c.peau, { ombre: 0, trait: 1.6 });
    // L'œil se perd dans l'ombre de l'arcade : une tache d'encre sous le sourcil, un éclat au milieu.
    forme(ctx, poly(ctx, [[x + t * 0.08, y - t * 0.36], [x + t * 0.74, y - t * 0.18], [x + t * 0.66, y + t * 0.1], [x + t * 0.2, y + t * 0.06]]), ENCRE, { ombre: 0, trait: 0 });
    point(ctx, x + t * 0.46, y - t * 0.07, t * 0.07, '#e8dcc0');
    filet(ctx, [[x + t * 0.02, y - t * 0.4], [x + t * 0.78, y - t * 0.2]], 1.9);
    // L'ombre de la joue et du menton.
    forme(ctx, poly(ctx, [[x + t * 0.5, y + t * 0.2], [x + t * 0.72, y + t * 0.42], [x + t * 0.3, y + t * 0.96], [x - t * 0.1, y + t * 0.98]]), 'rgba(8, 6, 5, 0.32)', { ombre: 0, trait: 0 });
    filet(ctx, [[x + t * 0.4, y + t * 0.55], [x + t * 0.78, y + t * 0.5]], 1.3);
  };
  // Le cou.
  if (type !== 'lezard') membre(ctx, [[q.E[0], q.E[1] + 1], [x - t * 0.15, y + t * 0.6]], t * 0.62, c.peau);

  if (cheveux || type === 'tonsure') {
    const longs = type === 'oreilles' || type === 'tresses';
    forme(ctx, ell(ctx, x - t * 0.28, y + (type === 'tonsure' ? t * 0.25 : -t * 0.12), t * 0.98, t * (type === 'tonsure' ? 0.75 : 1.02)), c.cheveux, { decal: 3 });
    if (longs) forme(ctx, poly(ctx, [[x - t * 1.2, y - t * 0.2], [x - t * 0.1, y - t * 0.4], [x - t * 0.2, y + t * 1.9], [x - t * 1.3, y + t * 1.7]]), c.cheveux, { decal: 3 });
  }
  if (!couvert) visage();

  const feutre = melanger(c.cuir, ENCRE, 0.25);
  switch (type) {
    case 'bandeau':
      forme(ctx, poly(ctx, [[x - t * 0.95, y - t * 0.62], [x + t * 0.88, y - t * 0.46], [x + t * 0.86, y - t * 0.18], [x - t * 0.97, y - t * 0.32]]), c.accent, { decal: 1.6, trait: 1.8 });
      forme(ctx, poly(ctx, [[x - t * 0.95, y - t * 0.5], [x - t * 1.7, y - t * 0.1], [x - t * 1.5, y + t * 0.35], [x - t * 0.95, y - t * 0.3]]), c.accent, { ombre: 0, trait: 1.6 });
      break;
    case 'bandeau-yeux':
      forme(ctx, poly(ctx, [[x - t * 0.95, y - t * 0.42], [x + t * 0.92, y - t * 0.3], [x + t * 0.9, y + t * 0.12], [x - t * 0.97, y]]), '#8a8478', { decal: 1.6, trait: 1.8 });
      forme(ctx, poly(ctx, [[x - t * 0.95, y - t * 0.3], [x - t * 1.8, y + t * 0.3], [x - t * 1.5, y + t * 0.7], [x - t * 0.95, y - t * 0.05]]), '#8a8478', { ombre: 0, trait: 1.6 });
      point(ctx, x + t * 0.35, y - t * 0.12, t * 0.16, c.accent);
      break;
    case 'foulard':
      forme(ctx, poly(ctx, [[x - t * 0.9, y + t * 0.05], [x + t * 1.25, y + t * 0.1], [x + t * 0.5, y + t * 1.25], [x - t * 0.8, y + t * 0.9]]), c.accent, { decal: 2, trait: 1.8 });
      forme(ctx, poly(ctx, [[x - t * 0.98, y - t * 0.7], [x + t * 0.9, y - t * 0.55], [x + t * 0.88, y - t * 0.3], [x - t, y - t * 0.4]]), feutre, { decal: 1.6, trait: 1.8 });
      break;
    case 'tresses':
      for (let i = 0; i < 5; i++) forme(ctx, ell(ctx, x + t * 0.5 - i * 0.6, y + t * (1.05 + i * 0.42), t * 0.24, t * 0.28), c.cheveux, { ombre: 0, trait: 1.5 });
      forme(ctx, poly(ctx, [[x - t * 0.95, y - t * 0.6], [x + t * 0.88, y - t * 0.48], [x + t * 0.86, y - t * 0.3], [x - t * 0.97, y - t * 0.4]]), c.accent, { ombre: 0, trait: 1.6 });
      break;
    case 'oreilles':
      forme(ctx, poly(ctx, [[x - t * 0.35, y - t * 0.1], [x - t * 1.35, y - t * 0.85], [x - t * 0.5, y + t * 0.3]]), c.peau, { decal: 1.4, trait: 1.6 });
      filet(ctx, [[x - t * 0.9, y - t * 0.52], [x + t * 0.86, y - t * 0.4]], 2, c.accent);
      break;
    case 'crane':
      filet(ctx, [[x - t * 0.5, y - t * 0.85], [x + t * 0.3, y - t * 0.3]], 1.5);
      for (const f of [0.25, 0.5, 0.75]) filet(ctx, [[x - t * 0.5 + f * t * 0.8 - 1.5, y - t * 0.85 + f * t * 0.55 + 1.5], [x - t * 0.5 + f * t * 0.8 + 1.5, y - t * 0.85 + f * t * 0.55 - 1.5]], 1.2);
      break;
    case 'capuche': {
      forme(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(x - t * 1.25, y + t * 1.2);
        ctx.quadraticCurveTo(x - t * 1.5, y - t * 0.9, x - t * 0.2, y - t * 1.5);
        ctx.quadraticCurveTo(x + t * 0.9, y - t * 1.3, x + t * 1.08, y - t * 0.35);
        ctx.lineTo(x + t * 0.8, y + t * 1.1);
        ctx.closePath();
      }, c.tissu, { decal: 4 });
      forme(ctx, ell(ctx, x + t * 0.32, y + t * 0.12, t * 0.6, t * 0.82, 0.12), ENCRE, { ombre: 0, trait: 0 });
      forme(ctx, poly(ctx, [[x + t * 0.1, y + t * 0.3], [x + t * 1.02, y + t * 0.2], [x + t * 0.7, y + t * 0.82], [x + t * 0.15, y + t * 0.8]]), c.peau, { ombre: 0, trait: 1.5 });
      point(ctx, x + t * 0.5, y - t * 0.08, t * 0.1, '#e8dcc0');
      break;
    }
    case 'cagoule':
      forme(ctx, poly(ctx, [[x - t * 1.05, y + t * 1.3], [x - t * 1.1, y - t * 0.75], [x - t * 0.75, y - t * 1.3], [x + t * 0.75, y - t * 1.18], [x + t * 1.05, y - t * 0.6], [x + t * 0.9, y + t * 1.25]]), melanger(OS, c.tissu, 0.45), { decal: 4 });
      point(ctx, x + t * 0.05, y - t * 0.12, t * 0.17);
      point(ctx, x + t * 0.62, y - t * 0.06, t * 0.17);
      for (let i = 0; i < 4; i++) filet(ctx, [[x + t * (0.05 + i * 0.2), y + t * 0.5], [x + t * (0.05 + i * 0.2), y + t * 0.72]], 1.2);
      filet(ctx, [[x - t * 1.02, y + t * 1.12], [x + t * 0.9, y + t * 1.08]], 2.4, BOIS);
      break;
    case 'voile':
      forme(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(x - t * 1.6, y + t * 2.1);
        ctx.quadraticCurveTo(x - t * 1.5, y - t * 1.1, x - t * 0.1, y - t * 1.4);
        ctx.quadraticCurveTo(x + t * 0.9, y - t * 1.25, x + t * 0.95, y - t * 0.5);
        ctx.lineTo(x + t * 0.5, y - t * 0.6);
        ctx.lineTo(x - t * 0.3, y + t * 1.5);
        ctx.closePath();
      }, c.tissu, { decal: 4 });
      forme(ctx, poly(ctx, [[x - t * 0.75, y - t * 0.85], [x + t * 0.75, y - t * 0.8], [x + t * 0.9, y - t * 0.4], [x - t * 0.5, y - t * 0.45], [x - t * 0.55, y + t * 1.15], [x + t * 0.5, y + t * 1.2], [x + t * 0.3, y + t * 1.5], [x - t * 0.95, y + t * 1.4]]), '#e6dcc6', { decal: 2, trait: 1.8 });
      break;
    case 'chapeau':
    case 'chapeau-plume':
    case 'chapeau-mou':
      if (type === 'chapeau-plume') {
        for (const [l, couleur] of [[7.5, ENCRE], [4.4, c.accent]]) {
          ctx.beginPath();
          ctx.moveTo(x - t * 0.2, y - t * 1.3);
          ctx.quadraticCurveTo(x - t * 1.6, y - t * 2.7, x - t * 2.5, y - t * 1.3);
          ctx.strokeStyle = couleur;
          ctx.lineWidth = l;
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      }
      forme(ctx, type === 'chapeau-mou'
        ? poly(ctx, [[x - t * 0.85, y - t * 0.6], [x - t * 1.0, y - t * 1.35], [x - t * 0.2, y - t * 1.6], [x + t * 0.75, y - t * 1.25], [x + t * 0.85, y - t * 0.6]])
        : poly(ctx, [[x - t * 0.9, y - t * 0.6], [x - t * 0.78, y - t * 1.62], [x + t * 0.72, y - t * 1.62], [x + t * 0.9, y - t * 0.6]]), feutre, { decal: 3 });
      forme(ctx, ell(ctx, x + t * 0.05, y - t * 0.58, t * (type === 'chapeau-mou' ? 1.55 : 1.95), t * 0.36, type === 'chapeau-mou' ? -0.1 : 0.04), feutre, { decal: 2.4 });
      filet(ctx, [[x - t * 0.86, y - t * 0.82], [x + t * 0.86, y - t * 0.8]], 2.4, c.accent);
      break;
    case 'chapeau-pointu':
      forme(ctx, poly(ctx, [[x - t * 0.9, y - t * 0.55], [x - t * 0.5, y - t * 2.1], [x - t * 1.5, y - t * 2.9], [x - t * 0.1, y - t * 2.5], [x + t * 0.9, y - t * 0.55]]), c.tissu, { decal: 3.4 });
      forme(ctx, ell(ctx, x + t * 0.05, y - t * 0.55, t * 1.7, t * 0.34, 0.03), c.tissu, { decal: 2.4 });
      filet(ctx, [[x - t * 0.82, y - t * 0.85], [x + t * 0.8, y - t * 0.83]], 2.4, c.accent);
      break;
    case 'tricorne':
      forme(ctx, poly(ctx, [[x - t * 1.75, y - t * 0.5], [x - t * 0.7, y - t * 1.45], [x + t * 0.5, y - t * 1.3], [x + t * 1.85, y - t * 0.78], [x + t * 0.9, y - t * 0.42], [x - t * 0.8, y - t * 0.4]]), feutre, { decal: 3 });
      filet(ctx, [[x - t * 1.6, y - t * 0.56], [x - t * 0.68, y - t * 1.32], [x + t * 0.48, y - t * 1.18], [x + t * 1.7, y - t * 0.76]], 1.6, c.accent);
      break;
    case 'bonnet-grelots':
      for (const [dx, couleur] of [[-1, c.tissu], [1, c.accent]]) {
        forme(ctx, () => {
          ctx.beginPath();
          ctx.moveTo(x, y - t * 0.55);
          ctx.quadraticCurveTo(x + dx * t * 0.4, y - t * 2, x + dx * t * 1.9, y - t * 1.3);
          ctx.quadraticCurveTo(x + dx * t * 1.3, y - t * 1.1, x + dx * t * 0.95, y - t * 0.5);
          ctx.closePath();
        }, couleur, { decal: 2.4 });
        forme(ctx, ell(ctx, x + dx * t * 1.95, y - t * 1.22, t * 0.22, t * 0.22), '#e6c24a', { ombre: 0, trait: 1.5 });
      }
      break;
    case 'casque':
      forme(ctx, () => {
        ctx.beginPath();
        ctx.ellipse(x - t * 0.05, y - t * 0.38, t * 1.04, t * 0.98, 0, Math.PI, TAU);
        ctx.closePath();
      }, c.metal, { decal: 3 });
      forme(ctx, ell(ctx, x - t * 0.02, y - t * 0.38, t * 1.5, t * 0.28, 0.03), c.metal, { decal: 2 });
      break;
    case 'casque-plumet':
      for (const [l, couleur] of [[8, ENCRE], [4.8, c.accent]]) {
        ctx.beginPath();
        ctx.moveTo(x + t * 0.3, y - t * 1.25);
        ctx.quadraticCurveTo(x - t * 0.6, y - t * 2.3, x - t * 1.7, y - t * 0.9);
        ctx.strokeStyle = couleur;
        ctx.lineWidth = l;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      forme(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(x - t * 1.08, y + t * 0.35);
        ctx.quadraticCurveTo(x - t * 1.2, y - t * 1.3, x, y - t * 1.3);
        ctx.quadraticCurveTo(x + t * 1.05, y - t * 1.25, x + t * 1.05, y - t * 0.25);
        ctx.lineTo(x + t * 0.5, y - t * 0.3);
        ctx.lineTo(x + t * 0.42, y + t * 0.4);
        ctx.lineTo(x + t * 0.15, y - t * 0.3);
        ctx.lineTo(x - t * 0.4, y - t * 0.2);
        ctx.closePath();
      }, c.metal, { decal: 3 });
      break;
    case 'heaume':
      forme(ctx, poly(ctx, [[x - t * 0.2, y - t * 1.2], [x - t * 0.5, y - t * 2], [x + t * 0.9, y - t * 1.7], [x + t * 0.6, y - t * 1.1]]), c.accent, { decal: 2 });
      forme(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(x - t * 1.08, y + t * 1.05);
        ctx.quadraticCurveTo(x - t * 1.2, y - t * 1.3, x, y - t * 1.3);
        ctx.quadraticCurveTo(x + t * 1.15, y - t * 1.25, x + t * 1.12, y + t * 0.2);
        ctx.lineTo(x + t * 0.9, y + t * 1.1);
        ctx.closePath();
      }, c.metal, { decal: 3.4 });
      filet(ctx, [[x + t * 0.1, y - t * 0.12], [x + t * 1.08, y - t * 0.08]], 2.4);
      for (const [dx, dy] of [[0.45, 0.35], [0.75, 0.35], [0.45, 0.65], [0.75, 0.65]]) point(ctx, x + t * dx, y + t * dy, 1);
      break;
    case 'calotte-lunettes':
      forme(ctx, () => {
        ctx.beginPath();
        ctx.ellipse(x - t * 0.08, y - t * 0.2, t * 1.02, t * 1.02, 0, Math.PI * 0.95, TAU * 0.99);
        ctx.closePath();
      }, c.cuir, { decal: 3 });
      forme(ctx, poly(ctx, [[x - t * 0.75, y + t * 0.2], [x + t * 1.28, y + t * 0.22], [x + t * 0.6, y + t * 1.2], [x - t * 0.7, y + t * 0.95]]), c.tissu, { decal: 2, trait: 1.8 });
      filet(ctx, [[x - t * 0.95, y - t * 0.12], [x + t * 0.9, y - t * 0.1]], 2.2, c.cuir);
      forme(ctx, ell(ctx, x + t * 0.55, y - t * 0.1, t * 0.36, t * 0.36), c.accent, { ombre: 0, trait: 2.2 });
      forme(ctx, ell(ctx, x - t * 0.2, y - t * 0.12, t * 0.3, t * 0.33), c.accent, { ombre: 0, trait: 2.2 });
      break;
    case 'lezard': {
      membre(ctx, [[q.E[0], q.E[1] + 2], [x - t * 0.4, y + t * 0.5]], t * 0.8, c.peau);
      for (let i = 0; i < 4; i++) forme(ctx, poly(ctx, [[x - t * (1.0 - i * 0.42), y - t * 0.6], [x - t * (1.15 - i * 0.42), y - t * 1.5 + i * t * 0.12], [x - t * (0.55 - i * 0.42), y - t * 0.75]]), c.accent, { ombre: 0, trait: 1.6 });
      forme(ctx, poly(ctx, [[x - t * 1.05, y + t * 0.2], [x - t * 0.8, y - t * 0.75], [x + t * 0.3, y - t * 0.85], [x + t * 2.0, y - t * 0.05], [x + t * 2.05, y + t * 0.35], [x + t * 0.5, y + t * 0.9], [x - t * 0.6, y + t * 0.85]]), c.peau, { decal: 3.4 });
      filet(ctx, [[x + t * 2.0, y + t * 0.3], [x + t * 0.5, y + t * 0.45]], 1.5);
      for (let i = 0; i < 4; i++) forme(ctx, poly(ctx, [[x + t * (0.75 + i * 0.3), y + t * 0.4], [x + t * (0.9 + i * 0.3), y + t * 0.68], [x + t * (1.05 + i * 0.3), y + t * 0.36]]), OS, { ombre: 0, trait: 1 });
      forme(ctx, ell(ctx, x + t * 0.35, y - t * 0.28, t * 0.24, t * 0.18), '#e6c24a', { ombre: 0, trait: 1.4 });
      filet(ctx, [[x + t * 0.35, y - t * 0.44], [x + t * 0.35, y - t * 0.12]], 1.4);
      point(ctx, x + t * 1.8, y - t * 0.02, 0.9);
      break;
    }
    default: break;
  }
  if (extras.has('moustache')) filet(ctx, [[x + t * 0.25, y + t * 0.42], [x + t * 0.7, y + t * 0.3], [x + t * 1.2, y + t * 0.52]], 2.2, c.cheveux);
  if (extras.has('barbe') && !couvert) forme(ctx, poly(ctx, [[x - t * 0.55, y + t * 0.35], [x + t * 0.95, y + t * 0.42], [x + t * 0.7, y + t * 1.35], [x + t * 0.1, y + t * 1.6], [x - t * 0.5, y + t * 1.1]]), c.cheveux, { decal: 2, trait: 1.8 });
  if (extras.has('barbe-longue')) {
    forme(ctx, poly(ctx, [[x - t * 0.65, y + t * 0.3], [x + t * 1.05, y + t * 0.4], [x + t * 1.1, y + t * 1.6], [x + t * 0.55, y + t * 2.9], [x - t * 0.2, y + t * 2.3], [x - t * 0.7, y + t * 1.2]]), c.cheveux, { decal: 3, trait: 1.9 });
    filet(ctx, [[x + t * 0.05, y + t * 2.05], [x + t * 0.95, y + t * 2.0]], 2.4, c.accent);
  }
}

// ---------- Bêtes ----------

/** Les proportions de chaque espèce à quatre pattes. */
const ESPECES = {
  loup: { L: 60, H: 34, corps: 12.5, tete: 9.5, museau: 13, cou: 0.55, patte: 4.6, queue: 'touffue', oreille: 'pointue', criniere: true, crocs: true },
  chien: { L: 52, H: 30, corps: 9.5, tete: 8.5, museau: 10, cou: 0.9, patte: 3.6, queue: 'fine', oreille: 'tombante', cotes: true, crocs: true },
  terrier: { L: 34, H: 19, corps: 8, tete: 7.5, museau: 7, cou: 1.15, patte: 3.4, queue: 'dressee', oreille: 'pointue', collier: true },
  sanglier: { L: 60, H: 30, corps: 17, tete: 13, museau: 13, cou: -0.25, patte: 5, queue: 'courte', oreille: 'pointue', defenses: true, crete: true },
  ours: { L: 74, H: 44, corps: 23, tete: 14, museau: 9, cou: 0.12, patte: 8.5, queue: 'courte', oreille: 'ronde', bosse: true, crocs: true },
};

function quadrupede(ctx, s, c) {
  const e = ESPECES[s.espece] ?? ESPECES.loup;
  const { L, H, corps, tete: t, museau, patte } = e;
  const yc = -H;
  const poil = c.pelage;
  const sombre = melanger(poil, ENCRE, 0.38);
  const haut = yc + corps * 0.45;
  const pattes = (dx, couleur) => {
    for (const [x, jarret] of [[-L * 0.33, -5], [L * 0.3, 1.5]]) {
      membre(ctx, [[x + dx, haut], [x + dx + jarret, haut / 2 + 1], [x + dx + 1, -2.5]], patte, couleur);
      forme(ctx, ell(ctx, x + dx + 2.5, -1.6, patte * 0.85, 2.4), couleur, { ombre: 0, trait: 1.8 });
    }
  };
  pattes(5, sombre);
  // La queue.
  if (e.queue === 'touffue') forme(ctx, poly(ctx, [[-L / 2 + 3, yc - 4], [-L / 2 - 9, yc + 2], [-L / 2 - 17, yc + 15], [-L / 2 - 8, yc + 12], [-L / 2 + 1, yc + 5]]), poil, { decal: 2 });
  else if (e.queue === 'fine') membre(ctx, [[-L / 2 + 2, yc - 2], [-L / 2 - 9, yc - 10], [-L / 2 - 12, yc - 18]], 2, poil);
  else if (e.queue === 'dressee') membre(ctx, [[-L / 2 + 2, yc - 3], [-L / 2 - 3, yc - 14]], 2.6, poil);
  else membre(ctx, [[-L / 2 + 1, yc - 2], [-L / 2 - 5, yc + 2]], 2.6, poil);
  // Le cou et le corps.
  const T = [L / 2 + t * 0.45, yc - corps * e.cou - t * 0.3];
  membre(ctx, [[L * 0.34, yc - corps * 0.35], [T[0] - t * 0.3, T[1] + t * 0.1]], t * 1.5, poil);
  forme(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-L / 2, yc);
    ctx.bezierCurveTo(-L / 2, yc - corps * 1.3, L * 0.1, yc - corps * (e.bosse ? 1.55 : 1.15), L * 0.42, yc - corps * 1.05);
    ctx.bezierCurveTo(L * 0.57, yc - corps * 0.6, L * 0.57, yc + corps * 0.25, L * 0.46, yc + corps * 0.6);
    ctx.bezierCurveTo(L * 0.2, yc + corps * 1.05, -L * 0.2, yc + corps * (e.cotes ? 0.5 : 0.85), -L / 2 + 4, yc + corps * 0.7);
    ctx.bezierCurveTo(-L / 2 - 2, yc + corps * 0.5, -L / 2 - 1, yc + corps * 0.2, -L / 2, yc);
    ctx.closePath();
  }, poil, { decal: 5 });
  if (e.cotes) for (const x of [-4, 3, 10]) filet(ctx, [[x, yc - corps * 0.4], [x + 2, yc + corps * 0.45]], 1.3);
  if (e.criniere || e.crete) {
    const pts = [];
    const x0 = e.crete ? -L * 0.42 : L * 0.05;
    const x1 = L * 0.44;
    const n = e.crete ? 11 : 7;
    for (let i = 0; i <= n; i++) pts.push([x0 + ((x1 - x0) * i) / n, yc - corps * (1.02 + (i % 2 ? 0.42 : 0)) - (e.bosse ? 2 : 0)]);
    pts.push([x1, yc - corps * 0.7], [x0, yc - corps * 0.8]);
    forme(ctx, poly(ctx, pts), sombre, { ombre: 0, trait: 1.8 });
  }
  pattes(-2, poil);
  if (e.collier) filet(ctx, [[L * 0.36, yc - corps * 1.1], [L * 0.5, yc + corps * 0.1]], 3, c.accent);
  // La tête.
  if (e.oreille === 'ronde') forme(ctx, ell(ctx, T[0] - t * 0.45, T[1] - t * 0.85, t * 0.36, t * 0.36), poil, { decal: 1.4, trait: 1.8 });
  forme(ctx, poly(ctx, [[T[0] - t, T[1] - t * 0.3], [T[0] - t * 0.4, T[1] - t], [T[0] + t * 0.5, T[1] - t * 0.75], [T[0] + t * 0.7 + museau, T[1] - t * 0.05], [T[0] + t * 0.7 + museau, T[1] + t * 0.42], [T[0] + t * 0.3, T[1] + t * 0.9], [T[0] - t * 0.7, T[1] + t * 0.8]]), poil, { decal: 3.4 });
  if (e.oreille === 'pointue') forme(ctx, poly(ctx, [[T[0] - t * 0.75, T[1] - t * 0.6], [T[0] - t * 0.7, T[1] - t * 1.75], [T[0] - t * 0.05, T[1] - t * 0.85]]), poil, { decal: 1.4, trait: 1.8 });
  if (e.oreille === 'tombante') forme(ctx, poly(ctx, [[T[0] - t * 0.6, T[1] - t * 0.8], [T[0] - t * 1.2, T[1] + t * 0.3], [T[0] - t * 0.5, T[1] + t * 0.2], [T[0] - t * 0.1, T[1] - t * 0.7]]), sombre, { ombre: 0, trait: 1.8 });
  filet(ctx, [[T[0] + t * 0.7 + museau, T[1] + t * 0.28], [T[0] + t * 0.35, T[1] + t * 0.42]], 1.5);
  if (e.crocs) for (let i = 0; i < 3; i++) forme(ctx, poly(ctx, [[T[0] + t * 0.7 + museau - 2 - i * 3.4, T[1] + t * 0.3], [T[0] + t * 0.7 + museau - 3.4 - i * 3.4, T[1] + t * 0.3 + 3.6], [T[0] + t * 0.7 + museau - 4.8 - i * 3.4, T[1] + t * 0.32]]), OS, { ombre: 0, trait: 0.9 });
  if (e.defenses) for (const dx of [0, 4]) forme(ctx, poly(ctx, [[T[0] + t * 0.5 + museau * 0.55 + dx, T[1] + t * 0.4], [T[0] + t * 0.5 + museau * 0.75 + dx, T[1] - t * 0.5], [T[0] + t * 0.5 + museau * 0.3 + dx, T[1] + t * 0.35]]), OS, { ombre: 0, trait: 1.4 });
  point(ctx, T[0] + t * 0.7 + museau - 0.5, T[1] - t * 0.02, 1.9);
  point(ctx, T[0] + t * 0.22, T[1] - t * 0.28, t * 0.16, s.balafre ? c.accent : '#e6c24a');
  filet(ctx, [[T[0] - t * 0.15, T[1] - t * 0.55], [T[0] + t * 0.55, T[1] - t * 0.3]], 1.7);
  if (s.balafre) {
    filet(ctx, [[T[0] + t * 0.05, T[1] - t * 0.85], [T[0] + t * 0.5, T[1] + t * 0.3]], 1.5, '#c9a79a');
    filet(ctx, [[-L * 0.1, yc - corps * 0.3], [L * 0.1, yc + corps * 0.3]], 1.5, '#c9a79a');
  }
  return { tete: { x: T[0] + museau * 0.3, y: T[1], r: t * 1.2 } };
}

function araignee(ctx, s, c) {
  const poil = c.pelage;
  const sombre = melanger(poil, ENCRE, 0.4);
  const pattes = (dy, couleur, l) => {
    for (const d of [-48, -28, 24, 44]) membre(ctx, [[8, -17 + dy], [8 + d * 0.55, -44 - Math.abs(d) * 0.12 + dy], [8 + d, -1]], l, couleur);
  };
  pattes(-3, sombre, 2.8);
  forme(ctx, ell(ctx, -17, -25, 22, 17, -0.15), poil, { decal: 5 });
  forme(ctx, poly(ctx, [[-22, -36], [-12, -36], [-15, -27], [-10, -18], [-24, -18], [-19, -27]]), c.accent, { ombre: 0, trait: 1.4 });
  for (let i = 0; i < 6; i++) filet(ctx, [[-34 + i * 6, -39 + Math.abs(i - 2.5) * 1.6], [-35 + i * 6, -44 + Math.abs(i - 2.5) * 1.6]], 1.4);
  forme(ctx, ell(ctx, 9, -18, 11.5, 9.5), poil, { decal: 3 });
  forme(ctx, ell(ctx, 20, -15, 6.5, 6), sombre, { decal: 1.6 });
  for (const [x, y] of [[21, -18], [24, -16.5], [19, -15], [23, -13.5]]) point(ctx, x, y, 1.1, '#d8463a');
  for (const x of [22, 25.5]) forme(ctx, poly(ctx, [[x - 1.5, -10.5], [x + 1.5, -10.5], [x + 0.5, -4.5]]), OS, { ombre: 0, trait: 1.1 });
  pattes(2, poil, 3.4);
  return { tete: { x: 16, y: -17, r: 12 } };
}

function mannequin(ctx, c) {
  const toile = melanger(c.tissu, OS, 0.35);
  membre(ctx, [[-11, -1], [11, -1]], 3.6, BOIS);
  membre(ctx, [[0, -1], [0, -66]], 3.6, BOIS);
  membre(ctx, [[-23, -50], [23, -50]], 3.2, BOIS);
  for (const x of [-23, 23]) for (const a of [-0.5, 0, 0.5]) filet(ctx, [[x, -50], [x + Math.sign(x) * 6, -50 + a * 9]], 1.3, '#c9a94a');
  const pts = [[-14, -56], [14, -56], [12, -24]];
  for (let i = 1; i < 6; i++) pts.push([12 - i * 4, -24 + (i % 2 ? 5 : 0)]);
  pts.push([-12, -24]);
  forme(ctx, poly(ctx, pts), c.tissu, { decal: 4 });
  for (const x of [-6, 0, 6]) filet(ctx, [[x, -22], [x - 1, -13]], 1.3, '#c9a94a');
  forme(ctx, ell(ctx, 0, -68, 10, 10.5), toile, { decal: 3 });
  for (const x of [-4, 4]) {
    filet(ctx, [[x - 1.8, -71.8], [x + 1.8, -68.2]], 1.4);
    filet(ctx, [[x + 1.8, -71.8], [x - 1.8, -68.2]], 1.4);
  }
  filet(ctx, [[-4, -63], [4, -63]], 1.4);
  for (const x of [-3, 0, 3]) filet(ctx, [[x, -64.5], [x, -61.5]], 1.1);
  forme(ctx, () => {
    ctx.beginPath();
    ctx.ellipse(0, -73, 10.5, 9.5, 0, Math.PI, TAU);
    ctx.closePath();
  }, c.metal, { decal: 3 });
  forme(ctx, ell(ctx, 0, -73, 15, 2.8), c.metal, { decal: 2 });
  filet(ctx, [[-9, -58], [9, -57]], 3.4, c.accent);
  return { tete: { x: 0, y: -68, r: 11 } };
}

// ---------- Entrées ----------

function peindre(ctx, skin, c, equipement) {
  if (skin.genre === 'bete') return skin.espece === 'araignee' ? araignee(ctx, skin, c) : quadrupede(ctx, skin, c);
  if (skin.genre === 'mannequin') return mannequin(ctx, c);
  return humanoide(ctx, skin, c, equipement);
}

/**
 * Peint un personnage sur une toile de TOILE.largeur × TOILE.hauteur unités (multipliées par
 * `echelle`). sens : 1 s'il regarde à droite, -1 à gauche. couche : étendu au sol (à terre, sonné).
 * pose : « repos », « attaque » ou « blesse ».
 */
export function peindreFigure(ctx, skins, u, { echelle = 1, sens = 1, couche = false, pose = 'repos' } = {}) {
  const skin = skinDe(skins, u);
  const c = paletteDe(skins, skin, variationDe(skins, u));
  ctx.save();
  ctx.scale(echelle, echelle);
  ctx.translate(TOILE.piedsX, TOILE.piedsY);
  SENS = sens < 0 ? -1 : 1;
  if (sens < 0) ctx.scale(-1, 1);
  if (couche && skin.genre === 'humanoide') {
    ctx.translate(-48, -13);
    ctx.rotate(Math.PI / 2);
  }
  const taille = skin.taille ?? 1;
  ctx.scale(taille, taille);
  POSE = couche ? 'repos' : pose;
  if (skin.genre !== 'humanoide' && POSE !== 'repos') {
    // Une bête bondit (le corps levé vers l'avant) ou se cabre sous le coup.
    ctx.translate(POSE === 'attaque' ? 7 : -5, POSE === 'attaque' ? -3 : 0);
    ctx.rotate(POSE === 'attaque' ? -0.16 : 0.13);
  }
  peindre(ctx, skin, c, u.equipement ?? []);
  ctx.restore();
  SENS = 1;
  POSE = 'repos';
}

/** Peint le portrait d'un personnage (sa tête et ses épaules) dans un carré de `cote` pixels. */
export function peindrePortrait(ctx, skins, u, cote) {
  const skin = skinDe(skins, u);
  const c = paletteDe(skins, skin, variationDe(skins, u));
  // Un premier passage hors champ donne la place de la tête ; le second la cadre.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 0, 0);
  ctx.clip();
  const { tete: T } = peindre(ctx, skin, c, u.equipement ?? []);
  ctx.restore();
  const zoom = cote / (T.r * (skin.genre === 'humanoide' ? 4.6 : 4));
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, cote, cote);
  ctx.clip();
  ctx.translate(cote / 2, cote * 0.5);
  ctx.scale(zoom, zoom);
  ctx.translate(-T.x - T.r * 0.15, -T.y - T.r * (skin.genre === 'humanoide' ? 0.35 : 0));
  SENS = 1;
  peindre(ctx, skin, c, u.equipement ?? []);
  ctx.restore();
}
