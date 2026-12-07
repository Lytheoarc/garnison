// Moteur du combat (étapes 4 à 6 bis) : tours des deux camps, phases, déplacements, charges, tir,
// corps à corps, blessures, moral, capacités des champions et fin du combat.
//
// Un round : le tour des joueurs, puis celui des ennemis. Chaque tour suit cinq phases :
// récupération, charges, mouvement, tir, corps à corps. Pendant les charges, le mouvement et le tir
// des joueurs, le moteur attend leurs actions puis leur « Prêt » (etat.attente = 'joueurs') ; une
// phase où personne ne peut rien faire passe d'office. Tout le reste
// (récupération, tour ennemi, coups au corps à corps) se déroule pas à pas avec l'action
// « avancer » (etat.attente = 'auto'), pour que l'interface puisse animer chaque pas.
// Quand vient son coup au corps à corps, un joueur choisit sa cible s'il en a plusieurs, et une
// capacité de corps à corps s'il en a une prête (etat.attente = 'choix').
//
// Les fonctions publiques sont pures : elles rendent un nouvel état et des événements.

import { Tirage } from './des.js';
import { cle, distance, DIRECTIONS } from './hex.js';
import * as carte from './carte.js';
import * as R from './regles.js';
import * as Q from './requetes.js';
import * as K from './capacites.js';
import { effet, aEffet, aCapacite, ajouterEffet, retirerEffet, retirerEffetsEchus, finDans, recalculerProfil, modsDe } from './effets.js';
import { decider, choisirCibleMelee } from './ia.js';

export const VERSION_ETAT = 4;
export const PHASES = ['recuperation', 'charges', 'mouvement', 'tir', 'corps-a-corps'];
export const NOMS_PHASES = { recuperation: 'Récupération', charges: 'Charges', mouvement: 'Mouvement', tir: 'Tir', 'corps-a-corps': 'Corps à corps' };
const GRAVITE = { debout: 0, 'a-terre': 1, sonne: 2, 'hors-de-combat': 3 };

export const tourVide = () => ({
  bouge: false, couru: false, charge: false, tire: false, demi: false, releve: false, engage: false, inactif: false,
  desengage: false, grappin: false, arrive: false,
});

// ---------- Outils internes ----------

function refus(etat, raison) {
  return { etat, evenements: [{ type: 'refus', raison }] };
}

/** Copie de travail : tout est cloné sauf la carte et les règles, qui ne changent jamais en combat. */
function ouvrir(etat) {
  const { carte: plan, regles, ...reste } = etat;
  const s = structuredClone(reste);
  s.carte = plan;
  s.regles = regles;
  s.terrain ??= { murs: [], brouillard: [], pieges: [] };
  return { s, t: new Tirage(etat.alea), ev: [] };
}

function fermer(x) {
  verifierFin(x);
  x.s.alea = x.t.alea;
  return { etat: x.s, evenements: x.ev };
}

const C = (s) => s.regles.combat;
const deuxDes = (t) => [t.d6(), t.d6()];

// ---------- Point d'entrée ----------

export function appliquerCombat(etat, action) {
  if (etat.issue && action.type !== 'console') return refus(etat, 'le combat est terminé');
  switch (action.type) {
    case 'deplacer': return deplacer(etat, action);
    case 'charger': return charger(etat, action);
    case 'tirer': return tirer(etat, action);
    case 'capacite': return capacite(etat, action);
    case 'pret': return pret(etat, action);
    case 'choisir': return choisir(etat, action);
    case 'se-replier': return seReplier(etat, action);
    case 'avancer': return avancer(etat);
    case 'console': return commandeConsole(etat, action);
    default: return refus(etat, `action inconnue : ${action.type}`);
  }
}

/** Lance le combat : premier tour des joueurs, jusqu'à ce qu'ils aient la main. */
export function demarrer(etat) {
  const x = ouvrir(etat);
  Object.assign(x.s, { round: 1, camp: 'joueurs', phase: 'recuperation' });
  debutPhase(x);
  enchainer(x);
  for (let garde = 0; x.s.attente === 'auto' && !x.s.issue && garde < 50; garde++) {
    if (x.s.file.length) executer(x, x.s.file.shift());
    enchainer(x);
  }
  x.s.alea = x.t.alea;
  return x.s;
}

// ---------- Actions des joueurs ----------

function controlerJoueur(etat, action, phase) {
  if (etat.camp !== 'joueurs' || etat.attente !== 'joueurs') return "ce n'est pas aux joueurs d'agir";
  if (etat.phase !== phase) return `impossible en phase de ${NOMS_PHASES[etat.phase].toLowerCase()}`;
  const u = Q.combattant(etat, action.id);
  if (!u || u.camp !== 'joueurs') return 'personnage inconnu';
  if (action.joueur && u.joueur !== action.joueur) return `${u.nom} est mené par un autre joueur`;
  if (etat.prets[u.joueur]) return 'déjà prêt pour cette phase';
  return null;
}

function deplacer(etat, action) {
  const erreur = controlerJoueur(etat, action, 'mouvement');
  if (erreur) return refus(etat, erreur);
  const u = Q.combattant(etat, action.id);
  const raison = Q.pourquoiImmobile(etat, u);
  if (raison) return refus(etat, `${u.nom} : ${raison}`);
  const portee = Q.casesDeplacement(etat, u);
  const k = cle(action.q, action.r);
  if (!portee.has(k)) return refus(etat, 'case hors de portée');
  const x = ouvrir(etat);
  deplacerUnite(x, Q.combattant(x.s, u.id), portee, k);
  return fermer(x);
}

function charger(etat, action) {
  const erreur = controlerJoueur(etat, action, 'charges');
  if (erreur) return refus(etat, erreur);
  const u = Q.combattant(etat, action.id);
  const cible = Q.combattant(etat, action.cible);
  if (!cible || cible.camp === u.camp) return refus(etat, 'cible inconnue');
  const analyse = Q.analyseCharge(etat, u, cible);
  if (!analyse.possible) return refus(etat, `charge impossible : ${analyse.raison}`);
  const x = ouvrir(etat);
  chargerUnite(x, Q.combattant(x.s, u.id), analyse.option);
  return fermer(x);
}

function tirer(etat, action) {
  const erreur = controlerJoueur(etat, action, 'tir');
  if (erreur) return refus(etat, erreur);
  const u = Q.combattant(etat, action.id);
  const cible = Q.combattant(etat, action.cible);
  if (!cible || cible.camp === u.camp) return refus(etat, 'cible inconnue');
  const analyse = Q.analyseTir(etat, u, cible);
  if (!analyse.possible) return refus(etat, `tir impossible : ${analyse.raison}`);
  const x = ouvrir(etat);
  tirerUnite(x, Q.combattant(x.s, u.id), analyse.details);
  return fermer(x);
}

function pret(etat, action) {
  if (etat.attente !== 'joueurs') return refus(etat, 'rien à valider pour le moment');
  const j = action.joueur ?? etat.joueurs[0].id;
  if (!(j in etat.prets)) return refus(etat, `joueur inconnu : ${j}`);
  const x = ouvrir(etat);
  x.s.prets[j] = action.pret !== false;
  x.ev.push({ type: 'pret', joueur: j, pret: x.s.prets[j] });
  if (Object.values(x.s.prets).every(Boolean)) {
    phaseSuivante(x);
    enchainer(x);
  }
  return fermer(x);
}

/** Le coup d'un joueur au corps à corps : une cible, et peut-être une capacité de corps à corps. */
function choisir(etat, action) {
  if (etat.attente !== 'choix' || !etat.choix) return refus(etat, 'aucun choix en attente');
  if (action.joueur && action.joueur !== etat.choix.joueur) return refus(etat, 'ce choix revient à un autre joueur');
  const u = Q.combattant(etat, etat.choix.id);
  const def = action.capacite ? K.definition(etat, action.capacite) : null;
  if (action.capacite && (!def || !(etat.choix.capacites ?? []).includes(def.id))) return refus(etat, 'capacité impossible à ce coup');
  if (def) {
    const erreur = K.controlerCible(etat, u, def, action);
    if (erreur) return refus(etat, `${def.nom} : ${erreur}`);
  }
  const sansCible = def && def.cible === 'aucune';
  if (action.cible != null && !etat.choix.cibles.includes(action.cible)) return refus(etat, "cette cible n'est pas au contact");
  if (action.cible == null && !sansCible && etat.choix.cibles.length > 1) return refus(etat, 'choisir une cible');
  const x = ouvrir(etat);
  const etape = x.s.file.shift();
  x.s.attente = 'auto';
  x.s.choix = null;
  const v = Q.combattant(x.s, etape.id);
  const autres = Q.ennemisAuContact(x.s, v);
  const cible = action.cible != null ? Q.combattant(x.s, action.cible) : (autres.length === 1 ? autres[0] : choisirCibleMelee(x.s, v, autres));
  if (def) {
    employer(x, v, def, { cible: def.cible === 'aucune' ? null : cible?.id });
    COUPS_SPECIAUX[def.id](x, v, def, cible);
  } else frapper(x, v, cible);
  verifierFin(x);
  enchainer(x);
  return fermer(x);
}

function seReplier(etat, action) {
  const j = action.joueur ?? etat.joueurs[0].id;
  if (!etat.joueurs.some((h) => h.id === j)) return refus(etat, `joueur inconnu : ${j}`);
  const x = ouvrir(etat);
  x.s.replis[j] = action.replier !== false;
  x.ev.push({ type: 'repli', joueur: j, replier: x.s.replis[j] });
  if (x.s.joueurs.every((h) => x.s.replis[h.id])) finir(x, { vainqueur: 'ennemis', raison: 'repli' });
  return fermer(x);
}

/**
 * Console de l'hôte : termine un combat bloqué, ou donne aux champions toutes leurs capacités
 * pour les essais (« capacites »), ou les recharge (« recharger »). Chaque usage est noté au journal.
 */
function commandeConsole(etat, action) {
  if (etat.issue) return refus(etat, 'le combat est déjà terminé');
  const champions = (s) => s.combattants.filter((u) => u.capacites);
  const x = ouvrir(etat);
  switch (action.commande) {
    case 'victoire':
      x.ev.push({ type: 'console', commande: action.commande });
      finir(x, { vainqueur: 'joueurs', raison: 'console' });
      break;
    case 'repli':
      x.ev.push({ type: 'console', commande: action.commande });
      finir(x, { vainqueur: 'ennemis', raison: 'repli' });
      break;
    case 'capacites':
      for (const u of champions(x.s)) {
        for (const c of u.capacites) c.debloquee = true;
        recalculerProfil(u, x.s.regles);
      }
      x.ev.push({ type: 'console', commande: action.commande });
      break;
    case 'recharger':
      for (const u of champions(x.s)) {
        for (const c of u.capacites) { c.pret = 0; c.utilisee = false; }
        u.capaciteCeTour = false;
      }
      x.ev.push({ type: 'console', commande: action.commande });
      break;
    default:
      return refus(etat, `commande inconnue : ${action.commande}`);
  }
  return fermer(x);
}

// ---------- Déroulement automatique ----------

/** Fait un pas du déroulement automatique : au moins un événement, ou la main rendue aux joueurs. */
function avancer(etat) {
  if (etat.attente !== 'auto') return refus(etat, 'rien à faire avancer');
  const x = ouvrir(etat);
  do {
    if (x.s.file.length) executer(x, x.s.file.shift());
    verifierFin(x);
    enchainer(x);
  } while (!x.ev.length && x.s.attente === 'auto' && !x.s.issue);
  return fermer(x);
}

function enchainer(x) {
  while (!x.s.issue && x.s.attente === 'auto' && x.s.file.length === 0) phaseSuivante(x);
}

function phaseSuivante(x) {
  const { s, ev } = x;
  s.prets = {};
  const i = PHASES.indexOf(s.phase);
  if (i < PHASES.length - 1) s.phase = PHASES[i + 1];
  else {
    if (s.camp === 'joueurs') s.camp = 'ennemis';
    else {
      if (s.round >= C(s).roundsMax) {
        finir(x, issueAuDernierRound(s));
        return;
      }
      s.round += 1;
      s.camp = 'joueurs';
    }
    s.phase = 'recuperation';
  }
  ev.push({ type: 'phase', camp: s.camp, phase: s.phase, round: s.round });
  debutPhase(x);
}

/** Prépare la file des pas automatiques de la phase qui commence. */
function debutPhase(x) {
  const { s } = x;
  s.file = [];
  s.choix = null;
  s.attente = 'auto';
  const camp = s.camp;
  const miens = Q.presents(s, camp);
  if (s.phase === 'recuperation') {
    for (const u of s.combattants) {
      u.capaciteCeTour = false;
      if (u.camp === camp) u.tour = tourVide();
      else { u.tour.engage = false; u.tour.releve = false; }
    }
    expirer(x);
    if (doitTesterDeroute(s, camp)) s.file.push({ type: 'deroute', camp });
    for (const u of miens) if (aEffet(u, 'saigne')) s.file.push({ type: 'saignement', id: u.id });
    for (const u of miens) if (u.fuite || u.etat !== 'debout') s.file.push({ type: 'recuperation', id: u.id });
  } else if (s.phase === 'charges') {
    if (camp === 'joueurs') s.file.push({ type: 'main' });
    else for (const u of ordreIA(s, miens)) s.file.push({ type: 'ia', id: u.id, passe: 'charges' });
  } else if (s.phase === 'mouvement') {
    for (const u of miens) if (u.fuite && u.etat === 'debout') s.file.push({ type: 'fuite', id: u.id });
    if (camp === 'joueurs') s.file.push({ type: 'main' });
    else for (const u of ordreIA(s, miens)) s.file.push({ type: 'ia', id: u.id, passe: 'mouvements' });
  } else if (s.phase === 'tir') {
    if (camp === 'joueurs') s.file.push({ type: 'main' });
    else for (const u of ordreIA(s, miens)) if (Q.armeDeTir(s, u)) s.file.push({ type: 'ia', id: u.id, passe: 'tir' });
  } else {
    for (const u of s.combattants) u.parades = 0;
    s.file = ordreDesCoups(x);
    if (s.file.length) s.file.push({ type: 'seuls' });
  }
}

/** Au début du tour d'un camp : les effets et le terrain posés pour finir à ce moment disparaissent. */
function expirer(x) {
  const { s, ev } = x;
  for (const u of s.combattants) {
    for (const e of retirerEffetsEchus(u, s.camp, s.round, s.regles)) ev.push({ type: 'effet-fin', id: u.id, effet: e.type, source: e.source });
  }
  const echu = (o) => o.fin && o.fin.camp === s.camp && o.fin.round <= s.round;
  const { murs = [], brouillard = [] } = s.terrain;
  if (murs.some(echu) || brouillard.some(echu)) {
    for (const o of murs.filter(echu)) ev.push({ type: 'terrain-fin', nature: 'mur', source: o.source, cases: o.cases });
    for (const o of brouillard.filter(echu)) ev.push({ type: 'terrain-fin', nature: 'brouillard', source: o.source, cases: o.cases });
    s.terrain = { ...s.terrain, murs: murs.filter((o) => !echu(o)), brouillard: brouillard.filter((o) => !echu(o)) };
  }
}

/** L'IA joue ses personnages du plus proche au plus loin de l'adversaire. */
function ordreIA(s, unites) {
  const adversaires = Q.presents(s, Q.campAdverse(s.camp));
  const proche = (u) => (adversaires.length ? Math.min(...adversaires.map((a) => distance(a, u))) : 0);
  return [...unites].sort((a, b) => proche(a) - proche(b) || (a.id < b.id ? -1 : 1));
}

function executer(x, etape) {
  switch (etape.type) {
    case 'deroute': return testDeroute(x, etape.camp);
    case 'saignement': return saigner(x, Q.combattant(x.s, etape.id));
    case 'recuperation': return recuperer(x, Q.combattant(x.s, etape.id));
    case 'fuite': {
      const u = Q.combattant(x.s, etape.id);
      if (u && Q.surCarte(u) && u.fuite && u.etat === 'debout') fuir(x, u);
      return undefined;
    }
    case 'main': return donnerLaMain(x);
    case 'ia': return jouerIA(x, etape);
    case 'coup': return executerCoup(x, etape);
    case 'seuls': return testsSeulContrePlusieurs(x);
    default: return undefined;
  }
}

/** Les joueurs ont la main. Un joueur sans rien à faire dans la phase est prêt d'office. */
function donnerLaMain(x) {
  const { s, ev } = x;
  s.prets = {};
  for (const j of s.joueurs) s.prets[j.id] = !joueurPeutAgir(s, j.id);
  if (Object.values(s.prets).every(Boolean)) {
    s.prets = {};
    ev.push({ type: 'phase-passee', camp: s.camp, phase: s.phase });
    return;
  }
  s.attente = 'joueurs';
  ev.push({ type: 'main', camp: s.camp, phase: s.phase });
}

/**
 * Un joueur a-t-il encore une action possible dans la phase ? Se désengager compte, une capacité
 * de la phase aussi ; celles de toute la main comptent dans la phase de mouvement.
 */
export function joueurPeutAgir(s, j) {
  const unites = Q.presents(s, 'joueurs').filter((u) => u.joueur === j);
  const capacite = (u) => K.utilisablesEnPhase(s, u, s.phase).length > 0;
  if (s.phase === 'charges') return unites.some((u) => Q.ciblesCharge(s, u).length > 0 || capacite(u));
  if (s.phase === 'mouvement') return unites.some((u) => Q.peutBouger(s, u) || capacite(u));
  if (s.phase === 'tir') return unites.some((u) => Q.ciblesTir(s, u).length > 0 || capacite(u));
  return false;
}

function jouerIA(x, etape) {
  const { s } = x;
  const u = Q.combattant(s, etape.id);
  if (!u || !Q.surCarte(u) || !Q.actif(u)) return;
  const choix = decider(s, u.id, etape.passe);
  if (!choix) return;
  if (choix.type === 'charger') {
    const analyse = Q.analyseCharge(s, u, Q.combattant(s, choix.cible));
    if (analyse.possible) chargerUnite(x, u, analyse.option);
  } else if (choix.type === 'deplacer') {
    const portee = Q.casesDeplacement(s, u);
    const k = cle(choix.q, choix.r);
    if (portee.has(k)) deplacerUnite(x, u, portee, k);
  } else if (choix.type === 'tirer') {
    const analyse = Q.analyseTir(s, u, Q.combattant(s, choix.cible));
    if (analyse.possible) tirerUnite(x, u, analyse.details);
  }
}

// ---------- Mouvement ----------

/** Test d'Initiative pour escalader ou sauter : réussi sur un D6 inférieur ou égal à l'INI. */
function testInitiative(x, u, nature) {
  const de = x.t.d6();
  const reussi = de <= u.profil.INI;
  x.ev.push({ type: 'test', id: u.id, nature, seuil: u.profil.INI, des: [de], reussi });
  return reussi;
}

/**
 * Suit un chemin pas à pas. Une escalade ratée arrête le personnage au pied du mur ;
 * un saut raté le fait tomber sur la case visée ; un ennemi qui passe sur un piège s'y arrête
 * et tombe à terre. Rend { metres, arret }.
 */
function parcourir(x, u, etapes, mode) {
  let segment = [{ q: u.q, r: u.r }];
  let debut = 0;
  let metres = 0;
  const vider = () => {
    if (segment.length > 1) x.ev.push({ type: 'deplacement', id: u.id, chemin: segment, metres: metres - debut, mode });
    segment = [{ q: u.q, r: u.r }];
    debut = metres;
  };
  for (const e of etapes) {
    if (e.pas.test) {
      vider();
      if (!testInitiative(x, u, e.pas.test)) {
        if (e.pas.test === 'escalade') return { metres, arret: 'escalade' };
        u.q = e.q;
        u.r = e.r;
        segment.push({ q: e.q, r: e.r });
        metres = e.cout;
        vider();
        chute(x, u, -e.pas.hauteur);
        return { metres, arret: 'chute' };
      }
    }
    u.q = e.q;
    u.r = e.r;
    segment.push({ q: e.q, r: e.r });
    metres = e.cout;
    if (u.camp === 'ennemis' && Q.piegeSur(x.s, u.q, u.r)) {
      vider();
      declencherPiege(x, u);
      return { metres, arret: 'piege' };
    }
  }
  vider();
  return { metres, arret: null };
}

function declencherPiege(x, u) {
  const { s, ev } = x;
  const piege = Q.piegeSur(s, u.q, u.r);
  s.terrain = { ...s.terrain, pieges: s.terrain.pieges.filter((p) => p !== piege) };
  const avant = u.etat;
  if (u.etat === 'debout') u.etat = 'a-terre';
  ev.push({ type: 'piege', id: u.id, q: u.q, r: u.r, par: piege.par, avant, apres: u.etat });
}

/** Chute : D3 coups d'une Force égale à la hauteur en mètres, sans sauvegarde d'armure. */
function chute(x, u, hauteur) {
  const coups = x.t.lancer(C(x.s).chute.coups);
  const seuil = R.seuilBlesser(C(x.s), hauteur, u.profil.ROB);
  const des = [];
  let blessures = 0;
  for (let i = 0; i < coups; i++) {
    const de = x.t.d6();
    des.push(de);
    if (seuil != null && de >= seuil) blessures++;
  }
  x.ev.push({ type: 'chute', id: u.id, hauteur, coups, seuil, des, blessures });
  if (blessures) infliger(x, u, blessures);
}

/**
 * Se désengager : chaque ennemi debout au contact porte d'abord un coup d'opportunité.
 * Rend vrai si le personnage est encore debout et peut partir.
 */
function seDesengager(x, u) {
  const adversaires = Q.ennemisAuContact(x.s, u).filter(Q.actif);
  if (!adversaires.length) return true;
  u.tour.desengage = true;
  x.ev.push({ type: 'desengagement', id: u.id, ennemis: adversaires.map((e) => e.id) });
  for (const e of adversaires) {
    if (!Q.surCarte(u) || u.etat !== 'debout') break;
    attaque(x, e, u, Q.armesMelee(x.s, e)[0], { gratuit: true });
  }
  return Q.surCarte(u) && u.etat === 'debout';
}

/** Déplacement normal. Retenu au contact, le personnage se désengage d'abord ; s'il tombe, il reste sur place. */
function deplacerUnite(x, u, portee, k) {
  const noeud = portee.get(k);
  u.tour.bouge = true;
  if (!seDesengager(x, u)) return;
  if (noeud.mode === 'course') u.tour.couru = true;
  parcourir(x, u, carte.etapesVers(portee, k), noeud.mode);
}

/** Charge : jusqu'à 2 × MV vers un ennemi visible, elle finit au contact. Rend vrai si elle arrive. */
function chargerUnite(x, u, option, capaciteId = null) {
  const cible = Q.combattant(x.s, option.cible);
  u.tour.bouge = true;
  u.tour.charge = true;
  const e = { type: 'charge', id: u.id, cible: cible.id, metres: option.cout, portee: Q.porteeDeCharge(x.s, u) };
  if (capaciteId) e.capacite = capaciteId;
  x.ev.push(e);
  const r = parcourir(x, u, option.chemin, 'charge');
  if (r.arret) {
    x.ev.push({ type: 'charge-ratee', id: u.id, cible: cible.id, raison: r.arret });
    return false;
  }
  // Premier round de cette mêlée : le chargeur frappe d'abord, une lance aussi.
  u.tour.engage = true;
  cible.tour.engage = true;
  return true;
}

/** Fuite : 2D6 m droit loin des ennemis ; arrivé au bord de la carte, le personnage la quitte. */
function fuir(x, u) {
  const { s, t, ev } = x;
  const des = deuxDes(t);
  const metres = des[0] + des[1];
  u.tour.bouge = true;
  ev.push({ type: 'fuite', id: u.id, des, metres });
  const adversaires = Q.presents(s, Q.campAdverse(u.camp));
  const vue = Q.carteDe(s);
  const res = carte.chemins(vue, s.regles, u, metres, { bloquees: Q.occupees(s, u.id) });
  const eloignement = (n) => (adversaires.length ? Math.min(...adversaires.map((a) => distance(a, n))) : 0);
  let meilleur = null;
  for (const n of res.values()) {
    if (!meilleur || eloignement(n) > eloignement(meilleur) || (eloignement(n) === eloignement(meilleur) && n.cout < meilleur.cout)) meilleur = n;
  }
  const k = cle(meilleur.q, meilleur.r);
  const r = parcourir(x, u, carte.etapesVers(res, k), 'fuite');
  if (!r.arret && Q.surCarte(u) && carte.estBordure(vue, u.q, u.r) && meilleur.cout < metres) {
    u.etat = 'enfui';
    u.fuite = false;
    ev.push({ type: 'enfui', id: u.id });
  }
}

/** Panique au contact : chaque adversaire debout au contact porte un coup d'office, puis le personnage fuit. */
function prendreLaFuite(x, u) {
  for (const e of Q.ennemisAuContact(x.s, u).filter(Q.actif)) {
    if (!Q.surCarte(u)) break;
    attaque(x, e, u, Q.armesMelee(x.s, e)[0], { gratuit: true });
  }
  if (Q.surCarte(u) && u.etat === 'debout') {
    u.fuite = true;
    fuir(x, u);
  }
}

// ---------- Tir ----------

/** Tirs d'un personnage. Rend le nombre de tirs qui ont touché. */
function tirerUnite(x, u, d, extra = {}) {
  const { s, t, ev } = x;
  const visee = Q.combattant(s, d.cible);
  const arme = d.arme ? s.regles.armes[d.arme] : null;
  u.tour.tire = true;
  let touches = 0;
  for (let i = 0; i < d.tirs; i++) {
    if (!Q.surCarte(visee)) break;
    const cible = redirection(x, u, visee);
    const de = t.d6();
    const e = {
      type: 'tir', id: u.id, cible: cible.id, arme: d.arme, distance: d.distance, portee: d.portee,
      longue: d.longue, couvert: d.couvert, toucher: { seuil: d.seuil, de, ok: de >= d.seuil }, ...extra,
    };
    ev.push(e);
    if (!e.toucher.ok) continue;
    touches++;
    const seuils = cible === visee ? d : { ...d, ...Q.seuilsContre(s, d.force, arme, cible) };
    resoudreBlessure(x, e, cible, seuils, {});
  }
  return touches;
}

/** Garde : un coup ou un tir contre l'allié gardé frappe le sergent, s'il est debout et assez près. */
function redirection(x, attaquant, cible) {
  const g = effet(cible, 'garde');
  if (!g) return cible;
  const sergent = Q.combattant(x.s, g.par);
  const def = K.definition(x.s, g.source);
  if (!sergent || sergent.id === cible.id || !Q.surCarte(sergent) || !Q.actif(sergent)) return cible;
  if (def && distance(sergent, cible) > def.portee) return cible;
  x.ev.push({ type: 'garde', id: sergent.id, protege: cible.id, attaquant: attaquant.id });
  return sergent;
}

// ---------- Corps à corps ----------

/**
 * Ordre des coups : les chargeurs (et les lances) au premier round, puis l'Initiative,
 * les égalités départagées au dé ; une arme lourde ou un personnage qui vient de se relever frappe en dernier.
 */
function ordreDesCoups(x) {
  const { s, t, ev } = x;
  const participants = s.combattants.filter((u) => Q.surCarte(u) && Q.actif(u) && Q.auContact(s, u));
  if (!participants.length) return [];
  const rang = (u) => {
    const armes = Q.armesMelee(s, u);
    if (armes[0].codes.dernier || u.tour.releve) return 2;
    if (u.tour.engage && (u.tour.charge || armes.some((a) => a.codes.premier))) return 0;
    return 1;
  };
  const groupes = new Map();
  for (const u of participants) {
    const k = `${rang(u)}:${u.profil.INI}`;
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k).push(u);
  }
  // Égalité : chacun lance un dé ; ceux qui sont encore à égalité relancent.
  const departage = new Map();
  const departages = [];
  for (const groupe of groupes.values()) {
    if (groupe.length < 2) continue;
    let enLice = groupe;
    for (let essai = 0; enLice.length > 1 && essai < 10; essai++) {
      for (const u of enLice) departage.set(u.id, [...(departage.get(u.id) ?? []), t.d6()]);
      const suites = enLice.map((u) => departage.get(u.id).join(','));
      enLice = enLice.filter((u, i) => suites.filter((v) => v === suites[i]).length > 1);
    }
    departages.push({ ids: groupe.map((u) => u.id), des: groupe.map((u) => departage.get(u.id)) });
  }
  const comparerDes = (a, b) => {
    const da = departage.get(a.id) ?? [];
    const db = departage.get(b.id) ?? [];
    for (let i = 0; i < Math.max(da.length, db.length); i++) {
      if ((da[i] ?? 0) !== (db[i] ?? 0)) return (db[i] ?? 0) - (da[i] ?? 0);
    }
    return a.id < b.id ? -1 : 1;
  };
  participants.sort((a, b) => rang(a) - rang(b) || b.profil.INI - a.profil.INI || comparerDes(a, b));
  ev.push({ type: 'ordre', ids: participants.map((u) => u.id), rangs: participants.map(rang), departages });
  return participants.map((u) => ({ type: 'coup', id: u.id }));
}

/**
 * Le coup d'un personnage. Un joueur choisit quand il a plusieurs cibles, ou une capacité de corps
 * à corps prête : le moteur attend alors son choix.
 */
function executerCoup(x, etape) {
  const { s, ev } = x;
  const u = Q.combattant(s, etape.id);
  if (!u || !Q.surCarte(u) || !Q.actif(u)) return;
  const cibles = Q.ennemisAuContact(s, u);
  if (!cibles.length) return;
  if (u.camp === 'joueurs') {
    const capacites = K.capacitesDuCoup(s, u);
    if (cibles.length > 1 || capacites.length) {
      s.attente = 'choix';
      s.choix = { joueur: u.joueur, id: u.id, cibles: cibles.map((c) => c.id), capacites };
      s.file.unshift(etape);
      ev.push({ type: 'choix', ...s.choix });
      return;
    }
  }
  frapper(x, u, u.camp === 'joueurs' ? cibles[0] : choisirCibleMelee(s, u, cibles));
}

/**
 * Toutes les attaques d'un personnage ; si sa cible tombe, il frappe un autre ennemi au contact.
 * `attaquesEnPlus` (Frénésie), `forceEnPlus` (Châtiment).
 */
function frapper(x, u, cibleChoisie, { attaquesEnPlus = 0, forceEnPlus = 0 } = {}) {
  const { s } = x;
  const base = Q.nombreAttaques(s, u);
  const n = base + attaquesEnPlus;
  const armes = Q.armesMelee(s, u);
  const deuxArmes = base > u.profil.ATT && armes.length > 1;
  let cible = cibleChoisie;
  for (let i = 0; i < n; i++) {
    if (!Q.actif(u) || !Q.surCarte(u)) break;
    if (!cible || !Q.surCarte(cible) || distance(cible, u) !== 1) {
      const autres = Q.ennemisAuContact(s, u);
      if (!autres.length) break;
      cible = choisirCibleMelee(s, u, autres);
    }
    const arme = deuxArmes && i === n - 1 ? armes[1] : armes[0];
    attaque(x, u, cible, arme, { numero: i + 1, sur: n, forceEnPlus });
  }
}

/**
 * Une attaque au corps à corps. `gratuit` : coup d'opportunité, touché d'office. `riposte` : coup
 * rendu après une parade, qui n'en appelle pas d'autre. `forceEnPlus`, `blesserSur`, `sansArmure` :
 * capacités. Un coup contre un allié gardé frappe le sergent.
 */
function attaque(x, u, cibleVisee, arme, options = {}) {
  const { gratuit = false, numero = 1, sur = 1, riposte = false, forceEnPlus = 0, blesserSur = null, sansArmure = false } = options;
  const { s, t, ev } = x;
  const cible = redirection(x, u, cibleVisee);
  const d = Q.detailsCorps(s, u, cible, arme, u.tour.engage, { forceEnPlus, blesserSur, sansArmure });
  const e = { type: 'coup', id: u.id, cible: cible.id, arme: arme.id, numero, sur };
  if (gratuit) e.gratuit = true;
  if (riposte) e.riposte = true;
  ev.push(e);
  if (d.toucher === 'hors-de-combat') {
    e.dOffice = true;
    horsDeCombat(x, cible, 'frappé alors qu\'il était sonné');
    return;
  }
  if (d.toucher === 'auto' || gratuit) e.toucher = { auto: true, ok: true };
  else {
    const de = t.d6();
    e.toucher = { seuil: d.toucher, de, ok: de >= d.toucher };
    if (!e.toucher.ok) return;
    const p = Q.parade(s, cible);
    if (p.peut && p.restantes > 0 && Q.actif(cible) && de < 6) {
      cible.parades = (cible.parades ?? 0) + 1;
      const des = [t.d6()];
      let reussie = des[0] > de;
      if (!reussie && p.relance) {
        des.push(t.d6());
        reussie = des[1] > de;
      }
      e.parade = { des, contre: de, ok: reussie };
      if (reussie) {
        // Riposte : chaque coup paré en rend un aussitôt.
        if (!riposte && aEffet(cible, 'riposte') && Q.actif(cible) && Q.surCarte(u) && distance(cible, u) === 1) {
          ev.push({ type: 'riposte', id: cible.id, cible: u.id });
          attaque(x, cible, u, Q.armesMelee(s, cible)[0], { riposte: true });
        }
        return;
      }
    }
  }
  resoudreBlessure(x, e, cible, d, { melee: true, assommant: Boolean(arme.codes.assommant) });
}

/** Blesser puis passer l'armure. Un 6 pour blesser est critique : deux blessures, armure ignorée. */
function resoudreBlessure(x, e, cible, d, options) {
  const { s, t } = x;
  const critique = C(s).critique;
  if (d.blesser == null) {
    e.blesser = { impossible: true, ok: false };
    return;
  }
  const de = t.d6();
  e.blesser = { seuil: d.blesser, de, ok: de >= d.blesser, critique: de >= critique.de };
  if (!e.blesser.ok) return;
  let blessures = 1;
  if (e.blesser.critique) blessures = critique.blessures;
  else if (d.sauvegarde != null) {
    const ds = t.d6();
    e.sauvegarde = { seuil: d.sauvegarde, de: ds, ok: ds >= d.sauvegarde };
    if (e.sauvegarde.ok) return;
  }
  e.blessures = blessures;
  infliger(x, cible, blessures, options);
}

/**
 * Blessures non sauvegardées. Tant qu'il reste des PV, on en perd ; à 0, chaque blessure de trop
 * donne un jet de blessure, et le pire résultat compte. Au corps à corps, une cible à terre
 * blessée est mise hors de combat.
 */
function infliger(x, u, blessures, { melee = false, assommant = false } = {}) {
  const { s, t, ev } = x;
  if (melee && u.etat === 'a-terre') {
    horsDeCombat(x, u, 'frappé à terre');
    return;
  }
  const avant = u.pv;
  u.pv = Math.max(0, u.pv - blessures);
  const jets = avant > 0 ? Math.max(0, blessures - avant + 1) : blessures;
  const e = { type: 'blessure', id: u.id, pv: u.pv, jets: [] };
  ev.push(e);
  if (!jets) return;
  let pire = u.etat;
  for (let i = 0; i < jets; i++) {
    const de = t.d6();
    let resultat = R.resultatBlessure(C(s), de, assommant);
    const jet = { de, resultat };
    if (resultat === 'sonne' && Q.aCasque(s, u)) {
      jet.casque = t.d6();
      if (jet.casque >= C(s).casque.seuil) resultat = 'a-terre';
      jet.resultat = resultat;
    }
    e.jets.push(jet);
    if (GRAVITE[resultat] > GRAVITE[pire]) pire = resultat;
  }
  e.etat = pire;
  if (pire === 'hors-de-combat') horsDeCombat(x, u, 'blessure');
  else u.etat = pire;
}

function horsDeCombat(x, u, raison) {
  const { s, t, ev } = x;
  u.etat = 'hors-de-combat';
  u.fuite = false;
  u.pv = 0;
  ev.push({ type: 'hors-de-combat', id: u.id, raison });
  if (u.camp === 'ennemis') {
    const ecus = t.lancer(s.mission.recompense.butinParEnnemi);
    s.butin += ecus;
    ev.push({ type: 'butin', id: u.id, ecus, total: s.butin });
  }
}

/**
 * Test de Sang-froid sur 2D6, réussi à SF ou moins. Vétéran relance un test raté.
 * Note l'événement et rend vrai si le test est réussi.
 */
function testSangFroid(x, u, seuil, nature) {
  const des = deuxDes(x.t);
  const e = { type: 'test', id: u.id, nature, seuil, des, total: des[0] + des[1] };
  e.reussi = e.total <= seuil;
  if (!e.reussi && aCapacite(u, 'veteran')) {
    e.relance = deuxDes(x.t);
    e.total = e.relance[0] + e.relance[1];
    e.reussi = e.total <= seuil;
  }
  x.ev.push(e);
  return e.reussi;
}

/**
 * Seul contre plusieurs : à la fin du corps à corps de son camp, test de Sang-froid ou fuite.
 * Les alliés à portée d'un frère d'armes qui a Foi inébranlable ne testent pas.
 */
function testsSeulContrePlusieurs(x) {
  const { s } = x;
  const regle = C(s);
  const foi = K.definition(s, 'foi-inebranlable');
  const protegesParLaFoi = (u) => foi && Q.presents(s, u.camp).some((a) => Q.actif(a) && aCapacite(a, foi.id) && distance(a, u) <= foi.valeur);
  for (const u of Q.presents(s, s.camp)) {
    if (!Q.actif(u) || !Q.surCarte(u)) continue;
    const contre = Q.ennemisAuContact(s, u).filter(Q.actif);
    if (contre.length < regle.seulContrePlusieurs.ennemis) continue;
    const allies = Q.presents(s, u.camp).filter((a) => a.id !== u.id && Q.actif(a) && distance(a, u) <= regle.seulContrePlusieurs.porteeAllie);
    if (allies.length || protegesParLaFoi(u)) continue;
    if (testSangFroid(x, u, u.profil.SF, 'seul')) continue;
    prendreLaFuite(x, u);
  }
}

// ---------- Récupération et moral ----------

function recuperer(x, u) {
  const { s, ev } = x;
  if (!u || !Q.surCarte(u)) return;
  if (u.etat === 'sonne') {
    u.etat = 'a-terre';
    ev.push({ type: 'etat', id: u.id, avant: 'sonne', apres: 'a-terre' });
    return;
  }
  if (u.etat === 'a-terre') {
    u.etat = 'debout';
    u.pv = Math.max(u.pv, 1);
    u.tour.demi = true;
    u.tour.releve = true;
    ev.push({ type: 'etat', id: u.id, avant: 'a-terre', apres: 'debout' });
  }
  if (u.fuite && u.etat === 'debout') {
    if (testSangFroid(x, u, Q.sangFroid(s, u), 'ralliement')) {
      u.fuite = false;
      u.tour.inactif = true;
    }
  }
}

/** Saignement (Flèches dentelées) : au début de son tour, une touche sans armure. */
function saigner(x, u) {
  if (!u) return;
  const e = effet(u, 'saigne');
  if (!e) return;
  if (!Q.surCarte(u)) {
    retirerEffet(u, e, x.s.regles);
    return;
  }
  const seuil = R.seuilBlesser(C(x.s), e.force, u.profil.ROB);
  const de = x.t.d6();
  const ok = seuil != null && de >= seuil;
  e.restant -= 1;
  x.ev.push({ type: 'saignement', id: u.id, force: e.force, seuil, de, ok, restant: e.restant });
  if (e.restant <= 0) retirerEffet(u, e, x.s.regles);
  if (ok) infliger(x, u, 1);
}

function doitTesterDeroute(s, camp) {
  const effectif = Q.effectif(s, camp).length;
  return Q.pertes(s, camp) * 100 >= C(s).deroute[camp] * effectif && Q.presents(s, camp).filter(Q.compte).length > 0;
}

/** Test de déroute au début du tour : 2D6 sous le Sang-froid du meneur, sinon le camp fuit. Vétéran relance. */
function testDeroute(x, camp) {
  const { s, t, ev } = x;
  const m = Q.meneur(s, camp) ?? Q.presents(s, camp).filter(Q.compte)[0];
  if (!m) return;
  const des = deuxDes(t);
  const e = {
    type: 'deroute', camp, meneur: m.id, seuil: m.profil.SF, des, total: des[0] + des[1],
    pertes: Q.pertes(s, camp), effectif: Q.effectif(s, camp).length,
  };
  e.reussi = e.total <= m.profil.SF;
  if (!e.reussi && aCapacite(m, 'veteran')) {
    e.relance = deuxDes(t);
    e.total = e.relance[0] + e.relance[1];
    e.reussi = e.total <= m.profil.SF;
  }
  ev.push(e);
  if (!e.reussi) finir(x, { vainqueur: Q.campAdverse(camp), raison: 'deroute', camp });
}

// ---------- Capacités ----------

/** Une capacité utilisée hors du corps à corps : contrôles, puis effet. */
function capacite(etat, action) {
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
  EFFETS_DES_CAPACITES[def.id](x, v, def, action);
  return fermer(x);
}

/** Marque la capacité comme utilisée (recharge ou une fois par combat) et l'annonce. */
function employer(x, u, def, action = {}) {
  const c = u.capacites.find((k) => k.id === def.id);
  if (def.limite === 'combat') c.utilisee = true;
  else if (typeof def.limite === 'number') c.pret = x.s.round + def.limite;
  u.capaciteCeTour = true;
  const e = { type: 'capacite', id: u.id, capacite: def.id };
  if (action.cible != null) e.cible = action.cible;
  if (action.q != null) { e.q = action.q; e.r = action.r; }
  x.ev.push(e);
}

const finDe = (x, def) => finDans(x.s.camp, x.s.round, def.duree);

function poserEffet(x, u, nouveau) {
  ajouterEffet(u, nouveau, x.s.regles);
  const e = { type: 'effet', id: u.id, effet: nouveau.type, source: nouveau.source };
  if (nouveau.mods) e.mods = nouveau.mods;
  x.ev.push(e);
}

/** Bonus ou malus de caractéristiques pour chaque personnage touché. */
function effetDeZone(x, u, def) {
  const { touches } = K.cibles(x.s, u, def.id);
  for (const id of touches) poserEffet(x, Q.combattant(x.s, id), { type: 'stat', source: def.id, mods: modsDe(def), fin: finDe(x, def) });
}

/** Tir d'une capacité ; rend le nombre de touches. */
function tirDeCapacite(x, u, def, cible) {
  return tirerUnite(x, u, Q.detailsTir(x.s, u, cible, K.optionsDeTir(def)), { capacite: def.id });
}

const cibleDe = (x, action) => Q.combattant(x.s, action.cible);

/** Renverse une cible debout sur un D6 au seuil donné. */
function renverser(x, u, cible, seuil, source) {
  if (!Q.surCarte(cible) || cible.etat !== 'debout') return;
  const de = x.t.d6();
  const ok = de >= seuil;
  if (ok) cible.etat = 'a-terre';
  x.ev.push({ type: 'renverse', id: u.id, cible: cible.id, seuil, de, ok, source });
}

/** Repousse une cible droit devant, case par case, jusqu'à un obstacle, une hauteur ou un combattant. */
function repousser(x, u, cible, metres) {
  const d = DIRECTIONS.find(([dq, dr]) => u.q + dq === cible.q && u.r + dr === cible.r);
  if (!d) return;
  const chemin = [{ q: cible.q, r: cible.r }];
  const vue = Q.carteDe(x.s);
  for (let i = 0; i < metres; i++) {
    const suivante = { q: cible.q + d[0], r: cible.r + d[1] };
    const p = carte.pas(vue, x.s.regles, cible, suivante);
    if (!p || p.hauteur !== 0 || !Q.caseLibre(x.s, suivante.q, suivante.r, cible.id)) break;
    cible.q = suivante.q;
    cible.r = suivante.r;
    chemin.push(suivante);
  }
  x.ev.push({ type: 'repousse', id: u.id, cible: cible.id, chemin });
}

const EFFETS_DES_CAPACITES = {
  riposte: (x, u, def) => poserEffet(x, u, { type: 'riposte', source: def.id, fin: finDe(x, def) }),
  'pas-de-l-ombre': (x, u, def, a) => {
    const res = K.cheminsDeLOmbre(x.s, u);
    u.tour.bouge = true;
    parcourir(x, u, carte.etapesVers(res, cle(a.q, a.r)), 'ombre');
  },
  defi: (x, u, def, a) => poserEffet(x, cibleDe(x, a), { type: 'defi', source: def.id, par: u.id, fin: finDe(x, def) }),
  'tir-vise': (x, u, def, a) => { tirDeCapacite(x, u, def, cibleDe(x, a)); },
  grappin: (x, u, def, a) => {
    u.tour.bouge = true;
    if (!seDesengager(x, u)) return;
    u.tour.grappin = true;
    const depart = { q: u.q, r: u.r };
    u.q = a.q;
    u.r = a.r;
    x.ev.push({ type: 'deplacement', id: u.id, chemin: [depart, { q: a.q, r: a.r }], metres: distance(depart, a), mode: 'grappin' });
  },
  'fleche-sifflante': (x, u, def, a) => {
    const cible = cibleDe(x, a);
    tirDeCapacite(x, u, def, cible);
    if (Q.surCarte(cible)) poserEffet(x, cible, { type: 'marque', source: def.id, fin: finDe(x, def) });
  },
  volee: (x, u, def, a) => {
    u.tour.tire = true;
    for (const e of K.ennemisDeVolee(x.s, u, def, a)) {
      if (Q.surCarte(e)) tirDeCapacite(x, u, def, e);
    }
  },
  'flechette-de-sommeil': (x, u, def, a) => {
    const cible = cibleDe(x, a);
    const d = Q.detailsTir(x.s, u, cible, K.optionsDeTir(def));
    u.tour.tire = true;
    const de = x.t.d6();
    const e = {
      type: 'tir', id: u.id, cible: cible.id, arme: null, capacite: def.id, distance: d.distance, portee: d.portee,
      longue: false, couvert: d.couvert, toucher: { seuil: d.seuil, de, ok: de >= d.seuil },
    };
    x.ev.push(e);
    if (!e.toucher.ok) return;
    const avant = cible.etat;
    cible.etat = 'sonne';
    x.ev.push({ type: 'etat', id: cible.id, avant, apres: 'sonne', source: def.id });
  },
  'saut-du-loup': (x, u, def, a) => {
    const analyse = Q.analyseCharge(x.s, u, cibleDe(x, a), { bonus: def.valeur, sauteur: true });
    chargerUnite(x, u, analyse.option, def.id);
  },
  'cri-de-meute': effetDeZone,
  benediction: effetDeZone,
  'lumiere-aveuglante': effetDeZone,
  hurlement: (x, u, def) => {
    for (const id of K.cibles(x.s, u, def.id).touches) {
      const e = Q.combattant(x.s, id);
      if (!Q.surCarte(e) || !Q.actif(e)) continue;
      if (!testSangFroid(x, e, Q.sangFroid(x.s, e), 'hurlement')) prendreLaFuite(x, e);
    }
  },
  garde: (x, u, def, a) => poserEffet(x, cibleDe(x, a), { type: 'garde', source: def.id, par: u.id, fin: finDe(x, def) }),
  'mur-de-boucliers': (x, u, def, a) => {
    const cases = K.zone(x.s, u, def, a);
    x.s.terrain = { ...x.s.terrain, murs: [...(x.s.terrain.murs ?? []), { source: def.id, par: u.id, cases, fin: finDe(x, def) }] };
    x.ev.push({ type: 'terrain', nature: 'mur', par: u.id, source: def.id, cases });
  },
  ralliement: (x, u, def) => {
    for (const id of K.cibles(x.s, u, def.id).touches) {
      const a = Q.combattant(x.s, id);
      if (a.fuite) {
        a.fuite = false;
        x.ev.push({ type: 'rallie', id: a.id, par: u.id });
      }
    }
    effetDeZone(x, u, def);
  },
  'charge-ecrasante': (x, u, def, a) => {
    const cible = cibleDe(x, a);
    const analyse = Q.analyseCharge(x.s, u, cible);
    if (chargerUnite(x, u, analyse.option, def.id)) renverser(x, u, cible, def.valeur, def.id);
  },
  'chien-de-chasse': (x, u, def, a) => {
    const modele = x.s.regles.creatures?.[def.id];
    const n = x.s.combattants.filter((c) => c.role === 'invocation').length + 1;
    const chien = {
      id: `i${n}`, nom: `Chien de ${u.nom}`, surnom: '', archetype: modele.id, metier: modele.nom, bonus: null,
      profil: { ...modele.profil }, base: { ...modele.profil }, equipement: [...modele.equipement],
      camp: u.camp, joueur: u.joueur, comportement: null, role: 'invocation', champion: u.id,
      q: a.q, r: a.r, pv: modele.profil.PV, etat: 'debout', fuite: false, parades: 0, effets: [],
      tour: { ...tourVide(), arrive: true },
    };
    x.s.combattants.push(chien);
    x.ev.push({ type: 'invocation', id: chien.id, par: u.id, q: a.q, r: a.r });
  },
  'piege-a-loup': (x, u, def, a) => {
    const piege = { source: def.id, par: u.id, q: a.q, r: a.r };
    x.s.terrain = { ...x.s.terrain, pieges: [...(x.s.terrain.pieges ?? []), piege] };
    x.ev.push({ type: 'terrain', nature: 'piege', par: u.id, source: def.id, cases: [{ q: a.q, r: a.r }] });
  },
  fumigene: (x, u, def, a) => {
    const cases = K.zone(x.s, u, def, a);
    const nuage = { source: def.id, par: u.id, centre: { q: a.q, r: a.r }, cases, fin: finDe(x, def) };
    x.s.terrain = { ...x.s.terrain, brouillard: [...(x.s.terrain.brouillard ?? []), nuage] };
    x.ev.push({ type: 'terrain', nature: 'brouillard', par: u.id, source: def.id, cases });
  },
  lacet: (x, u, def, a) => {
    u.tour.tire = true;
    poserEffet(x, cibleDe(x, a), { type: 'entrave', source: def.id, fin: finDe(x, def) });
  },
  'fleches-dentelees': (x, u, def, a) => {
    const cible = cibleDe(x, a);
    if (tirDeCapacite(x, u, def, cible) && Q.surCarte(cible)) poserEffet(x, cible, { type: 'saigne', source: def.id, restant: def.duree, force: def.valeur });
  },
  'imposition-des-mains': (x, u, def, a) => {
    const allie = cibleDe(x, a);
    const avant = allie.etat;
    allie.etat = 'debout';
    allie.pv = Math.max(allie.pv, def.valeur);
    allie.tour.demi = true;
    allie.tour.releve = true;
    x.ev.push({ type: 'etat', id: allie.id, avant, apres: 'debout', source: def.id });
  },
  'dernier-sacrement': (x, u, def, a) => {
    const allie = cibleDe(x, a);
    const place = K.placePourRevenir(x.s, allie);
    allie.q = place.q;
    allie.r = place.r;
    allie.etat = 'a-terre';
    allie.pv = def.valeur;
    allie.tour = { ...tourVide(), bouge: true, tire: true };
    x.ev.push({ type: 'retour', id: allie.id, par: u.id, q: place.q, r: place.r });
  },
};

/** Capacités de corps à corps, jouées à la place du coup normal. */
const COUPS_SPECIAUX = {
  'lame-dansante': (x, u) => {
    const autour = Q.ennemisAuContact(x.s, u);
    const arme = Q.armesMelee(x.s, u)[0];
    autour.forEach((e, i) => {
      if (Q.actif(u) && Q.surCarte(e) && distance(e, u) === 1) attaque(x, u, e, arme, { numero: i + 1, sur: autour.length });
    });
  },
  'coup-au-coeur': (x, u, def, cible) => attaque(x, u, cible, Q.armesMelee(x.s, u)[0], { blesserSur: def.valeur, sansArmure: 'sans-armure' in def.codes }),
  frenesie: (x, u, def, cible) => frapper(x, u, cible, { attaquesEnPlus: def.valeur }),
  'croc-en-jambe': (x, u, def, cible) => renverser(x, u, cible, def.valeur, def.id),
  'coup-de-bouclier': (x, u, def, cible) => {
    repousser(x, u, cible, Number(def.codes.recul?.[0] ?? 1));
    renverser(x, u, cible, def.valeur, def.id);
  },
  chatiment: (x, u, def, cible) => frapper(x, u, cible, { forceEnPlus: def.valeur }),
};

// ---------- Fin du combat ----------

function verifierFin(x) {
  const { s } = x;
  if (s.issue) return;
  if (!Q.presents(s, 'ennemis').length) finir(x, { vainqueur: 'joueurs', raison: 'ennemis-elimines' });
  else if (!Q.presents(s, 'joueurs').filter(Q.compte).length) finir(x, { vainqueur: 'ennemis', raison: 'groupe-elimine' });
}

/** Après le dernier round : victoire si l'ennemi a perdu plus de combattants que le groupe. */
function issueAuDernierRound(s) {
  return { vainqueur: Q.pertes(s, 'ennemis') > Q.pertes(s, 'joueurs') ? 'joueurs' : 'ennemis', raison: 'dernier-round' };
}

function finir(x, issue) {
  const { s, ev } = x;
  if (s.issue) return;
  const victoire = issue.vainqueur === 'joueurs';
  const prime = victoire ? s.mission.recompense.ecus : 0;
  s.issue = {
    ...issue, victoire, round: s.round,
    pertes: { joueurs: Q.pertes(s, 'joueurs'), ennemis: Q.pertes(s, 'ennemis') },
    prime, butin: s.butin, ecus: prime + s.butin,
    blesses: Q.effectif(s, 'joueurs').filter((u) => u.etat === 'hors-de-combat').map((u) => u.id),
  };
  s.attente = 'fin';
  s.file = [];
  s.choix = null;
  s.prets = {};
  ev.push({ type: 'fin', issue: s.issue });
}
