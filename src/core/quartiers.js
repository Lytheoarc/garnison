// Les quartiers en ruine (12 décembre) : des rangées de bâtisses séparées par des rues décalées,
// pour casser les longues lignes de vue, une place avec ses étals, des étages où l'on monte par une
// échelle, des passerelles d'un toit à l'autre. Les réglages sont dans data/generation-cartes.json
// (élément « quartier ») ; les bandes où se déploient les camps restent dégagées en leur milieu.

import { versAxial, versDecale, voisins, cle } from './hex.js';
import { pas } from './carte.js';

/**
 * Bâtit un quartier sur la carte. `o` : { carte, regles, tirage, bandes, L, H, protegee(ligne),
 * occuper(colonne, ligne) }. `e` : rues [min, max], ilot { largeur, profondeur }, etage (hauteur d'un
 * plancher), poids (bâtisses), place { largeur, etals, fontaine }, encombrement, passerelles, gravats.
 */
export function batirQuartier(o, e) {
  const { carte, regles, tirage, bandes, L, H, protegee, occuper } = o;
  const idx = (c, l) => l * L + c;
  const dedans = (c, l) => c >= 0 && l >= 0 && c < L && l < H;
  const entre = (v) => (Array.isArray(v) ? tirage.entre(v[0], v[1]) : v);
  const hasard = (part) => tirage.nombre() < part;
  const etage = e.etage ?? 2;
  const libre = (c, l) => dedans(c, l) && ['sol', 'chemin'].includes(carte.types[idx(c, l)]) && carte.h[idx(c, l)] === 0;
  const poser = (c, l, type, h = 0) => {
    if (!dedans(c, l)) return;
    carte.types[idx(c, l)] = type;
    carte.h[idx(c, l)] = h;
  };
  const echelle = (c, l) => {
    const a = versAxial(c, l);
    carte.acces[cle(a.q, a.r)] = 'echelle';
  };
  const cotes = (c, l) => {
    const a = versAxial(c, l);
    return voisins(a.q, a.r).map((v) => versDecale(v.q, v.r)).filter((v) => dedans(v.colonne, v.ligne)).map((v) => [v.colonne, v.ligne]);
  };
  const tirer = (poids) => {
    const sac = Object.entries(poids);
    let x = tirage.nombre() * sac.reduce((s, [, n]) => s + n, 0);
    for (const [nom, n] of sac) if ((x -= n) < 0) return nom;
    return sac.at(-1)[0];
  };

  /** Les cases d'un lot, avec ce qu'il faut savoir de chacune : au bord, au coin. */
  const casesDuLot = ({ c0, c1, l0, l1 }) => {
    const res = [];
    for (let l = l0; l <= l1; l++) for (let c = c0; c <= c1; c++) if (dedans(c, l)) res.push({ c, l, bord: c === c0 || c === c1 || l === l0 || l === l1, coin: (c === c0 || c === c1) && (l === l0 || l === l1) });
    return res;
  };
  /** Les cases d'un bord qui donnent sur la rue (au sol et praticable). */
  const surRue = (lot, cases) => cases.filter((k) => k.bord && cotes(k.c, k.l).some(([c, l]) => (c < lot.c0 || c > lot.c1 || l < lot.l0 || l > lot.l1) && carte.h[idx(c, l)] === 0 && regles.cases[carte.types[idx(c, l)]].cout != null));

  const BATISSES = {
    // Une maison encore debout : on ne la traverse pas, on ne voit pas au travers.
    maison(lot) {
      for (const k of casesDuLot(lot)) poser(k.c, k.l, 'batiment');
    },
    // Quatre murs percés : on entre par les brèches, on se couvre derrière les pans bas.
    ruine(lot) {
      const cases = casesDuLot(lot);
      for (const k of cases) poser(k.c, k.l, k.bord ? (hasard(0.2) ? 'muret' : 'mur') : hasard(e.gravats ?? 0.4) ? 'ruine' : 'sol');
      const breches = surRue(lot, cases).filter((k) => !k.coin);
      for (let n = tirage.entre(2, 3); n > 0 && breches.length; n--) {
        const k = breches.splice(tirage.entre(0, breches.length - 1), 1)[0];
        poser(k.c, k.l, 'ruine');
      }
    },
    // Un étage ouvert : un plancher en hauteur, des parapets, un angle effondré qui sert d'escalier.
    etage(lot, haute = false) {
      const cases = casesDuLot(lot);
      for (const k of cases) poser(k.c, k.l, k.bord && !k.coin && hasard(e.parapets ?? 0.3) ? 'muret' : 'plancher', etage);
      const angle = tirage.choisir(cases.filter((k) => k.coin));
      poser(angle.c, angle.l, 'ruine', Math.min(1, etage - 1));
      for (const [c, l] of cotes(angle.c, angle.l)) if (carte.types[idx(c, l)] === 'muret' && carte.h[idx(c, l)] === etage) poser(c, l, 'plancher', etage);
      const acces = surRue(lot, cases).filter((k) => k !== angle);
      for (let n = acces.length > 12 ? 2 : 1; n > 0 && acces.length; n--) {
        const k = acces.splice(tirage.entre(0, acces.length - 1), 1)[0];
        poser(k.c, k.l, 'plancher', etage);
        echelle(k.c, k.l);
      }
      if (!haute) return;
      // Un second étage sur une partie du premier, avec son échelle à l'intérieur.
      const droite = hasard(0.5);
      const large = Math.max(2, Math.floor((lot.c1 - lot.c0 + 1) / 2));
      const dessus = cases.filter((k) => k !== angle && (droite ? k.c > lot.c1 - large : k.c < lot.c0 + large) && !carte.acces[cle(versAxial(k.c, k.l).q, versAxial(k.c, k.l).r)]);
      for (const k of dessus) poser(k.c, k.l, k.bord && hasard(0.35) ? 'muret' : 'plancher', 2 * etage);
      const montees = dessus.filter((k) => cotes(k.c, k.l).some(([c, l]) => carte.h[idx(c, l)] === etage));
      if (montees.length) {
        const k = tirage.choisir(montees);
        poser(k.c, k.l, 'plancher', 2 * etage);
        echelle(k.c, k.l);
      }
    },
    haute(lot) { BATISSES.etage(lot, true); },
    // Une maison écroulée : des gravats, des pans de mur, un tas où l'on grimpe.
    effondree(lot) {
      for (const k of casesDuLot(lot)) {
        const x = tirage.nombre();
        poser(k.c, k.l, x < 0.4 ? 'ruine' : x < 0.54 ? 'muret' : x < 0.68 && k.bord ? 'mur' : 'sol');
      }
      const c = Math.floor((lot.c0 + lot.c1) / 2);
      const l = Math.floor((lot.l0 + lot.l1) / 2);
      for (const [x, y] of [[c, l], ...cotes(c, l).slice(0, tirage.entre(1, 3))]) if (x >= lot.c0 && x <= lot.c1 && y >= lot.l0 && y <= lot.l1) poser(x, y, 'ruine', 1);
    },
    // Une cour close d'un muret, avec son arbre et ses caisses.
    cour(lot) {
      const cases = casesDuLot(lot);
      for (const k of cases) poser(k.c, k.l, k.bord && !hasard(0.25) ? 'muret' : 'sol');
      const dans = cases.filter((k) => !k.bord);
      for (const type of ['arbre', 'etal', 'arbre']) if (dans.length) {
        const k = dans.splice(tirage.entre(0, dans.length - 1), 1)[0];
        poser(k.c, k.l, type);
      }
    },
  };

  // Les bandes de terrain à bâtir : entre les camps, derrière eux, et sur leurs côtés.
  const milieu = Math.floor(L / 2);
  const degagement = Math.max(6, e.degagement ?? 8);
  const franges = [];
  for (let l = 0; l < H; l++) {
    // Une ligne déjà prise par le lieu (un canal, une falaise) reste comme elle est.
    const prise = Array.from({ length: L }, (_, c) => c).some((c) => !libre(c, l));
    const genre = protegee(l) ? 'camp' : prise ? 'pris' : 'plein';
    const derniere = franges.at(-1);
    if (derniere?.genre === genre) derniere.l1 = l;
    else franges.push({ genre, l0: l, l1: l });
  }
  // Tout le sol devient rue ; les bâtisses et les cours se posent par-dessus.
  for (let l = 0; l < H; l++) for (let c = 0; c < L; c++) if (libre(c, l)) poser(c, l, 'chemin');

  const lots = [];
  const rangee = (l0, l1, c0, c1) => {
    let c = c0 - tirage.entre(0, 2);
    while (c <= c1) {
      const large = entre(e.ilot?.largeur ?? [4, 6]);
      const lot = { c0: Math.max(c0, c), c1: Math.min(c1, c + large - 1), l0, l1 };
      // Un reste trop mince rejoint son voisin plutôt que de laisser un trou.
      if (lot.c1 - lot.c0 >= 2) lots.push(lot);
      c += large + entre(e.rues ?? [1, 2]);
    }
  };
  for (const f of franges) {
    const n = f.l1 - f.l0 + 1;
    if (f.genre === 'camp') {
      // De part et d'autre du camp, sans gêner le déploiement.
      for (const [a, b] of [[0, milieu - degagement - 1], [milieu + degagement + 1, L - 1]]) if (b - a >= 2 && n >= 3) rangee(f.l0, f.l0 + Math.min(n, 4) - 1, a, b);
      continue;
    }
    if (f.genre === 'pris' || n < 3) continue;
    const rue = entre(e.rues ?? [1, 2]);
    const voulue = entre(e.ilot?.profondeur ?? [4, 5]);
    let nombre = Math.max(1, Math.round((n + rue) / (voulue + rue)));
    const profondeurPour = (k) => Math.floor((n - (k - 1) * rue) / k);
    while (nombre > 1 && profondeurPour(nombre) < 3) nombre--;
    const profondeur = profondeurPour(nombre);
    let reste = n - nombre * profondeur - (nombre - 1) * rue;
    let l = f.l0;
    for (let i = 0; i < nombre; i++) {
      const plus = reste > 0 ? 1 : 0;
      reste -= plus;
      rangee(l, l + profondeur + plus - 1, 0, L - 1);
      l += profondeur + plus + rue;
    }
  }

  // La place : on dégage les lots qu'elle touche, entre les deux camps.
  let place = null;
  if (e.place) {
    const large = entre(e.place.largeur ?? [7, 10]);
    const pleines = franges.filter((f) => f.genre === 'plein' && f.l0 > 0 && f.l1 < H - 1);
    const f = pleines.length ? tirage.choisir(pleines) : null;
    if (f) {
      const c0 = Math.max(1, Math.min(L - large - 1, milieu - Math.floor(large / 2) + tirage.entre(-3, 3)));
      place = { c0, c1: c0 + large - 1, l0: f.l0, l1: f.l1 };
    }
  }
  const touche = (a, b) => a.c0 <= b.c1 && b.c0 <= a.c1 && a.l0 <= b.l1 && b.l0 <= a.l1;
  const batis = [];
  for (const lot of lots) {
    if (place && touche(lot, place)) {
      // Un lot à cheval sur la place se rogne ; s'il n'en reste presque rien, il disparaît.
      if (lot.c0 < place.c0) lot.c1 = Math.min(lot.c1, place.c0 - 1);
      else lot.c0 = Math.max(lot.c0, place.c1 + 1);
      if (lot.c1 - lot.c0 < 2) continue;
    }
    const genre = tirer(e.poids ?? { ruine: 3, etage: 3, effondree: 2, maison: 2, haute: 1, cour: 1 });
    BATISSES[genre](lot);
    batis.push({ ...lot, genre });
  }
  for (let l = 0; l < H; l++) for (let c = 0; c < L; c++) if (carte.h[idx(c, l)] > 0 || carte.types[idx(c, l)] !== 'chemin') occuper(c, l);

  if (place) {
    const centre = [Math.floor((place.c0 + place.c1) / 2), Math.floor((place.l0 + place.l1) / 2)];
    if (e.place.fontaine ?? true) poser(...centre, 'fontaine');
    for (let n = entre(e.place.etals ?? [4, 7]), essais = 0; n > 0 && essais < 60; essais++) {
      const c = tirage.entre(place.c0, place.c1);
      const l = tirage.entre(place.l0, place.l1);
      if (!libre(c, l) || cotes(c, l).some(([x, y]) => carte.types[idx(x, y)] === 'fontaine')) continue;
      poser(c, l, hasard(0.7) ? 'etal' : 'muret');
      n--;
    }
  }
  // Ce qui traîne dans les rues : caisses, gravats, pans de mur bas.
  for (let l = 0; l < H; l++) for (let c = 0; c < L; c++) if (libre(c, l) && !(protegee(l) && Math.abs(c - milieu) <= degagement) && hasard(e.encombrement ?? 0.12)) poser(c, l, tirage.choisir(['etal', 'ruine', 'ruine', 'muret']));

  // Des passerelles entre deux étages voisins, tant qu'on peut encore aller d'un camp à l'autre à pied.
  const bande = (b) => {
    const a = versAxial(milieu, b[0]);
    return [a, ...voisins(a.q, a.r)].find((k) => { const p = versDecale(k.q, k.r); return dedans(p.colonne, p.ligne) && regles.cases[carte.types[idx(p.colonne, p.ligne)]].cout != null; });
  };
  const camps = [bandes.joueurs, bandes.ennemis, bandes.ennemis2].filter(Boolean);
  for (const a of batis) {
    const b = batis.find((k) => k.l0 === a.l0 && k.c0 > a.c1 && k.c0 - a.c1 <= 3 && ['etage', 'haute'].includes(k.genre));
    if (!b || !['etage', 'haute'].includes(a.genre) || !hasard(e.passerelles ?? 0.5)) continue;
    const l = tirage.entre(a.l0 + 1, Math.max(a.l0 + 1, a.l1 - 1));
    if (carte.h[idx(a.c1, l)] !== etage || carte.h[idx(b.c0, l)] !== etage) continue;
    const avant = [];
    for (let c = a.c1 + 1; c < b.c0; c++) avant.push([c, l, carte.types[idx(c, l)]]);
    for (const [c] of avant) poser(c, l, 'pont', etage);
    for (const c of [a.c1, b.c0]) poser(c, l, 'plancher', etage);
    const depart = bande(camps[0]);
    if (camps.slice(1).some((k) => !aPied(carte, regles, depart, bande(k)))) for (const [c, ll, type] of avant) poser(c, ll, type);
  }
}

/** Peut-on aller d'une case à l'autre sans aucun test d'escalade ni de saut ? */
function aPied(carte, regles, depart, arrivee) {
  if (!depart || !arrivee) return true;
  const vus = new Set([cle(depart.q, depart.r)]);
  const file = [depart];
  while (file.length) {
    const c = file.shift();
    if (c.q === arrivee.q && c.r === arrivee.r) return true;
    for (const v of voisins(c.q, c.r)) {
      const p = pas(carte, regles, c, v);
      if (!p || p.test || vus.has(cle(v.q, v.r))) continue;
      vus.add(cle(v.q, v.r));
      file.push(v);
    }
  }
  return false;
}
