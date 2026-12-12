// Sauvegardes d'avant : une campagne commencée avec d'anciennes règles se remet au format du jour
// quand on la charge. Chaque changement de format ajoute une étape ; `campagne.format` dit où elle en est.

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
];

/** Le format d'une campagne créée aujourd'hui. */
export const FORMAT = ETAPES.length;

/** Remet au format du jour l'état qu'on vient de lire (il n'est encore partagé avec personne). */
export function migrer(etat) {
  if (!etat.campagne) return etat;
  for (const etape of ETAPES.slice(etat.campagne.format ?? 0)) etape(etat);
  etat.campagne.format = FORMAT;
  return etat;
}
