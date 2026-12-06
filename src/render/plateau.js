// Dessin 2D du plateau sur un canvas : cases, rochers, portée de déplacement, pion.
// Graphismes de travail : formes simples jusqu'au point de contrôle V1.

import { toutesLesCases, centre, depuisPixel, dansLaCarte, cle, coins } from '../core/hex.js';

const COULEURS = {
  sol: '#2a261d',
  bord: '#3b352a',
  rocher: '#5c5648',
  portee: 'rgba(201, 162, 90, 0.28)',
  survol: '#e8e0cc',
  joueur: '#5b8fd6',
  pionBouge: '#3d5f8f',
  texte: '#16140f',
};

export class Plateau {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.taille = 14;
    this.origine = { x: 0, y: 0 };
  }

  /** Recalcule la taille des cases pour que toute la carte tienne dans le canvas. */
  ajuster(carte) {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(rect.width * ratio);
    this.canvas.height = Math.round(rect.height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const largeurUnites = Math.sqrt(3) * (carte.largeur + 0.5);
    const hauteurUnites = 1.5 * (carte.hauteur - 1) + 2;
    this.taille = Math.max(5, Math.min((rect.width - 16) / largeurUnites, (rect.height - 16) / hauteurUnites));
    const largeur = largeurUnites * this.taille;
    const hauteur = hauteurUnites * this.taille;
    this.origine = {
      x: (rect.width - largeur) / 2 + (Math.sqrt(3) / 2) * this.taille,
      y: (rect.height - hauteur) / 2 + this.taille,
    };
  }

  pixel(q, r) {
    const c = centre(q, r, this.taille);
    return { x: c.x + this.origine.x, y: c.y + this.origine.y };
  }

  /** Case sous un point du canvas (en pixels CSS), ou null hors de la carte. */
  caseSous(x, y, carte) {
    const c = depuisPixel(x - this.origine.x, y - this.origine.y, this.taille);
    return dansLaCarte(carte, c.q, c.r) ? c : null;
  }

  hexagone(q, r, remplissage, trait, epaisseur = 1) {
    const { x, y } = this.pixel(q, r);
    const ctx = this.ctx;
    ctx.beginPath();
    coins(x, y, this.taille - 0.5).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    if (remplissage) { ctx.fillStyle = remplissage; ctx.fill(); }
    if (trait) { ctx.strokeStyle = trait; ctx.lineWidth = epaisseur; ctx.stroke(); }
  }

  dessiner(etat, { portee = new Map(), survol = null } = {}) {
    const ctx = this.ctx;
    const rect = this.canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    const rochers = new Set(etat.carte.obstacles);
    for (const c of toutesLesCases(etat.carte)) {
      const k = cle(c.q, c.r);
      this.hexagone(c.q, c.r, rochers.has(k) ? COULEURS.rocher : COULEURS.sol, COULEURS.bord);
      if (portee.has(k)) this.hexagone(c.q, c.r, COULEURS.portee, null);
    }
    if (survol && portee.has(cle(survol.q, survol.r))) this.hexagone(survol.q, survol.r, null, COULEURS.survol, 2);
    for (const p of etat.pions) {
      const { x, y } = this.pixel(p.q, p.r);
      ctx.beginPath();
      ctx.arc(x, y, this.taille * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = p.aBouge ? COULEURS.pionBouge : COULEURS.joueur;
      ctx.fill();
      ctx.fillStyle = COULEURS.texte;
      ctx.font = `bold ${Math.round(this.taille * 0.7)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.nom[0], x, y + 1);
    }
  }
}
