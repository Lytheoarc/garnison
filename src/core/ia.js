// Comportements de l'IA (étape 6). Chaque fonction lit l'état sans le modifier et rend une
// décision (charger, se déplacer, tirer) que le moteur contrôle comme l'action d'un joueur.
// Le style « joueur » fait jouer le groupe tout seul : simulation, tests, console.

import { cle, distance } from './hex.js';
import * as carte from './carte.js';
import * as Q from './requetes.js';
import * as K from './capacites.js';
import { effet, aEffet } from './effets.js';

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

/** Défi : un ennemi provoqué ne vise que le spadassin quand il le peut. */
const provocateur = (u) => effet(u, 'defi')?.par ?? null;

function deciderCharge(etat, u, style) {
  const options = Q.ciblesCharge(etat, u);
  if (!options.length) return null;
  const defi = provocateur(u);
  if (defi && options.some((o) => o.cible === defi)) return { type: 'charger', id: u.id, cible: defi };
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
  // Les ennemis ne voient pas les pièges ; ils ne marchent pas non plus dans le brouillard exprès.
  const adversaires = Q.presents(etat, Q.campAdverse(u.camp));
  if (!adversaires.length) return null;
  const ctx = {
    adversaires,
    allies: Q.presents(etat, u.camp).filter((a) => a.id !== u.id && Q.actif(a)),
    champ: carte.champ(Q.carteDe(etat), etat.regles, adversaires),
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
  const defi = provocateur(u);
  if (defi && options.some((o) => o.cible === defi)) return { type: 'tirer', id: u.id, cible: defi };
  const meilleure = options.reduce((a, b) => (b.chance > a.chance || (b.chance === a.chance && b.distance < a.distance) ? b : a));
  return { type: 'tirer', id: u.id, cible: meilleure.cible };
}

/** Cible d'un coup au corps à corps : sonnée d'abord, puis à terre, puis la plus facile à blesser. */
export function choisirCibleMelee(etat, u, cibles) {
  const defi = provocateur(u);
  if (defi && cibles.some((c) => c.id === defi)) return cibles.find((c) => c.id === defi);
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

// ---------- Capacités du groupe en jeu automatique ----------

const important = (e) => e.rang === 'chef' || e.rang === 'heros';
const adversairesActifs = (etat, u) => Q.presents(etat, Q.campAdverse(u.camp)).filter(Q.actif);
const procheDUnEnnemi = (etat, a, metres) => adversairesActifs(etat, a).some((e) => distance(e, a) <= metres);
const plusProche = (etat, u, c) => Math.min(99, ...adversairesActifs(etat, u).map((e) => distance(e, c)));

/** Note d'une capacité pour le groupe : { note, action } ; une note nulle veut dire « pas maintenant ». */
function noterCapacite(etat, u, def) {
  const c = K.cibles(etat, u, def.id);
  const action = (extra = {}) => ({ type: 'capacite', id: u.id, capacite: def.id, ...extra });
  const unite = (id) => Q.combattant(etat, id);
  const meilleure = (ids, note) => ids.reduce((m, id) => (note(unite(id)) > note(unite(m)) ? id : m), ids[0]);
  switch (def.id) {
    case 'riposte': {
      const menace = Q.auContact(etat, u) || adversairesActifs(etat, u).some((e) => distance(e, u) <= Q.porteeDeCharge(etat, e) + 1);
      return { note: menace ? 5 : 0, action: action() };
    }
    case 'cri-de-meute': case 'benediction': {
      const n = c.touches.filter((id) => procheDUnEnnemi(etat, unite(id), 10)).length;
      return { note: n >= 2 ? n : 0, action: action() };
    }
    case 'ralliement': {
      const fuyards = c.touches.filter((id) => unite(id).fuite).length;
      return { note: fuyards ? 10 : 0, action: action() };
    }
    case 'hurlement': case 'lumiere-aveuglante':
      return { note: c.touches.length >= 2 ? 2 * c.touches.length : 0, action: action() };
    case 'imposition-des-mains': case 'dernier-sacrement':
      return { note: c.ids.length ? 9 : 0, action: action({ cible: c.ids[0] }) };
    case 'garde': {
      const exposes = c.ids.filter((id) => Q.auContact(etat, unite(id)));
      if (!exposes.length) return { note: 0 };
      return { note: 4, action: action({ cible: meilleure(exposes, (a) => Q.ennemisAuContact(etat, a).length) }) };
    }
    case 'defi': {
      if (!c.ids.length || !procheDUnEnnemi(etat, u, 4)) return { note: 0 };
      return { note: 3, action: action({ cible: meilleure(c.ids, (e) => (important(e) ? 10 : 0) + e.profil.MEL - distance(e, u) * 0.1) }) };
    }
    case 'chien-de-chasse': case 'piege-a-loup': {
      if (!c.cases.length || !procheDUnEnnemi(etat, u, def.id === 'piege-a-loup' ? 10 : 16)) return { note: 0 };
      const lieu = c.cases.reduce((m, x) => (plusProche(etat, u, x) < plusProche(etat, u, m) ? x : m));
      return { note: def.id === 'chien-de-chasse' ? 6 : 3, action: action({ q: lieu.q, r: lieu.r }) };
    }
    case 'saut-du-loup': case 'charge-ecrasante': {
      if (!c.ids.length) return { note: 0 };
      if (def.id === 'saut-du-loup' && Q.ciblesCharge(etat, u).length) return { note: 0 };
      return { note: 5, action: action({ cible: meilleure(c.ids, (e) => (important(e) ? 3 : 0) - distance(e, u) * 0.1) }) };
    }
    case 'tir-vise': case 'fleche-sifflante': case 'fleches-dentelees': {
      if (!c.ids.length) return { note: 0 };
      const chance = (e) => Q.detailsTir(etat, u, e, K.optionsDeTir(def)).chance + (important(e) ? 0.2 : 0);
      const bonus = { 'tir-vise': 3, 'fleche-sifflante': 2, 'fleches-dentelees': 2.5 }[def.id];
      return { note: bonus, action: action({ cible: meilleure(c.ids, chance) }) };
    }
    case 'flechette-de-sommeil': {
      const vises = c.ids.filter((id) => important(unite(id)));
      return { note: vises.length ? 4 : 0, action: action({ cible: vises[0] }) };
    }
    case 'lacet': {
      const chargeurs = c.ids.filter((id) => {
        const e = unite(id);
        return Q.actif(e) && Q.presents(etat, u.camp).some((a) => distance(a, e) <= Q.porteeDeCharge(etat, e) + 1);
      });
      return { note: chargeurs.length ? 3 : 0, action: action({ cible: chargeurs[0] }) };
    }
    case 'volee': {
      let mieux = null;
      for (const x of c.cases) {
        const n = K.ennemisDeVolee(etat, u, def, x).length;
        if (!mieux || n > mieux.n) mieux = { n, x };
      }
      return { note: mieux && mieux.n >= 2 ? 2 * mieux.n : 0, action: mieux && action({ q: mieux.x.q, r: mieux.x.r }) };
    }
    default:
      // Pas de l'ombre, grappin, mur de boucliers, fumigène : laissés aux joueurs.
      return { note: 0 };
  }
}

/** Capacité que le groupe utilise maintenant pour ce champion, ou null. */
export function deciderCapacite(etat, u) {
  if (!u.capacites || !Q.actif(u)) return null;
  let choix = null;
  for (const c of u.capacites) {
    const def = K.definition(etat, c.id);
    if (!def || def.phase === 'corps-a-corps' || !K.disponibilite(etat, u, c.id).ok) continue;
    const { note, action } = noterCapacite(etat, u, def);
    if (note > 0 && action && (!choix || note > choix.note)) choix = { note, action };
  }
  return choix?.action ?? null;
}

/** Le coup d'un champion du groupe : une cible, et une capacité de corps à corps si elle sert. */
export function deciderCoup(etat, u, choix) {
  const cibles = choix.cibles.map((id) => Q.combattant(etat, id));
  const cible = choisirCibleMelee(etat, u, cibles);
  for (const id of choix.capacites ?? []) {
    const def = K.definition(etat, id);
    const ok = {
      'lame-dansante': cibles.length >= 2,
      'coup-de-bouclier': cibles.length >= 2 && cible.etat === 'debout',
      'croc-en-jambe': cible.etat === 'debout',
      'coup-au-coeur': important(cible) || cible.profil.ROB >= 4,
      frenesie: true,
      chatiment: true,
    }[id];
    if (!ok) continue;
    if (def.cible === 'ennemi-contact' && !K.cibles(etat, u, id).ids.includes(cible.id)) continue;
    return { cible: cible.id, capacite: id };
  }
  return { cible: cible.id };
}
