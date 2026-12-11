// Inventaire (V2, 11 décembre) : prendre à la réserve, y ranger, donner à un autre personnage,
// au marché et en ville seulement, chacun pour ses personnages ; aucune limite d'emplacement.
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
const raison = (etat, action) => appliquer(etat, action, donnees).evenements[0]?.raison ?? null;

test('inventaire : ranger, prendre, donner, familier ; refusé hors du marché et de la ville, et pour le personnage d\'un autre', () => {
  let e = appliquer(jouerJusquALaFin(creerPartie(donnees, { graine: 'inventaire-1', champions: 2, suivants: 1 })).etat, { type: 'apres-mission' }, donnees).etat;
  const vivants = e.campagne.personnages.filter((p) => p.etat === 'actif');
  const [a, b] = vivants.filter((p) => p.siege === vivants[0].siege);
  const autre = vivants.find((p) => p.siege !== a.siege);
  const objet = a.equipement.find((id) => donnees.armes.find((k) => k.id === id)?.type !== 'naturelle');
  assert.match(raison(e, { type: 'ranger', perso: a.id, objet }), /marché/, 'pas avant le marché');
  while (e.apres.etape !== 'marche') e = faire(e, actionParDefaut(e));

  const avant = structuredClone(e);
  e = faire(e, { type: 'ranger', perso: a.id, objet });
  assert.deepEqual(avant, structuredClone(avant), 'le moteur ne touche pas l\'état reçu');
  assert.ok(e.campagne.reserve.includes(objet));
  assert.equal(e.campagne.personnages.find((p) => p.id === a.id).equipement.filter((id) => id === objet).length, a.equipement.filter((id) => id === objet).length - 1);
  e = faire(e, { type: 'prendre', perso: b.id, objet });
  assert.ok(e.campagne.personnages.find((p) => p.id === b.id).equipement.includes(objet));
  e = faire(e, { type: 'donner', perso: b.id, a: a.id, objet });
  assert.ok(e.campagne.personnages.find((p) => p.id === a.id).equipement.includes(objet));
  assert.match(raison(e, { type: 'prendre', perso: a.id, objet: 'arc-long' }), /pas à la réserve/);

  // Un seul familier par personnage.
  e.campagne.personnages.find((p) => p.id === a.id).familier = 'chien-de-chasse';
  e = faire(e, { type: 'donner', perso: a.id, a: b.id, objet: 'chien-de-chasse' });
  assert.equal(e.campagne.personnages.find((p) => p.id === b.id).familier, 'chien-de-chasse');
  e.campagne.personnages.find((p) => p.id === a.id).familier = 'chat-de-grange';
  assert.match(raison(e, { type: 'donner', perso: a.id, a: b.id, objet: 'chat-de-grange' }), /déjà un familier/);

  // À plusieurs, chacun ses personnages ; la réserve est commune.
  e.campagne.sieges.find((s) => s.numero === autre.siege).joueur = 'j2';
  assert.match(raison(e, { type: 'donner', perso: a.id, a: autre.id, objet, joueur: 'j1' }), /pas ton personnage/);
  e = faire(e, { type: 'ranger', perso: a.id, objet, joueur: 'j1' });
  e = faire(e, { type: 'prendre', perso: autre.id, objet, joueur: 'j2' });
  assert.ok(e.campagne.personnages.find((p) => p.id === autre.id).equipement.includes(objet));
});
