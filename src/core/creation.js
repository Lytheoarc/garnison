// Création des personnages (13 décembre). Un joueur choisit le nom, la classe, l'apparence, la
// caractéristique qui reçoit le +1 de départ et une partie de ses traits ; le sort tire le reste. Les
// choix servent au lancement d'une campagne (mission.creerMission, option champions) et, à
// plusieurs, au premier tour de la première mission : chacun y refait son champion. Les nombres
// viennent de data/creation.json, les apparences de data/skins.json.

import { graine as graineDe, Tirage } from './des.js';
import { refus } from './regles.js';
import { ouvrir, fermer } from './combat.js';
import { archetypesDeChampion, combattantDeCampagne, creerRecrue, profilDe } from './mission.js';
import { personnageDe, traitsDuGenre } from './campagne.js';
import { nomPropre } from './noms.js';

const LISTES = { etoffe: 'etoffes', peau: 'peaux', cheveux: 'cheveux', coupe: 'coupes', barbe: 'barbes' };

/** Les caractéristiques qui peuvent recevoir le +1 de départ : pas celles déjà au maximum du peuple. */
export function bonusPossibles(donnees, archetype) {
  const profil = profilDe(archetype);
  const max = donnees.maximums.find((m) => m.peuple === archetype.peuple);
  return donnees.combat.bonusRecrue.filter((c) => !max || profil[c] < max[c]);
}

/** L'apparence choisie, réduite à ce que data/skins.json propose ; null si rien n'est choisi. */
function lireApparence(donnees, brut) {
  const propre = {};
  for (const [cle, nom] of Object.entries(LISTES)) {
    const liste = donnees.skins.apparence[nom];
    const v = brut?.[cle];
    // Une couleur est un rang dans sa liste, une coupe ou une barbe un identifiant.
    if (liste[0].id ? liste.some((k) => k.id === v) : Number.isInteger(v) && v >= 0 && v < liste.length) propre[cle] = v;
  }
  return Object.keys(propre).length ? propre : null;
}

/**
 * Les choix d'un joueur, vérifiés : { archetype, nom, bonus, traits: { positif, negatif }, apparence }.
 * `brut` : un identifiant de classe, ou { archetype, nom, bonus, qualite, defaut, etoffe, peau,
 * cheveux, coupe, barbe }. Ce qui manque ou n'existe pas reste au sort (null, '' ou liste vide).
 */
export function lireChoix(donnees, regles, brut) {
  const k = brut && typeof brut === 'object' ? brut : { archetype: brut };
  const trait = (genre, id) => traitsDuGenre(donnees, genre).filter((x) => x.id === id).map((x) => x.id).slice(0, donnees.creation.choisis[genre]);
  return {
    archetype: archetypesDeChampion(donnees, regles).find((a) => a.id === k.archetype)?.id ?? null,
    nom: nomPropre(k.nom),
    bonus: donnees.combat.bonusRecrue.includes(k.bonus) ? k.bonus : null,
    traits: { positif: trait('positif', k.qualite), negatif: trait('negatif', k.defaut) },
    apparence: lireApparence(donnees, k),
  };
}

/**
 * Pourquoi ce champion ne peut plus être refait, ou null. On crée son personnage au tout début de la
 * campagne : premier tour de la première mission, tant qu'il n'a encore rien fait.
 */
export function pourquoiPasCreer(etat, persoId) {
  const c = etat.campagne;
  const p = c?.personnages.find((k) => k.id === persoId);
  const u = etat.combattants?.find((k) => k.id === persoId);
  if (!p || !u || p.role !== 'champion') return 'ce champion est inconnu';
  if (c.numero !== 1 || (etat.mode ?? 'combat') !== 'combat' || etat.issue || etat.round !== 1 || etat.camp !== 'joueurs') return 'un personnage se crée avant de partir pour la première mission';
  if (etat.prets[u.joueur] || !['recuperation', 'charges', 'mouvement'].includes(etat.phase)) return 'la mission a commencé';
  return Object.values(u.tour).some(Boolean) || u.pv < u.profil.PV || u.etat !== 'debout' ? `${u.nom} a déjà agi` : null;
}

/**
 * Un joueur refait son champion : même place, mêmes suivants, même bourse. Le sort de ce
 * personnage vient de la graine de la campagne : le refaire dix fois donne dix fois les mêmes dés.
 */
export function creerPersonnage(etat, action, donnees) {
  if (!donnees) return refus(etat, 'les tables de la création manquent');
  const raison = pourquoiPasCreer(etat, action.perso);
  if (raison) return refus(etat, raison);
  const avant = etat.campagne.personnages.find((p) => p.id === action.perso);
  if (action.joueur && avant.joueur !== action.joueur) return refus(etat, `${avant.nom} est mené par un autre joueur`);
  const { regles } = etat;
  const choix = lireChoix(donnees, regles, action);
  const archetype = donnees.archetypes.find((a) => a.id === (choix.archetype ?? avant.archetype));
  const autres = etat.campagne.personnages.filter((p) => p.id !== avant.id).map((p) => p.nom);
  const t = new Tirage(graineDe(`${etat.campagne.graine}|${avant.id}`));
  const recrue = creerRecrue(t, donnees, archetype, { prenoms: new Set(autres) }, choix);
  const x = ouvrir(etat);
  const { personnages } = x.s.campagne;
  const neuf = personnageDe(t, donnees, regles, recrue, { id: avant.id, siege: avant.siege, joueur: avant.joueur, role: 'champion', toutes: avant.capacites.every((k) => k.debloquee) });
  personnages[personnages.findIndex((p) => p.id === avant.id)] = neuf;
  const i = x.s.combattants.findIndex((u) => u.id === avant.id);
  const { q, r } = x.s.combattants[i];
  x.s.combattants[i] = combattantDeCampagne(t, donnees, regles, null, neuf, { q, r });
  x.ev.push({ type: 'personnage-cree', perso: neuf.id, avant: avant.nom, nom: neuf.nom, classe: neuf.metier });
  return fermer(x);
}

/**
 * Un personnage tiré au sort, prêt à être retouché : les mêmes choix que fait un joueur.
 * `pris` : les classes et les noms déjà dans le groupe, évités tant qu'il en reste.
 */
export function choixAuSort(t, donnees, regles, pris = { classes: [], noms: [] }) {
  const un = (liste, deja = []) => {
    const libres = liste.filter((k) => !deja.includes(k));
    return t.choisir(libres.length ? libres : liste);
  };
  const classes = archetypesDeChampion(donnees, regles);
  const archetype = un(classes.map((a) => a.id), pris.classes);
  const { apparence } = donnees.skins;
  return {
    archetype,
    nom: un(donnees.noms.prenoms, pris.noms),
    bonus: un(bonusPossibles(donnees, classes.find((a) => a.id === archetype))),
    qualite: un(traitsDuGenre(donnees, 'positif')).id,
    defaut: un(traitsDuGenre(donnees, 'negatif')).id,
    etoffe: t.entre(0, apparence.etoffes.length - 1),
    peau: t.entre(0, apparence.peaux.length - 1),
    cheveux: t.entre(0, apparence.cheveux.length - 1),
    coupe: null,
    barbe: null,
  };
}

/** Les choix qui redonnent un champion tel qu'il est : de quoi ouvrir sa création. */
export function choixDe(donnees, p) {
  const trait = (genre) => traitsDuGenre(donnees, genre).find((k) => p.traits.includes(k.id))?.id ?? null;
  return {
    archetype: p.archetype, nom: p.nom, bonus: p.bonus, qualite: trait('positif'), defaut: trait('negatif'),
    etoffe: null, peau: null, cheveux: null, coupe: null, barbe: null, ...p.apparence,
  };
}
