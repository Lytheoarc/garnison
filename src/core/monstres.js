// Monstres des traques (12 décembre) : une créature énorme, qui annonce ses coups au sol un tour à
// l'avance (etat.terrain.menaces : les cases menacées), puis frappe tout ce qui s'y trouve encore. Elle
// se brise partie par partie à mesure que ses points de vie tombent. Les quatorze créatures, leurs
// coups et leurs parties sont dans data/monstres.json ; leur profil dans data/ennemis.tsv. Le moteur de
// combat appelle ces fonctions : au début du tour ennemi (les coups annoncés tombent, les plaies se
// referment), à la fin de son tour (elle annonce le suivant) et après chaque action (parties brisées).

import { cle, distance, ligne, toutesLesCases, voisins } from './hex.js';
import * as carte from './carte.js';
import * as Q from './requetes.js';
import { atout, aAtout, atoutsDesCodes } from './atouts.js';
import { aEffet, recalculerProfil } from './effets.js';
import { lireListe } from './donnees.js';
import { toucheDirecte } from './combat.js';
import { poserEffet, renverser, pousserLeLong } from './combat-capacites.js';

// ---------- Préparation ----------

/** La bande d'un identifiant : une bande de bandes.json, ou un monstre et son escorte. */
export function bandeDe(d, id) {
  if (d.bandes[id]) return d.bandes[id];
  const m = d.monstres.liste[id];
  if (!m) return null;
  return {
    nom: d.ennemis.find((e) => e.id === id).nom, faction: 'Monstres', monstre: id, chef: id, maxFigurines: 12,
    // Les siens ne fuient pas tant qu'il tient debout : la traque finit avec lui.
    deroute: 101, types: m.escorte.map((e) => ({ role: 'troupe', min: 0, ...e })),
  };
}

/** Le monstre d'une traque : de ce palier, chez lui de préférence, pas déjà abattu tant qu'il en reste. */
export function monstrePour(t, d, c, lieu, palier) {
  const tous = Object.entries(d.monstres.liste).filter(([, m]) => m.paliers.includes(palier));
  const attendus = (c.offres ?? []).map((o) => o.ennemis.bande);
  const vaincus = (c.trophees ?? []).map((k) => k.monstre);
  const neufs = tous.filter(([id]) => !attendus.includes(id) && !vaincus.includes(id));
  return t.choisir((neufs.length ? neufs : tous).flatMap(([id, m]) => Array(m.lieux.includes(lieu.type) ? 4 : 1).fill(id)));
}

/** Le budget d'une traque : le monstre vaut son prix, l'escorte une part du reste. */
export const budgetDEscorte = (d, id, budget) => d.ennemis.find((e) => e.id === id).menace + Math.round(budget * d.monstres.partEscorte);

/** Le profil d'un monstre pour un budget : ses points de vie suivent la force du groupe et la quête. */
export function profilDuMonstre(d, ligneEnnemi, profil, budget, renfort, palier) {
  const cfg = d.monstres;
  const p = { ...profil };
  for (const c of cfg.renfort) p[c] += renfort[c] ?? 0;
  p.PV = Math.max(2, Math.round(ligneEnnemi.PV * (cfg.parPalier[palier]?.pv ?? 1) * (budget / cfg.budgetDeReference) ** cfg.puissancePV));
  return p;
}

/** Ce qu'un monstre porte en combat : ses coups prêts, ses seuils de rupture. */
export const etatDuMonstre = (d, id, pv, palier) => ({
  id, pvMax: pv, force: d.monstres.parPalier[palier]?.force ?? 0, brisees: 0, perdus: [], prets: {},
  seuils: d.monstres.liste[id].parties.map((p) => Math.max(1, Math.floor(pv * p.a))),
});

/** Les monstres et leurs suivants, rangés dans les règles du combat (les renforts s'appellent en route). */
export const reglesDesMonstres = (d) => ({
  ...d.monstres,
  appelables: Object.fromEntries(d.ennemis.filter((e) => e.faction === 'Monstres' && !d.monstres.liste[e.id]).map((e) => [e.id, {
    nom: e.nom, comportement: 'bete', profil: { MV: e.MV, MEL: e.MEL, TIR: e.TIR, FOR: e.FOR, ROB: e.ROB, PV: e.PV, INI: e.INI, ATT: e.ATT, SF: e.SF },
    equipement: lireListe(e.equipement), atouts: atoutsDesCodes(e.codes).atouts,
  }])),
});

// ---------- Lecture ----------

/** Ce qu'un monstre peut craindre (ennemis.tsv, craint) : un objet porté le donne (objets.tsv, codes). */
export const CRAINTES = ['feu', 'sacre', 'ail'];

const ficheDe = (s, u) => s.regles.monstres?.liste[u.monstre?.id] ?? null;
const monstresDe = (s) => s.combattants.filter((u) => u.monstre && Q.surCarte(u));
/** Un coup d'un monstre, par son id. */
export const coupDe = (s, u, id) => ficheDe(s, u)?.coups.find((c) => c.id === id) ?? null;
/** Les parties d'un monstre : [{ nom, seuil, brisee }]. */
export const partiesDe = (s, u) => (ficheDe(s, u)?.parties ?? []).map((p, i) => ({ nom: p.nom, seuil: u.monstre.seuils[i], brisee: i < u.monstre.brisees }));

// ---------- Les cases d'un coup ----------

const point = (c) => ({ x: Math.sqrt(3) * (c.q + c.r / 2), y: 1.5 * c.r });
const angle = (a, b) => { const p = point(a); const q = point(b); return Math.atan2(q.y - p.y, q.x - p.x); };
const ecartDAngle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const DEMI_CONE = 0.56; // 32° de chaque côté

/** Les cases que ce coup frapperait s'il visait `vers`. */
function zone(s, u, coup, vers) {
  const vue = Q.carteDe(s);
  const ici = (c) => c.q === u.q && c.r === u.r;
  const haut = carte.hauteurCase(vue, u.q, u.r);
  const trop = (c) => coup.sol && carte.hauteurCase(vue, c.q, c.r) >= haut + 2;
  const pleine = (c) => s.regles.cases[carte.typeCase(vue, c.q, c.r)]?.cout == null;
  const garder = (c) => !ici(c) && !pleine(c) && !trop(c);
  const voit = (c) => carte.voit(vue, s.regles, u, c);
  if (coup.forme === 'cercle') return toutesLesCases(vue).filter((c) => distance(c, u) <= coup.rayon && garder(c));
  if (coup.forme === 'cible' || coup.forme === 'bond') return toutesLesCases(vue).filter((c) => distance(c, vers) <= coup.rayon && garder(c));
  if (coup.forme === 'cone') {
    const axe = angle(u, vers);
    return toutesLesCases(vue).filter((c) => distance(c, u) <= coup.portee && garder(c) && ecartDAngle(angle(u, c), axe) <= DEMI_CONE && voit(c));
  }
  // Une ligne : tout droit par-dessus la cible, jusqu'à sa portée ou au premier mur.
  const d = Math.max(1, distance(u, vers));
  const k = Math.ceil(coup.portee / d);
  const cases = [];
  for (const c of ligne(u, { q: u.q + (vers.q - u.q) * k, r: u.r + (vers.r - u.r) * k }).slice(1, coup.portee + 1)) {
    if (!carte.typeCase(vue, c.q, c.r) || pleine(c) || trop(c)) break;
    cases.push({ q: c.q, r: c.r });
  }
  return cases;
}

/** Les cases d'où sortiront les renforts d'un appel : libres, autour de lui. */
function casesDAppel(x, u, coup) {
  const { s, t } = x;
  const deja = s.combattants.filter((v) => v.camp === u.camp && v.archetype === coup.appelle && Q.surCarte(v)).length;
  const n = Math.min(t.lancer(coup.nombre), coup.maximum - deja);
  const libres = toutesLesCases(Q.carteDe(s)).filter((c) => distance(c, u) <= coup.rayon && distance(c, u) > 1 && Q.caseLibre(s, c.q, c.r) && carte.hauteurCase(Q.carteDe(s), c.q, c.r) === 0
    && s.regles.cases[carte.typeCase(Q.carteDe(s), c.q, c.r)]?.cout != null);
  const cases = [];
  while (cases.length < n && libres.length) cases.push(libres.splice(t.entre(0, libres.length - 1), 1)[0]);
  return cases.map((c) => ({ q: c.q, r: c.r }));
}

// ---------- Annoncer, frapper ----------

const presentsDans = (s, cases, sauf) => {
  const cles = new Set(cases.map((c) => cle(c.q, c.r)));
  return s.combattants.filter((v) => v !== sauf && Q.surCarte(v) && cles.has(cle(v.q, v.r)));
};

/** À la fin de son tour, un monstre choisit le coup qui toucherait le plus de monde et l'annonce. */
export function annoncerCoup(x, u) {
  const { s, t, ev } = x;
  if (!u?.monstre || !Q.actif(u) || aEffet(u, 'entrave')) return;
  const cibles = Q.presents(s, Q.campAdverse(u.camp));
  const vue = Q.carteDe(s);
  let meilleur = null;
  for (const coup of ficheDe(s, u).coups) {
    if (u.monstre.perdus.includes(coup.id) || (u.monstre.prets[coup.id] ?? 0) > s.round) continue;
    if (coup.forme === 'appel') {
      const cases = casesDAppel(x, u, coup);
      const note = cases.length * 0.8;
      if (cases.length && (!meilleur || note > meilleur.note)) meilleur = { coup, cases, note, centre: null };
      continue;
    }
    for (const c of cibles) {
      if (coup.portee && distance(c, u) > coup.portee) continue;
      if (coup.forme === 'cible' && !carte.voit(vue, s.regles, u, c)) continue;
      const cases = zone(s, u, coup, c);
      const touches = presentsDans(s, cases, u);
      const note = touches.filter((v) => v.camp !== u.camp && !v.leurre).length - 0.5 * touches.filter((v) => v.camp === u.camp).length + t.entre(0, 50) / 100;
      if (touches.some((v) => v.camp !== u.camp) && (!meilleur || note > meilleur.note)) meilleur = { coup, cases, note, centre: { q: c.q, r: c.r } };
      if (coup.forme === 'cercle') break;
    }
  }
  if (!meilleur) return;
  const { coup, cases, centre } = meilleur;
  u.monstre.prets[coup.id] = s.round + coup.chaque;
  s.terrain = { ...s.terrain, menaces: [...(s.terrain.menaces ?? []).filter((m) => m.par !== u.id), { par: u.id, coup: coup.id, cases, centre }] };
  ev.push({ type: 'menace', id: u.id, coup: coup.id, nom: coup.nom, signe: coup.signe, cases });
}

const oter = (s, m) => { s.terrain = { ...s.terrain, menaces: s.terrain.menaces.filter((k) => k !== m) }; };

/** La case libre où retombe un bond : au plus près du centre de la zone. */
function chuteDuBond(s, u, m) {
  return m.cases.filter((c) => Q.caseLibre(s, c.q, c.r, u.id)).sort((a, b) => distance(a, m.centre) - distance(b, m.centre))[0] ?? null;
}

/** Les cases en s'éloignant de lui, d'un pas à chaque fois : pour repousser. */
function enArriere(u, cible, metres) {
  const cases = [];
  let ici = cible;
  for (let i = 0; i < metres; i++) {
    ici = voisins(ici.q, ici.r).reduce((m, v) => (distance(v, u) > distance(m, u) || (distance(v, u) === distance(m, u) && ecartDAngle(angle(u, v), angle(u, cible)) < ecartDAngle(angle(u, m), angle(u, cible))) ? v : m), ici);
    cases.push(ici);
  }
  return cases;
}

/** Au début de son tour, le coup annoncé tombe sur tous ceux qui sont encore dans les cases. */
export function frapperAnnonce(x, u) {
  const { s, ev } = x;
  const m = (s.terrain.menaces ?? []).find((k) => k.par === u?.id);
  if (!m) return;
  oter(s, m);
  const coup = coupDe(s, u, m.coup);
  if (!coup || !Q.actif(u)) return;
  x.auteur = u.id;
  if (coup.forme === 'appel') {
    faireVenir(x, u, coup, m);
    return;
  }
  const touches = presentsDans(s, m.cases, u);
  ev.push({ type: 'coup-monstre', id: u.id, coup: coup.id, nom: coup.nom, forme: coup.forme, cases: m.cases, centre: m.centre, touches: touches.map((v) => v.id) });
  for (const v of touches) {
    if (!Q.surCarte(v)) continue;
    if (v.leurre) { v.etat = 'hors-de-combat'; continue; }
    if (coup.force) toucheDirecte(x, v, coup.force + (u.monstre.force ?? 0), { sansArmure: Boolean(coup.sansArmure), source: coup.id });
    if (!Q.surCarte(v)) continue;
    const fin = { camp: 'ennemis', round: s.round + 1 };
    if (coup.entrave && !aAtout(v, 'colosse')) poserEffet(x, v, { type: 'entrave', source: coup.id, par: u.id, fin });
    if (coup.malus) poserEffet(x, v, { type: 'malus-toucher', source: coup.id, par: u.id, valeur: coup.malus, fin });
    if (coup.repousse) pousserLeLong(x, u, v, enArriere(u, v, coup.repousse), coup.repousse, 'repousse');
    if (coup.renverse && Q.surCarte(v)) renverser(x, u, v, coup.renverse, coup.id);
  }
  // Il bondit sur la zone, ou court au bout de la ligne.
  if (coup.forme === 'bond') {
    const c = chuteDuBond(s, u, m);
    if (c) deplacer(x, u, [c]);
  } else if (coup.avance) {
    const route = [];
    for (const c of m.cases) {
      if (!Q.caseLibre(s, c.q, c.r, u.id) || carte.hauteurCase(Q.carteDe(s), c.q, c.r) !== carte.hauteurCase(Q.carteDe(s), u.q, u.r)) break;
      route.push(c);
    }
    if (route.length) deplacer(x, u, route);
  }
}

function deplacer(x, u, cases) {
  const depart = { q: u.q, r: u.r };
  const fin = cases.at(-1);
  u.q = fin.q;
  u.r = fin.r;
  x.ev.push({ type: 'deplacement', id: u.id, chemin: [depart, ...cases.map((c) => ({ q: c.q, r: c.r }))], metres: distance(depart, fin), mode: 'bond' });
}

/** Les renforts sortent des cases marquées, sauf de celles où quelqu'un se tient. */
function faireVenir(x, u, coup, m) {
  const { s, ev } = x;
  const modele = s.regles.monstres.appelables[coup.appelle];
  const libres = m.cases.filter((c) => Q.caseLibre(s, c.q, c.r));
  ev.push({ type: 'coup-monstre', id: u.id, coup: coup.id, nom: coup.nom, forme: 'appel', cases: m.cases, touches: [], bouches: m.cases.length - libres.length });
  for (const c of libres) {
    s.appels = (s.appels ?? 0) + 1;
    const profil = { ...modele.profil };
    s.combattants.push({
      nom: `${modele.nom} ${s.appels + 20}`, surnom: '', archetype: coup.appelle, metier: 'Monstres', profil, base: { ...profil }, bonus: null, equipement: [...modele.equipement],
      id: `a${s.appels}`, camp: u.camp, joueur: null, comportement: modele.comportement, rang: 'troupe', role: 'invocation', champion: u.id, atouts: { ...modele.atouts },
      pv: profil.PV, etat: 'debout', fuite: false, parades: 0, effets: [], capaciteCeTour: false, q: c.q, r: c.r,
      tour: { bouge: false, couru: false, charge: false, tire: false, demi: false, releve: false, engage: false, inactif: false, desengage: false, grappin: false, arrive: true },
    });
    ev.push({ type: 'invocation', id: `a${s.appels}`, par: u.id, q: c.q, r: c.r });
  }
}

// ---------- Plaies et parties ----------

/** Au début de son tour, ses plaies se referment ; une partie brisée, elle, ne repousse pas. */
export function refermerPlaies(x, u) {
  const n = atout(u, 'regenere');
  if (!n || !Q.surCarte(u)) return;
  const plafond = u.monstre?.brisees ? u.monstre.seuils[u.monstre.brisees - 1] : u.profil.PV;
  if (u.pv >= plafond) return;
  u.pv = Math.min(plafond, u.pv + n);
  x.ev.push({ type: 'soin', id: u.id, pv: u.pv, source: 'regenere' });
}

/** La Strige boit : elle regagne un PV perdu quand elle blesse. */
export function boire(x, u) {
  const n = atout(u, 'sangsue');
  const plafond = u?.monstre?.brisees ? u.monstre.seuils[u.monstre.brisees - 1] : u?.profil.PV;
  if (!n || u.pv >= plafond) return;
  u.pv = Math.min(plafond, u.pv + n);
  x.ev.push({ type: 'soin', id: u.id, pv: u.pv, source: 'sangsue' });
}

/** Après chaque action : les parties qui viennent de se briser, les coups annoncés qui n'auront pas lieu. */
export function suivreMonstres(x) {
  const { s, ev } = x;
  for (const u of monstresDe(s)) {
    const fiche = ficheDe(s, u);
    while (fiche && u.monstre.brisees < fiche.parties.length && u.pv <= u.monstre.seuils[u.monstre.brisees]) {
      const p = fiche.parties[u.monstre.brisees];
      u.monstre.brisees += 1;
      u.base ??= { ...u.profil };
      for (const [k, v] of Object.entries(p.mods ?? {})) u.base[k] = Math.max(1, u.base[k] + v);
      recalculerProfil(u, s.regles);
      if (p.atout) delete u.atouts[p.atout];
      if (p.coup) u.monstre.perdus.push(p.coup);
      const ecus = s.regles.monstres.ecusParPartie;
      s.butin += ecus;
      ev.push({ type: 'partie-brisee', id: u.id, partie: p.nom, texte: p.texte, ecus, ...(p.coup ? { coup: coupDe(s, u, p.coup)?.nom } : {}) });
    }
  }
  for (const m of s.terrain?.menaces ?? []) {
    const u = Q.combattant(s, m.par);
    const raison = !u || !Q.surCarte(u) ? 'tombe' : aEffet(u, 'entrave') ? 'entrave' : u.monstre.perdus.includes(m.coup) ? 'brise' : null;
    if (!raison) continue;
    oter(s, m);
    if (raison !== 'tombe') ev.push({ type: 'menace-levee', id: u.id, nom: coupDe(s, u, m.coup)?.nom, raison });
  }
}
