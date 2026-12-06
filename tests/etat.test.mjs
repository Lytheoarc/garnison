// État de partie : création, actions refusées, dés dans l'état, sauvegarde et boucle locale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerPartie, appliquer, exporter, importer, VERSION_ETAT } from '../src/core/etat.js';
import { SessionLocale } from '../src/net/session-locale.js';
import { jouerUnPas } from '../src/core/autojeu.js';
import { donnees } from './outils-combat.mjs';

test('même graine, même partie ; graine différente, autre carte', () => {
  assert.deepEqual(creerPartie(donnees, { graine: 'x' }), creerPartie(donnees, { graine: 'x' }));
  assert.notDeepEqual(creerPartie(donnees, { graine: 'x' }).carte, creerPartie(donnees, { graine: 'y' }).carte);
});

test('l\'état est sérialisable, en début comme en plein combat', () => {
  let etat = creerPartie(donnees, { graine: 'sauvegarde' });
  assert.deepEqual(importer(exporter(etat)), etat);
  for (let i = 0; i < 25 && !etat.issue; i++) etat = jouerUnPas(etat).etat;
  assert.deepEqual(importer(exporter(etat)), etat);
  assert.equal(etat.version, VERSION_ETAT);
});

test('une sauvegarde illisible ou d\'une ancienne version est refusée', () => {
  assert.throws(() => importer('pas du json'), /illisible/);
  assert.throws(() => importer('{"version": 1, "carte": {}, "pions": [], "alea": 3}'), /incompatible/);
});

test('une action inconnue ou illisible est refusée sans changer l\'état', () => {
  const etat = creerPartie(donnees, { graine: 'refus' });
  for (const action of [{ type: 'voler' }, {}, null]) {
    const r = appliquer(etat, action);
    assert.equal(r.evenements[0].type, 'refus');
    assert.equal(r.etat, etat);
  }
});

test('les dés vivent dans l\'état : même partie, mêmes jets', () => {
  const etat = creerPartie(donnees, { graine: 'jets' });
  const a = appliquer(etat, { type: 'lancer', expression: '2D6' });
  const b = appliquer(etat, { type: 'lancer', expression: '2D6' });
  assert.deepEqual(a.evenements, b.evenements);
  assert.notEqual(a.etat.alea, etat.alea);
  assert.equal(appliquer(etat, { type: 'lancer', expression: 'n\'importe quoi' }).evenements[0].type, 'refus');
});

test('la console de l\'hôte termine un combat bloqué, et c\'est noté', () => {
  const etat = creerPartie(donnees, { graine: 'console' });
  const r = appliquer(etat, { type: 'console', commande: 'victoire' });
  assert.deepEqual(r.evenements.map((e) => e.type), ['console', 'fin']);
  assert.equal(r.etat.issue.raison, 'console');
});

test('la boucle locale applique les actions et prévient les écouteurs', () => {
  const session = new SessionLocale(creerPartie(donnees, { graine: 'session' }));
  const recus = [];
  session.ecouter((etat, evenements) => recus.push(evenements[0].type));
  session.envoyer({ type: 'pret', joueur: 'j1' });
  session.envoyer({ type: 'inconnue' });
  assert.deepEqual(recus, ['pret', 'refus']);
  assert.equal(session.etat.phase, 'tir');
});
