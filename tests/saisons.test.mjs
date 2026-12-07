// Saisons, événements de ville et chronique (étape 11 bis) : un seul essai automatique.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerPartie } from '../src/core/etat.js';
import { actionParDefaut } from '../src/core/apres-mission.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { Tirage, graine } from '../src/core/des.js';
import { retourEnVille, endommager, reparer, productionParBatiment, niveauDe } from '../src/core/ville.js';
import { saisonDe } from '../src/core/saisons.js';
import { donnees, jusquAuCombat } from './outils-combat.mjs';

const faire = (etat, action) => {
  const r = appliquer(etat, action, donnees);
  assert.notEqual(r.evenements[0]?.type, 'refus', `${JSON.stringify(action)} : ${r.evenements[0]?.raison}`);
  return r.etat;
};

test('une saison de 3 missions : événements au retour, grand événement, chronique ; hiver, dégâts et réparation', () => {
  // Trois missions de suite, jusqu'à la ville de la troisième.
  let e = creerPartie(donnees, { graine: 'saison-1', champions: 2, suivants: 1 });
  const retours = [];
  for (let n = 1; n <= 3; n++) {
    if (n > 1) e = jusquAuCombat(faire(e, { type: 'mission-suivante' }), faire, actionParDefaut, jouerJusquALaFin);
    e = faire(jouerJusquALaFin(e).etat, { type: 'apres-mission' });
    retours.push(e.apres);
    while (e.apres.etape !== 'ville') e = faire(e, actionParDefaut(e));
  }
  assert.ok(retours[2].evenements[0]?.grand, 'le retour de la 3e mission porte le grand événement');
  assert.ok(!retours[0].evenements.some((k) => k.grand) && !retours[1].evenements.some((k) => k.grand));
  assert.equal(retours[2].saison?.debut, 'Été, an 1');
  assert.equal(saisonDe(donnees, e.campagne.numero + 1).id, 'ete');
  assert.ok(e.apres.choix.every((k) => k.resolu != null), 'les choix des événements sont faits au partage');
  const printemps = e.campagne.chronique.saisons.find((k) => k.titre === 'Printemps, an 1');
  assert.ok(printemps.lignes.filter((l) => l.startsWith('Mission')).length === 3, 'la chronique garde les 3 missions');
  assert.ok(printemps.lignes.some((l) => l.startsWith('Grand événement')));

  // L'hiver brûle 300 Bois par mission ; à 0, le froid entre en ville.
  const c = structuredClone(e.campagne);
  c.numero = 10;
  c.stock.B = 200;
  assert.equal(saisonDe(donnees, 10).id, 'hiver');
  const hiver = retourEnVille(donnees, c);
  assert.equal(hiver.brule, 300);
  assert.ok(hiver.froid && c.stock.B === 0);

  // Un bâtiment endommagé ne produit plus et ne compte plus pour le niveau ; la réparation coûte moitié prix.
  const t = new Tirage(graine('degats'));
  c.ville.batiments = { bucheron: 1, carriere: 1, puits: 1 };
  c.ville.niveau = niveauDe(donnees, c.ville);
  assert.equal(c.ville.niveau, 'hameau');
  c.stock = { B: 1000, P: 0, F: 0, V: 0, R: 0 };
  assert.equal(endommager(t, donnees, c, 'bucheron'), 'Bûcheron');
  assert.ok(!productionParBatiment(donnees, c, 11).some((b) => b.id === 'bucheron'));
  assert.equal(c.ville.niveau, 'camp');
  assert.equal(reparer(donnees, c, 'bucheron'), null);
  assert.equal(c.stock.B, 800);
  assert.equal(c.ville.niveau, 'hameau');
});
