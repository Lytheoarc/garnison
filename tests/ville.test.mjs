// Ville et garnison (étape 10) : la validation (la ville gagne un niveau), puis la promotion d'un
// suivant et le prix des recrues en vivres. 5 tests au plus par étape (décision du 7 décembre).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerPartie } from '../src/core/etat.js';
import { actionParDefaut } from '../src/core/apres-mission.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { donnees, jusquAuCombat, essaiQui } from './outils-combat.mjs';

const faire = (etat, action) => {
  const r = appliquer(etat, action, donnees);
  assert.notEqual(r.evenements[0]?.type, 'refus', `${JSON.stringify(action)} : ${r.evenements[0]?.raison}`);
  return r.etat;
};
/** Après-mission par défaut jusqu'à la ville. */
function jusquALaVille(etat) {
  let e = faire(etat, { type: 'apres-mission' });
  while (e.apres.etape !== 'ville') e = faire(e, actionParDefaut(e));
  return e;
}

test('trois bâtiments achetés en ville : le camp devient un hameau tout de suite, ils produisent au retour', () => {
  let e = jusquALaVille(jouerJusquALaFin(creerPartie(donnees, { graine: 'ville-1', champions: 2, suivants: 1 })).etat);
  e = structuredClone(e);
  Object.assign(e.campagne.stock, { B: 2000, P: 1000, V: 1000 });
  assert.equal(e.campagne.ville.niveau, 'camp');
  assert.equal(appliquer(e, { type: 'construire', batiment: 'ferme' }, donnees).evenements[0].type, 'refus', 'la Ferme attend le hameau');
  for (const id of ['bucheron', 'cabane-de-chasseur', 'puits']) e = faire(e, { type: 'construire', batiment: id });
  assert.equal(e.campagne.stock.B, 2000 - 400 - 300);
  assert.equal(e.campagne.ville.niveau, 'hameau', 'construits tout de suite');
  const bois = e.campagne.stock.B;
  // Une recrue proposée rejoint un champion qui n'a qu'un suivant.
  const champion = e.campagne.personnages.find((p) => p.role === 'champion' && p.etat === 'actif');
  const recrue = e.campagne.garnison[0];
  e = faire(e, { type: 'recruter', recrue: recrue.id, champion: champion.id });
  e = jusquAuCombat(faire(e, { type: 'mission-suivante' }), faire, actionParDefaut, jouerJusquALaFin);
  assert.ok(e.combattants.some((u) => u.id === recrue.id && u.champion === champion.id) || e.campagne.voyage.tombes.includes(recrue.id), 'la recrue part en mission avec son champion');
  const retour = faire(jouerJusquALaFin(e).etat, { type: 'apres-mission' });
  const v = retour.campagne.ville;
  assert.deepEqual(Object.keys(v.batiments).sort(), ['bucheron', 'cabane-de-chasseur', 'puits']);
  assert.equal(v.niveau, 'hameau');
  assert.ok(retour.campagne.stock.B >= bois + 200, 'le Bûcheron a produit au retour');
  assert.ok(retour.campagne.classesOuvertes.includes('maitre-des-betes'), 'la Cabane de chasseur ouvre le Maître des bêtes');
});

test('champion mort : un suivant est promu avec une classe de champion ; une recrue se paie en vivres', () => {
  const vivants = (etat) => etat.campagne.personnages.filter((p) => p.siege === 1 && p.etat === 'actif').length === 2;
  let e = structuredClone(essaiQui('ville', (graine) => jusquALaVille(jouerJusquALaFin(creerPartie(donnees, { graine, champions: 2, suivants: 1 })).etat), vivants));
  const c = e.campagne;
  const mort = c.personnages.find((p) => p.role === 'champion' && p.siege === 1);
  c.personnages = c.personnages.filter((p) => p !== mort);
  c.cimetiere.push({ ...mort, cause: 'essai', mission: 1 });
  const suivant = c.personnages.find((p) => p.siege === 1 && p.role === 'suivant');
  c.stock.V = 0;
  const recrue = c.garnison[0];
  assert.match(appliquer(e, { type: 'recruter', recrue: recrue.id, champion: suivant.id }, donnees).evenements[0].raison, /champion inconnu/);
  e = faire(e, { type: 'promouvoir', perso: suivant.id });
  const promu = e.campagne.personnages.find((p) => p.id === suivant.id);
  assert.equal(promu.role, 'champion');
  assert.equal(promu.capacites.length, 6);
  assert.ok(promu.capacites.filter((k) => k.debloquee).length >= 2);
  assert.match(appliquer(e, { type: 'recruter', recrue: recrue.id, champion: promu.id }, donnees).evenements[0].raison, /Vivres/, 'pas de vivres, pas de recrue');
  e.campagne.stock.V = 500;
  e = faire(e, { type: 'recruter', recrue: recrue.id, champion: promu.id });
  assert.ok(e.campagne.stock.V < 500, 'la recrue a coûté des vivres');
  assert.equal(e.campagne.personnages.find((p) => p.id === recrue.id).champion, promu.id);
});
