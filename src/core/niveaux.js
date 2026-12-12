// Niveaux des personnages, de 1 à 9, en trois paliers (novice, intermédiaire, avancé). Un niveau ne
// s'achète pas : il se lit sur l'expérience et sur les caractéristiques gagnées depuis l'archétype,
// et c'est le plus haut des deux qui compte (data/apres-mission.json, niveaux).

import { CARACTERISTIQUES } from './donnees.js';

/** Le rang atteint dans une liste de seuils croissants : 1 pour le premier. */
const rang = (seuils, valeur) => Math.max(1, seuils.filter((s) => valeur >= s).length);

/** Ce qu'un personnage a gagné en caractéristiques depuis son archétype (les pertes ne comptent pas). */
function gainsDeProfil(donnees, p) {
  const base = donnees.archetypes.find((a) => a.id === p.archetype);
  if (!base) return 0;
  return CARACTERISTIQUES.reduce((t, c) => t + Math.max(0, (p.profil[c] ?? 0) - base[c]), 0);
}

/** Le palier d'un niveau : { id, nom, niveaux }. */
const palierDuNiveau = (donnees, niveau) => donnees.apresMission.niveaux.paliers.find((k) => niveau <= k.niveaux[1]) ?? donnees.apresMission.niveaux.paliers.at(-1);

/** Niveau d'un personnage de campagne : { niveau, palier, prochain } (`prochain` : l'expérience du niveau suivant, ou null). */
export function niveauDe(donnees, p) {
  const N = donnees.apresMission.niveaux;
  const niveau = Math.max(rang(N.experience, p.xp ?? 0), rang(N.caracteristiques, gainsDeProfil(donnees, p)));
  return { niveau, palier: palierDuNiveau(donnees, niveau), prochain: N.experience[niveau] ?? null };
}
