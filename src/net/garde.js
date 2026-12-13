// La garde du salon : ce que l'hôte accepte d'un navigateur qu'il ne connaît pas. Le moteur vérifie
// déjà les règles ; ici on écarte avant lui les actions réservées, les champs inconnus, les valeurs
// qui ne sont ni un texte court, ni un nombre, ni oui ou non, et les avalanches de messages.

/** Les actions qu'un client peut envoyer. Tout le reste est à l'hôte : console, dés libres, sièges, choix de la mission. */
const ACTIONS_DES_CLIENTS = new Set([
  // Combat.
  'deplacer', 'charger', 'tirer', 'capacite', 'choisir', 'pret', 'se-replier', 'apres-mission',
  // Après-mission, marché et ville.
  'fonder', 'resoudre', 'terminer', 'etape-suivante', 'partager', 'attribuer', 'acheter', 'vendre', 'ameliorer', 'acheter-familier',
  'prendre', 'ranger', 'donner', 'construire', 'reparer', 'annuler-chantier', 'recruter', 'affecter', 'liberer',
  'changer-classe', 'troquer', 'benir', 'promouvoir', 'secours', 'mission-suivante',
  // Carte du monde et trajet.
  'choisir-route', 'avancer', 'repondre', 'duel', 'refuser-duel', 'combattre', 'demi-tour', 'retour-ville', 'reprendre-trajet',
  // À tout moment.
  'renommer', 'garnison', 'creer-personnage',
]);

const CHAMPS = [
  'id', 'cible', 'q', 'r', 'capacite', 'pret', 'replier', 'choix', 'option', 'siege', 'perso', 'nom', 'a', 'objet', 'offre', 'familier',
  'de', 'vers', 'ecus', 'batiment', 'recrue', 'champion', 'suivant', 'classe', 'donne', 'recoit', 'fois', 'route',
  'archetype', 'bonus', 'qualite', 'defaut', 'etoffe', 'peau', 'cheveux', 'coupe', 'barbe',
  'site', 'couleur', 'embleme',
];
const TEXTE_MAX = 80;

const valeurSimple = (x) => x === null || typeof x === 'boolean' || Number.isFinite(x) || (typeof x === 'string' && x.length <= TEXTE_MAX);

/**
 * L'action d'un client, réduite à ses champs connus, au nom de `joueur` (celui de la connexion,
 * jamais celui du message). Rend null si elle lui est interdite ou si elle est illisible.
 * « avancer » fait avancer le combat : il est à l'hôte, sauf sur la carte du monde.
 */
export function actionDuClient(etat, action, joueur) {
  if (!ACTIONS_DES_CLIENTS.has(action.type) || (action.type === 'avancer' && etat.mode !== 'carte')) return null;
  const propre = { type: action.type };
  for (const champ of CHAMPS) {
    if (!Object.hasOwn(action, champ)) continue;
    if (!valeurSimple(action[champ])) return null;
    propre[champ] = action[champ];
  }
  return { ...propre, joueur };
}

/** Réserve de messages d'une connexion : elle se remplit avec le temps, chaque message en prend une part. */
const RESERVE = 60;
const PAR_SECONDE = 15;
const COUTS = { bonjour: 10, resync: 10, 'prendre-siege': 5, 'rendre-siege': 5 };
/** Au-delà de tant de messages refusés, ce n'est plus un joueur pressé : on coupe. */
const REFUS_MAX = 300;

export class Debit {
  constructor(maintenant = Date.now()) {
    this.reserve = RESERVE;
    this.quand = maintenant;
    this.refus = 0;
  }

  /** Ce message passe-t-il ? Rend 'oui', 'non' (ignoré) ou 'couper'. */
  passer(type, maintenant = Date.now()) {
    this.reserve = Math.min(RESERVE, this.reserve + (Math.max(0, maintenant - this.quand) / 1000) * PAR_SECONDE);
    this.quand = maintenant;
    const cout = COUTS[type] ?? 1;
    if (this.reserve >= cout) {
      this.reserve -= cout;
      if (this.reserve > RESERVE / 2) this.refus = 0;
      return 'oui';
    }
    this.refus += 1;
    return this.refus > REFUS_MAX ? 'couper' : 'non';
  }
}
