// Après-mission et campagne (étape 9) : cinq essais au plus, tous types confondus (décision du
// 7 décembre, 17 h 41). La couverture complète viendra avec la grosse session de test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerPartie, exporter, importer } from '../src/core/etat.js';
import * as Q from '../src/core/requetes.js';
import { pisteDe } from '../src/core/campagne.js';
import { actionParDefaut } from '../src/core/apres-mission.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { donnees, jusquAuCombat, essaiQui } from './outils-combat.mjs';

const entrer = (etat) => appliquer(etat, { type: 'apres-mission' }, donnees);
const faire = (etat, action) => {
  const r = appliquer(etat, action, donnees);
  assert.notEqual(r.evenements[0]?.type, 'refus', `${JSON.stringify(action)} : ${r.evenements[0]?.raison}`);
  return r.etat;
};

/** Joue l'après-mission en entier avec les choix par défaut ; s'arrête avant la mission suivante. */
function apresParDefaut(etat) {
  let e = entrer(etat).etat;
  for (let i = 0; i < 200; i++) {
    const a = actionParDefaut(e);
    if (a.type === 'mission-suivante') break;
    e = faire(e, a);
  }
  return e;
}

/** Un combat fini, joué par l'IA des deux camps. */
const finie = (graine) => jouerJusquALaFin(creerPartie(donnees, { graine, champions: 3, suivants: 1 })).etat;

test('tables de l\'après-mission : chaque D66, chaque 2D6, chaque série de dés a son résultat', () => {
  for (let a = 1; a <= 6; a++) {
    for (let b = 1; b <= 6; b++) {
      const v = a * 10 + b;
      assert.equal(donnees.blessuresGraves.table.filter((l) => v >= l.de[0] && v <= l.de[1]).length, 1, `D66 ${v}`);
    }
  }
  for (let v = 2; v <= 12; v++) {
    assert.equal(donnees.apresMission.progression.filter((l) => v >= l.de[0] && v <= l.de[1]).length, 1, `progression ${v}`);
    assert.equal(donnees.exploration.recompenses.table.filter((l) => v >= l.de[0] && v <= l.de[1]).length, 1, `récompense ${v}`);
  }
  for (let n = 2; n <= 6; n++) for (let v = 1; v <= 6; v++) assert.ok(donnees.exploration.lieux.some((l) => l.des === n && l.valeur === v), `${n} dés de ${v}`);
  const familles = new Set(donnees.competences.map((k) => k.famille));
  for (const a of donnees.archetypes) for (const f of a.familles.split(',').map((x) => x.trim())) assert.ok(familles.has(f), `${a.id} : famille ${f}`);
});

test('expérience : un jet à chaque palier, une capacité sur la case du champion', () => {
  const fin = finie('xp-1');
  const suivant = fin.campagne.personnages.find((p) => p.role === 'suivant');
  assert.deepEqual(pisteDe(donnees, suivant).map((k) => k.xp), donnees.apresMission.paliers);
  const champion = fin.campagne.personnages.find((p) => p.role === 'champion' && Q.combattant(fin, p.id).etat !== 'hors-de-combat');
  assert.deepEqual(pisteDe(donnees, champion).slice(0, 6).map((k) => (k.type === 'capacite' ? `${k.xp}★` : `${k.xp}`)), ['2', '3★', '5', '7', '8★', '10']);
  const e = entrer(fin).etat;
  for (const x of e.apres.experience) {
    const p = e.campagne.personnages.find((k) => k.id === x.perso);
    const cochees = pisteDe(donnees, p).filter((k) => k.xp > x.avant && k.xp <= x.apres).map((k) => k.type);
    assert.deepEqual(e.apres.progressions.filter((r) => r.perso === x.perso).map((r) => r.case), cochees, `${x.perso} : les cases cochées`);
  }
  assert.ok(e.apres.progressions.filter((r) => r.case === 'progression').every((r) => r.de?.length === 2), 'un jet de 2D6 à chaque palier');
  // Un champion qui a déjà 2 XP coche sa première case de capacité et choisit une capacité verrouillée.
  const avance = structuredClone(fin);
  Object.assign(avance.campagne.personnages.find((p) => p.id === champion.id), { xp: 2, progressions: 1 });
  const e2 = entrer(avance).etat;
  const choix = e2.apres.choix.find((k) => k.type === 'capacite' && k.perso === champion.id);
  assert.ok(choix, 'la case de capacité propose un choix');
  assert.equal(appliquer(e2, { type: 'terminer', siege: champion.siege }, donnees).evenements[0].type, 'refus', 'pas de fin d\'onglet avant ses choix');
  const apres = faire(e2, { type: 'resoudre', choix: choix.id, option: choix.options[0].valeur });
  assert.equal(apres.campagne.personnages.find((p) => p.id === champion.id).capacites.find((k) => k.id === choix.options[0].valeur).debloquee, true);
});

test('onglets des joueurs, récap, partage, puis marché avec sa part', () => {
  let e = entrer(finie('marche-1')).etat;
  // La première mission gagnée : le camp se fonde avant les onglets.
  assert.equal(e.apres.etape, 'fondation');
  e = faire(e, actionParDefaut(e));
  assert.equal(e.apres.etape, 'joueurs');
  const [s1, s2] = e.apres.sieges;
  assert.equal(appliquer(e, { type: 'etape-suivante' }, donnees).evenements[0].type, 'refus', 'pas de récap avant que tous aient fini');
  while (e.apres.etape === 'joueurs') e = faire(e, actionParDefaut(e));
  e = faire(e, { type: 'etape-suivante' });
  assert.equal(e.apres.etape, 'partage');
  const parts = Object.values(e.apres.partage);
  assert.ok(Math.max(...parts) - Math.min(...parts) <= 1, 'parts égales à un écu près');
  e = faire(e, { type: 'partager', de: s1, vers: s2, ecus: 1 });
  while (e.apres.etape === 'partage') e = faire(e, actionParDefaut(e));
  const avant = structuredClone(e);
  assert.equal(e.campagne.bourses[s2], entrer(finie('marche-1')).etat.campagne.bourses[s2] + avant.apres.partage[s2], 'la part est dans la bourse');
  e.campagne.bourses[s2] = 100;
  const p = e.campagne.personnages.find((k) => k.etat === 'actif' && k.siege === s2);
  assert.equal(appliquer(e, { type: 'acheter', objet: 'dague', perso: p.id, joueur: 'un-autre' }, donnees).evenements[0].type, 'refus', 'chacun son onglet');
  assert.match(appliquer(e, { type: 'acheter', objet: 'lame-elfique', perso: p.id }, donnees).evenements[0].raison, /il vous manque le Marché/, 'les objets rares attendent le Marché');
  e = faire(e, { type: 'acheter', objet: 'epee', perso: p.id, joueur: 'j1' });
  assert.equal(e.campagne.bourses[s2], 100 - e.apres.echanges[0].prix);
  assert.equal(appliquer(e, { type: 'mission-suivante' }, donnees).evenements[0].type, 'refus', 'chacun termine son marché');
});

test('deux missions enchaînées avec les mêmes personnages (validation de l\'étape 9)', () => {
  const { apres1, deuxieme } = essaiQui('chaine', (graine) => {
    const ville = apresParDefaut(finie(graine));
    const carte = faire(ville, { type: 'mission-suivante' });
    assert.equal(carte.mode, 'carte', 'la carte du monde s\'ouvre');
    return { apres1: ville, deuxieme: jusquAuCombat(carte, faire, actionParDefaut, jouerJusquALaFin) };
  }, (r) => r.deuxieme.campagne.numero === 2);
  const tombes = deuxieme.campagne.voyage.tombes;
  const vivants = apres1.campagne.personnages.filter((p) => p.etat === 'actif' && !tombes.includes(p.id) && (p.role !== 'suivant' || p.champion)).map((p) => p.id);
  assert.deepEqual(Q.duCamp(deuxieme, 'joueurs').map((u) => u.id), vivants, 'les survivants repartent, sauf les blessés en route');
  for (const id of vivants) {
    const p = deuxieme.campagne.personnages.find((k) => k.id === id);
    assert.equal(Q.combattant(deuxieme, id).xp, p.xp);
    assert.ok(p.xp > 0, `${p.nom} garde son expérience`);
  }
  const apres2 = apresParDefaut(jouerJusquALaFin(deuxieme).etat);
  assert.equal(apres2.apres.numero, 2);
  assert.equal(apres2.apres.etape, 'ville');
});

test('pureté : l\'après-mission ne touche pas à l\'état reçu et se rejoue à l\'identique', () => {
  const fin = finie('purete-9');
  const avant = exporter(fin);
  const e = entrer(fin).etat;
  assert.equal(exporter(fin), avant);
  const actions = [];
  let a = e;
  for (let i = 0; i < 30; i++) {
    const action = actionParDefaut(a);
    if (action.type === 'mission-suivante') break;
    actions.push(action);
    a = faire(a, action);
  }
  let b = importer(exporter(e));
  for (const action of actions) b = faire(b, action);
  assert.equal(exporter(b), exporter(a));
});
