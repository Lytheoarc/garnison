// Comportements de l'IA (étape 6). Chaque fonction lit l'état sans le modifier et rend une
// décision (charger, se déplacer, tirer) que le moteur contrôle comme l'action d'un joueur.
// Le style « joueur » fait jouer le groupe tout seul : simulation, tests, console.

import { cle, distance } from './hex.js';
import * as carte from './carte.js';
import * as Q from './requetes.js';
import * as K from './capacites.js';
import { effet, aEffet } from './effets.js';
import { atout } from './atouts.js';

/** Distance à laquelle un adversaire peut charger. */
const menace = (etat, e) => Q.porteeDeCharge(etat, e);

const styleDe = (u) => u.comportement ?? 'joueur';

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

/** Provocation (Boniment), ou rancune d'un ennemi juré : il ne vise que celui-là quand il le peut. */
const provocateur = (u) => effet(u, 'provocation')?.par ?? (atout(u, 'rancune') || null);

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
  // L'IA ne se désengage jamais : elle reste au corps à corps. Sauf un membre du groupe fragile, quand
  // un monstre arme un gros coup : il peut s'écarter sans risque.
  if (Q.retenu(etat, u)) {
    const m = style === 'joueur' ? Q.menaceSur(etat, u) : null;
    const force = m ? etat.regles.monstres?.liste[Q.combattant(etat, m.par)?.monstre?.id]?.coups.find((c) => c.id === m.coup)?.force ?? 0 : 0;
    if (force < 4 || u.pv > 1 || Q.ennemisAuContact(etat, u).some((e) => Q.actif(e) && !Q.armeUnCoup(etat, e))) return null;
  }
  const portee = Q.casesDeplacement(etat, u);
  if (!portee.size) return null;
  // Les ennemis ne voient pas les pièges ; ils ne marchent pas non plus dans le brouillard exprès.
  const adversaires = Q.presents(etat, Q.campAdverse(u.camp));
  if (!adversaires.length) return null;
  const ctx = {
    adversaires,
    allies: Q.presents(etat, u.camp).filter((a) => a.id !== u.id && Q.actif(a)),
    champ: champVers(etat, u, adversaires),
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
  if (meilleur === ici && noter === NOTES.brute) meilleur = posteDeCharge(etat, u, portee, ctx) ?? ici;
  if (meilleur === ici) return null;
  return { type: 'deplacer', id: u.id, q: meilleur.q, r: meilleur.r };
}

/**
 * Les distances jusqu'au contact des adversaires, par des montées à sa mesure : en marchant, car près d'un
 * ennemi on ne court pas. Si rien n'y mène ainsi, il compte sur une course pour grimper plus haut.
 */
function champVers(etat, u, adversaires) {
  const jusqua = (montee) => carte.champ(Q.carteDe(etat), etat.regles, adversaires, montee);
  if (Q.optionsDeMarche(u).sauteur) return jusqua(Infinity);
  const champ = jusqua(Math.max(u.profil.MV, etat.regles.etage));
  return champ.has(cle(u.q, u.r)) ? champ : jusqua(Math.max(u.profil.MV, Q.porteeDeCourse(etat, u)));
}

/**
 * Au pied d'une paroi, près d'un adversaire perché qu'il ne peut pas charger d'ici (il ne le voit pas, ou
 * le chemin est trop long) : la case la plus proche d'où il le pourra, ou null s'il n'est pas dans ce cas.
 */
function posteDeCharge(etat, u, portee, ctx) {
  const hauteur = (c) => carte.hauteurCase(etat.carte, c.q, c.r);
  const proches = ctx.adversaires.filter((a) => distance(a, u) <= Q.porteeDeCharge(etat, u) && Math.abs(hauteur(a) - hauteur(u)) > Q.C(etat).contact.ecart);
  const peutCharger = (n) => Q.ciblesCharge(etat, { ...u, q: n.q, r: n.r }).length > 0;
  if (!proches.length || peutCharger(u)) return null;
  const postes = [...portee.values()].filter((n) => !n.tests && peutCharger(n));
  const ecart = (n) => Math.min(...proches.map((a) => distance(a, n))) + distanceChamp(ctx, n) * 0.1;
  return postes.length ? postes.reduce((a, b) => (ecart(b) < ecart(a) ? b : a)) : null;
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
    // Sa troupe d'abord : il ne dépasse pas celui des siens qui est le plus avancé.
    const avance = Math.max(0, Math.min(...ctx.allies.map((a) => distanceChamp(ctx, a))) - distanceChamp(ctx, n));
    return proches * 3 - (enDanger(etat, ctx, n) ? 12 : 0) - Math.abs(distanceChamp(ctx, n) - retrait) * 0.5 - avance * 2 - n.tests * 3;
  },
  // Cherche une cible sans courir, à l'abri des charges.
  tireur: (etat, u, n, ctx) => {
    if (n.mode === 'course') return -1000;
    if (Q.menaceSur(etat, n)) return -60;
    return cibleDepuis(etat, u, n) * 20 - (enDanger(etat, ctx, n) ? 8 : 0) - distanceChamp(ctx, n) * 0.05 - n.tests * 3;
  },
  // Le groupe en jeu automatique : approche sans entrer dans la portée de charge des ennemis
  // qui chargent ; face à un chef ou à des tireurs qui restent en retrait, il va au contact.
  joueur: (etat, u, n, ctx) => {
    if (ctx.tireur) return NOTES.tireur(etat, u, n, ctx);
    const danger = enDangerDeCharge(etat, ctx, n);
    return (danger ? -50 : 0) - (Q.menaceSur(etat, n) ? 60 : 0) - distanceChamp(ctx, n) - n.tests * 3 - n.cout * 0.01;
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
const adversairesActifs = (etat, u) => Q.presents(etat, Q.campAdverse(u.camp)).filter((e) => Q.actif(e) && !e.leurre);
const procheDUnEnnemi = (etat, a, metres) => adversairesActifs(etat, a).some((e) => distance(e, a) <= metres);
const plusProche = (etat, u, c) => Math.min(99, ...adversairesActifs(etat, u).map((e) => distance(e, c)));
const menacePour = (etat, a) => Q.auContact(etat, a) || adversairesActifs(etat, a).some((e) => distance(e, a) <= Q.porteeDeCharge(etat, e) + 1);
const altere = (a) => (a.effets ?? []).some((e) => e.type === 'entrave');

/** Capacités laissées aux joueurs : déplacements, terrain délicat, sacrifices. */
const LAISSEES = new Set([
  'grappin', 'galerie', 'clignement', 'bond-de-la-bete', 'pas-de-l-ombre', 'barricade', 'mur-de-boucliers',
  'brume', 'permutation', 'repli-elfique', 'fouet-de-penitence', 'penitence-partagee',
  'tacticien', 'grand-duc', 'bond',
]);

/** Note d'une capacité pour le groupe : { note, action } ; une note nulle veut dire « pas maintenant ». */
function noterCapacite(etat, u, def) {
  if (LAISSEES.has(def.id)) return { note: 0 };
  const c = K.cibles(etat, u, def.id);
  const act = (extra = {}) => ({ type: 'capacite', id: u.id, capacite: def.id, ...extra });
  const un = (id) => Q.combattant(etat, id);
  const meilleur = (ids, note) => ids.reduce((m, id) => (note(un(id)) > note(un(m)) ? id : m), ids[0]);
  const ids = c.ids ?? [];
  switch (def.id) {
    case 'imposition-des-mains': case 'dernier-sacrement': case 'sels':
      return { note: ids.length ? 9 : 0, action: act({ cible: ids[0] }) };
    case 'pansement': case 'prendre-sur-soi': {
      const besoin = ids.filter((id) => altere(un(id)) || (def.id === 'pansement' && (un(id).etat === 'a-terre' || un(id).pv < un(id).profil.PV)));
      return { note: besoin.length ? 6 : 0, action: act({ cible: besoin[0] }) };
    }
    case 'hopital-de-campagne': {
      const n = c.touches.filter((id) => un(id).etat === 'a-terre').length;
      return { note: n ? 4 + 2 * n : 0, action: act() };
    }
    case 'ralliement': return { note: c.touches.length ? 10 : 0, action: act() };
    case 'manoeuvre': case 'brancard': {
      const exposes = ids.filter((id) => un(id).etat !== 'debout' || Q.ennemisAuContact(etat, un(id)).filter(Q.actif).length >= 2);
      return { note: exposes.length ? 4 : 0, action: act({ cible: exposes[0] }) };
    }
    case 'frappe-vive': return { note: Q.nombreAttaques(etat, u) === 1 && menacePour(etat, u) ? 2 : 0, action: act() };
    case 'casse-croute': return { note: 5, action: act() };
    case 'huile-d-affutage': return { note: Q.auContact(etat, u) && adversairesActifs(etat, u).some(important) ? 4 : 0, action: act() };
    case 'metamorphose': return { note: Q.auContact(etat, u) || Q.ciblesCharge(etat, u).length ? 5 : 0, action: act() };
    case 'exaltation': return { note: u.pv >= 2 && Q.auContact(etat, u) ? 4 : 0, action: act() };
    case 'cadavre-plante': case 'limier': case 'mort-debout': case 'charge-de-poudre': case 'piege-a-loup': case 'grilles-rouillees': {
      if (c.type !== 'cases' || !c.cases.length || !procheDUnEnnemi(etat, u, 12)) return { note: 0 };
      let lieux = c.cases;
      if (def.id === 'charge-de-poudre') lieux = lieux.filter((x) => !Q.presents(etat, u.camp).some((a) => distance(a, x) <= K.rayon(def) + 1));
      if (!lieux.length) return { note: 0 };
      const lieu = lieux.reduce((m, x) => (plusProche(etat, u, x) < plusProche(etat, u, m) ? x : m));
      return { note: ['limier', 'mort-debout'].includes(def.id) ? 6 : 3, action: act({ q: lieu.q, r: lieu.r }) };
    }
    case 'volee': {
      if (c.type !== 'cases') return { note: 0 };
      const note = (x) => K.ennemisDansZone(etat, u, def, x).length;
      const mieux = c.cases.reduce((m, x) => (m && note(m) >= note(x) ? m : x), null);
      return { note: mieux && note(mieux) >= 2 ? 2 * note(mieux) : 0, action: mieux && act({ q: mieux.q, r: mieux.r }) };
    }
    default: break;
  }
  switch (def.cible) {
    case 'soi': return { note: menacePour(etat, u) ? 3 : 0, action: act() };
    case 'allies': {
      const n = c.touches.filter((id) => procheDUnEnnemi(etat, un(id), 10)).length;
      return { note: n >= 2 ? n : 0, action: act() };
    }
    case 'ennemis': return { note: c.touches.length >= 2 ? 2 * c.touches.length : 0, action: act() };
    case 'allie': {
      const exposes = ids.filter((id) => menacePour(etat, un(id)));
      if (!exposes.length) return { note: 0 };
      return { note: 3, action: act({ cible: meilleur(exposes, (a) => Q.ennemisAuContact(etat, a).length) }) };
    }
    case 'ennemi': {
      if (!ids.length) return { note: 0 };
      if (K.a(def, 'tir') || K.a(def, 'jet')) {
        const chance = (e) => Q.detailsTir(etat, u, e, K.optionsDeTir(def)).chance + (important(e) ? 0.2 : 0);
        const note = def.limite === 'combat' ? (ids.some((id) => important(un(id))) ? 4 : 0) : 2.5;
        return { note, action: act({ cible: meilleur(ids, chance) }) };
      }
      return { note: 2, action: act({ cible: meilleur(ids, (e) => (important(e) ? 5 : 0) - distance(e, u)) }) };
    }
    case 'charge':
      return { note: ids.length ? 5 : 0, action: act({ cible: meilleur(ids, (e) => (important(e) ? 3 : 0) - distance(e, u) * 0.1) }) };
    default: return { note: 0 };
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
    const permises = def.cible === 'ennemi-contact' ? K.cibles(etat, u, id).ids : null;
    if (permises && !permises.length) continue;
    const visee = permises && !permises.includes(cible.id) ? Q.combattant(etat, permises[0]) : cible;
    const utile = {
      'danse-des-lames': cibles.length >= 2,
      'coup-de-queue': cibles.length >= 2,
      'coup-de-bouclier': cibles.length >= 2,
      bourrade: cibles.length >= 2 || important(visee),
      'arracher-l-armure': important(visee) && Q.sauvegardeBase(etat, visee) != null,
      menottes: true,
      matraque: true,
      feinte: true,
      'pic-perce-armure': Q.sauvegardeBase(etat, visee) != null,
      chatiment: important(visee),
      machoire: important(visee) || cibles.length === 1,
      griffe: Q.parade(etat, visee).peut,
      balayage: cibles.length >= 2,
      sonneur: Q.nombreAttaques(etat, u) === 1,
      'coup-de-grace': Q.nombreAttaques(etat, u) === 1 && important(visee),
    }[id];
    if (!utile) continue;
    return def.cible === 'tous' ? { capacite: id } : { cible: visee.id, capacite: id };
  }
  return { cible: cible.id };
}
