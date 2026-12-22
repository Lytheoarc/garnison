// Plaques de capacité : chaque usage (le coup, soi et les siens, l'ennemi, le terrain, une passive) a sa
// forme, sa couleur et son signe, et l'image de la capacité est peinte dedans. Les couleurs, les noms
// et les cibles de chaque usage sont dans data/apparence.json, bloc « capacites ».

const signe = (dessin) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dessin}</svg>`;

/** La forme de la plaque, de combien l'image s'y resserre, et le signe de l'usage. */
const USAGES = {
  coup: { forme: 'carre', serre: 1, signe: signe('<path d="M3 13L12.5 3.5M12.5 3.5l-3 .4M12.5 3.5l-.4 3M4.2 9.4l2.4 2.4"/>') },
  siens: { forme: 'ecu', serre: 0.88, signe: signe('<path d="M8 2l4.6 1.6v4c0 2.8-2 4.8-4.6 6.2-2.6-1.4-4.6-3.4-4.6-6.2v-4z"/>') },
  ennemi: { forme: 'losange', serre: 0.7, signe: signe('<circle cx="8" cy="8" r="3.6"/><path d="M8 1.6v2.6M8 11.8v2.6M1.6 8h2.6M11.8 8h2.6"/>') },
  terrain: { forme: 'hexagone', serre: 0.86, signe: signe('<path d="M8 2l5.2 3v6L8 14l-5.2-3V5z"/>') },
  passive: { forme: 'rond', serre: 0.84, signe: signe('<circle cx="8" cy="8" r="5"/><circle cx="8" cy="8" r="1.2" fill="currentColor"/>') },
};

export const VERROU = '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M10 14v-4a6 6 0 0112 0v4h2v13H8V14zm3 0h6v-4a3 3 0 00-6 0z"/></svg>';

/** L'usage d'une capacité, d'après ce qu'elle vise et le moment où elle se joue. `reglages` : le bloc « capacites » de l'apparence. */
function usageDe(reglages, def) {
  if (def.phase === 'passive') return 'passive';
  const { usages } = reglages;
  if (usages.siens.cibles.includes(def.cible)) return 'siens';
  if (usages.terrain.cibles.includes(def.cible)) return 'terrain';
  if (usages.ennemi.cibles.includes(def.cible) && !reglages.phasesDuCoup.includes(def.phase)) return 'ennemi';
  return 'coup';
}

/**
 * Ce qu'il faut pour montrer une capacité : `tuile` (le HTML de la plaque à sa forme, l'image dedans),
 * `signe` (la pastille de son usage), `couleur` et `nom` de l'usage. L'image est peinte une fois la
 * tuile dans la page, par peindreVignettes. `cote` : le côté de la tuile à l'écran, en pixels.
 */
export function plaqueDe(reglages, def, cote = 64) {
  const usage = usageDe(reglages, def);
  const { forme, serre, signe: dessin } = USAGES[usage];
  const { couleur, nom } = reglages.usages[usage];
  const tuile = `<span class="tuile ${forme}" style="--usage: ${couleur}"><span class="tuile-image"><canvas aria-hidden="true" data-embleme="${def.id}" data-signe="${def.icone}" data-teinte="${couleur}" data-serre="${serre}" data-cote="${cote}"></canvas></span></span>`;
  return { tuile, signe: `<span class="usage-signe" title="${nom}">${dessin}</span>`, couleur, nom };
}
