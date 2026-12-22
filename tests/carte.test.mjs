// Cartes de combat : génération, coûts de passage, hauteur, ligne de vue et couvert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Tirage, graine } from '../src/core/des.js';
import { cle, distance, ligne, toutesLesCases, versDecale, voisins } from '../src/core/hex.js';
import * as carte from '../src/core/carte.js';
import * as generation from '../src/core/generation.js';
import { preparerRegles, coteDeCarte } from '../src/core/mission.js';
import { donnees, cartePlate, pos } from './outils-combat.mjs';

const regles = preparerRegles(donnees);
const parametres = donnees.missions['mission-1'].carte;

test('une ligne droite passe par distance + 1 cases, extrémités comprises', () => {
  const a = pos(2, 3);
  const b = pos(11, 9);
  const cases = ligne(a, b);
  assert.equal(cases.length, distance(a, b) + 1);
  assert.deepEqual(cases[0], a);
  assert.deepEqual(cases.at(-1), b);
  for (let i = 1; i < cases.length; i++) assert.equal(distance(cases[i - 1], cases[i]), 1);
});

test('taille de la carte : 24 m à 2 ou 3, 32 m à 4, 40 m à 5 ou 6', () => {
  assert.deepEqual([2, 3, 4, 5, 6].map((n) => coteDeCarte(donnees.generationCartes, n)), [24, 24, 32, 40, 40]);
});

test('génération : même graine, même carte', () => {
  const a = generation.genererCarte(new Tirage(graine('x')), { cote: 32, ...parametres }, regles);
  const b = generation.genererCarte(new Tirage(graine('x')), { cote: 32, ...parametres }, regles);
  assert.deepEqual(a, b);
});

test('génération : au plus 30 % de cases bloquantes, un chemin entre les camps, des zones de départ dégagées, une tour avec échelle', () => {
  for (const cote of [24, 32, 40]) {
    for (let i = 0; i < 25; i++) {
      const { carte: c, bandes } = generation.genererCarte(new Tirage(graine(`carte-${cote}-${i}`)), { cote, ...parametres }, regles);
      const bloquantes = c.types.filter((t) => regles.cases[t].cout == null).length;
      assert.ok(bloquantes <= 0.3 * cote * cote, `${bloquantes} cases bloquantes sur ${cote * cote}`);
      assert.ok(generation.relie(c, regles, bandes), `graine carte-${cote}-${i} : camps séparés`);
      assert.equal(bandes.joueurs[0] - bandes.ennemis[1], regles.deploiement.distanceEntreCamps);
      for (const l of [...bandes.ennemis, ...bandes.joueurs]) {
        for (let col = 0; col < cote; col++) assert.equal(c.types[l * cote + col], 'sol', `zone de départ encombrée (${col}, ${l})`);
      }
      assert.equal(c.h.filter((h) => h === regles.etage).length, 7, 'une tour de 7 cases à un étage');
      assert.equal(Object.keys(c.acces).length, 1, 'une échelle');
    }
  }
});

test('déploiement : sur la ligne de front, une case sur deux, sur des cases praticables', () => {
  const c = cartePlate(24, 24);
  const places = generation.positionsDeploiement(c, regles, [20, 21], 4);
  assert.equal(places.length, 4);
  for (const p of places) assert.equal(versDecale(p.q, p.r).ligne, 20);
  const colonnes = places.map((p) => versDecale(p.q, p.r).colonne).sort((a, b) => a - b);
  for (let i = 1; i < colonnes.length; i++) assert.equal(colonnes[i] - colonnes[i - 1], 2);
});

test('passages : muret et ruine coûtent 2 m, mur et rocher bloquent', () => {
  const c = cartePlate(10, 10, { '5,5': { type: 'muret' }, '6,5': { type: 'mur' }, '4,5': { type: 'ruine' }, '5,6': { type: 'rocher' } });
  const depart = pos(5, 4);
  assert.equal(carte.pas(c, regles, depart, pos(5, 5)).cout, 2);
  assert.equal(carte.pas(c, regles, pos(5, 5), pos(4, 5)).cout, 2);
  assert.equal(carte.pas(c, regles, pos(5, 5), pos(6, 5)), null);
  assert.equal(carte.pas(c, regles, pos(5, 5), pos(5, 6)), null);
  assert.equal(carte.pas(c, regles, depart, pos(-1, 4)), null, 'hors de la carte');
});

test('hauteur : on monte par l\'échelle sans test, en escaladant avec un test, et l\'on saute pour descendre', () => {
  const c = cartePlate(10, 10, { '5,5': { h: 3 }, '6,5': { h: 3, echelle: true }, '7,5': { h: 3 } });
  const sol = pos(4, 5);
  const escalade = carte.pas(c, regles, sol, pos(5, 5));
  assert.deepEqual([escalade.cout, escalade.test], [3, 'escalade']);
  const echelle = carte.pas(c, regles, pos(6, 4), pos(6, 5));
  assert.deepEqual([echelle.cout, echelle.test], [3, null]);
  const saut = carte.pas(c, regles, pos(5, 5), sol);
  assert.deepEqual([saut.cout, saut.test, saut.hauteur], [1, 'saut', -3]);
  assert.equal(carte.pas(c, regles, pos(5, 5), pos(6, 5)).cout, 1, 'au même niveau');
});

test('chemins : budget respecté, cases occupées évitées, préférence pour le chemin sans test', () => {
  const c = cartePlate(12, 12);
  const depart = pos(6, 6);
  const res = carte.chemins(c, regles, depart, 4, { bloquees: new Set([cle(pos(7, 6).q, pos(7, 6).r)]) });
  for (const n of res.values()) assert.ok(n.cout <= 4 && distance(depart, n) <= 4);
  assert.ok(!res.has(cle(pos(7, 6).q, pos(7, 6).r)));
  assert.equal(res.get(cle(pos(8, 6).q, pos(8, 6).r)).cout, 3, 'on contourne la case occupée');
  // Une plateforme : l'échelle (3 m, sans test) contre l'escalade (3 m, avec test).
  const p = cartePlate(10, 10, { '5,5': { h: 3 }, '5,4': { h: 3, echelle: true } });
  const vers = carte.chemins(p, regles, pos(5, 3), 10);
  assert.equal(vers.get(cle(pos(5, 5).q, pos(5, 5).r)).tests, 0);
});

test('ligne de vue : un mur la coupe, un muret non ; on voit par-dessus depuis un étage', () => {
  const ouvert = cartePlate(16, 16, { '8,8': { type: 'muret' } });
  const ferme = cartePlate(16, 16, { '8,8': { type: 'mur' } });
  const a = pos(4, 8);
  const b = pos(12, 8);
  assert.ok(carte.voit(ouvert, regles, a, b));
  assert.ok(!carte.voit(ferme, regles, a, b));
  // Une plateforme de 3 m entre deux personnages au sol cache l'un de l'autre.
  const tour = cartePlate(16, 16, { '8,8': { h: 3 } });
  assert.ok(!carte.voit(tour, regles, a, b));
  // Debout sur la plateforme, on voit les deux.
  assert.ok(carte.voit(tour, regles, pos(8, 8), a));
});

test('couvert : sur une case de ruine, ou derrière un obstacle collé à la cible', () => {
  const c = cartePlate(16, 16, { '11,8': { type: 'muret' }, '4,2': { type: 'ruine' } });
  assert.ok(carte.aCouvert(c, regles, pos(4, 8), pos(12, 8)));
  assert.ok(!carte.aCouvert(c, regles, pos(4, 8), pos(9, 8)));
  assert.ok(carte.aCouvert(c, regles, pos(10, 2), pos(4, 2)));
});

test('mini-villes : chaque quartier a ses bâtisses, ses hauteurs, et chaque case où l\'on tient se rejoint', () => {
  const liste = donnees.generationCartes.quartiers.liste;
  const genres = new Set();
  for (const quartier of liste) for (let i = 0; i < 4; i++) {
    const nom = `${quartier.id}-${i}`;
    const { carte: c, bandes } = generation.genererCarte(new Tirage(graine(nom)), { cote: 32, ...quartier.carte }, regles);
    assert.ok(generation.relie(c, regles, bandes), `${nom} : camps séparés`);
    assert.ok(c.batis.length >= 4, `${nom} : ${c.batis.length} bâtisses`);
    for (const b of c.batis) genres.add(b.genre);
    assert.ok(Math.max(...c.h) >= 2, `${nom} : tout est au ras du sol`);
    for (const t of c.types) assert.ok(regles.cases[t], `${nom} : type de case inconnu « ${t} »`);
    const praticable = (k) => regles.cases[carte.typeCase(c, k.q, k.r)]?.cout != null;
    for (const k of toutesLesCases(c)) if (carte.hauteurCase(c, k.q, k.r) >= 2 && praticable(k)) {
      assert.ok(voisins(k.q, k.r).some((v) => praticable(v) && carte.seTouchent(c, regles, v, k)), `${nom} : personne ne peut frapper celui qui se tient en ${k.q},${k.r}`);
    }
  }
  assert.ok(liste.length >= 10, 'dix quartiers au moins');
  assert.ok(genres.size >= 14, `seulement ${genres.size} sortes de bâtisses : ${[...genres].join(', ')}`);
});

test('lieux en défense : la rivière traverse toute la carte avec son pont, le col reste ouvert, les maisons promises sont là', () => {
  const lieux = donnees.generationCartes.lieux;
  const { maisons: _m, rue, enceinte, murailles, ...ville } = lieux.ville;
  const essais = { pont: lieux.pont, 'bac-sur-la-riviere': lieux['bac-sur-la-riviere'], 'col-de-montagne': lieux['col-de-montagne'], cimetiere: lieux.cimetiere, ville: { ...ville, tour: true, elements: [{ rue }, { enceinte }] }, murailles: { ...ville, elements: [{ rue }, { enceinte: murailles }] } };
  for (const [id, reglages] of Object.entries(essais)) for (const [largeur, hauteur] of [[20, 23], [30, 30], [43, 50]]) for (let i = 0; i < 15; i++) {
    const nom = `${id}-${largeur}x${hauteur}-${i}`;
    const { carte: c } = generation.genererCarte(new Tirage(graine(nom)), { ...reglages, largeur, hauteur, deploiement: 'defense' }, regles);
    if (reglages.elements.some((e) => e.riviere)) {
      for (let col = 0; col < largeur; col++) assert.ok(c.types.some((t, k) => k % largeur === col && ['eau-profonde', 'pont'].includes(t)), `${nom} : rivière coupée à la colonne ${col}`);
      assert.ok(c.types.includes('pont'), `${nom} : pas de pont`);
    }
    if (reglages.batiments[0] > 0) assert.ok(c.types.includes('ruine'), `${nom} : aucune maison`);
    if (id === 'col-de-montagne') assert.ok(c.types.filter((t) => regles.cases[t].cout == null).length < 0.5 * largeur * hauteur, `${nom} : col bouché`);
  }
});

test('hauteurs : vignoble en trois paliers, aqueduc à 6 m, tour à 9 m ; tout se rejoint sans test, par montées de 2 m au plus', () => {
  const sommets = { 'vignoble-en-terrasses': 3, 'aqueduc-en-ruine': 6, 'tour-en-ruine': 9 };
  for (const [id, sommet] of Object.entries(sommets)) for (const deploiement of ['face', 'defense']) for (const [largeur, hauteur] of [[20, 23], [30, 30], [43, 50]]) for (let i = 0; i < 8; i++) {
    const nom = `${id}-${deploiement}-${largeur}x${hauteur}-${i}`;
    const { carte: c, bandes } = generation.genererCarte(new Tirage(graine(nom)), { ...donnees.generationCartes.lieux[id], largeur, hauteur, deploiement }, regles);
    assert.equal(Math.max(...c.h), sommet, `${nom} : sommet`);
    const depart = pos(Math.floor(largeur / 2), bandes.joueurs[0]);
    const vues = new Set([cle(depart.q, depart.r)]);
    for (const file = [depart]; file.length;) {
      const k = file.pop();
      for (const v of voisins(k.q, k.r)) {
        const p = carte.pas(c, regles, k, v);
        if (!p || p.test || Math.abs(p.hauteur) > 2 || vues.has(cle(v.q, v.r))) continue;
        vues.add(cle(v.q, v.r));
        file.push(v);
      }
    }
    for (const k of toutesLesCases(c)) {
      if (carte.hauteurCase(c, k.q, k.r) === 0 || regles.cases[carte.typeCase(c, k.q, k.r)].cout == null) continue;
      assert.ok(vues.has(cle(k.q, k.r)), `${nom} : case haute hors d'atteinte en ${k.q},${k.r}`);
    }
  }
});
