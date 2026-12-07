// Capacités des champions (étape 6 bis) : limites, chacune des 36 capacités, suivants et chien,
// sauvegarde, pureté du moteur et jeu automatique.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, exporter, importer } from '../src/core/etat.js';
import { distance, cle } from '../src/core/hex.js';
import * as carte from '../src/core/carte.js';
import * as Q from '../src/core/requetes.js';
import * as K from '../src/core/capacites.js';
import { preparerRegles } from '../src/core/mission.js';
import { recalculerProfil, aEffet, effet } from '../src/core/effets.js';
import { joueurPeutAgir } from '../src/core/combat.js';
import { prochaineActionDuGroupe } from '../src/core/autojeu.js';
import { deciderCapacite, deciderCoup } from '../src/core/ia.js';
import { donnees, combatDEssai, unite, cartePlate, pos, aleaPour, jouer, avancerJusqua, trouver } from './outils-combat.mjs';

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

const auChoix = (e) => e.attente === 'choix';
/** Un affamé qui ne bouge pas : les tests sur plusieurs rounds restent sans corps à corps. */
const immobile = (colonne, ligne, surcharges = { profil: { MV: 0 } }) => unite('ennemis', 'affame', colonne, ligne, surcharges);
const tourEnnemi = (e) => e.camp === 'ennemis';
const mainEnPhase = (phase, round = 1) => (e) => e.camp === 'joueurs' && e.attente === 'joueurs' && e.phase === phase && e.round === round;

// ---------- Limites ----------

test('limites : verrouillée, passive, une par tour, recharge en rounds, une fois par combat, bonne phase', () => {
  const depart = combatDEssai([champion('spadassin', 12, 20, { toutes: false }), champion('chasseur', 6, 20), immobile(12, 12)]);
  refuser(utiliser(depart, 'p1', 'defi', { cible: 'e1' }), /progression/);
  refuser(utiliser(depart, 'p1', 'lame-dansante'), /quand vient son coup/);
  refuser(utiliser(depart, 'p2', 'coureur-des-bois'), /toujours active/);
  refuser(utiliser(depart, 'p2', 'lacet', { cible: 'e1' }), /en phase de tir/);
  refuser(appliquer(depart, { type: 'capacite', joueur: 'j2', id: 'p1', capacite: 'riposte' }), /un autre joueur/);
  const { etat } = reussir(utiliser(depart, 'p1', 'riposte'));
  refuser(utiliser(etat, 'p1', 'pas-de-l-ombre', { q: pos(12, 18).q, r: pos(12, 18).r }), /une capacité par tour/);
  const p1 = trouver(etat, 'p1');
  assert.deepEqual(K.disponibilite(etat, p1, 'riposte'), { ok: false, raison: 'prête dans 2 rounds', recharge: 2 });
  // Une fois par combat : le chien ne revient pas.
  const lieu = K.cibles(etat, trouver(etat, 'p2'), 'chien-de-chasse').cases[0];
  const avecChien = reussir(utiliser(etat, 'p2', 'chien-de-chasse', lieu)).etat;
  assert.equal(K.disponibilite(avecChien, trouver(avecChien, 'p2'), 'chien-de-chasse').epuisee, true);
  // Au round 3, la riposte est de nouveau prête.
  const round3 = derouler(etat, mainEnPhase('mouvement', 3)).etat;
  assert.equal(K.disponibilite(round3, trouver(round3, 'p1'), 'riposte').ok, true);
});

test('main des joueurs : une capacité prête garde la phase de mouvement ouverte, pas celle des charges', () => {
  // Un frère d'armes au contact d'un ennemi ne peut ni charger ni tirer ; Bénédiction est de toute la main.
  const etat = combatDEssai([champion('frere-d-armes', 12, 20, { toutes: false, tour: { ...unite('joueurs', 'frere-d-armes', 0, 0).tour, bouge: true } }), unite('ennemis', 'affame', 12, 4)], { phase: 'charges' });
  assert.equal(joueurPeutAgir(etat, 'j1'), false, 'les charges passent');
  assert.equal(joueurPeutAgir({ ...etat, phase: 'mouvement' }, 'j1'), true, 'le mouvement attend le joueur');
  assert.equal(joueurPeutAgir({ ...etat, phase: 'tir' }, 'j1'), false);
});

test('console : « capacites » donne les six capacités, « recharger » remet les compteurs à zéro', () => {
  const etat = combatDEssai([champion('jeune-loup', 12, 20, { toutes: false }), unite('ennemis', 'affame', 12, 4)]);
  assert.equal(trouver(etat, 'p1').profil.MV, 4);
  const toutes = reussir(appliquer(etat, { type: 'console', commande: 'capacites' })).etat;
  assert.ok(trouver(toutes, 'p1').capacites.every((c) => c.debloquee));
  assert.equal(trouver(toutes, 'p1').profil.MV, 5, 'Vif comme le loup : +1 MV dès qu\'elle est débloquée');
  const apres = reussir(utiliser(toutes, 'p1', 'cri-de-meute')).etat;
  const recharge = reussir(appliquer(apres, { type: 'console', commande: 'recharger' })).etat;
  assert.equal(K.disponibilite(recharge, trouver(recharge, 'p1'), 'cri-de-meute').ok, true);
});

// ---------- Spadassin ----------

test('Riposte : une parade de plus, et chaque coup paré en rend un aussitôt', () => {
  const etat = combatDEssai([
    champion('spadassin', 12, 20, { toutes: false, profil: { INI: 1 } }),
    unite('ennemis', 'affame', 12, 19, { profil: { INI: 5 } }),
  ], { alea: aleaPour([5, 6, 1, 1]) });
  const apres = reussir(utiliser(etat, 'p1', 'riposte')).etat;
  assert.equal(Q.parade(apres, trouver(apres, 'p1')).max, 2);
  const { evenements } = derouler(apres, tourEnnemi);
  const i = evenements.findIndex((e) => e.type === 'riposte');
  assert.ok(i > 0, 'une riposte');
  assert.deepEqual([evenements[i].id, evenements[i].cible], ['p1', 'e1']);
  assert.ok(evenements[i - 1].parade.ok);
  assert.equal(evenements[i + 1].type, 'coup');
  assert.ok(evenements[i + 1].riposte);
});

test('Maître d\'escrime : deux parades par phase de corps à corps', () => {
  const etat = combatDEssai([champion('spadassin', 12, 20), unite('ennemis', 'affame', 12, 12)]);
  assert.equal(Q.parade(etat, trouver(etat, 'p1')).max, 2);
  const sans = combatDEssai([champion('spadassin', 12, 20, { toutes: false }), unite('ennemis', 'affame', 12, 12)]);
  assert.equal(Q.parade(sans, trouver(sans, 'p1')).max, 1);
});

test('Pas de l\'ombre : quitte le contact sans coup d\'opportunité et peut finir au contact d\'un autre ennemi', () => {
  const etat = combatDEssai([
    champion('spadassin', 12, 20, { toutes: false }),
    unite('ennemis', 'affame', 12, 19), unite('ennemis', 'affame', 12, 16),
  ]);
  const p1 = trouver(etat, 'p1');
  const e2 = trouver(etat, 'e2');
  const visee = K.cibles(etat, p1, 'pas-de-l-ombre').cases.find((c) => distance(c, e2) === 1);
  assert.ok(visee, 'une case au contact du second ennemi est permise');
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'pas-de-l-ombre', visee));
  assert.ok(!evenements.some((e) => e.type === 'desengagement' || e.type === 'coup'));
  const v = trouver(apres, 'p1');
  assert.deepEqual([v.q, v.r], [visee.q, visee.r]);
  assert.equal(v.tour.engage, false, 'sans les bonus de la charge');
  assert.equal(Q.peutBouger(apres, v), false);
});

test('Lame dansante : au coup du spadassin, une attaque contre chaque ennemi au contact', () => {
  const etat = combatDEssai([
    champion('spadassin', 12, 20, { profil: { INI: 6 } }),
    unite('ennemis', 'affame', 12, 19, { profil: { INI: 2 } }), unite('ennemis', 'affame', 13, 20, { profil: { INI: 1 } }),
  ], { alea: aleaPour([1, 1, 1, 1, 1, 1]) });
  const { etat: choix } = derouler(etat, auChoix);
  assert.deepEqual(choix.choix.capacites, ['lame-dansante', 'coup-au-coeur']);
  const { evenements } = reussir(appliquer(choix, { type: 'choisir', joueur: 'j1', capacite: 'lame-dansante' }));
  assert.deepEqual(evenements[0], { type: 'capacite', id: 'p1', capacite: 'lame-dansante' });
  const coups = evenements.filter((e) => e.type === 'coup' && e.id === 'p1');
  assert.deepEqual(coups.map((c) => [c.cible, c.numero, c.sur]), [['e1', 1, 2], ['e2', 2, 2]]);
});

test('Défi : l\'ennemi provoqué charge le spadassin, qui a +1 pour le toucher', () => {
  const etat = combatDEssai([
    champion('spadassin', 12, 20), unite('joueurs', 'jeune-loup', 6, 20), unite('ennemis', 'affame', 7, 15),
  ]);
  const avant = Q.detailsCorps(etat, trouver(etat, 'p1'), trouver(etat, 'e1'), Q.armesMelee(etat, trouver(etat, 'p1'))[0]).toucher;
  const apres = reussir(utiliser(etat, 'p1', 'defi', { cible: 'e1' })).etat;
  const e1 = trouver(apres, 'e1');
  assert.equal(effet(e1, 'defi').par, 'p1');
  assert.equal(Q.detailsCorps(apres, trouver(apres, 'p1'), e1, Q.armesMelee(apres, trouver(apres, 'p1'))[0]).toucher, avant - 1);
  const { evenements } = derouler(apres, (e) => e.camp === 'ennemis' && e.phase === 'mouvement');
  assert.equal(evenements.find((e) => e.type === 'charge')?.cible, 'p1');
});

test('Coup au cœur : une attaque qui blesse sur 2+ sans armure', () => {
  const etat = combatDEssai([
    champion('spadassin', 12, 20, { profil: { INI: 6 } }), unite('ennemis', 'chef-des-affames', 12, 19, { profil: { INI: 1 } }),
  ], { alea: aleaPour([6, 2]) });
  const { etat: choix } = derouler(etat, auChoix);
  const { evenements } = reussir(appliquer(choix, { type: 'choisir', joueur: 'j1', capacite: 'coup-au-coeur', cible: 'e1' }));
  const coup = evenements.find((e) => e.type === 'coup');
  assert.equal(coup.blesser.seuil, 2);
  assert.equal(coup.sauvegarde, undefined, 'pas de sauvegarde d\'armure');
  assert.equal(evenements.filter((e) => e.type === 'coup' && e.id === 'p1').length, 1);
});

// ---------- Tireur ----------

test('Tir visé : +1 pour toucher, sans couvert ni longue portée', () => {
  const plan = cartePlate(24, 24, { '12,6': { type: 'arbre' } });
  const etat = combatDEssai([champion('tireur', 12, 20, { toutes: false }), unite('ennemis', 'affame', 12, 6)], { carte: plan, phase: 'tir' });
  const normal = Q.detailsTir(etat, trouver(etat, 'p1'), trouver(etat, 'e1'));
  assert.ok(normal.couvert && normal.longue);
  const { evenements } = reussir(utiliser(etat, 'p1', 'tir-vise', { cible: 'e1' }));
  const tir = evenements.find((e) => e.type === 'tir');
  assert.equal(tir.toucher.seuil, normal.seuil - 3);
  assert.equal(tir.capacite, 'tir-vise');
});

test('Grappin : jusqu\'à 12 m sur une case vue, même en hauteur, sans test ; il tire ensuite sans malus de mouvement', () => {
  const plan = cartePlate(24, 24, { '12,14': { h: 3 } });
  const etat = combatDEssai([champion('tireur', 12, 20, { toutes: false }), unite('ennemis', 'affame', 12, 2)], { carte: plan });
  const toit = pos(12, 14);
  assert.ok(K.cibles(etat, trouver(etat, 'p1'), 'grappin').cases.some((c) => c.q === toit.q && c.r === toit.r));
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'grappin', toit));
  assert.ok(!evenements.some((e) => e.type === 'test'));
  assert.equal(evenements.find((e) => e.type === 'deplacement').mode, 'grappin');
  const p1 = trouver(apres, 'p1');
  assert.deepEqual([p1.q, p1.r], [toit.q, toit.r]);
  const d = Q.detailsTir(apres, p1, trouver(apres, 'e1'));
  assert.ok(!d.modificateurs.some((m) => m.raison === 'a bougé'));
});

test('Flèche sifflante : la cible est marquée même si le tir rate, et tout le monde la touche mieux', () => {
  const etat = combatDEssai([
    champion('tireur', 12, 20), unite('joueurs', 'chasseur', 14, 20), unite('ennemis', 'affame', 12, 12),
  ], { phase: 'tir', alea: aleaPour([1]) });
  const avant = Q.detailsTir(etat, trouver(etat, 'p2'), trouver(etat, 'e1')).seuil;
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'fleche-sifflante', { cible: 'e1' }));
  assert.equal(evenements.find((e) => e.type === 'tir').toucher.ok, false);
  assert.ok(aEffet(trouver(apres, 'e1'), 'marque'));
  assert.equal(Q.detailsTir(apres, trouver(apres, 'p2'), trouver(apres, 'e1')).seuil, avant - 1);
});

test('Volée : un tir à -1 sur chaque ennemi à 2 m de la case visée, aucun sur les autres', () => {
  const etat = combatDEssai([
    champion('tireur', 12, 22), unite('ennemis', 'affame', 12, 10), unite('ennemis', 'affame', 13, 11), unite('ennemis', 'affame', 3, 10),
  ], { phase: 'tir' });
  const centre = pos(12, 11);
  const normal = Q.detailsTir(etat, trouver(etat, 'p1'), trouver(etat, 'e1')).seuil;
  const { evenements } = reussir(utiliser(etat, 'p1', 'volee', centre));
  const tirs = evenements.filter((e) => e.type === 'tir');
  assert.deepEqual(tirs.map((t) => t.cible).sort(), ['e1', 'e2']);
  assert.equal(tirs.find((t) => t.cible === 'e1').toucher.seuil, Math.min(6, normal + 1));
});

test('Fléchette de sommeil : touchée à 12 m ou moins, la cible est sonnée sans jet pour blesser', () => {
  const etat = combatDEssai([champion('tireur', 12, 20), unite('ennemis', 'chef-des-affames', 12, 10)], { phase: 'tir', alea: aleaPour([6]) });
  assert.equal(K.cibles(combatDEssai([champion('tireur', 12, 22), unite('ennemis', 'affame', 12, 6)], { phase: 'tir' }), champion('tireur', 12, 22), 'flechette-de-sommeil').ids.length, 0, 'trop loin');
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'flechette-de-sommeil', { cible: 'e1' }));
  assert.equal(trouver(apres, 'e1').etat, 'sonne');
  assert.ok(!evenements.some((e) => e.type === 'tir' && e.blesser));
});

test('Regard perçant : 4 m de portée en plus, jamais de malus de longue portée', () => {
  const etat = combatDEssai([champion('tireur', 12, 22), unite('ennemis', 'affame', 12, 0)], { phase: 'tir' });
  const p1 = trouver(etat, 'p1');
  assert.equal(Q.porteeDeTir(etat, p1), 28);
  const d = Q.detailsTir(etat, p1, trouver(etat, 'e1'));
  assert.ok(!d.impossible, d.impossible);
  assert.equal(d.longue, false);
});

// ---------- Jeune loup ----------

test('Saut du loup : charge 2 m plus loin, par-dessus un muret, sans test', () => {
  const plan = cartePlate(24, 24, { '12,16': { type: 'muret' } });
  const etat = combatDEssai([champion('jeune-loup', 12, 20, { toutes: false }), unite('ennemis', 'affame', 12, 10)], { carte: plan, phase: 'charges' });
  const p1 = trouver(etat, 'p1');
  assert.equal(Q.ciblesCharge(etat, p1).length, 0, 'trop loin pour une charge normale');
  assert.deepEqual(K.cibles(etat, p1, 'saut-du-loup').ids, ['e1']);
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'saut-du-loup', { cible: 'e1' }));
  assert.equal(evenements.find((e) => e.type === 'charge').capacite, 'saut-du-loup');
  assert.ok(!evenements.some((e) => e.type === 'test'));
  assert.equal(distance(trouver(apres, 'p1'), trouver(apres, 'e1')), 1);
  assert.ok(trouver(apres, 'p1').tour.engage);
});

test('Cri de meute : +1 MV et +1 INI à lui et aux alliés à 6 m, pendant 2 rounds', () => {
  const etat = combatDEssai([
    champion('jeune-loup', 12, 20, { toutes: false }), unite('joueurs', 'tireur', 14, 20), unite('joueurs', 'tireur', 2, 20), immobile(12, 4),
  ]);
  const { etat: apres } = reussir(utiliser(etat, 'p1', 'cri-de-meute'));
  assert.deepEqual([trouver(apres, 'p1').profil.MV, trouver(apres, 'p1').profil.INI], [5, 4]);
  assert.equal(trouver(apres, 'p2').profil.MV, 5);
  assert.equal(trouver(apres, 'p3').profil.MV, 4, 'trop loin');
  const round2 = derouler(apres, mainEnPhase('mouvement', 2)).etat;
  assert.equal(trouver(round2, 'p2').profil.MV, 5, 'encore là au round 2');
  const { etat: round3, evenements } = derouler(round2, mainEnPhase('mouvement', 3));
  assert.equal(trouver(round3, 'p2').profil.MV, 4, 'fini au début du round 3');
  assert.ok(evenements.some((e) => e.type === 'effet-fin' && e.id === 'p2' && e.source === 'cri-de-meute'));
});

test('Frénésie : deux attaques de plus à ce coup', () => {
  const etat = combatDEssai([
    champion('jeune-loup', 12, 20, { profil: { INI: 6 } }), unite('ennemis', 'ours', 12, 19, { profil: { INI: 1 } }),
  ], { alea: aleaPour([1, 1, 1, 1]) });
  const { etat: choix } = derouler(etat, auChoix);
  const { evenements } = reussir(appliquer(choix, { type: 'choisir', joueur: 'j1', capacite: 'frenesie', cible: 'e1' }));
  const coups = evenements.filter((e) => e.type === 'coup' && e.id === 'p1');
  assert.deepEqual(coups.map((c) => c.sur), [4, 4, 4, 4]);
});

test('Croc-en-jambe : au lieu de frapper, l\'ennemi au contact tombe à terre sur 3+', () => {
  const etat = combatDEssai([
    champion('jeune-loup', 12, 20, { profil: { INI: 6 } }), unite('ennemis', 'affame', 12, 19, { profil: { INI: 1 } }),
  ], { alea: aleaPour([3]) });
  const { etat: choix } = derouler(etat, auChoix);
  const { etat: apres, evenements } = reussir(appliquer(choix, { type: 'choisir', joueur: 'j1', capacite: 'croc-en-jambe', cible: 'e1' }));
  assert.deepEqual(evenements.find((e) => e.type === 'renverse'), { type: 'renverse', id: 'p1', cible: 'e1', seuil: 3, de: 3, ok: true, source: 'croc-en-jambe' });
  assert.ok(!evenements.some((e) => e.type === 'coup' && e.id === 'p1'));
  assert.equal(trouver(apres, 'e1').etat, 'a-terre');
});

test('Hurlement : chaque ennemi à 6 m teste son Sang-froid, et fuit s\'il le rate', () => {
  const etat = combatDEssai([
    champion('jeune-loup', 12, 20), unite('ennemis', 'affame', 12, 16), unite('ennemis', 'affame', 12, 4),
  ], { alea: aleaPour([6, 6, 3, 3]) });
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'hurlement'));
  const tests = evenements.filter((e) => e.type === 'test' && e.nature === 'hurlement');
  assert.deepEqual(tests.map((t) => [t.id, t.reussi]), [['e1', false]]);
  assert.ok(trouver(apres, 'e1').fuite);
  assert.ok(distance(trouver(apres, 'e1'), trouver(apres, 'p1')) > distance(trouver(etat, 'e1'), trouver(etat, 'p1')));
  assert.ok(!trouver(apres, 'e2').fuite);
});

test('Vif comme le loup : +1 MV, et il court même à 8 m d\'un ennemi', () => {
  const etat = combatDEssai([champion('jeune-loup', 12, 20), unite('joueurs', 'jeune-loup', 6, 20), unite('ennemis', 'affame', 9, 15)]);
  const loup = trouver(etat, 'p1');
  assert.equal(loup.profil.MV, 5);
  assert.equal(Q.budgets(etat, loup).course, 10);
  assert.equal(Q.budgets(etat, trouver(etat, 'p2')).course, null);
});

// ---------- Sergent ----------

test('Garde : le tir qui vise l\'allié gardé frappe le sergent', () => {
  const etat = combatDEssai([
    champion('sergent', 12, 20, { toutes: false }), unite('joueurs', 'tireur', 13, 20), unite('ennemis', 'archer-affame', 13, 8),
  ]);
  const apres = reussir(utiliser(etat, 'p1', 'garde', { cible: 'p2' })).etat;
  assert.equal(effet(trouver(apres, 'p2'), 'garde').par, 'p1');
  const { evenements } = derouler(apres, mainEnPhase('mouvement', 2));
  const garde = evenements.find((e) => e.type === 'garde');
  const tir = evenements.find((e) => e.type === 'tir');
  assert.ok(tir, 'l\'archer a tiré');
  assert.equal(garde.protege, 'p2');
  assert.equal(tir.cible, 'p1');
});

test('Mur de boucliers : trois cases de palissade qui bloquent le passage et la vue, pendant 2 rounds', () => {
  const etat = combatDEssai([champion('sergent', 12, 20, { toutes: false }), unite('ennemis', 'archer-affame', 12, 8)]);
  const p1 = trouver(etat, 'p1');
  const devant = pos(12, 18);
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'mur-de-boucliers', devant));
  const cases = evenements.find((e) => e.type === 'terrain').cases;
  assert.equal(cases.length, 3);
  assert.ok(cases.every((c) => distance(c, p1) === 2), 'sur l\'anneau du sergent');
  const vue = Q.carteDe(apres);
  assert.equal(carte.typeCase(vue, devant.q, devant.r), 'palissade');
  assert.equal(Q.caseLibre(apres, devant.q, devant.r), false);
  assert.equal(carte.voit(vue, apres.regles, trouver(apres, 'e1'), trouver(apres, 'p1')), false, 'la vue est coupée');
  assert.equal(apres.carte, etat.carte, 'le plan de la carte ne change pas');
  const round3 = derouler(apres, mainEnPhase('mouvement', 3)).etat;
  assert.equal(round3.terrain.murs.length, 0);
  // Un rocher sur l'anneau : la palissade le saute et garde ses trois cases.
  const avecRocher = combatDEssai([champion('sergent', 12, 20, { toutes: false }), unite('ennemis', 'archer-affame', 12, 8)], { carte: cartePlate(24, 24, { '11,18': { type: 'rocher' } }) });
  const mur = K.zone(avecRocher, trouver(avecRocher, 'p1'), K.definition(avecRocher, 'mur-de-boucliers'), devant);
  assert.equal(mur.length, 3);
  assert.ok(mur.every((c) => Q.caseLibre(avecRocher, c.q, c.r)));
});

test('Ralliement : les alliés en fuite à 8 m se reprennent, et les alliés à 8 m gagnent +1 SF', () => {
  const etat = combatDEssai([
    champion('sergent', 12, 20), unite('joueurs', 'tireur', 12, 14, { fuite: true }), unite('ennemis', 'affame', 2, 4),
  ]);
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'ralliement'));
  assert.ok(evenements.some((e) => e.type === 'rallie' && e.id === 'p2'));
  assert.equal(trouver(apres, 'p2').fuite, false);
  assert.equal(trouver(apres, 'p2').profil.SF, trouver(etat, 'p2').profil.SF + 1);
});

test('Coup de bouclier : repousse l\'ennemi de 2 m, puis il tombe à terre sur 4+', () => {
  const etat = combatDEssai([
    champion('sergent', 12, 20, { profil: { INI: 6 } }), unite('ennemis', 'affame', 13, 20, { profil: { INI: 1 } }),
  ], { alea: aleaPour([4]) });
  const { etat: choix } = derouler(etat, auChoix);
  const { etat: apres, evenements } = reussir(appliquer(choix, { type: 'choisir', joueur: 'j1', capacite: 'coup-de-bouclier', cible: 'e1' }));
  assert.equal(evenements.find((e) => e.type === 'repousse').chemin.length, 3);
  assert.equal(distance(trouver(apres, 'e1'), trouver(apres, 'p1')), 3);
  assert.equal(trouver(apres, 'e1').etat, 'a-terre');
});

test('Charge écrasante : une charge normale, puis la cible tombe à terre sur 4+ avant les coups', () => {
  const etat = combatDEssai([champion('sergent', 12, 20), unite('ennemis', 'affame', 12, 15)], { phase: 'charges', alea: aleaPour([5]) });
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'charge-ecrasante', { cible: 'e1' }));
  assert.equal(evenements.find((e) => e.type === 'charge').capacite, 'charge-ecrasante');
  assert.equal(evenements.find((e) => e.type === 'renverse').ok, true);
  assert.equal(trouver(apres, 'e1').etat, 'a-terre');
});

test('Vétéran : un test de Sang-froid raté se relance', () => {
  const etat = combatDEssai([
    champion('sergent', 12, 20, { fuite: true }), unite('ennemis', 'affame', 2, 4),
  ], { phase: 'corps-a-corps', alea: aleaPour([6, 6, 1, 2]) });
  // Le tour ennemi passe, puis la récupération des joueurs teste le ralliement.
  const sansCombat = { ...etat, camp: 'ennemis', phase: 'corps-a-corps', attente: 'auto', file: [] };
  const { evenements } = derouler(sansCombat, (e) => e.camp === 'joueurs' && e.round === 2 && e.phase !== 'recuperation');
  const test1 = evenements.find((e) => e.type === 'test' && e.nature === 'ralliement');
  assert.deepEqual([test1.des, test1.relance, test1.reussi], [[6, 6], [1, 2], true]);
});

// ---------- Chasseur ----------

test('Chien de chasse : il arrive à 2 m, attend le tour suivant, et ne compte ni dans l\'effectif ni dans les pertes', () => {
  const etat = combatDEssai([champion('chasseur', 12, 20, { toutes: false }), unite('ennemis', 'affame', 12, 4)]);
  const lieu = pos(12, 18);
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'chien-de-chasse', lieu));
  const chien = trouver(apres, evenements.find((e) => e.type === 'invocation').id);
  assert.deepEqual([chien.role, chien.champion, chien.joueur, chien.q, chien.r], ['invocation', 'p1', 'j1', lieu.q, lieu.r]);
  assert.equal(Q.pourquoiImmobile(apres, chien), "vient d'arriver");
  assert.equal(Q.effectif(apres, 'joueurs').length, 1);
  const mort = { ...apres, combattants: apres.combattants.map((u) => (u.id === chien.id ? { ...u, etat: 'hors-de-combat' } : u)) };
  assert.equal(Q.pertes(mort, 'joueurs'), 0);
  const round2 = derouler(apres, mainEnPhase('mouvement', 2)).etat;
  assert.equal(Q.peutBouger(round2, trouver(round2, chien.id)), true);
});

test('Piège à loup : caché, il arrête le premier ennemi qui y passe et le fait tomber', () => {
  // Un rocher ne laisse qu'une case de contact par le haut : la charge finit sur le piège.
  const plan = cartePlate(24, 24, { '11,19': { type: 'rocher' } });
  const etat = combatDEssai([champion('chasseur', 12, 20, { toutes: false }), unite('ennemis', 'affame', 12, 13)], { carte: plan });
  const lieu = pos(12, 19);
  const avecPiege = reussir(utiliser(etat, 'p1', 'piege-a-loup', lieu)).etat;
  assert.ok(Q.piegeSur(avecPiege, lieu.q, lieu.r));
  // L'affamé charge en ligne droite à travers le piège.
  const { etat: apres, evenements } = derouler(avecPiege, (e) => e.camp === 'ennemis' && e.phase === 'mouvement');
  const piege = evenements.find((e) => e.type === 'piege');
  assert.ok(piege, 'le piège s\'est déclenché');
  assert.equal(trouver(apres, 'e1').etat, 'a-terre');
  assert.deepEqual([trouver(apres, 'e1').q, trouver(apres, 'e1').r], [lieu.q, lieu.r]);
  assert.equal(apres.terrain.pieges.length, 0);
});

test('Fumigène : un nuage de 2 m qui coupe la vue pendant 2 rounds', () => {
  const etat = combatDEssai([champion('chasseur', 12, 22), unite('joueurs', 'tireur', 14, 22), immobile(12, 10)]);
  assert.equal(Q.ciblesTir({ ...etat, phase: 'tir' }, trouver(etat, 'p2')).length, 1);
  const nuage = pos(12, 16);
  const { etat: apres, evenements } = reussir(utiliser(etat, 'p1', 'fumigene', nuage));
  assert.equal(evenements.find((e) => e.type === 'terrain').cases.length, 19);
  assert.equal(Q.ciblesTir({ ...apres, phase: 'tir' }, trouver(apres, 'p2')).length, 0, 'plus de ligne de vue');
  const round3 = derouler(apres, mainEnPhase('mouvement', 3)).etat;
  assert.equal(round3.terrain.brouillard.length, 0);
});

test('Lacet : l\'ennemi entravé ne bouge ni ne charge à son prochain tour', () => {
  const etat = combatDEssai([champion('chasseur', 12, 20), unite('ennemis', 'affame', 12, 14)], { phase: 'tir' });
  const { etat: apres } = reussir(utiliser(etat, 'p1', 'lacet', { cible: 'e1' }));
  assert.equal(trouver(apres, 'p1').tour.tire, true, 'au lieu de tirer');
  const { etat: fin, evenements } = derouler(apres, mainEnPhase('mouvement', 2));
  assert.ok(!evenements.some((e) => (e.type === 'charge' || e.type === 'deplacement') && e.id === 'e1'));
  assert.deepEqual([trouver(fin, 'e1').q, trouver(fin, 'e1').r], [trouver(etat, 'e1').q, trouver(etat, 'e1').r]);
  assert.equal(aEffet(trouver(fin, 'e1'), 'entrave'), false, 'fini au tour suivant des joueurs');
});

test('Flèches dentelées : touchée, la cible saigne au début de ses deux prochains tours', () => {
  const etat = combatDEssai([champion('chasseur', 12, 22), immobile(12, 12, { profil: { MV: 0, PV: 3 }, pv: 3 })], { phase: 'tir', alea: aleaPour([6, 1, 6, 6]) });
  const { etat: apres } = reussir(utiliser(etat, 'p1', 'fleches-dentelees', { cible: 'e1' }));
  assert.equal(effet(trouver(apres, 'e1'), 'saigne').restant, 2);
  const { etat: fin, evenements } = derouler(apres, mainEnPhase('mouvement', 3));
  const saignements = evenements.filter((e) => e.type === 'saignement');
  assert.deepEqual(saignements.map((e) => e.restant), [1, 0]);
  assert.equal(aEffet(trouver(fin, 'e1'), 'saigne'), false);
});

test('Coureur des bois : arbres, ruines et murets ne coûtent que 1 m, et il escalade sans test', () => {
  const speciales = { '12,19': { type: 'muret' }, '12,18': { type: 'ruine' } };
  const plan = cartePlate(24, 24, speciales);
  const etat = combatDEssai([champion('chasseur', 12, 20), unite('joueurs', 'tireur', 6, 20), unite('ennemis', 'affame', 12, 2)], { carte: plan });
  const k = cle(pos(12, 19).q, pos(12, 19).r);
  assert.equal(Q.casesDeplacement(etat, trouver(etat, 'p1')).get(k).cout, 1);
  const autre = combatDEssai([unite('joueurs', 'chasseur', 12, 20), unite('ennemis', 'affame', 12, 2)], { carte: plan });
  assert.equal(Q.casesDeplacement(autre, trouver(autre, 'p1')).get(k).cout, 2);
  assert.deepEqual(Q.optionsDeMarche(trouver(etat, 'p1')), { grimpeur: true, leger: true });
});

// ---------- Frère d'armes ----------

test('Imposition des mains : un allié à terre à 2 m se relève aussitôt, à demi-mouvement', () => {
  const etat = combatDEssai([
    champion('frere-d-armes', 12, 20, { toutes: false }), unite('joueurs', 'tireur', 13, 20, { etat: 'a-terre', pv: 0 }), unite('ennemis', 'affame', 2, 4),
  ]);
  const { etat: apres } = reussir(utiliser(etat, 'p1', 'imposition-des-mains', { cible: 'p2' }));
  const p2 = trouver(apres, 'p2');
  assert.deepEqual([p2.etat, p2.pv, p2.tour.demi, p2.tour.releve], ['debout', 1, true, true]);
});

test('Bénédiction : +1 MÊL et +1 SF à lui et aux alliés à 6 m', () => {
  const etat = combatDEssai([champion('frere-d-armes', 12, 20, { toutes: false }), unite('joueurs', 'tireur', 13, 20), unite('ennemis', 'affame', 2, 4)]);
  const { etat: apres } = reussir(utiliser(etat, 'p1', 'benediction'));
  for (const id of ['p1', 'p2']) {
    assert.equal(trouver(apres, id).profil.MEL, trouver(etat, id).profil.MEL + 1);
    assert.equal(trouver(apres, id).profil.SF, trouver(etat, id).profil.SF + 1);
  }
});

test('Châtiment : +2 en Force à ce coup', () => {
  const etat = combatDEssai([
    champion('frere-d-armes', 12, 20, { profil: { INI: 6 } }), unite('ennemis', 'affame', 12, 19, { profil: { INI: 1 } }),
  ], { alea: aleaPour([6, 1]) });
  const { etat: choix } = derouler(etat, auChoix);
  const { evenements } = reussir(appliquer(choix, { type: 'choisir', joueur: 'j1', capacite: 'chatiment', cible: 'e1' }));
  assert.equal(evenements.find((e) => e.type === 'coup' && e.id === 'p1').blesser.seuil, 2, 'Force 5 contre Robustesse 3');
});

test('Lumière aveuglante : les ennemis à 4 m perdent 1 MÊL et 1 TIR pendant 1 round', () => {
  const etat = combatDEssai([champion('frere-d-armes', 12, 20), immobile(12, 17), unite('ennemis', 'archer-affame', 12, 10, { profil: { MV: 0 } })]);
  const { etat: apres } = reussir(utiliser(etat, 'p1', 'lumiere-aveuglante'));
  assert.deepEqual([trouver(apres, 'e1').profil.MEL, trouver(apres, 'e1').profil.TIR], [1, 1]);
  assert.equal(trouver(apres, 'e2').profil.TIR, 3, 'trop loin');
  const round2 = derouler(apres, mainEnPhase('mouvement', 2)).etat;
  assert.equal(trouver(round2, 'e1').profil.MEL, 2);
});

test('Dernier sacrement : un allié hors de combat à 2 m revient à terre avec 1 PV', () => {
  const etat = combatDEssai([
    champion('frere-d-armes', 12, 20), unite('joueurs', 'tireur', 13, 20, { etat: 'hors-de-combat', pv: 0 }), unite('ennemis', 'affame', 2, 4),
  ]);
  assert.equal(Q.pertes(etat, 'joueurs'), 1);
  const { etat: apres } = reussir(utiliser(etat, 'p1', 'dernier-sacrement', { cible: 'p2' }));
  assert.deepEqual([trouver(apres, 'p2').etat, trouver(apres, 'p2').pv], ['a-terre', 1]);
  assert.equal(Q.pertes(apres, 'joueurs'), 0);
});

test('Foi inébranlable : les alliés à 6 m du frère d\'armes ne font pas le test de seul contre plusieurs', () => {
  const pose = (frere) => combatDEssai([
    unite('joueurs', 'spadassin', 15, 15), frere,
    unite('ennemis', 'affame', 15, 14, { profil: { INI: 2 } }), unite('ennemis', 'affame', 16, 15, { profil: { INI: 1 } }),
  ], { carte: cartePlate(30, 30), alea: aleaPour([1, 1, 1, 1, 1, 1]) });
  // Sans la passive, le frère est trop loin pour compter comme allié proche (12 m), et le spadassin teste.
  const sans = derouler(pose(champion('frere-d-armes', 15, 27, { toutes: false })), (e) => e.attente === 'choix' || e.camp === 'ennemis');
  const avec = derouler(pose(champion('frere-d-armes', 20, 15)), (e) => e.attente === 'choix' || e.camp === 'ennemis');
  const finir = (r) => (r.etat.attente === 'choix' ? derouler(reussir(appliquer(r.etat, { type: 'choisir', joueur: 'j1', cible: r.etat.choix.cibles[0] })).etat, tourEnnemi) : r);
  assert.ok(finir(sans).evenements.some((e) => e.type === 'test' && e.nature === 'seul'), 'sans la foi : test');
  assert.ok(!finir(avec).evenements.some((e) => e.type === 'test' && e.nature === 'seul'), 'avec la foi : pas de test');
});

// ---------- Moteur, sauvegarde, jeu automatique ----------

test('pureté : une capacité ne modifie pas l\'état reçu ; la sauvegarde garde terrain et effets', () => {
  const etat = combatDEssai([champion('sergent', 12, 20, { toutes: false }), unite('joueurs', 'tireur', 13, 20), unite('ennemis', 'archer-affame', 12, 8)]);
  const copie = structuredClone({ ...etat, carte: null, regles: null });
  const a = reussir(utiliser(etat, 'p1', 'mur-de-boucliers', pos(12, 18))).etat;
  assert.deepEqual({ ...etat, carte: null, regles: null }, copie);
  const relu = importer(exporter(a));
  assert.equal(relu.terrain.murs.length, 1);
  const k = relu.terrain.murs[0].cases[0];
  assert.equal(carte.typeCase(Q.carteDe(relu), k.q, k.r), 'palissade');
});

test('jeu automatique : le groupe relève un allié, et choisit Lame dansante contre deux ennemis', () => {
  const etat = combatDEssai([
    champion('frere-d-armes', 12, 20, { toutes: false }), unite('joueurs', 'tireur', 13, 20, { etat: 'a-terre', pv: 0 }), unite('ennemis', 'affame', 2, 4),
  ]);
  assert.deepEqual(prochaineActionDuGroupe(etat), { type: 'capacite', id: 'p1', capacite: 'imposition-des-mains', cible: 'p2', joueur: 'j1' });
  const melee = combatDEssai([
    champion('spadassin', 12, 20, { profil: { INI: 6 } }),
    unite('ennemis', 'affame', 12, 19, { profil: { INI: 2 } }), unite('ennemis', 'affame', 13, 20, { profil: { INI: 1 } }),
  ]);
  const { etat: choix } = derouler(melee, auChoix);
  assert.equal(deciderCoup(choix, trouver(choix, 'p1'), choix.choix).capacite, 'lame-dansante');
  assert.equal(deciderCapacite(choix, trouver(choix, 'p1')), null, 'pas de capacité hors de la main');
});
