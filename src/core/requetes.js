// Lectures de l'état de combat, partagées par le moteur, l'IA et l'interface.
// Rien ici ne modifie l'état.

import { cle, distance, voisins } from './hex.js';
import * as carte from './carte.js';
import * as R from './regles.js';
import { effet, aEffet, aCapacite } from './effets.js';
import { atout, aAtout } from './atouts.js';

const PRESENTS = new Set(['debout', 'a-terre', 'sonne']);
export const surCarte = (u) => PRESENTS.has(u.etat);
export const campAdverse = (camp) => (camp === 'joueurs' ? 'ennemis' : 'joueurs');
export const combattant = (etat, id) => etat.combattants.find((c) => c.id === id);
export const duCamp = (etat, camp) => etat.combattants.filter((c) => c.camp === camp);
export const presents = (etat, camp) => duCamp(etat, camp).filter(surCarte);
export const C = (etat) => etat.regles.combat;
export const actif = (u) => u.etat === 'debout' && !u.fuite;

/** Une créature appelée (le chien) ne compte ni dans l'effectif, ni dans les pertes, ni pour le meneur. */
export const compte = (u) => u.role !== 'invocation';
export const effectif = (etat, camp) => duCamp(etat, camp).filter(compte);

/** Pertes d'un camp : personnages hors de combat ou sortis de la carte. */
export const pertes = (etat, camp) => effectif(etat, camp).filter((u) => !surCarte(u)).length;

const vuesDeCarte = new WeakMap();

/**
 * La carte du combat avec ce que les capacités y ont posé : palissades, murets, brouillard.
 * Le plan reste partagé et intact ; la vue est refaite quand `etat.terrain` change d'objet.
 * `sansBrouillard` : la vue d'un personnage qui voit à travers (Œil des arcanes).
 */
export function carteDe(etat, { sansBrouillard = false } = {}) {
  const t = etat.terrain;
  if (!t || (!t.murs?.length && !t.brouillard?.length && !t.murets?.length)) return etat.carte;
  let vues = vuesDeCarte.get(t);
  if (!vues || vues.plan !== etat.carte) {
    const surcharges = new Map();
    for (const m of t.murs ?? []) for (const c of m.cases) surcharges.set(cle(c.q, c.r), 'palissade');
    for (const c of t.murets ?? []) surcharges.set(cle(c.q, c.r), 'muret');
    const brouillard = new Set();
    for (const b of t.brouillard ?? []) for (const c of b.cases) brouillard.add(cle(c.q, c.r));
    vues = {
      plan: etat.carte,
      avec: { ...etat.carte, surcharges, brouillard },
      sans: { ...etat.carte, surcharges, brouillard: new Set() },
    };
    vuesDeCarte.set(t, vues);
  }
  return sansBrouillard ? vues.sans : vues.avec;
}

/** La carte telle que la voit ce personnage. */
export const vuePour = (etat, u) => carteDe(etat, { sansBrouillard: aCapacite(u, 'oeil-des-arcanes') });

/** Mètres en plus pour entrer sur certaines cases : les chausse-trappes gênent les ennemis du groupe. */
export function surcouts(etat, u) {
  const chausse = etat.terrain?.chausse ?? [];
  if (u.camp !== 'ennemis' || !chausse.length) return null;
  return new Map(chausse.map((c) => [cle(c.q, c.r), c.surcout]));
}

/**
 * Distance au-delà de laquelle on ne peut ni viser ni charger un personnage caché, ou null :
 * Camouflage, ou Chat-ombre tant qu'il bouge peu, ne tire pas et ne charge pas.
 */
function porteeDeCache(etat, u) {
  if (aEffet(u, 'camoufle')) return effet(u, 'camoufle').valeur ?? 6;
  // La Veuve de brume : toujours, tant que son voile tient.
  if (aAtout(u, 'brume')) return atout(u, 'brume');
  const { tire, charge, metres = 0 } = u.tour ?? {};
  return aAtout(u, 'ombre') && !tire && !charge && metres <= atout(u, 'ombre') ? C(etat).cache.portee : null;
}

/** Trop loin pour être repéré, tant qu'il n'est pas au contact ; une lanterne repère de plus loin. */
function camoufleLoin(etat, u, cible) {
  const portee = porteeDeCache(etat, cible);
  return portee != null && !auContact(etat, cible) && distance(u, cible) > portee + atout(u, 'lanterne');
}

/**
 * Jusqu'où ce personnage voit celui-là sous la règle spéciale de la mission (nuit, brouillard) :
 * en mètres, ou Infinity. Chouette : pas de nuit ; lanterne : plus loin ; Feu follet : éclaire autour de lui.
 */
function porteeDeVue(etat, u, cible) {
  const regle = etat.mission?.regle;
  if (!regle?.vue) return Infinity;
  if (regle.id === 'nuit' && aAtout(u, 'vue-nuit')) return Infinity;
  if (regle.id === 'nuit' && etat.combattants.some((f) => aAtout(f, 'lueur') && surCarte(f) && distance(f, cible) <= atout(f, 'lueur'))) return Infinity;
  return regle.vue + atout(u, 'lanterne');
}

/** Piège posé sur une case, ou null. */
export const piegeSur = (etat, q, r) => (etat.terrain?.pieges ?? []).find((p) => p.q === q && p.r === r) ?? null;

/** Case libre : sur la carte, franchissable, sans combattant présent. */
export function caseLibre(etat, q, r, sauf = null) {
  const type = carte.typeCase(carteDe(etat), q, r);
  if (!type || etat.regles.cases[type].cout == null) return false;
  return !occupees(etat, sauf).has(cle(q, r));
}

/** Deux combattants (ou deux cases) assez proches pour se frapper : voisins, et à peu près à la même hauteur. */
export const seTouchent = (etat, a, b) => carte.seTouchent(etat.carte, etat.regles, a, b);

/** Ennemis présents sur une case voisine, à portée de coup, quel que soit leur état. */
export function ennemisAuContact(etat, u) {
  return etat.combattants.filter((e) => e.camp !== u.camp && surCarte(e) && seTouchent(etat, e, u));
}

/** Pris dans un corps à corps : au contact d'au moins un ennemi présent. */
export const auContact = (etat, u) => ennemisAuContact(etat, u).length > 0;

/** Retenu au contact : un ennemi debout et qui ne fuit pas l'empêche de s'éloigner. */
export const retenu = (etat, u) => ennemisAuContact(etat, u).some(actif);

/** Un monstre qui arme un coup annoncé (terrain.menaces) ne retient personne. */
export const armeUnCoup = (etat, u) => (etat.terrain?.menaces ?? []).some((m) => m.par === u.id);
/** Le coup annoncé qui menace cette case, ou null. */
export const menaceSur = (etat, c) => (etat.terrain?.menaces ?? []).find((m) => m.cases.some((k) => k.q === c.q && k.r === c.r)) ?? null;

/** Clés des cases occupées par un combattant présent, sauf `sauf`. */
export function occupees(etat, sauf = null) {
  return new Set(etat.combattants.filter((c) => surCarte(c) && c.id !== sauf).map((c) => cle(c.q, c.r)));
}

/** Cases au contact des combattants présents d'un camp. */
export function casesAuContact(etat, camp, sauf = null) {
  const zone = new Set();
  for (const e of presents(etat, camp)) {
    if (e.id === sauf) continue;
    for (const v of voisins(e.q, e.r)) if (seTouchent(etat, v, e)) zone.add(cle(v.q, v.r));
  }
  return zone;
}

/** Le meneur : le plus haut Sang-froid parmi les personnages debout qui ne fuient pas. */
export function meneur(etat, camp) {
  let m = null;
  for (const u of presents(etat, camp)) {
    if (!actif(u) || !compte(u)) continue;
    if (!m || u.profil.SF > m.profil.SF) m = u;
  }
  return m;
}

/**
 * Sang-froid pour un test : le sien, ou celui du meneur s'il est à portée et meilleur (Voix de
 * commandement allonge la portée).
 */
export function sangFroid(etat, u) {
  const m = meneur(etat, u.camp);
  let sf = u.profil.SF;
  const portee = Math.max(C(etat).meneur.portee, Number(atout(m, 'commandement')) || 0);
  if (m && m.id !== u.id && distance(m, u) <= portee) sf = Math.max(sf, m.profil.SF);
  return sf;
}

/** Dans les ruines ou dans un bâtiment (une ruine, ou un étage) : Combattant de fosse. */
function dansLesRuines(etat, u) {
  return carte.typeCase(carteDe(etat), u.q, u.r) === 'ruine' || (!etat.carte.terrasses && carte.hauteurCase(etat.carte, u.q, u.r) > 0);
}

// ---------- Équipement ----------

const PREFERENCE = ['arme-lourde', 'hallebarde', 'fleau', 'boule-a-pointes', 'epee', 'hache', 'lance', 'gourdin', 'dague', 'morsure'];

/**
 * Armes de corps à corps, la principale d'abord. Sans arme, on se bat à la dague (un pugiliste, à
 * mains nues) ; désarmé, à mains nues ; une seule main : pas d'arme à deux mains.
 */
export function armesMelee(etat, u) {
  if (aEffet(u, 'desarme')) return [etat.regles.armes['mains-nues']];
  const liste = u.equipement
    .map((id) => etat.regles.armes[id])
    .filter((a) => a && (a.type === 'mêlée' || a.type === 'naturelle') && !(a.codes['deux-mains'] && aAtout(u, 'une-main')));
  // À arme égale, la mieux forgée d'abord.
  liste.sort((a, b) => PREFERENCE.indexOf(a.base) - PREFERENCE.indexOf(b.base) || b.id.localeCompare(a.id));
  return liste.length ? liste : [etat.regles.armes[aAtout(u, 'pugiliste') ? 'mains-nues' : 'dague']];
}

export function armeDeTir(etat, u) {
  const armes = u.equipement.map((id) => etat.regles.armes[id]).filter((a) => a?.type === 'tir');
  return armes.reduce((m, a) => (m && (a.base !== m.base || a.id <= m.id) ? m : a), null);
}

export const armures = (etat, u) => u.equipement.map((id) => etat.regles.armures[id]).filter(Boolean);
export const aCode = (objets, code) => objets.some((o) => o.codes[code]);

/** Le plus grand nombre donné par un code, parmi des objets ; 0 sans ce code, 1 pour un code sans nombre. */
const valeurCode = (objets, code) => Math.max(0, ...objets.filter((o) => o.codes[code]).map((o) => Number(o.codes[code][0] ?? 1)));

/**
 * Sauvegarde d'armure de base : la meilleure armure, un cran de mieux avec un bouclier (6+ seul),
 * deux s'il est bien forgé. `tir` : les protections forgées contre les tirs comptent.
 */
export function sauvegardeBase(etat, u, tir = false) {
  if (aEffet(u, 'sans-armure')) return null;
  let base = atout(u, 'cuirasse') || null; // la robe du Sonneur de bronze
  const protections = armures(etat, u);
  for (const a of protections) if (a.sauvegarde) base = base == null ? a.sauvegarde : Math.min(base, a.sauvegarde);
  const bouclier = valeurCode(protections, 'bouclier');
  if (bouclier) base = (base ?? 7) - bouclier;
  // Peau d'écailles, Pied ferme : +1 à la sauvegarde, 6+ sans armure.
  const plus = (effet(u, 'armure')?.valeur ?? 0) + (tir ? valeurCode(protections, 'contre-tirs') : 0);
  if (plus) base = base == null ? 7 - plus : base - plus;
  return base;
}

/** Le jet du casque contre un coup qui sonne : 4+, mieux s'il est bien forgé ; null sans casque. */
export function seuilDuCasque(etat, u) {
  const seuils = armures(etat, u).filter((a) => a.codes.casque).map((a) => Number(a.codes.casque[0] ?? C(etat).casque.seuil));
  return seuils.length ? Math.min(...seuils) : null;
}

/** Attaques au corps à corps : +1 avec deux armes et la main libre (ni bouclier, ni rondache, ni arme à deux mains). */
export function nombreAttaques(etat, u) {
  const armes = armesMelee(etat, u).filter((a) => !a.codes.naturelle);
  const protections = armures(etat, u);
  const bouclier = aCode(protections, 'bouclier') || aCode(protections, 'rondache');
  const mainLibre = !bouclier && !armes[0]?.codes['deux-mains'] && !armes[0]?.codes.seule && !aAtout(u, 'une-main');
  let n = u.profil.ATT + (armes.length >= 2 && mainLibre ? 1 : 0);
  // Atouts : Coup de bouclier, Maître d'armes et Gladiateur, Combattant de fosse, Chien de chasse.
  if (bouclier) n += atout(u, 'bouclier-attaque');
  if (atout(u, 'attaque-plusieurs') && ennemisAuContact(etat, u).length >= 2) n += atout(u, 'attaque-plusieurs');
  if (atout(u, 'ruines') && dansLesRuines(etat, u)) n += atout(u, 'ruines');
  if (u.tour?.charge && u.tour?.engage) n += atout(u, 'charge-att');
  if (armesMelee(etat, u)[0].base === 'mains-nues') n += atout(u, 'pugiliste');
  return n;
}

/**
 * Parade : une épée ou une rondache ; avec les deux, une parade ratée se relance. Une parade par
 * phase de corps à corps, une de plus avec Riposte, une de plus avec Maître d'escrime. Une arme qui
 * se manie seule (boule à pointes) empêche de parer avec l'autre main.
 */
export function parade(etat, u) {
  const armes = armesMelee(etat, u);
  const seule = Boolean(armes[0].codes.seule);
  const epee = !seule && (aCode(armes, 'parade') || (aAtout(u, 'parade-hache') && armes.some((a) => a.base === 'hache')));
  const rondache = !seule && aCode(armures(etat, u), 'rondache');
  const riposte = aEffet(u, 'riposte');
  const peut = (epee || rondache || riposte);
  const protections = armures(etat, u);
  const max = peut ? 1 + (riposte ? 1 : 0) + (aCapacite(u, 'maitre-d-escrime') ? 1 : 0) + (rondache ? valeurCode(protections, 'parade-de-plus') : 0) : 0;
  return { peut, relance: rondache && (epee || aCode(protections, 'relance-parade')), max, restantes: Math.max(0, max - (u.parades ?? 0)) };
}

const modSauvegarde = (arme) => Number(arme.codes.sauvegarde?.[0] ?? 0);

// ---------- Déplacements ----------

function budgets(etat, u) {
  const regle = C(etat);
  const bond = u.tour.bond ?? 0;
  const marche = (u.tour.demi ? Math.ceil(u.profil.MV / 2) : u.profil.MV) + bond;
  // Vif comme le loup : il court même près d'un ennemi.
  const proche = !aCapacite(u, 'vif-comme-le-loup')
    && presents(etat, campAdverse(u.camp)).some((e) => distance(e, u) <= regle.course.interditeSiEnnemiA);
  const desengagement = retenu(etat, u);
  const course = u.tour.demi || proche || desengagement || aEffet(u, 'sans-course') || aAtout(u, 'sans-course')
    ? null : porteeDeCourse(etat, u) + bond;
  return { marche, course, proche, desengagement };
}

/** Raison pour laquelle un personnage ne peut pas se déplacer, ou null. */
export function pourquoiImmobile(etat, u) {
  if (!surCarte(u)) return 'hors de combat';
  if (u.camp !== etat.camp) return "ce n'est pas le tour de son camp";
  if (u.etat === 'a-terre') return 'à terre';
  if (u.etat === 'sonne') return 'sonné';
  if (u.fuite) return 'en fuite';
  if (u.leurre) return "un cadavre n'agit pas";
  if (u.tour.arrive) return "vient d'arriver";
  if (u.tour.inactif) return u.tour.hebete ? 'hébété (stupidité)' : 'vient de se reprendre';
  if (aEffet(u, 'entrave')) return 'entravé';
  if (u.tour.bouge) return 'a déjà bougé ce tour-ci';
  return null;
}

/**
 * Options de chemin propres au personnage : grimpeur (compétence Grimpeur) ; Coureur d'égouts et Bond
 * passent arbres, ruines et murets pour 1 m ; Bouc des montagnes : des mètres offerts en terrain difficile.
 * Son mouvement plafonne ce que lui coûte une échelle.
 */
export function optionsDeMarche(u) {
  return { grimpeur: Boolean(u.grimpeur) || aAtout(u, 'grimpeur'), sauteur: aAtout(u, 'vol'), leger: Boolean(u.tour?.bond), remise: atout(u, 'montagne'), mouvement: u.profil.MV };
}

export const peutBouger = (etat, u) => pourquoiImmobile(etat, u) === null;

/**
 * Cases où un personnage peut aller ce tour-ci : Map clé → nœud avec `mode` (marche ou course).
 * Un déplacement normal ne finit ni ne passe au contact d'un ennemi : seule la charge y mène.
 * Retenu au contact, on peut se désengager en marchant : le nœud porte alors `desengagement`.
 */
export function casesDeplacement(etat, u) {
  if (!peutBouger(etat, u)) return new Map();
  const { marche, course, desengagement } = budgets(etat, u);
  const res = carte.chemins(carteDe(etat), etat.regles, u, course ?? marche, {
    bloquees: occupees(etat, u.id),
    interdites: casesAuContact(etat, campAdverse(u.camp)),
    surcouts: surcouts(etat, u),
    ...optionsDeMarche(u),
  });
  res.delete(cle(u.q, u.r));
  for (const n of res.values()) {
    n.mode = n.cout <= marche ? 'marche' : 'course';
    if (desengagement) n.desengagement = true;
  }
  return res;
}

export function pourquoiPasDeCharge(etat, u) {
  const raison = pourquoiImmobile(etat, u);
  if (raison) return raison;
  if (retenu(etat, u)) return "déjà au contact d'un ennemi";
  if (u.tour.demi) return 'vient de se relever';
  if (aEffet(u, 'sans-charge')) return 'ne peut pas charger ce tour-ci';
  return null;
}

export const peutCharger = (etat, u) => pourquoiPasDeCharge(etat, u) === null;

/**
 * Meilleur chemin de charge vers un ennemi, dans la limite de `budget` mètres, ou null.
 * `sauteur` : Saut du loup, chaque pas coûte 1 m sans test.
 */
function cheminDeCharge(etat, u, e, budget, { sauteur = false } = {}) {
  const contact = new Set(voisins(e.q, e.r).filter((v) => seTouchent(etat, v, e)).map((v) => cle(v.q, v.r)));
  const interdites = casesAuContact(etat, campAdverse(u.camp));
  for (const k of contact) interdites.delete(k);
  const res = carte.chemins(carteDe(etat), etat.regles, u, budget, {
    bloquees: occupees(etat, u.id), interdites, arretSeulement: contact, ...optionsDeMarche(u), ...(sauteur ? { sauteur } : {}), surcouts: surcouts(etat, u),
  });
  let meilleure = null;
  for (const k of contact) {
    const n = res.get(k);
    if (n && (!meilleure || n.cout < meilleure.cout || (n.cout === meilleure.cout && n.tests < meilleure.tests))) meilleure = n;
  }
  if (!meilleure) return null;
  return { cible: e.id, arrivee: { q: meilleure.q, r: meilleure.r }, cout: meilleure.cout, tests: meilleure.tests, chemin: carte.etapesVers(res, cle(meilleure.q, meilleure.r)) };
}

/** Portée d'une course en mètres (combat.json, course), arrondie au-dessus. */
export const porteeDeCourse = (etat, u) => Math.ceil(u.profil.MV * (aAtout(u, 'sprint') ? C(etat).course.avecSprint : C(etat).course.multiplicateur));

/** Portée d'une charge en mètres (combat.json, charge), arrondie au-dessus. */
export const porteeDeCharge = (etat, u) => Math.ceil(u.profil.MV * (aAtout(u, 'sprint') ? C(etat).charge.avecSprint : C(etat).charge.multiplicateur));

/**
 * Ennemis qu'un personnage peut charger : visibles, avec une case libre à leur contact, à portée de charge.
 * `bonus` : mètres en plus (Saut du loup), `sauteur` : par-dessus les obstacles.
 */
export function ciblesCharge(etat, u, { bonus = 0, sauteur = false } = {}) {
  if (!peutCharger(etat, u)) return [];
  const budget = porteeDeCharge(etat, u) + bonus;
  const resultat = [];
  for (const e of presents(etat, campAdverse(u.camp))) {
    if (distance(u, e) - 1 > budget) continue;
    if (camoufleLoin(etat, u, e) || effet(u, 'effroi')?.par === e.id) continue;
    if (!carte.voit(vuePour(etat, u), etat.regles, u, e)) continue;
    const option = cheminDeCharge(etat, u, e, budget, { sauteur });
    if (option) resultat.push(option);
  }
  return resultat;
}

/** Pour l'interface : la charge est-elle possible, et sinon pourquoi ? Distance réelle comprise. */
export function analyseCharge(etat, u, e, { bonus = 0, sauteur = false } = {}) {
  const portee = porteeDeCharge(etat, u) + bonus;
  const raison = pourquoiPasDeCharge(etat, u);
  if (raison) return { possible: false, raison, portee };
  if (camoufleLoin(etat, u, e)) return { possible: false, raison: 'camouflé, trop loin pour le repérer', portee };
  if (effet(u, 'effroi')?.par === e.id) return { possible: false, raison: "n'ose pas le charger", portee };
  if (!carte.voit(vuePour(etat, u), etat.regles, u, e)) return { possible: false, raison: 'hors de vue', portee };
  const option = cheminDeCharge(etat, u, e, 4 * portee, { sauteur });
  if (!option) return { possible: false, raison: 'aucun chemin libre', portee };
  if (option.cout > portee) return { possible: false, raison: `trop loin : ${option.cout} m pour ${portee} m`, portee, metres: option.cout };
  return { possible: true, portee, metres: option.cout, option };
}

// ---------- Tir ----------

/** Raison pour laquelle un personnage ne peut pas tirer, ou null. `sansArme` : Fléchette, Lacet. */
export function pourquoiPasDeTir(etat, u, { sansArme = false } = {}) {
  const a = armeDeTir(etat, u);
  if (!a && !sansArme) return "pas d'arme de tir";
  if (!surCarte(u)) return 'hors de combat';
  if (u.etat !== 'debout') return u.etat === 'a-terre' ? 'à terre' : 'sonné';
  if (u.fuite) return 'en fuite';
  if (u.tour.inactif) return u.tour.hebete ? 'hébété (stupidité)' : 'vient de se reprendre';
  if (aAtout(u, 'sans-tir')) return 'ne peut plus tirer (deux yeux perdus)';
  if (u.tour.tire) return 'a déjà tiré';
  if (u.tour.desengage) return "s'est désengagé";
  if (u.tour.couru) return 'a couru';
  if (u.tour.charge) return 'a chargé';
  if (aEffet(u, 'bete')) return 'métamorphosé';
  if (aEffet(u, 'sans-tir')) return 'harcelé, ne peut pas tirer';
  if (auContact(etat, u)) return 'au corps à corps';
  if (a && !sansArme && a.codes.recharge && u.coupDeFeu === etat.round - 1 && !aAtout(u, 'rechargeur')) return `${a.nom.toLowerCase()} : recharge ce round-ci`;
  if (a && !sansArme && a.codes.lente && u.tour.bouge && !u.tour.grappin && !aAtout(u, 'bouge-et-tire')) return `${a.nom.toLowerCase()} : ne tire pas après un déplacement`;
  return null;
}

/** Mètres de portée en plus donnés par les passives débloquées (code « portee »). */
function porteeEnPlus(etat, u) {
  let plus = 0;
  for (const c of u.capacites ?? []) {
    const def = etat.regles.capacites?.[c.id];
    if (c.debloquee && def?.phase === 'passive' && def.codes?.portee) plus += Number(def.codes.portee[0]);
  }
  return plus;
}

/** Portée de l'arme de tir, passives et atouts (Œil de faucon, Œil de lynx) compris ; 0 sans arme de tir. */
export function porteeDeTir(etat, u) {
  const a = armeDeTir(etat, u);
  return a ? a.portee + porteeEnPlus(etat, u) + atout(u, 'portee') : 0;
}

/** Les arcs, pour Tir rapide et Arc lourd ; l'arbalète compte pour Tir rapide. */
const ARCS = new Set(['arc-court', 'arc', 'arc-long']);

/** Les loups : un autre membre de la meute est au contact de la même cible. */
const enMeute = (etat, u, cible) => ennemisAuContact(etat, cible).some((v) => v.id !== u.id && aAtout(v, 'meute'));

/**
 * Modificateurs pour toucher d'une attaque de u contre cible : marque, malus du tireur ou du
 * frappeur (Lumière aveuglante), effroi, Curée, Feu follet ; au corps à corps, la meute.
 */
function bonusContre(etat, u, cible, { tir = false } = {}) {
  const bonus = [];
  if (aEffet(cible, 'marque')) bonus.push({ raison: 'cible marquée', valeur: 1 });
  const malus = effet(u, 'malus-toucher');
  if (malus) bonus.push({ raison: 'gêné', valeur: malus.valeur ?? -1 });
  if (effet(u, 'effroi')?.par === cible.id) bonus.push({ raison: 'effroi', valeur: -1 });
  if (aCapacite(u, 'curee') && (cible.etat !== 'debout' || aEffet(cible, 'entrave') || aEffet(cible, 'sans-tir'))) bonus.push({ raison: 'curée', valeur: 1 });
  if (aAtout(cible, 'lueur') && distance(u, cible) <= atout(cible, 'lueur')) bonus.push({ raison: 'ébloui par le feu follet', valeur: -1 });
  if (!tir && aAtout(u, 'meute') && enMeute(etat, u, cible)) bonus.push({ raison: 'en meute', valeur: atout(u, 'meute') });
  return bonus;
}

/** Œil exercé : +1 pour blesser un ennemi marqué ou entravé. */
function mieuxBlesser(u, cible, seuil) {
  if (seuil == null) return seuil;
  const exerce = aCapacite(u, 'oeil-exerce') && (aEffet(cible, 'marque') || aEffet(cible, 'entrave')) ? 1 : 0;
  // Le feu, le sacré, l'ail : ce qu'un monstre craint, porté par celui qui frappe.
  const craint = aAtout(cible, 'craint') && aAtout(u, atout(cible, 'craint')) ? 1 : 0;
  const bonus = exerce + craint + (effet(cible, 'condamne')?.valeur ?? 0);
  return bonus ? Math.max(2, seuil - bonus) : seuil;
}

/** Seuils pour blesser et sauvegarder contre une cible, pour une Force et une arme données. */
export function seuilsContre(etat, force, arme, cible, { sansArmure = false, blesserSur = null } = {}) {
  const regle = C(etat);
  return {
    blesser: blesserSur ?? R.seuilBlesser(regle, force, cible.profil.ROB),
    sauvegarde: sansArmure ? null : R.seuilSauvegarde(regle, sauvegardeBase(etat, cible, !arme || arme.type === 'tir'), force, arme ? modSauvegarde(arme) : 0),
  };
}

const peutTirer = (etat, u) => pourquoiPasDeTir(etat, u) === null;

/**
 * Tout ce qu'il faut savoir avant de tirer sur une cible, ou { impossible } avec la raison.
 * Options des capacités : `bonus` pour toucher, `sansCouvert`, `sansLongue` (pas de malus),
 * `porteeFixe` et `sansArme` (Fléchette de sommeil), `sansVue` et `sansPortee` (Volée), `tirs`.
 */
export function detailsTir(etat, u, cible, options = {}) {
  const { bonus = 0, sansCouvert = false, sansLongue = false, porteeFixe = null, sansArme = false, sansVue = false, sansPortee = false, force: forceFixe = null } = options;
  const a = sansArme ? null : armeDeTir(etat, u);
  const regle = C(etat);
  if (!a && !sansArme) return { impossible: "pas d'arme de tir" };
  if (!surCarte(cible)) return { impossible: 'hors de combat' };
  const percant = aCapacite(u, 'regard-percant');
  const portee = porteeFixe ?? porteeDeTir(etat, u);
  const d = distance(u, cible);
  if (d > portee && !sansPortee) return { impossible: `trop loin : ${d} m pour une portée de ${portee} m`, distance: d, portee };
  // Règle spéciale de la mission : de nuit ou dans le brouillard, on ne voit pas loin.
  const nuit = etat.mission?.regle;
  const voitA = porteeDeVue(etat, u, cible);
  if (d > voitA && !sansPortee) return { impossible: `${nuit.nom.toLowerCase()} : on ne voit qu'à ${voitA} m`, distance: d, portee };
  if (auContact(etat, cible)) return { impossible: 'au corps à corps', distance: d, portee };
  if (camoufleLoin(etat, u, cible)) return { impossible: 'camouflé, trop loin pour le repérer', distance: d, portee };
  const vue = vuePour(etat, u);
  if (!sansVue && !carte.voit(vue, etat.regles, u, cible)) return { impossible: 'hors de vue', distance: d, portee };
  const base = R.seuilToucherTir(regle, u.profil.TIR);
  if (base == null) return { impossible: 'ne sait pas tirer' };
  const sansMalus = Boolean(a?.codes['sans-malus']);
  const modificateurs = [];
  const couvert = carte.aCouvert(vue, etat.regles, u, cible);
  // De haut, on tire par-dessus le couvert. Tir d'adresse l'ignore aussi ; le faucon, une fois par round.
  const surplomb = couvert && carte.hauteurCase(etat.carte, u.q, u.r) - carte.hauteurCase(etat.carte, cible.q, cible.r) >= regle.surplomb.ecart;
  const faucon = couvert && !surplomb && !sansCouvert && !aAtout(u, 'sans-couvert') && aAtout(u, 'faucon') && u.faucon !== etat.round;
  const ignoreCouvert = surplomb || sansCouvert || aAtout(u, 'sans-couvert') || faucon;
  if (couvert && !ignoreCouvert) modificateurs.push({ raison: 'couvert', valeur: regle.modificateursTir.couvert });
  const longue = !percant && !sansLongue && porteeFixe == null && d > portee / 2;
  if (longue && !sansMalus) modificateurs.push({ raison: 'longue portée', valeur: regle.modificateursTir.longuePortee });
  if (u.tour.bouge && !u.tour.grappin && !sansMalus) modificateurs.push({ raison: 'a bougé', valeur: regle.modificateursTir.tireurABouge });
  if (aAtout(cible, 'grande')) modificateurs.push({ raison: 'grande cible', valeur: regle.modificateursTir.grandeCible });
  modificateurs.push(...bonusContre(etat, u, cible, { tir: true }));
  if (a?.codes.toucher) modificateurs.push({ raison: 'arme bien forgée', valeur: Number(a.codes.toucher[0]) });
  if (nuit?.tir) modificateurs.push({ raison: nuit.nom.toLowerCase(), valeur: nuit.tir });
  if (bonus) modificateurs.push({ raison: bonus > 0 ? 'tir visé' : 'volée', valeur: bonus });
  const seuil = R.borner(base - modificateurs.reduce((s, m) => s + m.valeur, 0));
  let tirs = options.tirs ?? (a?.codes.tirs && d <= Number(a.codes.tirs[1]) ? Number(a.codes.tirs[0]) : 1);
  if (options.tirs == null && a && (ARCS.has(a.base) || a.base === 'arbalete') && atout(u, 'tir-rapide')) tirs = Math.max(tirs, atout(u, 'tir-rapide'));
  const force = forceFixe ?? (a ? R.forceArme(a, u.profil.FOR) + (ARCS.has(a.base) ? atout(u, 'force-arc') : 0) + (a.codes.poudre ? atout(u, 'force-poudre') : 0) : null);
  const { blesser: brut, sauvegarde } = force != null ? seuilsContre(etat, force, a, cible) : { blesser: null, sauvegarde: null };
  const blesser = mieuxBlesser(u, cible, brut);
  return {
    cible: cible.id, arme: a?.id ?? null, distance: d, portee, longue, couvert: couvert && !ignoreCouvert, surplomb, faucon, seuil, modificateurs, tirs,
    force, blesser, sauvegarde,
    chance: force != null ? 1 - (1 - R.chanceTotale(seuil, blesser, sauvegarde, regle.critique.de)) ** tirs : R.chance(seuil),
  };
}

/** Cibles autorisées : l'ennemi visible le plus proche, ou un autre s'il est plus facile à toucher. */
export function ciblesTir(etat, u) {
  if (!peutTirer(etat, u)) return [];
  const toutes = presents(etat, campAdverse(u.camp)).map((e) => detailsTir(etat, u, e)).filter((t) => !t.impossible);
  if (!toutes.length) return [];
  const dmin = Math.min(...toutes.map((t) => t.distance));
  const seuilProche = Math.min(...toutes.filter((t) => t.distance === dmin).map((t) => t.seuil));
  return toutes.filter((t) => t.distance === dmin || t.seuil < seuilProche);
}

/** Pour l'interface : le tir sur cette cible est-il permis, et sinon pourquoi ? */
export function analyseTir(etat, u, cible) {
  const raison = pourquoiPasDeTir(etat, u);
  if (raison) return { possible: false, raison };
  const d = detailsTir(etat, u, cible);
  if (d.impossible) return { possible: false, raison: d.impossible, details: d };
  if (!ciblesTir(etat, u).some((t) => t.cible === cible.id)) {
    return { possible: false, raison: "il faut viser l'ennemi le plus proche, ou un plus facile à toucher", details: d };
  }
  return { possible: true, details: d };
}

// ---------- Corps à corps ----------

/**
 * Chances d'une attaque au corps à corps avec une arme donnée. Options des capacités :
 * `forceEnPlus` (Châtiment), `bonusToucher` (Sonneur), `blesserSur` et `sansArmure` (Coup au cœur).
 */
export function detailsCorps(etat, u, cible, arme, premierRound = false, options = {}) {
  const { forceEnPlus = 0, bonusToucher = 0, blesserSur = null, sansArmure = false, imparable = false } = options;
  const regle = C(etat);
  let toucher;
  if (cible.etat === 'sonne') toucher = 'hors-de-combat';
  else if (cible.etat === 'a-terre') toucher = 'auto';
  else {
    const bonus = bonusContre(etat, u, cible).reduce((s, b) => s + b.valeur, 0);
    // Charge irrésistible et Hardi : +1 MÊL au round où il charge ; Combattant de fosse dans les ruines.
    const mel = u.profil.MEL + (u.tour?.charge && premierRound ? atout(u, 'charge-mel') : 0) + (atout(u, 'ruines') && dansLesRuines(etat, u) ? atout(u, 'ruines') : 0);
    const forge = Number(arme.codes.toucher?.[0] ?? 0);
    toucher = R.borner(R.seuilToucherMelee(regle, mel, cible.profil.MEL) - bonus - bonusToucher - forge);
  }
  // Un pugiliste frappe de toute sa Force à mains nues.
  let force = arme.base === 'mains-nues' && aAtout(u, 'pugiliste') ? u.profil.FOR : R.forceArme(arme, u.profil.FOR);
  if (arme.codes['force-premier-round'] && !premierRound && !aAtout(u, 'fleau-toujours')) force = u.profil.FOR;
  // Coup puissant ; Endurci aux coups retire de la Force aux coups qu'il reçoit.
  // Le sanglier frappe plus fort au round où il charge.
  const elan = u.tour?.charge && premierRound ? atout(u, 'charge-force') : 0;
  force = Math.max(1, force + forceEnPlus + elan + atout(u, 'force-melee') - atout(cible, 'force-recue-melee'));
  const seuils = seuilsContre(etat, force, arme, cible, { sansArmure, blesserSur });
  // Huile d'affûtage, arme de légende : +1 pour blesser au corps à corps.
  const tranchant = (effet(u, 'tranchant')?.valeur ?? 0) + Number(arme.codes.blesser?.[0] ?? 0);
  const brut = mieuxBlesser(u, cible, seuils.blesser);
  const blesser = blesserSur ?? (brut != null && tranchant ? Math.max(2, brut - tranchant) : brut);
  const { sauvegarde } = seuils;
  let chance;
  if (toucher === 'hors-de-combat') chance = 1;
  else if (toucher === 'auto') chance = R.chanceTotale('auto', blesser, sauvegarde, regle.critique.de);
  else {
    // La parade de la cible annule un coup réussi si elle bat le jet de toucher.
    const p = parade(etat, cible);
    let reussi = R.chance(toucher);
    if (p.peut && p.restantes > 0 && !imparable) {
      let passe = 0;
      for (let de = toucher; de <= 6; de++) {
        const pare = (6 - de) / 6;
        const pareAvecRelance = p.relance ? 1 - (1 - pare) ** 2 : pare;
        passe += (1 / 6) * (1 - pareAvecRelance);
      }
      reussi = passe;
    }
    chance = reussi * R.chanceTotale('auto', blesser, sauvegarde, regle.critique.de);
  }
  return { cible: cible.id, arme: arme.id, toucher, force, blesser, sauvegarde, chance };
}

/**
 * Où en est le vote du repli : { pour, seuil, joueurs }. Il faut une part des joueurs présents
 * (combat.json, repli.partDesVoix) ; les absents, que l'hôte connaît, ne comptent pas.
 */
export function votesDeRepli(etat, absents = []) {
  const presents = etat.joueurs.filter((j) => !(absents ?? []).includes(j.id));
  const pour = presents.filter((j) => etat.replis[j.id]).length;
  const part = etat.regles.combat.repli?.partDesVoix ?? 1;
  return { pour, seuil: Math.max(1, Math.ceil(part * presents.length - 1e-9)), joueurs: presents.length };
}
