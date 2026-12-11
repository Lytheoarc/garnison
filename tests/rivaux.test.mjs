// Ennemis jurés : données, puis le cycle entier d'un chef qui survit, revient, monte et tombe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerPartie } from '../src/core/etat.js';
import { creerMission } from '../src/core/mission.js';
import { Tirage, graine } from '../src/core/des.js';
import { CARACTERISTIQUES, lireRegles } from '../src/core/donnees.js';
import { suivreRivaux, rivalDe, rivalPourOffre, monterEnGrade, nomComplet } from '../src/core/rivaux.js';
import { offreSpeciale } from '../src/core/monde.js';
import { remplie } from '../src/core/evenements.js';
import { donnees, aleaPour } from './outils-combat.mjs';

test('ennemis jurés : données cohérentes', () => {
  const R = donnees.rivaux;
  const atouts = new Set(['peur', 'force-melee', 'blessure-melee', 'esquive-tir', 'pas-de-cote']);
  for (const k of [...R.grades, ...R.avantages]) {
    for (const { code } of lireRegles(k.codes)) assert.ok(CARACTERISTIQUES.includes(code) || atouts.has(code), `code inconnu « ${code} »`);
    assert.ok(Number.isInteger(k.menace), 'menace en points');
  }
  const factions = new Set(Object.values(donnees.bandes).map((b) => b.faction));
  for (const [faction, f] of Object.entries(R.familles)) {
    assert.ok(factions.has(faction), `faction inconnue « ${faction} »`);
    assert.equal(donnees.bandes[f.bande].faction, faction);
    assert.ok(donnees.monde.types[f.repaire], `type de mission inconnu « ${f.repaire} »`);
    assert.equal(f.titres.length, R.grades.length, `${faction} : un titre par grade`);
    assert.ok(f.noms.length > R.maximum && f.marques.length > 1);
  }
});

test('ennemis jurés : il survit, garde rancune, revient plus fort, est laissé pour mort puis vaincu', () => {
  const partie = creerPartie(donnees, { graine: 'rival', champions: 2, suivants: 1 });
  const c = structuredClone(partie.campagne);
  const t = new Tirage(graine('rival'));
  const s = structuredClone({ mission: partie.mission, combattants: partie.combattants, tableau: {} });
  const chef = () => s.combattants.find((u) => u.rang === 'chef');
  const [p1, p2] = c.personnages;

  // Le chef s'échappe, blessé par p1 : un nom, une marque, un avantage et une rancune.
  chef().blessePar = p1.id;
  assert.equal(suivreRivaux(t, donnees, c, s, true).textes.length, 1);
  const r = c.rivaux.actifs[0];
  assert.equal(r.cible, p1.id);
  assert.equal(r.marques.length, 1);

  // Absent quelques missions, puis il mène une mission de sa faction, une seule à la fois.
  assert.equal(rivalPourOffre(t, donnees, c, 'brigands'), null);
  c.numero = r.revient - 1;
  assert.ok(remplie(donnees, c, { rival: 'Brigands' }) && !remplie(donnees, c, { rival: 'Bêtes sauvages' }));
  const offre = offreSpeciale(t, donnees, c, { type: 'pillage', lieu: 'proche', bande: r.bande, rival: r.id });
  assert.ok(!remplie(donnees, c, { rival: true }), 'déjà attendu ailleurs');
  assert.deepEqual(offre.siExpire, [{ rivalMonte: r.id }]);

  // Il monte en grade, et son profil de combat le montre.
  monterEnGrade(donnees, c, r.id);
  const combat = creerMission(donnees, { campagne: c, graine: 'retour', definition: offre });
  const lui = combat.combattants.find((u) => u.rival === r.id);
  const base = donnees.ennemis.find((e) => e.id === r.ennemi);
  assert.equal(lui.nom, r.nom);
  assert.ok(lui.profil.MEL > base.MEL && lui.profil.PV > base.PV);
  assert.equal(lui.atouts.rancune, p1.id);
  assert.ok(combat.mission.menace.depense <= combat.mission.menace.budget, 'il compte dans le budget de la bande');

  // Abattu : laissé pour mort sur un 5 ou plus, une fois ; puis vaincu pour de bon.
  s.combattants = combat.combattants;
  lui.etat = 'hors-de-combat';
  s.abattus = { [lui.id]: p2.id };
  const de = (n) => new Tirage(aleaPour([n]));
  assert.equal(suivreRivaux(de(6), donnees, c, s, true).ecus, 0);
  assert.equal(r.marques.length, 2);
  assert.equal(r.cible, p2.id, 'la rancune change de cible');
  const fin = suivreRivaux(de(6), donnees, c, s, true);
  assert.deepEqual(fin.xp, { perso: p2.id, nom: nomComplet(r), xp: donnees.rivaux.prime.xp + donnees.rivaux.prime.xpRancune });
  assert.equal(fin.ecus, 2 * donnees.rivaux.prime.ecusParGrade);
  assert.equal(rivalDe(c, r.id), null);
  assert.equal(c.chronique.chapitres.length, 1);
});
