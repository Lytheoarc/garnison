// Les potards du son : un volume général, puis la musique, l'ambiance et les bruitages. Le même
// réglage sert au menu de la partie et aux Réglages de l'accueil ; il reste dans le navigateur.

const POTARDS = [['general', 'Général'], ['musique', 'Musique'], ['ambiance', 'Ambiance (vent, cloches)'], ['bruitages', 'Coups et bruitages']];

export function htmlPotards(sons) {
  const lignes = POTARDS.map(([famille, nom]) => {
    const v = Math.round(sons.reglage(famille) * 100);
    return `<label class="potard"><span>${nom}</span><input type="range" min="0" max="100" step="5" value="${v}" data-potard="${famille}"><output>${v} %</output></label>`;
  }).join('');
  return `<div class="potards${sons.coupe ? ' coupe' : ''}">${lignes}<button type="button" class="secondaire petit" data-potard-coupe>${sons.coupe ? '🔇 Rendre le son' : '🔊 Couper le son'}</button></div>`;
}

/** Branche les potards d'un panneau, une fois pour toutes : `surChange()` quand le son est coupé ou rendu. */
export function brancherPotards(conteneur, sons, surChange) {
  conteneur.addEventListener('input', (e) => {
    const famille = e.target.dataset?.potard;
    if (!famille) return;
    sons.regler(famille, Number(e.target.value) / 100);
    e.target.nextElementSibling.textContent = `${e.target.value} %`;
  });
  // Lâcher le potard des bruitages fait entendre un coup, pour juger.
  conteneur.addEventListener('change', (e) => { if (['bruitages', 'general'].includes(e.target.dataset?.potard)) sons.jouer('coup-metal'); });
  conteneur.addEventListener('click', (e) => {
    if (!e.target.closest('[data-potard-coupe]')) return;
    sons.basculer();
    surChange();
  });
}
