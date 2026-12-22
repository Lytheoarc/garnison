// Les objets à l'écran : un nom en gras, et au survol ce que fait l'objet (arme, armure, objet
// divers, familier), précédé de son icône dessinée (colonne `icone` des données). Sert au marché, à
// l'inventaire, aux fiches du groupe, au butin et à la réserve.

import { echapper } from './forme.js';
import { baseDe, cranDe } from '../core/ameliorations.js';
import { GLYPHES, svgIcone } from '../render/icones.js';

/** Le cran d'un objet forgé, en chiffres romains. */
export const CHIFFRES_DE_CRAN = ['', 'I', 'II', 'III'];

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

/** La ligne de données d'un objet : arme, armure, objet divers ou familier. */
const ligneObjet = (donnees, id) => donnees.armes.find((a) => a.id === id) ?? donnees.armures.find((a) => a.id === id)
  ?? (donnees.objets ?? []).find((o) => o.id === id) ?? donnees.familiers.find((f) => f.id === id);

/** Le rayon d'un objet, sur une fiche : corps à corps, tir, protection, ou le sac. */
export function rayonDe(donnees, id) {
  const arme = donnees.armes.find((a) => a.id === id);
  if (arme) return arme.type === 'tir' ? 'tir' : 'melee';
  return donnees.armures.some((a) => a.id === id) ? 'protection' : 'objet';
}

export function nomObjet(donnees, id) {
  return ligneObjet(donnees, id)?.nom ?? id;
}

/** L'icône, puis le nom en gras, avec ce que fait l'objet au survol. */
export function htmlObjet(donnees, id) {
  const icone = ligneObjet(donnees, id)?.icone;
  const cran = cranDe(id);
  // Un objet forgé : son icône porte ses chevrons, son nom reste celui de l'objet de base.
  const dessin = GLYPHES[icone] ? `<span class="case-icone${cran ? ` cran-${cran}` : ''}">${svgIcone(icone, 'icone icone-objet')}</span>` : '';
  return `<b class="objet${cran ? ` forge-${cran}` : ''}" title="${echapper(descriptionObjet(donnees, id))}">${dessin}${echapper(nomObjet(donnees, baseDe(id)))}${cran ? ` <span class="cran">${CHIFFRES_DE_CRAN[cran]}</span>` : ''}</b>`;
}

/**
 * Une case : l'image en couleur d'un objet dans son carré, et au survol son nom et ce qu'il fait.
 * Sans identifiant, la case est vide. L'image est peinte une fois la case dans la page (peindreVignettes).
 */
export function caseObjet(donnees, id, cote = 56) {
  if (!id) return '<span class="case vide"></span>';
  const cran = cranDe(id);
  const nom = `${nomObjet(donnees, baseDe(id))}${cran ? ` ${CHIFFRES_DE_CRAN[cran]}` : ''}`;
  return `<span class="case${cran ? ` forge-${cran}` : ''}" title="${echapper(`${nom} : ${descriptionObjet(donnees, id)}`)}"><canvas aria-hidden="true" data-vignette="${echapper(baseDe(id))}" data-cran="${cran}" data-glyphe="${echapper(ligneObjet(donnees, id)?.icone ?? '')}" data-cote="${cote}"></canvas>${cran ? `<span class="cran">${CHIFFRES_DE_CRAN[cran]}</span>` : ''}</span>`;
}
