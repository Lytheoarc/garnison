// La piste d'expérience dessinée comme sur une feuille de bande : une case par point
// d'expérience, cochée jusqu'à l'expérience du personnage. Les paliers (jet de progression) ont un
// bord épais ; les cases de capacité d'un champion sont dorées. La piste vient du moteur (pisteDe).

import { pisteDe } from '../core/campagne.js';

/** Les cases à venir d'un personnage : { progression, capacite }, la prochaine de chaque sorte. */
export function prochainesCases(donnees, perso, xp = perso.xp) {
  const aVenir = pisteDe(donnees, perso).filter((k) => k.xp > xp);
  return { progression: aVenir.find((k) => k.type === 'progression') ?? null, capacite: aVenir.find((k) => k.type === 'capacite') ?? null };
}

/**
 * La piste en HTML, jusqu'aux deux prochaines cases qui donnent quelque chose (douze cases au moins).
 * `avant` : l'expérience d'avant la mission, pour éclairer les cases cochées cette fois-ci.
 */
export function htmlPiste(donnees, perso, xp = perso.xp, avant = null) {
  const piste = pisteDe(donnees, perso);
  const aVenir = piste.filter((k) => k.xp > xp);
  const fin = Math.max(12, aVenir[1]?.xp ?? aVenir[0]?.xp ?? xp);
  const parXp = new Map();
  for (const k of piste) parXp.set(k.xp, [...(parXp.get(k.xp) ?? []), k]);
  const cases = [];
  for (let v = 1; v <= fin; v++) {
    const ici = parXp.get(v) ?? [];
    const palier = ici.find((k) => k.type === 'progression');
    const capacite = ici.find((k) => k.type === 'capacite');
    const classes = [
      v <= xp ? 'cochee' : '',
      avant != null && v > avant && v <= xp ? 'nouvelle' : '',
      palier ? 'palier' : '',
      capacite ? 'case-capacite' : '',
    ].filter(Boolean).join(' ');
    const titre = [`${v} XP`, palier ? `palier ${palier.numero} : jet de progression` : '', capacite ? `case de capacité ${capacite.numero}` : ''].filter(Boolean).join(', ');
    cases.push(`<i class="${classes}" title="${titre}"></i>`);
  }
  return `<span class="piste" role="img" aria-label="Piste d'expérience : ${xp} XP">${cases.join('')}</span>`;
}

/** La piste en texte court, pour les aides : « 2, 3 (capacité), 5, 7… ». */
export function textePiste(donnees, perso, combien = 8) {
  return `${pisteDe(donnees, perso).slice(0, combien).map((k) => (k.type === 'capacite' ? `${k.xp} (capacité)` : k.xp)).join(', ')}…`;
}
