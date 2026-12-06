// Grille hexagonale : distances, voisins, conversions, portée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cle, voisins, distance, versAxial, versDecale, dansLaCarte, toutesLesCases, accessibles, centre, depuisPixel,
} from '../src/core/hex.js';

test('une case a six voisins, tous à 1 m', () => {
  const c = { q: 3, r: -2 };
  const v = voisins(c.q, c.r);
  assert.equal(v.length, 6);
  for (const n of v) assert.equal(distance(c, n), 1);
});

test('distances connues', () => {
  assert.equal(distance({ q: 0, r: 0 }, { q: 0, r: 0 }), 0);
  assert.equal(distance({ q: 0, r: 0 }, { q: 3, r: 0 }), 3);
  assert.equal(distance({ q: 0, r: 0 }, { q: 2, r: -4 }), 4);
  assert.equal(distance({ q: -2, r: 1 }, { q: 1, r: 1 }), 3);
});

test('coordonnées décalées et axiales s\'échangent sans perte', () => {
  for (let ligne = 0; ligne < 10; ligne++) {
    for (let colonne = 0; colonne < 10; colonne++) {
      const a = versAxial(colonne, ligne);
      assert.deepEqual(versDecale(a.q, a.r), { colonne, ligne });
    }
  }
});

test('une carte de 24 sur 24 compte 576 cases, toutes dedans', () => {
  const carte = { largeur: 24, hauteur: 24 };
  const cases = toutesLesCases(carte);
  assert.equal(cases.length, 576);
  assert.equal(new Set(cases.map((c) => cle(c.q, c.r))).size, 576);
  for (const c of cases) assert.ok(dansLaCarte(carte, c.q, c.r));
  assert.ok(!dansLaCarte(carte, -1, 0));
});

test('portée : 4 m en terrain libre donnent 60 cases', () => {
  const carte = { largeur: 30, hauteur: 30 };
  const depart = versAxial(15, 15);
  const portee = accessibles(carte, depart, 4);
  assert.equal(portee.size, 60);
  for (const [k, pas] of portee) {
    const [q, r] = k.split(',').map(Number);
    assert.equal(distance(depart, { q, r }), pas);
  }
});

test('portée : une case bloquée ne se traverse pas', () => {
  const carte = { largeur: 30, hauteur: 30 };
  const depart = versAxial(15, 15);
  const bloquees = new Set(voisins(depart.q, depart.r).map((v) => cle(v.q, v.r)));
  assert.equal(accessibles(carte, depart, 4, bloquees).size, 0);
});

test('pixel vers case : le centre d\'une case retombe sur elle', () => {
  for (const c of toutesLesCases({ largeur: 8, hauteur: 8 })) {
    const p = centre(c.q, c.r, 17);
    assert.deepEqual(depuisPixel(p.x + 3, p.y - 2, 17), c);
  }
});
