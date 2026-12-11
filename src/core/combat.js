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
import { cle, distance, DIRECTIONS, ligne } from './hex.js';
import * as carte from './carte.js';
import * as R from './regles.js';
import { refus } from './regles.js';
import * as Q from './requetes.js';
import * as K from './capacites.js';
import { effet, effetsDe, aEffet, aCapacite, ajouterEffet, retirerEffet, retirerEffetsEchus, recalculerProfil, modsDe } from './effets.js';
import { decider, choisirCibleMelee } from './ia.js';
import { atout, aAtout } from './atouts.js';
import { suivreObjectifs, issueObjectifAuDernierRound } from './objectifs.js';
import { nomDuJoueur } from './sieges.js';

export const VERSION_ETAT = 4;
export const NOMS_PHASES = { recuperation: 'Récupération', charges: 'Charges', mouvement: 'Mouvement', tir: 'Tir', 'corps-a-corps': 'Corps à corps' };
const GRAVITE = { debout: 0, 'a-terre': 1, sonne: 2, 'hors-de-combat': 3 };

export const tourVide = () => ({
  bouge: false, couru: false, charge: false, tire: false, demi: false, releve: false, engage: false, inactif: false,
  desengage: false, grappin: false, arrive: false,
});

// ---------- Outils internes ----------


/** Copie de travail : tout est cloné sauf la carte et les règles, qui ne changent jamais en combat. */
function ouvrir(etat) {
  const { carte: plan, regles, ...reste } = etat;
  const s = structuredClone(reste);
  s.carte = plan;
  s.regles = regles;
  s.terrain = { murs: [], brouillard: [], pieges: [], murets: [], chausse: [], charges: [], ...s.terrain };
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
  const sansCible = def && def.cible === 'tous';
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
    employer(x, v, def, { cible: def.cible === 'tous' ? null : cible?.id });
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
        for (const c of u.capacites) { c.pret = 0; c.utilisee = false; c.utilisations = 0; }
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
  const i = K.ORDRE_PHASES.indexOf(s.phase);
  if (i < K.ORDRE_PHASES.length - 1) s.phase = K.ORDRE_PHASES[i + 1];
  else {
    if (s.camp === 'joueurs') s.camp = 'ennemis';
    else {
      if (s.round >= (s.mission.roundsMax ?? C(s).roundsMax)) {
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
  if (s.phase === 'recuperation' && camp === 'joueurs') entrerRenforts(x);
  const miens = Q.presents(s, camp);
  if (s.phase === 'recuperation') {
    for (const u of s.combattants) {
      u.capaciteCeTour = false;
      if (u.camp === camp) u.tour = tourVide();
      else { u.tour.engage = false; u.tour.releve = false; }
    }
    expirer(x);
    if (camp === 'joueurs') {
      for (const c of s.terrain.charges ?? []) if (c.explose.round <= s.round) s.file.push({ type: 'explosion', q: c.q, r: c.r });
    }
    if (doitTesterDeroute(s, camp)) s.file.push({ type: 'deroute', camp });
    for (const u of miens) if (aEffet(u, 'saigne') || aEffet(u, 'poison')) s.file.push({ type: 'saignement', id: u.id });
    for (const u of miens) if (u.fuite || u.etat !== 'debout') s.file.push({ type: 'recuperation', id: u.id });
    for (const u of miens) if (aAtout(u, 'stupidite')) s.file.push({ type: 'stupidite', id: u.id });
  } else if (s.phase === 'charges') {
    // Frénésie : il charge d'office l'ennemi le plus proche à sa portée.
    for (const u of miens) if (aAtout(u, 'frenesie')) s.file.push({ type: 'frenesie', id: u.id });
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

/**
 * Les renforts pris dans la garnison en cours de mission (renforts.js) entrent par la zone de
 * départ au début du tour des joueurs, sur des cases libres ; leur joueur rejoint le « Prêt ».
 */
function entrerRenforts(x) {
  const { s, ev } = x;
  if (!s.renforts?.length) return;
  const [debut, fin] = s.zoneDepart ?? s.bandes.joueurs;
  const lignes = [];
  for (let r = Math.min(debut, fin); r <= Math.max(debut, fin); r++) lignes.push(r);
  const occupees = new Set(s.combattants.filter((u) => Q.surCarte(u)).map((u) => cle(u.q, u.r)));
  const libres = carte.positionsDeploiement(s.carte, s.regles, lignes, 999).filter((k) => !occupees.has(cle(k.q, k.r)));
  const restent = [];
  for (const u of s.renforts) {
    const k = libres.shift();
    if (!k) {
      restent.push(u);
      continue;
    }
    s.combattants.push({ ...u, q: k.q, r: k.r });
    if (!s.joueurs.some((j) => j.id === u.joueur)) s.joueurs.push({ id: u.joueur, nom: nomDuJoueur(s, u.joueur) });
    ev.push({ type: 'renfort', id: u.id, nom: u.nom, q: k.q, r: k.r });
  }
  s.renforts = restent;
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
    case 'explosion': return exploser(x, etape);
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
    case 'stupidite': return stupidite(x, Q.combattant(x.s, etape.id));
    case 'frenesie': return frenesie(x, Q.combattant(x.s, etape.id));
    default: return undefined;
  }
}

/** Stupidité : au début de son tour, un test de Sang-froid ; raté, il ne fait rien ce tour. */
function stupidite(x, u) {
  if (!u || !Q.surCarte(u) || u.etat !== 'debout' || u.fuite) return;
  if (testSangFroid(x, u, u.profil.SF, 'stupidite')) return;
  u.tour.inactif = true;
  u.tour.hebete = true;
}

/** Frénésie : s'il peut charger, il charge l'ennemi le plus proche. */
function frenesie(x, u) {
  if (!u || !Q.surCarte(u) || !Q.actif(u) || !Q.peutCharger(x.s, u)) return;
  const cibles = Q.ciblesCharge(x.s, u).map((id) => Q.combattant(x.s, id)).filter(Boolean);
  if (!cibles.length) return;
  cibles.sort((a, b) => distance(a, u) - distance(b, u) || (a.id < b.id ? -1 : 1));
  const analyse = Q.analyseCharge(x.s, u, cibles[0]);
  if (!analyse.possible) return;
  x.ev.push({ type: 'frenesie', id: u.id, cible: cibles[0].id });
  chargerUnite(x, u, analyse.option);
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
  const seuil = u.profil.INI + (nature === 'escalade' || nature === 'saut' ? atout(u, 'ini-escalade') : 0);
  const reussi = de <= seuil;
  x.ev.push({ type: 'test', id: u.id, nature, seuil, des: [de], reussi });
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
  // Peur : charger celui qui la provoque demande un test de Sang-froid.
  if (aAtout(cible, 'peur') && !aAtout(u, 'sans-peur') && !aCapacite(u, 'regard-vide')
    && !testSangFroid(x, u, Q.sangFroid(x.s, u), 'peur')) {
    x.ev.push({ type: 'charge-ratee', id: u.id, cible: cible.id, raison: 'peur' });
    return false;
  }
  u.tour.charge = true;
  u.tour.cibleCharge = cible.id;
  oterCamouflage(x, u);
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
  const res = carte.chemins(vue, s.regles, u, metres, { bloquees: Q.occupees(s, u.id), surcouts: Q.surcouts(s, u) });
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
  if (aEffet(u, 'sans-fuite')) return;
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

/**
 * Jet pour toucher : Visions relance un jet raté, Main sûre relance un 1 au tir quand le tireur
 * n'a pas bougé. Rend { seuil, de, ok } avec `relance` s'il y en a eu une.
 */
function jetPourToucher(x, u, seuil, { relanceUn = false, relanceRate = false } = {}) {
  const de = x.t.d6();
  const jet = { seuil, de, ok: de >= seuil };
  const vision = !jet.ok && !relanceRate && effet(u, 'vision');
  if (vision || (relanceUn && de === 1) || (relanceRate && !jet.ok)) {
    if (vision) retirerEffet(u, vision, x.s.regles);
    jet.relance = x.t.d6();
    jet.ok = jet.relance >= seuil;
  }
  return jet;
}

/** Esquive : le premier coup ou tir qui touche est raté sur le seuil de l'effet. Rend vrai s'il est esquivé. */
function esquiver(x, cible) {
  const e = effet(cible, 'esquive');
  if (!e) return false;
  retirerEffet(cible, e, x.s.regles);
  const de = x.t.d6();
  const ok = de >= (e.valeur ?? 4);
  x.ev.push({ type: 'esquive', id: cible.id, seuil: e.valeur ?? 4, de, ok });
  return ok;
}

const oterCamouflage = (x, u) => {
  const e = effet(u, 'camoufle');
  if (e) retirerEffet(u, e, x.s.regles);
};

/**
 * Tirs d'un personnage. Rend le nombre de tirs qui ont touché. `sansDegats` : le tir ne blesse
 * pas, il sert à poser un effet (marque, entrave, chaîne…).
 */
function tirerUnite(x, u, d, extra = {}) {
  const { s, ev } = x;
  const { sansDegats = false, ...marques } = extra;
  const visee = Q.combattant(s, d.cible);
  const arme = d.arme ? s.regles.armes[d.arme] : null;
  u.tour.tire = true;
  x.auteur = u.id;
  if (d.faucon) u.faucon = s.round;
  oterCamouflage(x, u);
  let touches = 0;
  for (let i = 0; i < d.tirs; i++) {
    if (!Q.surCarte(visee)) break;
    const cible = redirection(x, u, visee);
    const toucher = jetPourToucher(x, u, d.seuil, { relanceUn: aCapacite(u, 'main-sure') && !u.tour.bouge });
    const e = {
      type: 'tir', id: u.id, cible: cible.id, arme: d.arme, distance: d.distance, portee: d.portee,
      longue: d.longue, couvert: d.couvert, toucher, ...marques,
    };
    if (sansDegats) e.sansDegats = true;
    ev.push(e);
    if (!toucher.ok || esquiver(x, cible)) continue;
    // Esquive (compétence) : un tir qui touche est évité sur 5+.
    if (atout(cible, 'esquive-tir')) {
      const de = x.t.d6();
      e.esquiveTir = { seuil: atout(cible, 'esquive-tir'), de, ok: de >= atout(cible, 'esquive-tir') };
      if (e.esquiveTir.ok) continue;
    }
    touches++;
    if (cible.leurre) {
      detruireLeurre(x, cible);
      continue;
    }
    if (sansDegats) continue;
    const seuils = cible === visee ? d : { ...d, ...Q.seuilsContre(s, d.force, arme, cible) };
    resoudreBlessure(x, e, cible, seuils, { auteur: u, tir: true });
  }
  return touches;
}

/** Le mannequin du leurre est détruit au premier coup ou tir qui le touche. */
function detruireLeurre(x, u) {
  u.etat = 'hors-de-combat';
  x.ev.push({ type: 'hors-de-combat', id: u.id, raison: 'leurre' });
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
  const participants = s.combattants.filter((u) => Q.surCarte(u) && Q.actif(u) && !u.leurre && Q.auContact(s, u));
  if (!participants.length) return [];
  const rang = (u) => {
    const armes = Q.armesMelee(s, u);
    if ((armes[0].codes.dernier && !aAtout(u, 'sans-dernier')) || u.tour.releve) return 2;
    const lance = armes.some((a) => a.codes.premier);
    // Dogue : celui qui charge son maître perd le droit de frapper d'abord.
    const dogue = u.tour.charge && aAtout(Q.combattant(s, u.tour.cibleCharge), 'anti-charge');
    // Pieux de la Palissade (niveau 2), en défense de la ville : l'assaillant qui charge perd ce droit.
    const pieux = u.tour.charge && u.camp === 'ennemis' && s.mission?.pieux;
    if (u.tour.engage && ((u.tour.charge && !dogue && !pieux) || lance)) return 0;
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
function frapper(x, u, cibleChoisie, { attaquesEnPlus = 0, forceEnPlus = 0, imparable = false, saignement = null } = {}) {
  const { s } = x;
  const base = Q.nombreAttaques(s, u);
  const n = base + attaquesEnPlus;
  const armes = Q.armesMelee(s, u);
  const deuxArmes = base > u.profil.ATT && armes.length > 1;
  let cible = cibleChoisie;
  let saigne = false;
  for (let i = 0; i < n; i++) {
    if (!Q.actif(u) || !Q.surCarte(u)) break;
    if (!cible || !Q.surCarte(cible) || distance(cible, u) !== 1) {
      const autres = Q.ennemisAuContact(s, u);
      if (!autres.length) break;
      cible = choisirCibleMelee(s, u, autres);
    }
    const arme = deuxArmes && i === n - 1 ? armes[1] : armes[0];
    const e = attaque(x, u, cible, arme, { numero: i + 1, sur: n, forceEnPlus, imparable });
    // Entaille : la première attaque qui blesse fait aussi saigner.
    if (saignement && !saigne && e?.blessures && Q.surCarte(Q.combattant(s, e.cible))) {
      saigne = true;
      alterer(x, Q.combattant(s, e.cible), 'saigne', saignement.force, saignement.tours, saignement.source);
    }
  }
}

/**
 * Une attaque au corps à corps. `gratuit` : coup d'opportunité, touché d'office. `riposte` : coup
 * rendu après une parade, qui n'en appelle pas d'autre. `forceEnPlus`, `blesserSur`, `sansArmure` :
 * capacités. Un coup contre un allié gardé frappe le sergent.
 */
function attaque(x, u, cibleVisee, arme, options = {}) {
  const avant = x.auteur;
  x.auteur = u.id;
  const e = attaqueDe(x, u, cibleVisee, arme, options);
  x.auteur = avant;
  return e;
}

function attaqueDe(x, u, cibleVisee, arme, options = {}) {
  const { gratuit = false, numero = 1, sur = 1, riposte = false, forceEnPlus = 0, blesserSur = null, sansArmure = false, imparable = false, sonneSiBlesse = false } = options;
  const { s, t, ev } = x;
  const cible = redirection(x, u, cibleVisee);
  const d = Q.detailsCorps(s, u, cible, arme, u.tour.engage, { forceEnPlus, blesserSur, sansArmure, imparable });
  const e = { type: 'coup', id: u.id, cible: cible.id, arme: arme.id, numero, sur };
  if (gratuit) e.gratuit = true;
  if (riposte) e.riposte = true;
  ev.push(e);
  if (cible.leurre) {
    e.toucher = { auto: true, ok: true };
    detruireLeurre(x, cible);
    return e;
  }
  if (d.toucher === 'hors-de-combat') {
    e.dOffice = true;
    if (!proteger(x, cible)) horsDeCombat(x, cible, 'frappé alors qu\'il était sonné');
    return e;
  }
  // Insaisissable : même un coup d'opportunité doit toucher ; Fuite habile : sur 4+.
  const fuiteHabile = gratuit ? atout(cible, 'fuite-habile') : 0;
  if (d.toucher === 'auto' || (gratuit && !aCapacite(cible, 'insaisissable') && !fuiteHabile)) {
    e.toucher = { auto: true, ok: true };
    if (esquiver(x, cible)) return e;
  } else {
    // Fine lame : il relance ses coups ratés à l'épée au round où il charge ; Rancune : contre la
    // faction haïe, ou le personnage qu'un ennemi juré est venu chercher.
    const fineLame = aAtout(u, 'fine-lame') && arme.id === 'epee' && u.tour.charge && u.tour.engage;
    const haine = (aAtout(u, 'haine') && cible.metier === u.atouts.haine) || (aAtout(u, 'rancune') && cible.id === u.atouts.rancune);
    e.toucher = jetPourToucher(x, u, fuiteHabile && gratuit ? fuiteHabile : d.toucher, { relanceRate: fineLame || haine });
    if (!e.toucher.ok || esquiver(x, cible)) return e;
    const de = e.toucher.relance ?? e.toucher.de;
    const p = Q.parade(s, cible);
    if (p.peut && p.restantes > 0 && Q.actif(cible) && de < 6 && !imparable) {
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
        return e;
      }
    }
  }
  resoudreBlessure(x, e, cible, d, { melee: true, assommant: Boolean(arme.codes.assommant), sonneSiBlesse, auteur: u });
  return e;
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
  const auteur = options.auteur ?? null;
  const seuilCritique = critique.de - (options.melee ? atout(auteur, 'critique-melee') : options.tir ? atout(auteur, 'critique-tir') : 0);
  e.blesser = { seuil: d.blesser, de, ok: de >= d.blesser, critique: de >= d.blesser && de >= seuilCritique };
  if (!e.blesser.ok) return;
  let blessures = 1;
  if (e.blesser.critique) blessures = critique.blessures;
  else if (d.sauvegarde != null) {
    const ds = t.d6();
    e.sauvegarde = { seuil: d.sauvegarde, de: ds, ok: ds >= d.sauvegarde };
    if (e.sauvegarde.ok) return;
  }
  // Pas de côté : une sauvegarde spéciale contre chaque blessure au corps à corps.
  if (options.melee && atout(cible, 'pas-de-cote')) {
    const dp = t.d6();
    e.pasDeCote = { seuil: atout(cible, 'pas-de-cote'), de: dp, ok: dp >= atout(cible, 'pas-de-cote') };
    if (e.pasDeCote.ok) return;
  }
  e.blessures = blessures;
  // Coup précis, Empenneur, Fragile : un bonus au jet de blessure.
  options.bonusBlessure = (options.melee ? atout(auteur, 'blessure-melee') : options.tir ? atout(auteur, 'blessure-tir') : 0) + atout(cible, 'blessure-subie');
  if (options.sonneSiBlesse) {
    // Matraque : la cible blessée est sonnée, sans jet de blessure.
    if (!proteger(x, cible)) sonner(x, cible, 'matraque');
    return;
  }
  infliger(x, cible, blessures, options);
}

/** Bulle : la prochaine blessure est annulée. Rend vrai si la bulle a protégé. */
function proteger(x, u) {
  const b = effet(u, 'bulle');
  if (!b) return false;
  retirerEffet(u, b, x.s.regles);
  x.ev.push({ type: 'bulle', id: u.id });
  return true;
}

function sonner(x, u, source) {
  if (!Q.surCarte(u) || u.etat === 'sonne') return;
  const avant = u.etat;
  u.etat = 'sonne';
  x.ev.push({ type: 'etat', id: u.id, avant, apres: 'sonne', source });
}

/** Une touche hors des règles d'attaque (chute exceptée) : jet pour blesser, puis armure sauf mention. */
function toucheDirecte(x, cible, force, { sansArmure = false, source = null } = {}) {
  const e = { type: 'touche', id: cible.id, force, source };
  x.ev.push(e);
  const d = Q.seuilsContre(x.s, force, null, cible, { sansArmure });
  resoudreBlessure(x, e, cible, d, {});
}

/**
 * Blessures non sauvegardées. Tant qu'il reste des PV, on en perd ; à 0, chaque blessure de trop
 * donne un jet de blessure, et le pire résultat compte. Au corps à corps, une cible à terre
 * blessée est mise hors de combat.
 */
function infliger(x, u, blessures, { melee = false, assommant = false, bonusBlessure = 0 } = {}) {
  const { s, t, ev } = x;
  if (proteger(x, u)) return;
  if (melee && u.etat === 'a-terre') {
    horsDeCombat(x, u, 'frappé à terre');
    return;
  }
  // Un chef retient qui l'a blessé : la rancune des ennemis jurés.
  if (u.rang === 'chef' && x.auteur) u.blessePar = x.auteur;
  const avant = u.pv;
  u.pv = Math.max(0, u.pv - blessures);
  const jets = avant > 0 ? Math.max(0, blessures - avant + 1) : blessures;
  const e = { type: 'blessure', id: u.id, pv: u.pv, jets: [] };
  ev.push(e);
  if (!jets) return;
  let pire = u.etat;
  for (let i = 0; i < jets; i++) {
    const de = t.d6();
    let resultat = R.resultatBlessure(C(s), Math.min(6, Math.max(1, de + bonusBlessure)), assommant);
    const jet = { de, resultat };
    if (bonusBlessure) jet.bonus = bonusBlessure;
    // Increvable : une fois par mission, il relance le jet qui le met hors de combat.
    if (resultat === 'hors-de-combat' && aAtout(u, 'relance-hdc') && !u.increvable) {
      u.increvable = true;
      jet.relance = t.d6();
      resultat = R.resultatBlessure(C(s), Math.min(6, Math.max(1, jet.relance + bonusBlessure)), assommant);
      jet.resultat = resultat;
    }
    // Mains sûres : une hospitalière à 2 m fait relancer un 5 ou un 6, une fois par round.
    const soigneuse = resultat === 'hors-de-combat' && Q.presents(s, u.camp).find((h) => Q.actif(h) && h.mainsSures !== s.round
      && aCapacite(h, 'mains-sures') && distance(h, u) <= (K.definition(s, 'mains-sures')?.valeur ?? 2));
    if (soigneuse) {
      soigneuse.mainsSures = s.round;
      jet.relance = t.d6();
      resultat = R.resultatBlessure(C(s), jet.relance, assommant);
      jet.resultat = resultat;
    }
    if (resultat === 'sonne' && Q.aCasque(s, u)) {
      jet.casque = t.d6();
      if (jet.casque >= C(s).casque.seuil) resultat = 'a-terre';
      jet.resultat = resultat;
    }
    // Endurant : une fois par mission, Sonné devient À terre ; Relevé éclair : il ignore À terre.
    if (resultat === 'sonne' && aAtout(u, 'sonne-terre') && !u.endurant) {
      u.endurant = true;
      resultat = 'a-terre';
      jet.resultat = resultat;
      jet.endurant = true;
    }
    if (resultat === 'a-terre' && aAtout(u, 'releve')) {
      resultat = 'debout';
      jet.resultat = resultat;
      jet.releve = true;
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
  // Garrot : au lieu d'être mis hors de combat, il reste à terre (une fois).
  const garrot = u.camp === 'joueurs' && effet(u, 'garrot');
  if (garrot) {
    retirerEffet(u, garrot, s.regles);
    u.etat = 'a-terre';
    u.pv = 0;
    ev.push({ type: 'garrot', id: u.id });
    return;
  }
  u.etat = 'hors-de-combat';
  u.fuite = false;
  u.pv = 0;
  // Qui l'a abattu : l'expérience du groupe (une créature appelée compte pour son champion), la Rancune.
  const auteur = x.auteur ? Q.combattant(s, x.auteur) : null;
  ev.push({ type: 'hors-de-combat', id: u.id, raison, ...(auteur ? { par: auteur.id } : {}) });
  if (auteur) {
    s.abattus = { ...(s.abattus ?? {}), [u.id]: auteur.id };
    if (u.camp === 'ennemis' && auteur.camp === 'joueurs') {
      const credit = auteur.role === 'invocation' ? auteur.champion : auteur.id;
      s.tableau = { ...(s.tableau ?? {}), [credit]: (s.tableau?.[credit] ?? 0) + 1 };
    }
  }
  if (u.camp === 'ennemis') {
    // Flair du filon : un écu de plus par nain prospecteur présent.
    const filon = Q.presents(s, 'joueurs').filter((p) => aCapacite(p, 'flair-du-filon')).length * (K.definition(s, 'flair-du-filon')?.valeur ?? 0);
    const ecus = t.lancer(s.mission.recompense.butinParEnnemi) + filon;
    s.butin += ecus;
    ev.push({ type: 'butin', id: u.id, ecus, total: s.butin });
  }
  if (u.camp === 'joueurs' && aCapacite(u, 'dernier-souffle')) dernierSouffle(x, u);
}

/** Dernier souffle : les alliés à terre à 6 m se relèvent et gagnent +1 SF jusqu'à la fin du combat. */
function dernierSouffle(x, u) {
  const def = K.definition(x.s, 'dernier-souffle');
  x.ev.push({ type: 'capacite', id: u.id, capacite: def.id });
  for (const a of Q.presents(x.s, u.camp).filter((v) => v.id !== u.id && distance(v, u) <= def.valeur)) {
    if (a.etat === 'a-terre') relever(x, a, def.id);
    poserEffet(x, a, { type: 'stat', source: def.id, mods: { SF: 1 } });
  }
}

/**
 * Test de Sang-froid sur 2D6, réussi à SF ou moins. Vétéran relance un test raté.
 * Note l'événement et rend vrai si le test est réussi.
 */
function testSangFroid(x, u, seuil, nature) {
  if (aEffet(u, 'courage')) {
    x.ev.push({ type: 'test', id: u.id, nature, seuil, des: [], total: 0, reussi: true, courage: true });
    return true;
  }
  const des = deuxDes(x.t);
  const e = { type: 'test', id: u.id, nature, seuil, des, total: des[0] + des[1] };
  e.reussi = e.total <= seuil;
  const benit = !e.reussi && effet(u, 'relance-sf');
  if (!e.reussi && (benit || aCapacite(u, 'veteran'))) {
    if (benit) retirerEffet(u, benit, x.s.regles);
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
    if (!Q.actif(u) || !Q.surCarte(u) || u.leurre) continue;
    if (aCapacite(u, 'regard-vide') || aEffet(u, 'sans-fuite') || aAtout(u, 'sans-seul')) continue;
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
  // Régénération : sur 4+, il se relève d'un coup, même sonné, sans perdre la moitié de son mouvement.
  if ((u.etat === 'sonne' || u.etat === 'a-terre') && aCapacite(u, 'regeneration')) {
    const def = K.definition(s, 'regeneration');
    const de = x.t.d6();
    const ok = de >= def.valeur;
    ev.push({ type: 'test', id: u.id, nature: 'regeneration', seuil: def.valeur, des: [de], reussi: ok, auDessus: true });
    if (ok) {
      const avant = u.etat;
      u.etat = 'debout';
      u.pv = Math.max(u.pv, 1);
      ev.push({ type: 'etat', id: u.id, avant, apres: 'debout', source: def.id });
      return;
    }
  }
  // Herbes de soin : un allié à 2 m (ou lui-même) relève un personnage À terre ou Sonné, une fois par mission.
  if (u.etat === 'sonne' || u.etat === 'a-terre') {
    const soigneur = s.combattants.find((a) => a.camp === u.camp && Q.surCarte(a) && (a === u || a.etat === 'debout') && distance(a, u) <= (C(s).herbesDeSoin?.portee ?? 2) && a.equipement?.includes('herbes-de-soin') && !(a.consommes ?? []).includes('herbes-de-soin'));
    if (soigneur) {
      soigneur.consommes = [...(soigneur.consommes ?? []), 'herbes-de-soin'];
      const avant = u.etat;
      u.etat = 'debout';
      u.pv = Math.max(u.pv, 1);
      ev.push({ type: 'etat', id: u.id, avant, apres: 'debout', source: 'herbes-de-soin', par: soigneur.id });
      return;
    }
  }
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
  if (u.fuite && u.etat === 'debout' && !u.proie) {
    if (testSangFroid(x, u, Q.sangFroid(s, u), 'ralliement')) {
      u.fuite = false;
      u.tour.inactif = true;
    }
  }
}

/** Saignement et poison : au début de son tour, une touche sans armure par altération. */
function saigner(x, u) {
  if (!u) return;
  // Fiole d'antidote : le porteur se guérit du poison, une fois par mission.
  if (effetsDe(u).some((f) => f.type === 'poison') && u.equipement?.includes('antidote') && !(u.consommes ?? []).includes('antidote')) {
    for (const e of effetsDe(u).filter((f) => f.type === 'poison')) retirerEffet(u, e, x.s.regles);
    u.consommes = [...(u.consommes ?? []), 'antidote'];
    x.ev.push({ type: 'antidote', id: u.id });
  }
  for (const e of effetsDe(u).filter((f) => f.type === 'saigne' || f.type === 'poison')) {
    x.auteur = e.par ?? null;
    if (!Q.surCarte(u)) {
      retirerEffet(u, e, x.s.regles);
      continue;
    }
    const seuil = R.seuilBlesser(C(x.s), e.force, u.profil.ROB);
    const de = x.t.d6();
    const ok = seuil != null && de >= seuil;
    e.restant -= 1;
    x.ev.push({ type: 'saignement', id: u.id, nature: e.type, force: e.force, seuil, de, ok, restant: e.restant });
    if (e.restant <= 0) retirerEffet(u, e, x.s.regles);
    if (ok) infliger(x, u, 1);
  }
}

/** Saignement ou poison posé sur un personnage ; Nez fin ne craint pas le poison. */
function alterer(x, u, type, force, tours, source) {
  if (!Q.surCarte(u) || u.leurre) return;
  if (type === 'poison' && aCapacite(u, 'nez-fin')) return;
  poserEffet(x, u, { type, source, force, restant: tours, ...(x.auteur ? { par: x.auteur } : {}) });
}

/** Charge de poudre : au début du tour des joueurs, une touche à chacun dans la zone, amis compris. */
function exploser(x, etape) {
  const charge = (x.s.terrain.charges ?? []).find((c) => c.q === etape.q && c.r === etape.r);
  if (!charge) return;
  const def = K.definition(x.s, charge.source);
  x.s.terrain = { ...x.s.terrain, charges: x.s.terrain.charges.filter((c) => c !== charge) };
  x.ev.push({ type: 'explosion', q: charge.q, r: charge.r, par: charge.par });
  x.auteur = charge.par;
  for (const v of x.s.combattants.filter((c) => Q.surCarte(c) && distance(c, charge) <= K.rayon(def))) {
    if (v.leurre) detruireLeurre(x, v);
    else toucheDirecte(x, v, def.valeur, { source: def.id });
  }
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
  e.reussi = e.total <= m.profil.SF || aEffet(m, 'courage');
  const benit = !e.reussi && effet(m, 'relance-sf');
  if (!e.reussi && (benit || aCapacite(m, 'veteran'))) {
    if (benit) retirerEffet(m, benit, s.regles);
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
  (EFFETS_DES_CAPACITES[def.id] ?? effetsGeneriques)(x, v, def, action);
  return fermer(x);
}

/** Marque la capacité comme utilisée (recharge ou une fois par combat) et l'annonce. */
function employer(x, u, def, action = {}) {
  x.auteur = u.id;
  const c = u.capacites.find((k) => k.id === def.id);
  if (def.limite === 'combat') {
    c.utilisations = (c.utilisations ?? 0) + 1;
    if (c.utilisations >= (def.fois ?? 1)) c.utilisee = true;
  } else if (typeof def.limite === 'number') c.pret = x.s.round + def.limite;
  u.capaciteCeTour = true;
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

function poserEffet(x, u, nouveau) {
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
function relever(x, a, source, { demi = true } = {}) {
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

const EFFETS_DES_CAPACITES = {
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
const COUPS_SPECIAUX = {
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

// ---------- Fin du combat ----------

function verifierFin(x) {
  const { s } = x;
  if (s.issue) return;
  // Objectifs de la mission (caisses, coffres, proie, case de l'objectif secondaire).
  const parObjectif = suivreObjectifs(s, x.ev);
  if (parObjectif) {
    finir(x, parObjectif);
    return;
  }
  if (!Q.presents(s, 'ennemis').length) finir(x, { vainqueur: 'joueurs', raison: 'ennemis-elimines' });
  else if (!Q.presents(s, 'joueurs').filter(Q.compte).length) finir(x, { vainqueur: 'ennemis', raison: 'groupe-elimine' });
}

/** Après le dernier round : victoire si l'ennemi a perdu plus de combattants que le groupe. */
function issueAuDernierRound(s) {
  const tenu = issueObjectifAuDernierRound(s);
  if (tenu) return tenu;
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
