// Comportements de l'IA (étape 6). Chaque fonction lit l'état sans le modifier et rend une
// décision (charger, se déplacer, tirer) que le moteur contrôle comme l'action d'un joueur.
// Le style « joueur » fait jouer le groupe tout seul : simulation, tests, console.

import { cle, distance } from './hex.js';
import * as carte from './carte.js';
import * as Q from './requetes.js';

/** Distance à laquelle un adversaire peut charger : 2 × MV. */
const menace = (etat, e) => Q.porteeDeCharge(etat, e);

export const styleDe = (u) => u.comportement ?? 'joueur';

/** Décision d'un personnage pour une passe : 'charges', 'mouvements' ou 'tir'. */
export function decider(etat, id, passe) {
  const u = Q.combattant(etat, id);
  if (!u || !Q.surCarte(u) || !Q.actif(u)) return null;
  const style = styleDe(u);
  if (passe === 'charges') return deciderCharge(etat, u, style);
  if (passe === 'mouvements') return deciderMouvement(etat, u, style);
  if (passe === 'tir') return deciderTir(etat, u);
  return null;
}

/** Une proie : un ennemi à terre, sonné, ou déjà au contact d'un allié. */
function estProie(etat, cible) {
  return cible.etat !== 'debout' || Q.ennemisAuContact(etat, cible).length > 0;
}

function deciderCharge(etat, u, style) {
  const options = Q.ciblesCharge(etat, u);
  if (!options.length) return null;
  const allies = Q.presents(etat, u.camp).filter((a) => a.id !== u.id && Q.actif(a));
  const tireAvant = Q.armeDeTir(etat, u) && Q.ciblesTir(etat, u).length > 0;
  let retenues = options;
  if (style === 'chef' && allies.length) retenues = options.filter((o) => estProie(etat, Q.combattant(etat, o.cible)));
  if (style === 'tireur') retenues = options.filter((o) => Q.combattant(etat, o.cible).etat !== 'debout');
  if (style === 'joueur' && tireAvant) retenues = options.filter((o) => estProie(etat, Q.combattant(etat, o.cible)));
  if (!retenues.length) return null;
  const note = (o) => {
    const cible = Q.combattant(etat, o.cible);
    const arme = Q.armesMelee(etat, u)[0];
    const chance = Q.detailsCorps(etat, u, cible, arme, true).chance;
    // Les brutes et les bêtes foncent sur le plus proche ; les autres choisissent la proie.
    if (style === 'brute' || style === 'bete' || style === 'gardien') return -o.tests * 100 - o.cout + chance;
    return (estProie(etat, cible) ? 10 : 0) + chance * 5 - o.tests * 3 - o.cout * 0.1;
  };
  const meilleure = retenues.reduce((a, b) => (note(b) > note(a) ? b : a));
  return { type: 'charger', id: u.id, cible: meilleure.cible };
}

function deciderMouvement(etat, u, style) {
  // L'IA ne se désengage jamais : elle reste au corps à corps.
  if (Q.retenu(etat, u)) return null;
  const portee = Q.casesDeplacement(etat, u);
  if (!portee.size) return null;
  const adversaires = Q.presents(etat, Q.campAdverse(u.camp));
  if (!adversaires.length) return null;
  const ctx = {
    adversaires,
    allies: Q.presents(etat, u.camp).filter((a) => a.id !== u.id && Q.actif(a)),
    champ: carte.champ(etat.carte, etat.regles, adversaires),
    tireur: Boolean(Q.armeDeTir(etat, u)),
  };
  let choix = style;
  if (choix === 'chef' && !ctx.allies.length) choix = 'brute';
  if (choix === 'tireur' && !ctx.tireur) choix = 'brute';
  if ((choix === 'tireur' || (choix === 'joueur' && ctx.tireur)) && Q.ciblesTir(etat, u).length) return null;
  const noter = NOTES[choix] ?? NOTES.brute;
  const ici = { q: u.q, r: u.r, cout: 0, tests: 0, mode: 'reste' };
  let meilleur = ici;
  let note = noter(etat, u, ici, ctx);
  for (const n of portee.values()) {
    const v = noter(etat, u, n, ctx);
    if (v > note + 1e-9) { meilleur = n; note = v; }
  }
  if (meilleur === ici) return null;
  return { type: 'deplacer', id: u.id, q: meilleur.q, r: meilleur.r };
}

const distanceChamp = (ctx, n) => ctx.champ.get(cle(n.q, n.r)) ?? 99;
const enDanger = (etat, ctx, n) => ctx.adversaires.some((a) => Q.actif(a) && distance(a, n) <= menace(etat, a) + 1);
/** Adversaires qui chargent d'eux-mêmes : il vaut la peine de les attendre hors de portée. */
const CHARGEURS = new Set(['brute', 'bete', 'gardien', 'joueur']);
const enDangerDeCharge = (etat, ctx, n) => ctx.adversaires.some((a) => Q.actif(a) && CHARGEURS.has(styleDe(a)) && distance(a, n) <= menace(etat, a) + 1);

/** A-t-on une cible de tir depuis la case n (après y avoir marché) ? */
function cibleDepuis(etat, u, n) {
  const fictif = { ...u, q: n.q, r: n.r, tour: { ...u.tour, bouge: n.mode !== 'reste' } };
  let mieux = 0;
  for (const e of Q.presents(etat, Q.campAdverse(u.camp))) {
    const d = Q.detailsTir(etat, fictif, e);
    if (!d.impossible) mieux = Math.max(mieux, d.chance);
  }
  return mieux;
}

const NOTES = {
  // Fonce vers l'adversaire le plus proche, en courant s'il le peut.
  brute: (etat, u, n, ctx) => -distanceChamp(ctx, n) - n.tests * 3 - n.cout * 0.01,
  // Reste juste hors de portée de charge de l'adversaire, près de ses alliés pour leur prêter son Sang-froid.
  chef: (etat, u, n, ctx) => {
    const proches = ctx.allies.filter((a) => distance(a, n) <= Q.C(etat).meneur.portee).length;
    const retrait = Math.max(...ctx.adversaires.map((a) => menace(etat, a))) + 1;
    return proches * 3 - (enDanger(etat, ctx, n) ? 12 : 0) - Math.abs(distanceChamp(ctx, n) - retrait) * 0.5 - n.tests * 3;
  },
  // Cherche une cible sans courir, à l'abri des charges.
  tireur: (etat, u, n, ctx) => {
    if (n.mode === 'course') return -1000;
    return cibleDepuis(etat, u, n) * 20 - (enDanger(etat, ctx, n) ? 8 : 0) - distanceChamp(ctx, n) * 0.05 - n.tests * 3;
  },
  // Le groupe en jeu automatique : approche sans entrer dans la portée de charge des ennemis
  // qui chargent ; face à un chef ou à des tireurs qui restent en retrait, il va au contact.
  joueur: (etat, u, n, ctx) => {
    if (ctx.tireur) return NOTES.tireur(etat, u, n, ctx);
    const danger = enDangerDeCharge(etat, ctx, n);
    return (danger ? -50 : 0) - distanceChamp(ctx, n) - n.tests * 3 - n.cout * 0.01;
  },
};
NOTES.bete = NOTES.brute;
NOTES.gardien = NOTES.brute;

function deciderTir(etat, u) {
  const options = Q.ciblesTir(etat, u);
  if (!options.length) return null;
  const meilleure = options.reduce((a, b) => (b.chance > a.chance || (b.chance === a.chance && b.distance < a.distance) ? b : a));
  return { type: 'tirer', id: u.id, cible: meilleure.cible };
}

/** Cible d'un coup au corps à corps : sonnée d'abord, puis à terre, puis la plus facile à blesser. */
export function choisirCibleMelee(etat, u, cibles) {
  const arme = Q.armesMelee(etat, u)[0];
  let meilleure = null;
  let note = -Infinity;
  for (const c of cibles) {
    const d = Q.detailsCorps(etat, u, c, arme, u.tour.engage);
    const v = (c.etat === 'sonne' ? 3 : c.etat === 'a-terre' ? 2 : 0) + d.chance;
    if (v > note) { meilleure = c; note = v; }
  }
  return meilleure;
}
