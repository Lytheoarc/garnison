// Atouts d'un personnage : ce que ses compétences, ses traits, son familier, ses séquelles et sa
// classe changent, en combat comme après la mission. Ils se calculent à la création d'un combat à
// partir de la campagne et se rangent sur le combattant (u.atouts) : le moteur de combat lit ces
// codes sans avoir besoin des tables.

import { lireRegles, CARACTERISTIQUES } from './donnees.js';

/** Valeur d'un atout : un nombre (1 pour un simple drapeau), un texte (« 2D6 », une faction), ou 0. */
export const atout = (u, code) => u?.atouts?.[code] ?? 0;
export const aAtout = (u, code) => Boolean(u?.atouts?.[code]);

const ENTIER = /^-?\d+$/;

/** Les tables qui donnent des atouts, chacune indexée par id. */
export function tablesAtouts(donnees) {
  const index = (lignes) => Object.fromEntries((lignes ?? []).map((l) => [l.id, l]));
  return {
    competences: index(donnees.competences),
    traits: index(donnees.traits),
    familiers: index(donnees.familiers),
    sequelles: index(donnees.blessuresGraves?.sequelles),
    classes: index(donnees.classes),
    objets: index((donnees.objets ?? []).filter((o) => o.v1 === 'oui')),
  };
}

/** Ajoute des codes « a:1 ; b ; MV:1 » : les caractéristiques vont au profil, le reste aux atouts. */
function ajouter(cible, texte, valeurPar = null) {
  for (const { code, args } of lireRegles(texte)) {
    if (CARACTERISTIQUES.includes(code)) {
      cible.profil[code] = (cible.profil[code] ?? 0) + Number(args[0] ?? 1);
    } else if (valeurPar != null) {
      cible.atouts[code] = valeurPar;
    } else if (args.length && ENTIER.test(args[0])) {
      cible.atouts[code] = (Number(cible.atouts[code]) || 0) + Number(args[0]);
    } else if (args.length) {
      cible.atouts[code] = args.join(':');
    } else {
      cible.atouts[code] = 1;
    }
  }
}

/** Atouts et modificateurs de profil de textes de codes, hors de toute table (ennemis jurés). */
export function atoutsDesCodes(...textes) {
  const r = { atouts: {}, profil: {} };
  for (const texte of textes) ajouter(r, texte);
  return r;
}

/**
 * Atouts et modificateurs de profil d'un personnage de campagne : { atouts, profil }.
 * La Rancune garde la faction haïe ; les séquelles « une-main », « peur »… sont des drapeaux.
 */
export function atoutsDe(perso, tables) {
  const r = { atouts: {}, profil: {} };
  for (const id of perso.competences ?? []) ajouter(r, tables.competences[id]?.codes);
  for (const id of perso.traits ?? []) ajouter(r, tables.traits[id]?.codes);
  if (perso.familier) ajouter(r, tables.familiers[perso.familier]?.codes);
  for (const s of perso.sequelles ?? []) {
    const def = tables.sequelles[s.id];
    if (s.id === 'haine') ajouter(r, def?.codes, s.faction ?? 'Brigands');
    else ajouter(r, def?.codes);
  }
  if (perso.classe) ajouter(r, tables.classes[perso.classe]?.codes);
  for (const id of perso.equipement ?? []) ajouter(r, tables.objets?.[id]?.codes);
  return r;
}

/** Le meilleur atout d'un code parmi des personnages de campagne (Furet, Chat de grange) ; 0 sinon. */
export function meilleurAtout(donnees, persos, code) {
  const tables = tablesAtouts(donnees);
  return Math.max(0, ...persos.map((p) => Number(atoutsDe(p, tables).atouts[code]) || 0));
}
