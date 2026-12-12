// Objectifs de mission (fin de la V1, 9 décembre). Le type de mission donne l'objectif principal :
// récupération (des caisses à ramener dans sa zone de départ ; un porteur perd du mouvement), pillage (des
// coffres à piller dans le camp ennemi ; butin doublé si tout est pillé assez tôt), chasse (la bête
// marquée ; blessée, elle fuit vers le bord le plus proche) et défense (tenir jusqu'au dernier round,
// l'ennemi arrivant par deux bords). La case de l'objectif secondaire se suit ici aussi. Le moteur
// de combat l'appelle après chaque action ; rend une issue quand un objectif termine le combat.

import { distance, versDecale } from './hex.js';
import * as Q from './requetes.js';

const debout = (s) => s.combattants.filter((u) => u.camp === 'joueurs' && u.role !== 'invocation' && Q.surCarte(u) && u.etat === 'debout');

/** Le mouvement d'un porteur : sa caisse lui coûte des mètres, rendus quand il la pose. */
function changerMV(u, delta) {
  u.profil.MV = Math.max(1, u.profil.MV + delta);
  if (u.base) u.base.MV = Math.max(1, u.base.MV + delta);
}

const dansSaZone = (s, u) => {
  const l = versDecale(u.q, u.r).ligne;
  return s.zoneDepart && l >= s.zoneDepart[0] && l <= s.zoneDepart[1];
};

function caisses(s, ev, but) {
  for (const k of s.objets.filter((x) => x.etat === 'porte')) {
    const u = Q.combattant(s, k.porteur);
    if (!u || !Q.surCarte(u) || u.etat !== 'debout') {
      // Le porteur tombe ou fuit : la caisse reste là où il était.
      k.etat = 'au-sol';
      k.porteur = null;
      if (u) {
        u.porte = null;
        changerMV(u, but.malusMV);
      }
      ev.push({ type: 'caisse-lachee', id: k.id, nom: u?.nom });
    } else if (dansSaZone(s, u)) {
      k.etat = 'rentre';
      k.porteur = null;
      u.porte = null;
      changerMV(u, but.malusMV);
      ev.push({ type: 'caisse-rentree', id: k.id, nom: u.nom });
    } else {
      k.q = u.q;
      k.r = u.r;
    }
  }
  for (const k of s.objets.filter((x) => x.etat === 'au-sol')) {
    const u = debout(s).find((a) => !a.porte && distance(a, k) <= 1);
    if (!u) continue;
    k.etat = 'porte';
    k.porteur = u.id;
    u.porte = k.id;
    changerMV(u, -(but.malusMV));
    ev.push({ type: 'caisse-prise', id: k.id, nom: u.nom, malus: but.malusMV });
  }
  return s.objets.length && s.objets.every((k) => k.etat === 'rentre') ? { vainqueur: 'joueurs', raison: 'caisses-rentrees' } : null;
}

function coffres(s, ev, but) {
  for (const k of s.objets.filter((x) => x.etat === 'ferme')) {
    const u = debout(s).find((a) => distance(a, k) <= 1);
    if (!u) continue;
    k.etat = 'pille';
    k.par = u.id;
    s.butin = (s.butin ?? 0) + (but.ecusParCoffre ?? 0);
    ev.push({ type: 'coffre-pille', id: k.id, nom: u.nom, ecus: but.ecusParCoffre ?? 0 });
  }
  if (!s.objets.length || !s.objets.every((k) => k.etat === 'pille')) return null;
  if (s.round <= (but.roundsPourDoubler ?? 0) && !s.pillageDouble) {
    s.pillageDouble = true;
    s.butin += (but.ecusParCoffre ?? 0) * s.objets.length;
    ev.push({ type: 'pillage-double' });
  }
  return { vainqueur: 'joueurs', raison: 'camp-pille' };
}

function proie(s, ev) {
  const p = s.combattants.find((u) => u.proie);
  if (!p) return null;
  if (p.etat === 'hors-de-combat') return { vainqueur: 'joueurs', raison: 'proie-abattue' };
  if (p.etat === 'enfui') return { vainqueur: 'ennemis', raison: 'proie-enfuie' };
  // Blessée, la bête fuit vers le bord le plus proche, sans se reprendre.
  if (Q.surCarte(p) && p.etat === 'debout' && !p.fuite && p.pv < (p.base?.PV ?? p.profil.PV)) {
    p.fuite = true;
    ev.push({ type: 'proie-fuit', id: p.id, nom: p.nom });
  }
  return null;
}

/** Une traque finit avec le monstre. */
function monstre(s) {
  const m = s.combattants.find((u) => u.monstre);
  return m && !Q.surCarte(m) ? { vainqueur: 'joueurs', raison: 'monstre-abattu' } : null;
}

/** Un personnage debout au contact d'un tas de matériaux le charge pour la ville. */
function charger(s, ev) {
  for (const k of (s.tas ?? []).filter((x) => x.etat === 'au-sol')) {
    const u = debout(s).find((a) => distance(a, k) <= 1);
    if (!u) continue;
    k.etat = 'pris';
    ev.push({ type: 'tas-charge', id: k.id, nom: u.nom, ressource: k.ressource, n: k.n });
  }
}

/** Les matériaux chargés pendant le combat et ramenés en ville : { B, P, F }, une part seulement en cas de défaite. */
export function materiauxRamenes(s, victoire) {
  const r = {};
  for (const k of (s.tas ?? []).filter((x) => x.etat === 'pris')) r[k.ressource] = (r[k.ressource] ?? 0) + k.n;
  if (!victoire) for (const k of Object.keys(r)) r[k] = Math.round((r[k] * (s.mission.partEnDefaite ?? 0)) / 10) * 10;
  return r;
}

/** Suit les objectifs après une action : rend une issue si l'un d'eux termine le combat, sinon null. */
export function suivreObjectifs(s, ev) {
  const o = s.objectif;
  if (o && !o.atteint) {
    const qui = debout(s).find((u) => distance(u, o) <= 1);
    if (qui) {
      s.objectif = { ...o, atteint: true, par: qui.id };
      ev.push({ type: 'objectif-atteint', nom: o.nom, par: qui.nom });
    }
  }
  charger(s, ev);
  const but = s.but;
  if (!but || s.issue) return null;
  if (but.type === 'caisses') return caisses(s, ev, but);
  if (but.type === 'coffres') return coffres(s, ev, but);
  if (but.type === 'proie') return proie(s, ev);
  if (but.type === 'monstre') return monstre(s);
  return null;
}

/** Au dernier round : en défense, le lieu est tenu tant qu'un allié est debout. */
export function issueObjectifAuDernierRound(s) {
  if (s.but?.type === 'monstre') return { vainqueur: 'ennemis', raison: 'monstre-parti' };
  if (s.but?.type !== 'tenir') return null;
  return Q.presents(s, 'joueurs').filter(Q.compte).length ? { vainqueur: 'joueurs', raison: 'lieu-tenu' } : null;
}

/**
 * La part de la récompense en ressources gagnée : toutes en cas de victoire, la part des caisses
 * rentrées ou des coffres pillés sinon (et double si le camp a été pillé assez tôt).
 */
export function partDeRecompense(s, victoire) {
  const but = s.but;
  let part = victoire ? 1 : 0;
  if ((but?.type === 'caisses' || but?.type === 'coffres') && s.objets?.length && !victoire) {
    const faits = s.objets.filter((k) => k.etat === 'rentre' || k.etat === 'pille').length;
    part = faits / s.objets.length;
  }
  // Un monstre qu'on n'a pas fini : les parties brisées se vendent quand même.
  const monstre = but?.type === 'monstre' && !victoire && s.combattants.find((u) => u.monstre);
  if (monstre) part = (0.6 * monstre.monstre.brisees) / monstre.monstre.seuils.length;
  return part * (s.pillageDouble ? 2 : 1);
}
