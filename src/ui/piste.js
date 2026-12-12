// La piste d'expérience dessinée comme sur une feuille de bande, en trois paliers : une case par
// point d'expérience, cochée jusqu'à l'expérience du personnage. Les paliers (jet de progression) ont un
// bord épais ; les cases de capacité d'un champion sont dorées. La piste vient du moteur (pisteDe).

import { pisteDe } from '../core/campagne.js';
import { paliersDExperience } from '../core/niveaux.js';

/** Les cases à venir d'un personnage : { progression, capacite }, la prochaine de chaque sorte. */
export function prochainesCases(donnees, perso, xp = perso.xp) {
  const aVenir = pisteDe(donnees, perso).filter((k) => k.xp > xp);
  return { progression: aVenir.find((k) => k.type === 'progression') ?? null, capacite: aVenir.find((k) => k.type === 'capacite') ?? null };
}

/**
 * La piste en HTML, en trois paliers (novice, intermédiaire, avancé). Le palier en cours montre ses
 * cases ; les autres, une jauge. `avant` : l'expérience d'avant la mission, pour éclairer les cases
 * cochées cette fois-ci.
 */
export function htmlPiste(donnees, perso, xp = perso.xp, avant = null) {
  const parXp = new Map();
  for (const k of pisteDe(donnees, perso)) parXp.set(k.xp, [...(parXp.get(k.xp) ?? []), k]);
  const une = (v) => {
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
    return `<i class="${classes}" title="${titre}"></i>`;
  };
  const segments = paliersDExperience(donnees).map((s) => {
    const debut = Math.max(1, s.debut);
    const n = s.fin - debut + 1;
    const faites = Math.min(n, Math.max(0, xp - debut + 1));
    const ouvert = (xp >= s.debut && xp <= s.fin) || (avant != null && avant < s.fin && xp >= debut && avant >= s.debut - 1);
    const contenu = ouvert ? `<span class="piste">${Array.from({ length: n }, (_, i) => une(debut + i)).join('')}</span>` : `<span class="jauge"><i style="width: ${(100 * faites) / n}%"></i></span>`;
    return `<span class="palier-piste ${ouvert ? 'ouvert' : ''} ${faites === n ? 'plein' : ''}"><b>${s.nom}</b>${contenu}</span>`;
  });
  return `<span class="pistes" role="img" aria-label="Piste d'expérience : ${xp} XP">${segments.join('')}</span>`;
}

/** La piste en texte court, pour les aides : « 2, 3 (capacité), 5, 7… ». */
export function textePiste(donnees, perso, combien = 8) {
  return `${pisteDe(donnees, perso).slice(0, combien).map((k) => (k.type === 'capacite' ? `${k.xp} (capacité)` : k.xp)).join(', ')}…`;
}
