// État de partie, actions du socle et boucle locale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerPartie, appliquer, casesAccessibles, exporter, importer } from '../src/core/etat.js';
import { cle, distance } from '../src/core/hex.js';
import { SessionLocale } from '../src/net/session-locale.js';

test('même graine, même carte', () => {
  assert.deepEqual(creerPartie({ graine: 'x' }), creerPartie({ graine: 'x' }));
  assert.notDeepEqual(creerPartie({ graine: 'x' }).carte.obstacles, creerPartie({ graine: 'y' }).carte.obstacles);
});

test('l\'état est sérialisable : export puis import le rendent à l\'identique', () => {
  const etat = creerPartie({ graine: 'sauvegarde' });
  assert.deepEqual(importer(exporter(etat)), etat);
  assert.throws(() => importer('pas du json'));
  assert.throws(() => importer('{"version": 99}'));
});

test('déplacer la recrue dans sa portée', () => {
  const etat = creerPartie({ graine: 'deplacement' });
  const pion = etat.pions[0];
  const [cible, metres] = [...casesAccessibles(etat, 'p1')].find(([, m]) => m === 4);
  const [q, r] = cible.split(',').map(Number);
  const { etat: apres, evenements } = appliquer(etat, { type: 'deplacer', pion: 'p1', q, r });
  assert.equal(evenements[0].type, 'deplacement');
  assert.equal(evenements[0].metres, metres);
  assert.deepEqual([apres.pions[0].q, apres.pions[0].r], [q, r]);
  assert.equal(distance(pion, apres.pions[0]), 4);
});

test('appliquer ne modifie jamais l\'état reçu', () => {
  const etat = creerPartie({ graine: 'pur' });
  const copie = structuredClone(etat);
  const [cible] = casesAccessibles(etat, 'p1').keys();
  const [q, r] = cible.split(',').map(Number);
  appliquer(etat, { type: 'deplacer', pion: 'p1', q, r });
  appliquer(etat, { type: 'lancer', expression: '2D6' });
  appliquer(etat, { type: 'finir-tour' });
  assert.deepEqual(etat, copie);
});

test('refus : trop loin, sur un rocher, deux fois dans le même tour', () => {
  const etat = creerPartie({ graine: 'refus' });
  const p = etat.pions[0];
  const loin = appliquer(etat, { type: 'deplacer', pion: 'p1', q: p.q, r: p.r - 6 });
  assert.equal(loin.evenements[0].type, 'refus');
  assert.equal(loin.etat, etat);
  const [rq, rr] = etat.carte.obstacles[0].split(',').map(Number);
  assert.ok(!casesAccessibles(etat, 'p1').has(cle(rq, rr)));
  const [cible] = casesAccessibles(etat, 'p1').keys();
  const [q, r] = cible.split(',').map(Number);
  const une = appliquer(etat, { type: 'deplacer', pion: 'p1', q, r }).etat;
  const deux = appliquer(une, { type: 'deplacer', pion: 'p1', q: p.q, r: p.r });
  assert.equal(deux.evenements[0].type, 'refus');
});

test('fin du tour : le pion peut rebouger', () => {
  const etat = creerPartie({ graine: 'tour' });
  const [cible] = casesAccessibles(etat, 'p1').keys();
  const [q, r] = cible.split(',').map(Number);
  const bouge = appliquer(etat, { type: 'deplacer', pion: 'p1', q, r }).etat;
  assert.equal(casesAccessibles(bouge, 'p1').size, 0);
  const suivant = appliquer(bouge, { type: 'finir-tour' }).etat;
  assert.equal(suivant.tour, 2);
  assert.ok(casesAccessibles(suivant, 'p1').size > 0);
});

test('les dés vivent dans l\'état : même partie, mêmes jets', () => {
  const etat = creerPartie({ graine: 'jets' });
  const a = appliquer(etat, { type: 'lancer', expression: '2D6' });
  const b = appliquer(etat, { type: 'lancer', expression: '2D6' });
  assert.deepEqual(a.evenements, b.evenements);
  assert.notEqual(a.etat.alea, etat.alea);
  const c = appliquer(a.etat, { type: 'lancer', expression: '2D6' });
  assert.equal(c.evenements[0].type, 'jet');
});

test('la boucle locale applique les actions et prévient les écouteurs', () => {
  const session = new SessionLocale(creerPartie({ graine: 'session' }));
  const recus = [];
  session.ecouter((etat, evenements) => recus.push([etat.tour, evenements[0].type]));
  session.envoyer({ type: 'finir-tour' });
  session.envoyer({ type: 'inconnue' });
  assert.deepEqual(recus, [[2, 'tour'], [2, 'refus']]);
  assert.equal(session.etat.tour, 2);
});
