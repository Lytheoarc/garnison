// Carte du monde et trajet (étape 11) : 5 essais au plus pour l'étape, tous types confondus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerPartie } from '../src/core/etat.js';
import { actionParDefaut } from '../src/core/apres-mission.js';
import { carteDuMonde } from '../src/core/monde.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { htmlMonde } from '../src/ui/monde.js';
import { dessinLieu } from '../src/ui/monde-dessin.js';
import { donnees, jusquAuCombat } from './outils-combat.mjs';

const faire = (etat, action) => {
  const r = appliquer(etat, action, donnees);
  assert.notEqual(r.evenements[0]?.type, 'refus', `${JSON.stringify(action)} : ${r.evenements[0]?.raison}`);
  return r.etat;
};

test('carte du monde : 3 missions proposées, un trajet case par case, puis le combat de la mission', () => {
  const monde = carteDuMonde(donnees);
  const proches = monde.lieux.filter((l) => l.anneau === 1).map((l) => Math.max(Math.abs(l.q), Math.abs(l.r), Math.abs(l.q + l.r)));
  assert.ok(proches.every((n) => n >= 5 && n <= 6), `l'anneau 1 à 5 ou 6 cases : ${proches}`);
  // Jusqu'à la ville après la mission 1, puis la carte.
  let e = faire(jouerJusquALaFin(creerPartie(donnees, { graine: 'monde-1', champions: 2, suivants: 1 })).etat, { type: 'apres-mission' });
  while (e.apres.etape !== 'ville') e = faire(e, actionParDefaut(e));
  e = faire(e, { type: 'mission-suivante' });
  const offres = e.campagne.offres;
  assert.equal(offres.length, 3);
  assert.equal(new Set(offres.map((o) => o.lieuId)).size, 3);
  assert.deepEqual(offres.map((o) => o.palier), ['novice', 'intermediaire', 'avance'], 'une quête par palier');
  assert.ok(offres.some((o) => o.anneau === 1) && offres.every((o) => o.anneau === 1), 'au camp, seulement l\'anneau 1');
  e = faire(e, { type: 'choisir-mission', offre: offres[0].id });
  const v = e.campagne.voyage;
  const route = v.routes[v.route ?? 0];
  assert.equal(route.cases[0].genre, 'depart');
  assert.equal(route.cases.at(-1).genre, 'arrivee');
  assert.ok(route.combats >= 1 && route.combats <= 2, 'une petite mission : 1 ou 2 combats en route');
  const combat = jusquAuCombat(e, faire, actionParDefaut, jouerJusquALaFin);
  // Un combat en route perdu ramène le groupe en ville : la mission suivante peut alors être ailleurs.
  if (combat.campagne.numero === 2) assert.equal(combat.mission.lieuId, offres[0].lieuId, 'le combat se joue au lieu choisi');
  const retour = faire(jouerJusquALaFin(combat).etat, { type: 'apres-mission' });
  assert.equal(retour.campagne.voyage, null, 'le retour se fait seul');
});

test('carte dessinée : à chaque rang elle se compose, l\'inconnu est noir au camp, les sceaux et les rivières sont à leur place', () => {
  let e = faire(jouerJusquALaFin(creerPartie(donnees, { graine: 'monde-1', champions: 2, suivants: 1 })).etat, { type: 'apres-mission' });
  while (e.apres.etape !== 'ville') e = faire(e, actionParDefaut(e));
  e = faire(e, { type: 'mission-suivante' });
  const compte = (html, motif) => html.split(motif).length - 1;
  for (const { id } of donnees.economie.niveaux) {
    const etat = structuredClone(e);
    etat.campagne.ville.niveau = id;
    const html = htmlMonde(etat, donnees);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/, `${id} : un tracé cassé`);
    assert.equal(compte(html, 'class="sceau"'), 3, `${id} : un sceau par mission proposée`);
    assert.equal(compte(html, 'class="riviere"'), donnees.carteDuMonde.rivieres.length);
    if (id === 'camp') assert.match(html, /mask="url\(#carte-connu\)"/, 'au camp, le noir mange les terres inconnues');
  }
  // Un gué, un bac, un pont sont au bord de l'eau ; chaque genre de lieu a sa vignette (sinon : la ruine).
  const { lieux, rivieres } = donnees.carteDuMonde;
  for (const l of lieux.filter(({ type }) => ['gue', 'bac-sur-la-riviere', 'pont'].includes(type))) {
    assert.ok(rivieres.some((r) => r.cours.some(([x, y]) => x === l.x && y === l.y)), `${l.nom} : aucune rivière n'y passe`);
  }
  for (const { type, nom } of lieux) assert.notEqual(dessinLieu(type, 0, 0, 1), dessinLieu('inconnu', 0, 0, 1), `${nom} : pas de vignette pour « ${type} »`);
});
