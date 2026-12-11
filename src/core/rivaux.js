// Ennemis jurés : les chefs de bande qui survivent à un combat de mission reçoivent un nom, une
// marque et un avantage, gardent rancune à qui les a blessés, puis reviennent mener une bande de
// leur faction, dans une mission proposée ou un grand événement. Ils montent en grade quand on les
// laisse faire ; leur défaite finale devient un chapitre de la chronique. Tout vit dans
// campagne.rivaux ; les noms et les chiffres sont dans data/rivaux.json.

import { atoutsDesCodes } from './atouts.js';
import { chronique } from './saisons.js';

/** Les ennemis jurés de la campagne, créés au besoin : { actifs, vaincus, prochain }. */
const rivauxDe = (c) => (c.rivaux ??= { actifs: [], vaincus: [], prochain: 1 });

/** Un ennemi juré encore en vie, ou null. */
export const rivalDe = (c, id) => (c?.rivaux?.actifs ?? []).find((r) => r.id === id) ?? null;

export const nomComplet = (r) => (r.surnom ? `${r.nom} ${r.surnom}` : r.nom);
/** « de Varn », « d'Ulfer ». */
export const deRival = (r) => `${/^[aeiouyâéèêîôûœ]/i.test(r.nom) ? 'd\'' : 'de '}${nomComplet(r)}`;
export const titreDe = (d, r) => d.rivaux.familles[r.faction].titres[r.grade];
const avantageDe = (d, r) => d.rivaux.avantages.find((k) => k.id === r.avantage);

const dernierGrade = (d) => d.rivaux.grades.length - 1;
/** Un nom, un surnom ou une marque qui n'a pas encore servi ; n'importe lequel si tout a servi. */
function neuf(t, liste, pris) {
  const libres = liste.filter((k) => !pris.includes(k));
  return liste.length ? t.choisir(libres.length ? libres : liste) : '';
}

/** La ligne d'ennemi d'un ennemi juré : celle du chef qu'il était, son grade et son avantage en plus. */
export function ligneDuRival(d, r) {
  const base = d.ennemis.find((e) => e.id === r.ennemi);
  const grade = d.rivaux.grades[r.grade];
  const avantage = avantageDe(d, r);
  const { atouts, profil } = atoutsDesCodes(grade.codes, avantage.codes);
  const ligne = { ...base, nom: r.nom, surnom: r.surnom, rival: r.id, menace: base.menace + grade.menace + avantage.menace };
  for (const [k, v] of Object.entries(profil)) ligne[k] += v;
  ligne.atouts = { ...atouts, ...(r.cible ? { rancune: r.cible } : {}) };
  return ligne;
}

/** Ce qu'on sait de lui, en une phrase : pour le départ, la carte et la chronique. */
export function portrait(d, c, r) {
  const cible = c.personnages.find((p) => p.id === r.cible);
  return `${nomComplet(r)}, ${titreDe(d, r)} : ${r.marques.join(', ')} ; ${avantageDe(d, r).nom.toLowerCase()} (${avantageDe(d, r).texte})${cible ? ` ; il en veut à ${cible.nom}` : ''}`;
}

// ---------- Ses retours ----------

const dejaAttendu = (c, r) => (c.offres ?? []).some((o) => o.ennemis?.rival === r.id);

/** L'ennemi juré qui mènera cette mission proposée, ou null : revenu, de la bonne faction, pas déjà attendu ailleurs. */
export function rivalPourOffre(t, d, c, bandeId) {
  const faction = d.bandes[bandeId]?.faction;
  const prets = (c.rivaux?.actifs ?? []).filter((r) => r.faction === faction && r.revient <= c.numero + 1 && !dejaAttendu(c, r));
  return prets.length && t.entre(1, 100) <= d.rivaux.chanceRetour ? t.choisir(prets) : null;
}

/** Les ennemis jurés qu'un événement peut amener : `filtre` true, ou une faction. */
export const rivauxDisponibles = (c, filtre = true) => (c.rivaux?.actifs ?? []).filter((r) => (filtre === true || r.faction === filtre) && !dejaAttendu(c, r));

/** Un grade de plus, jusqu'au dernier. Rend le texte de sa montée, ou null. */
export function monterEnGrade(d, c, id) {
  const r = rivalDe(c, id);
  if (!r || r.grade >= dernierGrade(d)) return null;
  r.grade += 1;
  const texte = `${nomComplet(r)} monte en grade : ${titreDe(d, r)}`;
  r.faits.push(`Mission ${c.numero} : ${titreDe(d, r)}`);
  return texte;
}

// ---------- Au retour d'une mission ----------

/** Celui du groupe à qui revient un coup : une créature appelée compte pour son champion. */
function auteurDe(s, id) {
  const u = s.combattants.find((k) => k.id === id);
  if (u?.camp !== 'joueurs') return null;
  return u.role === 'invocation' ? u.champion : u.id;
}

function naissance(t, d, c, s, chef) {
  const R = rivauxDe(c);
  const famille = d.rivaux.familles[chef.metier];
  if (!famille || R.actifs.length >= d.rivaux.maximum) return null;
  if (t.entre(1, 100) > (d.rivaux.chanceNaissance[R.actifs.length] ?? 0)) return null;
  const connus = [...R.actifs, ...R.vaincus];
  const r = {
    id: `r${R.prochain++}`, nom: neuf(t, famille.noms, connus.map((k) => k.nom)), surnom: neuf(t, famille.surnoms, connus.map((k) => k.surnom)),
    faction: chef.metier, ennemi: chef.archetype, bande: famille.bande, grade: 0,
    marques: [neuf(t, famille.marques, connus.flatMap((k) => k.marques))], avantage: t.choisir(d.rivaux.avantages).id,
    cible: null, rencontres: 1, survies: 0, depuis: c.numero, revient: 0, faits: [`Mission ${c.numero} : il s'échappe du combat (${s.mission.lieu})`],
  };
  R.actifs.push(r);
  return r;
}

/** Il s'éloigne quelques missions, en retenant qui l'a blessé. */
function disparaitre(t, d, c, r, parQui) {
  const [de, a] = d.rivaux.absence;
  r.revient = c.numero + 1 + t.entre(de, a);
  if (parQui) r.cible = parQui.id;
}

function chapitre(c, r, s, vainqueur, titre) {
  chronique(c).chapitres.push({
    titre: `La fin de ${nomComplet(r)}`, mission: c.numero,
    texte: `${titre[0].toUpperCase()}${titre.slice(1)}, ${r.marques.join(', ')}. Le groupe l'a croisé ${r.rencontres} fois depuis la mission ${r.depuis}. ${vainqueur ? `${vainqueur.nom} l'abat` : 'Il tombe'} à la mission ${c.numero}, ${s.mission.lieu}${vainqueur && vainqueur.id === r.cible ? ' : celui-là même qu\'il cherchait' : ''}.`,
    faits: r.faits,
  });
}

/**
 * Le chef de la bande combattue, après le combat : il naît ennemi juré, s'échappe encore, se venge,
 * est laissé pour mort ou tombe pour de bon. Rend { textes, ecus, xp: { perso, nom, xp } ou null } ;
 * `perso` est null si personne du groupe encore en vie ne l'a abattu.
 */
export function suivreRivaux(t, d, c, s, victoire) {
  const cfg = d.rivaux;
  const textes = [];
  const chef = s.combattants.find((u) => u.camp === 'ennemis' && u.rang === 'chef');
  if (!chef) return { textes, ecus: 0, xp: null };
  const tombe = chef.etat === 'hors-de-combat';
  const parQui = c.personnages.find((p) => p.id === auteurDe(s, tombe ? s.abattus?.[chef.id] : chef.blessePar)) ?? null;
  let r = rivalDe(c, chef.rival);
  if (!r) {
    if (tombe || !(r = naissance(t, d, c, s, chef))) return { textes, ecus: 0, xp: null };
    // Personne ne l'a blessé : il en veut à celui qui a abattu le plus des siens.
    const [bourreau] = Object.entries(s.tableau ?? {}).sort((a, b) => b[1] - a[1])[0] ?? [];
    disparaitre(t, d, c, r, parQui ?? c.personnages.find((p) => p.id === bourreau));
    textes.push(`Un ennemi juré : le chef de la bande a survécu. ${portrait(d, c, r)}`);
    return { textes, ecus: 0, xp: null };
  }
  r.rencontres += 1;
  const nom = nomComplet(r);
  if (tombe) {
    const mort = r.survies >= cfg.laissePourMort.fois || t.d6() < cfg.laissePourMort.seuil;
    if (!mort) {
      r.survies += 1;
      const marque = neuf(t, cfg.familles[r.faction].marques, r.marques);
      r.marques.push(marque);
      r.faits.push(`Mission ${c.numero} : laissé pour mort${parQui ? ` par ${parQui.nom}` : ''}`);
      disparaitre(t, d, c, r, parQui);
      textes.push(`${nom} est laissé pour mort${parQui ? ` par ${parQui.nom}` : ''}, mais personne ne retrouve le corps. On le dit vivant, avec ${marque}`);
      return { textes, ecus: 0, xp: null };
    }
    const R = rivauxDe(c);
    R.actifs = R.actifs.filter((k) => k !== r);
    R.vaincus.push(r);
    chapitre(c, r, s, parQui, titreDe(d, r));
    const ecus = cfg.prime.ecusParGrade * (r.grade + 1);
    textes.push(`${nom} est vaincu pour de bon${parQui ? ` par ${parQui.nom}` : ''} : ${ecus} écus de prime, un chapitre de plus à la chronique`);
    const xp = cfg.prime.xp + (parQui?.id === r.cible ? cfg.prime.xpRancune : 0);
    return { textes, ecus, xp: { perso: parQui?.id ?? null, nom, xp } };
  }
  // Il s'en sort encore ; il se venge s'il a abattu celui qu'il cherchait.
  const vengeance = r.cible && s.abattus?.[r.cible] === chef.id ? [...c.personnages, ...c.cimetiere].find((p) => p.id === r.cible) : null;
  r.faits.push(`Mission ${c.numero} : ${vengeance ? `il se venge de ${vengeance.nom}` : victoire ? 'il s\'échappe encore' : 'il met le groupe en échec'}`);
  textes.push(vengeance ? `${nom} s'est vengé de ${vengeance.nom}` : victoire ? `${nom} s'échappe encore` : `${nom} a mis le groupe en échec`);
  if (vengeance) r.cible = null;
  if (vengeance || !victoire) {
    const texte = monterEnGrade(d, c, r.id);
    if (texte) textes.push(texte);
  }
  disparaitre(t, d, c, r, parQui);
  return { textes, ecus: 0, xp: null };
}

/** La rancune s'éteint avec celui qu'elle visait : un mort ou un perdu n'est plus cherché. */
export function oublierLesMorts(c) {
  for (const r of c.rivaux?.actifs ?? []) if (r.cible && !c.personnages.some((p) => p.id === r.cible)) r.cible = null;
}
