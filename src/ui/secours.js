// Le secours montré au joueur (src/core/secours.js) : un volontaire quand son champion est mort et que
// personne ne peut le remplacer, une évasion quand tout le groupe est captif.

import { secoursOuverts } from '../core/secours.js';
import { nomDuSiege } from '../core/sieges.js';
import { couleurSiege } from '../render/couleurs.js';
import { action, echapper } from './forme.js';

const TEXTES = {
  volontaire: ["n'a plus de champion, et personne pour le remplacer.", 'Accueillir un volontaire'],
  evasion: ['a son champion captif, et plus personne ne peut partir.', "Tenter l'évasion"],
};

/** Les secours ouverts, pour tous les sièges ou un seul ; vide s'il n'y en a pas. */
export function htmlSecours(etat, siege = null) {
  return secoursOuverts(etat.campagne).filter((k) => siege == null || k.siege === siege).map(({ siege: n, genre }) => `<section class="promotion secours" style="--joueur-couleur: ${couleurSiege(n)}">
    <p><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> <strong>${echapper(nomDuSiege(etat, n))}</strong> ${TEXTES[genre][0]}</p>
    <button type="button" class="option" ${action({ type: 'secours', siege: n })}>${TEXTES[genre][1]}</button></section>`).join('');
}
