// Ville et garnison (étape 10) : la validation (la ville gagne un niveau), puis la promotion d'un
// suivant et le prix des recrues en vivres. 5 tests au plus par étape (décision du 7 décembre).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerPartie } from '../src/core/etat.js';
import { actionParDefaut } from '../src/core/apres-mission.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { htmlVille } from '../src/ui/ville.js';
import { batimentsV1 } from '../src/core/ville.js';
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

test('vue de la ville : chaque rang et chaque saison se composent, en trois étapes, les trophées pendent au rempart', () => {
  const e = jusquALaVille(jouerJusquALaFin(creerPartie(donnees, { graine: 'vue', champions: 2, suivants: 1 })).etat);
  const { rythme, niveaux } = donnees.economie;
  const etapes = niveaux.map((n, rang) => {
    const k = structuredClone(e);
    k.campagne.ville.niveau = n.id;
    k.campagne.numero = 1 + (rang % 4) * rythme.missionsParSaison;
    k.campagne.trophees = Object.keys(donnees.monstres.liste).slice(0, rang).map((monstre) => ({ monstre, nom: 'Lothar', mission: 3, lieu: 'les bois' }));
    const html = htmlVille(k, donnees);
    assert.doesNotMatch(html, /NaN|undefined|null/, `rang ${rang}`);
    assert.equal(html.split('class="trophee"').length - 1, rang);
    // Chaque zone garde son accroche : c'est elle que l'écran écoute pour ouvrir un panneau.
    for (const zone of ['Fermes', 'Chantiers', 'Artisans', 'Militaire', 'Garnison', 'Marché', 'Sanctuaire', 'Conseil', 'Remparts', 'Chronique', 'Cimetière']) assert.match(html, new RegExp(`class="etiquette" data-quartier="${zone}"`), `${zone} au rang ${rang}`);
    return Number(html.match(/vue-ville etape-(\d)/)[1]);
  });
  assert.deepEqual(etapes, [0, 1, 1, 2, 2, 2], 'le camp, puis le village (hameau, village), puis la ville (bourg, ville, cité)');
});

test('plan de la ville : chaque bâtiment a sa parcelle dans son quartier, les défenses sont au fond, les passants ne se ressemblent pas', async () => {
  const { composerVille } = await import('../src/render/ville/scene.js');
  const { PARCELLES, ETAPES } = await import('../src/render/ville/plan.js');
  const { ENCEINTE } = await import('../src/render/ville/enceinte.js');
  const { aSonDessin } = await import('../src/render/ville/batisses.js');
  const enceinte = new Set(['palissade', 'murailles', 'tour-de-guet']);
  const v1 = batimentsV1(donnees);
  for (const b of v1) {
    assert.ok(enceinte.has(b.id) || PARCELLES[b.id], `${b.nom} n'a pas de parcelle (src/render/ville/plan.js)`);
    assert.ok(enceinte.has(b.id) || aSonDessin(b.id), `${b.nom} n'a pas de dessin (src/render/ville/batisses.js)`);
  }
  // Deux bâtiments d'un même quartier sont voisins ; l'enceinte passe derrière tout le monde.
  const zones = {};
  for (const b of v1) (zones[b.quartier] ??= { titre: b.quartier, lignes: [], batiments: [] }).batiments.push({ id: b.id, nom: b.nom, classe: 'debout', niveau: 1, bulle: b.nom });
  for (const [rang, murs] of [[0, 'rien'], [2, 'bois'], [4, 'pierre']]) {
    const scene = composerVille({ rang, murs, zones, tombes: [], trophees: [] });
    const murailles = scene.choses.filter((c) => Object.values(ENCEINTE).includes(c.objet) && c.objet !== ENCEINTE.tourDeGuet);
    const batis = scene.reperes.parcelles.filter((p) => p.id && !enceinte.has(p.id));
    assert.ok(batis.length >= 8, `rang ${rang} : ${batis.length} bâtiments montrés`);
    if (murs !== 'rien') assert.ok(murailles.length >= 3, `rang ${rang} : l'enceinte manque`);
    for (const m of murailles) for (const p of batis) assert.ok(m.y < p.y1, `rang ${rang} : ${p.id} est derrière l'enceinte`);
    for (const p of batis) assert.ok(p.y1 > ETAPES[scene.etape].mur, `${p.id} est hors les murs`);
    const passants = new Set(scene.choses.filter((c) => c.personnage?.habitant).map((c) => `${c.personnage.habitant}.${c.personnage.variation}`));
    assert.ok(passants.size >= [10, 18, 24][scene.etape], `rang ${rang} : ${passants.size} allures de passants`);
  }
});
