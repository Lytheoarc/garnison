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
 * options.remise : mètres offerts sur ce que le terrain difficile et l'escalade coûtent en plus.
 * options.surcouts : Map clé → mètres en plus pour entrer sur la case (chausse-trappes).
 * Rend une Map clé → { q, r, cout, tests, precedent, pas }.
 */
export function chemins(carte, regles, depart, budget, options = {}) {
  const { bloquees = new Set(), arretSeulement = new Set(), interdites = new Set(), grimpeur = false, leger = false, sauteur = false, surcouts = null, remise = 0 } = options;
  const origine = cle(depart.q, depart.r);
  const resultat = new Map([[origine, { q: depart.q, r: depart.r, cout: 0, tests: 0, precedent: null, pas: null, remise }]]);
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
      // Bouc des montagnes : les premiers mètres de trop du terrain difficile sont offerts.
      const offert = Math.min(courant.remise, Math.max(0, p.cout - 1));
      const cout = courant.cout + p.cout - offert + (surcouts?.get(k) ?? 0);
      if (cout > budget) continue;
      const test = p.test === 'escalade' && grimpeur ? null : p.test;
      const tests = courant.tests + (test ? 1 : 0);
      const existant = resultat.get(k);
      if (existant && (existant.cout < cout || (existant.cout === cout && existant.tests <= tests))) continue;
      const noeud = { q: v.q, r: v.r, cout, tests, precedent: kc, pas: { ...p, test }, remise: courant.remise - offert };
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
 * Génère une carte de combat (diversité des cartes, 9 décembre). Paramètres : largeur et hauteur
 * (ou cote), deploiement (« face » ou « defense » : le groupe au centre, l'ennemi par deux bords),
 * distance entre les camps, tour, batiments [min, max], arbres, rochers, murets, bloquantesMax, et
 * elements, posés dans l'ordre : riviere, foret, bosquets, flaques, falaises, enceinte, rangees,
 * aqueduc, rue (voir data/generation-cartes.json). Rend { carte, bandes } ; en défense,
 * bandes.ennemis2 est le second bord d'où arrive l'ennemi.
 */
export function genererCarte(tirage, parametres, regles) {
  const { cote = 24, tour = false, batiments = [1, 2], arbres = 0.05, rochers = 0.03, murets = 2, elements = [], deploiement = 'face', bloquantesMax = 0.3 } = parametres;
  const L = parametres.largeur ?? cote;
  const H = parametres.hauteur ?? cote;
  const carte = { largeur: L, hauteur: H, types: new Array(L * H).fill('sol'), h: new Array(L * H).fill(0), acces: {} };
  const D = parametres.distance ?? regles.deploiement.distanceEntreCamps;
  const P = regles.deploiement.profondeur;
  let bandes;
  if (deploiement === 'defense') {
    const m0 = Math.floor((H - P) / 2);
    bandes = { joueurs: [m0, m0 + P - 1], ennemis: [0, P - 1], ennemis2: [H - P, H - 1] };
  } else {
    const e0 = Math.max(0, Math.floor((H - (2 * P + D - 2)) / 2));
    const p0 = Math.min(H - P, e0 + P - 1 + D);
    bandes = { ennemis: [e0, e0 + P - 1], joueurs: [p0, p0 + P - 1] };
  }
  const zones = [bandes.ennemis, bandes.joueurs, bandes.ennemis2].filter(Boolean);
  const protegee = (l) => zones.some(([a, b]) => l >= a - 1 && l <= b + 1);
  // Les lignes du milieu, où se posent les éléments du lieu.
  const haut = deploiement === 'defense' ? P + 1 : bandes.ennemis[1] + 2;
  const bas = deploiement === 'defense' ? H - P - 2 : bandes.joueurs[0] - 2;
  const idx = (c, l) => l * L + c;
  const dedans = (c, l) => c >= 0 && l >= 0 && c < L && l < H;
  const libre = (c, l) => dedans(c, l) && carte.types[idx(c, l)] === 'sol' && carte.h[idx(c, l)] === 0 && !protegee(l);
  const poser = (c, l, type) => { if (dedans(c, l)) carte.types[idx(c, l)] = type; };
  const entre = (v) => (Array.isArray(v) ? tirage.entre(v[0], v[1]) : v);
  const ligneAuMilieu = (marge = 0) => tirage.entre(haut + marge, Math.max(haut + marge, bas - marge));
  const occupees = new Set();
  const occuper = (c, l) => { const a = versAxial(c, l); occupees.add(cle(a.q, a.r)); };
  // Les cases à `r` pas ou moins d'un centre, en colonnes et lignes.
  const autour = (c, l, r) => {
    const a = versAxial(c, l);
    const res = [];
    for (let dq = -r; dq <= r; dq++) {
      for (let dr = Math.max(-r, -dq - r); dr <= Math.min(r, -dq + r); dr++) {
        const o = versDecale(a.q + dq, a.r + dr);
        if (dedans(o.colonne, o.ligne)) res.push([o.colonne, o.ligne]);
      }
    }
    return res;
  };

  const ELEMENTS = {
    // Une rivière d'un bord à l'autre, entre les camps, avec ses ponts et des roseaux sur les berges.
    riviere(e) {
      const large = entre(e.largeur ?? [2, 3]);
      const type = e.profonde ? 'eau-profonde' : 'eau';
      let centre = ligneAuMilieu(1);
      const lit = [];
      for (let c = 0; c < L; c++) {
        if (c > 0 && tirage.entre(1, 4) === 1) centre = Math.max(haut, Math.min(Math.max(haut, bas - large + 1), centre + tirage.choisir([-1, 1])));
        lit.push(centre);
        for (let l = centre; l < centre + large; l++) if (!protegee(l)) poser(c, l, type);
      }
      const lp = e.largeurPont ?? 3;
      for (let n = 0, ponts = entre(e.ponts ?? [1, 2]); n < ponts; n++) {
        const c0 = tirage.entre(1, Math.max(1, L - lp - 1));
        for (let c = c0; c < c0 + lp && c < L; c++) for (let l = lit[c]; l < lit[c] + large; l++) if (!protegee(l)) poser(c, l, 'pont');
      }
      for (let c = 0; c < L; c++) for (const l of [lit[c] - 1, lit[c] + large]) if (libre(c, l) && tirage.nombre() < (e.roseaux ?? 0.25)) poser(c, l, 'roseaux');
    },
    // Une forêt sur un côté de la carte, avec des clairières.
    foret(e) {
      const gauche = tirage.entre(0, 1) === 0;
      const limite = Math.floor(L * (e.part ?? 0.5));
      for (let l = 0; l < H; l++) {
        const bord = limite + tirage.entre(-1, 1);
        for (let c = 0; c < L; c++) {
          const dedansForet = gauche ? c < bord : c >= L - bord;
          if (dedansForet && libre(c, l) && tirage.nombre() < (e.densite ?? 0.5)) poser(c, l, e.type ?? 'arbre');
        }
      }
    },
    // Des bosquets, ou des blocs de pierre, semés au milieu.
    bosquets(e) {
      for (let n = 0, total = entre(e.nombre ?? [3, 5]); n < total; n++) {
        const c0 = tirage.entre(1, L - 2);
        const l0 = ligneAuMilieu();
        for (const [c, l] of autour(c0, l0, entre(e.rayon ?? [1, 2]))) if (libre(c, l) && tirage.nombre() < (e.densite ?? 0.6)) poser(c, l, e.type ?? 'arbre');
      }
    },
    // Des flaques (eau peu profonde, glace, sel) sur une part du milieu.
    flaques(e) {
      const cible = Math.floor((e.part ?? 0.2) * L * Math.max(1, bas - haut + 1));
      let posees = 0;
      for (let essai = 0; posees < cible && essai < 300; essai++) {
        for (const [c, l] of autour(tirage.entre(0, L - 1), ligneAuMilieu(), entre(e.rayon ?? [1, 2]))) {
          if (libre(c, l)) {
            poser(c, l, e.type ?? 'eau');
            posees++;
          }
        }
      }
    },
    // Deux falaises ne laissent qu'un passage au milieu.
    falaises(e) {
      const bord = Math.max(2, Math.floor((L - (e.passage ?? 8)) / 2));
      for (let l = haut; l <= bas; l++) {
        if (protegee(l)) continue;
        const g = bord + tirage.entre(-1, 1);
        const d = L - bord + tirage.entre(-1, 1);
        for (let c = 0; c < L; c++) if (c < g || c >= d) poser(c, l, e.type ?? 'mur');
      }
    },
    // Une enceinte (palissade, murs ou murets) autour d'un camp ou du centre, percée de portes.
    enceinte(e) {
      const zone = e.autour === 'joueurs' ? bandes.joueurs : e.autour === 'ennemis' ? bandes.ennemis : [Math.floor(H / 2) - 2, Math.floor(H / 2) + 2];
      const marge = e.marge ?? 2;
      const l0 = Math.max(0, zone[0] - marge);
      const l1 = Math.min(H - 1, zone[1] + marge);
      const large = Math.min(L - 4, Math.max(8, Math.floor(L * (e.largeur ?? 0.6))));
      const c0 = Math.floor((L - large) / 2);
      const c1 = c0 + large - 1;
      for (let l = l0; l <= l1; l++) {
        for (let c = c0; c <= c1; c++) {
          if (l !== l0 && l !== l1 && c !== c0 && c !== c1) continue;
          if ((l === 0 || l === H - 1) && l !== zone[0] - marge && l !== zone[1] + marge) continue;
          poser(c, l, e.type ?? 'palissade');
          occuper(c, l);
        }
      }
      // Les portes, sur les côtés qui donnent sur le reste de la carte.
      const cotes = [l0, l1].filter((l) => l > 0 && l < H - 1);
      for (let n = 0, portes = e.portes ?? 2; n < portes && cotes.length; n++) {
        const l = cotes[n % cotes.length];
        const c = tirage.entre(c0 + 2, Math.max(c0 + 2, c1 - 3));
        for (let k = 0; k < (e.largeurPorte ?? 2); k++) poser(c + k, l, 'sol');
      }
    },
    // Des rangées parallèles : tombes, vignes, enclos.
    rangees(e) {
      const lignes = [];
      for (let l = haut + 1; l <= bas - 1; l += 2) if (!protegee(l)) lignes.push(l);
      for (let n = 0, total = entre(e.nombre ?? [4, 6]); n < total && lignes.length; n++) {
        const l = lignes.splice(tirage.entre(0, lignes.length - 1), 1)[0];
        let c = tirage.entre(1, 4);
        while (c < L - 2) {
          for (let i = 0, long = entre(e.longueur ?? [3, 5]); i < long && c < L - 1; i++, c++) if (libre(c, l)) poser(c, l, e.type ?? 'muret');
          c += entre(e.ecart ?? [2, 3]);
        }
      }
    },
    // Un aqueduc : une ligne d'arches qu'on parcourt par le dessus, une échelle à chaque bout.
    aqueduc(e) {
      const l = ligneAuMilieu(1);
      const c0 = tirage.entre(1, 3);
      const c1 = L - 1 - tirage.entre(1, 3);
      for (let c = c0; c <= c1; c++) {
        carte.h[idx(c, l)] = e.hauteur ?? regles.etage;
        occuper(c, l);
      }
      for (let c = c0 + 3; c < c1 - 2; c += tirage.entre(4, 6)) carte.h[idx(c, l)] = 0;
      for (const c of [c0, c1]) {
        const a = versAxial(c, l);
        carte.acces[cle(a.q, a.r)] = 'echelle';
      }
    },
    // Une rue d'un camp à l'autre ; les maisons s'alignent ensuite le long.
    rue(e) {
      const c0 = Math.floor(L / 2) + tirage.entre(-3, 3);
      for (let l = 0; l < H; l++) {
        for (let k = 0; k < (e.largeur ?? 2); k++) {
          const c = c0 + k;
          if (dedans(c, l) && carte.types[idx(c, l)] === 'sol' && carte.h[idx(c, l)] === 0) poser(c, l, 'chemin');
        }
      }
    },
  };
  for (const e of elements) {
    const [nom, reglage] = Object.entries(e)[0];
    ELEMENTS[nom]?.(reglage === true ? {} : reglage);
  }

  // La tour en ruine : un étage, une échelle tournée vers les joueurs.
  if (tour) {
    const centre = versAxial(Math.floor(L / 2) + tirage.entre(-4, 4), Math.floor((haut + bas) / 2));
    const bloc = [centre, ...voisins(centre.q, centre.r)];
    for (const c of bloc) {
      const o = versDecale(c.q, c.r);
      if (!dedans(o.colonne, o.ligne)) continue;
      carte.types[idx(o.colonne, o.ligne)] = 'sol';
      carte.h[idx(o.colonne, o.ligne)] = regles.etage;
      occupees.add(cle(c.q, c.r));
    }
    const echelle = bloc.slice(1).reduce((a, b) => (b.r > a.r || (b.r === a.r && b.q < a.q) ? b : a));
    carte.acces[cle(echelle.q, echelle.r)] = 'echelle';
  }

  // Maisons en ruine : murs autour, gravats dedans, deux brèches.
  const nbMaisons = entre(batiments);
  const grandes = Boolean(parametres.grandesMaisons);
  for (let n = 0, essais = 0; n < nbMaisons && essais < 80; essais++) {
    const largeur = grandes ? tirage.entre(5, 7) : tirage.entre(4, 5);
    const hauteur = grandes ? 4 : 3;
    const c0 = tirage.entre(1, Math.max(1, L - largeur - 1));
    const l0 = tirage.entre(haut, Math.max(haut, bas - hauteur + 1));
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
        occuper(c, l);
        if (auBord && !coin) bord.push([c, l]);
      }
    }
    for (let b = 0; b < 2 && bord.length; b++) {
      const [c, l] = bord.splice(tirage.entre(0, bord.length - 1), 1)[0];
      poser(c, l, 'ruine');
    }
    n++;
  }

  // Murets : segments de 3 cases dans une direction au hasard.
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

  // Arbres et rochers semés au hasard.
  for (let l = 0; l < H; l++) {
    for (let c = 0; c < L; c++) {
      if (!libre(c, l)) continue;
      const x = tirage.nombre();
      if (x < arbres) poser(c, l, 'arbre');
      else if (x < arbres + rochers) poser(c, l, 'rocher');
    }
  }

  // Une part limitée de cases infranchissables (30 % d'ordinaire).
  const bloquantes = () => carte.types.map((t, i) => (regles.cases[t].cout == null ? i : -1)).filter((i) => i >= 0);
  let liste = bloquantes();
  while (liste.length > bloquantesMax * L * H) {
    const i = liste[tirage.entre(0, liste.length - 1)];
    carte.types[i] = ouvrir(carte.types[i]);
    liste = bloquantes();
  }

  // Un chemin praticable relie toujours le groupe à chaque bord d'où vient l'ennemi.
  for (const cible of [bandes.ennemis, bandes.ennemis2].filter(Boolean)) {
    if (relie(carte, regles, { joueurs: bandes.joueurs, ennemis: cible })) continue;
    const c = Math.floor(L / 2);
    const [a, b] = cible[0] < bandes.joueurs[0] ? [cible[1], bandes.joueurs[0]] : [bandes.joueurs[1], cible[0]];
    for (let l = a; l <= b; l++) {
      const t = carte.types[idx(c, l)];
      if (regles.cases[t].cout == null) poser(c, l, ouvrir(t));
      carte.h[idx(c, l)] = 0;
    }
  }
  return { carte, bandes };
}

/** Ce que devient une case bloquante qu'on ouvre : brèche, gué, porte. */
function ouvrir(type) {
  return { mur: 'ruine', 'eau-profonde': 'eau', palissade: 'sol' }[type] ?? 'sol';
}

/** Les deux bandes de déploiement sont-elles reliées par des cases franchissables ? */
export function relie(carte, regles, bandes) {
  const dessus = bandes.ennemis[0] < bandes.joueurs[0];
  const depart = versAxial(Math.floor(carte.largeur / 2), dessus ? bandes.joueurs[0] : bandes.joueurs[1]);
  const vus = new Set([cle(depart.q, depart.r)]);
  const file = [depart];
  while (file.length) {
    const c = file.shift();
    const l = versDecale(c.q, c.r).ligne;
    if (dessus ? l <= bandes.ennemis[1] : l >= bandes.ennemis[0]) return true;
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
