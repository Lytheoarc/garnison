// Effets à durée posés par les capacités (étape 6 bis) : bonus et malus de caractéristiques,
// marque, défi, garde, riposte, entrave, saignement. Un effet tient jusqu'au début du tour d'un
// camp, à un round donné (`fin`) ; le saignement compte ses tours (`restant`).
// Le profil utilisé par les règles (`profil`) est le profil de base (`base`), plus les passives
// débloquées qui donnent des caractéristiques, plus les effets en cours.

import { CARACTERISTIQUES } from './donnees.js';

export const effetsDe = (u) => u.effets ?? [];
export const effet = (u, type) => effetsDe(u).find((e) => e.type === type) ?? null;
export const aEffet = (u, type) => effetsDe(u).some((e) => e.type === type);

/** Capacité débloquée (passive comprise) d'un champion. */
export const aCapacite = (u, id) => (u.capacites ?? []).some((c) => c.id === id && c.debloquee);

/** Modificateurs « stats:MV:INI » d'une définition de capacité : { MV: valeur, INI: valeur }. */
export function modsDe(def) {
  return Object.fromEntries((def.codes?.stats ?? []).map((c) => [c, def.valeur]));
}

/** Recalcule le profil d'après la base, les passives débloquées et les effets de caractéristiques. */
export function recalculerProfil(u, regles) {
  u.base ??= { ...u.profil };
  const profil = { ...u.base };
  const ajouter = (mods) => {
    for (const [c, v] of Object.entries(mods)) if (c in profil) profil[c] = Math.max(0, profil[c] + v);
  };
  for (const c of u.capacites ?? []) {
    const def = regles?.capacites?.[c.id];
    if (c.debloquee && def?.phase === 'passive') ajouter(modsDe(def));
  }
  for (const e of effetsDe(u)) if (e.type === 'stat') ajouter(e.mods);
  u.profil = profil;
}

/** Pose un effet ; un effet du même type et de la même source remplace l'ancien. */
export function ajouterEffet(u, nouveau, regles) {
  u.base ??= { ...u.profil };
  u.effets = effetsDe(u).filter((e) => !(e.type === nouveau.type && e.source === nouveau.source));
  u.effets.push(nouveau);
  recalculerProfil(u, regles);
}

export function retirerEffet(u, e, regles) {
  u.effets = effetsDe(u).filter((x) => x !== e);
  recalculerProfil(u, regles);
}

/** Retire les effets échus au début du tour d'un camp. Rend les effets retirés. */
export function retirerEffetsEchus(u, camp, round, regles) {
  const echus = effetsDe(u).filter((e) => e.fin && e.fin.camp === camp && e.fin.round <= round);
  if (!echus.length) return [];
  u.effets = effetsDe(u).filter((e) => !echus.includes(e));
  recalculerProfil(u, regles);
  return echus;
}

/** Fin d'un effet posé au round `round`, pendant le tour de `camp`, pour `duree` rounds. */
export const finDans = (camp, round, duree) => ({ camp, round: round + Math.max(1, duree) });

/** Texte des modificateurs : « +1 MV, +1 INI ». */
export function texteMods(mods = {}) {
  const noms = { MEL: 'MÊL' };
  return CARACTERISTIQUES.filter((c) => mods[c]).map((c) => `${mods[c] > 0 ? '+' : ''}${mods[c]} ${noms[c] ?? c}`).join(', ');
}
