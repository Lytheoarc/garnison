// Noms des personnages : un seul nom au départ, que le joueur change quand il veut, et un surnom
// qui se gagne par un exploit (data/noms.json, surnomsGagnes). Tout passe par la campagne ; le
// combattant en cours suit.

import { refus } from './regles.js';

const LONGUEUR = 22;

/** Un nom écrit par un joueur : lettres, chiffres, espaces, traits d'union et apostrophes seulement. */
export const nomPropre = (texte) => String(texte ?? '').replace(/[^\p{L}\p{N} '’.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, LONGUEUR).trim();

/** Renomme un personnage, à tout moment de la partie : seul son joueur le peut. */
export function renommer(etat, action) {
  const p = etat.campagne?.personnages.find((k) => k.id === action.perso);
  if (!p) return refus(etat, 'personnage inconnu');
  if (action.joueur && p.joueur && p.joueur !== action.joueur) return refus(etat, `${p.nom} est mené par un autre joueur`);
  const nom = nomPropre(action.nom);
  if (!nom) return refus(etat, 'un nom, en lettres');
  if (nom === p.nom) return refus(etat, 'il porte déjà ce nom');
  const { carte, regles, ...reste } = etat;
  const s = { ...structuredClone(reste), carte, regles };
  for (const q of [...s.campagne.personnages, ...s.combattants]) if (q.id === p.id) q.nom = nom;
  return { etat: s, evenements: [{ type: 'renomme', perso: p.id, avant: p.nom, nom }] };
}

/**
 * Le surnom gagné pendant cette mission, s'il y en a un : le premier exploit rempli de la liste
 * (data/noms.json) pour un personnage qui n'en a pas encore. Rend la phrase du récap, ou null.
 * `faits` : { abattus, rival, oeil, blesse, victoire } de la mission ; les totaux viennent du personnage.
 */
export function gagnerSurnom(t, d, campagne, p, faits) {
  if (p.surnom) return null;
  const total = { ...faits, missions: p.missions, 'abattus-total': p.abattus };
  const exploit = d.noms.surnomsGagnes.find((k) => Number(total[k.fait] ?? 0) >= k.seuil);
  if (!exploit) return null;
  const pris = new Set(campagne.personnages.map((q) => q.surnom).filter(Boolean));
  const libres = exploit.surnoms.filter((n) => !pris.has(n));
  // Un surnom ne se commande pas : il faut aussi que quelqu'un l'ait trouvé (chanceDeSurnom, en %).
  if (!libres.length || t.entre(1, 100) > (exploit.chance ?? d.noms.chanceDeSurnom)) return null;
  p.surnom = t.choisir(libres);
  return `${p.nom} ${exploit.texte} : on l'appelle désormais ${p.nom} ${p.surnom}`;
}
