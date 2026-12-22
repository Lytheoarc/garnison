// Vignettes : l'image en couleur d'une capacité, d'une arme ou d'un objet, à l'encre illustrée, dans un
// carré. Une capacité qui a sa scène (emblemes.js) la montre, une arme dessinée (attirail.js) aussi ;
// le reste montre son glyphe (icones.js), peint avec son ombre et son rehaut. Dans la page, un canvas
// dit ce qu'il attend par ses attributs data-, et peindreVignettes le remplit.

import { toile, Illustre, meler } from './encre.js';
import { ARMES, OBJETS } from './attirail.js';
import { EMBLEMES } from './emblemes.js';
import { GLYPHES, glypheDe } from './icones.js';
import { matieres } from './personnage.js';
import { poser } from './figures.js';

/** Les matières d'une scène : le fer, le cuir, le drap rouge et le laiton, les mêmes pour toutes. */
const PALETTE = matieres({ tissu: '#8e2b33', cuir: '#5a3a26', metal: '#7f8690', accent: '#d4a94e', peau: '#c9a07a', cheveux: '#3a2a1c' }, false);
const ENCRE = '#0b0908';
/** Côté d'une scène, en unités du dessin, et de la grille d'un glyphe avec sa marge. */
const SCENE = 86;
const GRILLE = 30;

const pixels = (cote) => Math.round(cote * Math.min(2, globalThis.devicePixelRatio ?? 1));

/** Peint une scène au centre d'un carré de `px` pixels. */
function scene(dessiner, px, serre) {
  const image = toile(px, px);
  const lueurs = toile(px, px);
  const x = image.getContext('2d');
  const e = (px / SCENE) * serre;
  x.setTransform(e, 0, 0, e, px / 2, px / 2);
  const S = new Illustre(x, PALETTE, 1);
  S.halo = lueurs.getContext('2d');
  dessiner(S);
  const fini = toile(px, px);
  poser(fini.getContext('2d'), image, lueurs, e);
  return fini;
}

/** Peint un glyphe : un aplat clair à la teinte de l'usage, l'ombre en bas à droite, le rehaut en haut à gauche. */
function glyphe(nom, teinte, px, serre) {
  const fini = toile(px, px);
  const x = fini.getContext('2d');
  const e = (px / GRILLE) * serre;
  x.setTransform(e, 0, 0, e, px / 2 - 12 * e, px / 2 - 12 * e);
  const chemin = new Path2D(GLYPHES[nom]);
  // Tout ce qui n'est pas dans le glyphe décalé : rogné par le glyphe, il n'en reste qu'un croissant.
  const hors = (dx, dy) => { const p = new Path2D(); p.rect(-20, -20, 64, 64); p.addPath(chemin, new DOMMatrix().translate(dx, dy)); return p; };
  x.lineJoin = 'round';
  x.lineWidth = 1.5;
  x.strokeStyle = ENCRE;
  x.save();
  x.translate(0.3, 0.25);
  x.stroke(chemin);
  x.restore();
  x.fillStyle = meler(teinte, '#f3e6c6', 0.66);
  x.fill(chemin, 'evenodd');
  x.clip(chemin, 'evenodd');
  x.fillStyle = meler(teinte, '#1a1210', 0.5);
  x.globalAlpha = 0.78;
  x.fill(hors(-1.5, -1.1), 'evenodd');
  x.fillStyle = '#fff4d6';
  x.globalAlpha = 0.62;
  x.fill(hors(0.7, 0.55), 'evenodd');
  return fini;
}

/** L'emprise de ce qui est peint sur une toile : [gauche, haut, droite, bas] en pixels, ou null si elle est vide. */
function emprise(image) {
  const { width: L, height: H } = image;
  const { data } = image.getContext('2d').getImageData(0, 0, L, H);
  let x0 = L; let y0 = H; let x1 = -1; let y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < L; x++) {
      if (data[(y * L + x) * 4 + 3] < 24) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : [x0, y0, x1, y1];
}

/** Une arme tient-elle debout ? Plus haute que large de ce rapport, on la couche en travers du carré. */
const ELANCEE = 1.7;
const TRAVERS = 38;
/** La part du carré qu'une arme ou un objet occupe. */
const PLEIN = 0.86;

/** Peint une arme ou un objet tenu, cadré au plus juste : un passage large donne son emprise, le dernier le cadre. */
function tenu(dessiner, px) {
  const brut = (e, cx, cy, angle) => {
    const image = toile(px, px);
    const lueurs = toile(px, px);
    const x = image.getContext('2d');
    x.setTransform(e, 0, 0, e, cx, cy);
    const S = new Illustre(x, PALETTE, 1);
    S.halo = lueurs.getContext('2d');
    S.dans(0, 0, angle, () => dessiner(S));
    return { image, lueurs };
  };
  // À cette échelle, la plus longue hampe tient dans la toile de mesure.
  const e0 = px / 330;
  let angle = 0;
  let b = emprise(brut(e0, px / 2, px / 2, 0).image);
  if (!b) return toile(px, px);
  if (b[3] - b[1] > (b[2] - b[0]) * ELANCEE) {
    angle = TRAVERS;
    b = emprise(brut(e0, px / 2, px / 2, angle).image) ?? b;
  }
  const k = (px * PLEIN) / Math.max(b[2] - b[0], b[3] - b[1], 1);
  const { image, lueurs } = brut(e0 * k, px / 2 - ((b[0] + b[2]) / 2 - px / 2) * k, px / 2 - ((b[1] + b[3]) / 2 - px / 2) * k, angle);
  const fini = toile(px, px);
  poser(fini.getContext('2d'), image, lueurs, e0 * k);
  return fini;
}

/** La teinte d'un glyphe d'objet : l'os et le laiton, sans couleur d'usage. */
const TEINTE_OBJET = '#b89a5e';

const PEINTES = new Map();

/** Recopie dans `canvas` une image peinte une fois pour toutes sous la clé `cle`. */
function recopier(canvas, cle, px, peindre) {
  if (!PEINTES.has(cle)) PEINTES.set(cle, peindre());
  canvas.width = canvas.height = px;
  canvas.getContext('2d').drawImage(PEINTES.get(cle), 0, 0);
}

/**
 * Remplit les canvas d'un morceau de page, d'après leurs attributs :
 * - data-embleme (l'identifiant d'une capacité), data-signe (son emoji), data-teinte (la couleur de son
 *   usage), data-serre (rétrécit l'image pour qu'elle tienne dans une forme qui n'est pas carrée) ;
 * - data-vignette (l'identifiant d'une arme ou d'un objet), data-cran (son cran de forge), data-glyphe
 *   (le glyphe qui le montre s'il n'a pas de dessin).
 * data-cote : le côté du carré à l'écran, en pixels (64 par défaut).
 */
export function peindreVignettes(racine) {
  for (const canvas of racine.querySelectorAll('canvas[data-embleme], canvas[data-vignette]')) {
    const d = canvas.dataset;
    const px = pixels(Number(d.cote) || 64);
    if (d.embleme) {
      const serre = Number(d.serre) || 1;
      const nom = glypheDe(d.signe ?? '');
      recopier(canvas, `c|${d.embleme}|${d.teinte}|${px}|${serre}`, px, () => (EMBLEMES[d.embleme] ? scene(EMBLEMES[d.embleme], px, serre) : nom ? glyphe(nom, d.teinte, px, serre) : toile(px, px)));
      continue;
    }
    const cran = Number(d.cran) || 0;
    const arme = ARMES[d.vignette];
    const objet = OBJETS[d.vignette];
    recopier(canvas, `o|${d.vignette}|${cran}|${d.glyphe}|${px}`, px, () => (arme ? tenu((S) => arme(S, { cran }), px) : objet ? tenu((S) => objet(S, false), px)
      : GLYPHES[d.glyphe] ? glyphe(d.glyphe, TEINTE_OBJET, px, 1) : toile(px, px)));
  }
}
