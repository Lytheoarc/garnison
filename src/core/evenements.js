// Événements de ville et grand événement de fin de saison (étape 11 bis). Au retour de chaque
// mission, un événement attend le groupe 3 fois sur 4, tiré parmi ceux de la saison ; au retour de
// la dernière mission de la saison, le grand événement prend sa place. Le froid s'ajoute quand
// l'hiver a brûlé le dernier Bois. Les tables sont dans data/evenements.json ; les effets passent
// par l'interprète de l'après-mission, qui confie ici ceux qui touchent la ville.

import { saisonDe, bandeRecurrente } from './saisons.js';
import { demandeQuelquUn, acteursPossibles } from './rencontres.js';
import { meilleurAtout } from './atouts.js';
import { batimentsEnBois, nomDeLaVille, endommager, aCode, sommeCode, NOMS_RESSOURCES } from './ville.js';
import { offreSpeciale } from './monde.js';
import { rivauxDisponibles, monterEnGrade, nomComplet, deRival, titreDe } from './rivaux.js';


/** Tirage pondéré (poids décimaux permis). */
function pondere(t, liste, poids) {
  const total = poids.reduce((s, p) => s + p, 0);
  let n = (t.entre(1, 1000) / 1000) * total;
  for (let i = 0; i < liste.length; i++) {
    n -= poids[i];
    if (n <= 0) return liste[i];
  }
  return liste.at(-1);
}

const enEtat = (c, id) => (c.ville?.batiments?.[id] ?? 0) > 0 && !c.ville?.endommages?.[id];
const nationsAmies = (d, c) => d.monde.nations.filter((n) => (c.relations?.[n.id] ?? 0) >= 1);

/** Une condition d'événement ou d'effet : bâtiment en état ou absent, nation amie, bande récurrente, ennemi juré. */
export function remplie(d, c, exige, saison = null) {
  if (!exige) return true;
  if (exige.batiment && !enEtat(c, exige.batiment)) return false;
  if (exige.sansBatiment && enEtat(c, exige.sansBatiment)) return false;
  if (exige.batimentEnBois && !batimentsEnBois(d, c.ville).length) return false;
  if (exige.relationAmie && !nationsAmies(d, c).length) return false;
  // Une nation à -2 ou moins attaque la ville (data/monde.json, relations.hostile).
  if (exige.relationHostile && (c.relations?.[exige.relationHostile] ?? 0) > d.monde.relations.hostile) return false;
  if (exige.bandeRecurrente && (bandeRecurrente(d, c, saison ?? saisonDe(d, c.numero))?.fois ?? 0) < exige.bandeRecurrente) return false;
  if (exige.rival && !rivauxDisponibles(c, exige.rival).length) return false;
  return true;
}

/** Un choix ne se propose que si le stock peut le payer. */
function payable(c, requiert) {
  if (!requiert) return true;
  if (requiert.stock && Object.entries(requiert.stock).some(([k, v]) => (c.stock[k] ?? 0) < v)) return false;
  if (requiert.total && Object.entries(c.stock).filter(([k]) => k !== 'R').reduce((s, [, v]) => s + v, 0) < requiert.total) return false;
  return true;
}

/** Un choix qui demande une classe ou une capacité prend le nom de celui qui l'a ; sans personne, il disparaît. */
function avecActeur(d, c, choix) {
  if (!demandeQuelquUn(choix.requiert)) return [choix];
  const p = acteursPossibles(d, c.personnages.filter((k) => k.etat === 'actif'), choix.requiert)[0];
  return p ? [{ ...choix, libelle: choix.libelle.replaceAll('{acteur}', `${p.nom} (${p.metier})`), acteur: p.id }] : [];
}

/** Remplace {batiment}, {nation}, {bande}, {rival}, {ville} et leurs identifiants dans les textes et les effets. */
function lier(objet, valeurs) {
  return JSON.parse(JSON.stringify(objet).replace(/\{(batimentId|batiment|nationId|nation|bandeId|bande|rivalId|rivalTitre|rivalRepaire|deRival|rival|ville)\}/g, (m, k) => (valeurs[k] != null ? JSON.stringify(String(valeurs[k])).slice(1, -1) : m)));
}

/** L'événement tiré, prêt à présenter : noms liés, choix trop chers retirés. */
function instancier(t, d, c, ev, saison, grand = false) {
  const valeurs = { ville: nomDeLaVille(d, c) };
  const brut = JSON.stringify(ev);
  if (ev.exige?.batimentEnBois) {
    const id = t.choisir(batimentsEnBois(d, c.ville));
    Object.assign(valeurs, { batimentId: id, batiment: d.batiments.find((b) => b.id === id)?.nom ?? id });
  }
  if (brut.includes('{nation')) {
    const n = t.choisir(ev.exige?.relationAmie ? nationsAmies(d, c) : d.monde.nations);
    Object.assign(valeurs, { nationId: n.id, nation: n.nom });
  }
  if (ev.exige?.bandeRecurrente) {
    const b = bandeRecurrente(d, c, saison);
    Object.assign(valeurs, { bandeId: b.id, bande: d.bandes[b.id]?.nom ?? b.id });
  }
  if (ev.exige?.rival) {
    const r = t.choisir(rivauxDisponibles(c, ev.exige.rival));
    Object.assign(valeurs, { rivalId: r.id, rival: nomComplet(r), deRival: deRival(r), rivalTitre: titreDe(d, r), rivalRepaire: d.rivaux.familles[r.faction].repaire, bandeId: r.bande });
  }
  const lie = lier(ev, valeurs);
  return {
    id: ev.id, nom: lie.nom, texte: lie.texte, grand, genre: lie.genre ?? null,
    effets: lie.effets ?? null, choix: lie.choix ? lie.choix.filter((k) => payable(c, k.requiert)).flatMap((k) => avecActeur(d, c, k)) : null, notes: [],
  };
}

function tirerVille(t, d, c, saison) {
  const cfg = d.evenements;
  const recents = c.evenementsRecents ?? [];
  const candidats = cfg.ville.filter((e) => !e.special && e.v1 !== 'non' && (e.saison === 'toutes' || e.saison === saison.id) && !recents.includes(e.id) && remplie(d, c, e.exige, saison));
  if (!candidats.length) return null;
  // L'hiver, les routes enneigées rendent les attaques deux fois moins fréquentes.
  const poids = (liste) => liste.map((e) => (e.poids ?? 1) * (e.attaque ? saison.def.poidsAttaque ?? 1 : 1));
  let ev = pondere(t, candidats, poids(candidats));
  let note = null;
  // Hôtel de ville (niveau 2) : une fois par saison, un événement fâcheux est relancé.
  if (ev.negatif && aCode(d, c.ville, 'relanceEvenement') && c.relanceSaison !== saison.index) {
    const autres = candidats.filter((e) => e !== ev);
    if (autres.length) {
      c.relanceSaison = saison.index;
      note = `l'Hôtel de ville détourne « ${ev.nom} » (relancé)`;
      ev = pondere(t, autres, poids(autres));
    }
  }
  c.evenementsRecents = [...recents, ev.id].slice(-cfg.sansRepetition);
  const inst = instancier(t, d, c, ev, saison);
  if (note) inst.notes.push(note);
  return inst;
}

function tirerGrand(t, d, c, saison) {
  const possibles = d.evenements.grands.filter((e) => e.v1 !== 'non' && remplie(d, c, e.exige, saison));
  // Celui de la saison qui finit d'abord, sinon n'importe lequel qui convient.
  const deSaison = possibles.filter((e) => (e.saison ?? 'toutes') === saison.id || e.saison === 'toutes');
  const candidats = deSaison.length ? deSaison : possibles;
  if (!candidats.length) return null;
  return instancier(t, d, c, pondere(t, candidats, candidats.map((e) => e.poids ?? 1)), saison, true);
}

/**
 * Les événements du retour de la mission `numero` : le grand événement à la fin de la saison, sinon
 * un événement de ville 3 fois sur 4 ; le froid en plus quand l'hiver a brûlé le dernier Bois.
 */
export function evenementsDuRetour(t, d, c, numero, { froid = false } = {}) {
  const saison = saisonDe(d, numero);
  const liste = [];
  if (saison.rang === saison.parSaison) {
    const g = tirerGrand(t, d, c, saison);
    if (g) liste.push(g);
  } else if (t.entre(1, 100) <= d.evenements.chance) {
    const e = tirerVille(t, d, c, saison);
    if (e) liste.push(e);
  }
  if (froid) liste.push(instancier(t, d, c, d.evenements.ville.find((e) => e.id === d.evenements.froid), saison));
  // Le retour se fait seul ; très rarement, il réserve un événement.
  if (d.evenements.retour?.length && t.entre(1, 100) <= (d.evenements.chanceRetour ?? 0)) {
    const ev = instancier(t, d, c, t.choisir(d.evenements.retour), saison);
    ev.retour = true;
    liste.unshift(ev);
  }
  return liste;
}

/** Les missions proposées qui expirent à ce retour ; rend celles qui ont une conséquence (milice, loups). */
export function offresExpirees(c) {
  const parties = (c.offres ?? []).filter((o) => o.expire <= c.numero);
  c.offres = (c.offres ?? []).filter((o) => o.expire > c.numero);
  return parties.filter((o) => o.siExpire?.length);
}

/** La milice défend la ville sans le groupe : 2D6 plus les défenses debout, contre le seuil. */
function milice(x, e, notes) {
  const { t, d, c } = x;
  const cfg = d.evenements.milice;
  const bonus = cfg.defenses.filter((id) => enEtat(c, id)).length * cfg.parDefense;
  const des = [t.d6(), t.d6()];
  const total = des[0] + des[1] + bonus - (e.malus ?? 0);
  const tenue = total >= cfg.seuil;
  notes.push(`la milice défend seule : 2D6 ${des.join('+')}${bonus ? ` +${bonus} (défenses)` : ''}${e.malus ? ` -${e.malus}` : ''} = ${total} pour ${cfg.seuil}, ${tenue ? 'attaque repoussée' : 'attaque perdue'}`);
  if (!tenue) {
    const nom = endommager(t, d, c, 'hasard');
    if (nom) notes.push(`${nom} endommagé`);
  }
}

/** Les effets qui touchent la ville et la campagne (appelé par l'interprète de l'après-mission). */
export function effetDeVille(x, e, ctx) {
  const { t, d, c } = x;
  const notes = ctx.notes;
  const pluriel = (n, mot) => `${n} ${mot}${Math.abs(n) > 1 ? 's' : ''}`;
  if (e.recrueSaisonSuivante) {
    c.recruesSaisonSuivante = (c.recruesSaisonSuivante ?? 0) + e.recrueSaisonSuivante;
    notes.push(`${pluriel(e.recrueSaisonSuivante, 'recrue')} de plus à la saison suivante`);
  }
  if (e.recrueMarquee) {
    c.recrues = (c.recrues ?? 0) + e.recrueMarquee;
    c.recruesMarquees = (c.recruesMarquees ?? 0) + e.recrueMarquee;
    notes.push(`${pluriel(e.recrueMarquee, 'recrue')} de plus, avec un trait négatif`);
  }
  if (e.desertion) {
    c.garnison ??= [];
    for (let i = 0; i < e.desertion && c.garnison.length; i++) c.garnison.splice(t.entre(0, c.garnison.length - 1), 1);
    // Les places laissées ne se remplissent pas à ce passage en ville.
    c.recrues = (c.recrues ?? 0) - e.desertion;
    notes.push(`${pluriel(e.desertion, 'recrue')} de moins à la garnison`);
  }
  if (e.endommager) {
    const nom = endommager(t, d, c, e.endommager, e.jusqua ?? 'reparation');
    notes.push(!nom ? 'aucun bâtiment touché' : e.jusqua === 'printemps' ? `${nom} fermé jusqu'au printemps` : `${nom} endommagé : il ne produit plus et ne compte plus pour le niveau jusqu'à sa réparation (moitié du prix)`);
  }
  if (e.pourLaSaison) {
    (c.effetsDeSaison ??= []).push({ saison: saisonDe(d, c.numero).index, ...e.pourLaSaison, texte: e.texte ?? null, origine: ctx.origine ?? null });
    notes.push(`${e.texte ?? 'effet'}, jusqu'à la fin de la saison`);
  }
  if (e.offre) {
    const o = offreSpeciale(t, d, c, e.offre);
    notes.push(o ? `mission proposée sur la carte : ${o.nom}` : 'aucune mission possible');
  }
  if (e.relation) {
    const n = d.monde.nations.find((k) => k.id === e.relation.nation);
    if (n) {
      c.relations ??= {};
      c.relations[n.id] = Math.max(-3, Math.min(3, (c.relations[n.id] ?? 0) + e.relation.valeur));
      notes.push(`relation avec ${n.nom} : ${c.relations[n.id] > 0 ? '+' : ''}${c.relations[n.id]}`);
    }
  }
  if (e.pertePart) {
    const [k, v] = Object.entries(c.stock).filter(([r]) => r !== 'R').sort((a, b) => b[1] - a[1])[0] ?? [];
    if (k && v > 0) {
      const reduction = (e.pertes ? sommeCode(d, c.ville, 'pertes') : 0) - (k === 'V' ? meilleurAtout(d, c.personnages, 'vivres-gardes') : 0);
      const perte = Math.round((v * e.pertePart * Math.max(0, 100 + reduction)) / 100000) * 10;
      c.stock[k] -= perte;
      notes.push(`-${perte} ${NOMS_RESSOURCES[k]}`);
    }
  }
  if (e.milice) milice(x, e, notes);
  if (e.rivalMonte) notes.push(monterEnGrade(d, c, e.rivalMonte) ?? 'un ennemi juré court toujours');
}
