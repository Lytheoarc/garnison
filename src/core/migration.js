// Sauvegardes d'avant : une campagne commencée avec d'anciennes règles se remet au format du jour
// quand on la charge. Chaque changement de format ajoute une étape ; `campagne.format` dit où elle en
// est. Une partie remise à niveau prend aussi les règles du jour, même au milieu d'un combat.

import { preparerRegles } from './mission.js';
import { capacitesDeDepart } from './capacites.js';
import { recalculerProfil } from './effets.js';

/** Les classes retirées le 12 décembre, et celle que prennent leurs personnages. */
const CLASSES_RETIREES = {
  'jeune-loup': 'spadassin', ecorcheuse: 'spadassin', halfelin: 'chasseur', saltimbanque: 'chasseur', apothicaire: 'hospitaliere', ratier: 'fossoyeur',
};
/** Les objets et les créatures qui ont changé de nom ou disparu. */
const RENOMMES = { antidote: 'herbes-de-soin', 'venin-noir': 'huile-d-affutage', 'fleur-noire': 'fil-de-maitre', terrier: 'limier' };
const EFFETS_RETIRES = ['saigne', 'poison', 'venin', 'sans-parade', 'sans-fuite'];

/** Remplace, partout dans l'état, les textes qui sont exactement un ancien identifiant. */
function renommerPartout(objet, noms) {
  for (const [cle, valeur] of Object.entries(objet)) {
    if (typeof valeur === 'string') { if (Object.hasOwn(noms, valeur)) objet[cle] = noms[valeur]; }
    else if (valeur && typeof valeur === 'object') renommerPartout(valeur, noms);
  }
}

const ETAPES = [
  // 1 · Un seul nom par personnage : les surnoms du départ s'effacent (ils se gagnent désormais) et
  // le visage, qui en dépendait, est fixé une fois pour toutes.
  (etat) => {
    const gens = [...etat.campagne.personnages, ...etat.combattants.filter((u) => u.camp === 'joueurs')];
    for (const p of gens) {
      p.visage ??= `${p.nom}|${p.surnom ?? ''}`;
      p.surnom = '';
    }
  },
  // 2 · Quinze classes, plus de métiers, ni saignement ni poison. Un personnage d'une classe retirée
  // garde ses caractéristiques et son expérience ; ses capacités deviennent celles de sa nouvelle classe.
  (etat, donnees, regles) => {
    const c = etat.campagne;
    delete c.classesOuvertes;
    if (etat.apres?.choix) etat.apres.choix = etat.apres.choix.filter((k) => k.type !== 'classe' || k.resolu != null);
    const { carte, regles: anciennes, ...reste } = etat;
    renommerPartout(reste, RENOMMES);
    const gens = [...c.personnages, ...(c.garnison ?? []), ...etat.combattants.filter((u) => u.camp === 'joueurs')];
    for (const p of gens) {
      delete p.classe;
      const avant = p.classeChampion ?? p.archetype;
      p.archetype = CLASSES_RETIREES[p.archetype] ?? p.archetype;
      if (p.classeChampion) p.classeChampion = CLASSES_RETIREES[p.classeChampion] ?? p.classeChampion;
      const classe = donnees.archetypes.find((a) => a.id === (p.classeChampion ?? p.archetype));
      if (classe) p.metier = classe.nom;
      if (p.effets) p.effets = p.effets.filter((e) => !EFFETS_RETIRES.includes(e.type));
      const connues = new Set(Object.values(regles.capacites).filter((k) => k.archetype === classe?.id).map((k) => k.id));
      const siennes = (p.capacites ?? []).filter((k) => regles.capacites[k.id]?.archetype !== 'competence' && regles.capacites[k.id]?.archetype !== 'objet' && regles.capacites[k.id]?.archetype !== 'familier');
      if (p.capacites && (CLASSES_RETIREES[avant] || siennes.some((k) => !connues.has(k.id)))) {
        const debloquees = siennes.filter((k) => k.debloquee).length;
        const nouvelles = capacitesDeDepart(regles, classe.id, false).map((k, i) => ({ ...k, debloquee: k.debloquee || i < debloquees }));
        p.capacites = [...(p.base ? nouvelles : nouvelles.map(({ id, debloquee }) => ({ id, debloquee }))), ...p.capacites.filter((k) => !siennes.includes(k))];
      }
      if (p.base) recalculerProfil(p, regles);
    }
  },
  // 3 · Les quêtes ont un palier : les missions déjà proposées prennent celui de leur distance.
  (etat) => {
    const c = etat.campagne;
    for (const m of [...(c.offres ?? []), ...(c.voyage?.mission ? [c.voyage.mission] : [])]) m.palier ??= ['novice', 'intermediaire', 'avance'][Math.min(3, m.anneau ?? 1) - 1];
  },
  // 4 · Un mètre de mouvement de moins pour tout le monde. Un porteur de caisse en cours de combat
  // garde le malus du jour où il l'a prise.
  (etat) => {
    const gens = [...etat.campagne.personnages, ...(etat.campagne.garnison ?? []), ...etat.combattants];
    for (const p of gens) for (const profil of [p.profil, p.base]) if (profil?.MV > 0) profil.MV = Math.max(1, profil.MV - 1);
  },
  // 5 · Les armes de qualité de la Forge deviennent des armes au premier cran.
  (etat) => {
    for (const p of [...etat.campagne.personnages, ...(etat.campagne.garnison ?? []), ...etat.combattants]) {
      for (const id of p.qualite ?? []) if (p.equipement.includes(id)) p.equipement.splice(p.equipement.indexOf(id), 1, `${id}+1`);
      delete p.qualite;
    }
  },
  // 6 · Le camp se fonde après la première mission gagnée. Une campagne plus avancée a déjà le sien ;
  // une première mission en cours pourra fonder le sien.
  (etat) => {
    const enCours = etat.campagne.numero === 1 && (etat.mode ?? 'combat') === 'combat';
    if (etat.campagne.ville) etat.campagne.ville.fondee = !enCours;
    if (etat.mission) etat.mission.fondation = enCours;
  },
];

/** Le format d'une campagne créée aujourd'hui. */
export const FORMAT = ETAPES.length;

/** Remet au format du jour l'état qu'on vient de lire (il n'est encore partagé avec personne). */
export function migrer(etat, donnees) {
  const depuis = etat.campagne?.format ?? 0;
  if (!etat.campagne || !donnees) {
    if (etat.campagne && depuis < FORMAT) throw new Error('sauvegarde d\'une version précédente');
    return etat;
  }
  // Même au bon format, une partie rechargée prend les règles et les chiffres du jour.
  const regles = preparerRegles(donnees);
  for (const etape of ETAPES.slice(depuis)) etape(etat, donnees, regles);
  etat.regles = regles;
  etat.campagne.format = FORMAT;
  return etat;
}
