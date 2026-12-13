// Après la V1 (10 décembre) : choisir son personnage dans la garnison, arrivée en cours de mission,
// Relais des éclaireurs, Ambassade, Murailles et effets des relations avec les nations voisines.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerPartie } from '../src/core/etat.js';
import { Tirage, graine } from '../src/core/des.js';
import { creerRecrue } from '../src/core/mission.js';
import { personnageDe } from '../src/core/campagne.js';
import { jouerUnPas, jouerJusquALaFin } from '../src/core/autojeu.js';
import { positionsDeploiement } from '../src/core/generation.js';
import { archetypesDeRecrue, catalogue, etatBatiment, prixEnVille, proposerRecrues } from '../src/core/ville.js';
import { completerOffres, offreSpeciale } from '../src/core/monde.js';
import { remplie } from '../src/core/evenements.js';
import { ambassadeDeFinDeSaison, lieuxFermes } from '../src/core/nations.js';
import { sonsDesEvenements } from '../src/render/sons.js';
import { donnees } from './outils-combat.mjs';

/** Une partie de campagne avec un suivant disponible qui attend à la garnison. */
function avecUnDisponible(nom) {
  const etat = creerPartie(donnees, { graine: nom, champions: 2, suivants: 1 });
  const c = structuredClone(etat.campagne);
  const t = new Tirage(graine(nom));
  const pris = { prenoms: new Set() };
  const archetype = donnees.archetypes.find((a) => a.id === 'sergent');
  const p = personnageDe(t, donnees, etat.regles, creerRecrue(t, donnees, archetype, pris), { id: `p${c.prochainId++}`, siege: null, joueur: null, role: 'suivant', champion: null });
  c.personnages.push(p);
  return { etat: { ...etat, campagne: c }, id: p.id };
}

test('garnison : un nouveau joueur prend un disponible, devient champion et entre au tour suivant (points 9 et 10)', () => {
  const { etat, id } = avecUnDisponible('renfort');
  const avant = etat.campagne.sieges.length;
  const r = appliquer(etat, { type: 'garnison', joueur: 'j5', perso: id }, donnees);
  assert.equal(r.evenements[0].type, 'garnison', r.evenements[0].raison);
  assert.equal(etat.campagne.sieges.length, avant, "l'état reçu n'a pas bougé");
  const siege = r.etat.campagne.sieges.find((k) => k.joueur === 'j5');
  const p = r.etat.campagne.personnages.find((k) => k.id === id);
  assert.ok(siege, 'un siège pour le nouveau joueur');
  assert.equal(p.role, 'champion');
  assert.equal(p.siege, siege.numero);
  assert.equal(r.etat.renforts.length, 1, 'il attend son entrée');
  assert.equal(appliquer(r.etat, { type: 'garnison', joueur: 'j6', perso: id }, donnees).evenements[0].type, 'refus', 'on ne le prend pas deux fois');

  // Il entre par la zone de départ au début du tour suivant des joueurs.
  let e = r.etat;
  for (let n = 0; n < 3000 && !e.issue && !e.combattants.some((u) => u.id === id); n++) e = jouerUnPas(e).etat;
  const u = e.combattants.find((k) => k.id === id);
  assert.ok(u, 'le renfort est entré');
  assert.equal(e.renforts.length, 0);
  assert.ok(e.joueurs.some((j) => j.id === 'j5'));
  const [a, b] = e.zoneDepart ?? e.bandes.joueurs;
  const lignes = Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => Math.min(a, b) + i);
  assert.ok(positionsDeploiement(e.carte, e.regles, lignes, 999).some((k) => k.q === u.q && k.r === u.r), 'dans la zone de départ');

  // Il finit la mission avec les autres et a son onglet à l'après-mission.
  const fin = jouerJusquALaFin(e).etat;
  const apres = appliquer(fin, { type: 'apres-mission' }, donnees).etat;
  assert.ok(apres.apres.sieges.includes(siege.numero));
});

test('nations, Relais des éclaireurs, Ambassade et Murailles (point 11)', () => {
  const base = creerPartie(donnees, { graine: 'nations', champions: 2 }).campagne;
  const c = structuredClone(base);
  c.relations = { hohenbrand: 2, grisefonte: -2, 'marais-lents': 2 };
  const t = new Tirage(graine('nations'));

  // Amies : le Guerrier homme-lézard parmi les recrues, une recrue de plus et aguerrie.
  assert.ok(archetypesDeRecrue(donnees, c.ville, c).some((a) => a.id === 'guerrier-homme-lezard'));
  assert.ok(!archetypesDeRecrue(donnees, base.ville, base).some((a) => a.id === 'guerrier-homme-lezard'));
  c.garnison = [];
  c.premiersDisponibles = true;
  proposerRecrues(t, donnees, creerPartie(donnees, { graine: 'nations' }).regles, c);
  assert.equal(c.garnison.length, donnees.economie.garnison.recruesProposees + 1);

  // Hostile : armes au double du prix et routes de montagne fermées.
  const arme = catalogue(donnees).find((o) => o.genre === 'arme' && o.prix >= 10);
  assert.equal(prixEnVille(donnees, c, arme), 2 * prixEnVille(donnees, base, arme));
  assert.ok(lieuxFermes(donnees, c).has('col-de-grisefonte'));
  c.ville = { ...c.ville, fondee: true, niveau: 'ville', batiments: { ...c.ville.batiments, 'relais-des-eclaireurs': 1, ambassade: 1, murailles: 1, palissade: 1 } };
  c.offres = [];
  completerOffres(t, donnees, c);
  assert.equal(c.offres.length, donnees.monde.paliers.liste.length + 1, 'le Relais : une mission de plus');
  assert.ok(c.offres.every((o) => !lieuxFermes(donnees, c).has(o.lieuId)));

  // Attaques des nations hostiles et Lettre d'un allié à 500 avec l'Ambassade.
  assert.ok(remplie(donnees, c, { relationHostile: 'grisefonte' }));
  assert.ok(!remplie(donnees, c, { relationHostile: 'hohenbrand' }));
  const lettres = donnees.evenements.ville.filter((e) => e.id.startsWith('lettre-d-un-allie'));
  assert.deepEqual(lettres.filter((e) => remplie(donnees, c, e.exige)).map((e) => e.id), ['lettre-d-un-allie-ambassade']);

  // L'Ambassade, en fin de saison : la nation la plus fâchée remonte d'un cran.
  assert.equal(ambassadeDeFinDeSaison(donnees, c).length, 1);
  assert.equal(c.relations.grisefonte, -1);

  // Murailles : des murs à la place de la palissade en défense ; leur niveau 2 vient après la V1.
  const defense = offreSpeciale(t, donnees, c, { type: 'defense', lieu: 'ville' });
  assert.ok(defense.carte.elements.some((k) => k.enceinte?.type === 'mur'));
  assert.equal(etatBatiment(donnees, c, 'murailles').raison, 'niveau 2 après la V1');
});

test('sons : chaque événement mène à un son décrit, chacun une fois, au plus « max » par mise à jour (point 13)', () => {
  const r = donnees.sons;
  for (const [type, nom] of Object.entries(r.evenements)) assert.ok(r.sons[nom], `${type} : son inconnu « ${nom} »`);
  const evenements = [{ type: 'renfort' }, { type: 'renfort' }, { type: 'phase', phase: 'recuperation', camp: 'ennemis' }, { type: 'pret', pret: false }, { type: 'achat' }, { type: 'chantier' }, { type: 'fin', issue: { victoire: true } }];
  assert.deepEqual(sonsDesEvenements(r, evenements), ['renfort', 'tour-ennemis', 'pieces', 'chantier'].slice(0, r.max));
  // Les coups sonnent avec leur animation (plateau.js), pas à l'arrivée de l'événement : leurs sons doivent exister.
  assert.equal(sonsDesEvenements(r, [{ type: 'coup' }, { type: 'tir' }]).length, 0);
  for (const nom of ['tir', 'coup-chair', 'coup-metal', 'coup-sourd', 'coup-rate', 'explosion', 'chute']) assert.ok(r.sons[nom], `son « ${nom} » manquant`);
  assert.deepEqual(sonsDesEvenements(r, [{ type: 'deplacement' }, { type: 'fin', issue: { victoire: false } }]), ['defaite']);
});
