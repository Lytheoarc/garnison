// Ce que l'équipement change au dessin d'un personnage (12 décembre) : sans armure, une classe de
// joueur n'a que son linge ; l'armure légère lui rend la tenue de sa classe, l'armure lourde la
// couvre de fer ; chaque cran de la Forge ajoute du métal clair, une cape, des dorures. Les réglages
// sont dans data/skins.json, bloc `tenue`. Les ennemis gardent l'habit de leur skin.

import { baseDe, cranDe } from '../core/ameliorations.js';

const ARMURES = ['armure-legere', 'armure-lourde', 'maille-de-fer-roc'];

/** Le plus haut cran porté d'un objet de base, ou null s'il n'est pas porté. */
function cranPorte(equipement, ...bases) {
  const crans = equipement.filter((id) => bases.includes(baseDe(id))).map(cranDe);
  return crans.length ? Math.max(...crans) : null;
}

/** Les couleurs d'un cran : un fer plus clair, puis des garnitures dorées. */
export function couleursDuCran(tenue, c, cran) {
  return { ...c, metal: tenue.metal[cran] || c.metal, accent: tenue.dorure[cran] || c.accent };
}

/**
 * Le skin tel que l'équipement l'habille, et ses couleurs : { skin, couleurs, casque }.
 * `casque` : le cran du casque porté, ou null.
 */
export function habiller(skins, skin, couleurs, equipement) {
  const { tenue } = skins;
  const casque = cranPorte(equipement, 'casque');
  if (skin.genre !== 'humanoide') return { skin, couleurs, casque };
  const armure = cranPorte(equipement, ...ARMURES);
  let s = { ...skin, extras: [...(skin.extras ?? [])] };
  let c = couleurs;
  if (skin.evolue) {
    // La tête que donne un casque ne se porte qu'avec un casque.
    if (s.tete === 'casque' && casque == null) s.tete = 'nu';
    if (armure == null) {
      const { sansArmure } = tenue;
      s = { ...s, habit: sansArmure.habits[skin.habit] ?? sansArmure.habit, tete: sansArmure.tetes[s.tete] ?? s.tete, extras: s.extras.filter((x) => sansArmure.extrasGardes.includes(x)) };
      if (s.habit === 'linge') c = { ...c, tissu: tenue.linge };
    }
  }
  if (armure) {
    s.extras = [...new Set([...s.extras, ...tenue.extrasDuCran.slice(0, armure + 1).flat()])];
    // La cape garde la couleur du personnage, les dorures sont pour le métal.
    c = { ...couleursDuCran(tenue, c, armure), cape: couleurs.accent };
  }
  if (casque) s.tete = tenue.casques[casque];
  return { skin: s, couleurs: c, casque };
}
