// Campagne (étape 9) : ce qui dure d'une mission à l'autre. Un champion par siège de joueur et ses
// suivants, avec leur expérience, leurs progressions, compétences, traits, séquelles, familier et
// classe ; la bourse d'écus de chaque joueur ; le stock de la ville ; le cimetière. Un combat se
// crée à partir de la campagne (mission.js) et l'après-mission la met à jour (apres-mission.js).

import { CARACTERISTIQUES, lireListe } from './donnees.js';
import { capacitesDeDepart } from './capacites.js';
import { tablesAtouts, atoutsDe } from './atouts.js';
import { FORMAT } from './migration.js';

/** Les traits qu'un tirage peut donner, d'un genre ('positif' ou 'negatif'). */
export const traitsDuGenre = (donnees, genre) => donnees.traits.filter((t) => t.genre === genre && t.tirage === 'oui');

/** Tire `combien` traits d'un genre, sans doublon avec ceux qu'il a déjà. */
function tirerTraits(t, donnees, genre, combien, deja = []) {
  const pris = [];
  for (let i = 0; i < combien; i++) {
    const libres = traitsDuGenre(donnees, genre).filter((x) => !deja.includes(x.id) && !pris.includes(x.id));
    if (!libres.length) break;
    pris.push(t.choisir(libres).id);
  }
  return pris;
}

/** Un personnage de campagne à partir d'une recrue (voir mission.creerRecrue). */
export function personnageDe(t, donnees, regles, recrue, { id, siege, joueur, role, champion = null, toutes = false }) {
  const archetype = donnees.archetypes.find((a) => a.id === recrue.archetype);
  const depart = donnees.apresMission.traits.depart;
  // Les traits choisis à la création d'abord (creation.js), puis ceux que le sort tire.
  const traits = ['positif', 'negatif'].flatMap((genre) => {
    const choisis = recrue.traitsChoisis?.[genre] ?? [];
    return [...choisis, ...tirerTraits(t, donnees, genre, depart[genre] - choisis.length, choisis)];
  });
  const p = {
    id, siege, joueur, role, champion,
    nom: recrue.nom, surnom: recrue.surnom, visage: recrue.visage, archetype: recrue.archetype, metier: recrue.metier, peuple: archetype?.peuple ?? 'humain',
    bonus: recrue.bonus, profil: { ...recrue.profil }, equipement: [...recrue.equipement],
    xp: 0, progressions: 0, competences: [], traits, sequelles: [], temporaires: [], familier: null, yeuxPerdus: 0,
    missions: 0, victoires: 0, abattus: 0, etat: 'actif',
    ...(recrue.apparence ? { apparence: { ...recrue.apparence } } : {}),
  };
  if (role === 'champion') p.capacites = capacitesDeDepart(regles, recrue.archetype, toutes).map(({ id: c, debloquee }) => ({ id: c, debloquee }));
  return p;
}

/**
 * Nouvelle campagne. `groupe` : [{ champion: recrue, suivants: [recrue] }], un élément par siège.
 * `fondee` : faux quand la campagne s'ouvre par la mission qui fonde le camp (fondation.js).
 * Chaque joueur part avec la bourse de ses personnages (2D6 écus chacun pour les archétypes actuels).
 */
export function creerCampagne(t, donnees, regles, groupe, { joueurs = [{ id: 'j1', nom: 'Joueur 1' }], toutes = false, graine = 'garnison', mission = 'mission-1', fondee = true } = {}) {
  const personnages = [];
  const bourses = {};
  let n = 0;
  groupe.forEach(({ champion, suivants }, i) => {
    const siege = i + 1;
    const joueur = joueurs[i % joueurs.length].id;
    const c = personnageDe(t, donnees, regles, champion, { id: `p${++n}`, siege, joueur, role: 'champion', toutes });
    personnages.push(c);
    for (const r of suivants) personnages.push(personnageDe(t, donnees, regles, r, { id: `p${++n}`, siege, joueur, role: 'suivant', champion: c.id }));
    bourses[siege] = personnages.filter((p) => p.siege === siege)
      .reduce((somme, p) => somme + t.lancer(donnees.archetypes.find((a) => a.id === p.archetype)?.bourse || 'D6'), 0);
  });
  const depart = donnees.economie.depart ?? {};
  return {
    format: FORMAT,
    graine: String(graine),
    mission,
    numero: 1,
    personnages,
    sieges: groupe.map((_, i) => ({ numero: i + 1, joueur: joueurs[i % joueurs.length].id })),
    joueurs: joueurs.map((j) => ({ id: j.id, nom: j.nom })),
    bourses,
    stock: { B: 0, P: 0, F: 0, V: 0, R: 0, ...depart },
    ville: { batiments: {}, chantiers: [], niveau: 'camp', fondee },
    garnison: [],
    cimetiere: [],
    reserve: [],
    recrues: 0,
    enAttente: [],
    desEnPlus: 0,
    prochainId: n + 1,
  };
}

/** Les personnages qui partent en mission : vivants et libres, siège par siège, le champion d'abord. */
export function partants(campagne) {
  // Ceux qui sont tombés pendant le trajet en cours ne combattent plus jusqu'au retour.
  const tombes = campagne.voyage?.tombes ?? [];
  // Les suivants disponibles, sans champion, restent en ville.
  const libres = campagne.personnages.filter((p) => p.etat === 'actif' && !tombes.includes(p.id) && (p.role !== 'suivant' || p.champion));
  return [...libres].sort((a, b) => a.siege - b.siege || (a.role === 'champion' ? -1 : 0) - (b.role === 'champion' ? -1 : 0) || Number(a.id.slice(1)) - Number(b.id.slice(1)));
}

/** Maximums du peuple d'un personnage. */
export const maximumsDe = (donnees, perso) => donnees.maximums.find((m) => m.peuple === perso.peuple) ?? null;

/**
 * Profil et atouts d'un personnage pour une mission : son profil de campagne, plus traits,
 * compétences, familier, séquelles et blessures temporaires. La vieille blessure se tire ici.
 * Rend { profil, atouts, notes }.
 */
export function profilDeMission(t, donnees, perso) {
  const { atouts, profil: mods } = atoutsDe(perso, tablesAtouts(donnees));
  const profil = { ...perso.profil };
  for (const [c, v] of Object.entries(mods)) profil[c] += v;
  const notes = [];
  for (const tmp of perso.temporaires ?? []) {
    for (const [k, v] of Object.entries(tmp.effets)) {
      if (CARACTERISTIQUES.includes(k)) profil[k] += v;
      else atouts[k] = 1;
    }
    notes.push(`${perso.nom} : ${tmp.texte}`);
  }
  if (atouts['vieille-blessure']) {
    const de = t.d6();
    if (de === 1) {
      profil.MV -= 1;
      profil.INI -= 1;
      notes.push(`${perso.nom} : sa vieille blessure se réveille (1 au dé), -1 MV et -1 INI pour cette mission`);
    }
  }
  for (const c of CARACTERISTIQUES) profil[c] = Math.max(c === 'TIR' ? 0 : 1, profil[c]);
  return { profil, atouts, notes };
}

/**
 * La piste d'expérience d'un personnage, comme sur une feuille de bande : les cases qui
 * donnent quelque chose, dans l'ordre. Un jet de progression à chaque palier ; un champion a en plus
 * ses cases de capacité (data/apres-mission.json, casesDeCapacite).
 */
export function pisteDe(donnees, perso) {
  const cfg = donnees.apresMission;
  const capa = perso.capacites ? cfg.casesDeCapacite : null;
  const cases = [];
  let decalage = 0;
  let numero = 0;
  cfg.paliers.forEach((xp, i) => {
    const ici = xp + decalage;
    cases.push({ xp: ici, type: 'progression', numero: i + 1 });
    if (capa?.apresLesPaliers.includes(i + 1)) {
      numero += 1;
      cases.push({ xp: ici + 1, type: 'capacite', numero });
      if (capa.ajoutees) decalage += 1;
    }
  });
  return cases.sort((p, q) => p.xp - q.xp);
}

/** Les familles de compétences d'un personnage (celles de son archétype). */
export function famillesDe(donnees, perso) {
  return lireListe(donnees.archetypes.find((a) => a.id === perso.archetype)?.familles);
}
