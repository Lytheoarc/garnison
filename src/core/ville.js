// Ville et garnison (étape 10) : bâtiments à deux niveaux, chantiers payés sur le stock de la ville
// et finis au retour de la mission suivante, production à chaque retour, niveau de la ville, classes
// ouvertes par les bâtiments, places de garnison et recrues proposées comme suivants. Les chiffres
// viennent des données : batiments.tsv, classes.tsv, economie.json (niveaux, garnison).

import { lireQuantites, lireRegles } from './donnees.js';
import { creerRecrue } from './mission.js';
import { personnageDe } from './campagne.js';

export const villeDeDepart = () => ({ batiments: {}, chantiers: [], niveau: 'camp' });

/** Les bâtiments de la V1, dans l'ordre des données. */
export const batimentsV1 = (d) => d.batiments.filter((b) => b.v1 === 'oui');
const rangDe = (d, id) => d.economie.niveaux.findIndex((n) => n.id === id);
export const nomNiveau = (d, id) => d.economie.niveaux.find((n) => n.id === id)?.nom ?? id;
const RESSOURCES = { B: 'Bois', P: 'Pierre', F: 'Fer', V: 'Vivres', R: 'Reliques' };
export const texteRessources = (q) => Object.entries(q).map(([k, v]) => `${v} ${RESSOURCES[k] ?? k}`).join(', ');

/** Les bâtiments construits (niveau 1 ou 2). */
const construits = (ville) => Object.keys(ville.batiments).filter((id) => ville.batiments[id] > 0);

/** Le niveau de la ville : le plus haut dont le nombre de bâtiments et les bâtiments requis sont là. */
export function niveauDe(d, ville) {
  const faits = construits(ville);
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
  const faits = construits(ville);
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
  const res = { id, nom: b.nom, quartier: b.quartier, actuel, chantier, prochain, cout, effet: prochain ? b[`effet${prochain}`] : null, possible: false, raison: null };
  // Le niveau 1 s'ouvre au palier du bâtiment ; le niveau 2, au niveau de ville suivant.
  const requis = prochain ? rangDe(d, b.palier) + (prochain - 1) : null;
  const manque = Object.entries(cout).filter(([k, v]) => (c.stock[k] ?? 0) < v);
  if (chantier) res.raison = 'en chantier, fini au retour de la mission';
  else if (!prochain) res.raison = 'au niveau 2';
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
  const avant = ville.niveau;
  const production = {};
  for (const id of construits(ville)) {
    const b = d.batiments.find((k) => k.id === id);
    for (const [k, v] of Object.entries(lireQuantites(b?.[`prod${ville.batiments[id]}`]))) production[k] = (production[k] ?? 0) + v;
  }
  for (const [k, v] of Object.entries(production)) c.stock[k] = (c.stock[k] ?? 0) + v;
  const finis = ville.chantiers.filter((k) => k.lance < c.numero);
  for (const k of finis) ville.batiments[k.id] = k.niveau;
  ville.chantiers = ville.chantiers.filter((k) => k.lance >= c.numero);
  ville.niveau = niveauDe(d, ville);
  c.classesOuvertes = classesOuvertes(d, ville);
  return { production, finis: finis.map((k) => ({ id: k.id, niveau: k.niveau })), avant, apres: ville.niveau };
}

/** Lance un chantier : paie le coût sur le stock. Rend un texte de refus, ou null. */
export function lancerChantier(d, c, id) {
  if (!d.batiments.some((b) => b.id === id && b.v1 === 'oui')) return 'bâtiment inconnu';
  const e = etatBatiment(d, c, id);
  if (!e.possible) return `${e.nom} : ${e.raison}`;
  for (const [k, v] of Object.entries(e.cout)) c.stock[k] -= v;
  c.ville.chantiers.push({ id, niveau: e.prochain, lance: c.numero });
  return null;
}

/** Annule un chantier lancé pendant cet après-mission : le coût revient au stock. */
export function annulerChantier(d, c, id) {
  const k = c.ville.chantiers.find((x) => x.id === id && x.lance === c.numero);
  if (!k) return "pas de chantier à annuler ici";
  const b = d.batiments.find((x) => x.id === id);
  for (const [r, v] of Object.entries(lireQuantites(b[`cout${k.niveau}`]))) c.stock[r] = (c.stock[r] ?? 0) + v;
  c.ville.chantiers = c.ville.chantiers.filter((x) => x !== k);
  return null;
}

/** Complète les recrues proposées en ville (economie.json, garnison.recruesProposees, plus celles des événements). */
export function proposerRecrues(t, d, regles, c) {
  c.garnison ??= [];
  const voulues = d.economie.garnison.recruesProposees + (c.recrues ?? 0);
  c.recrues = 0;
  const pris = { prenoms: new Set(c.personnages.map((p) => p.nom)), surnoms: new Set(c.personnages.map((p) => p.surnom)) };
  while (c.garnison.length < voulues) {
    const recrue = creerRecrue(t, d, t.choisir(d.archetypes), pris);
    c.garnison.push(personnageDe(t, d, regles, recrue, { id: `p${c.prochainId++}`, siege: null, joueur: null, role: 'suivant', champion: null }));
  }
}

/** Les suivants vivants d'un champion. */
export const suivantsDe = (c, championId) => c.personnages.filter((p) => p.champion === championId && (p.etat === 'actif' || p.etat === 'captif'));

/** Engage une recrue proposée comme suivant d'un champion. Rend un texte de refus, ou null. */
export function engager(d, c, recrueId, championId) {
  const recrue = (c.garnison ?? []).find((p) => p.id === recrueId);
  const champion = c.personnages.find((p) => p.id === championId && p.role === 'champion' && p.etat === 'actif');
  if (!recrue) return 'recrue inconnue';
  if (!champion) return 'champion inconnu';
  if (suivantsDe(c, champion.id).length >= d.economie.garnison.suivantsParChampion) return `${champion.nom} a déjà ses ${d.economie.garnison.suivantsParChampion} suivants`;
  const vivants = c.personnages.filter((p) => p.etat === 'actif' || p.etat === 'captif').length;
  if (vivants >= placesDeGarnison(d, c.ville)) return 'plus de place dans la garnison';
  c.garnison = c.garnison.filter((p) => p !== recrue);
  Object.assign(recrue, { siege: champion.siege, joueur: champion.joueur, champion: champion.id });
  c.personnages.push(recrue);
  return null;
}
