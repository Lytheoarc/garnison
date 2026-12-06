// Textes de l'interface : états, seuils de dés avec leur chance, issue du combat, terrain.
// Aucun tiret cadratin dans les textes affichés.

import * as R from '../core/regles.js';
import { NOMS_PHASES } from '../core/combat.js';
import { typeCase, hauteurCase, aUneEchelle } from '../core/carte.js';

export const ETATS = { debout: 'Debout', 'a-terre': 'À terre', sonne: 'Sonné', 'hors-de-combat': 'Hors de combat', enfui: 'Sorti de la carte' };
export const CAMPS = { joueurs: 'Tour des joueurs', ennemis: 'Tour des ennemis' };
export { NOMS_PHASES };

export const pct = (p) => `${Math.round(p * 100)} %`;

/** « 4+ (50 %) », ou « impossible ». */
export function seuil(s) {
  if (s === 'auto') return 'd\'office';
  if (s == null) return 'impossible';
  return `${s}+ (${pct(R.chance(s))})`;
}

/** Armure vue par l'attaquant : la chance de passer. */
export function armure(s) {
  return s == null ? 'aucune' : `${s}+ (passe ${pct(1 - R.chance(s))})`;
}

const RAISONS = {
  'ennemis-elimines': 'tous les ennemis sont hors de combat',
  'groupe-elimine': 'tout le groupe est hors de combat',
  deroute: 'déroute',
  repli: 'le groupe s\'est replié',
  'dernier-round': 'fin du 10e round',
  console: 'console de l\'hôte',
};

export function titreIssue(issue) {
  if (issue.victoire) return 'Victoire';
  return issue.raison === 'repli' ? 'Repli' : 'Défaite';
}

export function resumeIssue(issue) {
  let raison = RAISONS[issue.raison] ?? issue.raison;
  if (issue.raison === 'deroute') raison = issue.camp === 'ennemis' ? 'les ennemis fuient' : 'le groupe fuit';
  return `${titreIssue(issue)} au round ${issue.round} : ${raison}.`;
}

/**
 * Description courte d'une case qui a quelque chose de particulier, tirée des données
 * (data/generation-cartes.json) : couvert, passage, vue, hauteur, échelle. Rend une liste de lignes.
 */
export function descriptionCase(etat, q, r) {
  const lignes = [];
  const type = typeCase(etat.carte, q, r);
  if (!type) return lignes;
  const t = etat.regles.cases[type];
  const h = hauteurCase(etat.carte, q, r);
  if (type !== 'sol') {
    const details = [];
    if (t.texteCouvert && t.texteCouvert !== 'aucun') details.push(`couvert ${t.texteCouvert}`);
    if (t.bloqueVue) details.push('cache la vue');
    if (t.textePassage) details.push(t.textePassage === 'libre' ? 'passage libre' : `passage : ${t.textePassage}`);
    lignes.push(`<strong>${t.nom[0].toUpperCase()}${t.nom.slice(1)}</strong> : ${details.join(', ')}`);
  }
  if (h > 0) {
    lignes.push(`<strong>Étage de ${h} m</strong> : on voit par-dessus les obstacles bas ; y monter sans échelle demande un test d'Initiative, en sauter aussi (une chute fait ${etat.regles.combat.chute.coups} coups de Force ${h}, sans armure).`);
  }
  if (aUneEchelle(etat.carte, q, r)) lignes.push(`<strong>Échelle</strong> : on monte et on descend sans test (${h || etat.regles.etage} m de mouvement).`);
  return lignes;
}
