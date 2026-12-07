// Capacités des champions, version 2 (seize classes) : dix essais seulement pendant la
// construction, pour les bogues et l'équilibre (décision du 7 décembre). La couverture complète
// des règles viendra à la fin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerPartie, exporter, importer } from '../src/core/etat.js';
import * as carte from '../src/core/carte.js';
import * as Q from '../src/core/requetes.js';
import * as K from '../src/core/capacites.js';
import { preparerRegles } from '../src/core/mission.js';
import { recalculerProfil, aEffet } from '../src/core/effets.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { etiquettes } from '../src/render/plateau.js';
import { joueursDuGroupe } from '../src/render/couleurs.js';
import { donnees, combatDEssai, unite, pos, aleaPour, jouer, trouver } from './outils-combat.mjs';

const regles = preparerRegles(donnees);

/** Un champion posé à la main, avec toutes ses capacités (ou seulement celles du départ). */
function champion(archetype, colonne, ligne, { toutes = true, ...surcharges } = {}) {
  const u = unite('joueurs', archetype, colonne, ligne, surcharges);
  u.role = 'champion';
  u.capacites = K.capacitesDeDepart(regles, archetype, toutes);
  recalculerProfil(u, regles);
  return u;
}

const utiliser = (etat, id, capacite, extra = {}) => appliquer(etat, { type: 'capacite', joueur: 'j1', id, capacite, ...extra });
const reussir = (r) => {
  assert.notEqual(r.evenements[0]?.type, 'refus', r.evenements[0]?.raison);
  return r;
};
const refuser = (r, motif) => {
  assert.equal(r.evenements[0]?.type, 'refus', 'l\'action devait être refusée');
  if (motif) assert.match(r.evenements[0].raison, motif);
};

/** Avance (avancer, ou « Prêt » quand les joueurs ont la main) jusqu'à la condition. */
function derouler(etat, condition, limite = 300) {
  let courant = etat;
  const evenements = [];
  for (let i = 0; i < limite && !condition(courant); i++) {
    if (courant.issue) break;
    let action = { type: 'avancer' };
    if (courant.attente === 'joueurs') action = { type: 'pret', joueur: 'j1' };
    if (courant.attente === 'choix') action = { type: 'choisir', joueur: 'j1', cible: courant.choix.cibles[0] };
    const r = appliquer(courant, action);
    if (r.evenements[0]?.type === 'refus') throw new Error(`blocage : ${r.evenements[0].raison}`);
    courant = r.etat;
    evenements.push(...r.evenements);
  }
  assert.ok(condition(courant), 'condition jamais atteinte');
  return { etat: courant, evenements };
}

/** Un affamé qui ne bouge pas : les essais sur plusieurs rounds restent sans corps à corps. */
const immobile = (colonne, ligne) => unite('ennemis', 'affame', colonne, ligne, { profil: { MV: 0 } });
const mainEnPhase = (phase, round = 1) => (e) => e.camp === 'joueurs' && e.attente === 'joueurs' && e.phase === phase && e.round === round;

test('limites : verrouillée, passive, bonne phase, bon joueur, une par tour, recharge, une fois par combat', () => {
  const depart = combatDEssai([
    champion('sergent', 12, 20, { toutes: false }), champion('apprenti-sorcier', 14, 20), champion('tireur', 18, 20), immobile(12, 10),
  ]);
  refuser(utiliser(depart, 'p1', 'manoeuvre', { cible: 'p2' }), /case de capacité/);
  refuser(utiliser(depart, 'p1', 'coup-de-bouclier', { cible: 'e1' }), /quand vient son coup/);
  refuser(utiliser(depart, 'p2', 'oeil-des-arcanes'), /toujours active/);
  refuser(utiliser(depart, 'p3', 'tir-vise', { cible: 'e1' }), /en phase de tir/);
  refuser(appliquer(depart, { type: 'capacite', joueur: 'j2', id: 'p1', capacite: 'garde', cible: 'p2' }), /un autre joueur/);
  const { etat } = reussir(utiliser(depart, 'p1', 'garde', { cible: 'p2' }));
  const mur = K.cibles(depart, trouver(depart, 'p1'), 'mur-de-boucliers').cases[0];
  refuser(utiliser(etat, 'p1', 'mur-de-boucliers', mur), /une capacité par tour/);
  assert.deepEqual(K.disponibilite(etat, trouver(etat, 'p1'), 'garde'), { ok: false, raison: 'prête dans 3 rounds', recharge: 3 });
  // Mur de boucliers : trois fois par combat.
  const premierMur = reussir(utiliser(depart, 'p1', 'mur-de-boucliers', mur)).etat;
  assert.ok(!K.disponibilite(premierMur, trouver(premierMur, 'p1'), 'mur-de-boucliers').epuisee);
  const deuxFois = structuredClone(depart);
  deuxFois.combattants[0].capacites.find((c) => c.id === 'mur-de-boucliers').utilisations = 2;
  const troisieme = reussir(utiliser(deuxFois, 'p1', 'mur-de-boucliers', mur)).etat;
  assert.equal(K.disponibilite(troisieme, trouver(troisieme, 'p1'), 'mur-de-boucliers').epuisee, true);
  // Une fois par combat : la permutation échange les places, puis ne revient pas.
  const permute = reussir(utiliser(etat, 'p2', 'permutation', { cible: 'p3' })).etat;
  assert.deepEqual([trouver(permute, 'p2').q, trouver(permute, 'p2').r], [pos(18, 20).q, pos(18, 20).r]);
  assert.equal(K.disponibilite(permute, trouver(permute, 'p2'), 'permutation').epuisee, true);
  // Au round 4, la garde est de nouveau prête.
  const round4 = derouler(etat, mainEnPhase('mouvement', 4)).etat;
  assert.equal(K.disponibilite(round4, trouver(round4, 'p1'), 'garde').ok, true);
});

test('Fléchette de sommeil : touchée, la cible est sonnée sans blessure, une seule fois par combat', () => {
  const etat = combatDEssai([champion('tireur', 12, 20), immobile(12, 12)], { phase: 'tir', alea: aleaPour([6]) });
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'flechette-de-sommeil', { cible: 'e1' }));
  assert.equal(trouver(apres, 'e1').etat, 'sonne');
  assert.ok(!evenements.some((e) => e.type === 'blessure'));
  assert.equal(K.disponibilite(apres, trouver(apres, 'p1'), 'flechette-de-sommeil').epuisee, true);
});

test('Charge de poudre : elle saute au début du tour suivant des joueurs et touche chacun à 1 m, amis compris', () => {
  const etat = combatDEssai([champion('nain-prospecteur', 12, 20), unite('joueurs', 'spadassin', 11, 18), immobile(13, 18), immobile(12, 2)]);
  const lieu = pos(12, 18);
  const posee = reussir(utiliser(etat, 'p1', 'charge-de-poudre', lieu)).etat;
  assert.equal(posee.terrain.charges.length, 1);
  const { etat: apres, evenements } = derouler(posee, (e) => Boolean(e.issue) || mainEnPhase('mouvement', 2)(e));
  assert.ok(evenements.some((e) => e.type === 'explosion'));
  const touches = evenements.filter((e) => e.type === 'touche').map((e) => e.id).sort();
  assert.deepEqual(touches, ['e1', 'p2']);
  assert.equal(apres.terrain.charges.length, 0);
});

test('Leurre : l\'ennemi le charge, et il vole en éclats au premier coup, sans butin, sans perte ni déroute', () => {
  const etat = combatDEssai([champion('halfelin', 12, 22), unite('ennemis', 'affame', 12, 10)]);
  const avecLeurre = reussir(utiliser(etat, 'p1', 'leurre', pos(12, 18))).etat;
  const leurre = avecLeurre.combattants.find((u) => u.leurre);
  assert.ok(leurre && leurre.role === 'invocation');
  const { etat: apres, evenements } = derouler(avecLeurre, mainEnPhase('mouvement', 2));
  assert.ok(evenements.some((e) => e.type === 'charge' && e.cible === leurre.id), 'l\'ennemi charge le mannequin');
  assert.equal(trouver(apres, leurre.id).etat, 'hors-de-combat');
  assert.ok(!evenements.some((e) => e.type === 'coup' && e.id === leurre.id), 'un mannequin ne frappe pas');
  assert.equal(apres.butin, 0);
  assert.ok(!evenements.some((e) => e.type === 'deroute'));
});

test('Bulle : la blessure suivante est annulée ; le Fouet de pénitence n\'entame pas le pénitent et donne +1 SF autour', () => {
  const etat = combatDEssai([
    champion('apprenti-sorcier', 12, 20), champion('penitent', 13, 20), unite('joueurs', 'spadassin', 14, 20), immobile(12, 6),
  ], { alea: aleaPour([6]) });
  const sf = trouver(etat, 'p3').profil.SF;
  const { etat: apres, evenements } = jouer(etat,
    { type: 'capacite', joueur: 'j1', id: 'p1', capacite: 'bulle', cible: 'p2' },
    { type: 'capacite', joueur: 'j1', id: 'p2', capacite: 'fouet-de-penitence' });
  assert.ok(evenements.some((e) => e.type === 'bulle' && e.id === 'p2'));
  assert.equal(trouver(apres, 'p2').pv, 2);
  assert.ok(!aEffet(trouver(apres, 'p2'), 'bulle'), 'la bulle a servi');
  assert.equal(trouver(apres, 'p3').profil.SF, sf + 1);
});

test('Régénération : sonné, le guerrier homme-lézard se relève sur 4+ et garde tout son mouvement', () => {
  const etat = combatDEssai([champion('guerrier-homme-lezard', 12, 20, { etat: 'sonne' }), immobile(12, 4)], { alea: aleaPour([4]) });
  const { etat: apres, evenements } = derouler(etat, mainEnPhase('mouvement', 2));
  const test_ = evenements.find((e) => e.type === 'test' && e.nature === 'regeneration');
  assert.equal(test_?.reussi, true);
  const lezard = trouver(apres, 'p1');
  assert.equal(lezard.etat, 'debout');
  assert.ok(!lezard.tour.demi, 'il garde tout son mouvement');
});

test('Danse des lames : au coup de l\'écorcheuse, une attaque contre chaque ennemi au contact', () => {
  const etat = combatDEssai([champion('ecorcheuse', 12, 20), unite('ennemis', 'affame', 12, 19), unite('ennemis', 'affame', 13, 20)]);
  const { etat: auCoup } = derouler(etat, (e) => e.attente === 'choix' && e.choix.id === 'p1');
  assert.ok(auCoup.choix.capacites.includes('danse-des-lames'));
  const { etat: apres, evenements } = reussir(appliquer(auCoup, { type: 'choisir', joueur: 'j1', capacite: 'danse-des-lames' }));
  const coups = evenements.filter((e) => e.type === 'coup' && e.id === 'p1');
  assert.deepEqual(coups.map((e) => e.cible).sort(), ['e1', 'e2']);
  assert.equal(K.disponibilite(apres, trouver(apres, 'p1'), 'danse-des-lames').epuisee, true);
});

test('couleurs : un joueur par champion ; ses suivants ont sa couleur et son initiale en minuscule, numérotée', () => {
  const etat = creerPartie(donnees, { graine: 'couleurs', champions: 3, suivants: 2 });
  const noms = etiquettes(etat);
  const joueurs = joueursDuGroupe(etat);
  const champions = etat.combattants.filter((u) => u.role === 'champion');
  assert.deepEqual(champions.map((c) => joueurs.get(c.id).nom), ['Joueur 1', 'Joueur 2', 'Joueur 3']);
  assert.equal(new Set(champions.map((c) => joueurs.get(c.id).couleur)).size, 3);
  for (const c of champions) {
    const siens = etat.combattants.filter((u) => u.champion === c.id);
    assert.equal(siens.length, 2);
    siens.forEach((s, k) => {
      assert.equal(joueurs.get(s.id).couleur, joueurs.get(c.id).couleur);
      assert.equal(noms.get(s.id), `${noms.get(c.id).toLowerCase()}${k + 1}`);
    });
  }
});

test('jeu automatique : six champions avec toutes leurs capacités, chaque combat finit sans refus', () => {
  const vues = new Set();
  for (const graine of ['auto-1', 'auto-2', 'auto-3']) {
    const etat = creerPartie(donnees, { graine, champions: 6, toutes: true });
    const { etat: fin, evenements } = jouerJusquALaFin(etat, { garderEvenements: true });
    assert.ok(fin.issue, `${graine} : pas d'issue`);
    assert.ok(fin.issue.round <= fin.regles.combat.roundsMax);
    const refus = evenements.find((e) => e.type === 'refus');
    assert.ok(!refus, `${graine} : ${refus?.raison}`);
    for (const e of evenements) if (e.type === 'capacite') vues.add(e.capacite);
  }
  assert.ok(vues.size >= 20, `seulement ${vues.size} capacités utilisées`);
});

test('pureté : une capacité ne touche pas à l\'état reçu, et une partie exportée rejoue à l\'identique', () => {
  const etat = combatDEssai([champion('ratier', 12, 20), champion('nain-prospecteur', 6, 20), immobile(12, 12)]);
  const avant = JSON.stringify(etat);
  const r1 = reussir(utiliser(etat, 'p1', 'chausse-trappes', K.cibles(etat, trouver(etat, 'p1'), 'chausse-trappes').cases[0]));
  const lieu = K.cibles(r1.etat, trouver(r1.etat, 'p2'), 'barricade').cases[0];
  const r2 = reussir(utiliser(r1.etat, 'p2', 'barricade', lieu));
  assert.equal(JSON.stringify(etat), avant);
  assert.equal(r2.etat.terrain.chausse.length, 3);
  assert.equal(carte.typeCase(Q.carteDe(r2.etat), lieu.q, lieu.r), 'muret');
  const suite = (e) => derouler(e, mainEnPhase('mouvement', 2)).evenements;
  assert.deepEqual(suite(importer(exporter(r2.etat))), suite(r2.etat));
});
