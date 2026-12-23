// Création des personnages (13 décembre) et fondation du camp par la première mission.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { donnees, jusquAuCombat } from './outils-combat.mjs';
import { creerPartie, appliquer } from '../src/core/etat.js';
import { actionDuClient } from '../src/net/garde.js';
import { cleDeFigure } from '../src/render/figures.js';
import { actionParDefaut } from '../src/core/apres-mission.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { etatBatiment, estFonde, nomDeLaVille } from '../src/core/ville.js';
import { migrer } from '../src/core/migration.js';
import { htmlApres } from '../src/ui/apres-mission.js';
import { htmlMonde } from '../src/ui/monde.js';
import { htmlSort } from '../src/ui/sort.js';

const MOI = { archetype: 'sergent', nom: '  Brune<b>haut  ', bonus: 'FOR', etoffe: 2, peau: 1, cheveux: 4, coupe: 'chauve', barbe: 'longue' };
const champions = (etat) => etat.campagne.personnages.filter((p) => p.role === 'champion');

test('un personnage créé garde tous ses choix, le sort tire le reste, et un choix impossible est ignoré', () => {
  const etat = creerPartie(donnees, { graine: 'creation', champions: [MOI, { archetype: 'licorne', nom: '<>', bonus: 'PV', etoffe: 99, barbe: 'toString' }] });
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
  // Personne ne choisit ses qualités ni ses défauts : les demander ne change rien au tirage.
  const demande = creerPartie(donnees, { graine: 'creation', champions: [{ ...MOI, qualite: 'hardi', defaut: 'cupide' }, 'hasard'] });
  assert.deepEqual(champions(demande)[0].traits, p.traits);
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
  for (const archetype of ['sergent', 'ogre']) {
    assert.deepEqual(champions(appliquer(etat, { ...recue, archetype }, donnees).etat)[1].traits, autre.traits, 'refaire son personnage ne relance pas ses qualités et ses défauts');
  }
  // Dès qu'il a bougé, c'est trop tard.
  const bouge = structuredClone(etat);
  bouge.combattants.find((u) => u.id === autre.id).tour.bouge = true;
  assert.match(appliquer(bouge, recue, donnees).evenements[0].raison, /déjà agi/);
});

test('les cartes du sort : tous les traits de chacun, mêlés, et rien d\'annoncé avant de les retourner', () => {
  const etat = creerPartie(donnees, { graine: 'cartes', champions: 6 });
  const html = htmlSort(donnees, champions(etat));
  const lignes = html.split('<li ').slice(1);
  assert.equal(lignes.length, 6);
  const ordres = lignes.map((ligne, i) => {
    const ids = [...ligne.matchAll(/data-trait="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual([...ids].sort(), [...champions(etat)[i].traits].sort());
    return ids.map((id) => donnees.traits.find((t) => t.id === id).genre[0]).join('');
  });
  assert.ok(new Set(ordres).size > 1, 'la place d\'une carte ne dit pas si c\'est une qualité');
  assert.equal(html.match(/aria-label="Carte face cachée"/g).length, 24);
  assert.match(html, /data-prologue="partir" disabled/);
});

/** Le premier combat, terminé d'office, puis l'après-mission menée jusqu'à l'étape voulue. */
const faire = (etat, action) => {
  const r = appliquer(etat, action, donnees);
  assert.notEqual(r.evenements[0]?.type, 'refus', `${action.type} : ${r.evenements[0]?.raison}`);
  return r.etat;
};
const finir = (etat, issue) => faire(faire(etat, { type: 'console', commande: issue }), { type: 'apres-mission' });
const jusquA = (etat, etape) => {
  let e = etat;
  while (e.apres.etape !== etape) e = faire(e, actionParDefaut(e));
  return e;
};

test('la première mission gagnée fonde le camp : nom, place et étendard, dont la ville et la carte se souviennent', () => {
  const depart = creerPartie(donnees, { graine: 'fondation', champions: 2 });
  assert.ok(depart.objectif && depart.mission.objectifSecondaire.id === 'etendard', 'une case marquée où planter l\'étendard');
  const ruines = finir(depart, 'victoire');
  assert.equal(nomDeLaVille(donnees, ruines.campagne), donnees.fondation.sansNom);
  assert.deepEqual([ruines.apres.etape, ruines.apres.evenements], ['fondation', []]);
  assert.equal(appliquer(ruines, { type: 'fonder', site: 'lune' }, donnees).evenements[0].type, 'refus');
  const recue = actionDuClient(ruines, { type: 'fonder', nom: ' Dorn<i>wacht ', site: 'ruines', couleur: 'nuit', embleme: 'constructor' }, 'j1');
  const e = faire(ruines, recue);
  const { ville, stock } = e.campagne;
  assert.deepEqual([ville.fondee, ville.nom, ville.site, ville.etendard], [true, 'Dorniwacht', 'ruines', { couleur: 'nuit', embleme: 'aigle' }]);
  assert.equal(stock.P - ruines.campagne.stock.P, donnees.fondation.sites.find((k) => k.id === 'ruines').gain.P);
  assert.equal(appliquer(e, recue, donnees).evenements[0].type, 'refus', 'on ne fonde qu\'une fois');
  const enVille = jusquA(e, 'ville');
  assert.ok(etatBatiment(donnees, enVille.campagne, 'cabane-de-chasseur').possible, 'un premier bâtiment se paie tout de suite');
  assert.ok(htmlApres(enVille, donnees).includes('Dorniwacht'));
  const carte = faire(enVille, { type: 'mission-suivante' });
  assert.equal(carte.campagne.offres.length, donnees.monde.paliers.liste.length);
  assert.ok(htmlMonde(carte, donnees).includes('Environs de Dorniwacht'));
});

test('perdue, la première mission se refait sur place et rien ne se bâtit ; une sauvegarde d\'avant garde son camp', () => {
  const perdue = jusquA(finir(creerPartie(donnees, { graine: 'defaite', champions: 2 }), 'repli'), 'ville');
  assert.equal(perdue.apres.fondation, false);
  assert.match(appliquer(perdue, { type: 'construire', batiment: 'cabane-de-chasseur' }, donnees).evenements[0].raison, /pas encore fondé/);
  const carte = faire(perdue, { type: 'mission-suivante' });
  assert.deepEqual(carte.campagne.offres.map((o) => [o.nom, o.distance]), [[donnees.missions['mission-1'].nom, 0]]);
  const combat = jusquAuCombat(carte, faire, actionParDefaut, jouerJusquALaFin);
  assert.deepEqual([combat.campagne.numero, combat.mission.fondation], [2, true]);
  assert.equal(finir(combat, 'victoire').apres.etape, 'fondation');
  // Avant le format 6, rien ne disait si le camp était fondé.
  const ancienne = (etat) => {
    const s = structuredClone(etat);
    s.campagne.format = 5;
    delete s.campagne.ville.fondee;
    delete s.mission.fondation;
    return migrer(s, donnees);
  };
  assert.equal(estFonde(ancienne(creerPartie(donnees, { graine: 'ancienne', champions: 2 })).campagne), false);
  const avancee = ancienne(carte);
  assert.deepEqual([estFonde(avancee.campagne), nomDeLaVille(donnees, avancee.campagne)], [true, donnees.carteDuMonde.ville.nom]);
});
