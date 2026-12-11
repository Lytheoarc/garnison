// Capacités des champions (étape 6 bis, version 2 : 16 classes, 96 capacités). Les définitions
// viennent de data/capacites.tsv, recopiées dans etat.regles.capacites. Ce module ne fait que
// lire l'état : disponibilité, cibles permises, cases touchées. La résolution vit dans combat.js.
//
// Le ciblage se lit dans les données. Colonne `cible` :
//   soi ; allies, ennemis (tous ceux à portée autour du champion) ; allie, ennemi, unite (un seul) ;
//   ennemi-contact, tous, aucune (au corps à corps : une cible, tous ceux au contact, ou le coup
//   normal modifié) ; case ; charge.
// Codes qui précisent : vu, soi, hors, etats:a-terre:sonne:fuite, debout, tombe, troupe, actif(s),
// tir (arme de tir), jet (sans arme, portée fixe), arme (portée de l'arme), libre, vue, hors-contact,
// ombre, piege, pres-ennemi, mini:N, zone:N, anneau, bonus:N, sauteur, deplace ; pour les actions de
// data/actions.tsv : tient-une-arme, deux-mains, replace (un allié, puis une case), premier-round,
// meneur, hors-tour (ne compte pas comme la capacité du tour), consomme (l'objet est perdu).

import { cle, distance, voisins, versAxial, DIRECTIONS } from './hex.js';
import * as carte from './carte.js';
import * as Q from './requetes.js';
import { aEffet } from './effets.js';
import { lireRegles } from './donnees.js';

export const PHASES_CAPACITE = {
  joueurs: 'main des joueurs', charges: 'charges', mouvement: 'mouvement', tir: 'tir',
  'corps-a-corps': 'corps à corps', passive: 'passive',
};

/**
 * Définitions prêtes pour le moteur : limite 'combat' (avec `fois`, 1 par défaut : « combat:3 »
 * pour trois fois par combat), nombre de rounds de recharge, ou null (passive).
 */
const limiteDe = (v) => {
  const parCombat = /^combat(?::(\d+))?$/.exec(String(v ?? ''));
  if (parCombat) return { limite: 'combat', fois: Number(parCombat[1] ?? 1) };
  return { limite: v === '' || v == null ? null : Number(v), fois: null };
};

export function preparerCapacites(lignes) {
  const nombre = (v) => (v === '' || v == null ? 0 : Number(v));
  return Object.fromEntries(lignes.map((l) => [l.id, {
    id: l.id, archetype: l.archetype, nom: l.nom, icone: l.icone, depart: l.depart === 'oui',
    phase: l.phase, cible: l.cible, portee: nombre(l.portee),
    ...limiteDe(l.limite),
    duree: nombre(l.duree), valeur: nombre(l.valeur),
    codes: Object.fromEntries(lireRegles(l.codes).map(({ code, args }) => [code, args])),
    description: l.description,
  }]));
}

export const definition = (etat, id) => etat.regles.capacites?.[id] ?? null;
export const a = (def, code) => code in (def?.codes ?? {});
export const nb = (def, code, defaut = 0) => Number(def?.codes?.[code]?.[0] ?? defaut);
export const liste = (def, code) => def?.codes?.[code] ?? [];

/** Capacités d'un archétype : celles du départ d'abord, puis les autres, dans l'ordre du tableau. */
function capacitesDe(regles, archetype) {
  const toutes = Object.values(regles.capacites ?? {}).filter((c) => c.archetype === archetype);
  return [...toutes.filter((c) => c.depart), ...toutes.filter((c) => !c.depart)];
}

/** Capacités d'un champion en début de combat : celles du départ débloquées, ou toutes. */
export function capacitesDeDepart(regles, archetype, toutes = false) {
  return capacitesDe(regles, archetype).map((c) => ({ id: c.id, debloquee: toutes || c.depart, pret: 0, utilisee: false }));
}

/** Ce qui donne une action sans être une classe de champion (colonne `archetype` de data/actions.tsv). */
const ORIGINES = new Set(['competence', 'familier', 'objet']);

/**
 * Les capacités d'un personnage de campagne au début d'un combat : celles du champion, puis les
 * actions de ses compétences, de son familier et de ses objets. Null s'il n'en a aucune.
 */
export function capacitesEnCombat(regles, perso) {
  const sources = [...new Set([...(perso.competences ?? []), perso.familier, ...(perso.equipement ?? [])])];
  const actions = sources.filter((id) => ORIGINES.has(regles.capacites?.[id]?.archetype)).map((id) => ({ id, debloquee: true }));
  const toutes = [...(perso.capacites ?? []), ...actions].map(({ id, debloquee }) => ({ id, debloquee, pret: 0, utilisee: false }));
  return toutes.length ? toutes : null;
}

/** Les cases où Tacticien et Grand-duc peuvent poser un allié : libres, dans la zone de départ. */
export function casesDeReplacement(etat) {
  const zone = etat.zoneDepart;
  if (!zone) return [];
  const [debut, fin] = [Math.min(...zone), Math.max(...zone)];
  const cases = [];
  for (let l = debut; l <= fin; l++) {
    for (let col = 0; col < etat.carte.largeur; col++) {
      const c = versAxial(col, l);
      if (Q.caseLibre(etat, c.q, c.r)) cases.push(c);
    }
  }
  return cases;
}

// ---------- Géométrie ----------

/** Cases à une distance comprise entre `mini` et `portee` d'une case (sans tenir compte de la carte). */
export function autour(c, portee, mini = 1) {
  const res = [];
  for (let dq = -portee; dq <= portee; dq++) {
    for (let dr = Math.max(-portee, -dq - portee); dr <= Math.min(portee, -dq + portee); dr++) {
      const p = { q: c.q + dq, r: c.r + dr };
      if (distance(c, p) >= mini) res.push(p);
    }
  }
  return res;
}

/** Anneau des cases à exactement `rayon` d'une case, dans l'ordre du tour. */
export function anneau(c, rayon) {
  if (rayon <= 0) return [{ q: c.q, r: c.r }];
  const res = [];
  let h = { q: c.q + DIRECTIONS[4][0] * rayon, r: c.r + DIRECTIONS[4][1] * rayon };
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < rayon; j++) {
      res.push(h);
      h = { q: h.q + DIRECTIONS[i][0], r: h.r + DIRECTIONS[i][1] };
    }
  }
  return res;
}

const surLaCarte = (etat, c) => Boolean(carte.typeCase(Q.carteDe(etat), c.q, c.r));
const memeCase = (x, y) => x.q === y.q && x.r === y.r;
export const rayon = (def) => nb(def, 'zone', def.valeur);

/** Chemins du Pas de l'ombre : sans coup d'opportunité, à travers le contact des ennemis. */
export function cheminsDeLOmbre(etat, u, def = definition(etat, 'pas-de-l-ombre')) {
  return carte.chemins(Q.carteDe(etat), etat.regles, u, def.valeur, { bloquees: Q.occupees(etat, u.id), ...Q.optionsDeMarche(u) });
}

/** Place d'un allié qui revient (Dernier sacrement) : sa case, ou une case libre voisine. */
export function placePourRevenir(etat, x) {
  if (Q.caseLibre(etat, x.q, x.r)) return { q: x.q, r: x.r };
  return voisins(x.q, x.r).find((v) => Q.caseLibre(etat, v.q, v.r)) ?? null;
}

/** Options de tir d'une capacité, passées à Q.detailsTir. */
export function optionsDeTir(def) {
  const o = {};
  if (a(def, 'jet')) { o.sansArme = true; o.porteeFixe = def.portee; }
  if (a(def, 'toucher')) o.bonus = nb(def, 'toucher');
  if (a(def, 'sans-couvert')) o.sansCouvert = true;
  if (a(def, 'tirs')) o.tirs = nb(def, 'tirs');
  if (a(def, 'force')) o.force = nb(def, 'force');
  if (def.cible === 'case') Object.assign(o, { sansVue: true, sansPortee: true, tirs: 1 });
  return o;
}

/** Ennemis dans la zone d'une capacité centrée sur une case ; une volée ne vise pas le corps à corps. */
export function ennemisDansZone(etat, u, def, c) {
  return Q.presents(etat, Q.campAdverse(u.camp))
    .filter((e) => !e.leurre && distance(e, c) <= rayon(def) && !(a(def, 'arme') && Q.auContact(etat, e)));
}

/** Tous ceux, amis compris, dans la zone d'une capacité centrée sur une case. */
export const presentsDansZone = (etat, def, c) => etat.combattants.filter((x) => Q.surCarte(x) && !x.leurre && distance(x, c) <= rayon(def));

/**
 * Cases touchées par une capacité visant la case c : la palissade ou les chausse-trappes
 * (des cases de l'anneau du champion autour de la case visée, une case prise est sautée),
 * une zone ronde, sinon la case seule.
 */
export function zone(etat, u, def, c) {
  if (a(def, 'anneau')) {
    const tour = anneau(u, distance(u, c));
    const i = tour.findIndex((x) => memeCase(x, c));
    const choisies = [];
    for (let k = 0; choisies.length < def.valeur && k < tour.length; k++) {
      const pas = k % 2 === 1 ? (k + 1) / 2 : -k / 2;
      const x = tour[(i + pas + tour.length) % tour.length];
      if (Q.caseLibre(etat, x.q, x.r)) choisies.push(x);
    }
    return choisies;
  }
  if (a(def, 'zone') || a(def, 'pres-ennemi')) return autour(c, rayon(def), 0).filter((x) => surLaCarte(etat, x));
  return [{ q: c.q, r: c.r }];
}

// ---------- Cibles ----------

function filtreEtats(def) {
  const etats = liste(def, 'etats');
  if (!etats.length) return () => true;
  return (x) => etats.includes(x.etat) || (etats.includes('fuite') && x.fuite);
}

/** Cases permises d'une capacité qui vise une case. */
function casesPermises(etat, u, def) {
  const vue = Q.vuePour(etat, u);
  let base;
  if (a(def, 'ombre')) base = [...cheminsDeLOmbre(etat, u, def).values()].filter((n) => n.cout > 0);
  else if (a(def, 'arme')) base = autour(u, Q.porteeDeTir(etat, u), 1);
  else base = autour(u, def.portee, nb(def, 'mini', 1));
  const contact = Q.casesAuContact(etat, Q.campAdverse(u.camp));
  const proies = Q.presents(etat, Q.campAdverse(u.camp)).filter((e) => !e.leurre && !(a(def, 'arme') && Q.auContact(etat, e)));
  return base.filter((c) => {
    if (!surLaCarte(etat, c)) return false;
    if (a(def, 'libre') && !Q.caseLibre(etat, c.q, c.r)) return false;
    if (a(def, 'hors-contact') && contact.has(cle(c.q, c.r))) return false;
    if (a(def, 'piege') && Q.piegeSur(etat, c.q, c.r)) return false;
    if (a(def, 'vue') && !memeCase(c, u) && !carte.voit(vue, etat.regles, u, c)) return false;
    if (a(def, 'pres-ennemi') && !proies.some((e) => distance(e, c) <= rayon(def))) return false;
    return true;
  }).map(({ q, r }) => ({ q, r }));
}

/**
 * Cibles permises d'une capacité :
 * { type: 'unites', ids } ; { type: 'cases', cases } ; { type: 'aucune', touches } (ids touchés, pour l'aperçu).
 */
export function cibles(etat, u, id) {
  const def = definition(etat, id);
  if (!def) return { type: 'aucune', touches: [] };
  const vue = Q.vuePour(etat, u);
  const voit = (c) => carte.voit(vue, etat.regles, u, c);
  const aPortee = (c) => distance(u, c) <= def.portee;
  const adverses = Q.presents(etat, Q.campAdverse(u.camp)).filter((e) => !e.leurre);
  const allies = Q.presents(etat, u.camp).filter((x) => !x.leurre);
  const unites = (l) => ({ type: 'unites', ids: l.map((x) => x.id) });
  const aucune = (l) => ({ type: 'aucune', touches: l.map((x) => x.id) });
  const etats = filtreEtats(def);
  const auContact = () => Q.ennemisAuContact(etat, u).filter((e) => !e.leurre);
  switch (def.cible) {
    case 'soi': return aucune([u]);
    case 'allies': return aucune(allies.filter((x) => aPortee(x) && etats(x)));
    case 'ennemis': {
      let l = adverses.filter(aPortee);
      if (a(def, 'vu')) l = l.filter(voit);
      if (a(def, 'actifs')) l = l.filter(Q.actif);
      return aucune(l);
    }
    case 'allie': {
      let l = a(def, 'hors')
        ? Q.duCamp(etat, u.camp).filter((x) => x.etat === 'hors-de-combat' && Q.compte(x) && placePourRevenir(etat, x))
        : allies.filter(etats);
      if (!a(def, 'soi')) l = l.filter((x) => x.id !== u.id);
      l = l.filter(aPortee);
      if (a(def, 'vu')) l = l.filter((x) => x.id === u.id || voit(x));
      // Tacticien, Grand-duc : on replace ceux qui n'ont pas encore bougé.
      if (a(def, 'replace')) l = l.filter((x) => !x.tour.bouge && x.role !== 'invocation' && !Q.auContact(etat, x));
      return unites(l);
    }
    case 'unite':
      return unites([...allies, ...adverses].filter((x) => x.id !== u.id && aPortee(x) && (!a(def, 'vu') || voit(x))));
    case 'ennemi': {
      let l = adverses;
      if (a(def, 'tir') || a(def, 'jet')) l = l.filter((e) => !Q.detailsTir(etat, u, e, optionsDeTir(def)).impossible);
      else {
        l = l.filter(aPortee);
        if (a(def, 'vu')) l = l.filter(voit);
      }
      if (a(def, 'troupe')) l = l.filter((e) => e.rang === 'troupe');
      if (a(def, 'actif')) l = l.filter(Q.actif);
      if (liste(def, 'effets').includes('sans-armure')) l = l.filter((e) => !aEffet(e, 'sans-armure'));
      return unites(l);
    }
    case 'ennemi-contact': {
      let l = auContact();
      if (a(def, 'debout')) l = l.filter((e) => e.etat === 'debout');
      if (a(def, 'tient-une-arme')) l = l.filter((e) => !Q.armesMelee(etat, e)[0].codes.naturelle);
      if (a(def, 'tombe')) l = l.filter((e) => e.etat === 'a-terre' || e.etat === 'sonne');
      return unites(l);
    }
    case 'tous': case 'aucune': return aucune(auContact());
    case 'charge':
      return unites(Q.ciblesCharge(etat, u, { bonus: nb(def, 'bonus'), sauteur: a(def, 'sauteur') }).map((o) => Q.combattant(etat, o.cible)));
    case 'case': return { type: 'cases', cases: casesPermises(etat, u, def) };
    default: return aucune([]);
  }
}

/** La cible donnée par une action est-elle permise ? Rend null, ou la raison du refus. */
export function controlerCible(etat, u, def, action) {
  const c = cibles(etat, u, def.id);
  if (c.type === 'unites' && !c.ids.includes(action.cible)) return 'cible impossible';
  const cases = c.type === 'cases' ? c.cases : a(def, 'replace') ? casesDeReplacement(etat) : null;
  if (cases && !cases.some((x) => x.q === action.q && x.r === action.r)) return 'case impossible';
  return null;
}

/** Sans cible désignée, il faut quelqu'un à toucher, sauf pour les capacités sur soi et les soins de groupe. */
function aucuneCible(etat, u, def) {
  const c = cibles(etat, u, def.id);
  if (c.type === 'unites') return c.ids.length === 0;
  if (c.type === 'cases') return c.cases.length === 0;
  if (['ennemis', 'tous', 'aucune'].includes(def.cible)) return c.touches.length === 0;
  if (def.cible === 'allies' && a(def, 'etats')) return c.touches.length === 0;
  return false;
}

// ---------- Disponibilité ----------

/** Conditions propres au moment : pouvoir bouger, charger ou tirer ; métamorphose. */
function condition(etat, u, def) {
  if (aEffet(u, 'bete')) return 'métamorphosé';
  if (def.phase === 'mouvement' && a(def, 'deplace')) return Q.pourquoiImmobile(etat, u);
  if (def.phase === 'charges') return Q.pourquoiPasDeCharge(etat, u);
  if (def.phase === 'tir') return Q.pourquoiPasDeTir(etat, u, { sansArme: !(a(def, 'tir') || a(def, 'arme')) });
  if (def.id === 'exaltation' && u.pv < 2) return 'il lui faut 2 PV';
  if (a(def, 'premier-round') && (etat.round !== 1 || !etat.zoneDepart)) return 'seulement au premier round';
  if (a(def, 'meneur') && Q.meneur(etat, u.camp)?.id !== u.id) return 'réservé au meneur du groupe';
  if (a(def, 'deux-mains') && !Q.armesMelee(etat, u)[0].codes['deux-mains']) return 'il lui faut une arme à deux mains';
  return null;
}

/**
 * Peut-on utiliser la capacité maintenant ? Rend { ok, raison } et des drapeaux pour l'interface
 * (verrouillee, passive, epuisee, recharge, attendre). `moment: false` ne regarde ni la phase ni
 * qui a la main : sert à savoir ce qu'un champion pourra faire dans une phase ou à son coup.
 */
export function disponibilite(etat, u, id, { moment = true } = {}) {
  const def = definition(etat, id);
  const c = (u.capacites ?? []).find((x) => x.id === id);
  if (!def || !c) return { ok: false, raison: 'capacité inconnue' };
  if (!c.debloquee) return { ok: false, raison: 'se débloque sur une case de capacité de la piste d\'expérience', verrouillee: true };
  if (def.phase === 'passive') return { ok: false, raison: 'toujours active', passive: true };
  if (c.utilisee) return { ok: false, raison: 'déjà utilisée dans ce combat', epuisee: true };
  if (c.pret > etat.round) {
    const n = c.pret - etat.round;
    return { ok: false, raison: `prête dans ${n} round${n > 1 ? 's' : ''}`, recharge: n };
  }
  if (!Q.surCarte(u)) return { ok: false, raison: 'hors de combat' };
  if (u.etat !== 'debout') return { ok: false, raison: u.etat === 'a-terre' ? 'à terre' : 'sonné' };
  if (u.fuite) return { ok: false, raison: 'en fuite' };
  if (u.tour.inactif) return { ok: false, raison: 'vient de se reprendre' };
  if (u.capaciteCeTour && !a(def, 'hors-tour')) return { ok: false, raison: 'une capacité par tour', attendre: true };
  if (moment) {
    if (def.phase === 'corps-a-corps') {
      if (etat.attente !== 'choix' || etat.choix?.id !== u.id) return { ok: false, raison: 'se choisit quand vient son coup au corps à corps', attendre: true };
    } else {
      if (etat.camp !== 'joueurs' || etat.attente !== 'joueurs') return { ok: false, raison: 'pendant la main des joueurs', attendre: true };
      if (etat.prets?.[u.joueur]) return { ok: false, raison: 'déjà prêt pour cette phase', attendre: true };
      if (def.phase !== 'joueurs' && def.phase !== etat.phase) return { ok: false, raison: `en phase de ${PHASES_CAPACITE[def.phase]}`, attendre: true };
    }
  }
  const raison = condition(etat, u, def);
  if (raison) return { ok: false, raison };
  if (aucuneCible(etat, u, def)) return { ok: false, raison: 'aucune cible' };
  return { ok: true };
}

/**
 * Capacités qu'un champion pourrait utiliser dans une phase des joueurs, sans regarder qui a la main.
 * Celles de toute la main comptent dans la phase de mouvement, qui leur sert de rendez-vous.
 */
export function utilisablesEnPhase(etat, u, phase) {
  return (u.capacites ?? []).filter((c) => {
    const def = definition(etat, c.id);
    if (!def) return false;
    if (def.phase !== phase && !(def.phase === 'joueurs' && phase === 'mouvement')) return false;
    return disponibilite(etat, u, c.id, { moment: false }).ok;
  }).map((c) => c.id);
}

/** Capacités de corps à corps proposées quand vient le coup d'un champion. */
export function capacitesDuCoup(etat, u) {
  return (u.capacites ?? []).filter((c) => definition(etat, c.id)?.phase === 'corps-a-corps'
    && disponibilite(etat, u, c.id, { moment: false }).ok).map((c) => c.id);
}

/** Les phases d'un tour, dans l'ordre. */
export const ORDRE_PHASES = ['recuperation', 'charges', 'mouvement', 'tir', 'corps-a-corps'];

/**
 * Ce qui reste à faire à un allié pendant le tour de son camp, action par action :
 * « maintenant » (possible dans cette phase), « plus-tard » (dans une phase suivante du tour),
 * « fait », ou « non ». Sert à l'indicateur des fiches du groupe.
 */
export function actionsRestantes(etat, u) {
  const vide = { charge: 'non', mouvement: 'non', tir: 'non', corps: 'non', capacite: 'non' };
  if (!Q.surCarte(u) || u.camp !== etat.camp || u.leurre) return vide;
  const ici = ORDRE_PHASES.indexOf(etat.phase);
  const selon = (phase, possible) => {
    const i = ORDRE_PHASES.indexOf(phase);
    if (!possible || i < ici) return 'non';
    return i === ici ? 'maintenant' : 'plus-tard';
  };
  const r = { ...vide };
  if (u.tour.charge) r.charge = 'fait';
  else r.charge = selon('charges', Q.peutCharger(etat, u) && (ici !== ORDRE_PHASES.indexOf('charges') || Q.ciblesCharge(etat, u).length > 0));
  if (u.tour.bouge && !u.tour.charge) r.mouvement = 'fait';
  else if (!u.tour.charge) r.mouvement = selon('mouvement', Q.peutBouger(etat, u) && !Q.retenu(etat, u));
  if (u.tour.tire) r.tir = 'fait';
  else r.tir = selon('tir', Q.pourquoiPasDeTir(etat, u) === null || (ici < ORDRE_PHASES.indexOf('tir') && Boolean(Q.armeDeTir(etat, u)) && u.etat === 'debout' && !u.tour.charge));
  // Le corps à corps se joue seul en fin de tour : à venir s'il est au contact (ou vient de charger).
  r.corps = Q.auContact(etat, u) || u.tour.charge ? (ici <= ORDRE_PHASES.indexOf('corps-a-corps') ? (ici === ORDRE_PHASES.indexOf('corps-a-corps') ? 'maintenant' : 'plus-tard') : 'non') : 'non';
  if (u.capacites) {
    if (u.capaciteCeTour) r.capacite = 'fait';
    else if (utilisablesEnPhase(etat, u, etat.phase).length) r.capacite = 'maintenant';
    else if (ORDRE_PHASES.slice(ici + 1).some((ph) => utilisablesEnPhase(etat, u, ph).length)) r.capacite = 'plus-tard';
  }
  return r;
}
