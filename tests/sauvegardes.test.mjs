// Sauvegardes (V2, 11 décembre) : deux emplacements dans le navigateur, le premier sous la clé
// d'avant la V2 ; le fichier texte d'une campagne se relit avec ou sans sa ligne lisible ; une partie
// d'avant les quinze classes se remet à niveau au chargement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerPartie, exporter } from '../src/core/etat.js';
import { Sauvegardes, fichierTexte, lireFichier } from '../src/ui/sauvegardes.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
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
  const sauve = new Sauvegardes(donnees, s);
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
  assert.equal(new Sauvegardes(donnees, s).actif, 2);
  const texte = fichierTexte(b, 'Mission 1');
  assert.match(texte.split('\n')[0], /^# Garnison, sauvegarde du .* · Mission 1$/);
  assert.deepEqual(lireFichier(texte, donnees), b);
  assert.deepEqual(lireFichier(exporter(b), donnees), b);
  assert.throws(() => lireFichier('# rien\npas une partie'), /illisible/);
});

test('partie d\'avant les quinze classes : classes, capacités, objets et effets remis à niveau, le combat se finit', () => {
  const etat = structuredClone(creerPartie(donnees, { graine: 'ancienne', champions: 2, suivants: 1 }));
  const [u] = etat.combattants.filter((k) => k.role === 'champion');
  const p = etat.campagne.personnages.find((k) => k.id === u.id);
  etat.campagne.format = 1;
  etat.campagne.classesOuvertes = ['artisan'];
  p.classe = 'artisan';
  for (const k of [u, p]) {
    Object.assign(k, { archetype: 'ecorcheuse', metier: 'Écorcheuse', equipement: ['epee', 'venin-noir', 'antidote'] });
    k.capacites = ['entaille', 'dague-empoisonnee', 'curee'].map((id, i) => ({ id, debloquee: i < 2, ...(k === u ? { pret: 0, utilisee: false } : {}) }));
  }
  u.effets.push({ id: 'x', type: 'saigne', source: 'entaille', restant: 2, force: 3 });
  const lu = lireFichier(exporter(etat), donnees);
  const heros = lu.campagne.personnages.find((k) => k.id === u.id);
  const combattant = lu.combattants.find((k) => k.id === u.id);
  assert.equal(heros.classe, undefined);
  assert.equal(lu.campagne.classesOuvertes, undefined);
  for (const k of [heros, combattant]) {
    assert.deepEqual([k.archetype, k.metier], ['spadassin', 'Spadassin']);
    assert.deepEqual(k.equipement, ['epee', 'huile-d-affutage', 'herbes-de-soin']);
    assert.equal(k.capacites.filter((c) => donnees.capacites.find((d) => d.id === c.id)?.archetype === 'spadassin').length, 6);
    assert.ok(k.capacites.filter((c) => c.debloquee).length >= 2);
  }
  assert.ok(!combattant.effets.some((e) => e.type === 'saigne'));
  assert.ok(jouerJusquALaFin(lu).etat.issue, 'le combat repris va à son terme');
});
