// Capacités des champions (étape 6 bis). Les définitions viennent de data/capacites.tsv et sont
// recopiées dans etat.regles.capacites. Ce module ne fait que lire l'état : disponibilité d'une
// capacité, cibles permises, cases touchées. La résolution vit dans combat.js.
//
// Une capacité sert dans une phase des joueurs (charges, mouvement, tir), pendant toute leur main
// (« joueurs »), au moment de son coup au corps à corps, ou agit toujours (passive). Elle a une
// recharge en rounds, ou ne sert qu'une fois par combat. Un champion en utilise une par tour au plus.

import { cle, distance, voisins, DIRECTIONS } from './hex.js';
import * as carte from './carte.js';
import * as Q from './requetes.js';
import { aEffet } from './effets.js';
import { lireRegles } from './donnees.js';

export const PHASES_CAPACITE = {
  joueurs: 'main des joueurs', charges: 'charges', mouvement: 'mouvement', tir: 'tir',
  'corps-a-corps': 'corps à corps', passive: 'passive',
};

/** Définitions prêtes pour le moteur : limite 'combat', nombre de rounds, ou null (passive). */
export function preparerCapacites(lignes) {
  const nombre = (v) => (v === '' || v == null ? 0 : Number(v));
  return Object.fromEntries(lignes.map((l) => [l.id, {
    id: l.id, archetype: l.archetype, nom: l.nom, icone: l.icone, depart: l.depart === 'oui',
    phase: l.phase, cible: l.cible, portee: nombre(l.portee),
    limite: l.limite === 'combat' ? 'combat' : (l.limite === '' || l.limite == null ? null : Number(l.limite)),
    duree: nombre(l.duree), valeur: nombre(l.valeur),
    codes: Object.fromEntries(lireRegles(l.codes).map(({ code, args }) => [code, args])),
    description: l.description,
  }]));
}

export const definition = (etat, id) => etat.regles.capacites?.[id] ?? null;

/** Capacités d'un archétype : celles du départ d'abord, puis les autres, dans l'ordre du tableau. */
export function capacitesDe(regles, archetype) {
  const liste = Object.values(regles.capacites ?? {}).filter((c) => c.archetype === archetype);
  return [...liste.filter((c) => c.depart), ...liste.filter((c) => !c.depart)];
}

/** Capacités d'un champion en début de combat : celles du départ débloquées, ou toutes. */
export function capacitesDeDepart(regles, archetype, toutes = false) {
  return capacitesDe(regles, archetype).map((c) => ({ id: c.id, debloquee: toutes || c.depart, pret: 0, utilisee: false }));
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
const memeCase = (a, b) => a.q === b.q && a.r === b.r;

/** Chemins du Pas de l'ombre : sans coup d'opportunité, à travers le contact des ennemis. */
export function cheminsDeLOmbre(etat, u) {
  const def = definition(etat, 'pas-de-l-ombre');
  return carte.chemins(Q.carteDe(etat), etat.regles, u, def.valeur, { bloquees: Q.occupees(etat, u.id), ...Q.optionsDeMarche(u) });
}

/** Place d'un allié qui revient (Dernier sacrement) : sa case, ou une case libre voisine. */
export function placePourRevenir(etat, a) {
  if (Q.caseLibre(etat, a.q, a.r)) return { q: a.q, r: a.r };
  return voisins(a.q, a.r).find((v) => Q.caseLibre(etat, v.q, v.r)) ?? null;
}

/** Options de tir d'une capacité, passées à Q.detailsTir. */
export function optionsDeTir(def) {
  switch (def.id) {
    case 'tir-vise': return { bonus: def.valeur, sansCouvert: 'sans-couvert' in def.codes, sansLongue: 'sans-longue' in def.codes };
    case 'volee': return { bonus: Number(def.codes.toucher?.[0] ?? 0), sansVue: true, sansPortee: true, tirs: 1 };
    case 'flechette-de-sommeil': case 'lacet': return { sansArme: true, porteeFixe: def.portee };
    default: return {};
  }
}

/** Ennemis touchés par une Volée centrée sur une case : présents et hors du corps à corps. */
export function ennemisDeVolee(etat, u, def, c) {
  return Q.presents(etat, Q.campAdverse(u.camp)).filter((e) => distance(e, c) <= def.valeur && !Q.auContact(etat, e));
}

/**
 * Cases touchées par une capacité visant la case c : la palissade (la case et ses voisines sur
 * l'anneau autour du sergent), le nuage, la zone de la volée, sinon la case seule.
 */
export function zone(etat, u, def, c) {
  if (def.id === 'mur-de-boucliers') {
    // Autour de la case visée, de part et d'autre sur l'anneau ; une case prise (rocher, allié)
    // est sautée et la palissade continue plus loin, jusqu'à `valeur` cases.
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
  if (def.id === 'fumigene' || def.id === 'volee') return autour(c, def.valeur, 0).filter((x) => surLaCarte(etat, x));
  return [{ q: c.q, r: c.r }];
}

// ---------- Cibles ----------

/**
 * Cibles permises d'une capacité :
 * { type: 'unites', ids } ; { type: 'cases', cases } ; { type: 'aucune', touches } (ids touchés, pour l'aperçu).
 */
export function cibles(etat, u, id) {
  const def = definition(etat, id);
  if (!def) return { type: 'aucune', touches: [] };
  const vue = Q.carteDe(etat);
  const adverses = Q.presents(etat, Q.campAdverse(u.camp));
  const allies = Q.presents(etat, u.camp);
  const voit = (c) => carte.voit(vue, etat.regles, u, c);
  const aPortee = (c) => distance(u, c) <= def.portee;
  const unites = (liste) => ({ type: 'unites', ids: liste.map((c) => c.id) });
  const cases = (liste) => ({ type: 'cases', cases: liste.map(({ q, r }) => ({ q, r })) });
  const aucune = (liste) => ({ type: 'aucune', touches: liste.map((c) => c.id) });
  const auContact = () => Q.ennemisAuContact(etat, u);
  const tirables = (filtre = () => true) => unites(adverses.filter((e) => filtre(e) && !Q.detailsTir(etat, u, e, optionsDeTir(def)).impossible));
  switch (def.id) {
    case 'riposte': return aucune([u]);
    case 'cri-de-meute': case 'benediction': case 'ralliement': return aucune(allies.filter(aPortee));
    case 'hurlement': return aucune(adverses.filter((e) => Q.actif(e) && aPortee(e)));
    case 'lumiere-aveuglante': return aucune(adverses.filter(aPortee));
    case 'lame-dansante': case 'frenesie': case 'chatiment': return aucune(auContact());
    case 'coup-au-coeur': return unites(auContact());
    case 'croc-en-jambe': case 'coup-de-bouclier': return unites(auContact().filter((e) => e.etat === 'debout'));
    case 'defi': return unites(adverses.filter((e) => e.etat === 'debout' && aPortee(e) && voit(e)));
    case 'garde': return unites(allies.filter((a) => a.id !== u.id && aPortee(a)));
    case 'imposition-des-mains':
      return unites(allies.filter((a) => a.id !== u.id && (a.etat === 'a-terre' || a.etat === 'sonne') && aPortee(a)));
    case 'dernier-sacrement':
      return unites(Q.duCamp(etat, u.camp).filter((a) => a.etat === 'hors-de-combat' && aPortee(a) && placePourRevenir(etat, a)));
    case 'tir-vise': case 'fleche-sifflante': case 'fleches-dentelees': return tirables();
    case 'flechette-de-sommeil': return tirables((e) => e.etat !== 'sonne');
    case 'lacet': return tirables((e) => !aEffet(e, 'entrave'));
    case 'saut-du-loup':
      return unites(Q.ciblesCharge(etat, u, { bonus: def.valeur, sauteur: true }).map((o) => Q.combattant(etat, o.cible)));
    case 'charge-ecrasante': return unites(Q.ciblesCharge(etat, u).map((o) => Q.combattant(etat, o.cible)));
    case 'pas-de-l-ombre': return cases([...cheminsDeLOmbre(etat, u).values()].filter((n) => n.cout > 0));
    case 'grappin': {
      const contact = Q.casesAuContact(etat, Q.campAdverse(u.camp));
      return cases(autour(u, def.portee).filter((c) => Q.caseLibre(etat, c.q, c.r) && !contact.has(cle(c.q, c.r)) && voit(c)));
    }
    case 'mur-de-boucliers': case 'chien-de-chasse':
      return cases(autour(u, def.portee).filter((c) => Q.caseLibre(etat, c.q, c.r)));
    case 'piege-a-loup':
      return cases(autour(u, def.portee).filter((c) => Q.caseLibre(etat, c.q, c.r) && !Q.piegeSur(etat, c.q, c.r)));
    case 'fumigene': return cases(autour(u, def.portee, 0).filter((c) => surLaCarte(etat, c) && (memeCase(c, u) || voit(c))));
    case 'volee': {
      const portee = Q.porteeDeTir(etat, u);
      const vues = new Map();
      for (const e of adverses.filter((x) => !Q.auContact(etat, x))) {
        for (const c of autour(e, def.valeur, 0)) {
          const k = cle(c.q, c.r);
          if (vues.has(k) || !surLaCarte(etat, c) || distance(u, c) > portee || distance(u, c) < 1) continue;
          if (voit(c)) vues.set(k, c);
        }
      }
      return cases([...vues.values()]);
    }
    default: return aucune([]);
  }
}

/** La cible donnée par une action est-elle permise ? Rend null, ou la raison du refus. */
export function controlerCible(etat, u, def, action) {
  const c = cibles(etat, u, def.id);
  if (c.type === 'unites' && !c.ids.includes(action.cible)) return 'cible impossible';
  if (c.type === 'cases' && !c.cases.some((x) => x.q === action.q && x.r === action.r)) return 'case impossible';
  return null;
}

function aucuneCible(etat, u, def) {
  const c = cibles(etat, u, def.id);
  if (c.type === 'unites') return c.ids.length === 0;
  if (c.type === 'cases') return c.cases.length === 0;
  // Sans cible : il faut quelqu'un à toucher, sauf pour les bonus du groupe.
  if (['hurlement', 'lumiere-aveuglante', 'lame-dansante', 'frenesie', 'chatiment'].includes(def.id)) return c.touches.length === 0;
  return false;
}

// ---------- Disponibilité ----------

/** Conditions propres à certaines capacités : pouvoir bouger, charger ou tirer. */
function condition(etat, u, def) {
  switch (def.id) {
    case 'pas-de-l-ombre': case 'grappin': return Q.pourquoiImmobile(etat, u);
    case 'saut-du-loup': case 'charge-ecrasante': return Q.pourquoiPasDeCharge(etat, u);
    case 'tir-vise': case 'fleche-sifflante': case 'volee': case 'fleches-dentelees': return Q.pourquoiPasDeTir(etat, u);
    case 'flechette-de-sommeil': case 'lacet': return Q.pourquoiPasDeTir(etat, u, { sansArme: true });
    default: return null;
  }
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
  if (!c.debloquee) return { ok: false, raison: 'se débloque avec la progression', verrouillee: true };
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
  if (u.capaciteCeTour) return { ok: false, raison: 'une capacité par tour', attendre: true };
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
