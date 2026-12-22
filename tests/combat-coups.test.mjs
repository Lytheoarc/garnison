// Étape 5 · Combat, coups : tir, corps à corps par charge puis Initiative, parade, blessures,
// états, moral, déroute et fin du combat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distance } from '../src/core/hex.js';
import * as Q from '../src/core/requetes.js';
import { donnees, combatDEssai, unite, cartePlate, aleaPour, jouer, avancerJusqua, trouver } from './outils-combat.mjs';

const carteLarge = () => cartePlate(30, 30);

/** Passe le mouvement des joueurs et donne la main au tir. */
function auTir(etat) {
  const r = jouer(etat, { type: 'pret', joueur: 'j1' });
  return avancerJusqua(r.etat, (e) => e.attente === 'joueurs').etat;
}

/** Fin de tour des ennemis : la prochaine avance ouvre le round suivant. */
const finDuTourEnnemi = (etat, round = 1) => ({ ...etat, round, camp: 'ennemis', phase: 'corps-a-corps', attente: 'auto', file: [] });

test('tir : seuil selon TIR, puis -1 pour longue portée, couvert, tireur qui a bougé', () => {
  const tireur = unite('joueurs', 'tireur', 12, 25);
  const carte = cartePlate(30, 30, { '12,11': { type: 'ruine' } });
  const proche = combatDEssai([tireur, unite('ennemis', 'affame', 12, 15)], { carte });
  const d = Q.detailsTir(proche, trouver(proche, 'p1'), trouver(proche, 'e1'));
  assert.deepEqual([d.distance, d.portee, d.longue, d.seuil, d.blesser, d.sauvegarde], [10, 24, false, 3, 4, null]);
  const loin = combatDEssai([tireur, unite('ennemis', 'affame', 12, 12)], { carte });
  assert.equal(Q.detailsTir(loin, trouver(loin, 'p1'), trouver(loin, 'e1')).seuil, 4);
  const abrite = combatDEssai([tireur, unite('ennemis', 'affame', 12, 11)], { carte });
  const da = Q.detailsTir(abrite, trouver(abrite, 'p1'), trouver(abrite, 'e1'));
  assert.deepEqual(da.modificateurs.map((m) => m.raison), ['couvert', 'longue portée']);
  assert.equal(da.seuil, 5);
  const bouge = { ...trouver(abrite, 'p1'), tour: { ...trouver(abrite, 'p1').tour, bouge: true } };
  assert.equal(Q.detailsTir(abrite, bouge, trouver(abrite, 'e1')).seuil, 6);
});

test('tir de haut : deux mètres au-dessus de sa cible, le tireur ignore son couvert ; un mètre ne suffit pas', () => {
  const tirer = (h) => {
    const carte = cartePlate(30, 30, { '12,15': { type: 'ruine' }, '12,25': { type: 'plancher', h } });
    const etat = combatDEssai([unite('joueurs', 'tireur', 12, 25), unite('ennemis', 'affame', 12, 15)], { carte });
    return Q.detailsTir(etat, trouver(etat, 'p1'), trouver(etat, 'e1'));
  };
  assert.deepEqual([tirer(1).couvert, tirer(1).surplomb], [true, false]);
  assert.deepEqual([tirer(2).couvert, tirer(2).surplomb], [false, true]);
  assert.equal(tirer(1).seuil - tirer(2).seuil, 1);
});

test('tir : on vise le plus proche, sauf un ennemi plus facile à toucher ; jamais dans un corps à corps', () => {
  const carte = cartePlate(30, 30, { '12,19': { type: 'ruine' } });
  const etat = combatDEssai([unite('joueurs', 'tireur', 12, 25), unite('ennemis', 'affame', 12, 21), unite('ennemis', 'affame', 16, 17)], { carte: carteLarge() });
  assert.deepEqual(Q.ciblesTir(etat, trouver(etat, 'p1')).map((t) => t.cible), ['e1']);
  const abrite = combatDEssai([unite('joueurs', 'tireur', 12, 25), unite('ennemis', 'affame', 12, 19), unite('ennemis', 'affame', 16, 17)], { carte });
  assert.deepEqual(Q.ciblesTir(abrite, trouver(abrite, 'p1')).map((t) => t.cible).sort(), ['e1', 'e2']);
  const melee = combatDEssai([
    unite('joueurs', 'tireur', 12, 25), unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 19),
  ], { carte: carteLarge() });
  assert.equal(Q.analyseTir(melee, trouver(melee, 'p1'), trouver(melee, 'e1')).raison, 'au corps à corps');
});

test('tir : toucher, blesser, jet de blessure ; chaque dé est dans l\'événement', () => {
  const etat = auTir(combatDEssai([unite('joueurs', 'tireur', 12, 25), unite('ennemis', 'affame', 12, 15), unite('ennemis', 'affame', 2, 2)], { carte: carteLarge() }));
  const { etat: apres, evenements } = jouer({ ...etat, alea: aleaPour([5, 4, 1]) }, { type: 'tirer', joueur: 'j1', id: 'p1', cible: 'e1' });
  const tir = evenements.find((e) => e.type === 'tir');
  assert.deepEqual(tir.toucher, { seuil: 3, de: 5, ok: true });
  assert.deepEqual(tir.blesser, { seuil: 4, de: 4, ok: true, critique: false });
  assert.equal(tir.blessures, 1);
  assert.deepEqual(evenements.find((e) => e.type === 'blessure').jets, [{ de: 1, resultat: 'a-terre' }]);
  assert.equal(trouver(apres, 'e1').etat, 'a-terre');
  assert.ok(trouver(apres, 'p1').tour.tire);
});

test('armure : la sauvegarde arrête la blessure ; un 6 pour blesser l\'ignore et blesse deux fois', () => {
  const ennemi = (x, y) => unite('ennemis', 'affame', x, y, { equipement: ['gourdin', 'armure-legere'] });
  const etat = auTir(combatDEssai([unite('joueurs', 'tireur', 12, 25), ennemi(12, 15), ennemi(2, 2)], { carte: carteLarge() }));
  const sauve = jouer({ ...etat, alea: aleaPour([5, 4, 6]) }, { type: 'tirer', joueur: 'j1', id: 'p1', cible: 'e1' });
  assert.deepEqual(sauve.evenements[0].sauvegarde, { seuil: 6, de: 6, ok: true });
  assert.equal(trouver(sauve.etat, 'e1').etat, 'debout');
  const critique = jouer({ ...etat, alea: aleaPour([5, 6, 1, 3]) }, { type: 'tirer', joueur: 'j1', id: 'p1', cible: 'e1' });
  const tir = critique.evenements[0];
  assert.ok(tir.blesser.critique);
  assert.equal(tir.sauvegarde, undefined);
  assert.equal(tir.blessures, 2);
  assert.deepEqual(critique.evenements.find((e) => e.type === 'blessure').jets.map((j) => j.resultat), ['a-terre', 'sonne']);
  assert.equal(trouver(critique.etat, 'e1').etat, 'sonne', 'le pire des deux jets compte');
});

test('casque : sur 4+, un Sonné devient À terre', () => {
  const etat = auTir(combatDEssai([
    unite('joueurs', 'tireur', 12, 25), unite('ennemis', 'affame', 12, 15, { equipement: ['gourdin', 'casque'] }), unite('ennemis', 'affame', 2, 2),
  ], { carte: carteLarge() }));
  const { etat: apres, evenements } = jouer({ ...etat, alea: aleaPour([5, 4, 3, 4]) }, { type: 'tirer', joueur: 'j1', id: 'p1', cible: 'e1' });
  assert.deepEqual(evenements.find((e) => e.type === 'blessure').jets, [{ de: 3, resultat: 'a-terre', casque: 4 }]);
  assert.equal(trouver(apres, 'e1').etat, 'a-terre');
});

test('corps à corps : le chargeur frappe d\'abord, puis l\'Initiative ; l\'arme lourde frappe en dernier', () => {
  const chef = (x, y) => unite('ennemis', 'chef-des-affames', x, y);
  // Charge : le spadassin (INI 3) frappe avant le chef (INI 4).
  const charge = jouer(combatDEssai([unite('joueurs', 'spadassin', 12, 20), chef(12, 14)], { phase: 'charges' }), { type: 'charger', joueur: 'j1', id: 'p1', cible: 'e1' }, { type: 'pret', joueur: 'j1' });
  const ordre1 = avancerJusqua(charge.etat, (e) => e.phase === 'corps-a-corps').evenements.find((e) => e.type === 'ordre');
  assert.deepEqual(ordre1.ids, ['p1', 'e1']);
  // Sans charge : l'Initiative décide.
  const contact = jouer(combatDEssai([unite('joueurs', 'spadassin', 12, 20), chef(12, 19)]), { type: 'pret', joueur: 'j1' });
  const ordre2 = avancerJusqua(contact.etat, (e) => e.phase === 'corps-a-corps').evenements.find((e) => e.type === 'ordre');
  assert.deepEqual(ordre2.ids, ['e1', 'p1']);
  // Arme lourde : en dernier malgré une Initiative de 6.
  const lourd = jouer(combatDEssai([
    unite('joueurs', 'spadassin', 12, 20, { equipement: ['arme-lourde'], profil: { INI: 6 } }), chef(12, 19),
  ]), { type: 'pret', joueur: 'j1' });
  const ordre3 = avancerJusqua(lourd.etat, (e) => e.phase === 'corps-a-corps').evenements.find((e) => e.type === 'ordre');
  assert.deepEqual(ordre3.ids, ['e1', 'p1']);
  // Égalité d'Initiative : départagée au dé, dans le journal.
  const egal = jouer(combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 19)]), { type: 'pret', joueur: 'j1' });
  const ordre4 = avancerJusqua(egal.etat, (e) => e.phase === 'corps-a-corps').evenements.find((e) => e.type === 'ordre');
  assert.equal(ordre4.departages.length, 1);
  assert.deepEqual(ordre4.departages[0].ids.sort(), ['e1', 'p1']);
});

test('parade : l\'épée annule un coup en battant le jet de toucher ; avec la rondache, elle se relance', () => {
  const combat = (des) => {
    const etat = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 19, { profil: { INI: 2 } })], { alea: aleaPour(des) });
    const pret = jouer(etat, { type: 'pret', joueur: 'j1' }).etat;
    return avancerJusqua(pret, (e) => e.camp === 'ennemis').evenements.filter((e) => e.type === 'coup');
  };
  const [coupJoueur, coupEnnemi] = combat([5, 2, 4, 5]);
  assert.deepEqual([coupJoueur.id, coupJoueur.toucher.seuil, coupJoueur.toucher.de, coupJoueur.blesser.ok], ['p1', 3, 5, false]);
  assert.deepEqual([coupEnnemi.id, coupEnnemi.toucher.seuil, coupEnnemi.toucher.ok], ['e1', 4, true]);
  assert.deepEqual(coupEnnemi.parade, { des: [5], contre: 4, ok: true });
  const relance = combat([5, 2, 4, 3, 6]).find((e) => e.id === 'e1');
  assert.deepEqual(relance.parade, { des: [3, 6], contre: 4, ok: true });
});

test('à terre : touché d\'office, et une blessure le met hors de combat ; sonné : hors de combat d\'office', () => {
  const aTerre = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 19, { etat: 'a-terre', pv: 0 })], { alea: aleaPour([4, 3]) });
  const r1 = avancerJusqua(jouer(aTerre, { type: 'pret', joueur: 'j1' }).etat, (e) => e.issue);
  const coup = r1.evenements.find((e) => e.type === 'coup');
  assert.deepEqual([coup.toucher.auto, coup.blesser.de], [true, 4]);
  assert.equal(trouver(r1.etat, 'e1').etat, 'hors-de-combat');
  // Plus d'ennemis : victoire, 20 écus de récompense et 3 écus de butin.
  assert.deepEqual([r1.etat.issue.victoire, r1.etat.issue.prime, r1.etat.issue.butin, r1.etat.issue.ecus], [true, 20, 3, 23]);
  const sonne = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 19, { etat: 'sonne', pv: 0 })], { alea: aleaPour([2]) });
  const r2 = avancerJusqua(jouer(sonne, { type: 'pret', joueur: 'j1' }).etat, (e) => e.issue);
  assert.ok(r2.evenements.find((e) => e.type === 'coup').dOffice);
  assert.equal(r2.etat.issue.butin, 2);
});

test('corps à corps et hauteur : 1 m d\'écart au plus, ou une échelle ; au-delà, ni coup, ni zone de contact, ni tir empêché', () => {
  const face = (h, echelle = false) => combatDEssai([unite('joueurs', 'tireur', 12, 12), unite('ennemis', 'pillard', 13, 12)], { carte: cartePlate(24, 24, { '12,12': { h, echelle } }) });
  const auContact = (etat) => etat.combattants.map((u) => Q.auContact(etat, u));
  assert.deepEqual([face(0), face(1), face(3, true)].map(auContact), [[true, true], [true, true], [true, true]]);
  assert.deepEqual([face(2), face(3), face(6, true)].map(auContact), [[false, false], [false, false], [false, false]]);
  const [bas, haut] = [face(1), face(3)];
  assert.equal(Q.detailsTir(bas, ...bas.combattants).impossible, 'au corps à corps');
  assert.equal(Q.detailsTir(haut, ...haut.combattants).impossible, undefined, 'du toit, il tire sur celui qui est au pied');
  assert.equal(Q.analyseCharge(haut, ...haut.combattants).option.tests, 1, 'pour le charger, il doit sauter du toit');
  assert.ok(!Q.casesAuContact(haut, 'joueurs').has(`${haut.combattants[1].q},${haut.combattants[1].r}`), 'on passe librement au pied du mur');
});

test('plusieurs ennemis au contact : le joueur choisit sa cible quand vient son coup', () => {
  const etat = combatDEssai([
    unite('joueurs', 'spadassin', 12, 20), unite('joueurs', 'spadassin', 4, 20),
    unite('ennemis', 'affame', 12, 19, { profil: { INI: 2 } }), unite('ennemis', 'affame', 13, 20, { profil: { INI: 1 } }),
  ], { alea: aleaPour([1, 1, 1]) });
  const { etat: enAttente, evenements } = avancerJusqua(jouer(etat, { type: 'pret', joueur: 'j1' }).etat, (e) => e.attente === 'choix');
  assert.deepEqual(evenements.at(-1), { type: 'choix', joueur: 'j1', id: 'p1', cibles: ['e1', 'e2'], capacites: [] });
  const choix = jouer(enAttente, { type: 'choisir', joueur: 'j1', cible: 'e2' });
  assert.equal(choix.evenements[0].cible, 'e2');
});

test('seul contre plusieurs : sans allié à 6 m, test de Sang-froid ou fuite, avec un coup gratuit par ennemi', () => {
  const etat = combatDEssai([
    unite('joueurs', 'spadassin', 15, 15),
    unite('ennemis', 'affame', 15, 14, { profil: { INI: 2 } }), unite('ennemis', 'affame', 16, 15, { profil: { INI: 1 } }),
  ], { carte: carteLarge(), alea: aleaPour([1, 1, 1, 6, 6, 1, 1, 3, 3]) });
  const choix = avancerJusqua(jouer(etat, { type: 'pret', joueur: 'j1' }).etat, (e) => e.attente === 'choix').etat;
  const { etat: apres, evenements } = avancerJusqua(jouer(choix, { type: 'choisir', joueur: 'j1', cible: 'e1' }).etat, (e) => e.camp === 'ennemis');
  const test1 = evenements.find((e) => e.type === 'test' && e.nature === 'seul');
  assert.deepEqual([test1.seuil, test1.total, test1.reussi], [7, 12, false]);
  assert.equal(evenements.filter((e) => e.type === 'coup' && e.gratuit).length, 2);
  assert.deepEqual(evenements.find((e) => e.type === 'fuite').metres, 6);
  const p = trouver(apres, 'p1');
  assert.ok(p.fuite);
  assert.ok(Math.min(distance(p, trouver(apres, 'e1')), distance(p, trouver(apres, 'e2'))) >= 5);
});

test('récupération : Sonné passe À terre, À terre se relève avec un demi-mouvement, sans course ni charge', () => {
  const etat = finDuTourEnnemi(combatDEssai([
    unite('joueurs', 'spadassin', 12, 20, { etat: 'a-terre', pv: 0 }), unite('joueurs', 'spadassin', 6, 20, { etat: 'sonne', pv: 0 }),
    unite('ennemis', 'affame', 12, 4),
  ]));
  const { etat: apres, evenements } = avancerJusqua(etat, (e) => e.attente === 'joueurs');
  assert.equal(apres.round, 2);
  assert.deepEqual(evenements.filter((e) => e.type === 'etat').map((e) => [e.id, e.apres]), [['p1', 'debout'], ['p2', 'a-terre']]);
  const p1 = trouver(apres, 'p1');
  assert.deepEqual([p1.etat, p1.pv, p1.tour.demi], ['debout', 1, true]);
  assert.equal(Math.max(...[...Q.casesDeplacement(apres, p1).values()].map((n) => n.cout)), 2);
  assert.equal(Q.pourquoiPasDeCharge(apres, p1), 'vient de se relever');
});

test('déroute des ennemis : à 25 % de pertes, test au début de leur tour ; un échec les fait fuir', () => {
  const unites = () => [
    unite('joueurs', 'spadassin', 12, 24), unite('ennemis', 'chef-des-affames', 12, 4),
    unite('ennemis', 'affame', 4, 4, { etat: 'hors-de-combat' }), unite('ennemis', 'affame', 8, 4), unite('ennemis', 'affame', 16, 4),
  ];
  const echec = combatDEssai(unites(), { carte: carteLarge(), alea: aleaPour([6, 6]) });
  const r = avancerJusqua(jouer(echec, { type: 'pret', joueur: 'j1' }).etat, (e) => e.issue);
  const deroute = r.evenements.find((e) => e.type === 'deroute');
  assert.deepEqual([deroute.camp, deroute.seuil, deroute.total, deroute.reussi, deroute.pertes, deroute.effectif], ['ennemis', 7, 12, false, 1, 4]);
  assert.deepEqual([r.etat.issue.victoire, r.etat.issue.raison], [true, 'deroute']);
  const tenue = combatDEssai(unites(), { carte: carteLarge(), alea: aleaPour([3, 4]) });
  const r2 = avancerJusqua(jouer(tenue, { type: 'pret', joueur: 'j1' }).etat, (e) => e.attente === 'joueurs');
  assert.equal(r2.etat.issue, null);
});

test('déroute du groupe : le test commence à 50 % de pertes', () => {
  const groupe = (horsDeCombat) => [
    unite('joueurs', 'spadassin', 10, 24), unite('joueurs', 'tireur', 14, 24),
    unite('joueurs', 'sergent', 18, 24, { etat: 'hors-de-combat' }), unite('joueurs', 'chasseur', 6, 24, { etat: horsDeCombat ? 'hors-de-combat' : 'debout' }),
    unite('ennemis', 'affame', 12, 2),
  ];
  const quart = avancerJusqua(finDuTourEnnemi(combatDEssai(groupe(false), { carte: carteLarge() })), (e) => e.attente === 'joueurs');
  assert.ok(!quart.evenements.some((e) => e.type === 'deroute'));
  const moitie = finDuTourEnnemi(combatDEssai(groupe(true), { carte: carteLarge(), alea: aleaPour([6, 6]) }));
  const r = avancerJusqua(moitie, (e) => e.issue);
  assert.deepEqual([r.etat.issue.vainqueur, r.etat.issue.raison, r.etat.issue.camp], ['ennemis', 'deroute', 'joueurs']);
});

test('fin au 10e round : victoire si l\'ennemi a perdu plus de combattants que le groupe', () => {
  const unites = (pertesEnnemies) => [
    unite('joueurs', 'spadassin', 12, 24), unite('joueurs', 'tireur', 6, 24, { etat: 'hors-de-combat' }),
    unite('ennemis', 'affame', 12, 2), ...Array.from({ length: pertesEnnemies }, (_, i) => unite('ennemis', 'affame', 2 + i, 2, { etat: 'hors-de-combat' })),
  ];
  const gagne = avancerJusqua(finDuTourEnnemi(combatDEssai(unites(2), { carte: carteLarge() }), 10), (e) => e.issue).etat.issue;
  assert.deepEqual([gagne.victoire, gagne.raison, gagne.round], [true, 'dernier-round', 10]);
  const perdu = avancerJusqua(finDuTourEnnemi(combatDEssai(unites(1), { carte: carteLarge() }), 10), (e) => e.issue).etat.issue;
  assert.equal(perdu.victoire, false);
});

test('se replier : mission perdue, survivants saufs, butin gardé', () => {
  const etat = { ...combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 4)]), butin: 4 };
  const { etat: apres } = jouer(etat, { type: 'se-replier', joueur: 'j1' });
  assert.deepEqual([apres.issue.victoire, apres.issue.raison, apres.issue.ecus, apres.issue.blesses], [false, 'repli', 4, []]);
  assert.equal(apres.attente, 'fin');
});

test('repli à plusieurs : 65 % des joueurs présents suffisent, une voix se retire, un absent ne compte pas', () => {
  const seuils = [1, 2, 3, 4, 5, 6].map((n) => Q.votesDeRepli({ joueurs: Array.from({ length: n }, (_, i) => ({ id: `j${i + 1}` })), replis: {}, regles: { combat: donnees.combat } }).seuil);
  assert.deepEqual(seuils, [1, 2, 2, 3, 4, 4]);
  const depart = { ...combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 4)]), joueurs: ['j1', 'j2', 'j3', 'j4'].map((id) => ({ id, nom: id })) };
  const voter = (etat, ...votes) => votes.reduce((e, v) => jouer(e, { type: 'se-replier', ...v }).etat, etat);
  const deux = voter(depart, { joueur: 'j1' }, { joueur: 'j2' });
  assert.equal(deux.issue, null);
  assert.equal(voter(deux, { joueur: 'j2', replier: false }, { joueur: 'j3' }).issue, null, 'une voix retirée ne compte plus');
  assert.equal(voter(deux, { joueur: 'j3' }).issue.raison, 'repli');
  assert.equal(voter(depart, { joueur: 'j1', absents: ['j3', 'j4'] }, { joueur: 'j2', absents: ['j3', 'j4'] }).issue.raison, 'repli', 'deux absents sur quatre : les deux présents décident');
});
