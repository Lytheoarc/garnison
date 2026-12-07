// Après-mission et campagne (étape 9) : dix essais pendant la construction, pour les bogues et
// l'équilibre (décision du 7 décembre). La couverture complète des règles viendra à la fin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerPartie, exporter, importer } from '../src/core/etat.js';
import * as Q from '../src/core/requetes.js';
import { preparerRegles } from '../src/core/mission.js';
import { profilDeMission, pisteDe } from '../src/core/campagne.js';
import { actionParDefaut, meilleureSerie } from '../src/core/apres-mission.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { Tirage } from '../src/core/des.js';
import { donnees, combatDEssai, unite, aleaPour, trouver } from './outils-combat.mjs';

const regles = preparerRegles(donnees);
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
const finie = (graine, options = {}) => jouerJusquALaFin(creerPartie(donnees, { graine, champions: 3, suivants: 1, ...options })).etat;

test('campagne : des personnages qui durent, deux traits positifs et deux négatifs, une bourse par joueur', () => {
  const etat = creerPartie(donnees, { graine: 'campagne', champions: 3, suivants: 1 });
  const c = etat.campagne;
  assert.equal(c.personnages.length, 6);
  assert.deepEqual(c.sieges.map((s) => s.numero), [1, 2, 3]);
  for (const p of c.personnages) {
    const genres = p.traits.map((id) => donnees.traits.find((t) => t.id === id).genre);
    assert.equal(genres.filter((g) => g === 'positif').length, 2);
    assert.equal(genres.filter((g) => g === 'negatif').length, 2);
    assert.equal(Q.combattant(etat, p.id)?.siege, p.siege, 'le combattant porte le siège de son personnage');
  }
  for (const n of [1, 2, 3]) assert.ok(c.bourses[n] >= 4 && c.bourses[n] <= 24, 'deux personnages, 2D6 écus chacun');
  assert.equal(c.stock.V, donnees.economie.depart.V);
  assert.deepEqual(c.classesOuvertes, ['eclaireur', 'artisan', 'porte-etendard']);
});

test('tables de l\'après-mission : chaque D66, chaque 2D6, chaque série de dés a son résultat', () => {
  const d66 = [];
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) d66.push(a * 10 + b);
  for (const v of d66) assert.equal(donnees.blessuresGraves.table.filter((l) => v >= l.de[0] && v <= l.de[1]).length, 1, `D66 ${v}`);
  for (let v = 2; v <= 12; v++) {
    assert.equal(donnees.apresMission.progression.filter((l) => v >= l.de[0] && v <= l.de[1]).length, 1, `progression ${v}`);
    assert.equal(donnees.exploration.recompenses.table.filter((l) => v >= l.de[0] && v <= l.de[1]).length, 1, `récompense ${v}`);
  }
  for (let n = 2; n <= 6; n++) for (let v = 1; v <= 6; v++) assert.ok(donnees.exploration.lieux.some((l) => l.des === n && l.valeur === v), `${n} dés de ${v}`);
  const familles = new Set(donnees.competences.map((k) => k.famille));
  for (const a of donnees.archetypes) for (const f of a.familles.split(',').map((x) => x.trim())) assert.ok(familles.has(f), `${a.id} : famille ${f}`);
  for (const s of donnees.blessuresGraves.sequelles) assert.ok(s.codes, `${s.id} : codes`);
});

test('profil de mission : traits, compétences, familier, séquelles et blessures temporaires', () => {
  const p = {
    nom: 'Essai', archetype: 'sergent', peuple: 'humain', profil: { MV: 4, MEL: 4, TIR: 3, FOR: 3, ROB: 3, PV: 1, INI: 3, ATT: 1, SF: 7 },
    traits: ['tete-froide', 'nerveux'], competences: ['pied-leger', 'coup-puissant'], familier: 'lynx',
    sequelles: [{ id: 'haine', faction: 'Bêtes sauvages' }, { id: 'une-main' }], temporaires: [{ effets: { ROB: -1 }, missions: 2, texte: '-1 ROB' }],
  };
  const { profil, atouts } = profilDeMission(new Tirage(1), donnees, p);
  assert.equal(profil.SF, 8, 'Tête froide');
  assert.equal(profil.INI, 3, 'Nerveux -1, Lynx +1');
  assert.equal(profil.MV, 5, 'Pied léger');
  assert.equal(profil.ROB, 2, 'blessure profonde');
  assert.equal(atouts['force-melee'], 1);
  assert.equal(atouts.haine, 'Bêtes sauvages');
  assert.equal(atouts['une-main'], 1);
});

test('atouts en combat : Coup puissant, Endurci aux coups, Sprint, une seule main, porte-étendard', () => {
  const fort = unite('joueurs', 'sergent', 12, 20, { atouts: { 'force-melee': 1, sprint: 1, 'une-main': 1 }, equipement: ['arme-lourde', 'dague'] });
  const porte = unite('joueurs', 'tireur', 13, 20, { atouts: { 'porte-etendard': 6 } });
  const dur = unite('ennemis', 'affame', 12, 19, { atouts: { 'force-recue-melee': 1 } });
  const etat = combatDEssai([fort, porte, dur]);
  const u = trouver(etat, 'p1');
  assert.deepEqual(Q.armesMelee(etat, u).map((a) => a.id), ['dague'], 'une seule main : pas d\'arme à deux mains');
  assert.equal(Q.detailsCorps(etat, u, trouver(etat, 'e1'), Q.armesMelee(etat, u)[0]).force, 3, 'FOR 3 +1 Coup puissant -1 Endurci');
  assert.equal(Q.porteeDeCharge(etat, u), 12, 'Sprint : trois fois le mouvement');
  assert.equal(Q.sangFroid(etat, u), u.profil.SF + 1, 'un porte-étendard allié à 6 m');
  assert.equal(Q.sangFroid(etat, trouver(etat, 'p2')), Math.max(trouver(etat, 'p2').profil.SF, u.profil.SF), 'pas pour lui-même');
});

test('peur et stupidité : charger celui qui fait peur demande un test, le stupide peut rester hébété', () => {
  // Un affamé (SF 5) veut charger un personnage qui provoque la peur : 6 + 6 au test, raté.
  const etat = combatDEssai([unite('joueurs', 'sergent', 12, 20, { atouts: { peur: 1 } }), unite('ennemis', 'affame', 12, 14)], { alea: aleaPour([6, 6]) });
  let e = { ...etat, camp: 'ennemis', phase: 'charges', attente: 'auto', file: [{ type: 'ia', id: 'e1', passe: 'charges' }] };
  const r = appliquer(e, { type: 'avancer' });
  const ratee = r.evenements.find((k) => k.type === 'charge-ratee');
  assert.equal(ratee?.raison, 'peur');
  assert.equal(trouver(r.etat, 'e1').r, trouver(etat, 'e1').r, 'il reste sur place');
  // Stupidité : 6 + 6 au test de Sang-froid, raté ; il ne bouge pas ce tour.
  e = { ...combatDEssai([unite('joueurs', 'sergent', 12, 20, { atouts: { stupidite: 1 } }), unite('ennemis', 'affame', 12, 4)], { alea: aleaPour([6, 6]) }), phase: 'recuperation', attente: 'auto', file: [{ type: 'stupidite', id: 'p1' }] };
  const s = appliquer(e, { type: 'avancer' });
  assert.equal(Q.pourquoiImmobile(s.etat, trouver(s.etat, 'p1')), 'hébété (stupidité)');
});

test('après-mission : blessures graves, expérience, un jet à chaque palier, une capacité sur sa case', () => {
  const fin = finie('xp-1');
  // Les paliers des tables pour le suivant ; le champion a ses cases de capacité en plus.
  const suivant = fin.campagne.personnages.find((p) => p.role === 'suivant');
  assert.deepEqual(pisteDe(donnees, suivant).map((k) => k.xp), donnees.apresMission.paliers);
  const champion = fin.campagne.personnages.find((p) => p.role === 'champion' && Q.combattant(fin, p.id).etat !== 'hors-de-combat');
  assert.ok(champion, 'un champion debout à la fin');
  assert.deepEqual(pisteDe(donnees, champion).slice(0, 6).map((k) => (k.type === 'capacite' ? `${k.xp}★` : `${k.xp}`)), ['2', '3★', '5', '7', '8★', '10']);
  const e = entrer(fin).etat;
  const a = e.apres;
  const tombes = fin.combattants.filter((u) => u.camp === 'joueurs' && u.role !== 'invocation' && u.etat === 'hors-de-combat').map((u) => u.id);
  assert.deepEqual(a.blessures.map((b) => b.perso), tombes);
  for (const x of a.experience) {
    const attendu = 1 + (fin.tableau?.[x.perso] ?? 0) + (fin.issue.victoire ? 1 : 0) + (a.xpBonus[x.perso] ?? 0);
    assert.equal(x.apres - x.avant, attendu, `${x.perso} : survie, ennemis, objectif`);
    const p = e.campagne.personnages.find((k) => k.id === x.perso);
    const cochees = pisteDe(donnees, p).filter((k) => k.xp > x.avant && k.xp <= x.apres).map((k) => k.type);
    assert.deepEqual(a.progressions.filter((r) => r.perso === x.perso).map((r) => r.case), cochees, `${x.perso} : les cases cochées`);
  }
  assert.ok(a.progressions.some((r) => r.case === 'progression'));
  assert.ok(a.progressions.filter((r) => r.case === 'progression').every((r) => r.de?.length === 2), 'un jet de 2D6 à chaque palier, champions compris');
  // Un champion qui a déjà 2 XP coche sa première case de capacité et choisit une capacité verrouillée.
  const avance = structuredClone(fin);
  Object.assign(avance.campagne.personnages.find((p) => p.id === champion.id), { xp: 2, progressions: 1 });
  const e2 = entrer(avance).etat;
  const choix = e2.apres.choix.find((k) => k.type === 'capacite' && k.perso === champion.id);
  assert.ok(choix, 'la case de capacité propose un choix');
  const apres = faire(e2, { type: 'resoudre', choix: choix.id, option: choix.options[0].valeur });
  assert.equal(apres.campagne.personnages.find((p) => p.id === champion.id).capacites.find((k) => k.id === choix.options[0].valeur).debloquee, true);
  assert.equal(appliquer(e2, { type: 'etape-suivante' }, donnees).evenements[0].type, 'refus', 'pas de partage avant les choix');
});

test('exploration : la plus longue série, la plus haute à égalité ; les lots suivent la somme', () => {
  assert.deepEqual(meilleureSerie([3, 3, 5, 5, 6]), { nombre: 2, valeur: 5 });
  assert.deepEqual(meilleureSerie([2, 2, 2, 6, 6]), { nombre: 3, valeur: 2 });
  assert.equal(meilleureSerie([1, 2, 3]), null);
  const e = entrer(finie('explo-1')).etat;
  const ex = e.apres.exploration;
  const somme = ex.des.reduce((t, d) => t + d.de, 0);
  assert.equal(ex.somme, somme);
  const [, , lots] = donnees.economie.exploration.lotsSelonLaSomme.find(([min, max]) => somme >= min && somme <= max);
  assert.equal(ex.lots, lots);
  assert.equal(Object.values(ex.repartition).reduce((t, v) => t + v, 0), ex.lots + ex.lotsEnPlus);
  assert.equal(ex.des.filter((d) => d.victoire).length, e.apres.victoire ? 1 : 0, 'un dé de plus pour la victoire');
});

test('partage et marché : parts égales, écus qui changent de main, achat et vente à moitié prix', () => {
  let e = entrer(finie('marche-1')).etat;
  while (e.apres.choix.some((k) => k.resolu == null)) e = faire(e, actionParDefaut(e));
  e = faire(e, { type: 'etape-suivante' });
  const parts = Object.values(e.apres.partage);
  assert.ok(Math.max(...parts) - Math.min(...parts) <= 1, 'parts égales à un écu près');
  assert.equal(parts.reduce((t, v) => t + v, 0), e.apres.butin.ecus);
  const [s1, s2] = Object.keys(e.apres.partage);
  e = faire(e, { type: 'partager', de: s1, vers: s2, ecus: 1 });
  e = faire(e, { type: 'etape-suivante' });
  assert.equal(e.apres.marche.offres.length, donnees.apresMission.marche.offres);
  const p = e.campagne.personnages.find((k) => k.etat === 'actif' && k.siege === Number(s2));
  const bourse = e.campagne.bourses[s2];
  const offre = e.apres.marche.offres.filter((o) => o.prix <= bourse).sort((a, b) => a.prix - b.prix)[0];
  e = faire(e, { type: 'acheter', offre: offre.id, perso: p.id });
  assert.equal(e.campagne.bourses[s2], bourse - offre.prix);
  assert.ok(e.campagne.personnages.find((k) => k.id === p.id).equipement.includes(offre.objet));
  const prix = (donnees.armes.find((a) => a.id === offre.objet) ?? donnees.armures.find((a) => a.id === offre.objet)).prix;
  e = faire(e, { type: 'vendre', perso: p.id, objet: offre.objet });
  assert.equal(e.campagne.bourses[s2], bourse - offre.prix + Math.floor(prix / 2));
  const fauche = structuredClone(e);
  fauche.campagne.bourses[s2] = 0;
  assert.equal(appliquer(fauche, { type: 'acheter', offre: fauche.apres.marche.offres[0].id, perso: p.id }, donnees).evenements[0].type, 'refus', 'pas d\'achat sans écus');
});

test('deux missions enchaînées avec les mêmes personnages (validation de l\'étape 9)', () => {
  const premiere = finie('chaine-1');
  const ids = premiere.campagne.personnages.map((p) => p.id);
  const apres1 = apresParDefaut(premiere);
  const deuxieme = faire(apres1, { type: 'mission-suivante' });
  assert.equal(deuxieme.mode, 'combat');
  assert.equal(deuxieme.campagne.numero, 2);
  const vivants = apres1.campagne.personnages.filter((p) => p.etat === 'actif').map((p) => p.id);
  assert.deepEqual(Q.duCamp(deuxieme, 'joueurs').map((u) => u.id), vivants, 'les survivants repartent');
  for (const id of vivants) {
    const u = Q.combattant(deuxieme, id);
    const p = deuxieme.campagne.personnages.find((k) => k.id === id);
    assert.equal(u.xp, p.xp);
    assert.ok(p.xp > 0, `${p.nom} garde son expérience`);
    if (p.capacites) assert.deepEqual(u.capacites.filter((k) => k.debloquee).map((k) => k.id), p.capacites.filter((k) => k.debloquee).map((k) => k.id));
  }
  assert.ok(ids.every((id) => deuxieme.campagne.personnages.some((p) => p.id === id) || deuxieme.campagne.cimetiere.some((m) => m.id === id)));
  const fin2 = jouerJusquALaFin(deuxieme).etat;
  const apres2 = apresParDefaut(fin2);
  assert.equal(apres2.apres.numero, 2);
  assert.equal(apres2.apres.etape, 'marche');
});

test('pureté : l\'après-mission ne touche pas à l\'état reçu et se rejoue à l\'identique depuis une sauvegarde', () => {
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
