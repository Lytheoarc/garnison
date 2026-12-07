// Carte de combat (étape 4) : cases typées avec une hauteur, génération des cartes de mission,
// coûts de déplacement, ligne de vue et couvert. 1 case = 1 mètre ; un étage vaut 3 m.
// La carte se range dans l'état de partie sous forme de tableaux, ligne par ligne.

import { cle, versAxial, versDecale, voisins, ligne, dansLaCarte } from './hex.js';

/** Types de cases lisibles par le moteur, tirés de data/generation-cartes.json. */
export function normaliserTypes(cases) {
  const types = {};
  for (const [id, c] of Object.entries(cases)) {
    let cout = 1;
    if (c.passage === 'bloqué' || c.passage === 'par une porte') cout = null;
    else if (c.passage === 'coûte 2 m') cout = 2;
    types[id] = {
      nom: c.nom,
      cout,
      couvert: c.couvert === 'total' ? 2 : c.couvert === 'léger' ? 1 : 0,
      bloqueVue: Boolean(c.bloqueVue),
      texteCouvert: c.couvert,
      textePassage: c.passage,
    };
  }
  return types;
}

const indexDe = (carte, q, r) => {
  const o = versDecale(q, r);
  return o.ligne * carte.largeur + o.colonne;
};

/**
 * Type d'une case. Une carte peut porter ce que les capacités posent en combat : `surcharges`
 * (Map clé → type : palissade, muret) et `brouillard` (Set de clés, qui cache la vue).
 */
export function typeCase(carte, q, r) {
  if (!dansLaCarte(carte, q, r)) return null;
  return carte.surcharges?.get(cle(q, r)) ?? carte.types[indexDe(carte, q, r)];
}

const TERRAIN_LEGER = new Set(['arbre', 'ruine', 'muret']);

export function hauteurCase(carte, q, r) {
  return dansLaCarte(carte, q, r) ? carte.h[indexDe(carte, q, r)] : 0;
}

export function aUneEchelle(carte, q, r) {
  return carte.acces[cle(q, r)] === 'echelle';
}

export function estBordure(carte, q, r) {
  const o = versDecale(q, r);
  return o.ligne === 0 || o.colonne === 0 || o.ligne === carte.hauteur - 1 || o.colonne === carte.largeur - 1;
}

/**
 * Coût pour passer d'une case à sa voisine : { cout, test, hauteur } ou null si c'est impossible.
 * Monter coûte la hauteur en mètres ; sans échelle, il faut un test d'Initiative (escalade).
 * Descendre sans échelle, c'est sauter : test d'Initiative, et une chute si on le rate.
 */
export function pas(carte, regles, de, vers) {
  const type = typeCase(carte, vers.q, vers.r);
  if (!type) return null;
  const t = regles.cases[type];
  if (t.cout == null) return null;
  const dh = hauteurCase(carte, vers.q, vers.r) - hauteurCase(carte, de.q, de.r);
  if (dh === 0) return { cout: t.cout, test: null, hauteur: 0 };
  const echelle = aUneEchelle(carte, vers.q, vers.r) || aUneEchelle(carte, de.q, de.r);
  if (dh > 0) return { cout: Math.max(t.cout, dh), test: echelle ? null : 'escalade', hauteur: dh };
  if (echelle) return { cout: Math.max(t.cout, -dh), test: null, hauteur: dh };
  return { cout: t.cout, test: 'saut', hauteur: dh };
}

/** File de priorité pour des coûts entiers : un seau par valeur. */
class FileParCout {
  constructor() { this.seaux = []; this.min = 0; this.taille = 0; }
  ajouter(priorite, x) {
    (this.seaux[priorite] ??= []).push(x);
    this.taille++;
    if (priorite < this.min) this.min = priorite;
  }
  retirer() {
    while (!this.seaux[this.min]?.length) this.min++;
    this.taille--;
    return this.seaux[this.min].pop();
  }
}

/**
 * Plus courts chemins depuis `depart` dans la limite de `budget` mètres.
 * options.bloquees : cases occupées, infranchissables.
 * options.arretSeulement : cases où l'on peut entrer pour s'arrêter, sans repartir.
 * options.interdites : cases où l'on ne peut pas entrer du tout.
 * options.grimpeur : l'escalade ne demande pas de test.
 * options.leger : arbres, ruines et murets ne coûtent que 1 m ; options.sauteur : chaque pas coûte 1 m, sans test.
 * options.surcouts : Map clé → mètres en plus pour entrer sur la case (chausse-trappes).
 * Rend une Map clé → { q, r, cout, tests, precedent, pas }.
 */
export function chemins(carte, regles, depart, budget, options = {}) {
  const { bloquees = new Set(), arretSeulement = new Set(), interdites = new Set(), grimpeur = false, leger = false, sauteur = false, surcouts = null } = options;
  const origine = cle(depart.q, depart.r);
  const resultat = new Map([[origine, { q: depart.q, r: depart.r, cout: 0, tests: 0, precedent: null, pas: null }]]);
  const file = new FileParCout();
  file.ajouter(0, resultat.get(origine));
  while (file.taille) {
    const courant = file.retirer();
    const kc = cle(courant.q, courant.r);
    if (resultat.get(kc) !== courant) continue;
    if (kc !== origine && arretSeulement.has(kc)) continue;
    for (const v of voisins(courant.q, courant.r)) {
      const k = cle(v.q, v.r);
      if (bloquees.has(k) || interdites.has(k)) continue;
      let p = pas(carte, regles, courant, v);
      if (!p) continue;
      // Saut du loup : chaque pas coûte 1 m, hauteur et obstacles bas compris, sans test.
      if (sauteur) p = { cout: 1, test: null, hauteur: p.hauteur };
      // Coureur des bois : arbres, ruines et murets ne coûtent que 1 m.
      else if (leger && p.hauteur === 0 && TERRAIN_LEGER.has(typeCase(carte, v.q, v.r))) p = { ...p, cout: 1 };
      const cout = courant.cout + p.cout + (surcouts?.get(k) ?? 0);
      if (cout > budget) continue;
      const test = p.test === 'escalade' && grimpeur ? null : p.test;
      const tests = courant.tests + (test ? 1 : 0);
      const existant = resultat.get(k);
      if (existant && (existant.cout < cout || (existant.cout === cout && existant.tests <= tests))) continue;
      const noeud = { q: v.q, r: v.r, cout, tests, precedent: kc, pas: { ...p, test } };
      resultat.set(k, noeud);
      file.ajouter(cout * 8 + Math.min(tests, 7), noeud);
    }
  }
  return resultat;
}

/** Étapes d'un chemin calculé par `chemins`, du premier pas jusqu'à la case visée. */
export function etapesVers(resultat, k) {
  const etapes = [];
  let n = resultat.get(k);
  while (n && n.precedent) {
    etapes.unshift(n);
    n = resultat.get(n.precedent);
  }
  return etapes;
}

/**
 * Distance de marche approximative de chaque case aux `sources` (plusieurs départs à la fois).
 * Les combattants ne bloquent pas ; un passage qui demande un test compte 2 m de plus.
 */
export function champ(carte, regles, sources) {
  const dist = new Map();
  const file = new FileParCout();
  for (const s of sources) {
    const k = cle(s.q, s.r);
    if (dist.has(k)) continue;
    dist.set(k, 0);
    file.ajouter(0, { q: s.q, r: s.r, cout: 0 });
  }
  while (file.taille) {
    const c = file.retirer();
    if (dist.get(cle(c.q, c.r)) !== c.cout) continue;
    for (const v of voisins(c.q, c.r)) {
      const tv = typeCase(carte, v.q, v.r);
      if (!tv || regles.cases[tv].cout == null) continue;
      const p = pas(carte, regles, v, c);
      if (!p) continue;
      const cout = c.cout + p.cout + (p.test ? 2 : 0);
      const k = cle(v.q, v.r);
      if (dist.has(k) && dist.get(k) <= cout) continue;
      dist.set(k, cout);
      file.ajouter(cout, { q: v.q, r: v.r, cout });
    }
  }
  return dist;
}

/**
 * Ligne de vue de centre à centre. Les murs et les étages bloquent la vue jusqu'à leur sommet ;
 * les obstacles bas (rochers, murets, arbres, ruines) ne la bloquent pas, ils donnent un couvert.
 */
export function voit(carte, regles, a, b) {
  const yeux = regles.hauteurDesYeux;
  const za = hauteurCase(carte, a.q, a.r) + yeux;
  const zb = hauteurCase(carte, b.q, b.r) + yeux;
  const cases = ligne(a, b);
  const n = cases.length - 1;
  // Le brouillard cache tout ce qui est dedans ou derrière, sauf au contact.
  if (carte.brouillard?.size && n > 1 && cases.some((c) => carte.brouillard.has(cle(c.q, c.r)))) return false;
  for (let i = 1; i < n; i++) {
    const c = cases[i];
    const type = typeCase(carte, c.q, c.r);
    if (!type) return false;
    const z = za + ((zb - za) * i) / n;
    const h = hauteurCase(carte, c.q, c.r);
    if (h > 0 && z < h) return false;
    if (regles.cases[type].bloqueVue && z < h + regles.etage) return false;
  }
  return true;
}

/** La cible est-elle à couvert ? Sur une case qui couvre, ou derrière un obstacle bas collé à elle. */
export function aCouvert(carte, regles, tireur, cible) {
  if (carte.brouillard?.has(cle(cible.q, cible.r))) return true;
  const ici = typeCase(carte, cible.q, cible.r);
  if (ici && regles.cases[ici].couvert >= 1) return true;
  const cases = ligne(tireur, cible);
  if (cases.length < 3) return false;
  const devant = cases[cases.length - 2];
  const type = typeCase(carte, devant.q, devant.r);
  if (!type) return false;
  const t = regles.cases[type];
  const plusHaut = hauteurCase(carte, devant.q, devant.r) > hauteurCase(carte, cible.q, cible.r);
  return t.couvert >= 1 || plusHaut;
}

// ---------- Génération ----------

/**
 * Carte de mission tirée au hasard. `parametres` : cote, tour, batiments [min, max],
 * arbres et rochers (parts de cases), murets (nombre de segments).
 * Rend la carte et ses deux bandes de déploiement (lignes de la carte).
 */
export function genererCarte(tirage, parametres, regles) {
  const { cote, tour = false, batiments = [1, 2], arbres = 0.05, rochers = 0.03, murets = 2 } = parametres;
  const L = cote;
  const H = cote;
  const carte = { largeur: L, hauteur: H, types: new Array(L * H).fill('sol'), h: new Array(L * H).fill(0), acces: {} };
  const D = regles.deploiement.distanceEntreCamps;
  const P = regles.deploiement.profondeur;
  const e0 = Math.floor((H - (2 * P + D - 2)) / 2);
  const p0 = e0 + P - 1 + D;
  const bandes = { ennemis: [e0, e0 + P - 1], joueurs: [p0, p0 + P - 1] };
  const protegee = (l) => (l >= bandes.ennemis[0] - 1 && l <= bandes.ennemis[1] + 1) || (l >= bandes.joueurs[0] - 1 && l <= bandes.joueurs[1] + 1);
  const idx = (c, l) => l * L + c;
  const libre = (c, l) => c >= 0 && l >= 0 && c < L && l < H && carte.types[idx(c, l)] === 'sol' && carte.h[idx(c, l)] === 0 && !protegee(l);
  const poser = (c, l, type) => { carte.types[idx(c, l)] = type; };

  // 1. La tour en ruine : un étage, une échelle tournée vers les joueurs.
  const occupees = new Set();
  if (tour) {
    const centre = versAxial(Math.floor(L / 2) + tirage.entre(-4, 4), Math.floor((bandes.ennemis[1] + bandes.joueurs[0]) / 2));
    const bloc = [centre, ...voisins(centre.q, centre.r)];
    for (const c of bloc) {
      const o = versDecale(c.q, c.r);
      carte.h[idx(o.colonne, o.ligne)] = regles.etage;
      occupees.add(cle(c.q, c.r));
    }
    const echelle = bloc.slice(1).reduce((a, b) => (b.r > a.r || (b.r === a.r && b.q < a.q) ? b : a));
    carte.acces[cle(echelle.q, echelle.r)] = 'echelle';
  }

  // 2. Maisons en ruine : murs autour, gravats dedans, deux brèches.
  const nbMaisons = tirage.entre(batiments[0], batiments[1]);
  for (let n = 0, essais = 0; n < nbMaisons && essais < 60; essais++) {
    const largeur = tirage.entre(4, 5);
    const hauteur = 3;
    const c0 = tirage.entre(1, L - largeur - 1);
    const l0 = tirage.entre(bandes.ennemis[1] + 2, bandes.joueurs[0] - hauteur - 2);
    let place = true;
    for (let l = l0 - 1; l <= l0 + hauteur && place; l++) {
      for (let c = c0 - 1; c <= c0 + largeur && place; c++) {
        const a = versAxial(c, l);
        if (!libre(c, l) || occupees.has(cle(a.q, a.r)) || [...voisins(a.q, a.r)].some((v) => occupees.has(cle(v.q, v.r)))) place = false;
      }
    }
    if (!place) continue;
    const bord = [];
    for (let l = l0; l < l0 + hauteur; l++) {
      for (let c = c0; c < c0 + largeur; c++) {
        const auBord = l === l0 || l === l0 + hauteur - 1 || c === c0 || c === c0 + largeur - 1;
        const coin = (l === l0 || l === l0 + hauteur - 1) && (c === c0 || c === c0 + largeur - 1);
        poser(c, l, auBord ? 'mur' : 'ruine');
        const a = versAxial(c, l);
        occupees.add(cle(a.q, a.r));
        if (auBord && !coin) bord.push([c, l]);
      }
    }
    for (let b = 0; b < 2 && bord.length; b++) {
      const [c, l] = bord.splice(tirage.entre(0, bord.length - 1), 1)[0];
      poser(c, l, 'ruine');
    }
    n++;
  }

  // 3. Murets : segments de 3 cases dans une direction au hasard.
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  for (let n = 0, essais = 0; n < murets && essais < 40; essais++) {
    const c = tirage.entre(1, L - 2);
    const l = tirage.entre(1, H - 2);
    if (!libre(c, l)) continue;
    const [dq, dr] = tirage.choisir(DIRS);
    let a = versAxial(c, l);
    for (let i = 0; i < 3; i++) {
      const o = versDecale(a.q, a.r);
      if (libre(o.colonne, o.ligne)) poser(o.colonne, o.ligne, 'muret');
      a = { q: a.q + dq, r: a.r + dr };
    }
    n++;
  }

  // 4. Arbres et rochers semés au hasard.
  for (let l = 0; l < H; l++) {
    for (let c = 0; c < L; c++) {
      if (!libre(c, l)) continue;
      const x = tirage.nombre();
      if (x < arbres) poser(c, l, 'arbre');
      else if (x < arbres + rochers) poser(c, l, 'rocher');
    }
  }

  // 5. Au plus 30 % de cases infranchissables.
  const bloquantes = () => carte.types.map((t, i) => (regles.cases[t].cout == null ? i : -1)).filter((i) => i >= 0);
  let liste = bloquantes();
  while (liste.length > 0.3 * L * H) {
    const i = liste[tirage.entre(0, liste.length - 1)];
    carte.types[i] = carte.types[i] === 'mur' ? 'ruine' : 'sol';
    liste = bloquantes();
  }

  // 6. Un chemin praticable relie toujours les deux zones de déploiement.
  if (!relie(carte, regles, bandes)) {
    const c = Math.floor(L / 2);
    for (let l = bandes.ennemis[1]; l <= bandes.joueurs[0]; l++) {
      if (regles.cases[carte.types[idx(c, l)]].cout == null) poser(c, l, carte.types[idx(c, l)] === 'mur' ? 'ruine' : 'sol');
    }
  }
  return { carte, bandes };
}

/** Les deux bandes de déploiement sont-elles reliées par des cases franchissables ? */
export function relie(carte, regles, bandes) {
  const depart = versAxial(Math.floor(carte.largeur / 2), bandes.joueurs[0]);
  const vus = new Set([cle(depart.q, depart.r)]);
  const file = [depart];
  while (file.length) {
    const c = file.shift();
    if (versDecale(c.q, c.r).ligne <= bandes.ennemis[1]) return true;
    for (const v of voisins(c.q, c.r)) {
      const k = cle(v.q, v.r);
      const type = typeCase(carte, v.q, v.r);
      if (vus.has(k) || !type || regles.cases[type].cout == null) continue;
      vus.add(k);
      file.push(v);
    }
  }
  return false;
}

/**
 * Cases de déploiement : on remplit les lignes dans l'ordre donné (le front d'abord),
 * une case sur deux en partant du centre de la carte.
 */
export function positionsDeploiement(carte, regles, lignes, nombre) {
  const positions = [];
  const milieu = Math.floor(carte.largeur / 2);
  for (const l of lignes) {
    for (let i = 0; positions.length < nombre && i <= carte.largeur; i++) {
      const decalage = i % 2 === 0 ? i : -(i + 1);
      const c = milieu + decalage;
      if (c < 1 || c > carte.largeur - 2) continue;
      const a = versAxial(c, l);
      const type = typeCase(carte, a.q, a.r);
      if (type && regles.cases[type].cout != null && hauteurCase(carte, a.q, a.r) === 0) positions.push(a);
    }
    if (positions.length >= nombre) break;
  }
  return positions;
}
