// Boucle locale : l'interface envoie ses actions à la session, qui les applique dans l'ordre
// d'arrivée et prévient les écouteurs. La session réseau (étape 7) aura la même forme :
// l'hôte appliquera les actions de tous les joueurs, rien d'autre ne changera.

import { appliquer } from '../core/etat.js';

export class SessionLocale {
  constructor(etat) {
    this.etat = etat;
    this.ecouteurs = new Set();
  }

  /** Envoie une action. Rend les événements produits. */
  envoyer(action) {
    const { etat, evenements } = appliquer(this.etat, action);
    this.etat = etat;
    this.prevenir(evenements);
    return evenements;
  }

  /** Remplace toute la partie (nouvelle partie, chargement d'une sauvegarde). */
  remplacer(etat, raison = 'chargement') {
    this.etat = etat;
    this.prevenir([{ type: raison }]);
  }

  ecouter(fonction) {
    this.ecouteurs.add(fonction);
    return () => this.ecouteurs.delete(fonction);
  }

  prevenir(evenements) {
    for (const f of this.ecouteurs) f(this.etat, evenements);
  }
}
