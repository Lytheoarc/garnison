// Grille hexagonale à pointe en haut. Coordonnées axiales (q, r) pour les calculs,
// coordonnées décalées (colonne, ligne, lignes impaires décalées) pour la carte rectangulaire.
// 1 case = 1 mètre.

export const DIRECTIONS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

export const cle = (q, r) => `${q},${r}`;

export function depuisCle(texte) {
  const [q, r] = texte.split(',').map(Number);
  return { q, r };
}

export function versAxial(colonne, ligne) {
  return { q: colonne - (ligne - (ligne & 1)) / 2, r: ligne };
}

export function versDecale(q, r) {
  return { colonne: q + (r - (r & 1)) / 2, ligne: r };
}

export function voisins(q, r) {
  return DIRECTIONS.map(([dq, dr]) => ({ q: q + dq, r: r + dr }));
}

/** Distance en cases (donc en mètres) entre deux hexagones. */
export function distance(a, b) {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function dansLaCarte(carte, q, r) {
  const { colonne, ligne } = versDecale(q, r);
  return ligne >= 0 && ligne < carte.hauteur && colonne >= 0 && colonne < carte.largeur;
}

export function toutesLesCases(carte) {
  const liste = [];
  for (let ligne = 0; ligne < carte.hauteur; ligne++) {
    for (let colonne = 0; colonne < carte.largeur; colonne++) liste.push(versAxial(colonne, ligne));
  }
  return liste;
}

/**
 * Cases atteignables depuis `depart` en `portee` pas au plus, sans traverser les cases bloquées.
 * Rend une Map clé → nombre de pas (la case de départ n'y figure pas).
 */
export function accessibles(carte, depart, portee, bloquees = new Set()) {
  const couts = new Map([[cle(depart.q, depart.r), 0]]);
  let front = [depart];
  for (let pas = 1; pas <= portee; pas++) {
    const suivant = [];
    for (const c of front) {
      for (const v of voisins(c.q, c.r)) {
        const k = cle(v.q, v.r);
        if (couts.has(k) || bloquees.has(k) || !dansLaCarte(carte, v.q, v.r)) continue;
        couts.set(k, pas);
        suivant.push(v);
      }
    }
    front = suivant;
  }
  couts.delete(cle(depart.q, depart.r));
  return couts;
}

/** Cases traversées par une ligne droite de centre à centre, extrémités comprises. */
export function ligne(a, b) {
  const n = distance(a, b);
  const cases = [];
  // Léger décalage pour départager une ligne qui longe deux cases.
  const aq = a.q + 1e-6, ar = a.r + 1e-6, bq = b.q + 1e-6, br = b.r + 1e-6;
  for (let i = 0; i <= n; i++) {
    const t = n === 0 ? 0 : i / n;
    cases.push(arrondir(aq + (bq - aq) * t, ar + (br - ar) * t));
  }
  return cases;
}

// ---------- Pixels (affichage) ----------

/** Centre d'une case en pixels, pour une taille d'hexagone (rayon) donnée. */
export function centre(q, r, taille) {
  return { x: taille * Math.sqrt(3) * (q + r / 2), y: taille * 1.5 * r };
}

/** Case sous un point en pixels. */
export function depuisPixel(x, y, taille) {
  const q = ((Math.sqrt(3) / 3) * x - y / 3) / taille;
  const r = ((2 / 3) * y) / taille;
  return arrondir(q, r);
}

export function arrondir(qf, rf) {
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);
  const dq = Math.abs(q - qf);
  const dr = Math.abs(r - rf);
  const ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q: q + 0, r: r + 0 };
}

/** Les six coins d'un hexagone, pour le dessiner. */
export function coins(x, y, taille) {
  const liste = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    liste.push({ x: x + taille * Math.cos(angle), y: y + taille * Math.sin(angle) });
  }
  return liste;
}
