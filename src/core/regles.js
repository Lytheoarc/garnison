// Seuils de dés et chances du combat (étapes 4 et 5).
// Tous les nombres viennent de data/combat.json, recopiés dans l'état de partie (etat.regles)
// pour que le moteur reste pur. Un seuil est le résultat de D6 à égaler ou dépasser ;
// null veut dire « impossible ».

/** Une action refusée : l'état ne change pas, un seul événement dit pourquoi. */
export const refus = (etat, raison) => ({ etat, evenements: [{ type: 'refus', raison }] });

/** Referme une action : le hasard consommé retourne dans l'état, avec les événements. */
export function fermer(x) {
  x.s.alea = x.t.alea;
  return { etat: x.s, evenements: x.ev };
}

/** Chance de réussir un jet de D6 à un seuil donné. */
export function chance(seuil) {
  if (seuil == null || seuil > 6) return 0;
  return (7 - Math.max(2, seuil)) / 6;
}

export const pourcentage = (p) => Math.round(p * 100);
export const borner = (seuil) => Math.min(6, Math.max(2, seuil));

/** Seuil pour toucher au tir selon la caractéristique TIR, avant modificateurs. */
export function seuilToucherTir(R, tir) {
  if (tir <= 0) return null;
  return R.toucherTir[String(tir)] ?? R.toucherTir.auDela;
}

/** Seuil pour toucher au corps à corps : 4+, 3+ si l'attaquant a plus de MÊL, 5+ si le défenseur en a plus du double. */
export function seuilToucherMelee(R, melAttaquant, melDefenseur) {
  if (melDefenseur > 2 * melAttaquant) return R.toucherMelee.pire;
  if (melAttaquant > melDefenseur) return R.toucherMelee.meilleur;
  return R.toucherMelee.base;
}

/** Seuil pour blesser : 4+ à égalité, un cran par point d'écart, de 2+ à 6+, impossible à 4 points d'écart. */
export function seuilBlesser(R, force, robustesse) {
  const ecart = robustesse - force;
  if (ecart >= R.blesser.impossibleAEcart) return null;
  return Math.min(R.blesser.maxi, Math.max(R.blesser.mini, R.blesser.egalite + ecart));
}

/**
 * Seuil de sauvegarde d'armure. `base` : 5 ou 6 selon l'armure (null sans armure).
 * `modArme` : +1 si l'arme aide la cible (dague), -1 ou -2 si elle perce (hache, poudre).
 */
export function seuilSauvegarde(R, base, force, modArme = 0) {
  let seuil = base;
  if (seuil == null) {
    if (modArme <= 0) return null;
    seuil = 7; // sans armure, une dague laisse quand même une sauvegarde à 6+
  }
  seuil += Math.max(0, force - R.sauvegarde.forceSansMalus);
  seuil -= modArme;
  return seuil > 6 ? null : Math.max(2, seuil);
}

/** Force d'un coup : nombre fixe, ou Force du porteur avec un bonus ou un malus (« utilisateur +1 »). */
export function forceArme(arme, forPorteur) {
  if (typeof arme.force === 'number') return arme.force;
  const m = /utilisateur\s*([+-])\s*(\d+)/.exec(String(arme.force ?? ''));
  return forPorteur + (m ? Number(`${m[1]}${m[2]}`) : 0);
}

/** État après un jet de blessure (D6). Une arme assommante change le 2 en Sonné. */
export function resultatBlessure(R, de, assommant = false) {
  if (assommant && de === 2) return 'sonne';
  return R.jetDeBlessure[String(de)];
}

/**
 * Chance totale qu'une attaque blesse et passe l'armure. Un jet pour blesser égal ou
 * supérieur au seuil critique (6) ignore l'armure.
 */
export function chanceTotale(seuilToucher, seuilBl, seuilSauv, seuilCritique = 6) {
  const toucher = seuilToucher === 'auto' ? 1 : chance(seuilToucher);
  const blesser = chance(seuilBl);
  const passeArmure = seuilSauv == null ? 1 : 1 - chance(seuilSauv);
  const critique = seuilBl == null ? 0 : chance(Math.max(seuilCritique, seuilBl));
  const normal = Math.max(0, blesser - critique);
  return toucher * (critique + normal * passeArmure);
}
