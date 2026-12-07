// Jeu automatique du groupe : l'IA joue les personnages des joueurs avec le style « joueur ».
// Sert à la simulation des combats, aux tests de bout en bout et à la console.

import { appliquer } from './etat.js';
import { decider, deciderCapacite, deciderCoup } from './ia.js';
import * as Q from './requetes.js';

/** Prochaine action du groupe pendant que les joueurs ont la main : une capacité, une action, ou un « Prêt ». */
export function prochaineActionDuGroupe(etat) {
  const unites = Q.presents(etat, 'joueurs').filter((u) => !etat.prets[u.joueur]);
  const passe = { charges: 'charges', mouvement: 'mouvements', tir: 'tir' }[etat.phase];
  for (const u of passe ? unites : []) {
    const capacite = deciderCapacite(etat, u);
    if (capacite) return { ...capacite, joueur: u.joueur };
    const action = decider(etat, u.id, passe);
    if (action) return { ...action, joueur: u.joueur };
  }
  const joueur = Object.keys(etat.prets).find((j) => !etat.prets[j]) ?? etat.joueurs[0].id;
  return { type: 'pret', joueur };
}

/** Joue un pas, quel que soit le camp qui a la main. Rend { etat, evenements } ou null si c'est fini. */
export function jouerUnPas(etat) {
  if (etat.issue) return null;
  if (etat.attente === 'auto') return appliquer(etat, { type: 'avancer' });
  if (etat.attente === 'choix') {
    const u = Q.combattant(etat, etat.choix.id);
    const resultat = appliquer(etat, { type: 'choisir', joueur: etat.choix.joueur, ...deciderCoup(etat, u, etat.choix) });
    if (resultat.evenements[0]?.type !== 'refus') return resultat;
    return appliquer(etat, { type: 'choisir', joueur: etat.choix.joueur, cible: etat.choix.cibles[0] });
  }
  if (etat.attente === 'joueurs') {
    const action = prochaineActionDuGroupe(etat);
    const resultat = appliquer(etat, action);
    if (resultat.evenements[0]?.type !== 'refus') return resultat;
    // Une décision refusée ne doit pas bloquer la partie : on passe la phase.
    const joueur = Object.keys(etat.prets).find((j) => !etat.prets[j]) ?? etat.joueurs[0].id;
    return appliquer(etat, { type: 'pret', joueur });
  }
  return null;
}

/** Joue tout le combat. Rend l'état final, le nombre d'actions et les événements si demandé. */
export function jouerJusquALaFin(etat, { garderEvenements = false, limite = 5000 } = {}) {
  let courant = etat;
  let actions = 0;
  const evenements = [];
  while (!courant.issue && actions < limite) {
    const r = jouerUnPas(courant);
    if (!r) break;
    if (r.etat === courant && r.evenements[0]?.type === 'refus') throw new Error(`blocage : ${r.evenements[0].raison}`);
    courant = r.etat;
    actions++;
    if (garderEvenements) evenements.push(...r.evenements);
  }
  return { etat: courant, actions, evenements };
}
