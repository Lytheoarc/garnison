// Protocole du jeu à plusieurs (étape 7) : messages JSON entre l'hôte et chaque client, en étoile.
// Chaque message porte `t` (son type) et `v` (la version du protocole). L'hôte calcule toute la
// partie : les clients envoient des actions et affichent l'état reçu. Voir l'onglet « Réseau »
// du GDD.

export const VERSION_PROTOCOLE = 1;

/** Taille maximale d'un message reçu, en caractères. Un état de campagne pèse quelques dizaines de Ko. */
export const TAILLE_MAX = 3_000_000;

/** Morceaux d'un long message : assez petits pour tous les navigateurs, même avec des accents. */
export const TAILLE_MORCEAU = 15_000;

/** Codes de salon : 5 caractères, sans 0, O, 1, I ni L, faciles à dicter sur Discord. */
export const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LONGUEUR_CODE = 5;
export const PREFIXE_PAIR = 'garnison-';

/** Battement : un ping toutes les 5 s ; sans nouvelles depuis 15 s, la connexion est tenue pour coupée. */
export const PING_MS = 5000;
export const SILENCE_MAX_MS = 15000;

/** Au corps à corps, l'IA choisit la cible d'un joueur déconnecté après ce délai. */
export const DELAI_CHOIX_ABSENT_MS = 10000;

/**
 * Actions que seul l'hôte envoie : la console, les dés libres, les sièges, et le choix de la mission
 * (« le groupe choisit à l'oral, l'hôte valide dans le jeu »). « avancer » fait avancer le combat :
 * il est à l'hôte aussi, sauf sur la carte du monde, où il fait avancer le groupe d'une case.
 */
export const ACTIONS_DE_L_HOTE = new Set(['console', 'lancer', 'sieges', 'choisir-mission']);

/** Cette action est-elle réservée à l'hôte, dans cet état ? */
export const reserveeALHote = (etat, action) => ACTIONS_DE_L_HOTE.has(action.type) || (action.type === 'avancer' && etat.mode !== 'carte');

/** Messages attendus dans chaque sens. */
export const DU_CLIENT = new Set(['bonjour', 'action', 'resync', 'prendre-siege', 'rendre-siege', 'ping', 'pong']);
export const DE_L_HOTE = new Set(['bienvenue', 'refus-connexion', 'maj', 'etat', 'refus', 'sieges', 'ping', 'pong']);

/** Tire un code de salon. `hasard` rend un nombre dans [0, 1[. */
export function tirerCode(hasard = Math.random) {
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
export function tirerJeton(hasard = Math.random) {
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

const estObjet = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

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
    case 'etat':
      return Number.isInteger(m.rev) && estObjet(m.etat) && (m.evenements == null || Array.isArray(m.evenements)) ? null : 'mise à jour illisible';
    case 'sieges':
      return Array.isArray(m.joueurs) && estObjet(m.sieges) ? null : 'salon illisible';
    default:
      return null;
  }
}

/** Le message en morceaux de texte prêts à partir sur le canal. */
export function decouper(message, id) {
  const texte = JSON.stringify(message);
  if (texte.length <= TAILLE_MORCEAU) return [texte];
  const n = Math.ceil(texte.length / TAILLE_MORCEAU);
  return Array.from({ length: n }, (_, i) => JSON.stringify({ t: 'morceau', id, i, n, d: texte.slice(i * TAILLE_MORCEAU, (i + 1) * TAILLE_MORCEAU) }));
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
    if (!Number.isInteger(i) || !Number.isInteger(n) || n < 1 || n * TAILLE_MORCEAU > TAILLE_MAX || typeof d !== 'string') return null;
    if (!this.enCours.has(id)) this.enCours.set(id, { n, parts: [], recus: 0 });
    const e = this.enCours.get(id);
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
