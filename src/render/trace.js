// Outils de tracé des figures : des formes pleines à l'ombre franche, cernées d'encre, des membres et
// des filets. Partagés par les personnages (figures.js), les bêtes (betes.js) et les monstres
// (figures-monstres.js).

export const ENCRE = '#0e0c0a';
export const OS = '#cfc3a8';
export const BOIS = '#5a3d24';
export const SANG = '#8a2a22';
export const TAU = Math.PI * 2;

// Côté de la lumière : 1 quand la figure regarde à droite, -1 en miroir (la lumière reste à gauche de l'écran).
let SENS = 1;
export const eclairer = (sens) => { SENS = sens < 0 ? -1 : 1; };

function P(ctx, pts, ferme = true) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (ferme) ctx.closePath();
}

/**
 * Une forme pleine : sa couleur, une ombre franche du côté opposé à la lumière, un trait d'encre.
 * `tracer` construit le chemin (il commence par beginPath).
 */
export function forme(ctx, tracer, couleur, { ombre = 0.5, trait = 2.4, decal = 5 } = {}) {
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

export const ell = (ctx, x, y, rx, ry, rot = 0) => () => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); };
export const poly = (ctx, pts) => () => P(ctx, pts);

/** Un membre : un trait épais cerné d'encre, un filet d'ombre sur un côté. */
export function membre(ctx, pts, largeur, couleur) {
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
export function filet(ctx, pts, epaisseur = 1.5, couleur = ENCRE) {
  ctx.lineCap = 'round';
  P(ctx, pts, false);
  ctx.strokeStyle = couleur;
  ctx.lineWidth = epaisseur;
  ctx.stroke();
}

export function point(ctx, x, y, r, couleur = ENCRE) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = couleur;
  ctx.fill();
}
