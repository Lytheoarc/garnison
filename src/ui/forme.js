// Mise en forme commune des textes courts (décision du 8 décembre) : un titre, puis une information
// par pastille, chacune précédée de son icône, pour lire d'un coup d'œil. Graphismes de travail.

export const echapper = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** L'attribut d'un bouton qui envoie une action : l'action en JSON, échappée. */
export const action = (a) => `data-action="${echapper(JSON.stringify(a))}"`;

/** Les icônes partagées par les écrans. */
export const ICONE = {
  lieu: '📍', distance: '🧭', ennemis: '⚔️', recompense: '💰', delai: '⏳', regle: '✦', objectif: '🎯',
  effet: '⚙️', suite: '⬆️', xp: '⭐', vivres: '🍞', ecus: '🪙', groupe: '👥', classe: '🎓',
  retour: '🛤️', ville: '🏘️', grand: '🌟', nouvelle: '📜', blesse: '🩹', trouve: '🎒', places: '🏠', rival: '☠️', chapitre: '📖',
};

/** Une information : son icône puis son contenu (déjà échappé), avec une bulle au survol si besoin. */
export const info = (icone, contenu, bulle = '') => `<span class="info"${bulle ? ` title="${echapper(bulle)}"` : ''}><span class="info-icone" aria-hidden="true">${icone}</span><span>${contenu}</span></span>`;

/** Une rangée d'informations ; les vides sont ignorées. */
export function infos(...liste) {
  const pleines = liste.flat().filter(Boolean);
  return pleines.length ? `<div class="infos">${pleines.join('')}</div>` : '';
}

/** Au-delà, les vies se lisent mieux en chiffres qu'en losanges. */
const VIES_EN_LOSANGES = 8;

/** Les vies d'un combattant : un losange par point de vie, vide une fois perdu. */
export function vies(u) {
  const max = u.profil.PV;
  const reste = u.etat === 'hors-de-combat' ? 0 : Math.max(0, Math.min(max, u.pv ?? max));
  const titre = `Points de vie : ${reste} sur ${max}`;
  if (max > VIES_EN_LOSANGES) return `<span class="vies" title="${titre}"><i></i>${reste} sur ${max}</span>`;
  return `<span class="vies" title="${titre}">${Array.from({ length: max }, (_, i) => `<i${i < reste ? '' : ' class="vide"'}></i>`).join('')}</span>`;
}
