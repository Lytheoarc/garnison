// Entretien du code (11 décembre) : la carte du code suit le code, et rien de mort ne traîne.
// Le bilan complet, avec ce qui n'est qu'un conseil : npm run entretien.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyser } from '../tools/entretien.mjs';

test('carte du code à jour, ni code mort ni CSS orphelin', () => {
  const b = analyser();
  assert.equal(b.cartePerimee, false, 'CARTE-DU-CODE.md est périmée : lancer npm run carte-du-code');
  assert.deepEqual(b.exportsMorts, [], 'exports que personne n’importe : les retirer');
  assert.deepEqual(b.internesMorts, [], 'déclarations jamais relues : les retirer');
  assert.deepEqual(b.cssOrphelin, [], 'sélecteurs CSS qu’aucun code ne produit : les retirer');
});
