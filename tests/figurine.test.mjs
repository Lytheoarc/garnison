// Les figurines (src/render/figurine.js) : on les porte d'une case à l'autre, on les pousse, on les couche.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { donnees } from './outils-combat.mjs';
import { avancee, chute, dureePortee, surLeChemin, tangage } from '../src/render/figurine.js';

const F = donnees.apparence.figurines;

test('portée, une figurine part et arrive posée, voyage en l\'air et n\'est jamais ailleurs que sur son chemin', () => {
  for (const n of [1, 2, 12]) {
    const duree = dureePortee(F, n);
    assert.deepEqual(avancee(F, n, -50, duree), { s: 0, vol: 0 });
    assert.deepEqual(avancee(F, n, duree + 50, duree), { s: n, vol: 0 });
    let avant = 0;
    for (let ms = 0; ms <= duree; ms += 5) {
      const { s, vol } = avancee(F, n, ms, duree);
      assert.ok(s >= avant && s <= n && vol >= 0 && vol <= 1, `${n} cases, ${ms} ms`);
      avant = s;
    }
    assert.equal(avancee(F, n, duree / 2, duree).vol, 1, 'à mi-chemin, elle est en l\'air');
    assert.equal(avancee(F, n, duree / 2, duree, true).vol, 0, 'poussée, elle reste au sol');
  }
  // Le chemin : les deux bouts sont exacts, et le socle est déjà en haut quand il passe le bord d'un étage.
  const places = [{ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 3, y: 1.8, z: 2 }, { x: 5, y: 0, z: 2 }];
  assert.deepEqual(surLeChemin(places, 0), places[0]);
  assert.deepEqual(surLeChemin(places, 3), places[3]);
  assert.equal(surLeChemin(places, 1.5).y, 1.8);
  assert.equal(surLeChemin(places, 2.5).y, 1.8);
  assert.deepEqual(surLeChemin([places[0]], 0), places[0]);
  // Le tangage s'éteint, la chute finit couchée.
  assert.deepEqual([tangage(null), tangage(0), tangage(1), chute(0), chute(1)], [0, 0, 0, 0, 1]);
});
