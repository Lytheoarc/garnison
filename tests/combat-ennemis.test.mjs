// Étape 6 · Combat, ennemis : comportements de l'IA, tour ennemi automatique, mission 1 complète.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerPartie, appliquer } from '../src/core/etat.js';
import { distance, versDecale } from '../src/core/hex.js';
import { jouerJusquALaFin, jouerUnPas } from '../src/core/autojeu.js';
import { decider } from '../src/core/ia.js';
import * as Q from '../src/core/requetes.js';
import { budgetDeMenace } from '../src/core/mission.js';
import { donnees, combatDEssai, unite, cartePlate, aleaPour, jouer, avancerJusqua, trouver } from './outils-combat.mjs';

/** Passe le tour des joueurs sans rien faire et laisse jouer les ennemis. */
function tourEnnemi(etat) {
  let courant = etat;
  const evenements = [];
  for (let garde = 0; garde < 100 && !(courant.camp === 'joueurs' && courant.round > etat.round && courant.attente === 'joueurs'); garde++) {
    const action = courant.attente === 'joueurs' ? { type: 'pret', joueur: 'j1' } : { type: 'avancer' };
    const r = appliquer(courant, action);
    courant = r.etat;
    evenements.push(...r.evenements);
    if (courant.issue) break;
  }
  return { etat: courant, evenements };
}

test('mission 1 : un chef, au moins un archer, puis des affamés selon le budget de menace', () => {
  const m = donnees.missions['mission-1'];
  const menace = (id) => donnees.ennemis.find((e) => e.id === id).menace;
  for (const n of [2, 3, 4, 5, 6]) {
    const etat = creerPartie(donnees, { graine: `compo-${n}`, personnages: n });
    const ennemis = Q.duCamp(etat, 'ennemis');
    const budget = budgetDeMenace(m, n);
    const depense = ennemis.reduce((total, e) => total + menace(e.archetype), 0);
    assert.equal(Q.duCamp(etat, 'joueurs').length, n);
    assert.equal(ennemis.filter((e) => e.archetype === 'chef-des-affames').length, 1);
    assert.ok(ennemis.some((e) => Q.armeDeTir(etat, e)), 'au moins un ennemi avec un arc');
    assert.ok(depense <= Math.max(budget, menace('chef-des-affames') + menace('archer-affame')), `${n} personnages : budget dépassé`);
    assert.ok(budget - depense < menace(m.ennemis.troupe), `${n} personnages : budget mal dépensé`);
    assert.equal(etat.mission.nom, 'Ouvrir le camp');
    assert.deepEqual([etat.attente, etat.phase, etat.round], ['joueurs', 'mouvement', 1]);
  }
  // 30 % plus fort qu'avant le 6 décembre (85 points pour 4) : un ennemi de plus à 4.
  assert.equal(budgetDeMenace(m, 4), m.ennemis.budget);
  assert.equal(Q.duCamp(creerPartie(donnees, { graine: 'compo-4', personnages: 4 }), 'ennemis').length, 5);
});

test('corps à corps : deux armes et une main libre donnent une attaque de plus, numérotée dans l\'événement', () => {
  const etat = combatDEssai([unite('joueurs', 'jeune-loup', 12, 20, { profil: { INI: 5 } }), unite('ennemis', 'affame', 12, 19)], { alea: aleaPour([1, 1, 1]) });
  assert.equal(Q.nombreAttaques(etat, trouver(etat, 'p1')), 2);
  const r = avancerJusqua(jouer(etat, { type: 'pret', joueur: 'j1' }).etat, (e) => e.camp === 'ennemis');
  const coups = r.evenements.filter((e) => e.type === 'coup' && e.id === 'p1');
  assert.deepEqual(coups.map((c) => [c.arme, c.numero, c.sur]), [['hache', 1, 2], ['dague', 2, 2]]);
  // Un bouclier occupe la main : une seule attaque.
  const sergent = combatDEssai([unite('joueurs', 'sergent', 12, 20), unite('ennemis', 'affame', 12, 19)]);
  assert.equal(Q.nombreAttaques(sergent, trouver(sergent, 'p1')), 1);
});

test('mission 1 : les deux camps se déploient à 16 m l\'un de l\'autre', () => {
  const etat = creerPartie(donnees, { graine: 'deploiement', personnages: 4 });
  const ligne = (u) => versDecale(u.q, u.r).ligne;
  const joueurs = Q.duCamp(etat, 'joueurs').map(ligne);
  const ennemis = Q.duCamp(etat, 'ennemis').map(ligne);
  assert.equal(Math.min(...joueurs) - Math.max(...ennemis), 16);
});

test('recrues : archétypes communs, +1 à une caractéristique sans dépasser le maximum, noms uniques', () => {
  const maximums = new Map(donnees.maximums.map((m) => [m.peuple, m]));
  for (let i = 0; i < 30; i++) {
    const etat = creerPartie(donnees, { graine: `recrue-${i}`, personnages: 6 });
    const groupe = Q.duCamp(etat, 'joueurs');
    assert.equal(new Set(groupe.map((u) => u.nom)).size, groupe.length);
    for (const u of groupe) {
      const archetype = donnees.archetypes.find((a) => a.id === u.archetype);
      assert.equal(archetype.rarete, 'commun');
      assert.ok(donnees.combat.bonusRecrue.includes(u.bonus));
      assert.equal(u.profil[u.bonus], archetype[u.bonus] + 1);
      for (const [c, v] of Object.entries(u.profil)) assert.ok(v <= maximums.get(archetype.peuple)[c], `${u.nom} : ${c} au-delà du maximum`);
    }
  }
});

test('brute : charge l\'ennemi le plus proche quand il est à portée', () => {
  const etat = combatDEssai([
    unite('joueurs', 'spadassin', 12, 20), unite('joueurs', 'spadassin', 17, 20), unite('ennemis', 'affame', 13, 14),
  ]);
  const { etat: apres, evenements } = tourEnnemi(etat);
  const charge = evenements.find((e) => e.type === 'charge');
  assert.equal(charge?.cible, 'p1');
  assert.equal(distance(trouver(apres, 'e1'), trouver(apres, 'p1')), 1);
});

test('brute hors de portée de charge : elle court vers le groupe', () => {
  const etat = combatDEssai([unite('joueurs', 'spadassin', 12, 22), unite('ennemis', 'affame', 12, 2)]);
  const { etat: apres } = tourEnnemi(etat);
  assert.equal(distance(trouver(apres, 'e1'), trouver(apres, 'p1')), 12);
});

test('chef : reste en retrait de ses affamés, hors de portée de charge', () => {
  const etat = combatDEssai([
    unite('joueurs', 'spadassin', 12, 22), unite('joueurs', 'spadassin', 16, 22),
    unite('ennemis', 'chef-des-affames', 14, 6), unite('ennemis', 'affame', 12, 6), unite('ennemis', 'affame', 16, 6),
  ]);
  const { etat: apres } = tourEnnemi(etat);
  const groupe = Q.presents(apres, 'joueurs');
  const plusProche = (u) => Math.min(...groupe.map((p) => distance(p, u)));
  assert.ok(plusProche(trouver(apres, 'e1')) > plusProche(trouver(apres, 'e2')));
  assert.ok(plusProche(trouver(apres, 'e1')) > 9, 'hors de portée de charge');
});

test('l\'IA ne se désengage jamais d\'un corps à corps', () => {
  const etat = combatDEssai([
    unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 19), unite('ennemis', 'chef-des-affames', 11, 20),
  ]);
  const tour = { ...etat, camp: 'ennemis' };
  assert.equal(decider(tour, 'e1', 'mouvements'), null);
  assert.equal(decider(tour, 'e2', 'mouvements'), null);
});

test('tireur ennemi : reste en place s\'il a une cible, et tire sur la plus exposée', () => {
  const etat = combatDEssai([
    unite('joueurs', 'spadassin', 12, 20), unite('joueurs', 'spadassin', 20, 20), unite('ennemis', 'archer-brigand', 12, 10),
  ]);
  assert.equal(decider(etat, 'e1', 'mouvements'), null);
  const { evenements } = tourEnnemi(etat);
  assert.ok(evenements.some((e) => e.type === 'tir' && e.id === 'e1' && e.cible === 'p1'));
});

test('tour ennemi automatique : la main revient aux joueurs au round suivant, rien n\'est refusé', () => {
  const etat = creerPartie(donnees, { graine: 'tour-ennemi', personnages: 4 });
  const { etat: apres, evenements } = tourEnnemi(etat);
  assert.ok(!evenements.some((e) => e.type === 'refus'));
  if (!apres.issue) assert.deepEqual([apres.round, apres.camp, apres.attente], [2, 'joueurs', 'joueurs']);
});

test('mission 1 complète : chaque combat finit en 10 rounds au plus, avec un vainqueur et des écus', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    for (let i = 0; i < 8; i++) {
      const { etat } = jouerJusquALaFin(creerPartie(donnees, { graine: `fin-${n}-${i}`, personnages: n }));
      assert.ok(etat.issue, `graine fin-${n}-${i} : pas d'issue`);
      assert.ok(etat.issue.round <= 10);
      assert.ok(['joueurs', 'ennemis'].includes(etat.issue.vainqueur));
      assert.equal(etat.issue.ecus, (etat.issue.victoire ? 20 : 0) + etat.issue.butin);
      assert.equal(etat.attente, 'fin');
    }
  }
});

test('mission 1 : même graine, même combat, du premier au dernier dé', () => {
  const a = jouerJusquALaFin(creerPartie(donnees, { graine: 'rejouer', personnages: 4 }), { garderEvenements: true });
  const b = jouerJusquALaFin(creerPartie(donnees, { graine: 'rejouer', personnages: 4 }), { garderEvenements: true });
  assert.deepEqual(a.evenements, b.evenements);
  assert.deepEqual(a.etat, b.etat);
});

test('aucune action, joueur ou IA, ne modifie l\'état reçu', () => {
  let etat = creerPartie(donnees, { graine: 'purete', personnages: 4 });
  for (let i = 0; i < 400 && !etat.issue; i++) {
    const copie = structuredClone(etat);
    const r = jouerUnPas(etat);
    assert.deepEqual(etat, copie, `pas ${i} : l'état reçu a changé`);
    etat = r.etat;
  }
  assert.ok(etat.issue);
});

test('une fois le combat fini, plus rien ne passe', () => {
  const { etat } = jouerJusquALaFin(creerPartie(donnees, { graine: 'fini', personnages: 3 }));
  for (const action of [{ type: 'avancer' }, { type: 'pret', joueur: 'j1' }, { type: 'se-replier', joueur: 'j1' }]) {
    assert.equal(appliquer(etat, action).evenements[0].type, 'refus');
  }
});
