// Protocole du jeu à plusieurs (étape 7) : messages JSON entre l'hôte et chaque client, en étoile.
// Chaque message porte `t` (son type) et `v` (la version du protocole). L'hôte calcule toute la
// partie : les clients envoient des actions et affichent l'état reçu. Voir l'onglet « Réseau »
// du GDD.

import { CLES_INTERDITES, estObjet } from '../core/assainir.js';

export const VERSION_PROTOCOLE = 1;

/** Taille maximale d'un message reçu, en caractères. Un état de campagne pèse quelques dizaines de Ko. */
const TAILLE_MAX = 3_000_000;
/** Ce qu'un client peut envoyer d'un coup à l'hôte : ses messages sont courts et ne se découpent jamais. */
const TAILLE_MAX_CLIENT = 4_000;

/** Morceaux d'un long message : assez petits pour tous les navigateurs, même avec des accents. */
export const TAILLE_MORCEAU = 15_000;

/** Codes de salon : 5 caractères, sans 0, O, 1, I ni L, faciles à dicter sur Discord. */
export const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LONGUEUR_CODE = 5;
export const PREFIXE_PAIR = 'garnison-';

/** Battement : un ping toutes les 5 s ; sans nouvelles depuis 15 s, la connexion est tenue pour coupée. */
export const PING_MS = 5000;
export const SILENCE_MAX_MS = 15000;

/** Au corps à corps, l'IA choisit la cible d'un joueur déconnecté après ce délai. */
export const DELAI_CHOIX_ABSENT_MS = 10000;

/** Messages attendus dans chaque sens. */
const DU_CLIENT = new Set(['bonjour', 'action', 'resync', 'prendre-siege', 'rendre-siege', 'signal', 'ping', 'pong']);
const DE_L_HOTE = new Set(['bienvenue', 'refus-connexion', 'maj', 'etat', 'refus', 'sieges', 'signal', 'ping', 'pong']);

/** Un joueur ne signale pas plus d'une case par demi-seconde. */
export const SIGNAL_MIN_MS = 500;

/** Un nombre dans [0, 1[ que personne ne peut prévoir (Math.random se devine) : codes et jetons. */
const hasardSecret = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/** Tire un code de salon. `hasard` rend un nombre dans [0, 1[. */
export function tirerCode(hasard = hasardSecret) {
  let code = '';
  for (let i = 0; i < LONGUEUR_CODE; i++) code += ALPHABET[Math.floor(hasard() * ALPHABET.length)];
  return code;
}

/** Un code tapé à la main (ou le lien entier) : majuscules, sans espace ni tiret. Rend null s'il est faux. */
export function normaliserCode(texte) {
  const brut = String(texte ?? '').trim();
  const dansLien = /[?&]salon=([^&#\s]+)/i.exec(brut);
  const code = (dansLien ? dansLien[1] : brut).toUpperCase().replace(/[\s-]/g, '');
  return code.length === LONGUEUR_CODE && [...code].every((k) => ALPHABET.includes(k)) ? code : null;
}

/** Jeton de reconnexion : 16 caractères au hasard. */
export function tirerJeton(hasard = hasardSecret) {
  let jeton = '';
  for (let i = 0; i < 16; i++) jeton += ALPHABET[Math.floor(hasard() * ALPHABET.length)];
  return jeton;
}

/** Empreinte courte d'un texte (FNV-1a 32 bits) : version des données, pour refuser un client décalé. */
export function empreinte(texte) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/**
 * Contrôle de forme d'un message reçu. `sens` : 'client' pour ce que reçoit l'hôte, 'hote' pour ce
 * que reçoit un client. Rend null si le message est lisible, sinon la raison de l'ignorer.
 */
export function verifierMessage(m, sens) {
  if (!estObjet(m)) return 'message illisible';
  if (m.v !== VERSION_PROTOCOLE) return 'version du protocole différente';
  const attendus = sens === 'client' ? DU_CLIENT : DE_L_HOTE;
  if (typeof m.t !== 'string' || !attendus.has(m.t)) return `type inconnu : ${m.t}`;
  switch (m.t) {
    case 'bonjour':
      if (typeof m.pseudo !== 'string' || (m.jeton != null && typeof m.jeton !== 'string')) return 'bonjour illisible';
      return null;
    case 'action':
      if (!Number.isInteger(m.n) || !estObjet(m.action) || typeof m.action.type !== 'string') return 'action illisible';
      return null;
    case 'resync':
      return null;
    case 'prendre-siege':
    case 'rendre-siege':
      return Number.isInteger(m.siege) ? null : 'siège illisible';
    case 'bienvenue':
      return typeof m.joueur === 'string' && typeof m.jeton === 'string' && estObjet(m.etat) && Number.isInteger(m.rev) ? null : 'bienvenue illisible';
    case 'maj':
      return Number.isInteger(m.rev) && (estObjet(m.etat) || differenceLisible(m.patch)) && (m.evenements == null || Array.isArray(m.evenements)) ? null : 'mise à jour illisible';
    case 'etat':
      return Number.isInteger(m.rev) && estObjet(m.etat) && (m.evenements == null || Array.isArray(m.evenements)) ? null : 'mise à jour illisible';
    case 'sieges':
      return Array.isArray(m.joueurs) && estObjet(m.sieges) ? null : 'salon illisible';
    case 'signal':
      return Number.isInteger(m.q) && Number.isInteger(m.r) && (sens === 'client' || typeof m.joueur === 'string') ? null : 'signal illisible';
    default:
      return null;
  }
}

// ---------- Différence entre deux états ----------
// L'hôte n'envoie que ce qui a changé depuis la mise à jour précédente : une liste d'opérations
// { c: chemin, v: valeur } (poser), { c, x: 1 } (retirer une clé) ou { c, l: longueur } (raccourcir
// une liste). Les deux états sont du JSON pur (passés par JSON.stringify).

/** Les opérations qui changent `a` en `b`. */
export function difference(a, b) {
  const sortie = [];
  comparer(a, b, [], sortie);
  return sortie;
}

function comparer(a, b, chemin, sortie) {
  if (a === b) return;
  const objA = a !== null && typeof a === 'object';
  const objB = b !== null && typeof b === 'object';
  if (!objA || !objB || Array.isArray(a) !== Array.isArray(b)) {
    sortie.push({ c: chemin, v: b });
    return;
  }
  if (Array.isArray(a)) {
    if (b.length < a.length) sortie.push({ c: chemin, l: b.length });
    for (let i = 0; i < b.length; i++) {
      if (i >= a.length) sortie.push({ c: [...chemin, i], v: b[i] });
      else comparer(a[i], b[i], [...chemin, i], sortie);
    }
    return;
  }
  for (const k of Object.keys(a)) if (!(k in b)) sortie.push({ c: [...chemin, k], x: 1 });
  for (const k of Object.keys(b)) comparer(a[k], b[k], [...chemin, k], sortie);
}

/** Une liste d'opérations bien formée, sans clé qui toucherait aux prototypes. */
function differenceLisible(patch) {
  return Array.isArray(patch) && patch.every((op) => estObjet(op) && Array.isArray(op.c)
    && op.c.every((k) => (typeof k === 'string' && !CLES_INTERDITES.has(k)) || Number.isInteger(k))
    && ('v' in op || op.x === 1 || Number.isInteger(op.l)));
}

/**
 * Applique les opérations à `racine` sans la modifier : seuls les objets sur le chemin d'un
 * changement sont copiés, le reste est partagé (l'interface compare l'avant et l'après).
 */
export function appliquerDifference(racine, patch) {
  const copies = new WeakSet();
  const copier = (noeud) => {
    if (copies.has(noeud)) return noeud;
    const copie = Array.isArray(noeud) ? [...noeud] : { ...noeud };
    copies.add(copie);
    return copie;
  };
  let resultat = racine;
  for (const op of patch) {
    if (!op.c.length) {
      resultat = op.l != null ? copier(resultat).slice(0, op.l) : op.v;
      continue;
    }
    resultat = copier(resultat);
    let parent = resultat;
    for (let i = 0; i < op.c.length - 1; i++) {
      const k = op.c[i];
      parent[k] = copier(parent[k]);
      parent = parent[k];
    }
    const k = op.c[op.c.length - 1];
    if (op.x) delete parent[k];
    else if (op.l != null) {
      parent[k] = copier(parent[k]);
      parent[k].length = op.l;
    } else parent[k] = op.v;
  }
  return resultat;
}

/** Le message en morceaux de texte prêts à partir sur le canal. */
export function decouper(message, id) {
  const texte = JSON.stringify(message);
  if (texte.length <= TAILLE_MORCEAU) return [texte];
  const n = Math.ceil(texte.length / TAILLE_MORCEAU);
  return Array.from({ length: n }, (_, i) => JSON.stringify({ t: 'morceau', id, i, n, d: texte.slice(i * TAILLE_MORCEAU, (i + 1) * TAILLE_MORCEAU) }));
}

const EN_COURS_MAX = 4;

/** Le message d'un client, tel que l'hôte le lit : court et d'un seul tenant, ou null. */
export function lireMessageDeClient(texte) {
  if (typeof texte !== 'string' || texte.length > TAILLE_MAX_CLIENT) return null;
  try {
    return JSON.parse(texte);
  } catch {
    return null;
  }
}

/**
 * Recolle les morceaux reçus. `recevoir(texte)` rend le message complet, ou null tant qu'il en
 * manque ; un texte trop long ou illisible est ignoré.
 */
export class Recolleur {
  constructor() {
    this.enCours = new Map();
  }

  recevoir(texte) {
    if (typeof texte !== 'string' || texte.length > TAILLE_MAX) return null;
    let m;
    try {
      m = JSON.parse(texte);
    } catch {
      return null;
    }
    if (m?.t !== 'morceau') return m;
    const { id, i, n, d } = m;
    if (!Number.isInteger(id) || !Number.isInteger(i) || !Number.isInteger(n) || i < 0 || i >= n || n * TAILLE_MORCEAU > TAILLE_MAX) return null;
    if (typeof d !== 'string' || d.length > TAILLE_MORCEAU) return null;
    if (!this.enCours.has(id)) {
      // Peu de messages se chevauchent sur un canal ordonné : au-delà, le plus ancien est abandonné.
      if (this.enCours.size >= EN_COURS_MAX) this.enCours.delete(this.enCours.keys().next().value);
      this.enCours.set(id, { n, parts: [], recus: 0 });
    }
    const e = this.enCours.get(id);
    if (e.n !== n) return null;
    if (e.parts[i] == null) e.recus += 1;
    e.parts[i] = d;
    if (e.recus < e.n) return null;
    this.enCours.delete(id);
    // Un seul message en cours à la fois sur un canal ordonné : les restes d'un message abandonné partent.
    for (const autre of this.enCours.keys()) if (autre < id) this.enCours.delete(autre);
    try {
      return JSON.parse(e.parts.join(''));
    } catch {
      return null;
    }
  }
}
