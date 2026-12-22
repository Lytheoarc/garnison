// Étape 6 · Combat, ennemis : comportements de l'IA, tour ennemi automatique, mission 1 complète.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerPartie, appliquer } from '../src/core/etat.js';
import { distance, versDecale } from '../src/core/hex.js';
import { jouerJusquALaFin, jouerUnPas } from '../src/core/autojeu.js';
import { decider } from '../src/core/ia.js';
import { ouvrir } from '../src/core/combat.js';
import { pousserLeLong } from '../src/core/combat-capacites.js';
import * as Q from '../src/core/requetes.js';
import { budgetDeMenace, composerBande } from '../src/core/mission.js';
import { Tirage } from '../src/core/des.js';
import { donnees, combatDEssai, unite, cartePlate, pos, aleaPour, jouer, avancerJusqua, trouver } from './outils-combat.mjs';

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

test('mission 1 : la bande des affamés, payée sur un budget qui suit la valeur du groupe', () => {
  const m = donnees.missions['mission-1'];
  const bande = donnees.bandes[m.ennemis.bande];
  const menace = (id) => donnees.ennemis.find((e) => e.id === id).menace;
  const moinsCher = Math.min(...bande.types.map((t) => menace(t.id)));
  for (const n of [2, 3, 4, 5, 6]) {
    const etat = creerPartie(donnees, { graine: `compo-${n}`, champions: n });
    const ennemis = Q.duCamp(etat, 'ennemis');
    const budget = budgetDeMenace(m, { champions: n, suivants: n });
    const depense = ennemis.reduce((total, e) => total + menace(e.archetype), 0);
    assert.equal(Q.duCamp(etat, 'joueurs').length, 2 * n, 'un champion et un suivant par joueur');
    assert.deepEqual(ennemis.filter((e) => e.rang === 'chef').map((e) => e.archetype), [bande.chef]);
    assert.ok(ennemis.some((e) => Q.armeDeTir(etat, e)), 'au moins un ennemi avec un arc');
    assert.ok(ennemis.length <= bande.maxFigurines);
    for (const t of bande.types) {
      const nb = ennemis.filter((e) => e.archetype === t.id).length;
      assert.ok(nb >= t.min && nb <= t.max, `${n} champions : ${t.id} × ${nb}`);
      assert.ok(ennemis.filter((e) => e.archetype === t.id).every((e) => e.rang === t.role));
    }
    assert.ok(depense <= budget, `${n} champions : budget dépassé`);
    assert.ok(ennemis.length === bande.maxFigurines || budget - depense < moinsCher, `${n} champions : budget mal dépensé`);
    assert.equal(etat.mission.menace.depense, depense);
    assert.deepEqual([etat.attente, etat.phase, etat.round], ['joueurs', 'mouvement', 1]);
  }
  assert.equal(budgetDeMenace(m, m.ennemis.reference), m.ennemis.budget);
  // Un champion compte une fois et demie un suivant.
  assert.equal(budgetDeMenace(m, { champions: 2, suivants: 0 }), Math.round((m.ennemis.budget * 3) / 10));
  // Sans suivants : moins d'ennemis.
  const seuls = creerPartie(donnees, { graine: 'compo-4', champions: 4, suivants: 0 });
  assert.equal(Q.duCamp(seuls, 'joueurs').length, 4);
  assert.ok(Q.duCamp(seuls, 'ennemis').length < Q.duCamp(creerPartie(donnees, { graine: 'compo-4', champions: 4 }), 'ennemis').length);
});

test('bande : au plus 15 figurines, même avec un budget énorme, et les minimums d\'abord', () => {
  const bande = donnees.bandes.brigands;
  const { ennemis } = composerBande(new Tirage(7), donnees, bande, 10_000);
  assert.equal(ennemis.length, bande.maxFigurines);
  assert.equal(ennemis[0].id, bande.chef);
  const petit = composerBande(new Tirage(7), donnees, bande, 0).ennemis;
  assert.deepEqual(petit.map((e) => e.id), ['chef-pillard', 'archer-brigand', 'pillard', 'pillard']);
});

test('corps à corps : deux armes et une main libre donnent une attaque de plus, numérotée dans l\'événement', () => {
  const etat = combatDEssai([unite('joueurs', 'fossoyeur', 12, 20, { profil: { INI: 5, MEL: 3 }, equipement: ['hache', 'dague'] }), unite('ennemis', 'affame', 12, 19)], { alea: aleaPour([1, 1, 1]) });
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

test('champions et suivants : champions à capacités, suivants de tout archétype, +1 sans dépasser le maximum, noms uniques', () => {
  const maximums = new Map(donnees.maximums.map((m) => [m.peuple, m]));
  const avecCapacites = new Set(donnees.capacites.map((c) => c.archetype));
  for (let i = 0; i < 30; i++) {
    const etat = creerPartie(donnees, { graine: `recrue-${i}`, champions: 6 });
    const groupe = Q.duCamp(etat, 'joueurs');
    assert.equal(new Set(groupe.map((u) => u.nom)).size, groupe.length);
    const champions = groupe.filter((u) => u.role === 'champion');
    assert.equal(champions.length, 6);
    assert.equal(new Set(champions.map((u) => u.archetype)).size, 6, 'six champions, six archétypes');
    for (const u of groupe) {
      const archetype = donnees.archetypes.find((a) => a.id === u.archetype);
      if (u.role === 'champion') assert.ok(avecCapacites.has(archetype.id), `${archetype.id} : un champion a des capacités`);
      assert.ok(donnees.combat.bonusRecrue.includes(u.bonus));
      // Le profil de campagne (sans les traits, qui ne jouent qu'en mission) : archétype et +1 de recrue.
      const perso = etat.campagne.personnages.find((p) => p.id === u.id);
      assert.equal(perso.profil[u.bonus], archetype[u.bonus] + 1);
      for (const [c, v] of Object.entries(perso.profil)) assert.ok(v <= maximums.get(archetype.peuple)[c], `${u.nom} : ${c} au-delà du maximum`);
      assert.equal(perso.traits.length, 4, 'deux traits positifs et deux négatifs');
      if (u.role === 'champion') {
        assert.equal(u.capacites.length, 6);
        assert.equal(u.capacites.filter((c) => c.debloquee).length, 2);
      } else {
        assert.equal(u.role, 'suivant');
        assert.equal(groupe.find((c) => c.id === u.champion)?.joueur, u.joueur, 'le suivant est mené par le joueur de son champion');
        assert.equal(u.capacites, undefined);
      }
    }
  }
});

test('champions choisis : la liste d\'archétypes est suivie, « hasard » tire au sort', () => {
  const etat = creerPartie(donnees, { graine: 'choix', champions: 'sergent, hasard, ogre', suivants: 2 });
  const champions = Q.duCamp(etat, 'joueurs').filter((u) => u.role === 'champion');
  assert.equal(champions[0].archetype, 'sergent');
  assert.equal(champions[2].archetype, 'ogre');
  assert.ok(!['sergent', 'ogre'].includes(champions[1].archetype));
  assert.equal(Q.duCamp(etat, 'joueurs').length, 9);
  const toutes = creerPartie(donnees, { graine: 'choix', champions: ['tireur'], toutes: true });
  assert.ok(toutes.combattants[0].capacites.every((c) => c.debloquee));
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
  assert.equal(distance(trouver(apres, 'e1'), trouver(apres, 'p1')), 15);
});

test('brute au pied d\'une paroi, sans voir sa cible perchée deux cases plus loin : elle prend du recul pour la voir, puis charge', () => {
  // L'arche : deux cases à 3 m, une échelle, et la cible juste derrière, invisible depuis le pied de l'échelle.
  const arche = cartePlate(24, 24, { '9,12': { h: 3, echelle: true }, '10,12': { h: 3 }, '11,12': { h: 6, echelle: true }, '12,12': { h: 6 }, '13,12': { h: 6 }, '14,12': { h: 6 } });
  let etat = combatDEssai([unite('joueurs', 'penitent', 12, 12, { pv: 30 }), unite('ennemis', 'pillard', 10, 12)], { carte: arche });
  let contact = false;
  for (let i = 0; i < 400 && !contact && !etat.issue && etat.round <= 4; i++) {
    etat = etat.attente === 'joueurs' ? appliquer(etat, { type: 'pret', joueur: 'j1' }).etat : jouerUnPas(etat).etat;
    contact = Q.auContact(etat, etat.combattants[0]);
  }
  assert.ok(contact, 'l\'ennemi reste au pied de la paroi');
});

test('brute sous une cible perchée hors d\'atteinte : elle fait le tour jusqu\'à l\'échelle au lieu de rester au pied du mur', () => {
  // Un toit de 5 m au-dessus d'elle ; l'échelle monte à l'autre bout, par un palier à 3 m.
  const cases = {};
  for (let c = 8; c <= 15; c++) for (const l of [11, 12, 13]) cases[`${c},${l}`] = { h: 5 };
  Object.assign(cases, { '16,12': { h: 3, echelle: true }, '15,12': { h: 5, echelle: true } });
  let etat = combatDEssai([unite('joueurs', 'penitent', 10, 12, { pv: 30 }), unite('ennemis', 'pillard', 10, 15)], { carte: cartePlate(24, 24, cases) });
  for (let i = 0; i < 600 && !Q.auContact(etat, etat.combattants[0]) && !etat.issue && etat.round <= 8; i++) {
    etat = etat.attente === 'joueurs' ? appliquer(etat, { type: 'pret', joueur: 'j1' }).etat : jouerUnPas(etat).etat;
  }
  assert.ok(Q.auContact(etat, etat.combattants[0]), 'l\'ennemi n\'est jamais monté');
});

test('poussé du bord d\'un toit : il tombe, et la chute compte la hauteur', () => {
  const toit = cartePlate(24, 24, { '10,12': { h: 3 }, '11,12': { h: 3 } });
  const x = ouvrir(combatDEssai([unite('joueurs', 'penitent', 10, 12), unite('ennemis', 'pillard', 11, 12, { pv: 30 })], { carte: toit }));
  const [u, cible] = x.s.combattants;
  pousserLeLong(x, u, cible, [pos(12, 12), pos(13, 12)], 2, 'repousse');
  assert.equal(x.ev.find((v) => v.type === 'chute')?.hauteur, 3);
  assert.deepEqual([cible.q, cible.r], [pos(12, 12).q, pos(12, 12).r], 'il s\'arrête au pied du mur');
});

test('chef : reste en retrait de ses affamés, hors de portée de charge', () => {
  const etat = combatDEssai([
    unite('joueurs', 'spadassin', 12, 18), unite('joueurs', 'spadassin', 16, 18),
    unite('ennemis', 'chef-des-affames', 14, 6), unite('ennemis', 'affame', 12, 6), unite('ennemis', 'affame', 16, 6),
  ]);
  const { etat: apres } = tourEnnemi(etat);
  const groupe = Q.presents(apres, 'joueurs');
  const plusProche = (u) => Math.min(...groupe.map((p) => distance(p, u)));
  assert.ok(plusProche(trouver(apres, 'e1')) > plusProche(trouver(apres, 'e2')));
  assert.ok(plusProche(trouver(apres, 'e1')) > 5, 'hors de portée de charge');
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
