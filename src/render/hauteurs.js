// Les hauteurs du combat, faciles à lire : une étiquette par plateau (« 4 m ») posée sur la scène, de
// la couleur de son liseré. Le liseré des bords est dessiné par scene3d.js. Affichage au choix du
// joueur (touche V ou menu), gardé d'une partie à l'autre. Réglages : « hauteurs » du bloc « trois »
// de data/apparence.json.

import { toutesLesCases, cle, voisins, centre } from '../core/hex.js';
import { hauteurCase } from '../core/carte.js';

const CLE = 'garnison-hauteurs';

/** La couleur d'une hauteur en mètres : plus c'est haut, plus c'est clair. */
export function couleurDeHauteur(R, h) {
  if (h <= R.bati.marche) return R.hauteurs.marche;
  const { niveaux } = R.hauteurs;
  return niveaux[Math.min(niveaux.length, Math.ceil(h / R.bati.etage)) - 1];
}

/** Les plateaux d'une carte : les cases voisines de même hauteur, d'au moins un étage. { h, q, r, cases } */
export function plateaux(carte, marche = 1) {
  const vues = new Set();
  const liste = [];
  for (const depart of toutesLesCases(carte)) {
    const h = hauteurCase(carte, depart.q, depart.r);
    if (h <= marche || vues.has(cle(depart.q, depart.r))) continue;
    const groupe = [depart];
    vues.add(cle(depart.q, depart.r));
    for (let i = 0; i < groupe.length; i++) for (const v of voisins(groupe[i].q, groupe[i].r)) {
      if (hauteurCase(carte, v.q, v.r) !== h || vues.has(cle(v.q, v.r))) continue;
      vues.add(cle(v.q, v.r));
      groupe.push(v);
    }
    // L'étiquette va sur la case la plus proche du milieu du plateau.
    const places = groupe.map((c) => ({ c, p: centre(c.q, c.r, 1) }));
    const mx = places.reduce((s, k) => s + k.p.x, 0) / places.length;
    const my = places.reduce((s, k) => s + k.p.y, 0) / places.length;
    const loin = (k) => (k.p.x - mx) ** 2 + (k.p.y - my) ** 2;
    const milieu = places.reduce((a, b) => (loin(b) < loin(a) ? b : a)).c;
    liste.push({ h, q: milieu.q, r: milieu.r, cases: groupe.length });
  }
  return liste;
}

/** Les étiquettes de hauteur d'un plateau de jeu : leur état, et leur dessin sur la surcouche 2D. */
export class Hauteurs {
  constructor(R) {
    this.R = R;
    this.carte = null;
    this.liste = [];
    this.visibles = true;
    try { this.visibles = localStorage.getItem(CLE) !== 'non'; } catch { /* stockage refusé : on montre */ }
  }

  basculer(voulu = !this.visibles) {
    this.visibles = voulu;
    try { localStorage.setItem(CLE, voulu ? 'oui' : 'non'); } catch { /* le choix ne dure que cette page */ }
    return voulu;
  }

  /** placeDe(q, r) : le point de l'écran au sol de cette case ; occupees : les cases où quelqu'un se tient. */
  dessiner(ctx, carte, { placeDe, taille, police, occupees }) {
    if (!this.visibles) return;
    if (this.carte !== carte) {
      this.carte = carte;
      this.liste = plateaux(carte, this.R.bati.marche).filter((p) => p.cases >= this.R.hauteurs.etiquetteDes);
    }
    const corps = Math.max(10, Math.min(14, Math.round(taille * 0.42)));
    ctx.save();
    ctx.font = `700 ${corps}px ${police}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of this.liste) {
      const lieu = placeDe(p.q, p.r);
      if (!lieu) continue;
      const y = lieu.y - (occupees.has(cle(p.q, p.r)) ? corps * 2.4 : 0);
      const texte = `${p.h} m`;
      const l = ctx.measureText(texte).width + corps * 1.5;
      const couleur = couleurDeHauteur(this.R, p.h);
      const g = lieu.x - l / 2;
      ctx.fillStyle = 'rgba(14, 12, 10, 0.78)';
      ctx.strokeStyle = couleur;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.rect(g, y - corps * 0.72, l, corps * 1.44);
      ctx.fill();
      ctx.stroke();
      // Un chevron par étage, à gauche du chiffre.
      const etages = Math.min(3, Math.ceil(p.h / this.R.bati.etage));
      ctx.beginPath();
      for (let i = 0; i < etages; i++) {
        const cy = y + corps * (0.28 * (etages - 1) * 0.5 + 0.14 - i * 0.28);
        ctx.moveTo(g + corps * 0.3, cy);
        ctx.lineTo(g + corps * 0.56, cy - corps * 0.26);
        ctx.lineTo(g + corps * 0.82, cy);
      }
      ctx.stroke();
      ctx.fillStyle = couleur;
      ctx.fillText(texte, lieu.x + corps * 0.42, y + 0.5);
    }
    ctx.restore();
  }
}
