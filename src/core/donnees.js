// Lecture des données du jeu : tableaux .tsv et fichiers .json du dossier data/.
// Le même code sert au navigateur, aux tests et aux outils.

import { deplierAmeliorations } from './ameliorations.js';

const TABLEAUX = ['archetypes', 'maximums', 'ennemis', 'armes', 'armures', 'batiments', 'capacites', 'actions', 'creatures', 'competences', 'traits', 'familiers', 'objets'];
const FICHIERS_JSON = ['economie', 'ameliorations', 'carte-du-monde', 'generation-cartes', 'combat', 'missions', 'noms', 'creation', 'fondation', 'tutoriel', 'faits', 'bandes', 'monstres', 'apres-mission', 'blessures-graves', 'exploration', 'monde', 'rencontres', 'evenements', 'rivaux', 'sons', 'apparence', 'skins'];
export const CARACTERISTIQUES = ['MV', 'MEL', 'TIR', 'FOR', 'ROB', 'PV', 'INI', 'ATT', 'SF'];
/** Les mêmes, telles qu'on les écrit à l'écran. */
export const NOMS_CARAC = { ...Object.fromEntries(CARACTERISTIQUES.map((c) => [c, c])), MEL: 'MÊL' };

const ENTIER = /^-?\d+$/;

/**
 * Lit un tableau séparé par des tabulations. La première ligne donne les colonnes.
 * Les cellules qui sont des nombres entiers deviennent des nombres.
 */
function lireTsv(texte) {
  const lignes = texte.replace(/\r/g, '').split('\n').filter((l) => l.trim() !== '');
  if (lignes.length === 0) return [];
  const colonnes = lignes[0].split('\t').map((c) => c.trim());
  return lignes.slice(1).map((ligne, i) => {
    const cellules = ligne.split('\t');
    if (cellules.length > colonnes.length) {
      throw new Error(`ligne ${i + 2} : ${cellules.length} colonnes au lieu de ${colonnes.length}`);
    }
    const objet = {};
    colonnes.forEach((colonne, j) => {
      const valeur = (cellules[j] ?? '').trim();
      objet[colonne] = ENTIER.test(valeur) ? Number(valeur) : valeur;
    });
    return objet;
  });
}

/** « a, b, c » → ['a', 'b', 'c']. */
export function lireListe(texte) {
  if (texte === undefined || texte === null || texte === '') return [];
  return String(texte).split(',').map((s) => s.trim()).filter(Boolean);
}

/** « 1000 P, 500 B » → { P: 1000, B: 500 }. Les espaces dans les nombres sont tolérés. */
export function lireQuantites(texte) {
  const resultat = {};
  if (!texte) return resultat;
  for (const m of String(texte).matchAll(/(\d[\d\s]*)\s*([A-Z])\b/g)) {
    const n = Number(m[1].replace(/\s/g, ''));
    resultat[m[2]] = (resultat[m[2]] ?? 0) + n;
  }
  return resultat;
}

/** « entretien:-25 ; chantiers:3 » → [{ code: 'entretien', args: ['-25'] }, …]. */
export function lireRegles(texte) {
  if (!texte) return [];
  return String(texte).split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
    const [code, ...args] = s.split(':').map((x) => x.trim());
    return { code, args };
  });
}

/** « carte-du-monde » → « carteDuMonde ». */
function nomDeCle(nom) {
  return nom.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

/**
 * Charge toutes les données. `lire(nomDeFichier)` rend le texte du fichier :
 * fetch dans le navigateur, lecture de fichier dans les tests et les outils.
 */
export async function chargerDonnees(lire) {
  const donnees = {};
  for (const nom of TABLEAUX) {
    try {
      donnees[nomDeCle(nom)] = lireTsv(await lire(`${nom}.tsv`));
    } catch (erreur) {
      throw new Error(`data/${nom}.tsv : ${erreur.message}`);
    }
  }
  for (const nom of FICHIERS_JSON) {
    try {
      donnees[nomDeCle(nom)] = JSON.parse(await lire(`${nom}.json`));
    } catch (erreur) {
      throw new Error(`data/${nom}.json : ${erreur.message}`);
    }
  }
  deplierAmeliorations(donnees);
  return donnees;
}
