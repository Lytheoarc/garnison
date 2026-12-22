// Les vues rapides de la caméra du combat : un bouton par vue de data/apparence.json (bloc trois.vues),
// posé en haut à droite de la carte. Derrière le groupe, de trois quarts à sa gauche ou à sa droite, du
// dessus. La caméra tourne aussi librement : glisser avec le bouton du milieu, Maj + glisser, ou Q et E.

const rad = (degres) => (degres * Math.PI) / 180;
/** Au-delà de cette plongée, la caméra est dessinée au-dessus de la carte et non à côté. */
const A_PIC = 60;

/** Le dessin d'une vue : la carte vue de haut, et la caméra à sa place, tournée vers elle. */
function picto(vue) {
  const carte = '<path d="M12 5.2l5.9 3.4v6.8L12 18.8l-5.9-3.4V8.6z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>';
  if (vue.plongee >= A_PIC) return `<svg viewBox="0 0 24 24" aria-hidden="true">${carte}<circle cx="12" cy="12" r="3.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="#0b0908"/></svg>`;
  const x = 12 + Math.sin(rad(vue.lacet)) * 10.2;
  const y = 12 + Math.cos(rad(vue.lacet)) * 10.2;
  const vers = (k) => `${(x + (12 - x) * k).toFixed(1)} ${(y + (12 - y) * k).toFixed(1)}`;
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${carte}<path d="M${vers(0.2)}L${vers(0.52)}" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="currentColor"/></svg>`;
}

/**
 * Pose les boutons de vue dans `conteneur` et les relie à la caméra. `plateau` : le plateau de combat
 * (sa scène 3D peut ne pas être prête) ; `vues` : le bloc trois.vues de l'apparence.
 */
export function brancherVues(conteneur, plateau, vues) {
  conteneur.innerHTML = vues.liste.map((v) => `<button type="button" data-vue="${v.id}" title="${v.nom}" aria-label="${v.nom}">${picto(v)}</button>`).join('');
  conteneur.hidden = false;
  conteneur.addEventListener('click', (e) => {
    const b = e.target.closest('[data-vue]');
    if (b && plateau.trois) plateau.scene.regarder(b.dataset.vue);
  });
}
