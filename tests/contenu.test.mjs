// Contenu écrit : événements de ville, rencontres en route et traits. Chaque texte renvoie à des
// éléments qui existent, et chaque choix se joue jusqu'au bout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerPartie } from '../src/core/etat.js';
import { actionParDefaut } from '../src/core/apres-mission.js';
import { partants } from '../src/core/campagne.js';
import { creerMission } from '../src/core/mission.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { acteursPossibles, demandeQuelquUn } from '../src/core/rencontres.js';
import { donnees } from './outils-combat.mjs';

const faire = (etat, action, d = donnees) => {
  const r = appliquer(etat, action, d);
  assert.notEqual(r.evenements[0]?.type, 'refus', `${JSON.stringify(action)} : ${r.evenements[0]?.raison}`);
  return r.etat;
};
const ids = (...tables) => new Set(tables.flatMap((t) => donnees[t].map((k) => k.id)));
const OBJETS = ids('armes', 'armures', 'objets');
/** Tous les couples clé, valeur d'un objet, à toute profondeur. */
const couples = (o) => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => [[k, v], ...couples(v)]) : []);
const fini = jouerJusquALaFin(creerPartie(donnees, { graine: 'contenu', champions: 2, suivants: 1 })).etat;

test('contenu : bâtiments, nations, traits, objets, classes et faits cités existent', () => {
  const connus = {
    batiment: ids('batiments'), sansBatiment: ids('batiments'), traitPrecis: ids('traits'),
    nation: new Set([...donnees.monde.nations.map((n) => n.id), '{nationId}']),
    competence: ids('competences'), peuple: new Set(donnees.archetypes.map((a) => a.peuple)),
    classe: ids('archetypes'), aide: ids('archetypes'), capacite: ids('capacites'), enchaine: new Set(donnees.rencontres.situations.filter((s) => s.genre === 'suite').map((s) => s.id)),
  };
  const sortes = new Set(['arme', 'armure', 'arme-au-choix', 'armure-au-choix', 'commun', 'rare']);
  const { ville, retour, grands } = donnees.evenements;
  const { situations } = donnees.rencontres;
  for (const liste of [[...ville, ...retour, ...grands], situations]) {
    assert.equal(new Set(liste.map((e) => e.id)).size, liste.length, 'deux entrées portent le même id');
    for (const e of liste) {
      for (const [cle, valeur] of couples(e)) {
        for (const v of connus[cle] ? [valeur].flat() : []) assert.ok(connus[cle].has(v), `${e.id} : ${cle} inconnu « ${v} »`);
        if (cle === 'objet') for (const v of [valeur].flat()) assert.ok(sortes.has(v) || OBJETS.has(v), `${e.id} : objet inconnu « ${valeur} »`);
        if (typeof valeur === 'string') assert.ok(!valeur.includes('—'), `${e.id} : tiret cadratin`);
      }
    }
  }
  const faits = new Set(situations.flatMap((s) => couples(s).filter(([k]) => k === 'fait').map(([, v]) => v)));
  for (const s of situations) if (s.exige) assert.ok(faits.has(s.exige), `${s.id} : aucun choix ne mène au fait « ${s.exige} »`);
});

test('événements : chacun se tire, et chacun de ses choix se joue', () => {
  const tous = [...donnees.evenements.ville, ...donnees.evenements.retour, ...donnees.evenements.grands].filter((e) => !e.exige?.rival && !e.exige?.bandeRecurrente);
  const etat = structuredClone(fini);
  etat.campagne.stock = { B: 2000, P: 2000, F: 2000, V: 2000, R: 1 };
  etat.campagne.ville.fondee = true;
  Object.assign(etat.campagne.ville.batiments, { palissade: 1, puits: 1 });
  for (const e of tous) {
    const d = { ...donnees, evenements: { ...donnees.evenements, chance: 100, chanceRetour: 0, ville: [{ ...e, special: false, saison: 'toutes', exige: e.exige?.batimentEnBois ? e.exige : undefined }, donnees.evenements.ville.find((k) => k.id === 'le-froid')] } };
    for (let i = 0; i < (e.choix?.length ?? 1); i++) {
      // Un choix réservé à une classe : quelqu'un du groupe l'a.
      const depart = structuredClone(etat);
      const classe = e.choix?.[i].requiert?.classe?.[0];
      if (classe) Object.assign(depart.campagne.personnages.find((p) => p.etat === 'actif'), { archetype: classe, classeChampion: null });
      const ouvert = (k) => !demandeQuelquUn(k.requiert) || acteursPossibles(donnees, depart.campagne.personnages.filter((p) => p.etat === 'actif'), k.requiert).length > 0;
      let s = faire(depart, { type: 'apres-mission' }, d);
      const ev = s.apres.evenements.find((k) => k.id === e.id);
      assert.ok(ev, `${e.id} : pas tiré`);
      assert.ok(!/[{}]/.test(ev.texte + ev.nom), `${e.id} : un nom manque dans le texte`);
      if (!ev.choix) continue;
      assert.ok(ev.choix.every((k) => !/[{}]/.test(k.libelle)), `${e.id} : un nom manque dans un choix`);
      assert.equal(ev.choix.length, e.choix.filter(ouvert).length, `${e.id} : un choix trop cher pour une ville riche`);
      while (s.apres.etape !== 'partage') s = faire(s, actionParDefaut(s), d);
      s = faire(s, { type: 'resoudre', joueur: 'j1', choix: ev.choixId, option: e.choix.slice(0, i).filter(ouvert).length }, d);
      assert.equal(s.apres.choix.find((k) => k.id === ev.choixId).resolu != null, true);
    }
  }
});

test('rencontres : chaque choix se joue, réussi ou raté ; un trait gagné en route arrive au retour', () => {
  let carte = faire(fini, { type: 'apres-mission' });
  while (carte.apres.etape !== 'ville') carte = faire(carte, actionParDefaut(carte));
  carte = faire(carte, { type: 'mission-suivante' });
  carte = faire(carte, { type: 'choisir-mission', offre: carte.campagne.offres[0].id });
  if (carte.campagne.voyage.route == null) carte = faire(carte, { type: 'choisir-route', route: 0 });
  const devant = (s, valeur) => {
    const e = structuredClone(carte);
    const w = e.campagne.voyage;
    w.position = 1;
    Object.assign(w.routes[w.route].cases[1], { genre: s.genre, faite: true });
    w.situation = { id: s.id };
    // Les tests se jugent sur la meilleure caractéristique : 12, ils passent tous ; -5, aucun.
    for (const p of e.campagne.personnages) Object.assign(p.profil, Object.fromEntries(['INI', 'FOR', 'SF', 'TIR', 'MEL', 'ROB'].map((k) => [k, valeur])));
    return e;
  };
  let marque = null;
  for (const s of donnees.rencontres.situations) {
    for (const [i, c] of s.choix.entries()) {
      for (const valeur of c.test ? [12, -5] : [12]) {
        const r = appliquer(devant(s, valeur), { type: 'repondre', joueur: 'j1', option: i }, donnees);
        if (r.evenements[0].type === 'refus') assert.ok(c.requiert, `${s.id} : ${r.evenements[0].raison}`);
        else {
          // Une situation se referme, ou en ouvre une autre.
          assert.equal(r.etat.campagne.voyage.situation?.id ?? null, (valeur > 0 || !c.test ? c.effets : c.echec).enchaine ?? null);
          const effets = valeur > 0 || !c.test ? c.effets : c.echec;
          assert.equal(r.etat.campagne.voyage.traits?.length ?? 0, effets.trait ? 1 : 0, s.id);
          if (effets.trait === 'negatif') marque = r.etat.campagne.voyage.traits;
        }
      }
    }
  }
  const retour = structuredClone(fini);
  retour.campagne.voyage = { tombes: [], tableau: {}, xp: {}, butin: 0, objets: [], traits: marque };
  const { traitsGagnes } = faire(retour, { type: 'apres-mission' }).apres;
  assert.ok(traitsGagnes.some((k) => k.perso === marque[0].perso && k.raison === 'une rencontre en route'));
});

test('rencontres : chaque classe a ses choix ; qui s\'avance gagne de l\'expérience et porte les suites', () => {
  for (const a of donnees.archetypes) {
    const n = donnees.rencontres.situations.flatMap((s) => s.choix).filter((c) => c.requiert?.classe?.includes(a.id)).length;
    assert.ok(n >= 4, `${a.id} : ${n} choix en route`);
  }
  let carte = faire(fini, { type: 'apres-mission' });
  while (carte.apres.etape !== 'ville') carte = faire(carte, actionParDefaut(carte));
  carte = faire(carte, { type: 'mission-suivante' });
  carte = faire(carte, { type: 'choisir-mission', offre: carte.campagne.offres[0].id });
  if (carte.campagne.voyage.route == null) carte = faire(carte, { type: 'choisir-route', route: 0 });
  carte = structuredClone(carte);
  const v = carte.campagne.voyage;
  v.position = 1;
  const [a, b] = partants(carte.campagne);
  Object.assign(a, { archetype: 'fossoyeur', classeChampion: null });
  b.archetype = b.classeChampion = 'tireur';
  // Sans ogre, le choix de l'ogre est fermé ; celui du fossoyeur est à lui seul.
  v.situation = { id: 'verger-oublie' };
  assert.match(appliquer(carte, { type: 'repondre', option: 1 }, donnees).evenements[0].raison, /Ogre/);
  v.situation = { id: 'ruines-ronces' };
  const role = donnees.rencontres.situations.find((s) => s.id === 'ruines-ronces').choix.findIndex((c) => c.requiert);
  assert.match(appliquer(carte, { type: 'repondre', option: role, perso: b.id }, donnees).evenements[0].raison, /ne peut pas/);
  assert.equal(faire(carte, { type: 'repondre', option: role, perso: a.id }).campagne.voyage.xp[a.id], donnees.rencontres.role.xp);
  // Un test raté retombe sur celui qu'on a désigné.
  v.situation = { id: 'moulin-noye' };
  b.profil.INI = -5;
  const apres = faire(carte, { type: 'repondre', option: 0, perso: b.id }).campagne.personnages;
  assert.ok(apres.find((p) => p.id === b.id).temporaires.some((k) => k.effets.MV === -1));
});

test('Peur du noir : -1 MÊL dans une mission de nuit, rien le jour', () => {
  const campagne = structuredClone(creerPartie(donnees, { graine: 'nuit', champions: 1 }).campagne);
  const p = campagne.personnages[0];
  p.traits = ['peur-du-noir'];
  const base = donnees.missions['mission-1'];
  const mel = (regle) => creerMission(donnees, { graine: 'nuit', campagne, definition: { ...base, id: 'essai', regle } }).combattants.find((u) => u.id === p.id).profil.MEL;
  const nuit = donnees.monde.reglesSpeciales.liste.find((r) => r.id === 'nuit');
  assert.equal(mel(nuit), Math.max(1, mel(null) - 1));
});
