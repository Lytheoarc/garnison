// Moteur du combat (étapes 4 à 6) : tours des deux camps, phases, déplacements, charges, tir,
// corps à corps, blessures, moral et fin du combat.
//
// Un round : le tour des joueurs, puis celui des ennemis. Chaque tour suit cinq phases :
// récupération, charges, mouvement, tir, corps à corps. Pendant les charges, le mouvement et le tir
// des joueurs, le moteur attend leurs actions puis leur « Prêt » (etat.attente = 'joueurs') ; une
// phase où personne ne peut rien faire passe d'office. Tout le reste
// (récupération, tour ennemi, coups au corps à corps) se déroule pas à pas avec l'action
// « avancer » (etat.attente = 'auto'), pour que l'interface puisse animer chaque pas.
// Un joueur choisit sa cible au corps à corps quand vient son coup (etat.attente = 'choix').
//
// Les fonctions publiques sont pures : elles rendent un nouvel état et des événements.

import { Tirage } from './des.js';
import { cle, distance } from './hex.js';
import * as carte from './carte.js';
import * as R from './regles.js';
import * as Q from './requetes.js';
import { decider, choisirCibleMelee } from './ia.js';

export const VERSION_ETAT = 3;
export const PHASES = ['recuperation', 'charges', 'mouvement', 'tir', 'corps-a-corps'];
export const NOMS_PHASES = { recuperation: 'Récupération', charges: 'Charges', mouvement: 'Mouvement', tir: 'Tir', 'corps-a-corps': 'Corps à corps' };
const GRAVITE = { debout: 0, 'a-terre': 1, sonne: 2, 'hors-de-combat': 3 };

export const tourVide = () => ({
  bouge: false, couru: false, charge: false, tire: false, demi: false, releve: false, engage: false, inactif: false, desengage: false,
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

function choisir(etat, action) {
  if (etat.attente !== 'choix' || !etat.choix) return refus(etat, 'aucun choix en attente');
  if (action.joueur && action.joueur !== etat.choix.joueur) return refus(etat, 'ce choix revient à un autre joueur');
  if (!etat.choix.cibles.includes(action.cible)) return refus(etat, 'cette cible n\'est pas au contact');
  const x = ouvrir(etat);
  const etape = x.s.file.shift();
  x.s.attente = 'auto';
  x.s.choix = null;
  frapper(x, Q.combattant(x.s, etape.id), Q.combattant(x.s, action.cible));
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

/** Console de l'hôte : termine un combat bloqué. Chaque usage est noté dans le journal. */
function commandeConsole(etat, action) {
  if (etat.issue) return refus(etat, 'le combat est déjà terminé');
  if (action.commande !== 'victoire' && action.commande !== 'repli') return refus(etat, `commande inconnue : ${action.commande}`);
  const x = ouvrir(etat);
  x.ev.push({ type: 'console', commande: action.commande });
  finir(x, action.commande === 'victoire' ? { vainqueur: 'joueurs', raison: 'console' } : { vainqueur: 'ennemis', raison: 'repli' });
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
      if (u.camp === camp) u.tour = tourVide();
      else { u.tour.engage = false; u.tour.releve = false; }
    }
    if (doitTesterDeroute(s, camp)) s.file.push({ type: 'deroute', camp });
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
    for (const u of s.combattants) u.paradeUtilisee = false;
    s.file = ordreDesCoups(x);
    if (s.file.length) s.file.push({ type: 'seuls' });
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

/** Un joueur a-t-il encore une action possible dans la phase ? Se désengager compte. */
export function joueurPeutAgir(s, j) {
  const unites = Q.presents(s, 'joueurs').filter((u) => u.joueur === j);
  if (s.phase === 'charges') return unites.some((u) => Q.ciblesCharge(s, u).length > 0);
  if (s.phase === 'mouvement') return unites.some((u) => Q.peutBouger(s, u));
  if (s.phase === 'tir') return unites.some((u) => Q.ciblesTir(s, u).length > 0);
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
 * un saut raté le fait tomber sur la case visée. Rend { metres, arret }.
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
  }
  vider();
  return { metres, arret: null };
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
 * Déplacement normal. Un personnage retenu au contact se désengage : chaque ennemi debout
 * à son contact lui porte d'abord un coup d'opportunité ; s'il tombe, il reste sur place.
 */
function deplacerUnite(x, u, portee, k) {
  const noeud = portee.get(k);
  const adversaires = Q.ennemisAuContact(x.s, u).filter(Q.actif);
  u.tour.bouge = true;
  if (adversaires.length) {
    u.tour.desengage = true;
    x.ev.push({ type: 'desengagement', id: u.id, ennemis: adversaires.map((e) => e.id) });
    for (const e of adversaires) {
      if (!Q.surCarte(u) || u.etat !== 'debout') break;
      attaque(x, e, u, Q.armesMelee(x.s, e)[0], { gratuit: true });
    }
    if (!Q.surCarte(u) || u.etat !== 'debout') return;
  }
  if (noeud.mode === 'course') u.tour.couru = true;
  parcourir(x, u, carte.etapesVers(portee, k), noeud.mode);
}

/** Charge : jusqu'à 2 × MV vers un ennemi visible, elle finit au contact. */
function chargerUnite(x, u, option) {
  const cible = Q.combattant(x.s, option.cible);
  u.tour.bouge = true;
  u.tour.charge = true;
  x.ev.push({ type: 'charge', id: u.id, cible: cible.id, metres: option.cout, portee: Q.porteeDeCharge(x.s, u) });
  const r = parcourir(x, u, option.chemin, 'charge');
  if (r.arret) {
    x.ev.push({ type: 'charge-ratee', id: u.id, cible: cible.id, raison: r.arret });
    return;
  }
  // Premier round de cette mêlée : le chargeur frappe d'abord, une lance aussi.
  u.tour.engage = true;
  cible.tour.engage = true;
}

/** Fuite : 2D6 m droit loin des ennemis ; arrivé au bord de la carte, le personnage la quitte. */
function fuir(x, u) {
  const { s, t, ev } = x;
  const des = deuxDes(t);
  const metres = des[0] + des[1];
  u.tour.bouge = true;
  ev.push({ type: 'fuite', id: u.id, des, metres });
  const adversaires = Q.presents(s, Q.campAdverse(u.camp));
  const res = carte.chemins(s.carte, s.regles, u, metres, { bloquees: Q.occupees(s, u.id) });
  const eloignement = (n) => (adversaires.length ? Math.min(...adversaires.map((a) => distance(a, n))) : 0);
  let meilleur = null;
  for (const n of res.values()) {
    if (!meilleur || eloignement(n) > eloignement(meilleur) || (eloignement(n) === eloignement(meilleur) && n.cout < meilleur.cout)) meilleur = n;
  }
  const k = cle(meilleur.q, meilleur.r);
  const r = parcourir(x, u, carte.etapesVers(res, k), 'fuite');
  if (!r.arret && Q.surCarte(u) && carte.estBordure(s.carte, u.q, u.r) && meilleur.cout < metres) {
    u.etat = 'enfui';
    u.fuite = false;
    ev.push({ type: 'enfui', id: u.id });
  }
}

// ---------- Tir ----------

function tirerUnite(x, u, d) {
  const { s, t, ev } = x;
  const cible = Q.combattant(s, d.cible);
  u.tour.tire = true;
  for (let i = 0; i < d.tirs; i++) {
    if (!Q.surCarte(cible)) break;
    const de = t.d6();
    const e = {
      type: 'tir', id: u.id, cible: cible.id, arme: d.arme, distance: d.distance, portee: d.portee,
      longue: d.longue, couvert: d.couvert, toucher: { seuil: d.seuil, de, ok: de >= d.seuil },
    };
    ev.push(e);
    if (e.toucher.ok) resoudreBlessure(x, e, cible, d, {});
  }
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
      enLice = enLice.filter((u, i) => suites.filter((x) => x === suites[i]).length > 1);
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

function executerCoup(x, etape) {
  const { s, ev } = x;
  const u = Q.combattant(s, etape.id);
  if (!u || !Q.surCarte(u) || !Q.actif(u)) return;
  const cibles = Q.ennemisAuContact(s, u);
  if (!cibles.length) return;
  if (u.camp === 'joueurs' && cibles.length > 1) {
    s.attente = 'choix';
    s.choix = { joueur: u.joueur, id: u.id, cibles: cibles.map((c) => c.id) };
    s.file.unshift(etape);
    ev.push({ type: 'choix', ...s.choix });
    return;
  }
  frapper(x, u, u.camp === 'joueurs' ? cibles[0] : choisirCibleMelee(s, u, cibles));
}

/** Toutes les attaques d'un personnage ; si sa cible tombe, il frappe un autre ennemi au contact. */
function frapper(x, u, cibleChoisie) {
  const { s } = x;
  const n = Q.nombreAttaques(s, u);
  const armes = Q.armesMelee(s, u);
  const deuxArmes = n > u.profil.ATT && armes.length > 1;
  let cible = cibleChoisie;
  for (let i = 0; i < n; i++) {
    if (!Q.actif(u) || !Q.surCarte(u)) break;
    if (!cible || !Q.surCarte(cible) || distance(cible, u) !== 1) {
      const autres = Q.ennemisAuContact(s, u);
      if (!autres.length) break;
      cible = choisirCibleMelee(s, u, autres);
    }
    const arme = deuxArmes && i === n - 1 ? armes[1] : armes[0];
    attaque(x, u, cible, arme, { numero: i + 1, sur: n });
  }
}

/** Une attaque au corps à corps. `gratuit` : coup d'opportunité, touché d'office. */
function attaque(x, u, cible, arme, { gratuit = false, numero = 1, sur = 1 } = {}) {
  const { s, t, ev } = x;
  const d = Q.detailsCorps(s, u, cible, arme, u.tour.engage);
  const e = { type: 'coup', id: u.id, cible: cible.id, arme: arme.id, numero, sur };
  if (gratuit) e.gratuit = true;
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
    if (p.peut && !cible.paradeUtilisee && Q.actif(cible) && de < 6) {
      cible.paradeUtilisee = true;
      const des = [t.d6()];
      let reussie = des[0] > de;
      if (!reussie && p.relance) {
        des.push(t.d6());
        reussie = des[1] > de;
      }
      e.parade = { des, contre: de, ok: reussie };
      if (reussie) return;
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

/** Seul contre plusieurs : à la fin du corps à corps de son camp, test de Sang-froid ou fuite. */
function testsSeulContrePlusieurs(x) {
  const { s, t, ev } = x;
  const regle = C(s).seulContrePlusieurs;
  for (const u of Q.presents(s, s.camp)) {
    if (!Q.actif(u) || !Q.surCarte(u)) continue;
    const contre = Q.ennemisAuContact(s, u).filter(Q.actif);
    if (contre.length < regle.ennemis) continue;
    const allies = Q.presents(s, u.camp).filter((a) => a.id !== u.id && Q.actif(a) && distance(a, u) <= regle.porteeAllie);
    if (allies.length) continue;
    const des = deuxDes(t);
    const total = des[0] + des[1];
    const reussi = total <= u.profil.SF;
    ev.push({ type: 'test', id: u.id, nature: 'seul', seuil: u.profil.SF, des, total, reussi });
    if (reussi) continue;
    for (const e of contre) {
      if (!Q.surCarte(u)) break;
      attaque(x, e, u, Q.armesMelee(s, e)[0], { gratuit: true });
    }
    if (Q.surCarte(u) && u.etat === 'debout') {
      u.fuite = true;
      fuir(x, u);
    }
  }
}

// ---------- Récupération et moral ----------

function recuperer(x, u) {
  const { s, t, ev } = x;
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
    const sf = Q.sangFroid(s, u);
    const des = deuxDes(t);
    const total = des[0] + des[1];
    const reussi = total <= sf;
    ev.push({ type: 'test', id: u.id, nature: 'ralliement', seuil: sf, des, total, reussi });
    if (reussi) {
      u.fuite = false;
      u.tour.inactif = true;
    }
  }
}

function doitTesterDeroute(s, camp) {
  const effectif = Q.duCamp(s, camp).length;
  return Q.pertes(s, camp) * 100 >= C(s).deroute[camp] * effectif && Q.presents(s, camp).length > 0;
}

/** Test de déroute au début du tour : 2D6 sous le Sang-froid du meneur, sinon le camp fuit. */
function testDeroute(x, camp) {
  const { s, t, ev } = x;
  const m = Q.meneur(s, camp) ?? Q.presents(s, camp)[0];
  if (!m) return;
  const des = deuxDes(t);
  const total = des[0] + des[1];
  const reussi = total <= m.profil.SF;
  ev.push({
    type: 'deroute', camp, meneur: m.id, seuil: m.profil.SF, des, total, reussi,
    pertes: Q.pertes(s, camp), effectif: Q.duCamp(s, camp).length,
  });
  if (!reussi) finir(x, { vainqueur: Q.campAdverse(camp), raison: 'deroute', camp });
}

// ---------- Fin du combat ----------

function verifierFin(x) {
  const { s } = x;
  if (s.issue) return;
  if (!Q.presents(s, 'ennemis').length) finir(x, { vainqueur: 'joueurs', raison: 'ennemis-elimines' });
  else if (!Q.presents(s, 'joueurs').length) finir(x, { vainqueur: 'ennemis', raison: 'groupe-elimine' });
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
    blesses: Q.duCamp(s, 'joueurs').filter((u) => u.etat === 'hors-de-combat').map((u) => u.id),
  };
  s.attente = 'fin';
  s.file = [];
  s.choix = null;
  s.prets = {};
  ev.push({ type: 'fin', issue: s.issue });
}
