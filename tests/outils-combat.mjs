// Outils partagés par les tests du combat : données, cartes d'essai, combats posés à la main,
// dés imposés. Ce fichier n'est pas un test (pas de « .test » dans son nom).

import { readFile } from 'node:fs/promises';
import { chargerDonnees, CARACTERISTIQUES, lireListe } from '../src/core/donnees.js';
import { creerPartie, appliquer } from '../src/core/etat.js';
import { Tirage } from '../src/core/des.js';
import { tourVide } from '../src/core/combat.js';
import { versAxial } from '../src/core/hex.js';

export const donnees = await chargerDonnees((nom) => readFile(new URL(`../data/${nom}`, import.meta.url), 'utf8'));

/** Carte plate de sol. `speciales` : { 'colonne,ligne': { type, h, echelle } }. */
export function cartePlate(largeur = 24, hauteur = 24, speciales = {}) {
  const carte = { largeur, hauteur, types: new Array(largeur * hauteur).fill('sol'), h: new Array(largeur * hauteur).fill(0), acces: {} };
  for (const [k, v] of Object.entries(speciales)) {
    const [c, l] = k.split(',').map(Number);
    if (v.type) carte.types[l * largeur + c] = v.type;
    if (v.h) carte.h[l * largeur + c] = v.h;
    if (v.echelle) {
      const a = versAxial(c, l);
      carte.acces[`${a.q},${a.r}`] = 'echelle';
    }
  }
  return carte;
}

/** Position axiale d'une case donnée en colonne et ligne. */
export const pos = (colonne, ligne) => versAxial(colonne, ligne);

/**
 * Un combattant posé à la main. `modele` : un archétype (groupe) ou un ennemi.
 * Le profil est celui des données, sans bonus de recrue, sauf surcharge.
 */
export function unite(camp, modele, colonne, ligne, surcharges = {}) {
  const source = camp === 'joueurs'
    ? donnees.archetypes.find((a) => a.id === modele)
    : donnees.ennemis.find((e) => e.id === modele);
  if (!source) throw new Error(`modèle inconnu : ${modele}`);
  const profil = Object.fromEntries(CARACTERISTIQUES.map((c) => [c, source[c]]));
  const { profil: autreProfil, ...reste } = surcharges;
  return {
    nom: source.nom, surnom: '', archetype: source.id, metier: source.nom, bonus: null,
    camp, joueur: camp === 'joueurs' ? 'j1' : null,
    comportement: camp === 'ennemis' ? source.comportement : null,
    profil: { ...profil, ...autreProfil },
    equipement: lireListe(source.equipement),
    pv: (autreProfil?.PV ?? profil.PV), etat: 'debout', fuite: false, parades: 0, effets: [], tour: tourVide(),
    ...pos(colonne, ligne),
    ...reste,
  };
}

/**
 * Combat d'essai au début d'une phase des joueurs (le mouvement par défaut), round 1, sur la carte donnée.
 * `unites` : liste de combattants (voir `unite`) ; les ids sont donnés dans l'ordre p1, p2… et e1, e2…
 */
export function combatDEssai(unites, { carte = cartePlate(), alea = 1, phase = 'mouvement' } = {}) {
  const base = creerPartie(donnees, { graine: 'essai', personnages: 2 });
  let p = 0;
  let e = 0;
  const combattants = unites.map((u) => ({ ...u, id: u.id ?? (u.camp === 'joueurs' ? `p${++p}` : `e${++e}`) }));
  return {
    ...base, carte, combattants, alea,
    round: 1, camp: 'joueurs', phase, attente: 'joueurs', file: [], choix: null,
    prets: { j1: false }, replis: {}, butin: 0, issue: null,
  };
}

/**
 * État du générateur qui donne exactement ces dés au prochain tirage.
 * Chaque entrée : un nombre (D6) ou [faces, valeur] (par exemple [3, 2] pour un D3 qui fait 2).
 */
export function aleaPour(des) {
  for (let graine = 1; graine < 20_000_000; graine++) {
    const t = new Tirage(graine);
    let ok = true;
    for (const d of des) {
      const [faces, valeur] = Array.isArray(d) ? d : [6, d];
      if (t.de(faces) !== valeur) { ok = false; break; }
    }
    if (ok) return graine;
  }
  throw new Error(`aucune graine pour ${JSON.stringify(des)}`);
}

/** Applique une suite d'actions ; échoue si l'une est refusée. */
export function jouer(etat, ...actions) {
  let courant = etat;
  const evenements = [];
  for (const action of actions) {
    const r = appliquer(courant, action);
    if (r.evenements[0]?.type === 'refus') throw new Error(`refus de ${JSON.stringify(action)} : ${r.evenements[0].raison}`);
    courant = r.etat;
    evenements.push(...r.evenements);
  }
  return { etat: courant, evenements };
}

/** Avance le déroulement automatique jusqu'à ce que `condition(etat)` soit vraie. */
export function avancerJusqua(etat, condition, limite = 200) {
  let courant = etat;
  const evenements = [];
  for (let i = 0; i < limite && !condition(courant); i++) {
    if (courant.attente !== 'auto') throw new Error(`plus rien à avancer (attente : ${courant.attente})`);
    const r = appliquer(courant, { type: 'avancer' });
    courant = r.etat;
    evenements.push(...r.evenements);
  }
  if (!condition(courant)) throw new Error('condition jamais atteinte');
  return { etat: courant, evenements };
}

export const trouver = (etat, id) => etat.combattants.find((c) => c.id === id);

/** De la carte du monde au combat de la mission : trajet par défaut, petits combats joués par l'IA. */
export function jusquAuCombat(etat, faire, actionParDefaut, jouerJusquALaFin) {
  let e = etat;
  for (let i = 0; i < 400; i++) {
    if (e.mode === 'combat' && !e.issue) {
      if (!e.mission.petit) return e;
      e = jouerJusquALaFin(e).etat;
      continue;
    }
    e = faire(e, actionParDefaut(e));
  }
  throw new Error('pas de combat de mission');
}

/** Le premier essai (graines « prefixe-1 », « prefixe-2 »…) qui remplit la condition : un test ne tient pas à un seul jet. */
export function essaiQui(prefixe, essayer, condition) {
  for (let i = 1; i <= 40; i++) {
    const r = essayer(`${prefixe}-${i}`);
    if (condition(r)) return r;
  }
  throw new Error(`aucun essai ${prefixe} ne remplit la condition`);
}
