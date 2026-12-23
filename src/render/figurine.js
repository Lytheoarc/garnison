// Tout le monde est une figurine de jeu de plateau : un personnage peint, debout sur un socle à la
// couleur de son camp. Ce fichier dessine ce socle (en volume pour la scène 3D, à plat pour les
// écrans) et dit comment une figurine bouge : une main la soulève, la porte et la repose ; poussée,
// elle glisse ; touchée, elle tangue ; à terre, elle est couchée ; morte, elle le reste. Réglages : bloc « figurines » de
// data/apparence.json. Aucune règle ici, et aucun jet : seulement des places et des angles.

import { melanger, eclaircir } from './couleurs.js';
import { TAU, tirage } from './variantes.js';

const lisse = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

// ---------- Le mouvement ----------

/** Combien de millisecondes dure le trajet d'une figurine qu'on porte sur `cases` cases. */
export const dureePortee = (F, cases) => F.leve + F.repose + cases * F.parCase;

/**
 * Où en est une figurine sur un trajet de `n` cases, `ms` millisecondes après le départ :
 * { s, vol }. s : la place le long du chemin (0 à n) ; vol : de 0 (posée) à 1 (en l'air).
 * poussee : elle ne quitte pas le sol, elle part vite et s'arrête en glissant.
 */
export function avancee(F, n, ms, duree, poussee = false) {
  const k = Math.min(1, Math.max(0, ms / Math.max(1, duree)));
  if (poussee) return { s: n * (1 - (1 - k) ** 2), vol: 0 };
  const leve = Math.min(F.leve, duree * 0.35);
  const repose = Math.min(F.repose, duree * 0.35);
  // Elle avance dès qu'elle décolle, et finit d'avancer juste avant de toucher la table.
  const s = n * lisse((ms - leve * 0.4) / Math.max(1, duree - leve * 0.4 - repose * 0.6));
  return { s, vol: Math.min(lisse(ms / leve), lisse((duree - ms) / repose)) };
}

/**
 * La place à la distance `s` le long d'un chemin de places ({ x, y } à l'écran, { x, y, z } dans la
 * scène). Une main coupe les angles : la place est une moyenne autour de s, sauf aux deux bouts.
 * `y` monte avant le bord d'une marche et descend après, pour que le socle ne traverse rien.
 */
export function surLeChemin(places, s) {
  const n = places.length - 1;
  const en = (t) => {
    const i = Math.min(n - 1, Math.max(0, Math.floor(t)));
    const f = Math.min(1, Math.max(0, t - i));
    const [a, b] = [places[i], places[i + 1]];
    const p = {};
    for (const c of Object.keys(a)) p[c] = a[c] + (b[c] - a[c]) * f;
    if ('z' in a) p.y = a.y + (b.y - a.y) * (b.y > a.y ? lisse(f * 2) : lisse(f * 2 - 1));
    return p;
  };
  if (n < 1) return { ...places[0] };
  const w = Math.min(0.5, s, n - s);
  const milieu = en(s);
  if (w <= 0) return milieu;
  const [avant, apres] = [en(s - w), en(s + w)];
  const p = {};
  for (const c of Object.keys(milieu)) p[c] = c === 'y' && 'z' in milieu ? milieu.y : (avant[c] + milieu[c] * 2 + apres[c]) / 4;
  return p;
}

/** Le tangage d'une figurine qu'on vient de poser ou de heurter : k de 0 à 1, rend de -1 à 1, puis 0. */
export const tangage = (k) => (k === null || k < 0 || k >= 1 ? 0 : Math.sin(k * Math.PI * 3.5) * (1 - k) ** 2);

/** La chute sur le côté : k de 0 à 1, rend l'inclinaison de 0 à 1, avec un rebond. */
export function chute(k) {
  if (k <= 0) return 0;
  if (k < 0.6) return (k / 0.6) ** 2;
  return k < 1 ? 1 - 0.09 * Math.sin(((k - 0.6) / 0.4) * Math.PI) : 1;
}

/**
 * Les morts restent sur la table, couchés là où ils sont tombés. Rend une Map : id du mort → de combien
 * le reculer vers le fond de sa case (en côtés de case), pour laisser la place au vivant qui s'y tient
 * et ne pas empiler deux morts. `presents` : ceux qui jouent encore. Qui a fui n'est plus là, et un
 * leurre détruit n'est pas un mort.
 */
export function mortsSurTable(combattants, presents) {
  const occupees = new Set(presents.map((u) => `${u.q},${u.r}`));
  const dessus = new Map();
  const morts = new Map();
  for (const u of combattants) {
    if (u.etat !== 'hors-de-combat' || u.leurre || u.q === null || u.q === undefined) continue;
    const ici = `${u.q},${u.r}`;
    const rang = dessus.get(ici) ?? 0;
    dessus.set(ici, rang + 1);
    morts.set(u.id, Math.min(0.9, (occupees.has(ici) ? 0.5 : 0) + rang * 0.35));
  }
  return morts;
}

// ---------- Le socle en volume ----------

/**
 * Les formes du socle, rayon 0,5 à son bord, posé sur y = 0 : `pied` (le liseré noir), `flanc` (le
 * chanfrein et la lèvre, à la couleur du camp) et `dessus` (la terre). `h` : son épaisseur.
 */
export function formesDuSocle(T, h) {
  const tourner = (profil) => new T.LatheGeometry(profil.map(([r, y]) => new T.Vector2(r, y)), 36);
  const pied = tourner([[0, 0], [0.575, 0], [0.575, h * 0.3], [0.53, h * 0.3]]);
  const flanc = tourner([[0.55, h * 0.25], [0.545, h * 0.5], [0.5, h * 0.94], [0.49, h], [0.4, h], [0.39, h * 0.9]]);
  // Le chanfrein est dans l'ombre, la lèvre prend la lumière : la couleur garde du relief sans éclairage.
  const y = flanc.attributes.position;
  const tons = new Float32Array(y.count * 3);
  for (let i = 0; i < y.count; i++) tons.fill(y.getY(i) > h * 0.93 ? 1 : 0.42 + 0.3 * (y.getY(i) / h), i * 3, i * 3 + 3);
  flanc.setAttribute('color', new T.BufferAttribute(tons, 3));
  const dessus = new T.CircleGeometry(0.41, 28);
  dessus.rotateX(-Math.PI / 2);
  dessus.translate(0, h * 0.93, 0);
  return { pied, flanc, dessus };
}

/** La terre du socle, vue de dessus : terreau, cailloux et touffes d'herbe rase. */
export function peindreTerre(ctx, cote) {
  const h = tirage(4127);
  ctx.fillStyle = '#4a3b28';
  ctx.fillRect(0, 0, cote, cote);
  const taches = (nombre, teintes, min, max) => {
    for (let i = 0; i < nombre; i++) {
      ctx.fillStyle = teintes[Math.floor(h() * teintes.length)];
      ctx.beginPath();
      ctx.ellipse(h() * cote, h() * cote, cote * (min + h() * max), cote * (min + h() * max) * 0.7, h() * TAU, 0, TAU);
      ctx.fill();
    }
  };
  taches(40, ['#3c2f20', '#5a4931', '#43351f'], 0.03, 0.08);
  taches(26, ['#4e5a2c', '#5f6b34', '#3f4a25'], 0.03, 0.06);
  taches(16, ['#8d8474', '#6f675a'], 0.012, 0.022);
}

// ---------- Le socle à plat ----------

/** Le socle vu de trois quarts, sur un canvas : le milieu du dessus en (x, y), rayon r. */
function dessinerSocle(ctx, x, y, r, couleur, encre = '#0e0c0a') {
  const [e, ep] = [0.36, r * 0.3]; // l'aplatissement du cercle, l'épaisseur
  const disque = (dy, k, teinte) => {
    ctx.fillStyle = teinte;
    ctx.beginPath();
    ctx.ellipse(x, y + dy, r * k, r * k * e, 0, 0, TAU);
    ctx.fill();
  };
  const bande = (haut, bas, k1, k2, teinte) => {
    ctx.fillStyle = teinte;
    ctx.beginPath();
    ctx.ellipse(x, y + haut, r * k1, r * k1 * e, 0, Math.PI, 0, true);
    ctx.ellipse(x, y + bas, r * k2, r * k2 * e, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
  };
  disque(ep * 1.05, 1.16, encre);
  bande(0, ep * 0.8, 1, 1.09, melanger(couleur, encre, 0.5));
  disque(0, 1.02, encre);
  disque(0, 0.98, eclaircir(couleur, 0.06));
  disque(r * 0.02, 0.78, encre);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.02, r * 0.75, r * 0.75 * e, 0, 0, TAU);
  ctx.clip();
  ctx.translate(x - r, y - r * e);
  ctx.scale(1, e);
  peindreTerre(ctx, r * 2);
  ctx.restore();
}

/**
 * Une figurine entière dans un canvas : le personnage agrandi jusqu'à remplir son cadre (un nain y
 * tient autant de place qu'un ogre), debout sur son socle. `dessinerFigure(ctx, u, options)` peint
 * le personnage ; `toile` : la taille de sa toile (TOILE de figures.js).
 */
export function peindreFigurine(canvas, dessinerFigure, toile, u, couleur) {
  const echelle = 3;
  const brouillon = document.createElement('canvas');
  brouillon.width = toile.largeur * echelle;
  brouillon.height = toile.hauteur * echelle;
  const ctx = brouillon.getContext('2d', { willReadFrequently: true });
  dessinerFigure(ctx, u, { echelle });
  const { data, width, height } = ctx.getImageData(0, 0, brouillon.width, brouillon.height);
  const cadre = { g: width, d: 0, h: height, b: 0 };
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (data[(y * width + x) * 4 + 3] < 40) continue;
      cadre.g = Math.min(cadre.g, x);
      cadre.d = Math.max(cadre.d, x);
      cadre.h = Math.min(cadre.h, y);
      cadre.b = Math.max(cadre.b, y);
    }
  }
  if (cadre.d <= cadre.g) return;
  const [l, h] = [cadre.d - cadre.g, cadre.b - cadre.h];
  const { width: L, height: H } = canvas;
  const zoom = Math.min((L * 0.86) / l, (H * 0.8) / h);
  const sol = H * 0.88;
  // Le socle est sous ses pieds, pas sous le milieu de son dessin : une cape ou une lance dépassent.
  const pieds = Math.min(L * 0.72, Math.max(L * 0.28, (L - l * zoom) / 2 + (toile.piedsX * echelle - cadre.g) * zoom));
  const finale = canvas.getContext('2d');
  dessinerSocle(finale, pieds, sol - H * 0.012, L * 0.25, couleur);
  finale.drawImage(brouillon, cadre.g, cadre.h, l, h, pieds - (toile.piedsX * echelle - cadre.g) * zoom, sol - h * zoom, l * zoom, h * zoom);
}
