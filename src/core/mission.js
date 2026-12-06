// Mise en place d'une mission de combat : règles recopiées dans l'état, carte, recrues du groupe,
// ennemis et déploiement. Tout le hasard passe par la graine de la partie.

import { graine as graineDe, Tirage } from './des.js';
import { lireListe, lireRegles, CARACTERISTIQUES } from './donnees.js';
import { genererCarte, normaliserTypes, positionsDeploiement } from './carte.js';
import { VERSION_ETAT, tourVide, demarrer } from './combat.js';

/** « deux-mains ; tirs:2:9 » → { 'deux-mains': [], tirs: ['2', '9'] }. */
export function lireCodes(texte) {
  return Object.fromEntries(lireRegles(texte).map(({ code, args }) => [code, args]));
}

/** Les règles utiles au combat, recopiées dans l'état pour que le moteur reste pur. */
export function preparerRegles(donnees) {
  const g = donnees.generationCartes;
  const objets = (lignes, champs) => Object.fromEntries(lignes.map((l) => [
    l.id, { ...Object.fromEntries(champs.map((c) => [c, l[c]])), codes: lireCodes(l.codes) },
  ]));
  return {
    combat: donnees.combat,
    cases: normaliserTypes(g.cases),
    etage: g.etage,
    hauteurDesYeux: donnees.combat.hauteurDesYeux,
    deploiement: g.deploiement,
    armes: objets(donnees.armes, ['id', 'nom', 'type', 'portee', 'force', 'regles']),
    armures: objets(donnees.armures, ['id', 'nom', 'sauvegarde', 'bonus', 'regles']),
  };
}

/** Côté de la carte selon le nombre de personnages du groupe. */
export function coteDeCarte(generation, nombre) {
  const ligne = generation.taille.find((t) => t.joueurs.includes(nombre));
  if (ligne) return ligne.cote;
  return nombre < generation.taille[0].joueurs[0] ? generation.taille[0].cote : generation.taille.at(-1).cote;
}

/** Budget de menace d'une mission pour un nombre de personnages donné. */
export function budgetDeMenace(mission, nombre) {
  const { budget, ecartParPersonnage } = mission.ennemis;
  return Math.round(budget * (1 + (ecartParPersonnage / 100) * (nombre - mission.effectifConseille)));
}

const profilDe = (ligne) => Object.fromEntries(CARACTERISTIQUES.map((c) => [c, ligne[c]]));

/**
 * Une recrue : un archétype commun, +1 à une caractéristique tirée au hasard (sans dépasser
 * le maximum de son peuple), un prénom et un surnom, l'équipement de départ.
 */
export function creerRecrue(t, donnees, archetype, pris = { prenoms: new Set(), surnoms: new Set() }) {
  const profil = profilDe(archetype);
  const max = donnees.maximums.find((m) => m.peuple === archetype.peuple);
  const possibles = donnees.combat.bonusRecrue.filter((c) => !max || profil[c] < max[c]);
  const bonus = possibles.length ? t.choisir(possibles) : null;
  if (bonus) profil[bonus] += 1;
  const libres = (liste, deja) => {
    const reste = liste.filter((x) => !deja.has(x));
    return reste.length ? reste : liste;
  };
  const prenom = t.choisir(libres(donnees.noms.prenoms, pris.prenoms));
  const surnom = t.choisir(libres(donnees.noms.surnoms, pris.surnoms));
  pris.prenoms.add(prenom);
  pris.surnoms.add(surnom);
  return { nom: prenom, surnom, archetype: archetype.id, metier: archetype.nom, profil, bonus, equipement: lireListe(archetype.equipement) };
}

function combattantDe(base, champs) {
  return {
    ...base, ...champs,
    pv: base.profil.PV, etat: 'debout', fuite: false, paradeUtilisee: false, tour: tourVide(),
  };
}

/**
 * Crée l'état de combat d'une mission. Options : graine, personnages (nombre de recrues, 2 à 6),
 * mission (identifiant dans data/missions.json), joueurs (humains qui se partagent les recrues).
 */
export function creerMission(donnees, options = {}) {
  const {
    graine = 'garnison',
    personnages = donnees.missions['mission-1'].effectifConseille,
    mission: idMission = 'mission-1',
    joueurs = [{ id: 'j1', nom: 'Joueur 1' }],
  } = options;
  const m = donnees.missions[idMission];
  if (!m) throw new Error(`mission inconnue : ${idMission}`);
  const nombre = Math.max(1, Math.min(6, Number(personnages) || 4));
  const t = new Tirage(graineDe(graine));
  const regles = preparerRegles(donnees);

  const { carte, bandes } = genererCarte(t, { cote: coteDeCarte(donnees.generationCartes, nombre), ...m.carte }, regles);

  // Le groupe : des recrues tirées parmi les archétypes communs, sans doublon tant que possible.
  const communs = donnees.archetypes.filter((a) => a.rarete === 'commun');
  const pris = { prenoms: new Set(), surnoms: new Set() };
  let sac = [];
  const groupe = [];
  for (let i = 0; i < nombre; i++) {
    if (!sac.length) sac = [...communs];
    const archetype = sac.splice(t.entre(0, sac.length - 1), 1)[0];
    groupe.push(creerRecrue(t, donnees, archetype, pris));
  }

  // Les ennemis : un budget de menace calibré pour l'effectif conseillé, qui gagne ou perd un
  // pourcentage par personnage d'écart. Le chef et les ennemis obligatoires d'abord, puis la troupe
  // tant que le budget le permet.
  const ligne = (id) => {
    const e = donnees.ennemis.find((x) => x.id === id);
    if (!e) throw new Error(`ennemi inconnu : ${id}`);
    return e;
  };
  const ennemis = [ligne(m.ennemis.chef), ...(m.ennemis.obligatoires ?? []).map(ligne)];
  const budget = budgetDeMenace(m, nombre);
  let depense = ennemis.reduce((total, e) => total + e.menace, 0);
  const troupe = ligne(m.ennemis.troupe);
  while (depense + troupe.menace <= budget) {
    ennemis.push(troupe);
    depense += troupe.menace;
  }

  const placesJoueurs = positionsDeploiement(carte, regles, [bandes.joueurs[0], bandes.joueurs[0] + 1, bandes.joueurs[1]], groupe.length);
  const placesEnnemis = positionsDeploiement(carte, regles, [bandes.ennemis[1], bandes.ennemis[1] - 1, bandes.ennemis[0]], ennemis.length);

  const combattants = [];
  groupe.forEach((r, i) => {
    combattants.push(combattantDe(r, {
      id: `p${i + 1}`, camp: 'joueurs', joueur: joueurs[i % joueurs.length].id, comportement: null, ...placesJoueurs[i],
    }));
  });
  const compte = (id) => ennemis.filter((x) => x.id === id).length;
  const numeros = {};
  ennemis.forEach((e, i) => {
    numeros[e.id] = (numeros[e.id] ?? 0) + 1;
    const nomEnnemi = compte(e.id) > 1 ? `${e.nom} ${numeros[e.id]}` : e.nom;
    combattants.push(combattantDe({
      nom: nomEnnemi, surnom: '', archetype: e.id, metier: e.faction,
      profil: profilDe(e), bonus: null, equipement: lireListe(e.equipement),
    }, { id: `e${i + 1}`, camp: 'ennemis', joueur: null, comportement: e.comportement, ...placesEnnemis[i] }));
  });

  const etat = {
    version: VERSION_ETAT,
    graine: String(graine),
    alea: t.alea,
    mission: {
      id: idMission, nom: m.nom, lieu: m.lieu, objectif: m.objectif, difficulte: m.difficulte,
      effectifConseille: m.effectifConseille, recompense: m.recompense,
    },
    regles,
    carte,
    bandes,
    joueurs: joueurs.map((j) => ({ id: j.id, nom: j.nom })),
    combattants,
    round: 1,
    camp: 'joueurs',
    phase: 'recuperation',
    attente: 'auto',
    file: [],
    choix: null,
    prets: {},
    replis: {},
    butin: 0,
    issue: null,
  };
  return demarrer(etat);
}
