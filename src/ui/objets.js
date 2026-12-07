// Les objets à l'écran : un nom en gras, et au survol ce que fait l'objet (arme, armure, objet
// divers, familier). Sert au marché, aux fiches du groupe, au butin et à la réserve.

const echapper = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const majuscule = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

/** Ce que fait un objet, en une ou deux lignes. */
export function descriptionObjet(donnees, id) {
  const arme = donnees.armes.find((a) => a.id === id);
  if (arme) {
    const force = /^\d+$/.test(String(arme.force)) ? `Force ${arme.force}` : `Force ${String(arme.force).replace('utilisateur', 'du porteur')}`;
    const tir = arme.type === 'tir' ? `, portée ${arme.portee} m` : '';
    return `${majuscule(arme.type === 'tir' ? 'arme de tir' : arme.type === 'naturelle' ? 'arme naturelle' : 'arme de corps à corps')}${tir}, ${force}.${arme.regles ? ` ${majuscule(arme.regles)}.` : ''}${arme.prix ? ` ${arme.prix} écus.` : ''}`;
  }
  const armure = donnees.armures.find((a) => a.id === id);
  if (armure) {
    const protection = armure.sauvegarde ? `sauvegarde ${armure.sauvegarde}+` : armure.bonus ? `+${armure.bonus} à la sauvegarde` : '';
    return `Protection${protection ? `, ${protection}` : ''}.${armure.regles ? ` ${majuscule(armure.regles)}.` : ''} ${armure.prix} écus.`;
  }
  const objet = (donnees.objets ?? []).find((o) => o.id === id);
  if (objet) return `${majuscule(objet.effet)}.${objet.v1 === 'oui' ? '' : ' Effet pas encore actif.'} ${objet.prix} écus.`;
  const familier = donnees.familiers.find((f) => f.id === id);
  if (familier) return `Familier ${familier.rarete} : ${familier.effet}.`;
  return '';
}

export function nomObjet(donnees, id) {
  return donnees.armes.find((a) => a.id === id)?.nom ?? donnees.armures.find((a) => a.id === id)?.nom
    ?? (donnees.objets ?? []).find((o) => o.id === id)?.nom ?? donnees.familiers.find((f) => f.id === id)?.nom ?? id;
}

/** Le nom en gras, avec ce que fait l'objet au survol. */
export const htmlObjet = (donnees, id) => `<b class="objet" title="${echapper(descriptionObjet(donnees, id))}">${echapper(nomObjet(donnees, id))}</b>`;
