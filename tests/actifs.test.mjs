// Compétences, familiers, objets et armes activés dans la V2 : chaque code écrit dans les données est
// lu par le moteur, et les effets principaux se jouent comme annoncé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { appliquer, creerPartie } from '../src/core/etat.js';
import * as Q from '../src/core/requetes.js';
import * as K from '../src/core/capacites.js';
import { lireRegles, CARACTERISTIQUES } from '../src/core/donnees.js';
import { preparerRegles, combattantDeCampagne, creerMission } from '../src/core/mission.js';
import { tablesAtouts, atoutsDe, atoutsDesCodes, meilleurAtout } from '../src/core/atouts.js';
import { Tirage } from '../src/core/des.js';
import { CRAINTES } from '../src/core/monstres.js';
import { donnees, combatDEssai, unite, pos, aleaPour, trouver, avancerJusqua } from './outils-combat.mjs';

const regles = preparerRegles(donnees);
const tables = tablesAtouts(donnees);

/** Un suivant posé à la main avec ses compétences, son familier et ses objets. */
function heros(colonne, ligne, { competences = [], familier = null, equipement = ['epee'], ...reste } = {}) {
  const porteur = { competences, familier, equipement, traits: [], sequelles: [], ...reste };
  const { atouts } = atoutsDe(porteur, tables);
  const u = unite('joueurs', 'sergent', colonne, ligne, { role: 'suivant', equipement, atouts, ...reste });
  const capacites = K.capacitesEnCombat(regles, porteur);
  return capacites ? { ...u, capacites } : u;
}
const brute = (colonne, ligne, reste = {}) => unite('ennemis', 'affame', colonne, ligne, reste);
const agir = (etat, action) => {
  const r = appliquer(etat, { joueur: 'j1', ...action });
  assert.notEqual(r.evenements[0]?.type, 'refus', r.evenements[0]?.raison);
  return r;
};
const evenement = (r, type) => r.evenements.find((e) => e.type === type);
/** Le combat, des joueurs prêts, jusqu'au choix de coup d'un personnage (ou son coup s'il n'a pas de choix). */
const jusquAuCoup = (etat) => avancerJusqua(agir(etat, { type: 'pret' }).etat, (e) => e.attente === 'choix').etat;

test('données : chaque code actif est lu par le moteur, chaque action a sa définition', async () => {
  const dossier = new URL('../src/core/', import.meta.url);
  const source = (await Promise.all((await readdir(dossier)).map((f) => readFile(new URL(f, dossier), 'utf8')))).join('\n');
  const actions = new Map(donnees.actions.map((a) => [a.id, a]));
  assert.ok(donnees.actions.every((a) => !donnees.capacites.some((c) => c.id === a.id)), 'une action porte le nom d\'une capacité');
  for (const [table, origine] of [['competences', 'competence'], ['familiers', 'familier'], ['objets', 'objet']]) {
    for (const l of donnees[table].filter((k) => k.v1 === 'oui')) {
      const codes = lireRegles(l.codes).map((r) => r.code);
      assert.equal(codes.includes('action'), actions.get(l.id)?.archetype === origine, `${l.id} : action sans définition`);
      for (const code of codes) {
        if (code === 'action' || CARACTERISTIQUES.includes(code)) continue;
        assert.match(source, new RegExp(`(?:'|atouts\\.)${code}\\b`), `${l.id} : code jamais lu « ${code} »`);
      }
    }
  }
});

test('ennemis : meute, charge du sanglier, araignée grimpeuse, ours qui fait peur et grande cible', () => {
  const avec = (id, c, l, reste = {}) => {
    const ligne = donnees.ennemis.find((e) => e.id === id);
    return unite('ennemis', id, c, l, { atouts: atoutsDesCodes(ligne.codes).atouts, ...reste });
  };
  for (const e of donnees.ennemis) for (const { code } of lireRegles(e.codes)) assert.ok(['meute', 'charge-force', 'grimpeur', 'peur', 'grande', 'sans-peur', 'sans-seul', 'sans-ame', 'frenesie', 'colosse', 'craint', 'regenere', 'sangsue', 'vol', 'brume', 'cuirasse', 'pugiliste'].includes(code), `${e.id} : code inconnu « ${code} »`);
  for (const e of donnees.ennemis) for (const { code, args } of lireRegles(e.codes)) if (code === 'craint') assert.ok(CRAINTES.includes(args[0]), `${e.id} craint ${args[0]}`);
  const coup = (etat, id, premier = false) => Q.detailsCorps(etat, trouver(etat, id), trouver(etat, 'p1'), Q.armesMelee(etat, trouver(etat, id))[0], premier);
  const seul = combatDEssai([heros(5, 5), avec('loup', 5, 6), avec('loup', 5, 12)]);
  const meute = combatDEssai([heros(5, 5), avec('loup', 5, 6), avec('loup', 5, 4)]);
  assert.equal(coup(meute, 'e1').toucher, coup(seul, 'e1').toucher - 1);
  const charge = combatDEssai([heros(5, 5), avec('sanglier', 5, 6)]);
  trouver(charge, 'e1').tour.charge = true;
  assert.equal(coup(charge, 'e1', true).force, coup(charge, 'e1').force + 1);
  assert.equal(Q.optionsDeMarche(avec('araignee-geante', 5, 5)).grimpeur, true);
  const chasse = combatDEssai([heros(5, 5, { equipement: ['arc'], profil: { TIR: 4 } }), avec('ours', 5, 12), avec('loup', 8, 12)], { phase: 'tir' });
  const seuil = (id) => Q.detailsTir(chasse, trouver(chasse, 'p1'), trouver(chasse, id)).seuil;
  assert.equal(seuil('e1'), seuil('e2') - 1);
  // En mission, les codes du tableau arrivent bien sur le combattant.
  const m1 = donnees.missions['mission-1'];
  const definition = { ...m1, id: 'betes', ennemis: { ...m1.ennemis, bande: 'betes-sauvages' } };
  const { combattants } = creerMission(donnees, { graine: 'meute', champions: 2, definition });
  assert.ok(combattants.filter((u) => u.archetype === 'loup').every((u) => u.atouts.meute === 1));
});

test('corps à corps : frénésie, réflexes, désarmement, coup de grâce, sonneur, poursuite, mains nues', () => {
  // La frénésie lance d'office la charge à portée.
  const enrage = combatDEssai([heros(5, 5, { atouts: { frenesie: 1 } }), brute(5, 9)], { phase: 'recuperation' });
  Object.assign(enrage, { attente: 'auto', file: [] });
  const charge = avancerJusqua(enrage, (e) => e.attente === 'joueurs');
  assert.ok(charge.evenements.some((e) => e.type === 'frenesie'), 'le frénétique doit charger');
  // Réflexes : le chargeur, pourtant plus vif, frappe après lui.
  const vif = { ...heros(5, 5, { competences: ['reflexes'] }) };
  const assaillant = brute(5, 6, { profil: { INI: 9 } });
  assaillant.tour = { ...assaillant.tour, charge: true, engage: true, cibleCharge: 'p1' };
  const duel = combatDEssai([{ ...vif, id: 'p1' }, assaillant], { phase: 'tir' });
  assert.equal(evenement(agir(duel, { type: 'pret' }), 'ordre').ids[0], 'p1');
  // Désarmement : la cible finit à mains nues, et ne peut plus être désarmée.
  const face = (competence, equipement, cible = {}) => jusquAuCoup(combatDEssai([heros(5, 5, { competences: [competence], equipement }), brute(5, 6, cible)], { phase: 'tir' }));
  let e = face('desarmement', ['epee']);
  e.alea = aleaPour([6]);
  e = agir(e, { type: 'choisir', cible: 'e1', capacite: 'desarmement' }).etat;
  assert.equal(Q.armesMelee(e, trouver(e, 'e1'))[0].id, 'mains-nues');
  // Coup de grâce : choisi maintenant, porté après le coup de l'adversaire.
  e = face('coup-de-grace', ['epee'], { profil: { INI: 1, PV: 3 } });
  e = agir(e, { type: 'choisir', cible: 'e1', capacite: 'coup-de-grace' }).etat;
  assert.deepEqual(e.file.map((k) => k.capacite ?? k.type), ['coup', 'coup-de-grace', 'seuls']);
  // Sonneur : touché, blessé, armure ratée, et un 5 au jet de blessure sonne au lieu de mettre hors de combat.
  e = face('sonneur', ['epee'], { equipement: [] });
  e.alea = aleaPour([6, 5, 5]);
  e = agir(e, { type: 'choisir', cible: 'e1', capacite: 'sonneur' }).etat;
  assert.equal(trouver(e, 'e1').etat, 'sonne');
  // Poursuite : l'adversaire sonné tombe d'office, le vainqueur avance de 2 m vers le suivant.
  const chasse = combatDEssai([heros(5, 5, { competences: ['poursuite'] }), brute(5, 6, { etat: 'sonne' }), brute(5, 15)], { phase: 'tir' });
  const suite = avancerJusqua(agir(chasse, { type: 'pret' }).etat, (s) => s.camp === 'ennemis');
  const ici = trouver(suite.etat, 'p1');
  assert.ok(ici.r !== pos(5, 5).r || ici.q !== pos(5, 5).q, 'le poursuivant doit avancer');
  // Pugiliste sans arme : une attaque de plus, à pleine Force ; désarmé sans la compétence : -1 Force.
  const poings = combatDEssai([heros(5, 5, { competences: ['pugiliste'], equipement: [] }), heros(8, 5, { equipement: ['epee'] }), brute(5, 6)]);
  const [boxeur, autre, cible] = poings.combattants;
  assert.equal(Q.nombreAttaques(poings, boxeur), boxeur.profil.ATT + 1);
  assert.equal(Q.detailsCorps(poings, boxeur, cible, Q.armesMelee(poings, boxeur)[0]).force, boxeur.profil.FOR);
  autre.effets = [{ type: 'desarme' }];
  assert.equal(Q.detailsCorps(poings, autre, cible, Q.armesMelee(poings, autre)[0]).force, autre.profil.FOR - 1);
});

test('tir : couteaux à la suite, poudre à recharger, nuit, lanterne, feu follet, chat-ombre', () => {
  const tireur = (equipement, reste = {}) => heros(5, 5, { equipement, profil: { TIR: 4 }, ...reste });
  const solide = (c, l) => brute(c, l, { profil: { PV: 9, MV: 0 } });
  let e = combatDEssai([tireur(['couteaux-de-lancer'], { competences: ['lanceur-de-couteaux'] }), solide(5, 9), solide(6, 9)], { phase: 'tir' });
  for (let i = 0; i < 3; i++) {
    assert.equal(Q.pourquoiPasDeTir(e, trouver(e, 'p1')), null, `lancer ${i + 1}`);
    const cible = Q.ciblesTir(e, trouver(e, 'p1'))[0].cible;
    const r = appliquer(e, { type: 'tirer', joueur: 'j1', id: 'p1', cible });
    e = r.etat.phase === 'tir' ? r.etat : e;
  }
  assert.equal(Q.pourquoiPasDeTir(e, trouver(e, 'p1')), 'a déjà tiré');
  // Le pistolet se recharge au round suivant ; le pistolier, non. La poudre fine donne +1 Force.
  const arme = combatDEssai([tireur(['pistolet']), tireur(['pistolet', 'poudre-fine'], { competences: ['pistolier'], ...pos(8, 5) }), solide(6, 9)], { phase: 'tir' });
  for (const id of ['p1', 'p2']) trouver(arme, id).coupDeFeu = 1;
  arme.round = 2;
  assert.match(Q.pourquoiPasDeTir(arme, trouver(arme, 'p1')), /recharge/);
  assert.equal(Q.pourquoiPasDeTir(arme, trouver(arme, 'p2')), null);
  const force = (id) => Q.detailsTir(arme, trouver(arme, id), trouver(arme, 'e1')).force;
  assert.equal(force('p2'), force('p1') + 1);
  // De nuit, on ne voit qu'à 8 m : la chouette ignore la nuit, la lanterne porte 4 m plus loin.
  const nuit = (reste, l, voisin = null) => {
    const s = combatDEssai([tireur(['arc'], reste), ...(voisin ? [voisin] : []), solide(5, l)], { phase: 'tir' });
    s.mission = { ...s.mission, regle: donnees.monde.reglesSpeciales.liste.find((r) => r.id === 'nuit') };
    return Q.detailsTir(s, trouver(s, 'p1'), trouver(s, 'e1')).impossible ?? null;
  };
  assert.match(nuit({}, 16), /ne voit/);
  assert.equal(nuit({ familier: 'chouette' }, 16), null);
  assert.equal(nuit({ equipement: ['arc', 'lanterne'] }, 16), null);
  assert.match(nuit({ equipement: ['arc', 'lanterne'] }, 19), /ne voit/);
  assert.equal(nuit({}, 16, heros(9, 13, { familier: 'feu-follet' })), null);
  // Chat-ombre : caché au-delà de 6 m tant qu'il bouge peu.
  const ombre = combatDEssai([tireur(['arc'], { familier: 'chat-ombre' }), unite('ennemis', 'archer-affame', 5, 14)], { phase: 'tir' });
  assert.match(Q.detailsTir(ombre, trouver(ombre, 'e1'), trouver(ombre, 'p1')).impossible, /camouflé/);
  trouver(ombre, 'p1').tour.metres = 5;
  assert.equal(Q.detailsTir(ombre, trouver(ombre, 'e1'), trouver(ombre, 'p1')).impossible, undefined);
});

test('une fois par mission : relique, livre saint, cerf blanc, lièvre lunaire, salamandre', () => {
  // Charger une créature qui fait peur demande un test de Sang-froid.
  const peur = (reste, des, voisin = null) => {
    const s = combatDEssai([heros(5, 5, { profil: { SF: 5 }, ...reste }), ...(voisin ? [voisin] : []), brute(5, 10, { atouts: { peur: 1 } })], { phase: 'charges' });
    s.alea = aleaPour(des);
    const r = agir(s, { type: 'charger', id: 'p1', cible: 'e1' });
    return { test: evenement(r, 'test'), etat: r.etat };
  };
  assert.equal(peur({}, [6, 6]).test.reussi, false);
  assert.ok(peur({ equipement: ['epee', 'relique'] }, [6, 6]).test.doffice);
  const livre = peur({ equipement: ['epee', 'livre-saint'] }, [6, 6, 1, 1]);
  assert.ok(livre.test.reussi && livre.test.relance && trouver(livre.etat, 'p1').livreSaint);
  const cerf = peur({}, [6, 6], heros(7, 5, { familier: 'cerf-blanc', profil: { SF: 4 } }));
  assert.equal(cerf.test.cerf, 'p2');
  assert.ok(trouver(cerf.etat, 'p2').cerf);
  assert.ok(peur({ familier: 'lievre-lunaire' }, [6, 6, 1, 1]).test.reussi);
  // Salamandre : le point qui manque pour blesser, une fois.
  const s = combatDEssai([heros(5, 5, { equipement: ['arc'], familier: 'salamandre', profil: { TIR: 4 } }), brute(5, 9, { equipement: [], profil: { PV: 3 } })], { phase: 'tir' });
  const d = Q.detailsTir(s, trouver(s, 'p1'), trouver(s, 'e1'));
  s.alea = aleaPour([6, d.blesser - 1]);
  const r = agir(s, { type: 'tirer', id: 'p1', cible: 'e1' });
  assert.ok(evenement(r, 'tir').blesser.braise);
  assert.equal(trouver(r.etat, 'e1').pv, 2);
});

test('de la campagne au combat : actions des suivants, replacement, objets consommés, armure lourde', () => {
  const partie = creerPartie(donnees, { graine: 'actifs', champions: 2 });
  const p = structuredClone(partie.campagne.personnages.find((k) => k.role === 'suivant'));
  const enCombat = (reste) => combattantDeCampagne(new Tirage(1), donnees, regles, null, { ...p, traits: [], sequelles: [], ...reste }, pos(5, 5));
  assert.equal(enCombat({ competences: [], equipement: ['epee'] }).capacites, undefined);
  assert.deepEqual(enCombat({ competences: ['bond'], equipement: ['epee', 'filet-leste'] }).capacites.map((c) => c.id), ['bond', 'filet-leste']);
  const mv = (reste) => enCombat({ equipement: ['epee', 'armure-lourde', 'bouclier'], competences: [], ...reste }).profil.MV;
  assert.equal(mv({ competences: ['jambes-solides'] }) - mv({}), 1);
  // Tacticien : le meneur replace un allié dans la zone de départ, sans perdre sa capacité du tour.
  let e = combatDEssai([heros(5, 20, { competences: ['tacticien', 'bond'], profil: { SF: 10 } }), heros(8, 20), brute(5, 2, { profil: { MV: 0 } })]);
  e.zoneDepart = [19, 22];
  const but = pos(12, 21);
  assert.equal(appliquer(e, { type: 'capacite', joueur: 'j1', id: 'p1', capacite: 'tacticien', cible: 'p2', ...pos(12, 10) }).evenements[0].type, 'refus');
  e = agir(e, { type: 'capacite', id: 'p1', capacite: 'tacticien', cible: 'p2', ...but }).etat;
  assert.deepEqual([trouver(e, 'p2').q, trouver(e, 'p2').r], [but.q, but.r]);
  assert.ok(Q.peutBouger(e, trouver(e, 'p2')));
  // Bond : le dé s'ajoute à la marche du tour.
  const avant = Math.max(...[...Q.casesDeplacement(e, trouver(e, 'p1')).values()].map((n) => n.cout));
  e.alea = aleaPour([4]);
  e = agir(e, { type: 'capacite', id: 'p1', capacite: 'bond' }).etat;
  assert.equal(Math.max(...[...Q.casesDeplacement(e, trouver(e, 'p1')).values()].map((n) => n.cout)), avant + 4);
  // Huile d'affûtage : la dose quitte l'équipement, le seuil pour blesser gagne un point.
  let v = combatDEssai([heros(5, 5, { equipement: ['epee', 'huile-d-affutage'] }), brute(5, 6)]);
  const blesser = (s) => Q.detailsCorps(s, trouver(s, 'p1'), trouver(s, 'e1'), Q.armesMelee(s, trouver(s, 'p1'))[0]).blesser;
  const sans = blesser(v);
  v = agir(v, { type: 'capacite', id: 'p1', capacite: 'huile-d-affutage' }).etat;
  assert.equal(blesser(v), sans - 1);
  assert.deepEqual(trouver(v, 'p1').consommes, ['huile-d-affutage']);
  // En campagne : le furet et le chat de grange comptent pour tout le groupe.
  assert.equal(meilleurAtout(donnees, [p, { ...p, familier: 'furet' }], 'fouille'), 1);
  assert.equal(meilleurAtout(donnees, [{ ...p, familier: 'chat-de-grange' }], 'vivres-gardes'), 25);
});
