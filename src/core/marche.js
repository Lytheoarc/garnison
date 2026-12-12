// Le marché et la Forge, entre deux missions : offres rares du retour, achats et ventes d'un joueur
// pour ses personnages, équipement amélioré, objets qui passent d'un personnage à un autre.

import { refus, fermer } from './regles.js';
import { tablesAtouts, atoutsDe } from './atouts.js';
import { catalogue, marchandise, verrouMarchandise, raresEnPlus, prixEnVille, familiersEnVente, sommeCode, NOMS_RESSOURCES } from './ville.js';
import { cranSuivant } from './ameliorations.js';
import { deplacerObjet } from './inventaire.js';
import { saisonDe, effetsDeSaison } from './saisons.js';
import { ouvrir, perso, lancer, vivant, horsDeSonOnglet, participantsLibres, objetDe, nomObjet } from './outils-apres.js';

/**
 * Les offres limitées du marché : les objets communs sont toujours en vente une fois débloqués ;
 * les rares n'arrivent qu'ici, sur un test de 2D6 au moins égal à leur rareté (Débrouillard).
 */
export function remplirMarche(x) {
  const { d, a, c } = x;
  const cfg = d.apresMission.marche;
  const tables = tablesAtouts(d);
  const libres = participantsLibres(x);
  // La Foire de l'été rend les objets rares plus faciles à trouver toute la saison.
  const foire = effetsDeSaison(c, saisonDe(d, c.numero)).reduce((t, e) => t + (e.rarete ?? 0), 0);
  const bonus = Math.max(0, ...libres.map((p) => Number(atoutsDe(p, tables).atouts.rarete) || 0)) + foire;
  // Un colporteur peut apporter un objet rare que le Marché n'a pas encore débloqué.
  const pool = catalogue(d).filter((o) => typeof o.rarete === 'number' && String(o.vendu_par).startsWith('marche') && verrouMarchandise(d, c, o) && o.v1 === 'oui');
  const essais = cfg.raresEssayes + raresEnPlus(d, c.ville);
  for (let i = 0; i < essais && pool.length; i++) {
    const o = pool.splice(x.t.entre(0, pool.length - 1), 1)[0];
    if (x.t.d6() + x.t.d6() + bonus >= o.rarete) a.marche.offres.push({ id: `m${a.prochainObjet++}`, objet: o.id, prix: o.prix, origine: 'objet rare' });
  }
}

/** Le marché est dans l'onglet de chaque joueur, pour son champion et ses suivants. */
function marcheOuvert(etat, action, p) {
  if (etat.apres.etape !== 'marche') return 'le marché ouvre après le partage';
  if (p.siege == null) return 'ce suivant attend à la garnison : un champion doit le prendre';
  if (horsDeSonOnglet(etat, action, p.siege)) return "ce n'est pas ton personnage";
  if (etat.apres.termines[p.siege]) return 'cet onglet est terminé';
  return null;
}

/** Acheter : un objet commun débloqué (action.objet), ou une offre rare du marché (action.offre). */
export function acheter(etat, action, donnees) {
  const p = etat.campagne.personnages.find((k) => k.id === action.perso);
  if (!vivant(p)) return refus(etat, 'personnage inconnu');
  const ferme = marcheOuvert(etat, action, p);
  if (ferme) return refus(etat, ferme);
  let offre = action.offre ? etat.apres.marche.offres.find((o) => o.id === action.offre) : null;
  if (action.offre && !offre) return refus(etat, 'offre inconnue');
  const o = marchandise(donnees, offre?.objet ?? action.objet);
  if (!o) return refus(etat, 'objet inconnu');
  if (!offre) {
    const verrou = verrouMarchandise(donnees, etat.campagne, o);
    if (verrou) return refus(etat, `${o.nom} : ${verrou}`);
  }
  const x = ouvrir(etat, donnees);
  const q = perso(x, p.id);
  let prix = offre?.prix ?? prixEnVille(donnees, etat.campagne, o);
  const notes = [];
  // Marchandage : -2D6 écus sur un objet, une fois par après-mission.
  const marchandage = atoutsDe(q, tablesAtouts(donnees)).atouts.marchandage;
  if (marchandage && !x.a.marche.marchandage.includes(q.id)) {
    const remise = lancer(x, marchandage);
    prix = Math.max(1, prix - remise);
    x.a.marche.marchandage.push(q.id);
    notes.push(`marchandage : -${remise} écus`);
  }
  if ((x.c.bourses[q.siege] ?? 0) < prix) return refus(etat, `pas assez d'écus : ${prix} pour ${x.c.bourses[q.siege] ?? 0}`);
  x.c.bourses[q.siege] -= prix;
  q.equipement.push(o.id);
  if (offre) x.a.marche.offres = x.a.marche.offres.filter((k) => k.id !== offre.id);
  x.a.echanges.push({ type: 'achat', perso: q.id, objet: o.id, prix });
  x.ev.push({ type: 'achat', perso: q.id, objet: o.id, nom: o.nom, prix, notes });
  return fermer(x);
}

/** Acheter un familier vendu en ville (chien de chasse de la Cabane, niveau 2). */
export function acheterFamilier(etat, action, donnees) {
  const p = etat.campagne.personnages.find((k) => k.id === action.perso);
  if (!vivant(p)) return refus(etat, 'personnage inconnu');
  const ferme = marcheOuvert(etat, action, p);
  if (ferme) return refus(etat, ferme);
  const vente = familiersEnVente(donnees, etat.campagne).find((k) => k.id === action.familier);
  if (!vente) return refus(etat, "ce familier n'est pas en vente");
  if (p.familier) return refus(etat, `${p.nom} a déjà un familier`);
  if ((etat.campagne.bourses[p.siege] ?? 0) < vente.prix) return refus(etat, `pas assez d'écus : ${vente.prix}`);
  const x = ouvrir(etat, donnees);
  const q = perso(x, p.id);
  x.c.bourses[q.siege] -= vente.prix;
  q.familier = vente.id;
  x.ev.push({ type: 'achat', perso: q.id, objet: vente.id, nom: vente.nom, prix: vente.prix, notes: [] });
  return fermer(x);
}


/**
 * L'inventaire, au marché et en ville : prendre un objet à la réserve (gratuit), l'y ranger, ou le
 * donner à un autre de ses personnages. Les règles du déplacement sont dans src/core/inventaire.js.
 */
export function inventaire(etat, action, donnees) {
  if (!['marche', 'ville'].includes(etat.apres.etape)) return refus(etat, "l'inventaire s'ouvre au marché, après le partage");
  const de = action.type === 'prendre' ? null : action.perso;
  const vers = { prendre: action.perso, ranger: null, donner: action.a }[action.type];
  for (const id of [de, vers]) {
    const p = id && etat.campagne.personnages.find((k) => k.id === id);
    if (p && horsDeSonOnglet(etat, action, p.siege)) return refus(etat, "ce n'est pas ton personnage");
  }
  const x = ouvrir(etat, donnees);
  const raison = deplacerObjet(donnees, x.c, { objet: action.objet, de, vers });
  if (raison) return refus(etat, raison);
  const type = { prendre: 'prise', ranger: 'rangement', donner: 'don' }[action.type];
  x.ev.push({ type, perso: de ?? vers, a: action.type === 'donner' ? vers : null, objet: action.objet, nom: nomObjet(donnees, action.objet) });
  return fermer(x);
}

export function vendre(etat, action, donnees) {
  const p = etat.campagne.personnages.find((k) => k.id === action.perso);
  if (!vivant(p) || !p.equipement.includes(action.objet)) return refus(etat, "il n'a pas cet objet");
  const ferme = marcheOuvert(etat, action, p);
  if (ferme) return refus(etat, ferme);
  const objet = objetDe(donnees, action.objet);
  if (!objet || objet.type === 'naturelle') return refus(etat, 'cela ne se vend pas');
  const x = ouvrir(etat, donnees);
  const q = perso(x, p.id);
  q.equipement.splice(q.equipement.indexOf(action.objet), 1);
  const prix = Math.floor(objet.prix * donnees.apresMission.marche.venteAuPrixDe);
  x.c.bourses[q.siege] = (x.c.bourses[q.siege] ?? 0) + prix;
  x.a.echanges.push({ type: 'vente', perso: q.id, objet: action.objet, prix });
  x.ev.push({ type: 'vente', perso: q.id, objet: action.objet, prix });
  return fermer(x);
}

/** Ce qu'il manque pour forger le cran suivant d'un objet, ou null : Forge, écus du joueur, Fer et Reliques de la ville. */
export function verrouDeForge(donnees, c, siege, cran) {
  const forge = sommeCode(donnees, c.ville, 'forge');
  if (forge < cran.forge) return `il vous manque la Forge${cran.forge > 1 ? ` niveau ${cran.forge}` : ''}`;
  if ((c.bourses[siege] ?? 0) < cran.ecus) return `il manque ${cran.ecus - (c.bourses[siege] ?? 0)} écus`;
  for (const k of ['F', 'R']) if ((c.stock[k] ?? 0) < cran[k]) return `il manque ${cran[k] - (c.stock[k] ?? 0)} ${NOMS_RESSOURCES[k]} à la ville`;
  return null;
}

/** Faire forger le cran suivant d'une arme ou d'une protection portée (data/ameliorations.json). */
export function ameliorer(etat, action, donnees) {
  const p = etat.campagne.personnages.find((k) => k.id === action.perso);
  if (!vivant(p) || !p.equipement.includes(action.objet)) return refus(etat, "il n'a pas cet objet");
  const ferme = marcheOuvert(etat, action, p);
  if (ferme) return refus(etat, ferme);
  const cran = cranSuivant(donnees, action.objet);
  if (!cran) return refus(etat, 'cet objet ne peut pas être mieux forgé');
  const verrou = verrouDeForge(donnees, etat.campagne, p.siege, cran);
  if (verrou) return refus(etat, verrou);
  const x = ouvrir(etat, donnees);
  const q = perso(x, p.id);
  x.c.bourses[q.siege] -= cran.ecus;
  for (const k of ['F', 'R']) if (cran[k]) x.c.stock[k] -= cran[k];
  q.equipement.splice(q.equipement.indexOf(action.objet), 1, cran.id);
  x.a.echanges.push({ type: 'forge', perso: q.id, objet: cran.id, prix: cran.ecus });
  x.ev.push({ type: 'forge', perso: q.id, objet: cran.id, nom: nomObjet(donnees, cran.id), texte: cran.texte, prix: cran.ecus });
  return fermer(x);
}
