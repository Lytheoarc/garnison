// Outils de tracé des bêtes (betes.js), des monstres (figures-monstres.js) et du mannequin
// (figures.js) : des formes pleines, des membres et des filets, peints à l'encre illustrée comme
// les personnages (encre.js) : un clair chaud, une ombre colorée et hachurée, un trait plein d'un côté.

import { melanger } from './couleurs.js';
import { hachures } from './encre.js';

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

/** Peint ce qui dépasse de la forme une fois glissée de (dx, dy) : un croissant, sur le bord opposé. */
function croissant(ctx, tracer, dx, dy, couleur, force = 1) {
  ctx.save();
  ctx.translate(dx, dy);
  tracer();
  ctx.rect(-4000, -4000, 8000, 8000);
  ctx.clip('evenodd');
  ctx.globalAlpha = force;
  ctx.fillStyle = couleur;
  ctx.fillRect(-4000, -4000, 8000, 8000);
  ctx.restore();
}

/**
 * Une forme pleine à l'encre illustrée, comme les personnages : un trait plein du côté de l'ombre,
 * un clair chaud vers la torche, une ombre colorée et hachurée puis noire de l'autre côté.
 * `tracer` construit le chemin (il commence par beginPath).
 */
export function forme(ctx, tracer, couleur, { ombre = 0.5, trait = 2.4, decal = 5 } = {}) {
  // Vers la lumière : la torche est en haut à gauche de l'écran.
  const lx = -0.86 * SENS;
  const ly = -0.5;
  if (trait) {
    ctx.save();
    ctx.translate(-lx * trait * 0.5, -ly * trait * 0.5);
    tracer();
    ctx.fillStyle = ENCRE;
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  tracer();
  ctx.fillStyle = couleur;
  ctx.fill();
  if (ombre && decal) {
    ctx.clip();
    const f = Math.min(1, ombre * 1.8);
    croissant(ctx, tracer, -lx * decal * 0.7, -ly * decal * 0.7, melanger(couleur, '#ffe6b8', 0.5), 0.55);
    croissant(ctx, tracer, lx * decal * 1.25, ly * decal * 1.25, melanger(couleur, '#191325', 0.66), 0.9 * f);
    if (decal >= 3) croissant(ctx, tracer, lx * decal, ly * decal, hachures(ctx), 0.7 * f);
    croissant(ctx, tracer, lx * decal * 0.5, ly * decal * 0.5, ENCRE, 0.9 * f);
    croissant(ctx, tracer, -lx * 1.4, -ly * 1.4, '#ffd092', 0.4);
  }
  ctx.restore();
  if (trait) {
    tracer();
    ctx.strokeStyle = ENCRE;
    ctx.lineWidth = trait * 0.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

export const ell = (ctx, x, y, rx, ry, rot = 0) => () => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); };
export const poly = (ctx, pts) => () => P(ctx, pts);

/** Un membre : un trait épais cerné d'encre, un clair du côté de la torche, l'ombre de l'autre. */
export function membre(ctx, pts, largeur, couleur) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const passer = (dx, dy, style, epaisseur) => {
    ctx.save();
    ctx.translate(dx, dy);
    P(ctx, pts, false);
    ctx.strokeStyle = style;
    ctx.lineWidth = epaisseur;
    ctx.stroke();
    ctx.restore();
  };
  passer(0.5 * SENS, 0.4, ENCRE, largeur + 3);
  passer(0, 0, couleur, largeur);
  if (largeur < 4) return;
  passer(largeur * 0.24 * SENS, largeur * 0.14, melanger(couleur, '#191325', 0.7), largeur * 0.5);
  passer(largeur * 0.36 * SENS, largeur * 0.2, ENCRE, largeur * 0.22);
  passer(-largeur * 0.3 * SENS, -largeur * 0.18, melanger(couleur, '#ffe6b8', 0.45), largeur * 0.24);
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
