// Les outils communs aux dessins de la ville à l'encre (objets.js, logis.js, batisses.js, enceinte.js) :
// les matières, ce qui brille par soi-même, quelques formes simples et un hasard stable. Tout est mesuré
// en centimètres : un homme en fait 180. Aucune règle : seulement du dessin.

import { trace, TAU } from '../encre.js';

/** Les matières de la ville, en couleurs « vraies » : la nuit et les feux sont posés ensuite (peinture.js). */
export const TEINTES = {
  toile: '#b3a17c', bure: '#7a6d58', bois: '#6b4a2c', boisSombre: '#46301e', tronc: '#3d3027',
  pierre: '#7f7d7a', pierreSombre: '#5a5960', dalle: '#66645f', fer: '#8a929c', rouge: '#8e2b33', or: '#c9a04a',
  sapin: '#27402f', herbe: '#38472d', herbeSombre: '#2b3826', herbeClaire: '#4d5c34', sousBois: '#1f2a22',
  terre: '#54412d', terreClaire: '#6a543a', cendre: '#2c2622', mousse: '#4a5a30', sac: '#8f7a52',
  torchis: '#978a70', colombage: '#35271d', planche: '#62492f', chaume: '#7e6a3c', bardeau: '#5c4838', tuile: '#6c3b31', ardoise: '#454e66',
  pave: '#5e5c5a', paveSombre: '#4a484c', ocre: '#a8792c', bleu: '#3c5270', cuir: '#6b4a34', peau: '#b98d6a',
  ble: '#8d7a3e', labour: '#4a3a2a', eau: '#27394a', eauClaire: '#3d5568', neige: '#c9cfd2', os: '#cfc4a6', roche: '#6a6763',
};
/** Ce qui brille : la flamme (du rouge au jaune pâle), une vitre éclairée, la braise. La nuit ne les assombrit pas. */
export const FEU = ['#c22e1a', '#ee741a', '#ffbe3c', '#fff0a4'];
export const VITRE = ['#d6741c', '#ffb43c', '#ffe68c'];
export const BRAISE = '#ff6a1e';
export const NOIR = '#17121e';
export const CORDE = '#a08a5c';
export const GRILLE = '#59606a';

export const rect = (x, y, l, h) => trace([[x, y], [x + l, y], [x + l, y + h], [x, y + h]]);
export const ligne = (...pts) => trace(pts, false);
/** Une ouverture en plein cintre, posée sur (x, y). */
export const arche = (x, y, l, h) => trace([[x - l / 2, y], [x - l / 2, y - h + l * 0.5, 1], [x, y - h], [x + l / 2, y - h + l * 0.5, 1], [x + l / 2, y]]);
/** Un anneau plein : une jante, un cercle de fer. */
export function anneau(x, y, r, e) {
  const p = new (globalThis.Path2D ?? class { arc() {} moveTo() {} })();
  p.arc(x, y, r, 0, TAU);
  p.moveTo(x + r - e, y);
  p.arc(x, y, r - e, 0, TAU, true);
  return p;
}

/** Une langue de flamme, en aplat. */
function langue(ctx, x, y, l, h, penche, couleur) {
  ctx.fillStyle = couleur;
  ctx.beginPath();
  ctx.moveTo(x - l, y);
  ctx.quadraticCurveTo(x - l * 1.05, y - h * 0.5, x + penche, y - h);
  ctx.quadraticCurveTo(x + l * 0.95, y - h * 0.42, x + l, y);
  ctx.closePath();
  ctx.fill();
}
/** Une flamme immobile, large de 2 × l et haute de h : pour une image fixe (vignette, joueur sans animation). */
export function flammes(ctx, x, y, l, h) {
  const [rouge, orange, jaune, pale] = FEU;
  langue(ctx, x - l * 0.34, y, l * 0.6, h * 0.72, -l * 0.3, rouge); langue(ctx, x + l * 0.36, y, l * 0.56, h * 0.64, l * 0.34, rouge); langue(ctx, x, y, l * 0.82, h, l * 0.1, rouge);
  langue(ctx, x - l * 0.26, y, l * 0.42, h * 0.52, -l * 0.18, orange); langue(ctx, x + l * 0.26, y, l * 0.4, h * 0.46, l * 0.2, orange); langue(ctx, x, y, l * 0.6, h * 0.76, l * 0.06, orange);
  langue(ctx, x, y, l * 0.38, h * 0.5, 0, jaune); langue(ctx, x, y, l * 0.18, h * 0.26, 0, pale);
}
/** Une braise, et sa flamme si l'image est fixe. */
export function braise(ctx, x, y, avecFlammes) {
  ctx.fillStyle = BRAISE;
  ctx.fillRect(x - 9, y - 6, 18, 6);
  if (avecFlammes) flammes(ctx, x, y - 4, 13, 38);
}
/** Où danse la flamme d'une torchère posée en (x, y). */
export const flammeDe = (x, y) => ({ x, y: y - 4, l: 13, h: 38 });
/** Une vitre éclairée, avec ses croisillons. */
export function vitre(ctx, [x, y, w = 54, h = 72]) {
  ctx.fillStyle = VITRE[0]; ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = VITRE[1]; ctx.fillRect(x - w * 0.3, y - h * 0.2, w * 0.6, h * 0.55);
  ctx.fillStyle = NOIR; ctx.fillRect(x - 2, y - h / 2, 4, h); ctx.fillRect(x - w / 2, y - 2, w, 4);
}
