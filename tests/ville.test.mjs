// Ville et garnison (étape 10) : la validation (la ville gagne un niveau), puis la promotion d'un
// suivant et le prix des recrues en vivres. 5 tests au plus par étape (décision du 7 décembre).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerPartie } from '../src/core/etat.js';
import { actionParDefaut } from '../src/core/apres-mission.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { htmlVille } from '../src/ui/ville.js';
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
  let bois, champion, recrue;
  // Un premier voyage peut mal tourner : on prend un essai où la recrue arrive au combat de la mission.
  const e = essaiQui('ville', (graine) => {
    let k = structuredClone(jusquALaVille(jouerJusquALaFin(creerPartie(donnees, { graine, champions: 2, suivants: 1 })).etat));
    Object.assign(k.campagne.stock, { B: 2000, P: 1000, V: 1000 });
    assert.equal(k.campagne.ville.niveau, 'camp');
    assert.equal(appliquer(k, { type: 'construire', batiment: 'ferme' }, donnees).evenements[0].type, 'refus', 'la Ferme attend le hameau');
    for (const id of ['bucheron', 'cabane-de-chasseur', 'puits']) k = faire(k, { type: 'construire', batiment: id });
    assert.equal(k.campagne.stock.B, 2000 - 400 - 300);
    assert.equal(k.campagne.ville.niveau, 'hameau', 'construits tout de suite');
    bois = k.campagne.stock.B;
    // Une recrue proposée rejoint un champion qui n'a qu'un suivant.
    champion = k.campagne.personnages.find((p) => p.role === 'champion' && p.etat === 'actif');
    recrue = k.campagne.garnison[0];
    if (!champion || !recrue) return null;
    k = faire(k, { type: 'recruter', recrue: recrue.id, champion: champion.id });
    return jusquAuCombat(faire(k, { type: 'mission-suivante' }), faire, actionParDefaut, jouerJusquALaFin);
  }, (k) => k?.combattants.some((u) => u.id === recrue.id && u.champion === champion.id));
  const retour = faire(jouerJusquALaFin(e).etat, { type: 'apres-mission' });
  const v = retour.campagne.ville;
  assert.deepEqual(Object.keys(v.batiments).sort(), ['bucheron', 'cabane-de-chasseur', 'puits']);
  // Un événement a pu endommager un bâtiment au retour : il ne compte alors plus pour le niveau.
  assert.equal(v.niveau, Object.keys(v.endommages ?? {}).length ? 'camp' : 'hameau');
  assert.ok(retour.campagne.stock.B >= bois + 200, 'le Bûcheron a produit au retour');
});

test('champion mort : un suivant est promu avec les capacités de sa classe ; une recrue se paie en vivres', () => {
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

test('vue de la ville : chaque rang et chaque saison se dessinent, la colline se bâtit, les trophées pendent au rempart', () => {
  const e = jusquALaVille(jouerJusquALaFin(creerPartie(donnees, { graine: 'vue', champions: 2, suivants: 1 })).etat);
  const { rythme, niveaux } = donnees.economie;
  const tailles = niveaux.map((n, rang) => {
    const k = structuredClone(e);
    k.campagne.ville.niveau = n.id;
    k.campagne.numero = 1 + (rang % 4) * rythme.missionsParSaison;
    k.campagne.trophees = Object.keys(donnees.monstres.liste).slice(0, rang).map((monstre) => ({ monstre, nom: 'Lothar', mission: 3, lieu: 'les bois' }));
    const svg = htmlVille(k, donnees);
    assert.doesNotMatch(svg, /NaN|undefined|null/, `rang ${rang}`);
    assert.equal(svg.split('class="trophee"').length - 1, rang);
    return svg.length;
  });
  for (let i = 1; i < tailles.length; i++) assert.ok(tailles[i] > tailles[i - 1], `le rang ${i} n'ajoute rien à la vue`);
});
