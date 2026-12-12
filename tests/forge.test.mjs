// Équipement évolutif (12 décembre) : un objet forgé est un objet à part entière, la Forge le fait
// passer d'un cran au suivant, et ses effets comptent au combat.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { donnees } from './outils-combat.mjs';
import { creerPartie, appliquer } from '../src/core/etat.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { actionParDefaut } from '../src/core/apres-mission.js';
import * as Q from '../src/core/requetes.js';

const faire = (etat, action) => appliquer(etat, action, donnees).etat;

test('la Forge améliore un objet cran par cran, contre des écus, du Fer et une Relique', () => {
  let e = faire(jouerJusquALaFin(creerPartie(donnees, { graine: 'forge', champions: 2, suivants: 1 })).etat, { type: 'apres-mission' });
  while (e.apres.etape !== 'marche') e = faire(e, actionParDefaut(e));
  e = structuredClone(e);
  const p = e.campagne.personnages.find((k) => k.etat === 'actif');
  p.equipement = ['hache', 'armure-legere'];
  e.campagne.bourses[p.siege] = 500;
  Object.assign(e.campagne.stock, { F: 2000, R: 1 });
  const forger = (objet) => appliquer(e, { type: 'ameliorer', perso: p.id, objet }, donnees);
  assert.match(forger('hache').evenements[0].raison, /Forge/);
  e.campagne.ville.batiments.forge = 1;
  e = forger('hache').etat;
  assert.match(forger('hache+1').evenements[0].raison, /Forge niveau 2/);
  e.campagne.ville.batiments.forge = 2;
  e = forger('hache+1').etat;
  e = forger('hache+2').etat;
  const q = e.campagne.personnages.find((k) => k.id === p.id);
  assert.deepEqual(q.equipement, ['hache+3', 'armure-legere']);
  const { crans } = donnees.ameliorations;
  assert.equal(e.campagne.bourses[p.siege], 500 - crans.reduce((n, c) => n + c.ecus, 0));
  assert.equal(e.campagne.stock.R, 0);
  assert.match(forger('hache+3').evenements[0].raison, /mieux forgé/);
});

test('au combat : une arme forgée touche mieux, une armure forgée protège mieux', () => {
  const e = structuredClone(creerPartie(donnees, { graine: 'forge', champions: 2, suivants: 1 }));
  const u = e.combattants.find((k) => k.camp === 'joueurs');
  const v = e.combattants.find((k) => k.camp === 'ennemis');
  const chance = (arme) => { u.equipement = [arme]; return Q.detailsCorps(e, u, v, Q.armesMelee(e, u)[0]).chance; };
  const chances = ['hache', 'hache+1', 'hache+2', 'hache+3'].map(chance);
  for (let i = 1; i < 4; i++) assert.ok(chances[i] >= chances[i - 1], `cran ${i} : ${chances}`);
  assert.ok(chances[3] > chances[0]);
  const sauvegarde = (...equipement) => { u.equipement = equipement; return [Q.sauvegardeBase(e, u), Q.sauvegardeBase(e, u, true)]; };
  assert.deepEqual(sauvegarde('armure-legere'), [6, 6]);
  assert.deepEqual(sauvegarde('armure-legere+1'), [6, 5]);
  assert.deepEqual(sauvegarde('armure-legere+2', 'bouclier+2'), [3, 3]);
  u.equipement = ['casque+2'];
  assert.equal(Q.seuilDuCasque(e, u), 2);
});
