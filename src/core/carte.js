// Carte de combat (étape 4) : cases typées avec une hauteur, coûts de déplacement, ligne de vue et
// couvert. 1 case = 1 mètre ; un étage vaut 3 m. Les cartes sortent de src/core/generation.js.
// La carte se range dans l'état de partie sous forme de tableaux, ligne par ligne.

import { cle, distance, versAxial, versDecale, voisins, ligne, dansLaCarte } from './hex.js';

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
 * Descendre sans échelle, c'est sauter : test d'Initiative, et une chute si on le rate. Une marche
 * (`regles.marche` : 1 m, un tas de gravats) se monte et se descend sans test.
 */
export function pas(carte, regles, de, vers) {
  const type = typeCase(carte, vers.q, vers.r);
  if (!type) return null;
  const t = regles.cases[type];
  if (t.cout == null) return null;
  const dh = hauteurCase(carte, vers.q, vers.r) - hauteurCase(carte, de.q, de.r);
  if (dh === 0) return { cout: t.cout, test: null, hauteur: 0 };
  const echelle = Math.abs(dh) <= (regles.marche ?? 0) || aUneEchelle(carte, vers.q, vers.r) || aUneEchelle(carte, de.q, de.r);
  if (dh > 0) return { cout: Math.max(t.cout, dh), test: echelle ? null : 'escalade', hauteur: dh };
  if (echelle) return { cout: Math.max(t.cout, -dh), test: null, hauteur: dh };
  return { cout: t.cout, test: 'saut', hauteur: dh };
}

/**
 * Deux cases voisines sont-elles au contact ? Au-delà d'un petit écart de hauteur (combat.json, contact),
 * les coups ne portent plus : il faut monter. Une échelle fait exception, on s'y bat d'un bout à l'autre.
 */
export function seTouchent(carte, regles, a, b) {
  if (distance(a, b) !== 1) return false;
  const { ecart, echelle } = regles.combat.contact;
  const dh = Math.abs(hauteurCase(carte, a.q, a.r) - hauteurCase(carte, b.q, b.r));
  return dh <= ecart || (dh <= echelle && (aUneEchelle(carte, a.q, a.r) || aUneEchelle(carte, b.q, b.r)));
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
 * options.mouvement : son mouvement ; une échelle d'un étage au plus n'en coûte jamais davantage.
 * options.remise : mètres offerts sur ce que le terrain difficile et l'escalade coûtent en plus.
 * options.surcouts : Map clé → mètres en plus pour entrer sur la case (chausse-trappes).
 * Rend une Map clé → { q, r, cout, tests, precedent, pas }.
 */
export function chemins(carte, regles, depart, budget, options = {}) {
  const { bloquees = new Set(), arretSeulement = new Set(), interdites = new Set(), grimpeur = false, leger = false, sauteur = false, surcouts = null, remise = 0, mouvement = Infinity } = options;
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
      // Les plus lents montent aussi une échelle : ils y passent tout leur mouvement.
      else if (!p.test && Math.abs(p.hauteur) > mouvement && Math.abs(p.hauteur) <= regles.etage) p = { ...p, cout: Math.max(regles.cases[typeCase(carte, v.q, v.r)].cout, mouvement) };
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
 * Les combattants ne bloquent pas ; un passage qui demande un test compte 2 m de plus. Une paroi plus
 * haute que `monteeMax`, ce qu'on parcourt en un tour, ne se grimpe pas : on en fait le tour, ou l'on prend
 * une échelle d'un étage, à la portée de tous. On n'arrive à une source que par une case au contact : être
 * au pied de son mur n'approche pas d'elle.
 */
export function champ(carte, regles, sources, monteeMax = Infinity) {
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
      if (c.cout === 0 && !seTouchent(carte, regles, v, c)) continue;
      const p = pas(carte, regles, v, c);
      if (!p || (p.hauteur > monteeMax && (p.test || p.hauteur > regles.etage))) continue;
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
