// Les rencontres du trajet (data/rencontres.json) : une situation, des choix, et quelqu'un qui
// s'avance. Un choix peut demander une classe, une capacité, une compétence, un objet, un peuple ou
// un palier d'expérience : celui du groupe qui l'a s'en charge et y gagne de l'expérience. Un test se
// joue sur le personnage que le groupe désigne : c'est lui qui en porte les suites.

import { partants } from './campagne.js';
import { meilleurAtout } from './atouts.js';
import { catalogue } from './ville.js';
import { baseDe } from './ameliorations.js';
import { niveauDe } from './niveaux.js';

const liste = (v) => (Array.isArray(v) ? v : [v]);
const nomDans = (lignes, id) => lignes.find((k) => k.id === id)?.nom ?? id;

/** Ce qu'un choix demande à un personnage, par clé de `requiert` : le remplit-il, et comment le dire. */
const EXIGENCES = {
  classe: { ok: (d, p, v) => v.includes(p.classeChampion ?? p.archetype) || v.includes(p.archetype), nom: (d, id) => nomDans(d.archetypes, id) },
  capacite: { ok: (d, p, v) => (p.capacites ?? []).some((k) => k.debloquee && v.includes(k.id)), nom: (d, id) => nomDans(d.capacites, id) },
  competence: { ok: (d, p, v) => p.competences.some((id) => v.includes(id)), nom: (d, id) => nomDans(d.competences, id) },
  objet: { ok: (d, p, v) => p.equipement.some((id) => v.includes(baseDe(id))), nom: (d, id) => nomDans(catalogue(d), id) },
  peuple: { ok: (d, p, v) => v.includes(p.peuple), nom: (d, id) => id },
  palier: { ok: (d, p, v) => d.monde.paliers.liste.findIndex((k) => k.id === niveauDe(d, p).palier.id) >= d.monde.paliers.liste.findIndex((k) => k.id === v[0]), nom: (d, id) => `un vétéran (${nomDans(d.monde.paliers.liste, id).toLowerCase()})` },
};

/** Les exigences de personne d'un choix : [[clé, valeurs]], sans celles qui se paient. */
const exigences = (requiert) => Object.entries(requiert ?? {}).filter(([cle]) => EXIGENCES[cle]).map(([cle, v]) => [cle, liste(v)]);

/** Vrai si un choix demande quelqu'un de précis. */
export const demandeQuelquUn = (requiert) => exigences(requiert).length > 0;

/** Les personnages qui peuvent se charger d'un choix : il suffit d'une des exigences. */
export function acteursPossibles(d, gens, requiert) {
  const req = exigences(requiert);
  return req.length ? gens.filter((p) => req.some(([cle, v]) => EXIGENCES[cle].ok(d, p, v))) : gens;
}

/** « Fossoyeur », « Veneur ou Corde et grappin » : qui il faudrait dans le groupe. */
const nomsDesExigences = (d, requiert) => exigences(requiert).flatMap(([cle, v]) => v.map((id) => EXIGENCES[cle].nom(d, id))).join(' ou ');

/**
 * Un test de rencontre pour un personnage : { stat, valeur, chance }. D6 sous la caractéristique,
 * 2D6 pour le Sang-froid ; une classe du métier (`aide`) a un bonus ; un furet aide à fouiller.
 */
function testDe(d, c, s, test, p) {
  const fouille = ['decouverte', 'exploration', 'objet'].includes(s.genre) ? meilleurAtout(d, partants(c), 'fouille') : 0;
  const metier = (test.aide ?? []).some((id) => EXIGENCES.classe.ok(d, p, [id])) ? d.rencontres.role.bonusDuMetier : 0;
  const valeur = (p.profil[test.stat] ?? 0) + fouille + metier;
  let chance = Math.min(6, Math.max(0, valeur)) / 6;
  if (test.stat === 'SF') {
    let n = 0;
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b <= valeur) n++;
    chance = n / 36;
  }
  return { stat: test.stat, valeur, metier: metier > 0, chance };
}

/**
 * Les choix ouverts devant une situation, pour l'affichage et pour le moteur :
 * [{ i, texte, test, role (ce qu'il demande, ou null), raison (fermé), acteurs: [{ id, test }] }].
 * Les acteurs sont rangés, le mieux placé d'abord.
 */
export function choixDeSituation(d, c, id) {
  const s = d.rencontres.situations.find((k) => k.id === id);
  return s.choix.map((k, i) => {
    const gens = acteursPossibles(d, partants(c), k.requiert);
    const role = demandeQuelquUn(k.requiert) ? nomsDesExigences(d, k.requiert) : null;
    const acteurs = gens.map((p) => ({ id: p.id, test: k.test ? testDe(d, c, s, k.test, p) : null })).sort((a, b) => (b.test?.chance ?? 0) - (a.test?.chance ?? 0));
    return { i, texte: k.texte, test: k.test?.stat ?? null, role, raison: role && !gens.length ? `il faut dans le groupe : ${role}` : null, acteurs };
  });
}

/** La situation telle que l'état la garde ; `defaut` : ce que répondrait le groupe en jeu automatique. */
function presenter(d, c, id) {
  const choix = choixDeSituation(d, c, id);
  return { id, defaut: (choix.find((k) => k.role && !k.raison) ?? choix.find((k) => !k.raison) ?? choix[0]).i };
}

/** Pourquoi cette réponse n'est pas possible, ou null. */
export function pourquoiPas(d, c, id, action) {
  const choix = choixDeSituation(d, c, id)[Number(action.option)];
  if (!choix) return 'choix inconnu';
  if (choix.raison) return choix.raison;
  if (action.perso && !choix.acteurs.some((a) => a.id === action.perso)) return 'ce personnage ne peut pas s\'en charger';
  return null;
}

/**
 * Joue une réponse : le test s'il y en a un, puis les effets. Rend le texte pour le journal, le
 * fait de chronique, et la situation qui s'enchaîne (`enchaine`) ou null.
 */
export function trancher(x, s, action) {
  const { d, c } = x;
  const choix = s.choix[Number(action.option)];
  const ouvert = choixDeSituation(d, c, s.id)[Number(action.option)];
  const place = ouvert.acteurs.find((a) => a.id === action.perso) ?? ouvert.acteurs[0];
  const acteur = (choix.test || ouvert.role) && place ? c.personnages.find((p) => p.id === place.id) : null;
  let effets = choix.effets ?? {};
  const details = [];
  if (choix.test) {
    const { stat, valeur } = place?.test ?? { stat: choix.test.stat, valeur: 0 };
    const de = stat === 'SF' ? x.t.d6() + x.t.d6() : x.t.d6();
    const reussi = de <= valeur;
    details.push(`${acteur ? `${acteur.nom}, ` : ''}test de ${stat} : ${de} pour ${valeur}, ${reussi ? 'réussi' : 'raté'}`);
    if (!reussi) effets = choix.echec ?? {};
  }
  const notes = appliquerEffets(x, effets, acteur);
  // Celui qui a mis son savoir au service du groupe y gagne de l'expérience.
  const { xp } = d.rencontres.role;
  if (ouvert.role && acteur && xp) {
    c.voyage.xp[acteur.id] = (c.voyage.xp[acteur.id] ?? 0) + xp;
    notes.push(`${acteur.nom} : +${xp} XP`);
  }
  const nommer = (texte) => texte.replaceAll('{acteur}', acteur?.nom ?? 'le groupe');
  const texte = `${nommer(choix.texte)}${details.length ? ` (${details.join(', ')})` : ''} : ${nommer(effets.resultat ?? 'fait')}${notes.length ? ` (${notes.join(', ')})` : ''}`;
  return { texte, fait: Boolean(effets.fait), suite: effets.enchaine ? presenter(d, c, effets.enchaine) : null };
}

/**
 * Tire une situation dans la pioche de son genre : sans remise, remélangée quand elle est vide.
 * Une suite (qui exige un fait de la chronique) s'ajoute quand le fait est là, avec son poids.
 */
export function tirerSituation(x, genre, terrain) {
  const { t, d, c } = x;
  c.chronique ??= { faits: [], suitesVues: [] };
  const convient = (s) => s.genre === genre && (!s.terrains || s.terrains.includes(terrain));
  const ordinaires = d.rencontres.situations.filter((s) => convient(s) && !s.exige);
  const suites = d.rencontres.situations.filter((s) => convient(s) && s.exige && c.chronique.faits.includes(s.exige) && !c.chronique.suitesVues.includes(s.id));
  c.pioche ??= {};
  let pile = c.pioche[genre] ?? [];
  if (!pile.some((id) => ordinaires.some((s) => s.id === id))) pile = d.rencontres.situations.filter((s) => s.genre === genre && !s.exige).map((s) => s.id);
  const candidats = [...pile.filter((id) => ordinaires.some((s) => s.id === id)), ...suites.flatMap((s) => Array(s.poids ?? 1).fill(s.id))];
  if (!candidats.length) return null;
  const id = t.choisir(candidats);
  c.pioche[genre] = pile.filter((k) => k !== id);
  const s = d.rencontres.situations.find((k) => k.id === id);
  if (s.exige) c.chronique.suitesVues.push(s.id);
  return presenter(d, c, s.id);
}

function objetAuHasard(t, d, quoi) {
  if (quoi !== 'commun' && quoi !== 'rare') return quoi;
  const pool = catalogue(d).filter((o) => o.v1 === 'oui' && o.type !== 'naturelle' && (quoi === 'rare' ? typeof o.rarete === 'number' : typeof o.rarete !== 'number'));
  return t.choisir(pool).id;
}

/** Les effets d'une rencontre : ressources, écus, objets, expérience, bonus ou malus, faits, combat. */
function appliquerEffets(x, e, acteur) {
  const { t, d, c } = x;
  const v = c.voyage;
  const gens = partants(c);
  const qui = () => (e.qui === 'tous' ? gens : e.qui === 'acteur' && acteur ? [acteur] : gens.length ? [t.choisir(gens)] : []);
  const notes = [];
  for (const [k, n] of Object.entries(e.ressource ?? {})) c.stock[k] = Math.max(0, (c.stock[k] ?? 0) + n);
  if (e.ecus) v.butin = Math.max(0, v.butin + e.ecus);
  if (e.objet) v.objets.push(objetAuHasard(t, d, e.objet));
  if (e.xp) for (const p of qui()) {
    v.xp[p.id] = (v.xp[p.id] ?? 0) + e.xp;
    if (e.qui !== 'tous') notes.push(`${p.nom} : +${e.xp} XP`);
  }
  // Bonus et malus durent jusqu'au retour : ils s'usent avec la mission, comme les blessures légères.
  for (const sorte of ['bonus', 'malus']) {
    const m = e[sorte];
    if (!m) continue;
    for (const p of qui()) {
      const q = c.personnages.find((k) => k.id === p.id);
      q.temporaires = [...(q.temporaires ?? []), { effets: { [m.stat]: m.valeur }, missions: 1, texte: `${m.valeur > 0 ? '+' : ''}${m.valeur} ${m.stat} (en route)` }];
      if (e.qui !== 'tous') notes.push(q.nom);
    }
  }
  if (e.fait && !c.chronique.faits.includes(e.fait)) c.chronique.faits.push(e.fait);
  if (e.budget) v.modifBudget *= e.budget;
  // Ce qu'on a vu en chemin marque : le trait se gagne au retour, avec les autres.
  if (e.trait) for (const p of qui()) {
    (v.traits ??= []).push({ perso: p.id, genre: e.trait });
    notes.push(`${p.nom} : un trait ${e.trait === 'positif' ? 'positif' : 'négatif'} au retour`);
  }
  if (e.combat) v.combatEnAttente = { force: e.combat };
  if (e.recrue) c.recrues = (c.recrues ?? 0) + e.recrue;
  return notes;
}
