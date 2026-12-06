// Tables du combat : seuils de dés et chances affichées au joueur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/core/regles.js';
import { donnees } from './outils-combat.mjs';

const C = donnees.combat;
const proche = (a, b) => Math.abs(a - b) < 1e-9;

test('chance d\'un seuil : 4+ vaut 50 %, 3+ vaut 67 %, impossible vaut 0', () => {
  assert.ok(proche(R.chance(4), 0.5));
  assert.ok(proche(R.chance(3), 4 / 6));
  assert.ok(proche(R.chance(2), 5 / 6));
  assert.ok(proche(R.chance(6), 1 / 6));
  assert.equal(R.chance(null), 0);
  assert.equal(R.chance(7), 0);
  assert.equal(R.pourcentage(R.chance(3)), 67);
});

test('toucher au tir selon TIR : 6+, 5+, 4+, 3+, puis 2+', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((t) => R.seuilToucherTir(C, t)), [6, 5, 4, 3, 2, 2]);
  assert.equal(R.seuilToucherTir(C, 0), null);
});

test('toucher au corps à corps : 4+, 3+ si on a plus de MÊL, 5+ si la cible en a plus du double', () => {
  assert.equal(R.seuilToucherMelee(C, 3, 3), 4);
  assert.equal(R.seuilToucherMelee(C, 4, 3), 3);
  assert.equal(R.seuilToucherMelee(C, 2, 4), 4);
  assert.equal(R.seuilToucherMelee(C, 2, 5), 5);
  assert.equal(R.seuilToucherMelee(C, 1, 3), 5);
});

test('blesser : 4+ à égalité, un cran par point d\'écart, de 2+ à 6+, impossible à 4 points', () => {
  assert.equal(R.seuilBlesser(C, 3, 3), 4);
  assert.equal(R.seuilBlesser(C, 4, 3), 3);
  assert.equal(R.seuilBlesser(C, 5, 3), 2);
  assert.equal(R.seuilBlesser(C, 7, 3), 2);
  assert.equal(R.seuilBlesser(C, 3, 4), 5);
  assert.equal(R.seuilBlesser(C, 3, 5), 6);
  assert.equal(R.seuilBlesser(C, 3, 6), 6);
  assert.equal(R.seuilBlesser(C, 3, 7), null);
});

test('sauvegarde : légère 6+, lourde 5+, -1 par point de Force au-delà de 3, armes qui percent ou aident', () => {
  assert.equal(R.seuilSauvegarde(C, 6, 3), 6);
  assert.equal(R.seuilSauvegarde(C, 6, 4), null);
  assert.equal(R.seuilSauvegarde(C, 5, 3), 5);
  assert.equal(R.seuilSauvegarde(C, 5, 4), 6);
  assert.equal(R.seuilSauvegarde(C, 5, 5), null);
  assert.equal(R.seuilSauvegarde(C, 4, 3), 4);
  assert.equal(R.seuilSauvegarde(C, null, 3), null);
  // Dague : la cible gagne un cran, et même sans armure une sauvegarde à 6+.
  assert.equal(R.seuilSauvegarde(C, 6, 3, 1), 5);
  assert.equal(R.seuilSauvegarde(C, null, 3, 1), 6);
  // Hache : un cran de moins.
  assert.equal(R.seuilSauvegarde(C, 6, 3, -1), null);
  assert.equal(R.seuilSauvegarde(C, 5, 3, -1), 6);
});

test('force d\'une arme : celle du porteur, avec un bonus, ou un nombre fixe', () => {
  assert.equal(R.forceArme({ force: 'utilisateur' }, 3), 3);
  assert.equal(R.forceArme({ force: 'utilisateur +2' }, 3), 5);
  assert.equal(R.forceArme({ force: 4 }, 3), 4);
});

test('jet de blessure : 1-2 À terre, 3-4 Sonné, 5-6 Hors de combat ; assommant change le 2 en Sonné', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((d) => R.resultatBlessure(C, d)), ['a-terre', 'a-terre', 'sonne', 'sonne', 'hors-de-combat', 'hors-de-combat']);
  assert.equal(R.resultatBlessure(C, 2, true), 'sonne');
  assert.equal(R.resultatBlessure(C, 1, true), 'a-terre');
});

test('chance totale de blesser : toucher, blesser, puis passer l\'armure, un 6 pour blesser ignorant l\'armure', () => {
  assert.ok(proche(R.chanceTotale(4, 4, null), 0.25));
  // 4+ pour toucher, 4+ pour blesser, armure 6+ : 1/2 × (1/6 + 2/6 × 5/6).
  assert.ok(proche(R.chanceTotale(4, 4, 6), 0.5 * (1 / 6 + (2 / 6) * (5 / 6))));
  assert.ok(proche(R.chanceTotale('auto', 4, null), 0.5));
  assert.equal(R.chanceTotale(4, null, null), 0);
});

test('les règles chiffrées du combat sont complètes', () => {
  for (const cle of ['roundsMax', 'course', 'charge', 'toucherTir', 'modificateursTir', 'toucherMelee', 'blesser', 'critique', 'sauvegarde', 'jetDeBlessure', 'casque', 'deroute', 'meneur', 'seulContrePlusieurs', 'fuite', 'chute', 'bonusRecrue']) {
    assert.ok(C[cle] !== undefined, `combat.json : « ${cle} » manque`);
  }
  assert.equal(C.roundsMax, 10);
  assert.deepEqual(C.deroute, { ennemis: 25, joueurs: 50 });
});
