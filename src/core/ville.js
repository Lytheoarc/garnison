// Ville et garnison (étape 10) : bâtiments à deux niveaux, chantiers payés sur le stock de la ville
// et finis au retour de la mission suivante, production à chaque retour, niveau de la ville, classes
// ouvertes par les bâtiments, places de garnison et recrues proposées comme suivants. Les chiffres
// viennent des données : batiments.tsv, classes.tsv, economie.json (niveaux, garnison).

import { lireQuantites, lireRegles } from './donnees.js';
import { creerRecrue, archetypesDeChampion } from './mission.js';
import { personnageDe, pisteDe } from './campagne.js';
import { capacitesDeDepart } from './capacites.js';
import { saisonDe, effetsDeSaison } from './saisons.js';
import { archetypesDesNations, sommeNations, effetNations, productionDesNations, prixDesNations } from './nations.js';

const villeDeDepart = () => ({ batiments: {}, chantiers: [], niveau: 'camp' });

/** Les bâtiments de la V1, dans l'ordre des données. */
export const batimentsV1 = (d) => d.batiments.filter((b) => b.v1 === 'oui');
const rangDe = (d, id) => d.economie.niveaux.findIndex((n) => n.id === id);
export const nomNiveau = (d, id) => d.economie.niveaux.find((n) => n.id === id)?.nom ?? id;
/** Le nom de chaque ressource, par sa lettre. */
export const NOMS_RESSOURCES = { B: 'Bois', P: 'Pierre', F: 'Fer', V: 'Vivres', R: 'Reliques' };
export const texteRessources = (q) => Object.entries(q).map(([k, v]) => `${v} ${NOMS_RESSOURCES[k] ?? k}`).join(', ');

/** Les bâtiments construits (niveau 1 ou 2). */
const construits = (ville) => Object.keys(ville.batiments).filter((id) => ville.batiments[id] > 0);

/** Les bâtiments construits et en état : un bâtiment endommagé ne produit plus et ne compte plus pour le niveau. */
const actifs = (ville) => construits(ville).filter((id) => !ville.endommages?.[id]);

/** Le niveau de la ville : le plus haut dont le nombre de bâtiments et les bâtiments requis sont là. */
export function niveauDe(d, ville) {
  const faits = actifs(ville);
  let niveau = d.economie.niveaux[0];
  for (const n of d.economie.niveaux) {
    if (faits.length >= n.batiments && n.requis.every((r) => faits.includes(r))) niveau = n;
    else break;
  }
  return niveau.id;
}

/** Ce qui manque pour le niveau suivant : { niveau, batiments manquants, requis manquants } ou null. */
export function niveauSuivant(d, ville) {
  const suivant = d.economie.niveaux[rangDe(d, ville.niveau) + 1];
  if (!suivant) return null;
  const faits = actifs(ville);
  return { id: suivant.id, nom: suivant.nom, manque: Math.max(0, suivant.batiments - faits.length), requis: suivant.requis.filter((r) => !faits.includes(r)) };
}

/** Ce qu'on peut faire d'un bâtiment : le construire (niveau 1), l'améliorer (niveau 2), ou rien, et pourquoi. */
export function etatBatiment(d, c, id) {
  const b = d.batiments.find((k) => k.id === id);
  const ville = c.ville;
  const actuel = ville.batiments[id] ?? 0;
  const chantier = ville.chantiers.find((k) => k.id === id) ?? null;
  const prochain = actuel < 2 ? actuel + 1 : null;
  const cout = prochain ? lireQuantites(b[`cout${prochain}`]) : {};
  const endommage = ville.endommages?.[id] ?? null;
  const res = { id, nom: b.nom, quartier: b.quartier, actuel, chantier, prochain, cout, effet: prochain ? b[`effet${prochain}`] : null, possible: false, raison: null, endommage, reparation: endommage === 'reparation' ? coutReparation(d, c, id) : null };
  // Le niveau 1 s'ouvre au palier du bâtiment ; le niveau 2, au niveau de ville suivant.
  const requis = prochain ? rangDe(d, b.palier) + (prochain - 1) : null;
  const manque = Object.entries(cout).filter(([k, v]) => (c.stock[k] ?? 0) < v);
  if (endommage) res.raison = endommage === 'printemps' ? "fermé par le froid jusqu'au printemps" : "endommagé : à réparer avant de l'améliorer";
  else if (chantier) res.raison = 'en chantier, fini au retour de la mission';
  else if (!prochain) res.raison = 'au niveau 2';
  else if (prochain === 2 && lireRegles(b.regles2).some((r) => r.code === 'apres-v1')) res.raison = 'niveau 2 après la V1';
  else if (rangDe(d, ville.niveau) < requis) res.raison = `${prochain === 1 ? 'se construit' : 'niveau 2'} à partir du niveau ${nomNiveau(d, d.economie.niveaux[requis].id)}`;
  else if (manque.length) res.raison = `il manque ${texteRessources(Object.fromEntries(manque.map(([k, v]) => [k, v - (c.stock[k] ?? 0)])))}`;
  else res.possible = true;
  return res;
}

/** Places de garnison : celles du camp, ou plus avec la Caserne (code garnison:N). */
export function placesDeGarnison(d, ville) {
  let places = d.economie.garnison.placesAuCamp;
  for (const id of construits(ville)) {
    const b = d.batiments.find((k) => k.id === id);
    for (const r of lireRegles(b?.[`regles${ville.batiments[id]}`])) if (r.code === 'garnison') places = Math.max(places, Number(r.args[0]));
  }
  return places;
}

/** Classes ouvertes : celles d'office et celles des bâtiments construits (« chapelle:2 » : au niveau 2). */
export function classesOuvertes(d, ville) {
  return d.classes.filter((k) => {
    if (k.v1 === 'non') return false;
    if (k.ouverte_par === 'd-office') return true;
    const [id, niveau = '1'] = String(k.ouverte_par).split(':');
    return (ville.batiments[id] ?? 0) >= Number(niveau);
  }).map((k) => k.id);
}

/**
 * Le retour en ville, au début de l'après-mission : les bâtiments déjà debout produisent, puis les
 * chantiers lancés avant cette mission se terminent. Change la campagne en place ; rend le résumé.
 */
export function retourEnVille(d, c) {
  const ville = (c.ville ??= villeDeDepart());
  ville.recents = [];
  const avant = ville.niveau;
  const production = {};
  for (const b of productionParBatiment(d, c, c.numero)) {
    for (const [k, v] of Object.entries(b.production)) production[k] = (production[k] ?? 0) + v;
  }
  // Les nations amies envoient aussi leur part (Grisefonte : du Fer).
  for (const [k, v] of Object.entries(productionDesNations(d, c))) production[k] = (production[k] ?? 0) + v;
  for (const [k, v] of Object.entries(production)) c.stock[k] = (c.stock[k] ?? 0) + v;
  // L'hiver, il faut se chauffer : le Bois brûlé part tout seul du stock ; à 0, le froid entre en ville.
  const brule = boisBrule(d, c, c.numero);
  const reste = (c.stock.B ?? 0) - brule;
  const froid = brule > 0 && reste <= 0;
  if (brule) c.stock.B = Math.max(0, reste);
  const finis = ville.chantiers.filter((k) => k.lance < c.numero);
  for (const k of finis) ville.batiments[k.id] = k.niveau;
  ville.chantiers = ville.chantiers.filter((k) => k.lance >= c.numero);
  ville.niveau = niveauDe(d, ville);
  c.classesOuvertes = classesOuvertes(d, ville);
  return { production, brule, froid, finis: finis.map((k) => ({ id: k.id, niveau: k.niveau })), avant, apres: ville.niveau };
}

/** Lance un chantier : paie le coût sur le stock. Rend un texte de refus, ou null. */
export function lancerChantier(d, c, id) {
  if (!d.batiments.some((b) => b.id === id && b.v1 === 'oui')) return 'bâtiment inconnu';
  const e = etatBatiment(d, c, id);
  if (!e.possible) return `${e.nom} : ${e.raison}`;
  for (const [k, v] of Object.entries(e.cout)) c.stock[k] -= v;
  // Construit tout de suite (décision du 7 décembre, 20 h 07) : il produit dès le retour suivant.
  c.ville.batiments[id] = e.prochain;
  (c.ville.recents ??= []).push({ id, niveau: e.prochain, lance: c.numero });
  c.ville.niveau = niveauDe(d, c.ville);
  c.classesOuvertes = classesOuvertes(d, c.ville);
  return null;
}

/** Annule une construction faite pendant cet après-mission : le coût revient au stock. */
export function annulerChantier(d, c, id) {
  const k = (c.ville.recents ?? []).find((x) => x.id === id && x.lance === c.numero && c.ville.batiments[id] === x.niveau);
  if (!k) return 'rien à annuler ici';
  const b = d.batiments.find((x) => x.id === id);
  for (const [r, v] of Object.entries(lireQuantites(b[`cout${k.niveau}`]))) c.stock[r] = (c.stock[r] ?? 0) + v;
  if (k.niveau === 1) delete c.ville.batiments[id];
  else c.ville.batiments[id] = 1;
  c.ville.recents = c.ville.recents.filter((x) => x !== k);
  c.ville.niveau = niveauDe(d, c.ville);
  c.classesOuvertes = classesOuvertes(d, c.ville);
  return null;
}

/** Complète les recrues proposées en ville (economie.json, garnison.recruesProposees, plus celles des événements). */
export function proposerRecrues(t, d, regles, c) {
  c.garnison ??= [];
  // Une nation amie (Hohenbrand) envoie une recrue de plus.
  const voulues = d.economie.garnison.recruesProposees + (c.recrues ?? 0) + sommeNations(d, c, 'recrues');
  c.recrues = 0;
  // Le repenti : une recrue de plus, qui arrive avec un trait négatif.
  let marquees = c.recruesMarquees ?? 0;
  c.recruesMarquees = 0;
  const pris = { prenoms: new Set(c.personnages.map((p) => p.nom)), surnoms: new Set(c.personnages.map((p) => p.surnom)) };
  // Au premier passage en ville, la garnison offre ses premiers suivants disponibles.
  if (!c.premiersDisponibles) {
    c.premiersDisponibles = true;
    for (let i = 0; i < (d.economie.garnison.disponiblesAuDepart ?? 0); i++) {
      const recrue = creerRecrue(t, d, t.choisir(archetypesDeRecrue(d, c.ville, c)), pris);
      c.personnages.push(personnageDe(t, d, regles, recrue, { id: `p${c.prochainId++}`, siege: null, joueur: null, role: 'suivant', champion: null }));
    }
  }
  while (c.garnison.length < voulues) {
    const recrue = creerRecrue(t, d, t.choisir(archetypesDeRecrue(d, c.ville, c)), pris);
    const p = personnageDe(t, d, regles, recrue, { id: `p${c.prochainId++}`, siege: null, joueur: null, role: 'suivant', champion: null });
    // Caserne niveau 2, ou Hohenbrand allié : les recrues arrivent avec une progression (+1 à une caractéristique).
    if (aCode(d, c.ville, 'recruesProgression') || effetNations(d, c, 'recruesProgression')) {
      const k = t.choisir(['MEL', 'TIR', 'FOR', 'ROB', 'INI', 'SF']);
      p.profil[k] += 1;
      p.progressionsOffertes = 1;
    }
    if (marquees > 0) {
      const negatifs = d.traits.filter((k) => k.genre === 'negatif' && k.tirage === 'oui' && !p.traits.includes(k.id));
      if (negatifs.length) p.traits.push(t.choisir(negatifs).id);
      marquees -= 1;
    }
    c.garnison.push(p);
  }
}

/** Les suivants vivants d'un champion. */
export const suivantsDe = (c, championId) => c.personnages.filter((p) => p.champion === championId && (p.etat === 'actif' || p.etat === 'captif'));

/**
 * Les suivants disponibles (décision du 8 décembre) : engagés, sans champion. Avant une mission,
 * chaque champion y prend ses suivants et peut y rendre les siens : ils passent d'un joueur à l'autre.
 */
export const disponibles = (c) => c.personnages.filter((p) => p.role === 'suivant' && !p.champion && p.etat === 'actif');

/** Engage une recrue proposée : elle rejoint les disponibles, ou directement un champion. Rend un refus, ou null. */
export function engager(d, c, recrueId, championId = null) {
  const recrue = (c.garnison ?? []).find((p) => p.id === recrueId);
  const champion = championId ? c.personnages.find((p) => p.id === championId && p.role === 'champion' && p.etat === 'actif') : null;
  if (!recrue) return 'recrue inconnue';
  if (championId && !champion) return 'champion inconnu';
  const raison = pourquoiPasDEngager(d, c, recrue, champion);
  if (raison) return raison;
  c.stock.V -= coutRecrue(d, c, recrue);
  c.garnison = c.garnison.filter((p) => p !== recrue);
  Object.assign(recrue, champion ? { siege: champion.siege, joueur: champion.joueur, champion: champion.id } : { siege: null, joueur: null, champion: null });
  c.personnages.push(recrue);
  return null;
}

/** Un champion prend un suivant disponible (ou celui d'un champion mort). Rend un refus, ou null. */
export function affecter(d, c, suivantId, championId) {
  const p = c.personnages.find((k) => k.id === suivantId && k.role === 'suivant' && k.etat === 'actif');
  const champion = c.personnages.find((k) => k.id === championId && k.role === 'champion' && k.etat === 'actif');
  if (!p) return 'suivant inconnu';
  if (!champion) return 'champion inconnu';
  if (p.champion === champion.id) return `${p.nom} suit déjà ${champion.nom}`;
  const chef = c.personnages.find((k) => k.id === p.champion && (k.etat === 'actif' || k.etat === 'captif'));
  if (chef) return `${p.nom} suit ${chef.nom} : son joueur doit d'abord le rendre à la garnison`;
  const max = d.economie.garnison.suivantsParChampion;
  if (suivantsDe(c, champion.id).length >= max) return `${champion.nom} a déjà ${max} suivants`;
  Object.assign(p, { siege: champion.siege, joueur: champion.joueur, champion: champion.id });
  return null;
}

/** Un suivant retourne parmi les disponibles. Rend un refus, ou null. */
export function liberer(c, suivantId) {
  const p = c.personnages.find((k) => k.id === suivantId && k.role === 'suivant' && k.etat === 'actif');
  if (!p) return 'suivant inconnu';
  if (!p.champion) return `${p.nom} attend déjà à la garnison`;
  Object.assign(p, { siege: null, joueur: null, champion: null });
  return null;
}

// ---------- Guilde : changer de classe ou de rôle ----------

const niveauGuilde = (c) => (c.ville?.endommages?.guilde ? 0 : c.ville?.batiments?.guilde ?? 0);

/** Le prix d'un changement à la Guilde, en écus du joueur : au niveau 2, la classe change gratuitement une fois par saison. */
export function prixGuilde(d, c, p, quoi) {
  if (quoi === 'classe' && niveauGuilde(c) >= 2 && p.guildeSaison !== saisonDe(d, c.numero + 1).index) return 0;
  return d.economie.garnison.guilde[quoi];
}

/** Les rôles de champion possibles : les classes de champion, chacune avec ses capacités. */
export const rolesDeChampion = (d, regles) => archetypesDeChampion(d, regles);

/** Pourquoi ce changement est impossible à la Guilde, ou null. `quoi` : classe ou role. */
function pourquoiPasGuilde(d, regles, c, p, quoi, valeur) {
  if (!niveauGuilde(c)) return 'il faut une Guilde en état';
  if (!p || p.etat !== 'actif') return 'personnage absent';
  if (!p.siege) return "un suivant disponible change à la Guilde une fois qu'un champion l'a pris";
  if (quoi === 'classe') {
    if (!p.classe) return 'pas encore de classe : elle se choisit à la première progression';
    if (valeur === p.classe) return "c'est déjà sa classe";
    if (!(c.classesOuvertes ?? []).includes(valeur)) return 'classe pas encore ouverte en ville';
  } else {
    if (p.role !== 'champion') return 'seul un champion a un rôle';
    if (valeur === (p.classeChampion ?? p.archetype)) return "c'est déjà son rôle";
    if (!rolesDeChampion(d, regles).some((a) => a.id === valeur)) return 'rôle inconnu';
  }
  const prix = prixGuilde(d, c, p, quoi);
  const bourse = c.bourses[p.siege] ?? 0;
  if (bourse < prix) return `il manque ${prix - bourse} écus (${prix} demandés)`;
  return null;
}

/**
 * Change à la Guilde la classe d'un personnage, ou le rôle d'un champion : sa classe de champion et
 * ses capacités, avec autant de capacités débloquées qu'avant, tirées au hasard. Rend un refus, ou null.
 */
export function changerALaGuilde(t, d, regles, c, persoId, quoi, valeur) {
  const p = c.personnages.find((k) => k.id === persoId);
  const raison = pourquoiPasGuilde(d, regles, c, p, quoi, valeur);
  if (raison) return raison;
  const prix = prixGuilde(d, c, p, quoi);
  c.bourses[p.siege] -= prix;
  if (quoi === 'classe') {
    if (!prix) p.guildeSaison = saisonDe(d, c.numero + 1).index;
    p.classe = valeur;
    return null;
  }
  const classe = rolesDeChampion(d, regles).find((a) => a.id === valeur);
  const avant = (p.capacites ?? []).filter((k) => k.debloquee).length;
  Object.assign(p, { classeChampion: classe.id, metier: classe.nom });
  p.capacites = capacitesDeDepart(regles, classe.id, false).map(({ id, debloquee }) => ({ id, debloquee }));
  for (let i = p.capacites.filter((k) => k.debloquee).length; i < avant; i++) {
    const verrouillees = p.capacites.filter((k) => !k.debloquee);
    if (!verrouillees.length) break;
    t.choisir(verrouillees).debloquee = true;
  }
  return null;
}

// ---------- Marchandises : ce qui se vend selon les bâtiments construits ----------

/** Toutes les marchandises : armes (sauf naturelles), armures et objets, avec leur genre. */
export function catalogue(d) {
  return [
    ...d.armes.filter((a) => a.type !== 'naturelle').map((a) => ({ ...a, genre: 'arme' })),
    ...d.armures.map((a) => ({ ...a, genre: 'armure' })),
    ...(d.objets ?? []).map((o) => ({ ...o, genre: 'objet' })),
  ];
}
export const marchandise = (d, id) => catalogue(d).find((o) => o.id === id) ?? null;

const MASCULINS = new Set(['Marché', 'Bûcheron', 'Puits', 'Moulin', 'Comptoir commercial', "Camp d'entraînement", 'Monument', 'Relais des éclaireurs', 'Hôtel de ville', 'Temple', 'Cimetière']);
/** « la Forge », « le Marché », « l'Herboriste ». */
const avecArticle = (nom) => (/^[AEÉÈIOUHÂÊÎÔÛ]/.test(nom) ? `l'${nom}` : MASCULINS.has(nom) ? `le ${nom}` : `la ${nom}`);

/** Pourquoi une marchandise n'est pas en vente : bâtiment qui manque, ou effet pas encore actif ; null sinon. */
export function verrouMarchandise(d, c, o) {
  if (o.vendu_par) {
    const [id, niveau = '1'] = String(o.vendu_par).split(':');
    const b = d.batiments.find((k) => k.id === id);
    if ((c.ville?.batiments[id] ?? 0) < Number(niveau)) {
      const nom = avecArticle(b?.nom ?? id);
      return b?.v1 === 'oui' ? `il vous manque ${nom}${niveau === '2' ? ' niveau 2' : ''}` : `il vous manque ${nom}, après la V1`;
    }
  }
  if (o.v1 !== 'oui') return 'effet pas encore actif, après la V1';
  return null;
}

// ---------- Effets des bâtiments (fin de la V1, 9 décembre) ----------

/** Les règles des bâtiments en état : [{ code, args, batiment }]. */
function reglesDeVille(d, ville) {
  const v = ville ?? villeDeDepart();
  return actifs(v).flatMap((id) => lireRegles(d.batiments.find((b) => b.id === id)?.[`regles${v.batiments[id]}`]).map((r) => ({ ...r, batiment: id })));
}

/** La somme d'un code des bâtiments en état (guet, lotsChasse, pertes…) ; 1 par code sans nombre. */
export const sommeCode = (d, ville, code) => reglesDeVille(d, ville).filter((r) => r.code === code).reduce((n, r) => n + (r.args.length ? Number(r.args.at(-1)) || 0 : 1), 0);

/** Un code des bâtiments en état, avec son premier argument si on le donne. */
export const aCode = (d, ville, code, arg = null) => reglesDeVille(d, ville).some((r) => r.code === code && (arg == null || r.args[0] === arg));

/**
 * Le prix d'un objet en ville : remises des bâtiments (« remise:armure-legere:25 » de la Tannerie,
 * « remedes:50 » de l'Herboriste), double pour une arme de qualité de la Forge.
 */
export function prixEnVille(d, c, o, { qualite = false } = {}) {
  let prix = o.prix ?? 0;
  for (const r of reglesDeVille(d, c.ville)) {
    if (r.code === 'remise' && r.args[0] === o.id) prix = Math.round((prix * (100 - Number(r.args[1]))) / 100);
    if (r.code === 'remedes' && String(o.vendu_par ?? '').startsWith('herboriste')) prix = Math.round((prix * (100 - Number(r.args[0]))) / 100);
  }
  prix = prixDesNations(d, c, o, prix);
  return Math.max(1, qualite ? prix * (d.economie.armeDeQualite?.prixFois ?? 2) : prix);
}

/** Une arme de mêlée peut-elle se vendre « de qualité » (+1 pour toucher) : Forge niveau 2. */
export const qualiteEnVente = (d, c, o) => o.genre === 'arme' && o.type === 'mêlée' && aCode(d, c.ville, 'qualite');

/** Le troc du Marché : [donne, reçoit] par centaine, ou null sans Marché. */
export function tauxDeTroc(d, ville) {
  const r = reglesDeVille(d, ville).filter((k) => k.code === 'troc').sort((a, b) => Number(b.args[1]) / Number(b.args[0]) - Number(a.args[1]) / Number(a.args[0]))[0];
  return r ? [Number(r.args[0]), Number(r.args[1])] : null;
}

/** Troquer au Marché : donner `fois` × taux[0] lots d'une ressource pour fois × taux[1] lots d'une autre (lot : économie). */
export function troquer(d, c, donne, recoit, fois = 1) {
  const taux = tauxDeTroc(d, c.ville);
  if (!taux) return 'il faut un Marché';
  const ressources = ['B', 'P', 'F', 'V'];
  if (!ressources.includes(donne) || !ressources.includes(recoit) || donne === recoit) return 'troc impossible';
  const n = Math.max(1, Math.floor(Number(fois) || 1));
  const lot = d.economie.lotDeTroc ?? 100;
  const part = taux[0] * lot * n;
  if ((c.stock[donne] ?? 0) < part) return `il faut ${part} ${donne} au stock`;
  c.stock[donne] -= part;
  c.stock[recoit] = (c.stock[recoit] ?? 0) + taux[1] * lot * n;
  return null;
}

/**
 * Bénédiction de la Chapelle avant une mission : +1 SF pour la prochaine mission, payée en écus ;
 * au Temple (niveau 2), elle permet aussi de relancer une blessure grave (sauf la mort).
 */
export function benir(d, c, persoId) {
  const p = c.personnages.find((k) => k.id === persoId && k.etat === 'actif');
  const prix = sommeCode(d, c.ville, 'benediction');
  if (!prix) return 'il faut une Chapelle en état';
  if (!p) return 'personnage absent';
  if (p.siege == null) return "un suivant disponible se bénit une fois qu'un champion l'a pris";
  if ((p.temporaires ?? []).some((k) => k.benediction)) return 'déjà béni pour la prochaine mission';
  if ((c.bourses[p.siege] ?? 0) < prix) return `il faut ${prix} écus`;
  c.bourses[p.siege] -= prix;
  const temple = aCode(d, c.ville, 'benedictionRelance');
  const b = d.economie.benediction;
  const effets = Object.entries(b.effets).map(([k, n]) => `${n > 0 ? '+' : ''}${n} ${k}`).join(', ');
  p.temporaires = [...(p.temporaires ?? []), { effets: { ...b.effets }, missions: b.missions, benediction: true, relance: temple, texte: `${effets} (bénédiction${temple ? ', relance une blessure grave' : ''})` }];
  return null;
}

/** Les familiers vendus par les bâtiments (code vente:id:prix, Cabane de chasseur niveau 2). */
export function familiersEnVente(d, c) {
  return reglesDeVille(d, c.ville).filter((r) => r.code === 'vente' && d.familiers.some((f) => f.id === r.args[0]))
    .map((r) => ({ id: r.args[0], prix: Number(r.args[1]) || 30, nom: d.familiers.find((f) => f.id === r.args[0]).nom }));
}

/** Les archétypes des recrues : les communs, plus les rares que des bâtiments ouvrent (Forge, Chapelle, Tour de guet). */
export function archetypesDeRecrue(d, ville, c = null) {
  // Ouverts par les bâtiments, ou envoyés par une nation amie (Nain prospecteur, Guerrier homme-lézard).
  const ouverts = new Set([...reglesDeVille(d, ville).filter((r) => r.code === 'archetype').map((r) => r.args[0]), ...archetypesDesNations(d, c)]);
  const liste = d.archetypes.filter((a) => a.rarete === 'commun' || ouverts.has(a.id));
  return liste.length ? liste : d.archetypes;
}

/** Objets rares de plus essayés au marché grâce aux bâtiments (code rares:N du Marché). */
export function raresEnPlus(d, ville) {
  let n = 0;
  for (const id of construits(ville ?? villeDeDepart())) {
    const b = d.batiments.find((k) => k.id === id);
    for (const r of lireRegles(b?.[`regles${ville.batiments[id]}`])) if (r.code === 'rares') n += Number(r.args[0]);
  }
  return n;
}

// ---------- Recrues : coût en vivres, promotion d'un suivant ----------

/** Vivres demandés par une recrue : plus elle est forte (archétype rare, progressions), plus elle coûte. */
export function coutRecrue(d, c, recrue) {
  const v = d.economie.garnison.vivresParRecrue;
  const rare = d.archetypes.find((a) => a.id === recrue.archetype)?.rarete === 'rare';
  let reduction = 0;
  for (const id of construits(c.ville)) {
    const b = d.batiments.find((k) => k.id === id);
    for (const r of lireRegles(b?.[`regles${c.ville.batiments[id]}`])) if (r.code === 'recrutement') reduction = Math.min(reduction, Number(r.args[0]));
  }
  return Math.round((v.base + (rare ? v.rare : 0) + v.parProgression * ((recrue.progressions ?? 0) + (recrue.progressionsOffertes ?? 0))) * (100 + reduction) / 100);
}

/** Pourquoi cette recrue ne peut pas être engagée (pour ce champion, s'il y en a un), ou null. */
export function pourquoiPasDEngager(d, c, recrue, champion = null) {
  const max = d.economie.garnison.suivantsParChampion;
  if (champion && suivantsDe(c, champion.id).length >= max) return `${champion.nom} a déjà ${max} suivants`;
  const vivants = c.personnages.filter((p) => p.etat === 'actif' || p.etat === 'captif').length;
  const places = placesDeGarnison(d, c.ville);
  if (vivants >= places) return `la garnison est pleine (${vivants} sur ${places} places ; la Caserne en ajoute)`;
  const cout = coutRecrue(d, c, recrue);
  if ((c.stock.V ?? 0) < cout) return `il manque ${cout - (c.stock.V ?? 0)} Vivres (${cout} demandés)`;
  return null;
}

/** Les sièges dont le champion est mort : ils peuvent promouvoir un de leurs suivants, ou un disponible. */
export function siegesSansChampion(c) {
  const avec = new Set(c.personnages.filter((p) => p.role === 'champion' && (p.etat === 'actif' || p.etat === 'captif')).map((p) => p.siege));
  return c.sieges.map((k) => k.numero).filter((n) => !avec.has(n)).sort((a, b) => a - b);
}

/**
 * Promotion : le champion d'un joueur est mort ; un de ses suivants devient son champion et reçoit
 * une classe de champion tirée au hasard (décision du 7 décembre, 19 h 19). Les cases de capacité
 * déjà passées sur sa nouvelle piste débloquent autant de capacités, au hasard. Rend un refus ou null.
 */
export function promouvoir(t, d, regles, c, persoId, siege = null) {
  const p = c.personnages.find((k) => k.id === persoId);
  if (!p || p.role !== 'suivant' || p.etat !== 'actif') return 'seul un suivant présent peut être promu';
  // Un suivant d'un autre champion vivant ne se promeut pas ; un disponible, si, pour le siège donné.
  const n = p.champion ? p.siege : Number(siege);
  if (p.champion && c.personnages.some((k) => k.id === p.champion && (k.etat === 'actif' || k.etat === 'captif'))) return 'ce suivant a encore son champion';
  if (!siegesSansChampion(c).includes(n)) return 'ce joueur a encore son champion';
  const classe = t.choisir(archetypesDeChampion(d, regles));
  const joueur = c.sieges.find((k) => k.numero === n)?.joueur ?? p.joueur;
  Object.assign(p, { role: 'champion', champion: null, siege: n, joueur, classeChampion: classe.id, ancienMetier: p.metier, metier: classe.nom });
  p.capacites = capacitesDeDepart(regles, classe.id, false).map(({ id, debloquee }) => ({ id, debloquee }));
  const passees = pisteDe(d, p).filter((k) => k.type === 'capacite' && k.xp <= p.xp).length;
  for (let i = 0; i < passees; i++) {
    const verrouillees = p.capacites.filter((k) => !k.debloquee);
    if (!verrouillees.length) break;
    t.choisir(verrouillees).debloquee = true;
  }
  for (const k of c.personnages) if (k.siege === p.siege && k.role === 'suivant' && k.champion) k.champion = p.id;
  return null;
}

/**
 * Ce que rapporte chaque bâtiment en état au retour de la mission `numero` : la saison et les
 * événements de la saison (Bénédiction, Fête des moissons) s'y ajoutent, arrondis à 5.
 * Rend [{ id, nom, niveau, production, base }].
 */
export function productionParBatiment(d, c, numero) {
  const ville = c.ville ?? villeDeDepart();
  const saison = saisonDe(d, numero);
  const effets = effetsDeSaison(c, saison);
  const pourcent = (id, k) => (saison.def.production?.[k] ?? 0) + effets.reduce((t, e) => t + (e.productionBatiments?.[id] ?? 0), 0);
  const liste = actifs(ville).map((id) => {
    const b = d.batiments.find((k) => k.id === id);
    const base = lireQuantites(b?.[`prod${ville.batiments[id]}`]);
    const production = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, Math.round((v * (100 + pourcent(id, k))) / 500) * 5]));
    return { id, nom: b?.nom ?? id, niveau: ville.batiments[id], production, base };
  }).filter((k) => Object.keys(k.production).length);
  for (const e of effets.filter((k) => k.production)) liste.push({ id: 'evenement', nom: e.origine ?? 'événement', niveau: 1, production: { ...e.production }, base: {} });
  // Un bâtiment qui en améliore un autre (Puits niveau 2 : Ferme +100 Vivres).
  for (const r of reglesDeVille(d, ville).filter((k) => k.code === 'ajout' && actifs(ville).includes(k.args[0]))) {
    liste.push({ id: `${r.batiment}-${r.args[0]}`, nom: `${d.batiments.find((b) => b.id === r.batiment)?.nom ?? r.batiment} (${d.batiments.find((b) => b.id === r.args[0])?.nom ?? r.args[0]})`, niveau: 2, production: { [r.args[1]]: Number(r.args[2]) }, base: {} });
  }
  return liste;
}

/** Le Bois brûlé au retour d'une mission d'hiver (deux fois plus avec le Grand froid). */
export function boisBrule(d, c, numero) {
  const saison = saisonDe(d, numero);
  return (saison.def.boisParMission ?? 0) * effetsDeSaison(c, saison).reduce((t, e) => t * (e.boisHiver ?? 1), 1);
}

/** Les bâtiments en bois (coût en Bois, sans Pierre) : ceux qu'un incendie peut prendre. */
export function batimentsEnBois(d, ville) {
  return actifs(ville ?? villeDeDepart()).filter((id) => {
    const q = lireQuantites(d.batiments.find((b) => b.id === id)?.cout1);
    return q.B && !q.P;
  });
}

/** Endommage un bâtiment (incendie, attaque perdue, tempête, froid) : `cible` est un id ou « hasard ». Rend son nom, ou null. */
export function endommager(t, d, c, cible, jusqua = 'reparation') {
  const ville = (c.ville ??= villeDeDepart());
  const possibles = actifs(ville);
  const id = cible === 'hasard' ? (possibles.length ? t.choisir(possibles) : null) : possibles.includes(cible) ? cible : null;
  if (!id) return null;
  ville.endommages = { ...(ville.endommages ?? {}), [id]: jusqua };
  ville.niveau = niveauDe(d, ville);
  c.classesOuvertes = classesOuvertes(d, ville);
  return d.batiments.find((b) => b.id === id)?.nom ?? id;
}

/** La réparation coûte la moitié du prix du niveau actuel, arrondie à 10. */
function coutReparation(d, c, id) {
  const b = d.batiments.find((k) => k.id === id);
  const cout = lireQuantites(b?.[`cout${c.ville.batiments[id] ?? 1}`]);
  return Object.fromEntries(Object.entries(cout).map(([k, v]) => [k, Math.ceil(v / 20) * 10]));
}

/** Répare un bâtiment endommagé, tout de suite : rend un texte de refus, ou null. */
export function reparer(d, c, id) {
  const ville = c.ville;
  const etat = ville?.endommages?.[id];
  if (!etat) return "ce bâtiment n'est pas endommagé";
  if (etat === 'printemps') return 'fermé par le froid : il rouvre au printemps';
  const cout = coutReparation(d, c, id);
  const manque = Object.entries(cout).filter(([k, v]) => (c.stock[k] ?? 0) < v);
  if (manque.length) return `il manque ${texteRessources(Object.fromEntries(manque.map(([k, v]) => [k, v - (c.stock[k] ?? 0)])))}`;
  for (const [k, v] of Object.entries(cout)) c.stock[k] -= v;
  delete ville.endommages[id];
  ville.niveau = niveauDe(d, ville);
  c.classesOuvertes = classesOuvertes(d, ville);
  return null;
}

/** Au printemps, les bâtiments fermés par le froid rouvrent. Rend leurs noms. */
export function rouvrirAuPrintemps(d, c) {
  const ville = c.ville ?? villeDeDepart();
  const ids = Object.keys(ville.endommages ?? {}).filter((id) => ville.endommages[id] === 'printemps');
  for (const id of ids) delete ville.endommages[id];
  ville.niveau = niveauDe(d, ville);
  return ids.map((id) => d.batiments.find((b) => b.id === id)?.nom ?? id);
}

/** Les chantiers en cours, avec ce qu'ils ont coûté : [{ id, nom, niveau, cout }]. */
export function chantiersEnCours(d, ville) {
  return (ville?.chantiers ?? []).map((k) => {
    const b = d.batiments.find((x) => x.id === k.id);
    return { id: k.id, nom: b?.nom ?? k.id, niveau: k.niveau, cout: lireQuantites(b?.[`cout${k.niveau}`]) };
  });
}

/**
 * Console d'essai : un nouveau héros (champion, archétype voulu ou tiré) et un suivant rejoignent le
 * groupe sur un nouveau siège, avec sa bourse de départ. Rend [champion, suivant].
 */
export function ajouterHeros(t, d, regles, c, voulu = null) {
  const pool = archetypesDeChampion(d, regles);
  const a = pool.find((k) => k.id === voulu) ?? t.choisir(pool);
  const pris = { prenoms: new Set(), surnoms: new Set() };
  const siege = Math.max(0, ...c.sieges.map((k) => k.numero)) + 1;
  const joueur = c.sieges[0]?.joueur ?? 'j1';
  const champion = personnageDe(t, d, regles, creerRecrue(t, d, a, pris), { id: `p${c.prochainId++}`, siege, joueur, role: 'champion' });
  const suivant = personnageDe(t, d, regles, creerRecrue(t, d, t.choisir(d.archetypes), pris), { id: `p${c.prochainId++}`, siege, joueur, role: 'suivant', champion: champion.id });
  c.personnages.push(champion, suivant);
  c.sieges.push({ numero: siege, joueur });
  c.bourses[siege] = [champion, suivant].reduce((s, p) => s + t.lancer(d.archetypes.find((k) => k.id === p.archetype)?.bourse || 'D6'), 0);
  return [champion, suivant];
}

