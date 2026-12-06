// État de partie et règles du socle (étape 3).
// L'état est un objet sérialisable. `appliquer(etat, action)` rend un nouvel état et des
// événements, sans jamais modifier l'état reçu. Aucune règle ne vit dans l'interface.

import { graine, Tirage } from './des.js';
import { cle, accessibles, versAxial } from './hex.js';

export const VERSION_ETAT = 1;

// Carte de démonstration du socle. Les vraies cartes de mission viendront de
// data/generation-cartes.json à l'étape 4.
export const CARTE_DU_SOCLE = { largeur: 24, hauteur: 24, rochers: 10 };

/** Crée une partie. Même graine, mêmes rochers, mêmes dés. */
export function creerPartie({ graine: texte = 'garnison', largeur = CARTE_DU_SOCLE.largeur, hauteur = CARTE_DU_SOCLE.hauteur } = {}) {
  const t = new Tirage(graine(texte));
  const depart = versAxial(Math.floor(largeur / 2), hauteur - 3);
  const interdites = new Set([cle(depart.q, depart.r)]);
  const obstacles = [];
  while (obstacles.length < CARTE_DU_SOCLE.rochers) {
    const c = versAxial(t.entre(1, largeur - 2), t.entre(1, hauteur - 2));
    const k = cle(c.q, c.r);
    if (interdites.has(k)) continue;
    interdites.add(k);
    obstacles.push(k);
  }
  return {
    version: VERSION_ETAT,
    graine: String(texte),
    alea: t.alea,
    tour: 1,
    carte: { largeur, hauteur, obstacles },
    pions: [
      { id: 'p1', nom: 'Recrue', camp: 'joueurs', q: depart.q, r: depart.r, MV: 4, aBouge: false },
    ],
  };
}

/** Cases où un pion peut aller ce tour-ci : Map clé → mètres parcourus. */
export function casesAccessibles(etat, idPion) {
  const pion = etat.pions.find((p) => p.id === idPion);
  if (!pion || pion.aBouge) return new Map();
  const bloquees = new Set(etat.carte.obstacles);
  for (const autre of etat.pions) if (autre.id !== pion.id) bloquees.add(cle(autre.q, autre.r));
  return accessibles(etat.carte, pion, pion.MV, bloquees);
}

function refus(etat, raison) {
  return { etat, evenements: [{ type: 'refus', raison }] };
}

/** Applique une action. Rend { etat, evenements } ; une action refusée laisse l'état intact. */
export function appliquer(etat, action) {
  switch (action?.type) {
    case 'deplacer': return deplacer(etat, action);
    case 'finir-tour': return finirTour(etat);
    case 'lancer': return lancerDes(etat, action);
    default: return refus(etat, `action inconnue : ${action?.type}`);
  }
}

function deplacer(etat, { pion: idPion, q, r }) {
  const pion = etat.pions.find((p) => p.id === idPion);
  if (!pion) return refus(etat, `pion inconnu : ${idPion}`);
  if (pion.aBouge) return refus(etat, `${pion.nom} a déjà bougé ce tour-ci`);
  const portee = casesAccessibles(etat, idPion);
  const k = cle(q, r);
  if (!portee.has(k)) return refus(etat, 'case hors de portée');
  const suivant = structuredClone(etat);
  const p = suivant.pions.find((x) => x.id === idPion);
  const de = { q: p.q, r: p.r };
  Object.assign(p, { q, r, aBouge: true });
  return { etat: suivant, evenements: [{ type: 'deplacement', pion: p.id, nom: p.nom, de, vers: { q, r }, metres: portee.get(k) }] };
}

function finirTour(etat) {
  const suivant = structuredClone(etat);
  suivant.tour += 1;
  for (const p of suivant.pions) p.aBouge = false;
  return { etat: suivant, evenements: [{ type: 'tour', tour: suivant.tour }] };
}

function lancerDes(etat, { expression }) {
  const t = new Tirage(etat.alea);
  let total;
  try {
    total = t.lancer(expression);
  } catch (erreur) {
    return refus(etat, erreur.message);
  }
  const suivant = structuredClone(etat);
  suivant.alea = t.alea;
  return { etat: suivant, evenements: [{ type: 'jet', expression, total, des: t.jets.map((j) => j.valeur) }] };
}

// ---------- Sauvegarde ----------

export function exporter(etat) {
  return JSON.stringify(etat);
}

export function importer(texte) {
  let etat;
  try {
    etat = JSON.parse(texte);
  } catch {
    throw new Error('sauvegarde illisible');
  }
  if (etat?.version !== VERSION_ETAT || !etat.carte || !Array.isArray(etat.pions) || !Number.isInteger(etat.alea)) {
    throw new Error('sauvegarde incompatible');
  }
  return etat;
}
