// Ville et garnison (étape 10) : un seul essai, celui de la validation (la ville gagne un niveau),
// avec une recrue engagée en passant. 5 tests au plus par étape (décision du 7 décembre).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerPartie } from '../src/core/etat.js';
import { actionParDefaut } from '../src/core/apres-mission.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { donnees } from './outils-combat.mjs';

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

test('trois chantiers lancés en ville : au retour de la mission suivante, le camp devient un hameau', () => {
  let e = jusquALaVille(jouerJusquALaFin(creerPartie(donnees, { graine: 'ville-1', champions: 2, suivants: 1 })).etat);
  e = structuredClone(e);
  Object.assign(e.campagne.stock, { B: 2000, P: 1000, V: 1000 });
  assert.equal(e.campagne.ville.niveau, 'camp');
  assert.equal(appliquer(e, { type: 'construire', batiment: 'ferme' }, donnees).evenements[0].type, 'refus', 'la Ferme attend le hameau');
  for (const id of ['bucheron', 'cabane-de-chasseur', 'puits']) e = faire(e, { type: 'construire', batiment: id });
  assert.equal(e.campagne.stock.B, 2000 - 400 - 300);
  // Une recrue proposée rejoint un champion qui n'a qu'un suivant.
  const champion = e.campagne.personnages.find((p) => p.role === 'champion' && p.etat === 'actif');
  const recrue = e.campagne.garnison[0];
  e = faire(e, { type: 'recruter', recrue: recrue.id, champion: champion.id });
  e = faire(e, { type: 'mission-suivante' });
  assert.ok(e.combattants.some((u) => u.id === recrue.id && u.champion === champion.id), 'la recrue part en mission avec son champion');
  const retour = faire(jouerJusquALaFin(e).etat, { type: 'apres-mission' });
  const v = retour.campagne.ville;
  assert.deepEqual(Object.keys(v.batiments).sort(), ['bucheron', 'cabane-de-chasseur', 'puits']);
  assert.equal(v.niveau, 'hameau');
  assert.ok(retour.campagne.classesOuvertes.includes('maitre-des-betes'), 'la Cabane de chasseur ouvre le Maître des bêtes');
});
