// Sauvegardes (V2, 11 décembre) : deux emplacements dans le navigateur, le premier sous la clé
// d'avant la V2 ; le fichier texte d'une campagne se relit avec ou sans sa ligne lisible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerPartie, exporter } from '../src/core/etat.js';
import { Sauvegardes, fichierTexte, lireFichier } from '../src/ui/sauvegardes.js';
import { donnees } from './outils-combat.mjs';

/** Un stockage du navigateur, en mémoire. */
const stockage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};

test('deux emplacements : la partie d\'avant la V2 reste au premier ; fichier texte relu avec ou sans en-tête', () => {
  const a = creerPartie(donnees, { graine: 'emplacement-a' });
  const b = creerPartie(donnees, { graine: 'emplacement-b' });
  const s = stockage();
  s.setItem('garnison-combat', exporter(a)); // une sauvegarde d'avant la V2
  const sauve = new Sauvegardes(s);
  assert.equal(sauve.actif, 1);
  assert.deepEqual(sauve.lire(), a);
  assert.equal(sauve.occupe(2), false);
  sauve.choisir(2);
  sauve.ecrire(b);
  assert.deepEqual(sauve.lire(2), b);
  assert.deepEqual(sauve.lire(1), a);
  assert.ok(sauve.quand(2));
  sauve.effacer(1);
  assert.equal(sauve.lire(1), null);
  assert.equal(new Sauvegardes(s).actif, 2);
  const texte = fichierTexte(b, 'Mission 1');
  assert.match(texte.split('\n')[0], /^# Garnison, sauvegarde du .* · Mission 1$/);
  assert.deepEqual(lireFichier(texte), b);
  assert.deepEqual(lireFichier(exporter(b)), b);
  assert.throws(() => lireFichier('# rien\npas une partie'), /illisible/);
});
