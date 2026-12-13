// État de partie. L'état est un objet sérialisable : `appliquer(etat, action)` rend un nouvel
// état et des événements, sans jamais modifier l'état reçu. Aucune règle ne vit dans l'interface.
// Depuis l'étape 4, une partie est un combat de mission (voir combat.js et mission.js).

import { Tirage } from './des.js';
import { refus } from './regles.js';
import { appliquerCombat, VERSION_ETAT } from './combat.js';
import { creerMission } from './mission.js';
import { entrerApresMission, appliquerApres } from './apres-mission.js';
import { appliquerMonde } from './monde.js';
import { ajouterHeros } from './ville.js';
import { attribuerSieges } from './sieges.js';
import { prendreDansLaGarnison } from './renforts.js';
import { renommer } from './noms.js';
import { creerPersonnage } from './creation.js';
import { migrer } from './migration.js';

export { VERSION_ETAT };

/** Nouvelle partie : la mission 1 avec la graine et le nombre de personnages donnés. */
export function creerPartie(donnees, options = {}) {
  return creerMission(donnees, options);
}


/**
 * Applique une action. Rend { etat, evenements } ; une action refusée laisse l'état intact.
 * `donnees` : les tables du jeu, dont l'après-mission a besoin (blessures graves, progression,
 * exploration, marché) ; l'hôte les tient, le combat s'en passe.
 */
export function appliquer(etat, action, donnees = null) {
  if (!action || typeof action.type !== 'string') return refus(etat, 'action illisible');
  if (action.type === 'lancer') return lancerDes(etat, action);
  if (action.type === 'sieges') return attribuerSieges(etat, action);
  if (action.type === 'renommer') return renommer(etat, action);
  if (action.type === 'creer-personnage') return creerPersonnage(etat, action, donnees);
  if (action.type === 'garnison') return prendreDansLaGarnison(etat, action, donnees);
  if (action.type === 'apres-mission') return entrerApresMission(etat, donnees);
  if (action.type === 'console' && action.commande === 'heros') return herosDEssai(etat, action, donnees);
  if (action.type === 'console' && ['ressources', 'ecus'].includes(action.commande)) return donsDEssai(etat, action);
  if (etat.mode === 'apres') return appliquerApres(etat, action, donnees);
  if (etat.mode === 'carte' && action.type === 'demi-tour') {
    // Le groupe rentre sans combattre : l'après-mission s'ouvre tout de suite.
    const r = appliquerMonde(etat, action, donnees);
    if (r.etat === etat) return r;
    const retour = entrerApresMission(r.etat, donnees);
    return { etat: retour.etat, evenements: [...r.evenements, ...retour.evenements] };
  }
  if (etat.mode === 'carte' || action.type === 'reprendre-trajet') return appliquerMonde(etat, action, donnees);
  return appliquerCombat(etat, action);
}

/** Console d'essai : des ressources pour la ville, ou des écus pour chaque joueur. */
function donsDEssai(etat, action) {
  if (!etat.campagne) return refus(etat, 'pas de campagne en cours');
  const n = Math.max(0, Math.round(Number(action.nombre) || (action.commande === 'ecus' ? 100 : 1000)));
  const s = structuredClone({ ...etat, carte: null, regles: null });
  s.carte = etat.carte;
  s.regles = etat.regles;
  const c = s.campagne;
  if (action.commande === 'ressources') for (const k of ['B', 'P', 'F', 'V']) c.stock[k] = (c.stock[k] ?? 0) + n;
  else for (const k of c.sieges) c.bourses[k.numero] = (c.bourses[k.numero] ?? 0) + n;
  return { etat: s, evenements: [{ type: 'console', commande: action.commande, texte: action.commande === 'ressources' ? `+${n} Bois, Pierre, Fer et Vivres` : `+${n} écus pour chaque joueur` }] };
}

/** Console : un héros et un suivant rejoignent le groupe, entre deux missions seulement. */
function herosDEssai(etat, action, donnees) {
  if (!etat.campagne || !['apres', 'carte'].includes(etat.mode) || etat.campagne.voyage) {
    return refus(etat, "un héros se joint entre deux missions : pendant l'après-mission, ou sur la carte avant de partir");
  }
  const { carte, regles, ...reste } = etat;
  const s = structuredClone(reste);
  s.carte = carte;
  s.regles = regles;
  const t = new Tirage(etat.alea);
  const [champion, suivant] = ajouterHeros(t, donnees, regles, s.campagne, action.archetype || null);
  s.alea = t.alea;
  return { etat: s, evenements: [{ type: 'console', commande: 'heros', texte: `${champion.nom} (${champion.metier}) et son suivant ${suivant.nom} (${suivant.metier}) rejoignent le groupe, siège ${champion.siege}` }] };
}

/** Jet libre depuis la console : il passe par les dés de la partie et reste rejouable. */
function lancerDes(etat, { expression }) {
  const t = new Tirage(etat.alea);
  let total;
  try {
    total = t.lancer(expression);
  } catch (erreur) {
    return refus(etat, erreur.message);
  }
  return { etat: { ...etat, alea: t.alea }, evenements: [{ type: 'jet', expression, total, des: t.jets.map((j) => j.valeur) }] };
}

// ---------- Sauvegarde ----------

export function exporter(etat) {
  return JSON.stringify(etat);
}

/** Relit une partie ; `donnees` : les tables du jour, pour remettre à niveau une partie d'avant. */
export function importer(texte, donnees = null) {
  let etat;
  try {
    etat = JSON.parse(texte);
  } catch {
    throw new Error('sauvegarde illisible');
  }
  if (etat?.version !== VERSION_ETAT || !etat.carte || !Array.isArray(etat.combattants) || !Number.isInteger(etat.alea)) {
    throw new Error('sauvegarde incompatible');
  }
  return migrer(etat, donnees);
}
