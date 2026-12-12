// Carte du monde et trajet (étape 11). La carte reprend les lieux de carte-du-monde.json, posés sur
// des cases hexagonales (une ville ou un lieu tient dans une case). Entre deux missions, le groupe
// choisit une des missions proposées, puis la route si le trajet est long, et avance case par case :
// chaque case cache une exploration, une découverte, un objet, un événement, un petit combat ou rien.
// Au bout, une rencontre d'arrivée, puis le combat de la mission. Le retour se fait seul.
//
// Tout ce qui dure pendant le trajet vit dans la campagne (campagne.voyage) : les combats en route
// créent leur propre état de combat et le trajet reprend ensuite. Les chiffres viennent de
// data/monde.json et data/rencontres.json.

import { graine as graineDe, Tirage } from './des.js';
import { refus, fermer } from './regles.js';
import { cle, distance, ligne, centre, depuisPixel, voisins } from './hex.js';
import { creerMission } from './mission.js';
import { partants } from './campagne.js';
import { meilleurAtout } from './atouts.js';
import { catalogue, affecter, liberer, sommeCode } from './ville.js';
import { lieuxFermes, menaceDuLieu, sommeNations } from './nations.js';
import { saisonDe, noter, compterBande } from './saisons.js';
import { rivalPourOffre } from './rivaux.js';
import { baseDe } from './ameliorations.js';
import { palierDuGroupe } from './niveaux.js';


function ouvrir(etat, d) {
  const { carte, regles, ...reste } = etat;
  const s = structuredClone(reste);
  s.carte = carte;
  s.regles = regles;
  return { s, t: new Tirage(etat.alea), ev: [], d, c: s.campagne };
}

// ---------- La carte du monde, fixe ----------

const MEMO = new WeakMap();

/** La carte du monde : { rayon, taille, cases (Map clé → { q, r, terrain }), lieux, ville }. */
export function carteDuMonde(d) {
  if (MEMO.has(d)) return MEMO.get(d);
  const cfg = d.monde.carte;
  // Une case vaut `lieuesParCase` lieues : deux centres voisins sont à √3 × taille.
  const taille = cfg.lieuesParCase / Math.sqrt(3);
  const lieux = d.carteDuMonde.lieux.map((l) => ({ ...l, ...depuisPixel(l.x, l.y, taille), terrain: cfg.terrainDesLieux[l.type] ?? cfg.terrainParDefaut }));
  const ville = { ...d.carteDuMonde.ville, q: 0, r: 0 };
  const t = new Tirage(graineDe(cfg.graine));
  const cases = new Map();
  const R = cfg.rayon;
  for (let q = -R; q <= R; q++) {
    for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) {
      let terrain = cfg.terrainParDefaut;
      if (distance({ q, r }, ville) > 2) {
        // Le lieu le plus proche donne le terrain, avec un peu de bruit pour des bords irréguliers.
        let meilleur = Infinity;
        for (const l of lieux) {
          const dd = distance({ q, r }, l) + (t.entre(0, 100) / 100) * cfg.bruit;
          if (dd < meilleur) {
            meilleur = dd;
            terrain = l.terrain;
          }
        }
      }
      cases.set(cle(q, r), { q, r, terrain });
    }
  }
  const res = { rayon: R, taille, cases, lieux, ville };
  MEMO.set(d, res);
  return res;
}

// ---------- Les missions proposées ----------

const typesDe = (d) => Object.keys(d.monde.types).filter((k) => !k.startsWith('_'));

/**
 * Une mission tirée pour un lieu et un type : de quoi créer son combat (voir mission.creerMission).
 * `options` (missions des événements) : budget (multiplicateur), bande, nom, expireDans, siExpire, rival.
 * Le palier (novice, intermédiaire, avancé) règle la menace et la récompense ; la menace monte un peu
 * à chaque saison écoulée.
 */
function missionGeneree(t, d, c, lieu, typeId, options = {}) {
  const type = d.monde.types[typeId];
  const palier = d.monde.paliers.liste.find((k) => k.id === options.palier) ?? d.monde.paliers.liste[0];
  const diff = d.monde.difficulte;
  const a = lieu.anneau;
  // La carte du lieu : ses réglages et ses éléments (rivière, forêt, enceinte…), ou ceux de la ville.
  // Souvent, on se bat dans un quartier en ruine du lieu plutôt qu'en plein champ.
  const Q = d.generationCartes.quartiers;
  const quartier = !options.carte && !options.speciale && t.nombre() < Q.part ? t.choisir(Q.liste.flatMap((k) => Array(k.poids).fill(k))) : null;
  const { nom: _n, element: _e, ...gen } = options.carte ?? quartier?.carte ?? d.generationCartes.lieux[lieu.type] ?? {};
  // Plus loin, mieux payé.
  const prime = 1 + (d.monde.paliers.primeParAnneau ?? 0) * (a - 1);
  const total = t.entre(...palier.ressources) * prime;
  const poids = type.ressources ?? {};
  const somme = Object.values(poids).reduce((s, v) => s + v, 0) || 1;
  const ressources = {};
  for (const [k, v] of Object.entries(poids)) {
    const n = Math.round((total * v) / somme / 50) * 50;
    if (n) ressources[k] = n;
  }
  c.prochaineOffre = (c.prochaineOffre ?? 0) + 1;
  const saisons = saisonDe(d, c.numero + 1).index;
  // Règle spéciale (selon la saison) et objectif secondaire (selon le type), décision du 8 décembre.
  const rs = d.monde.reglesSpeciales;
  const possibles = rs.liste.filter((k) => k.saisons.includes(saisonDe(d, c.numero + 1).id));
  // Une mission d'événement peut imposer sa règle (le raid de nuit des Marais-Lents).
  const regle = options.regle ? rs.liste.find((k) => k.id === options.regle) ?? null
    : possibles.length && t.entre(1, 100) <= rs.chance ? t.choisir(possibles.flatMap((k) => Array(k.poids ?? 1).fill(k))) : null;
  const os = d.monde.objectifsSecondaires;
  const objectifs = os.liste.filter((k) => k.types.includes(typeId));
  const objectifSecondaire = objectifs.length && t.entre(1, 100) <= os.chance ? t.choisir(objectifs) : null;
  // Les chemins piégés d'une nation hostile rendent ses lieux plus dangereux.
  const budget = diff.budgetDeBase * palier.menace * (options.budget ?? 1) * (1 + (diff.parSaisonPassee ?? 0) * saisons) * menaceDuLieu(d, c, lieu.id);
  // Un ennemi juré de cette faction peut mener la bande ; laisser passer sa mission le fait monter en grade.
  const bande = options.bande ?? type.bande;
  const rival = options.rival ?? (options.speciale ? null : rivalPourOffre(t, d, c, bande)?.id ?? null);
  const siExpire = [...(options.siExpire ?? []), ...(rival ? [{ rivalMonte: rival }] : [])];
  return {
    id: `o${c.prochaineOffre}`, lieuId: lieu.id, typeId, palier: palier.id, anneau: a, distance: distance({ q: 0, r: 0 }, lieu), terrain: lieu.terrain,
    expire: c.numero + (options.expireDans ?? d.monde.offres.expireApres),
    nom: `${options.nom ?? type.nom} · ${lieu.nom}`, lieu: lieu.nom, quartier: quartier?.nom ?? null, objectif: `${type.objectif}`,
    difficulte: d.monde.paliers.liste.indexOf(palier) + 1, effectifConseille: 4, speciale: Boolean(options.speciale), siExpire: siExpire.length ? siExpire : null, pieux: Boolean(options.pieux),
    regle: regle ? { ...regle } : null, objectifSecondaire: objectifSecondaire ? { ...objectifSecondaire } : null,
    xpObjectif: palier.xp,
    ennemis: { bande, rival, renfort: palier.renfort, budget: Math.round(budget), reference: diff.reference, valeurChampion: diff.valeurChampion, valeurSuivant: diff.valeurSuivant },
    carte: { ...gen, deploiement: type.but?.type === 'tenir' ? 'defense' : gen.deploiement ?? 'face' },
    but: type.but ? { ...type.but, texte: type.objectif } : null,
    recompense: { ecus: Math.round(palier.ecus * (type.ecus ?? 1) * prime), butinParEnnemi: 'D6', ressources },
  };
}

/** Le dernier anneau connu du groupe : selon le niveau de la ville ; la Tour de guet fait voir plus loin. */
export function anneauVisible(d, c) {
  const dernier = Math.max(...d.carteDuMonde.anneaux.map((a) => a.anneau));
  return Math.min(dernier, (d.monde.offres.anneauMaxParNiveau[c.ville?.niveau ?? 'camp'] ?? 1) + sommeCode(d, c.ville, 'guet'));
}

/**
 * Complète les missions proposées, sans doublon de lieu : une par palier de quête, plus celles des
 * bâtiments, au palier du groupe. Les offres trop anciennes disparaissent.
 */
export function completerOffres(t, d, c) {
  const cfg = d.monde.offres;
  c.offres = (c.offres ?? []).filter((o) => o.expire > c.numero);
  const monde = carteDuMonde(d);
  const max = anneauVisible(d, c);
  const pris = new Set(c.offres.map((o) => o.lieuId));
  // Le Relais des éclaireurs : une mission de plus. Une nation hostile ferme les routes de ses lieux.
  const fermes = lieuxFermes(d, c);
  const voulus = d.monde.paliers.liste.flatMap((k) => Array(cfg.parPalier).fill(k));
  const duGroupe = d.monde.paliers.liste.find((k) => k.id === palierDuGroupe(d, partants(c)).id);
  for (let i = sommeCode(d, c.ville, 'missions'); i > 0; i--) voulus.push(duGroupe);
  const restent = c.offres.filter((o) => !o.speciale).map((o) => o.palier);
  for (const palier of voulus) {
    const deja = restent.indexOf(palier.id);
    if (deja >= 0) {
      restent.splice(deja, 1);
      continue;
    }
    // L'anneau de la quête, dans la limite de ce que la ville connaît ; à défaut, le lieu libre le plus proche.
    const anneau = t.entre(Math.min(palier.anneaux[0], max), Math.min(palier.anneaux[1], max));
    const libres = monde.lieux.filter((l) => l.anneau <= max && !pris.has(l.id) && !fermes.has(l.id));
    const lieux = libres.filter((l) => l.anneau === anneau);
    if (!libres.length) break;
    const lieu = t.choisir(lieux.length ? lieux : libres);
    pris.add(lieu.id);
    c.offres.push(missionGeneree(t, d, c, lieu, t.choisir(typesDe(d)), { palier: palier.id }));
  }
  const rang = (o) => (o.speciale ? -1 : d.monde.paliers.liste.findIndex((k) => k.id === o.palier));
  c.offres.sort((p, q) => rang(p) - rang(q));
}

/**
 * La carte d'une défense de la ville, tirée de ce qui est bâti : des maisons selon le nombre de
 * bâtiments, une rue, la palissade (couvert léger pour les défenseurs) et la tour de guet (un étage
 * d'où tirer) si elles sont debout ; le groupe au centre, l'ennemi par deux bords.
 */
function carteDeLaVille(d, c) {
  const b = c.ville?.batiments ?? {};
  const debout = (id) => (b[id] ?? 0) > 0 && !c.ville?.endommages?.[id];
  const n = Object.keys(b).filter(debout).length;
  const { maisons, rue, enceinte, murailles, ...base } = d.generationCartes.lieux.ville ?? {};
  // Plus la ville a de bâtiments debout, plus sa carte a de maisons ; la Palissade l'entoure d'une enceinte.
  const plus = Math.floor(n / maisons.parBatiments);
  return {
    ...base, deploiement: 'defense', tour: debout('tour-de-guet'),
    batiments: [Math.min(maisons.max[0], maisons.depart[0] + plus), Math.min(maisons.max[1], maisons.depart[1] + plus)],
    // Les Murailles de pierre remplacent la palissade : des murs qu'on ne passe que par les portes.
    elements: [{ rue }, ...(debout('murailles') && murailles ? [{ enceinte: murailles }] : debout('palissade') ? [{ enceinte }] : [])],
  };
}

/** Une mission venue d'un événement (défense de la ville, chasse) : en plus des missions ordinaires. */
export function offreSpeciale(t, d, c, spec) {
  const monde = carteDuMonde(d);
  const max = d.monde.offres.anneauMaxParNiveau[c.ville?.niveau ?? 'camp'] ?? 1;
  let lieu;
  if (spec.lieu === 'ville') {
    lieu = { ...monde.ville, type: d.monde.defense.carte, terrain: d.monde.carte.terrainParDefaut, anneau: max };
    // La Tour de guet annonce l'attaque : une mission de plus pour s'y préparer.
    spec = { ...spec, carte: carteDeLaVille(d, c), pieux: sommeCode(d, c.ville, 'pieux') > 0, expireDans: (spec.expireDans ?? 1) + sommeCode(d, c.ville, 'annonce') };
  }
  else {
    const pris = new Set((c.offres ?? []).map((o) => o.lieuId));
    const proches = monde.lieux.filter((l) => l.anneau === 1 && !pris.has(l.id));
    if (!proches.length) return null;
    lieu = t.choisir(proches);
  }
  // Une mission d'événement se règle sur le groupe.
  const o = missionGeneree(t, d, c, lieu, spec.type, { palier: palierDuGroupe(d, partants(c)).id, ...spec, speciale: true });
  (c.offres ??= []).push(o);
  return o;
}

// ---------- Le trajet ----------

/** Une ligne allongée d'une case par un léger détour (l'hiver). */
function lignePlusLongue(a, b) {
  const base = ligne(a, b);
  if (base.length < 3) return base;
  const m = base[Math.floor(base.length / 2)];
  const n = voisins(m.q, m.r).find((v) => distance(a, v) + distance(v, b) === distance(a, b) + 1);
  return n ? [...ligne(a, n), ...ligne(n, b).slice(1)] : base;
}

/** Le chemin de la ville au lieu, tout droit ou par un point de passage décalé sur le côté ; l'hiver, une case de plus. */
function chemin(monde, lieu, ecart, enPlus = 0) {
  const a = monde.ville;
  const b = { q: lieu.q, r: lieu.r };
  if (!distance(a, b)) return [{ q: a.q, r: a.r }];
  const premier = enPlus ? lignePlusLongue : ligne;
  if (!ecart) return premier(a, b);
  const pa = centre(a.q, a.r, 1);
  const pb = centre(b.q, b.r, 1);
  const w = depuisPixel((pa.x + pb.x) / 2 - (pb.y - pa.y) * ecart, (pa.y + pb.y) / 2 + (pb.x - pa.x) * ecart, 1);
  return [...premier(a, w), ...ligne(w, b).slice(1)];
}

function tirerPondere(t, poids) {
  const entrees = Object.entries(poids).filter(([k]) => !k.startsWith('_'));
  let n = t.entre(1, entrees.reduce((s, [, v]) => s + v, 0));
  for (const [k, v] of entrees) {
    n -= v;
    if (n <= 0) return k;
  }
  return entrees[0][0];
}

/** Ce que cache chaque case d'une route : tiré au départ, découvert en avançant. */
function preparerRoute(x, cases, dist) {
  const { t, d } = x;
  const cfg = d.monde.trajet;
  const monde = carteDuMonde(d);
  const route = cases.map((h) => ({ q: h.q, r: h.r, terrain: monde.cases.get(cle(h.q, h.r))?.terrain ?? 'plaine', genre: null, faite: false, texte: null }));
  const milieu = route.slice(1, -1);
  const tires = dist <= cfg.petiteMissionJusqua ? t.entre(cfg.combatsPetiteMission[0], cfg.combatsPetiteMission[1]) : Math.max(1, Math.round(milieu.length / cfg.casesParCombat));
  // Les guides d'une nation amie (Marais-Lents) évitent un combat en route.
  const combats = Math.max(0, Math.min(milieu.length, tires + sommeNations(d, x.c, 'combatsEnRoute')));
  const ordre = milieu.map((_, i) => i);
  for (let i = ordre.length - 1; i > 0; i--) {
    const j = t.entre(0, i);
    [ordre[i], ordre[j]] = [ordre[j], ordre[i]];
  }
  for (const i of ordre.slice(0, combats)) milieu[i].genre = 'combat';
  const vide = t.entre(cfg.videMin, cfg.videMax);
  for (const k of milieu.filter((m) => !m.genre)) k.genre = t.entre(1, 100) <= vide ? 'vide' : tirerPondere(t, cfg.poids);
  route[0].genre = 'depart';
  route[0].faite = true;
  route.at(-1).genre = 'arrivee';
  return { cases: route, longueur: route.length - 1, combats, vide };
}

/** Le groupe en route : les partants, sans ceux qui sont tombés pendant ce trajet. */
const enRoute = (c) => partants(c);

// ---------- Les rencontres ----------

function nomsDe(d, req) {
  if (req.classe) return req.classe.map((id) => d.archetypes.find((a) => a.id === id)?.nom ?? id).join(' ou ');
  if (req.objet) return catalogue(d).find((o) => o.id === req.objet)?.nom ?? req.objet;
  if (req.competence) return d.competences.find((k) => k.id === req.competence)?.nom ?? req.competence;
  if (req.peuple) return req.peuple;
  return '';
}

/** Pourquoi le groupe ne peut pas prendre ce choix, ou null. */
function manque(d, c, req) {
  if (!req) return null;
  const gens = enRoute(c);
  const ok = (req.classe && gens.some((p) => req.classe.includes(p.classeChampion) || req.classe.includes(p.archetype)))
    || (req.objet && gens.some((p) => p.equipement.some((id) => baseDe(id) === req.objet)))
    || (req.competence && gens.some((p) => p.competences.includes(req.competence)))
    || (req.peuple && gens.some((p) => p.peuple === req.peuple));
  return ok ? null : `il faut dans le groupe : ${nomsDe(d, req)}`;
}

/** La situation qui attend le groupe, avec ses choix ouverts ou fermés. */
function presenter(d, c, s) {
  return { id: s.id, genre: s.genre, texte: s.texte, choix: s.choix.map((k, i) => ({ i, texte: k.texte, test: k.test?.stat ?? null, raison: manque(d, c, k.requiert) })) };
}

/**
 * Tire une situation dans la pioche de son genre : sans remise, remélangée quand elle est vide.
 * Une suite (qui exige un fait de la chronique) s'ajoute quand le fait est là, avec son poids.
 */
function tirerSituation(x, genre, terrain) {
  const { t, d, c } = x;
  c.chronique ??= { faits: [], suitesVues: [] };
  const convient = (s) => s.genre === genre && (!s.terrains || s.terrains.includes(terrain));
  const ordinaires = d.rencontres.situations.filter((s) => convient(s) && !s.exige);
  const suites = d.rencontres.situations.filter((s) => convient(s) && s.exige && c.chronique.faits.includes(s.exige) && !c.chronique.suitesVues.includes(s.id));
  c.pioche ??= {};
  let pile = c.pioche[genre] ?? [];
  if (!pile.some((id) => ordinaires.some((s) => s.id === id))) pile = d.rencontres.situations.filter((s) => s.genre === genre && !s.exige).map((s) => s.id);
  const candidats = [...pile.filter((id) => ordinaires.some((s) => s.id === id)), ...suites.flatMap((s) => Array(s.poids ?? 1).fill(s.id))];
  if (!candidats.length) return null;
  const id = t.choisir(candidats);
  c.pioche[genre] = pile.filter((k) => k !== id);
  const s = d.rencontres.situations.find((k) => k.id === id);
  if (s.exige) c.chronique.suitesVues.push(s.id);
  return presenter(d, c, s);
}

function objetAuHasard(t, d, quoi) {
  if (quoi !== 'commun' && quoi !== 'rare') return quoi;
  const pool = catalogue(d).filter((o) => o.v1 === 'oui' && o.type !== 'naturelle' && (quoi === 'rare' ? typeof o.rarete === 'number' : typeof o.rarete !== 'number'));
  return t.choisir(pool).id;
}

/** Les effets d'une rencontre : ressources, écus, objets, expérience, bonus ou malus, faits, combat. */
function appliquerEffets(x, e) {
  const { t, d, c } = x;
  const v = c.voyage;
  const gens = enRoute(c);
  const qui = () => (e.qui === 'tous' ? gens : gens.length ? [t.choisir(gens)] : []);
  const notes = [];
  for (const [k, n] of Object.entries(e.ressource ?? {})) c.stock[k] = Math.max(0, (c.stock[k] ?? 0) + n);
  if (e.ecus) v.butin = Math.max(0, v.butin + e.ecus);
  if (e.objet) v.objets.push(objetAuHasard(t, d, e.objet));
  if (e.xp) for (const p of qui()) v.xp[p.id] = (v.xp[p.id] ?? 0) + e.xp;
  // Bonus et malus durent jusqu'au retour : ils s'usent avec la mission, comme les blessures légères.
  for (const sorte of ['bonus', 'malus']) {
    const m = e[sorte];
    if (!m) continue;
    for (const p of qui()) {
      const q = c.personnages.find((k) => k.id === p.id);
      q.temporaires = [...(q.temporaires ?? []), { effets: { [m.stat]: m.valeur }, missions: 1, texte: `${m.valeur > 0 ? '+' : ''}${m.valeur} ${m.stat} (en route)` }];
      if (e.qui !== 'tous') notes.push(q.nom);
    }
  }
  if (e.fait && !c.chronique.faits.includes(e.fait)) c.chronique.faits.push(e.fait);
  if (e.budget) v.modifBudget *= e.budget;
  // Ce qu'on a vu en chemin marque : le trait se gagne au retour, avec les autres.
  if (e.trait) for (const p of qui()) {
    (v.traits ??= []).push({ perso: p.id, genre: e.trait });
    notes.push(`${p.nom} : un trait ${e.trait === 'positif' ? 'positif' : 'négatif'} au retour`);
  }
  if (e.combat) v.combatEnAttente = { force: e.combat };
  if (e.recrue) c.recrues = (c.recrues ?? 0) + e.recrue;
  return notes;
}

// ---------- Actions ----------

/** La carte du monde s'ouvre : missions proposées complétées, pas de trajet en cours. */
export function ouvrirLaCarte(x) {
  x.s.mode = 'carte';
  x.c.voyage = null;
  completerOffres(x.t, x.d, x.c);
  x.ev.push({ type: 'carte-du-monde' });
}

export function appliquerMonde(etat, action, d) {
  if (action.type === 'reprendre-trajet') return reprendreTrajet(etat, d);
  if (etat.mode !== 'carte') return refus(etat, "la carte du monde n'est pas ouverte");
  const v = etat.campagne.voyage;
  switch (action.type) {
    case 'choisir-mission': {
      if (v) return refus(etat, 'un trajet est déjà en cours');
      const offre = (etat.campagne.offres ?? []).find((o) => o.id === action.offre);
      if (!offre) return refus(etat, 'mission inconnue');
      if (!partants(etat.campagne).length) return refus(etat, 'plus personne ne peut partir en mission');
      const x = ouvrir(etat, d);
      const monde = carteDuMonde(d);
      // Une défense de la ville se joue sur place : pas de trajet.
      const lieu = offre.lieuId === monde.ville.id ? monde.ville : monde.lieux.find((l) => l.id === offre.lieuId);
      const cfg = d.monde.trajet;
      const dist = distance(monde.ville, lieu);
      x.c.offres = x.c.offres.filter((o) => o.id !== offre.id);
      x.c.numero += 1;
      const enPlus = saisonDe(d, x.c.numero).def.trajetEnPlus ?? 0;
      const routes = dist >= cfg.deuxRoutesDes ? [-1, 1].map((sens) => chemin(monde, lieu, sens * cfg.ecartDesRoutes, enPlus)) : [chemin(monde, lieu, 0, enPlus)];
      x.c.voyage = {
        mission: offre, routes: routes.map((r) => preparerRoute(x, r, dist)), route: routes.length === 1 ? 0 : null, position: 0,
        situation: null, combatEnAttente: null, pret: dist === 0, tombes: [], tableau: {}, xp: {}, butin: 0, objets: [], modifBudget: 1, journal: [],
      };
      x.ev.push({ type: 'depart', mission: offre.nom, routes: routes.length });
      return fermer(x);
    }
    case 'choisir-route': {
      if (!v || v.route != null) return refus(etat, 'pas de route à choisir');
      if (!v.routes[action.route]) return refus(etat, 'route inconnue');
      const x = ouvrir(etat, d);
      x.c.voyage.route = Number(action.route);
      return fermer(x);
    }
    case 'avancer': {
      if (!v || v.route == null) return refus(etat, 'choisissez une mission et une route');
      if (v.situation) return refus(etat, 'une décision attend le groupe');
      if (v.duel) return refus(etat, 'un duel attend sa réponse');
      if (v.combatEnAttente) return refus(etat, 'un combat attend le groupe');
      const route = v.routes[v.route];
      if (v.position >= route.longueur) return refus(etat, 'le groupe est arrivé');
      const x = ouvrir(etat, d);
      const w = x.c.voyage;
      w.position += 1;
      const k = w.routes[w.route].cases[w.position];
      k.faite = true;
      if (k.genre === 'combat') {
        w.combatEnAttente = { force: 1 };
        k.texte = 'Une bande barre la route : il faut se battre.';
      } else if (k.genre === 'duel') {
        // Le meneur d'une bande provoque le groupe : un personnage choisi l'affronte seul.
        const bande = d.monde.petitCombat.bandeParTerrain[k.terrain] ?? d.monde.petitCombat.bande;
        w.duel = { bande };
        k.texte = `Le meneur d'une bande (${d.bandes[bande]?.nom ?? bande}) provoque le groupe en duel.`;
      } else if (k.genre === 'vide') k.texte = 'Rien sur cette case.';
      else {
        w.situation = tirerSituation(x, k.genre, k.terrain);
        if (!w.situation) k.texte = 'Rien de notable.';
        else k.texte = w.situation.texte;
        if (k.genre === 'arrivee' && !w.situation) w.pret = true;
      }
      x.ev.push({ type: 'case', position: w.position, genre: k.genre, texte: k.texte });
      return fermer(x);
    }
    case 'repondre': return repondre(etat, action, d);
    case 'duel': return duel(etat, action, d);
    case 'refuser-duel': {
      if (!v?.duel) return refus(etat, 'pas de duel en attente');
      const x = ouvrir(etat, d);
      const w = x.c.voyage;
      w.duel = null;
      w.modifBudget *= d.monde.duel.refus;
      const k = w.routes[w.route].cases[w.position];
      k.texte = `${k.texte} Le groupe refuse : la bande en parlera, l'ennemi de l'arrivée sera plus nombreux.`;
      w.journal.push(k.texte);
      x.ev.push({ type: 'rencontre', texte: 'Duel refusé : la menace de l\'arrivée monte' });
      return fermer(x);
    }
    // Avant le départ, chaque champion compose son groupe selon la mission choisie.
    case 'affecter':
    case 'liberer': {
      if (v) return refus(etat, 'le groupe est déjà parti');
      const c0 = etat.campagne;
      const qui = c0.personnages.find((k) => k.id === (action.type === 'affecter' ? action.champion : action.suivant));
      const siege = c0.sieges.find((k) => k.numero === qui?.siege);
      if (action.joueur && siege && siege.joueur !== action.joueur) return refus(etat, "ce n'est pas ton champion");
      const x = ouvrir(etat, d);
      const raison = action.type === 'affecter' ? affecter(d, x.c, action.suivant, action.champion) : liberer(x.c, action.suivant);
      if (raison) return refus(etat, raison);
      const nom = c0.personnages.find((k) => k.id === action.suivant)?.nom;
      x.ev.push(action.type === 'affecter' ? { type: 'suivant-pris', nom, nomChampion: qui?.nom } : { type: 'suivant-rendu', nom });
      return fermer(x);
    }
    case 'combattre': return combattre(etat, d);
    default: return refus(etat, 'action inconnue sur la carte');
  }
}

function repondre(etat, action, d) {
  const v = etat.campagne.voyage;
  if (!v?.situation) return refus(etat, 'aucune décision en attente');
  const s = d.rencontres.situations.find((k) => k.id === v.situation.id);
  const choix = s.choix[Number(action.option)];
  if (!choix) return refus(etat, 'choix inconnu');
  const raison = manque(d, etat.campagne, choix.requiert);
  if (raison) return refus(etat, raison);
  const x = ouvrir(etat, d);
  const w = x.c.voyage;
  let effets = choix.effets ?? {};
  let detail = '';
  if (choix.test) {
    const stat = choix.test.stat;
    // Furet : il aide à fouiller un lieu, pas à régler un incident.
    const fouille = ['decouverte', 'exploration', 'objet'].includes(s.genre) ? meilleurAtout(d, enRoute(x.c), 'fouille') : 0;
    const meilleur = Math.max(0, ...enRoute(x.c).map((p) => p.profil[stat] ?? 0)) + fouille;
    const de = stat === 'SF' ? x.t.d6() + x.t.d6() : x.t.d6();
    const reussi = de <= meilleur;
    detail = `test de ${stat} : ${de} pour ${meilleur}, ${reussi ? 'réussi' : 'raté'}`;
    if (!reussi) effets = choix.echec ?? {};
  }
  const notes = appliquerEffets(x, effets);
  const texte = `${choix.texte}${detail ? ` (${detail})` : ''} : ${effets.resultat ?? 'fait'}${notes.length ? ` (${notes.join(', ')})` : ''}`;
  // Un fait marquant entre dans la chronique de la saison.
  if (effets.fait) noter(d, x.c, x.c.numero, `En route : ${s.texte} ${texte}`);
  const k = w.routes[w.route].cases[w.position];
  k.texte = `${s.texte} ${texte}`;
  w.journal.push(k.texte);
  w.situation = null;
  if (k.genre === 'arrivee' && !w.combatEnAttente) w.pret = true;
  x.ev.push({ type: 'rencontre', texte });
  return fermer(x);
}

/** Le duel : le personnage choisi, seul, contre le meneur de la bande, sur une petite arène. */
function duel(etat, action, d) {
  const c = etat.campagne;
  const v = c.voyage;
  if (!v?.duel) return refus(etat, 'pas de duel en attente');
  const p = partants(c).find((k) => k.id === action.perso);
  if (!p) return refus(etat, 'ce personnage ne peut pas se battre');
  const siege = c.sieges.find((k) => k.numero === p.siege);
  if (action.joueur && siege && siege.joueur !== action.joueur) return refus(etat, "ce n'est pas ton personnage");
  const cfg = d.monde.duel;
  const campagne = structuredClone(c);
  campagne.voyage.duel = null;
  const definition = {
    ...v.mission, id: `${v.mission.id}-duel-${v.position}`, nom: 'Duel', lieu: `${p.nom} contre le meneur`,
    objectif: 'vaincre le meneur, seul contre seul', petit: true, duel: true, roundsMax: cfg.roundsMax, regle: null, objectifSecondaire: null, but: null,
    ennemis: { ...v.mission.ennemis, bande: v.duel.bande },
    carte: { largeur: cfg.largeur, hauteur: cfg.hauteur, distance: cfg.distance, batiments: cfg.batiments, arbres: cfg.arbres, rochers: cfg.rochers, murets: cfg.murets },
    recompense: { ecus: 0, butinParEnnemi: 'D6' },
  };
  const suite = creerMission(d, { campagne, graine: `${c.graine}#${c.numero}-duel-${v.position}`, definition, seulement: [p.id] });
  return { etat: suite, evenements: [{ type: 'nouvelle-mission', numero: c.numero, petit: true, duel: true }] };
}

/** Lance le combat qui attend : un petit combat en route, ou le combat de la mission à l'arrivée. */
function combattre(etat, d) {
  const c = etat.campagne;
  const v = c.voyage;
  if (!v) return refus(etat, 'pas de trajet en cours');
  if (!partants(c).length) return refus(etat, 'plus personne ne peut combattre');
  const k = v.routes[v.route].cases[v.position];
  if (v.combatEnAttente) {
    const cfg = d.monde.petitCombat;
    const campagne = structuredClone(c);
    campagne.voyage.combatEnAttente = null;
    const definition = {
      ...v.mission, id: `${v.mission.id}-route-${v.position}`, nom: 'Combat en route', lieu: d.monde.carte.terrains[k.terrain] ?? k.terrain,
      objectif: 'repousser la bande qui barre la route', petit: true, roundsMax: cfg.roundsMax, regle: null, objectifSecondaire: null,
      ennemis: { ...v.mission.ennemis, bande: cfg.bandeParTerrain[k.terrain] ?? cfg.bande, budget: Math.round(v.mission.ennemis.budget * cfg.partDuBudget * v.combatEnAttente.force) },
      but: null, duel: false,
      carte: { largeur: cfg.largeur, hauteur: cfg.hauteur, distance: cfg.distance, batiments: cfg.batiments, arbres: cfg.arbres, rochers: cfg.rochers, murets: cfg.murets, elements: cfg.elementsParTerrain?.[k.terrain] ?? [] },
      recompense: { ecus: 0, butinParEnnemi: 'D6' },
    };
    const suite = creerMission(d, { campagne, graine: `${c.graine}#${c.numero}-${v.position}`, definition });
    return { etat: suite, evenements: [{ type: 'nouvelle-mission', numero: c.numero, petit: true }] };
  }
  if (v.position < v.routes[v.route].longueur || !v.pret || v.situation) return refus(etat, "le groupe n'est pas encore arrivé");
  const definition = { ...v.mission, ennemis: { ...v.mission.ennemis, budget: Math.round(v.mission.ennemis.budget * v.modifBudget) } };
  const suite = creerMission(d, { campagne: structuredClone(c), graine: `${c.graine}#${c.numero}`, definition });
  return { etat: suite, evenements: [{ type: 'nouvelle-mission', numero: c.numero }] };
}

/** Quelqu'un du groupe tient encore debout à la fin de ce combat. */
export const personneDebout = (etat) => etat.combattants.some((u) => u.camp === 'joueurs' && u.role !== 'invocation' && u.etat !== 'hors-de-combat');

/** Après un petit combat gagné : les blessés ne combattent plus de ce trajet, la route reprend. */
function reprendreTrajet(etat, d) {
  if (etat.mode !== 'combat' || !etat.issue || !etat.mission?.petit) return refus(etat, 'pas de combat en route à quitter');
  const enDuel = Boolean(etat.mission.duel);
  if (!enDuel && !etat.issue.victoire) return refus(etat, 'combat perdu : le groupe rentre en ville');
  if (!enDuel && !personneDebout(etat)) return refus(etat, 'plus personne debout : le groupe rentre en ville');
  const x = ouvrir(etat, d);
  const { s, c } = x;
  const v = c.voyage;
  const tombes = s.combattants.filter((u) => u.camp === 'joueurs' && u.role !== 'invocation' && u.etat === 'hors-de-combat').map((u) => u.id);
  compterBande(d, c, c.numero, s.mission.bande?.id);
  v.tombes.push(...tombes.filter((id) => !v.tombes.includes(id)));
  for (const [id, n] of Object.entries(s.tableau ?? {})) v.tableau[id] = (v.tableau[id] ?? 0) + n;
  v.butin += s.issue.butin ?? 0;
  const k = v.routes[v.route].cases[v.position];
  if (enDuel) {
    // Le duelliste vainqueur gagne écus et expérience ; vaincu, il ne combat plus de ce trajet.
    const lui = s.combattants.find((u) => u.camp === 'joueurs');
    if (s.issue.victoire) {
      v.butin += d.monde.duel.ecus;
      v.xp[lui.id] = (v.xp[lui.id] ?? 0) + d.monde.duel.xp;
    }
    k.texte = s.issue.victoire ? `Duel gagné par ${lui.nom} : +${d.monde.duel.ecus} écus, +${d.monde.duel.xp} XP pour lui.` : `Duel perdu par ${lui.nom}${tombes.length ? ' : il ne combattra plus de ce trajet' : ''}.`;
  } else k.texte = `Combat en route gagné : ${s.issue.pertes.ennemis} ennemi${s.issue.pertes.ennemis > 1 ? 's' : ''} hors de combat${tombes.length ? `, ${tombes.length} blessé${tombes.length > 1 ? 's' : ''} qui ne combattront plus de ce trajet` : ''}.`;
  v.journal.push(k.texte);
  if (k.genre === 'arrivee') v.pret = true;
  s.mode = 'carte';
  x.ev.push({ type: 'reprise', texte: k.texte });
  return fermer(x);
}

/** Ce que ferait le groupe en jeu automatique sur la carte (`palier` : la quête qu'il préfère). */
export function actionParDefautMonde(etat, palier = 'novice') {
  const c = etat.campagne;
  const v = c.voyage;
  if (!v) return c.offres?.length ? { type: 'choisir-mission', offre: (c.offres.find((o) => o.palier === palier) ?? c.offres[0]).id } : null;
  if (v.route == null) return { type: 'choisir-route', route: 0 };
  if (v.situation) return { type: 'repondre', option: v.situation.choix.find((k) => !k.raison)?.i ?? 0 };
  if (v.duel) {
    const gens = partants(c);
    const champion = gens.find((p) => p.role === 'champion') ?? gens[0];
    return champion ? { type: 'duel', perso: champion.id } : { type: 'refuser-duel' };
  }
  if (v.combatEnAttente || (v.pret && v.position >= v.routes[v.route].longueur)) return { type: 'combattre' };
  return { type: 'avancer' };
}

/**
 * L'objectif secondaire d'une mission est-il rempli, d'après l'état de fin du combat ?
 * chef : le chef ennemi hors de combat ; rounds : victoire assez vite ; intacts : victoire sans
 * personne hors de combat ; point : un allié a atteint la case marquée.
 */
export function objectifRempli(s, os, victoire) {
  const allies = s.combattants.filter((u) => u.camp === 'joueurs' && u.role !== 'invocation');
  switch (os.condition) {
    case 'chef': return s.combattants.some((u) => u.camp === 'ennemis' && u.rang === 'chef' && u.etat === 'hors-de-combat');
    case 'rounds': return victoire && s.round <= os.rounds;
    case 'intacts': return victoire && !allies.some((u) => u.etat === 'hors-de-combat');
    case 'point': return Boolean(s.objectif?.atteint);
    default: return false;
  }
}

