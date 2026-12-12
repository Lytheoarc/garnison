// Outils de l'après-mission : la copie de travail d'une action, les personnages et leurs sièges, les
// objets par leur identifiant. Partagés par src/core/apres-mission.js et src/core/marche.js.

import { Tirage } from './des.js';

/** Copie de travail : tout est cloné sauf la carte et les règles. */
export function ouvrir(etat, donnees) {
  const { carte, regles, ...reste } = etat;
  const s = structuredClone(reste);
  s.carte = carte;
  s.regles = regles;
  return { s, t: new Tirage(etat.alea), ev: [], d: donnees, c: s.campagne, a: s.apres };
}

export const perso = (x, id) => x.c.personnages.find((p) => p.id === id);
export const lancer = (x, expr) => (typeof expr === 'number' ? expr : x.t.lancer(String(expr)));
export const vivant = (p) => p && (p.etat === 'actif' || p.etat === 'captif');
export const libre = (p) => p && p.etat === 'actif';
/** Le siège du joueur d'un personnage, vivant ou mort. */
export const siegeDe = (etat, id) => (etat.campagne.personnages.find((p) => p.id === id) ?? etat.campagne.cimetiere.find((p) => p.id === id))?.siege ?? null;
/** Vrai si l'action vient d'un autre joueur que celui du siège (une action sans joueur vient de l'hôte). */
export function horsDeSonOnglet(etat, action, siege) {
  const s = etat.campagne.sieges.find((k) => k.numero === Number(siege));
  return Boolean(action.joueur && s && s.joueur !== action.joueur);
}

/** Les participants vivants et libres, pour « un personnage teste… » ou « gagne un trait ». */
export const participantsLibres = (x) => x.a.participants.map((id) => perso(x, id)).filter(libre);

export const objetDe = (d, id) => d.armes.find((a) => a.id === id) ?? d.armures.find((a) => a.id === id) ?? (d.objets ?? []).find((o) => o.id === id) ?? null;
export const nomObjet = (d, id) => objetDe(d, id)?.nom ?? d.familiers.find((f) => f.id === id)?.nom ?? id;
export const genreObjet = (d, id) => (d.armes.some((a) => a.id === id) ? 'arme' : d.armures.some((a) => a.id === id) ? 'armure' : (d.objets ?? []).some((o) => o.id === id) ? 'objet' : 'familier');
