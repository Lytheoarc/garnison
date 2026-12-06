// Lectures de l'état de combat, partagées par le moteur, l'IA et l'interface.
// Rien ici ne modifie l'état.

import { cle, distance, voisins } from './hex.js';
import * as carte from './carte.js';
import * as R from './regles.js';

export const PRESENTS = new Set(['debout', 'a-terre', 'sonne']);
export const surCarte = (u) => PRESENTS.has(u.etat);
export const campAdverse = (camp) => (camp === 'joueurs' ? 'ennemis' : 'joueurs');
export const combattant = (etat, id) => etat.combattants.find((c) => c.id === id);
export const duCamp = (etat, camp) => etat.combattants.filter((c) => c.camp === camp);
export const presents = (etat, camp) => duCamp(etat, camp).filter(surCarte);
export const C = (etat) => etat.regles.combat;
export const actif = (u) => u.etat === 'debout' && !u.fuite;

/** Pertes d'un camp : personnages hors de combat ou sortis de la carte. */
export const pertes = (etat, camp) => duCamp(etat, camp).filter((u) => !surCarte(u)).length;

/** Ennemis présents sur une case voisine, quel que soit leur état. */
export function ennemisAuContact(etat, u) {
  return etat.combattants.filter((e) => e.camp !== u.camp && surCarte(e) && distance(e, u) === 1);
}

/** Pris dans un corps à corps : au contact d'au moins un ennemi présent. */
export const auContact = (etat, u) => ennemisAuContact(etat, u).length > 0;

/** Retenu au contact : un ennemi debout et qui ne fuit pas l'empêche de s'éloigner. */
export const retenu = (etat, u) => ennemisAuContact(etat, u).some(actif);

/** Clés des cases occupées par un combattant présent, sauf `sauf`. */
export function occupees(etat, sauf = null) {
  return new Set(etat.combattants.filter((c) => surCarte(c) && c.id !== sauf).map((c) => cle(c.q, c.r)));
}

/** Cases au contact des combattants présents d'un camp. */
export function casesAuContact(etat, camp, sauf = null) {
  const zone = new Set();
  for (const e of presents(etat, camp)) {
    if (e.id === sauf) continue;
    for (const v of voisins(e.q, e.r)) zone.add(cle(v.q, v.r));
  }
  return zone;
}

/** Le meneur : le plus haut Sang-froid parmi les personnages debout qui ne fuient pas. */
export function meneur(etat, camp) {
  let m = null;
  for (const u of presents(etat, camp)) {
    if (!actif(u)) continue;
    if (!m || u.profil.SF > m.profil.SF) m = u;
  }
  return m;
}

/** Sang-froid pour un test : le sien, ou celui du meneur s'il est à portée et meilleur. */
export function sangFroid(etat, u) {
  const m = meneur(etat, u.camp);
  if (m && m.id !== u.id && distance(m, u) <= C(etat).meneur.portee) return Math.max(u.profil.SF, m.profil.SF);
  return u.profil.SF;
}

// ---------- Équipement ----------

const PREFERENCE = ['arme-lourde', 'hallebarde', 'fleau', 'epee', 'hache', 'lance', 'gourdin', 'dague', 'morsure'];

/** Armes de corps à corps, la principale d'abord. Sans arme, on se bat à la dague. */
export function armesMelee(etat, u) {
  const liste = u.equipement
    .map((id) => etat.regles.armes[id])
    .filter((a) => a && (a.type === 'mêlée' || a.type === 'naturelle'));
  liste.sort((a, b) => PREFERENCE.indexOf(a.id) - PREFERENCE.indexOf(b.id));
  return liste.length ? liste : [etat.regles.armes.dague];
}

export function armeDeTir(etat, u) {
  return u.equipement.map((id) => etat.regles.armes[id]).find((a) => a && a.type === 'tir') ?? null;
}

export const armures = (etat, u) => u.equipement.map((id) => etat.regles.armures[id]).filter(Boolean);
export const aCode = (objets, code) => objets.some((o) => o.codes[code]);

/** Sauvegarde d'armure de base : la meilleure armure, un cran de mieux avec un bouclier (6+ seul). */
export function sauvegardeBase(etat, u) {
  let base = null;
  for (const a of armures(etat, u)) if (a.sauvegarde) base = base == null ? a.sauvegarde : Math.min(base, a.sauvegarde);
  if (aCode(armures(etat, u), 'bouclier')) base = base == null ? 6 : base - 1;
  return base;
}

export const aCasque = (etat, u) => aCode(armures(etat, u), 'casque');

/** Attaques au corps à corps : +1 avec deux armes et la main libre (ni bouclier, ni rondache, ni arme à deux mains). */
export function nombreAttaques(etat, u) {
  const armes = armesMelee(etat, u).filter((a) => !a.codes.naturelle);
  const protections = armures(etat, u);
  const mainLibre = !aCode(protections, 'bouclier') && !aCode(protections, 'rondache') && !armes[0]?.codes['deux-mains'];
  return u.profil.ATT + (armes.length >= 2 && mainLibre ? 1 : 0);
}

/** Parade : une épée ou une rondache ; avec les deux, une parade ratée se relance. */
export function parade(etat, u) {
  const epee = aCode(armesMelee(etat, u), 'parade');
  const rondache = aCode(armures(etat, u), 'rondache');
  return { peut: epee || rondache, relance: epee && rondache };
}

export const modSauvegarde = (arme) => Number(arme.codes.sauvegarde?.[0] ?? 0);

// ---------- Déplacements ----------

export function budgets(etat, u) {
  const regle = C(etat);
  const marche = u.tour.demi ? Math.floor(u.profil.MV / 2) : u.profil.MV;
  const proche = presents(etat, campAdverse(u.camp)).some((e) => distance(e, u) <= regle.course.interditeSiEnnemiA);
  const desengagement = retenu(etat, u);
  const course = u.tour.demi || proche || desengagement ? null : u.profil.MV * regle.course.multiplicateur;
  return { marche, course, proche, desengagement };
}

/** Raison pour laquelle un personnage ne peut pas se déplacer, ou null. */
export function pourquoiImmobile(etat, u) {
  if (!surCarte(u)) return 'hors de combat';
  if (u.camp !== etat.camp) return "ce n'est pas le tour de son camp";
  if (u.etat === 'a-terre') return 'à terre';
  if (u.etat === 'sonne') return 'sonné';
  if (u.fuite) return 'en fuite';
  if (u.tour.inactif) return 'vient de se reprendre';
  if (u.tour.bouge) return 'a déjà bougé ce tour-ci';
  return null;
}

export const peutBouger = (etat, u) => pourquoiImmobile(etat, u) === null;

/**
 * Cases où un personnage peut aller ce tour-ci : Map clé → nœud avec `mode` (marche ou course).
 * Un déplacement normal ne finit ni ne passe au contact d'un ennemi : seule la charge y mène.
 * Retenu au contact, on peut se désengager en marchant : le nœud porte alors `desengagement`.
 */
export function casesDeplacement(etat, u) {
  if (!peutBouger(etat, u)) return new Map();
  const { marche, course, desengagement } = budgets(etat, u);
  const res = carte.chemins(etat.carte, etat.regles, u, course ?? marche, {
    bloquees: occupees(etat, u.id),
    interdites: casesAuContact(etat, campAdverse(u.camp)),
    grimpeur: Boolean(u.grimpeur),
  });
  res.delete(cle(u.q, u.r));
  for (const n of res.values()) {
    n.mode = n.cout <= marche ? 'marche' : 'course';
    if (desengagement) n.desengagement = true;
  }
  return res;
}

export function pourquoiPasDeCharge(etat, u) {
  const raison = pourquoiImmobile(etat, u);
  if (raison) return raison;
  if (retenu(etat, u)) return "déjà au contact d'un ennemi";
  if (u.tour.demi) return 'vient de se relever';
  return null;
}

export const peutCharger = (etat, u) => pourquoiPasDeCharge(etat, u) === null;

/** Meilleur chemin de charge vers un ennemi, dans la limite de `budget` mètres, ou null. */
export function cheminDeCharge(etat, u, e, budget) {
  const contact = new Set(voisins(e.q, e.r).map((v) => cle(v.q, v.r)));
  const interdites = casesAuContact(etat, campAdverse(u.camp));
  for (const k of contact) interdites.delete(k);
  const res = carte.chemins(etat.carte, etat.regles, u, budget, {
    bloquees: occupees(etat, u.id), interdites, arretSeulement: contact, grimpeur: Boolean(u.grimpeur),
  });
  let meilleure = null;
  for (const k of contact) {
    const n = res.get(k);
    if (n && (!meilleure || n.cout < meilleure.cout || (n.cout === meilleure.cout && n.tests < meilleure.tests))) meilleure = n;
  }
  if (!meilleure) return null;
  return { cible: e.id, arrivee: { q: meilleure.q, r: meilleure.r }, cout: meilleure.cout, tests: meilleure.tests, chemin: carte.etapesVers(res, cle(meilleure.q, meilleure.r)) };
}

export const porteeDeCharge = (etat, u) => u.profil.MV * C(etat).charge.multiplicateur;

/** Ennemis qu'un personnage peut charger : visibles, avec une case libre à leur contact à 2 × MV ou moins. */
export function ciblesCharge(etat, u) {
  if (!peutCharger(etat, u)) return [];
  const budget = porteeDeCharge(etat, u);
  const resultat = [];
  for (const e of presents(etat, campAdverse(u.camp))) {
    if (distance(u, e) - 1 > budget) continue;
    if (!carte.voit(etat.carte, etat.regles, u, e)) continue;
    const option = cheminDeCharge(etat, u, e, budget);
    if (option) resultat.push(option);
  }
  return resultat;
}

/** Pour l'interface : la charge est-elle possible, et sinon pourquoi ? Distance réelle comprise. */
export function analyseCharge(etat, u, e) {
  const portee = porteeDeCharge(etat, u);
  const raison = pourquoiPasDeCharge(etat, u);
  if (raison) return { possible: false, raison, portee };
  if (!carte.voit(etat.carte, etat.regles, u, e)) return { possible: false, raison: 'hors de vue', portee };
  const option = cheminDeCharge(etat, u, e, 4 * portee);
  if (!option) return { possible: false, raison: 'aucun chemin libre', portee };
  if (option.cout > portee) return { possible: false, raison: `trop loin : ${option.cout} m pour ${portee} m`, portee, metres: option.cout };
  return { possible: true, portee, metres: option.cout, option };
}

// ---------- Tir ----------

export function pourquoiPasDeTir(etat, u) {
  const a = armeDeTir(etat, u);
  if (!a) return "pas d'arme de tir";
  if (!surCarte(u)) return 'hors de combat';
  if (u.etat !== 'debout') return u.etat === 'a-terre' ? 'à terre' : 'sonné';
  if (u.fuite) return 'en fuite';
  if (u.tour.inactif) return 'vient de se reprendre';
  if (u.tour.tire) return 'a déjà tiré';
  if (u.tour.desengage) return "s'est désengagé";
  if (u.tour.couru) return 'a couru';
  if (u.tour.charge) return 'a chargé';
  if (auContact(etat, u)) return 'au corps à corps';
  if (a.codes.lente && u.tour.bouge) return `${a.nom.toLowerCase()} : ne tire pas après un déplacement`;
  return null;
}

export const peutTirer = (etat, u) => pourquoiPasDeTir(etat, u) === null;

/** Tout ce qu'il faut savoir avant de tirer sur une cible, ou { impossible } avec la raison. */
export function detailsTir(etat, u, cible) {
  const a = armeDeTir(etat, u);
  const regle = C(etat);
  if (!a) return { impossible: "pas d'arme de tir" };
  if (!surCarte(cible)) return { impossible: 'hors de combat' };
  const d = distance(u, cible);
  if (d > a.portee) return { impossible: `trop loin : ${d} m pour une portée de ${a.portee} m`, distance: d, portee: a.portee };
  if (auContact(etat, cible)) return { impossible: 'au corps à corps', distance: d, portee: a.portee };
  if (!carte.voit(etat.carte, etat.regles, u, cible)) return { impossible: 'hors de vue', distance: d, portee: a.portee };
  const base = R.seuilToucherTir(regle, u.profil.TIR);
  if (base == null) return { impossible: 'ne sait pas tirer' };
  const modificateurs = [];
  const couvert = carte.aCouvert(etat.carte, etat.regles, u, cible);
  if (couvert) modificateurs.push({ raison: 'couvert', valeur: regle.modificateursTir.couvert });
  const longue = d > a.portee / 2;
  if (longue && !a.codes['sans-malus']) modificateurs.push({ raison: 'longue portée', valeur: regle.modificateursTir.longuePortee });
  if (u.tour.bouge && !a.codes['sans-malus']) modificateurs.push({ raison: 'a bougé', valeur: regle.modificateursTir.tireurABouge });
  const seuil = R.borner(base - modificateurs.reduce((s, m) => s + m.valeur, 0));
  const tirs = a.codes.tirs && d <= Number(a.codes.tirs[1]) ? Number(a.codes.tirs[0]) : 1;
  const force = R.forceArme(a, u.profil.FOR);
  const blesser = R.seuilBlesser(regle, force, cible.profil.ROB);
  const sauvegarde = R.seuilSauvegarde(regle, sauvegardeBase(etat, cible), force, modSauvegarde(a));
  return {
    cible: cible.id, arme: a.id, distance: d, portee: a.portee, longue, couvert, seuil, modificateurs, tirs,
    force, blesser, sauvegarde, chance: 1 - (1 - R.chanceTotale(seuil, blesser, sauvegarde, regle.critique.de)) ** tirs,
  };
}

/** Cibles autorisées : l'ennemi visible le plus proche, ou un autre s'il est plus facile à toucher. */
export function ciblesTir(etat, u) {
  if (!peutTirer(etat, u)) return [];
  const toutes = presents(etat, campAdverse(u.camp)).map((e) => detailsTir(etat, u, e)).filter((t) => !t.impossible);
  if (!toutes.length) return [];
  const dmin = Math.min(...toutes.map((t) => t.distance));
  const seuilProche = Math.min(...toutes.filter((t) => t.distance === dmin).map((t) => t.seuil));
  return toutes.filter((t) => t.distance === dmin || t.seuil < seuilProche);
}

/** Pour l'interface : le tir sur cette cible est-il permis, et sinon pourquoi ? */
export function analyseTir(etat, u, cible) {
  const raison = pourquoiPasDeTir(etat, u);
  if (raison) return { possible: false, raison };
  const d = detailsTir(etat, u, cible);
  if (d.impossible) return { possible: false, raison: d.impossible, details: d };
  if (!ciblesTir(etat, u).some((t) => t.cible === cible.id)) {
    return { possible: false, raison: "il faut viser l'ennemi le plus proche, ou un plus facile à toucher", details: d };
  }
  return { possible: true, details: d };
}

// ---------- Corps à corps ----------

/** Chances d'une attaque au corps à corps avec une arme donnée. */
export function detailsCorps(etat, u, cible, arme, premierRound = false) {
  const regle = C(etat);
  let toucher;
  if (cible.etat === 'sonne') toucher = 'hors-de-combat';
  else if (cible.etat === 'a-terre') toucher = 'auto';
  else toucher = R.seuilToucherMelee(regle, u.profil.MEL, cible.profil.MEL);
  let force = R.forceArme(arme, u.profil.FOR);
  if (arme.codes['force-premier-round'] && !premierRound) force = u.profil.FOR;
  const blesser = R.seuilBlesser(regle, force, cible.profil.ROB);
  const sauvegarde = R.seuilSauvegarde(regle, sauvegardeBase(etat, cible), force, modSauvegarde(arme));
  let chance;
  if (toucher === 'hors-de-combat') chance = 1;
  else if (toucher === 'auto') chance = R.chanceTotale('auto', blesser, sauvegarde, regle.critique.de);
  else {
    // La parade de la cible annule un coup réussi si elle bat le jet de toucher.
    const p = parade(etat, cible);
    let reussi = R.chance(toucher);
    if (p.peut && !cible.paradeUtilisee) {
      let passe = 0;
      for (let de = toucher; de <= 6; de++) {
        const pare = (6 - de) / 6;
        const pareAvecRelance = p.relance ? 1 - (1 - pare) ** 2 : pare;
        passe += (1 / 6) * (1 - pareAvecRelance);
      }
      reussi = passe;
    }
    chance = reussi * R.chanceTotale('auto', blesser, sauvegarde, regle.critique.de);
  }
  return { cible: cible.id, arme: arme.id, toucher, force, blesser, sauvegarde, chance };
}
