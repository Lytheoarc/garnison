// Le tutoriel : quel conseil montrer, selon où en est la partie pour un joueur. Aucune règle ici,
// seulement des lectures de l'état ; les conseils et leurs conditions sont dans data/tutoriel.json.
// L'affichage (le volet qui glisse depuis le bord de l'écran) est dans src/ui/tutoriel.js.

import * as Q from './requetes.js';
import { utilisablesEnPhase } from './capacites.js';
import { estFonde } from './ville.js';

/** Le tutoriel se lance pour une campagne qui commence : son camp n'est pas encore fondé. */
export const campagneDebutante = (etat) => Boolean(etat?.campagne) && !estFonde(etat.campagne);

/**
 * Où en est la partie pour ce joueur, en quelques mots simples : ceux que lisent les « quand » de
 * data/tutoriel.json. `vue3d` : le combat se montre-t-il en 3D (la caméra tourne) ?
 */
export function situationDe(etat, moi, { vue3d = false } = {}) {
  const mode = etat.mode ?? 'combat';
  if (mode === 'carte') return { ecran: 'carte' };
  if (mode === 'apres') return { ecran: etat.apres.etape };
  if (etat.issue) return { ecran: 'fin' };
  const miens = Q.duCamp(etat, 'joueurs').filter((u) => u.joueur === moi && Q.compte(u));
  const main = etat.attente === 'joueurs' && etat.prets[moi] === false;
  const actifs = main ? miens.filter((u) => Q.surCarte(u)) : [];
  const groupe = Q.effectif(etat, 'joueurs');
  return {
    ecran: 'combat',
    phase: etat.phase,
    round: etat.round,
    main,
    ennemis: etat.camp === 'ennemis',
    coup: etat.attente === 'choix' && etat.choix?.joueur === moi,
    aBouge: miens.some((u) => u.tour?.bouge),
    cibleDeCharge: etat.phase === 'charges' && actifs.some((u) => Q.ciblesCharge(etat, u).length > 0),
    cibleDeTir: etat.phase === 'tir' && actifs.some((u) => Q.ciblesTir(etat, u).length > 0),
    capacite: actifs.some((u) => u.capacites && utilisablesEnPhase(etat, u, etat.phase).length > 0),
    etendard: Boolean(etat.objectif) && !etat.objectif.atteint,
    tombe: miens.some((u) => u.etat !== 'debout'),
    mal: groupe.length > 0 && Q.pertes(etat, 'joueurs') * 2 >= groupe.length,
    vue3d,
  };
}

/** Ce « quand » est-il vrai dans cette situation ? `vus` : les conseils déjà montrés. */
export function convient(quand, situation, vus = []) {
  return Object.entries(quand).every(([cle, voulu]) => {
    if (cle === 'apres') return voulu.every((id) => vus.includes(id));
    if (cle === 'roundMin') return (situation.round ?? 0) >= voulu;
    return situation[cle] === voulu;
  });
}

/** Le premier conseil de la liste, pas encore vu, dont la situation se présente ; sinon null. */
export function conseilDu(conseils, situation, vus = []) {
  return conseils.find((c) => !vus.includes(c.id) && convient(c.quand, situation, vus)) ?? null;
}
