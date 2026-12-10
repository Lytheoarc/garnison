// Boucle locale : l'interface envoie ses actions à la session, qui les applique dans l'ordre
// d'arrivée et prévient les écouteurs. La session réseau (étape 7) aura la même forme :
// l'hôte appliquera les actions de tous les joueurs, rien d'autre ne changera.

import { appliquer } from '../core/etat.js';

export class SessionLocale {
  /** `donnees` : les tables du jeu, que l'hôte passe au moteur (après-mission, mission suivante). */
  constructor(etat, donnees = null) {
    this.etat = etat;
    this.donnees = donnees;
    this.ecouteurs = new Set();
    this.ecouteursSignaux = new Set();
  }

  /** Envoie une action. Rend les événements produits. */
  envoyer(action) {
    const { etat, evenements } = appliquer(this.etat, action, this.donnees);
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

  /** Signale une case aux autres joueurs (en local, on la voit seul). */
  signaler(q, r) {
    for (const f of this.ecouteursSignaux) f({ joueur: 'j1', q, r });
  }

  ecouterSignaux(fonction) {
    this.ecouteursSignaux.add(fonction);
    return () => this.ecouteursSignaux.delete(fonction);
  }
}
