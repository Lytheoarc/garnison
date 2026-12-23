// Les figurines (src/render/figurine.js) : on les porte d'une case à l'autre, on les pousse, on les couche.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { donnees } from './outils-combat.mjs';
import { avancee, chute, dureePortee, mortsSurTable, surLeChemin, tangage } from '../src/render/figurine.js';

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

test('les morts restent où ils sont tombés, et laissent la place au vivant qui se tient sur leur case', () => {
  const debout = { id: 'a', etat: 'debout', q: 2, r: 3 };
  const mort = (id, q, r, plus = {}) => ({ id, etat: 'hors-de-combat', q, r, ...plus });
  const tous = [debout, mort('b', 2, 3), mort('c', 5, 5), mort('d', 5, 5), mort('e', 7, 7, { leurre: true }), { id: 'f', etat: 'enfui', q: 0, r: 0 }, mort('g', null, null)];
  const morts = mortsSurTable(tous, [debout]);
  assert.deepEqual([...morts.keys()], ['b', 'c', 'd'], 'ni les vivants, ni qui a fui, ni un leurre détruit, ni qui n\'a pas de case');
  assert.ok(morts.get('b') > 0, 'un vivant est sur sa case : il recule');
  assert.equal(morts.get('c'), 0);
  assert.ok(morts.get('d') > 0, 'deux morts sur une case ne se confondent pas');
  assert.ok(Math.max(...morts.values()) < 1, 'aucun ne sort de sa case');
});
