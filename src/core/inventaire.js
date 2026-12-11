// Inventaire (V2, 11 décembre) : l'équipement de chaque personnage et la réserve commune de la
// garnison. Entre deux missions (marché et ville), on prend un objet à la réserve, on l'y range,
// ou on le donne à un autre personnage. Aucune limite d'emplacement pour l'instant (décision de
// Lytheo, 11 décembre) : un personnage porte tout ce qu'on lui donne, un seul familier.

/** Les armes naturelles (morsure…) font partie du corps : elles ne se rangent pas. */
export const naturelle = (donnees, id) => donnees.armes.find((a) => a.id === id)?.type === 'naturelle';
const estFamilier = (donnees, id) => donnees.familiers.some((f) => f.id === id);
const present = (c, id) => c.personnages.find((p) => p.id === id && p.etat === 'actif');

/**
 * Déplace un objet : de la réserve à un personnage (`de` vide), d'un personnage à la réserve
 * (`vers` vide), ou d'un personnage à un autre. Modifie la campagne reçue (une copie, dans le
 * moteur) ; rend la raison d'un refus, ou null. Rien ne bouge quand c'est refusé.
 */
export function deplacerObjet(donnees, c, { objet, de = null, vers = null }) {
  if (de === vers) return 'il est déjà à sa place';
  const source = de ? present(c, de) : null;
  const cible = vers ? present(c, vers) : null;
  if ((de && !source) || (vers && !cible)) return 'personnage absent ou inconnu';
  const familier = estFamilier(donnees, objet);
  if (source) {
    if (familier ? source.familier !== objet : !source.equipement.includes(objet)) return `${source.nom} n'a pas cet objet`;
    if (naturelle(donnees, objet)) return 'cela ne se range pas';
  } else if (!c.reserve.includes(objet)) return "cet objet n'est pas à la réserve";
  if (cible && familier && cible.familier) return `${cible.nom} a déjà un familier`;

  if (!source) c.reserve.splice(c.reserve.indexOf(objet), 1);
  else if (familier) source.familier = null;
  else source.equipement.splice(source.equipement.indexOf(objet), 1);
  if (!cible) c.reserve.push(objet);
  else if (familier) cible.familier = objet;
  else cible.equipement.push(objet);
  return null;
}
