// Monstres des traques (12 décembre) : les quatorze fiches se tiennent, un coup annoncé tombe sur les
// cases marquées un tour plus tard et pas ailleurs, une partie se brise et emporte son coup, l'entrave
// fait rater.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { donnees, cartePlate, combatDEssai, unite, pos, trouver } from './outils-combat.mjs';
import { atoutsDesCodes } from '../src/core/atouts.js';
import { Tirage } from '../src/core/des.js';
import { bandeDe, etatDuMonstre, reglesDesMonstres, annoncerCoup, frapperAnnonce, suivreMonstres, monstrePour } from '../src/core/monstres.js';
import { CARACTERISTIQUES } from '../src/core/donnees.js';

const ligne = (id) => donnees.ennemis.find((e) => e.id === id);
const monstre = (id, c, l, pv = ligne(id).PV) => unite('ennemis', id, c, l, { profil: { PV: pv }, pv, atouts: atoutsDesCodes(ligne(id).codes).atouts, monstre: etatDuMonstre(donnees, id, pv, 'novice') });
const combat = (unites, carte = cartePlate()) => {
  const s = combatDEssai(unites, { carte });
  s.regles = { ...s.regles, monstres: reglesDesMonstres(donnees) };
  s.terrain = { ...s.terrain, menaces: [] };
  return s;
};
const contexte = (s, graine = 3) => ({ s, t: new Tirage(graine), ev: [], d: donnees });

test('monstres : quatorze fiches complètes, chez elles dans des lieux connus, et une traque neuve à chaque fois', () => {
  const liste = Object.entries(donnees.monstres.liste);
  assert.ok(liste.length >= 14);
  const formes = { cercle: ['rayon'], cible: ['rayon', 'portee'], cone: ['portee'], ligne: ['portee'], bond: ['rayon', 'portee'], appel: ['rayon', 'appelle', 'nombre', 'maximum'] };
  for (const [id, m] of liste) {
    assert.ok(ligne(id), `${id} : pas de profil dans ennemis.tsv`);
    for (const l of m.lieux) assert.ok(donnees.generationCartes.lieux[l], `${id} : lieu ${l}`);
    for (const p of m.paliers) assert.ok(donnees.monde.paliers.liste.some((k) => k.id === p), `${id} : palier ${p}`);
    for (const e of bandeDe(donnees, id).types) assert.ok(ligne(e.id), `${id} : escorte ${e.id}`);
    for (const c of m.coups) {
      for (const champ of ['nom', 'signe', 'chaque', ...formes[c.forme]]) assert.ok(c[champ] != null, `${id}, ${c.id} : ${champ} manque`);
      if (c.appelle) assert.ok(reglesDesMonstres(donnees).appelables[c.appelle], `${id} appelle ${c.appelle}`);
    }
    assert.deepEqual(m.parties.map((p) => p.a), m.parties.map((p) => p.a).toSorted((a, b) => b - a), `${id} : parties dans le désordre`);
    for (const p of m.parties) {
      if (p.coup) assert.ok(m.coups.some((c) => c.id === p.coup), `${id} : partie sans coup ${p.coup}`);
      for (const k of Object.keys(p.mods ?? {})) assert.ok(CARACTERISTIQUES.includes(k), `${id} : ${k}`);
    }
  }
  // Déjà abattu ou déjà proposé, un monstre laisse la place aux autres.
  const novices = liste.filter(([, m]) => m.paliers.includes('novice')).map(([id]) => id);
  const c = { offres: [{ ennemis: { bande: novices[0] } }], trophees: novices.slice(2).map((id) => ({ monstre: id })) };
  for (let g = 1; g < 20; g++) assert.equal(monstrePour(new Tirage(g), donnees, c, { type: 'marais' }, 'novice'), novices[1]);
});

test('monstres : le coup annoncé tombe sur qui reste dans les cases, pas sur qui en sort', () => {
  const s = combat([unite('joueurs', 'spadassin', 5, 5), unite('joueurs', 'spadassin', 6, 5), monstre('troll-des-gravats', 5, 7, 12)]);
  const x = contexte(s);
  annoncerCoup(x, trouver(s, 'e1'));
  const menace = s.terrain.menaces[0];
  assert.ok(menace, 'aucun coup annoncé');
  assert.equal(x.ev[0].type, 'menace');
  const dedans = (u) => menace.cases.some((c) => c.q === u.q && c.r === u.r);
  const restes = s.combattants.filter((u) => u.camp === 'joueurs' && dedans(u));
  assert.ok(restes.length);
  // L'un s'écarte, l'autre reste s'il était visé aussi.
  Object.assign(restes[0], pos(20, 20));
  x.ev.length = 0;
  frapperAnnonce(x, trouver(s, 'e1'));
  const coup = x.ev.find((e) => e.type === 'coup-monstre');
  assert.deepEqual(coup.touches, restes.slice(1).map((u) => u.id));
  assert.equal(s.terrain.menaces.length, 0);
});

test('monstres : une partie se brise au bon seuil, paie et emporte son coup ; l\'entrave fait rater', () => {
  const s = combat([unite('joueurs', 'spadassin', 5, 5), monstre('hydre-des-marais', 5, 7, 12)]);
  const x = contexte(s);
  const u = trouver(s, 'e1');
  const att = u.profil.ATT;
  s.terrain.menaces = [{ par: 'e1', coup: 'crachat', cases: [pos(5, 5)], centre: pos(5, 5) }];
  u.pv = 6; // la moitié : deux têtes tombent, la deuxième emporte le crachat
  suivreMonstres(x);
  assert.equal(u.monstre.brisees, 2);
  assert.equal(u.profil.ATT, att - 2);
  assert.equal(s.butin, 2 * donnees.monstres.ecusParPartie);
  assert.deepEqual(x.ev.map((e) => e.type), ['partie-brisee', 'partie-brisee', 'menace-levee']);
  s.terrain.menaces = [{ par: 'e1', coup: 'fauchage', cases: [pos(5, 5)], centre: pos(5, 5) }];
  u.effets.push({ type: 'entrave', source: 'grappin', fin: { camp: 'ennemis', round: 2 } });
  suivreMonstres(x);
  assert.equal(x.ev.at(-1).raison, 'entrave');
});
