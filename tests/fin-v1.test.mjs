// Fin de la V1 (9 décembre) : cartes variées, objectifs de mission, duel, effets des bâtiments.
// Deux essais automatiques pour cette étape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Tirage, graine } from '../src/core/des.js';
import { normaliserTypes } from '../src/core/carte.js';
import { genererCarte, relie } from '../src/core/generation.js';
import { creerMission } from '../src/core/mission.js';
import { creerPartie } from '../src/core/etat.js';
import { suivreObjectifs, issueObjectifAuDernierRound } from '../src/core/objectifs.js';
import { troquer, benir, prixEnVille, familiersEnVente, marchandise } from '../src/core/ville.js';
import { donnees } from './outils-combat.mjs';

const regles = { cases: normaliserTypes(donnees.generationCartes.cases), deploiement: donnees.generationCartes.deploiement, etage: donnees.generationCartes.etage };
const compte = (carte, type) => carte.types.filter((k) => k === type).length;

test('cartes variées : tailles, rivière et ponts, forêt, enceinte, défense par deux bords, toujours reliées', () => {
  const lieux = donnees.generationCartes.lieux;
  const tailles = new Set();
  const cartes = {};
  for (const id of ['pont', 'lisiere-de-foret', 'col-de-montagne', 'camp-de-brigands', 'marais', 'ville']) {
    const t = new Tirage(graine(`carte-${id}`));
    const largeur = t.entre(22, 34);
    const hauteur = t.entre(24, 32);
    const { nom, element, ...params } = lieux[id];
    const r = genererCarte(t, { ...params, largeur, hauteur }, regles);
    cartes[id] = r;
    tailles.add(`${r.carte.largeur}x${r.carte.hauteur}`);
    for (const cible of [r.bandes.ennemis, r.bandes.ennemis2].filter(Boolean)) assert.ok(relie(r.carte, regles, { joueurs: r.bandes.joueurs, ennemis: cible }), `${id} : un chemin relie les camps`);
  }
  assert.ok(tailles.size >= 4, 'des tailles différentes');
  assert.ok(compte(cartes.pont.carte, 'pont') > 0 && compte(cartes.pont.carte, 'eau-profonde') > 0, 'une rivière et son pont');
  assert.ok(compte(cartes['lisiere-de-foret'].carte, 'arbre') > 0.15 * cartes['lisiere-de-foret'].carte.types.length, 'une forêt');
  assert.ok(compte(cartes['camp-de-brigands'].carte, 'palissade') > 10, 'une enceinte de palissade');
  assert.ok(compte(cartes.marais.carte, 'eau') > 20, 'des flaques');
  assert.ok(cartes.ville.bandes.ennemis2, 'en défense, l\'ennemi arrive par deux bords');
});

test('objectifs de mission, duel et effets des bâtiments', () => {
  const partie = creerPartie(donnees, { graine: 'objectifs', champions: 2, suivants: 1 });
  const c = partie.campagne;
  const type = (id) => donnees.monde.types[id];
  const mission = (typeId, lieu, extra = {}) => creerMission(donnees, {
    campagne: c, graine: `o-${typeId}`,
    definition: { id: `essai-${typeId}`, nom: 'Essai', lieu: 'ici', objectif: type(typeId).objectif, typeId, effectifConseille: 4,
      ennemis: { bande: type(typeId).bande, budget: 200, reference: 8, valeurChampion: 1.5, valeurSuivant: 1 },
      carte: { ...donnees.generationCartes.lieux[lieu], deploiement: typeId === 'defense' ? 'defense' : 'face' },
      but: { ...type(typeId).but, texte: type(typeId).objectif }, recompense: { ecus: 20, butinParEnnemi: 'D6', ressources: { B: 300 } }, ...extra },
  });
  // Récupération : des caisses ; un allié à côté en prend une et perd 1 m.
  const rec = mission('recuperation', 'village-pille');
  assert.ok(rec.objets.length >= 2 && rec.objets.every((k) => k.genre === 'caisse'));
  const allie = rec.combattants.find((u) => u.camp === 'joueurs');
  const mv = allie.profil.MV;
  Object.assign(allie, { q: rec.objets[0].q + 1, r: rec.objets[0].r });
  suivreObjectifs(rec, []);
  assert.equal(rec.objets[0].etat, 'porte');
  assert.equal(allie.profil.MV, mv - donnees.monde.types.recuperation.but.malusMV);
  // Chasse : la bête marquée fuit, blessée ; abattue, la mission est gagnée.
  const chasse = mission('chasse', 'lisiere-de-foret');
  const bete = chasse.combattants.find((u) => u.proie);
  bete.pv -= 1;
  if (bete.pv > 0) {
    suivreObjectifs(chasse, []);
    assert.ok(bete.fuite);
  }
  bete.etat = 'hors-de-combat';
  assert.equal(suivreObjectifs(chasse, [])?.raison, 'proie-abattue');
  // Défense : le lieu tient au dernier round.
  const def = mission('defense', 'ville');
  assert.equal(issueObjectifAuDernierRound(def)?.raison, 'lieu-tenu');
  // Duel : le personnage choisi, seul, contre le meneur de la bande.
  const lui = c.personnages.find((p) => p.role === 'champion');
  const duel = creerMission(donnees, { campagne: c, graine: 'duel', seulement: [lui.id], definition: { ...donnees.missions['mission-1'], id: 'duel', duel: true, petit: true, carte: { largeur: 13, hauteur: 13, distance: 6 } } });
  assert.deepEqual(duel.combattants.map((u) => u.camp), ['joueurs', 'ennemis']);
  assert.equal(duel.carte.largeur, 13);
  // Bâtiments : troc du Marché, bénédiction de la Chapelle, remise de la Tannerie, chien de la Cabane.
  const v = structuredClone(c);
  v.ville.batiments = { marche: 1, chapelle: 1, tannerie: 2, 'cabane-de-chasseur': 2 };
  v.stock = { B: 500, P: 0, F: 0, V: 0, R: 0 };
  assert.equal(troquer(donnees, v, 'B', 'V'), null);
  assert.deepEqual([v.stock.B, v.stock.V], [300, 100]);
  v.bourses[lui.siege] = 20;
  assert.equal(benir(donnees, v, lui.id), null);
  assert.ok(v.personnages.find((p) => p.id === lui.id).temporaires.some((k) => k.benediction));
  assert.ok(prixEnVille(donnees, v, marchandise(donnees, 'armure-legere')) < marchandise(donnees, 'armure-legere').prix);
  assert.equal(familiersEnVente(donnees, v)[0]?.id, 'chien-de-chasse');
});
