// Création des personnages (13 décembre) et fondation du camp par la première mission.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { donnees } from './outils-combat.mjs';
import { creerPartie, appliquer } from '../src/core/etat.js';
import { actionDuClient } from '../src/net/garde.js';
import { cleDeFigure } from '../src/render/figures.js';

const MOI = { archetype: 'sergent', nom: '  Brune<b>haut  ', bonus: 'FOR', qualite: 'hardi', defaut: 'cupide', etoffe: 2, peau: 1, cheveux: 4, coupe: 'chauve', barbe: 'longue' };
const champions = (etat) => etat.campagne.personnages.filter((p) => p.role === 'champion');

test('un personnage créé garde tous ses choix, le sort tire le reste, et un choix impossible est ignoré', () => {
  const etat = creerPartie(donnees, { graine: 'creation', champions: [MOI, { archetype: 'licorne', nom: '<>', bonus: 'PV', qualite: 'cupide', defaut: 'engelures', etoffe: 99, barbe: 'toString' }] });
  const [p, q] = champions(etat);
  const classe = donnees.archetypes.find((a) => a.id === 'sergent');
  assert.deepEqual([p.nom, p.archetype, p.bonus, p.profil.FOR], ['Brunebhaut', 'sergent', 'FOR', classe.FOR + 1]);
  assert.deepEqual(p.apparence, { etoffe: 2, peau: 1, cheveux: 4, coupe: 'chauve', barbe: 'longue' });
  const u = etat.combattants.find((k) => k.id === p.id);
  assert.equal(u.nom, p.nom);
  assert.notEqual(cleDeFigure(donnees.skins, u), cleDeFigure(donnees.skins, { ...u, apparence: undefined }), 'son apparence change son dessin');
  for (const k of [p, q]) {
    const genres = k.traits.map((id) => donnees.traits.find((t) => t.id === id).genre).sort();
    assert.deepEqual(genres, ['negatif', 'negatif', 'positif', 'positif']);
    assert.equal(new Set(k.traits).size, 4);
  }
  assert.ok(p.traits.includes('hardi') && p.traits.includes('cupide'));
  // Le second n'a rien demandé de possible : tout vient du sort.
  assert.ok(donnees.archetypes.some((a) => a.id === q.archetype) && donnees.noms.prenoms.includes(q.nom));
  assert.ok(donnees.combat.bonusRecrue.includes(q.bonus) && !q.traits.includes('engelures') && !q.apparence);
  // La même graine sans aucun choix donne la même carte et les mêmes ennemis : choisir ne truque pas les dés.
  const libre = creerPartie(donnees, { graine: 'creation', champions: ['sergent', 'hasard'] });
  assert.deepEqual(etat.carte, libre.carte);
});

test('à plusieurs, chacun crée son champion avant que la première mission commence, et seulement le sien', () => {
  const depart = creerPartie(donnees, { graine: 'salon', champions: 2, joueurs: [{ id: 'j1', nom: 'Un' }, { id: 'j2', nom: 'Deux' }] });
  const [mien, autre] = champions(depart);
  const recue = actionDuClient(depart, { type: 'creer-personnage', perso: autre.id, ...MOI, joueur: 'j1', profil: { FOR: 9 } }, 'j2');
  assert.ok(recue && !recue.profil && recue.joueur === 'j2');
  assert.equal(appliquer(depart, { ...recue, perso: mien.id }, donnees).evenements[0].type, 'refus');
  const { etat } = appliquer(depart, recue, donnees);
  const p = champions(etat)[1];
  const [avant, apres] = [depart, etat].map((e) => e.combattants.find((u) => u.id === autre.id));
  assert.deepEqual([p.id, p.siege, p.joueur, p.archetype], [autre.id, autre.siege, 'j2', 'sergent']);
  assert.deepEqual([apres.q, apres.r, apres.archetype, Object.keys(apres.tour)], [avant.q, avant.r, 'sergent', Object.keys(avant.tour)]);
  assert.deepEqual(champions(appliquer(etat, recue, donnees).etat)[1].traits, p.traits, 'recommencer ne relance pas les dés');
  // Dès qu'il a bougé, c'est trop tard.
  const bouge = structuredClone(etat);
  bouge.combattants.find((u) => u.id === autre.id).tour.bouge = true;
  assert.match(appliquer(bouge, recue, donnees).evenements[0].raison, /déjà agi/);
});
