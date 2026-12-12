// Ce qui vient d'ailleurs (un salon, un fichier donné par quelqu'un) est nettoyé avant d'entrer dans
// la page. Aucun texte du jeu ne contient de chevron ni de guillemet droit double : on les retire
// partout, si bien qu'un texte trafiqué ne peut jamais devenir une balise, où qu'il s'affiche.

/** Clés qui toucheraient aux prototypes des objets : jamais acceptées. */
export const CLES_INTERDITES = new Set(['__proto__', 'prototype', 'constructor']);
const DANGEREUX = /[<>"`]/g;
const SUSPECT = /[<>"`]/;

/** Retire chevrons et guillemets de tous les textes d'un JSON fraîchement reçu (modifié sur place). */
export function desamorcer(valeur) {
  if (typeof valeur === 'string') return SUSPECT.test(valeur) ? valeur.replace(DANGEREUX, '') : valeur;
  if (valeur === null || typeof valeur !== 'object') return valeur;
  for (const cle of Object.keys(valeur)) {
    if (CLES_INTERDITES.has(cle) || SUSPECT.test(cle)) delete valeur[cle];
    else valeur[cle] = desamorcer(valeur[cle]);
  }
  return valeur;
}

export const estObjet = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const listeDe = (x, cle) => Array.isArray(x) && x.every((k) => estObjet(k) && k[cle] != null && typeof k[cle] !== 'object');

/**
 * Une partie venue d'un fichier a-t-elle la forme attendue ? Rend null, ou ce qui cloche. Elle
 * remplacera la partie en cours : mieux vaut la refuser que casser la page au premier affichage.
 */
export function formeDePartie(etat) {
  if (!estObjet(etat?.carte) || !estObjet(etat.regles)) return 'carte ou règles absentes';
  if (!listeDe(etat.combattants, 'id')) return 'combattants illisibles';
  const c = etat.campagne;
  if (c == null) return null;
  if (!estObjet(c) || !listeDe(c.personnages, 'id') || !listeDe(c.sieges, 'numero')) return 'campagne illisible';
  if (!estObjet(c.stock) || !estObjet(c.bourses)) return 'trésor illisible';
  return [...Object.values(c.stock), ...Object.values(c.bourses)].every(Number.isFinite) ? null : 'trésor illisible';
}
