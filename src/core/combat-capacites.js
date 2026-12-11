// Résolution des capacités (étape 6 bis) et des actions données par les compétences, les familiers
// et les objets : ce que chacune fait au combat. Les définitions se lisent dans capacites.js ; les
// règles communes (frapper, tirer, charger, tests) viennent de combat.js, qui appelle ce module
// quand une capacité sert. Les deux modules s'importent l'un l'autre, sans rien exécuter au chargement.

import { cle, distance, DIRECTIONS, ligne } from './hex.js';
import * as carte from './carte.js';
import { refus } from './regles.js';
import * as Q from './requetes.js';
import * as K from './capacites.js';
import { effet, effetsDe, aEffet, aCapacite, ajouterEffet, retirerEffet, modsDe } from './effets.js';
import {
  ouvrir, fermer, tourVide, parcourir, seDesengager, chargerUnite, prendreLaFuite, tirerUnite, frapper, attaque,
  sonner, toucheDirecte, horsDeCombat, testSangFroid, testInitiative, alterer,
} from './combat.js';

/** Une capacité utilisée hors du corps à corps : contrôles, puis effet. */
export function capacite(etat, action) {
  const u = Q.combattant(etat, action.id);
  if (!u || u.camp !== 'joueurs' || !u.capacites) return refus(etat, 'champion inconnu');
  if (action.joueur && u.joueur !== action.joueur) return refus(etat, `${u.nom} est mené par un autre joueur`);
  const def = K.definition(etat, action.capacite);
  if (!def || !u.capacites.some((c) => c.id === def.id)) return refus(etat, 'capacité inconnue');
  if (def.phase === 'corps-a-corps') return refus(etat, `${def.nom} se choisit quand vient son coup au corps à corps`);
  const dispo = K.disponibilite(etat, u, def.id);
  if (!dispo.ok) return refus(etat, `${def.nom} : ${dispo.raison}`);
  const erreur = K.controlerCible(etat, u, def, action);
  if (erreur) return refus(etat, `${def.nom} : ${erreur}`);
  const x = ouvrir(etat);
  const v = Q.combattant(x.s, u.id);
  employer(x, v, def, action);
  (EFFETS_DES_CAPACITES[def.id] ?? effetsGeneriques)(x, v, def, action);
  return fermer(x);
}

/** Marque la capacité comme utilisée (recharge ou une fois par combat) et l'annonce. */
export function employer(x, u, def, action = {}) {
  x.auteur = u.id;
  const c = u.capacites.find((k) => k.id === def.id);
  if (def.limite === 'combat') {
    c.utilisations = (c.utilisations ?? 0) + 1;
    if (c.utilisations >= (def.fois ?? 1)) c.utilisee = true;
  } else if (typeof def.limite === 'number') c.pret = x.s.round + def.limite;
  if (!K.a(def, 'hors-tour')) u.capaciteCeTour = true;
  // Un objet à usage unique quitte l'équipement après la mission.
  if (K.a(def, 'consomme')) u.consommes = [...(u.consommes ?? []), def.id];
  const e = { type: 'capacite', id: u.id, capacite: def.id };
  if (action.cible != null) e.cible = action.cible;
  if (action.q != null) { e.q = action.q; e.r = action.r; }
  x.ev.push(e);
}

/**
 * Fin d'un effet : au début du tour des joueurs, `duree` rounds plus tard (un round de plus s'il
 * est posé pendant le tour ennemi, pour couvrir le prochain tour de la cible). 0 : tout le combat.
 */
const finDe = (x, def) => (def.duree ? { camp: 'joueurs', round: x.s.round + def.duree + (x.s.camp === 'ennemis' ? 1 : 0) } : null);

export function poserEffet(x, u, nouveau) {
  if (!nouveau.fin) delete nouveau.fin;
  ajouterEffet(u, nouveau, x.s.regles);
  const e = { type: 'effet', id: u.id, effet: nouveau.type, source: nouveau.source };
  if (nouveau.mods) e.mods = nouveau.mods;
  x.ev.push(e);
}

/** Les effets listés dans les codes (« effets:stat:relance-sf »), posés sur une unité. */
function effetsSur(x, u, def, cible) {
  if (!cible || !Q.surCarte(cible)) return;
  for (const type of K.liste(def, 'effets')) {
    const e = { type, source: def.id, par: u.id, fin: finDe(x, def) };
    if (type === 'stat') e.mods = modsDe(def);
    else e.valeur = def.valeur;
    poserEffet(x, cible, e);
  }
}

const unite = (x, id) => Q.combattant(x.s, id);
const touches = (x, u, def) => K.cibles(x.s, u, def.id).touches.map((id) => unite(x, id));

/** Capacité sans résolution propre : ses effets sur la cible, sur la zone visée, ou sur ceux qu'elle touche. */
function effetsGeneriques(x, u, def, action) {
  let cibles;
  if (action.cible != null) cibles = [unite(x, action.cible)];
  else if (action.q != null) cibles = K.ennemisDansZone(x.s, u, def, action);
  else cibles = touches(x, u, def);
  for (const c of cibles) effetsSur(x, u, def, c);
}

/** Tir d'une capacité ; rend le nombre de touches. */
function tirDeCapacite(x, u, def, cible) {
  return tirerUnite(x, u, Q.detailsTir(x.s, u, cible, K.optionsDeTir(def)), { capacite: def.id, sansDegats: K.a(def, 'sans-degats') });
}

/** Un tir qui ne blesse pas ; touchée, la cible reçoit les effets de la capacité. */
function tirEtEffets(x, u, def, action) {
  const cible = unite(x, action.cible);
  if (tirDeCapacite(x, u, def, cible)) effetsSur(x, u, def, cible);
}

/** Relève un allié à terre ou sonné ; `demi` : à demi-mouvement, il frappe en dernier. */
export function relever(x, a, source, { demi = true } = {}) {
  if (!Q.surCarte(a) || (a.etat !== 'a-terre' && a.etat !== 'sonne')) return;
  const avant = a.etat;
  a.etat = 'debout';
  a.pv = Math.max(a.pv, 1);
  if (demi) {
    a.tour.demi = true;
    a.tour.releve = true;
  }
  x.ev.push({ type: 'etat', id: a.id, avant, apres: 'debout', source });
}

/** Rend un PV perdu. */
function soigner(x, a, source) {
  if (!Q.surCarte(a) || a.pv >= a.profil.PV || a.etat !== 'debout') return;
  a.pv += 1;
  x.ev.push({ type: 'soin', id: a.id, pv: a.pv, source });
}

/** Renverse une cible debout sur un D6 au seuil donné ; rien ne renverse celui qui a Pied ferme. */
function renverser(x, u, cible, seuil, source) {
  if (!Q.surCarte(cible) || cible.etat !== 'debout' || aEffet(cible, 'inebranlable')) return;
  const de = x.t.d6();
  const ok = de >= seuil;
  if (ok) cible.etat = 'a-terre';
  x.ev.push({ type: 'renverse', id: u.id, cible: cible.id, seuil, de, ok, source });
}

/** Déplace une cible case par case le long d'une suite de cases, jusqu'à un obstacle, une hauteur ou un combattant. */
function pousserLeLong(x, u, cible, cases, metres, type) {
  if (aEffet(cible, 'inebranlable')) return;
  const chemin = [{ q: cible.q, r: cible.r }];
  const vue = Q.carteDe(x.s);
  for (const suivante of cases.slice(0, metres)) {
    const p = carte.pas(vue, x.s.regles, cible, suivante);
    if (!p || p.hauteur !== 0 || !Q.caseLibre(x.s, suivante.q, suivante.r, cible.id)) break;
    cible.q = suivante.q;
    cible.r = suivante.r;
    chemin.push(suivante);
  }
  x.ev.push({ type, id: u.id, cible: cible.id, chemin });
}

/** Repousse une cible au contact droit devant. */
function repousser(x, u, cible, metres) {
  const d = DIRECTIONS.find(([dq, dr]) => u.q + dq === cible.q && u.r + dr === cible.r);
  if (!d) return;
  const cases = Array.from({ length: metres }, (_, i) => ({ q: cible.q + d[0] * (i + 1), r: cible.r + d[1] * (i + 1) }));
  pousserLeLong(x, u, cible, cases, metres, 'repousse');
}

/** Attire une cible vers le champion, jusqu'à son contact au plus. */
function attirer(x, u, cible, metres) {
  const cases = ligne(cible, u).slice(1, -1);
  pousserLeLong(x, u, cible, cases.slice(0, Math.max(0, cases.length)), metres, 'attire');
}

/** Transporte un personnage sur une case libre, sans coup d'opportunité. */
function teleporter(x, u, c, mode) {
  const depart = { q: u.q, r: u.r };
  u.q = c.q;
  u.r = c.r;
  u.tour.bouge = true;
  x.ev.push({ type: 'deplacement', id: u.id, chemin: [depart, { q: c.q, r: c.r }], metres: distance(depart, c), mode });
}

/** Recule de quelques mètres, au plus loin de l'ennemi le plus proche, sans coup d'opportunité. */
function reculer(x, u, metres, source) {
  if (!Q.surCarte(u)) return;
  const adversaires = Q.presents(x.s, Q.campAdverse(u.camp));
  const res = carte.chemins(Q.carteDe(x.s), x.s.regles, u, metres, { bloquees: Q.occupees(x.s, u.id) });
  const loin = (n) => (adversaires.length ? Math.min(...adversaires.map((e) => distance(e, n))) : 0);
  let meilleur = null;
  for (const n of res.values()) {
    if (n.tests) continue;
    if (!meilleur || loin(n) > loin(meilleur) || (loin(n) === loin(meilleur) && n.cout < meilleur.cout)) meilleur = n;
  }
  if (!meilleur || meilleur.cout === 0) return;
  parcourir(x, u, carte.etapesVers(res, cle(meilleur.q, meilleur.r)), 'recul');
  x.ev.push({ type: 'recul', id: u.id, source });
}

/** Fait arriver une créature (chien, mannequin) sur une case libre, sous les ordres du joueur. */
function appeler(x, u, idCreature, c, extra = {}) {
  const modele = x.s.regles.creatures?.[idCreature];
  const n = x.s.combattants.filter((v) => v.role === 'invocation').length + 1;
  const creature = {
    id: `i${n}`, nom: extra.leurre ? `Mannequin de ${u.nom}` : `${modele.nom} de ${u.nom}`, surnom: '', archetype: modele.id, metier: modele.nom, bonus: null,
    profil: { ...modele.profil }, base: { ...modele.profil }, equipement: [...modele.equipement],
    camp: u.camp, joueur: u.joueur, comportement: null, role: 'invocation', champion: u.id,
    q: c.q, r: c.r, pv: modele.profil.PV, etat: 'debout', fuite: false, parades: 0, effets: [],
    tour: { ...tourVide(), arrive: true }, ...extra,
  };
  x.s.combattants.push(creature);
  x.ev.push({ type: 'invocation', id: creature.id, par: u.id, q: c.q, r: c.r });
}

const poserTerrain = (x, cle_, objet, evenement) => {
  x.s.terrain = { ...x.s.terrain, [cle_]: [...(x.s.terrain[cle_] ?? []), ...[].concat(objet)] };
  x.ev.push({ type: 'terrain', ...evenement });
};

/** Test de Sang-froid de peur ; Regard vide n'a peur de rien. */
const tientBon = (x, e, nature) => aCapacite(e, 'regard-vide') || testSangFroid(x, e, Q.sangFroid(x.s, e), nature);

/** Tacticien, Grand-duc : un allié change de place avant que le combat ne commence vraiment. */
function replacer(x, u, def, a) {
  const allie = unite(x, a.cible);
  const chemin = [{ q: allie.q, r: allie.r }, { q: a.q, r: a.r }];
  allie.q = a.q;
  allie.r = a.r;
  x.ev.push({ type: 'deplacement', id: allie.id, chemin, metres: distance(chemin[0], chemin[1]), mode: 'replace' });
}

const EFFETS_DES_CAPACITES = {
  // Compétences, familiers et objets (data/actions.tsv)
  tacticien: replacer,
  'grand-duc': replacer,
  bond: (x, u) => {
    u.tour.bond = x.t.d6();
    x.ev.push({ type: 'bond', id: u.id, de: u.tour.bond });
  },
  'filet-leste': tirEtEffets,
  // Frère d'armes
  'imposition-des-mains': (x, u, def, a) => relever(x, unite(x, a.cible), def.id),
  'dernier-sacrement': (x, u, def, a) => {
    const allie = unite(x, a.cible);
    const place = K.placePourRevenir(x.s, allie);
    allie.q = place.q;
    allie.r = place.r;
    allie.etat = 'a-terre';
    allie.pv = def.valeur;
    allie.tour = { ...tourVide(), bouge: true, tire: true };
    x.ev.push({ type: 'retour', id: allie.id, par: u.id, q: place.q, r: place.r });
  },
  // Sergent
  manoeuvre: (x, u, def, a) => reculer(x, unite(x, a.cible), def.valeur, def.id),
  ralliement: (x, u, def) => {
    for (const al of touches(x, u, def)) {
      if (!al.fuite) continue;
      if (testSangFroid(x, al, Math.max(Q.sangFroid(x.s, al), u.profil.SF), 'ralliement')) {
        al.fuite = false;
        x.ev.push({ type: 'rallie', id: al.id, par: u.id });
      }
    }
  },
  'mur-de-boucliers': (x, u, def, a) => {
    const cases = K.zone(x.s, u, def, a);
    poserTerrain(x, 'murs', { source: def.id, par: u.id, cases, fin: finDe(x, def) }, { nature: 'mur', par: u.id, source: def.id, cases });
  },
  // Tireur
  'tir-vise': (x, u, def, a) => { tirDeCapacite(x, u, def, unite(x, a.cible)); },
  grappin: (x, u, def, a) => {
    u.tour.bouge = true;
    if (!seDesengager(x, u)) return;
    teleporter(x, u, a, 'grappin');
    u.tour.grappin = true;
  },
  'fleche-sifflante': tirEtEffets,
  'flechette-de-sommeil': (x, u, def, a) => {
    const cible = unite(x, a.cible);
    if (tirDeCapacite(x, u, def, cible)) sonner(x, cible, def.id);
  },
  volee: (x, u, def, a) => {
    u.tour.tire = true;
    for (const e of K.ennemisDansZone(x.s, u, def, a)) if (Q.surCarte(e)) tirDeCapacite(x, u, def, e);
  },
  // Nain prospecteur
  'charge-de-poudre': (x, u, def, a) => {
    poserTerrain(x, 'charges', { q: a.q, r: a.r, par: u.id, source: def.id, explose: { camp: 'joueurs', round: x.s.round + 1 } },
      { nature: 'charge', par: u.id, source: def.id, cases: [{ q: a.q, r: a.r }] });
  },
  barricade: (x, u, def, a) => poserTerrain(x, 'murets', { q: a.q, r: a.r }, { nature: 'muret', par: u.id, source: def.id, cases: [{ q: a.q, r: a.r }] }),
  galerie: (x, u, def, a) => teleporter(x, u, a, 'galerie'),
  // Rôdeur elfe
  'pas-de-l-ombre': (x, u, def, a) => {
    const res = K.cheminsDeLOmbre(x.s, u, def);
    u.tour.bouge = true;
    parcourir(x, u, carte.etapesVers(res, cle(a.q, a.r)), 'ombre');
  },
  'fleche-epinglante': tirEtEffets,
  'repli-elfique': (x, u, def) => { for (const al of touches(x, u, def)) reculer(x, al, def.valeur, def.id); },
  // Halfelin
  caillou: tirEtEffets,
  leurre: (x, u, def, a) => appeler(x, u, 'leurre', a, { leurre: true }),
  ragout: (x, u, def) => {
    for (const al of touches(x, u, def)) {
      relever(x, al, def.id);
      effetsSur(x, u, def, al);
    }
  },
  // Apprenti sorcier
  brume: (x, u, def, a) => {
    const cases = K.zone(x.s, u, def, a);
    poserTerrain(x, 'brouillard', { source: def.id, par: u.id, centre: { q: a.q, r: a.r }, cases, fin: finDe(x, def) }, { nature: 'brouillard', par: u.id, source: def.id, cases });
  },
  clignement: (x, u, def, a) => teleporter(x, u, a, 'clignement'),
  permutation: (x, u, def, a) => {
    const autre = unite(x, a.cible);
    const ici = { q: u.q, r: u.r };
    u.q = autre.q;
    u.r = autre.r;
    autre.q = ici.q;
    autre.r = ici.r;
    x.ev.push({ type: 'permutation', id: u.id, cible: autre.id, de: ici, vers: { q: u.q, r: u.r } });
  },
  // Guerrier homme-lézard
  'ruee-des-marais': (x, u, def, a) => {
    const analyse = Q.analyseCharge(x.s, u, unite(x, a.cible), { bonus: K.nb(def, 'bonus'), sauteur: K.a(def, 'sauteur') });
    chargerUnite(x, u, analyse.option, def.id);
  },
  rugissement: (x, u, def) => {
    for (const e of touches(x, u, def)) {
      if (Q.surCarte(e) && Q.actif(e) && !tientBon(x, e, 'peur')) prendreLaFuite(x, e);
    }
  },
  // Hospitalière
  pansement: (x, u, def, a) => {
    const al = unite(x, a.cible);
    for (const e of effetsDe(al).filter((f) => ['saigne', 'poison', 'entrave'].includes(f.type))) {
      retirerEffet(al, e, x.s.regles);
      x.ev.push({ type: 'effet-fin', id: al.id, effet: e.type, source: e.source });
    }
    soigner(x, al, def.id);
  },
  sels: (x, u, def, a) => {
    const al = unite(x, a.cible);
    if (al.etat === 'sonne') {
      al.etat = 'a-terre';
      x.ev.push({ type: 'etat', id: al.id, avant: 'sonne', apres: 'a-terre', source: def.id });
    } else if (al.fuite) {
      al.fuite = false;
      x.ev.push({ type: 'rallie', id: al.id, par: u.id });
    }
  },
  brancard: (x, u, def, a) => {
    const al = unite(x, a.cible);
    u.tour.bouge = true;
    const avant = { q: al.q, r: al.r };
    reculer(x, u, def.valeur, def.id);
    const place = [...Q.casesAuContact(x.s, u.camp)].map((k) => k.split(',').map(Number)).map(([q, r]) => ({ q, r }))
      .filter((c) => distance(c, u) === 1 && Q.caseLibre(x.s, c.q, c.r, al.id))
      .sort((p, q) => distance(p, avant) - distance(q, avant))[0];
    if (place) teleporter(x, al, place, 'brancard');
  },
  'hopital-de-campagne': (x, u, def) => {
    for (const al of touches(x, u, def)) {
      relever(x, al, def.id);
      soigner(x, al, def.id);
    }
  },
  // Apothicaire
  'fiole-de-miasmes': (x, u, def, a) => {
    x.ev.push({ type: 'terrain', nature: 'nuage', par: u.id, source: def.id, cases: K.zone(x.s, u, def, a) });
    for (const v of K.presentsDansZone(x.s, def, a)) alterer(x, v, 'poison', def.valeur, def.duree, def.id);
  },
  acide: tirEtEffets,
  'potion-douteuse': (x, u, def, a) => {
    const al = unite(x, a.cible);
    const de = x.t.d6();
    x.ev.push({ type: 'potion', id: al.id, de });
    if (de === 1) {
      if (al.etat === 'debout' && !aEffet(al, 'inebranlable')) {
        al.etat = 'a-terre';
        x.ev.push({ type: 'etat', id: al.id, avant: 'debout', apres: 'a-terre', source: def.id });
      }
      return;
    }
    const stat = de <= 3 ? 'MV' : de <= 5 ? 'MEL' : 'ATT';
    poserEffet(x, al, { type: 'stat', source: def.id, mods: { [stat]: def.valeur }, fin: finDe(x, def) });
  },
  'gaz-soporifique': (x, u, def, a) => {
    x.ev.push({ type: 'terrain', nature: 'nuage', par: u.id, source: def.id, cases: K.zone(x.s, u, def, a) });
    for (const e of K.ennemisDansZone(x.s, u, def, a)) {
      if (!Q.surCarte(e) || e.etat === 'sonne' || aCapacite(e, 'nez-fin')) continue;
      const de = x.t.d6();
      const reussi = de <= e.profil.INI;
      x.ev.push({ type: 'test', id: e.id, nature: 'gaz', seuil: e.profil.INI, des: [de], reussi });
      if (!reussi) sonner(x, e, def.id);
    }
  },
  // Écorcheuse
  rictus: (x, u, def, a) => {
    const e = unite(x, a.cible);
    if (!tientBon(x, e, 'peur')) poserEffet(x, e, { type: 'effroi', source: def.id, par: u.id, fin: finDe(x, def) });
  },
  'elan-sanglant': (x, u, def, a) => {
    const cible = unite(x, a.cible);
    const analyse = Q.analyseCharge(x.s, u, cible, { bonus: K.nb(def, 'bonus') });
    if (chargerUnite(x, u, analyse.option, def.id)) alterer(x, cible, 'saigne', def.valeur, def.duree, def.id);
  },
  // Ratier
  'piege-a-loup': (x, u, def, a) => poserTerrain(x, 'pieges', { source: def.id, par: u.id, q: a.q, r: a.r }, { nature: 'piege', par: u.id, source: def.id, cases: [{ q: a.q, r: a.r }] }),
  'chausse-trappes': (x, u, def, a) => {
    const cases = K.zone(x.s, u, def, a);
    poserTerrain(x, 'chausse', cases.map((c) => ({ ...c, surcout: K.nb(def, 'surcout', 2) })), { nature: 'chausse', par: u.id, source: def.id, cases });
  },
  terrier: (x, u, def, a) => appeler(x, u, 'terrier', a),
  // Saltimbanque
  pirouette: (x, u, def, a) => teleporter(x, u, a, 'saut'),
  'couteaux-de-jongleur': (x, u, def, a) => { tirDeCapacite(x, u, def, unite(x, a.cible)); },
  // Prévôt
  chaine: (x, u, def, a) => {
    const cible = unite(x, a.cible);
    if (tirDeCapacite(x, u, def, cible) && Q.surCarte(cible)) attirer(x, u, cible, def.valeur);
  },
  sommation: (x, u, def, a) => {
    const e = unite(x, a.cible);
    if (!tientBon(x, e, 'sommation')) horsDeCombat(x, e, 'se rend');
  },
  // Pénitent
  'prendre-sur-soi': (x, u, def, a) => {
    const al = unite(x, a.cible);
    for (const e of effetsDe(al).filter((f) => ['saigne', 'poison', 'entrave', 'marque'].includes(f.type))) {
      retirerEffet(al, e, x.s.regles);
      poserEffet(x, u, { ...e });
    }
  },
  'fouet-de-penitence': (x, u, def) => {
    toucheDirecte(x, u, 2, { sansArmure: true, source: def.id });
    for (const al of touches(x, u, def)) effetsSur(x, u, def, al);
  },
  exaltation: (x, u, def) => {
    u.pv -= 1;
    x.ev.push({ type: 'blessure', id: u.id, pv: u.pv, jets: [], source: def.id });
    effetsSur(x, u, def, u);
  },
  // Possédé
  'bond-de-la-bete': (x, u, def, a) => teleporter(x, u, a, 'saut'),
  metamorphose: (x, u, def) => {
    const fin = finDe(x, def);
    poserEffet(x, u, { type: 'stat', source: def.id, mods: { ...modsDe(def), MV: K.nb(def, 'mv') }, fin });
    poserEffet(x, u, { type: 'bete', source: def.id, fin });
    for (const al of Q.presents(x.s, u.camp).filter((v) => v.id !== u.id && distance(v, u) <= 2)) {
      poserEffet(x, al, { type: 'stat', source: def.id, mods: { SF: -1 }, fin });
    }
  },
};

/** Capacités de corps à corps, jouées à la place du coup normal ou pour le modifier. */
export const COUPS_SPECIAUX = {
  // Compétences (data/actions.tsv)
  desarmement: (x, u, def, cible) => {
    const { toucher: seuil } = Q.detailsCorps(x.s, u, cible, Q.armesMelee(x.s, u)[0], u.tour.engage);
    const de = x.t.d6();
    const ok = de >= seuil;
    x.ev.push({ type: 'desarme', id: u.id, cible: cible.id, seuil, de, ok });
    if (ok) poserEffet(x, cible, { type: 'desarme', source: def.id, par: u.id });
  },
  'coup-de-grace': (x, u, def, cible) => {
    // Porté après tous les autres : juste avant les tests de fin de phase.
    const i = x.s.file.findIndex((e) => e.type === 'seuls');
    x.s.file.splice(i < 0 ? x.s.file.length : i, 0, { type: 'coup', id: u.id, cible: cible.id, capacite: def.id });
  },
  balayage: (x, u) => {
    const autour = Q.ennemisAuContact(x.s, u);
    autour.forEach((e, i) => {
      if (!Q.actif(u) || !Q.surCarte(e) || distance(e, u) !== 1) return;
      if (e.etat === 'debout' && testInitiative(x, e, 'balayage')) return;
      attaque(x, u, e, Q.armesMelee(x.s, u)[0], { numero: i + 1, sur: autour.length });
    });
  },
  sonneur: (x, u, def, cible) => attaque(x, u, cible, Q.armesMelee(x.s, u)[0], {
    forceEnPlus: def.valeur, bonusToucher: K.nb(def, 'toucher'), sonneDe: K.liste(def, 'sonne').map(Number),
  }),
  chatiment: (x, u, def, cible) => frapper(x, u, cible, { forceEnPlus: def.valeur }),
  entaille: (x, u, def, cible) => frapper(x, u, cible, { saignement: { force: def.valeur, tours: def.duree, source: def.id } }),
  griffe: (x, u, def, cible) => frapper(x, u, cible, { imparable: true }),
  machoire: (x, u, def, cible) => {
    frapper(x, u, cible);
    const autres = Q.ennemisAuContact(x.s, u);
    const visee = cible && Q.surCarte(cible) && distance(cible, u) === 1 ? cible : autres[0];
    if (visee && Q.actif(u)) attaque(x, u, visee, Q.armesMelee(x.s, u)[0], { blesserSur: def.valeur, sansArmure: K.a(def, 'sans-armure') });
  },
  'danse-des-lames': (x, u) => {
    const autour = Q.ennemisAuContact(x.s, u);
    const arme = Q.armesMelee(x.s, u)[0];
    autour.forEach((e, i) => {
      if (Q.actif(u) && Q.surCarte(e) && distance(e, u) === 1) attaque(x, u, e, arme, { numero: i + 1, sur: autour.length });
    });
  },
  'coup-de-queue': (x, u, def) => { for (const e of Q.ennemisAuContact(x.s, u)) repousser(x, u, e, K.nb(def, 'recul', 1)); },
  'coup-de-bouclier': (x, u, def, cible) => {
    repousser(x, u, cible, K.nb(def, 'recul', 1));
    renverser(x, u, cible, def.valeur, def.id);
  },
  'pic-perce-armure': (x, u, def, cible) => attaque(x, u, cible, Q.armesMelee(x.s, u)[0], { sansArmure: true }),
  poivre: (x, u, def, cible) => effetsSur(x, u, def, cible),
  matraque: (x, u, def, cible) => attaque(x, u, cible, Q.armesMelee(x.s, u)[0], { sonneSiBlesse: true }),
  menottes: (x, u, def, cible) => horsDeCombat(x, cible, 'mis aux fers'),
  'penitence-partagee': (x, u, def, cible) => {
    alterer(x, u, 'saigne', def.valeur, def.duree, def.id);
    alterer(x, cible, 'saigne', def.valeur, def.duree, def.id);
  },
};
