// Les quartiers en ruine (12 décembre) : des rangées de bâtisses séparées par des rues décalées,
// pour casser les longues lignes de vue, une place avec ses étals, des étages où l'on monte par une
// échelle, des passerelles d'un toit à l'autre. Les réglages sont dans data/generation-cartes.json
// (élément « quartier ») ; les bandes où se déploient les camps restent dégagées en leur milieu.

import { versAxial, versDecale, voisins, cle } from './hex.js';
import { pas } from './carte.js';
import { batisses, convient } from './batisses.js';

/**
 * Bâtit un quartier sur la carte. `o` : { carte, regles, tirage, bandes, L, H, protegee(ligne),
 * occuper(colonne, ligne) }. `e` : rues [min, max], ilot { largeur, profondeur }, etage (hauteur d'un
 * plancher), poids (bâtisses, voir batisses.js), reperes (bâtisses posées d'office près du milieu),
 * place { largeur, etals, fontaine }, encombrement, passerelles, gravats. Laisse le plan dans carte.batis.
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

  const BATISSES = batisses({
    poser, cotes, casesDuLot, surRue, hasard, tirage, e, etage, echelle,
    hauteur: (c, l) => carte.h[idx(c, l)], type: (c, l) => carte.types[idx(c, l)],
    aEchelle: (c, l) => { const a = versAxial(c, l); return carte.acces[cle(a.q, a.r)] === 'echelle'; },
  });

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
  const terrains = [];
  for (const lot of lots) {
    if (place && touche(lot, place)) {
      // Un lot à cheval sur la place se rogne ; s'il n'en reste presque rien, il disparaît.
      if (lot.c0 < place.c0) lot.c1 = Math.min(lot.c1, place.c0 - 1);
      else lot.c0 = Math.max(lot.c0, place.c1 + 1);
      if (lot.c1 - lot.c0 < 2) continue;
    }
    terrains.push(lot);
  }
  // Les repères du quartier, une bâtisse qu'on voit de loin : un grand lot près du milieu, puis les autres.
  const distance = (k) => Math.abs((k.c0 + k.c1) / 2 - milieu) + Math.abs((k.l0 + k.l1) / 2 - H / 2);
  const genres = new Map();
  for (const choix of e.reperes ?? []) {
    const genre = tirage.choisir([choix].flat());
    const possibles = terrains.filter((k) => !genres.has(k) && convient(genre, k) === genre).sort((a, b) => distance(a) - distance(b)).slice(0, 4);
    if (possibles.length) genres.set(tirage.choisir(possibles), genre);
  }
  const batis = [];
  let precedent = null;
  for (const lot of terrains) {
    // Deux fois la même bâtisse côte à côte, c'est rare : on retire une fois.
    let genre = genres.get(lot) ?? convient(tirer(e.poids ?? { ruine: 3, etage: 3, effondree: 2, maison: 2, haute: 1, cour: 1 }), lot);
    if (!genres.has(lot) && genre === precedent) genre = convient(tirer(e.poids), lot);
    precedent = genre;
    BATISSES[genre](lot);
    batis.push({ ...lot, genre });
  }
  // Le plan reste sur la carte : le dessin y lit de quelle bâtisse est chaque case.
  carte.batis = batis.map(({ c0, c1, l0, l1, genre }) => ({ c0, c1, l0, l1, genre }));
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
  // D'un toit à son voisin de même hauteur, par-dessus une rue de 3 m au plus, en largeur ou en profondeur.
  const marchable = (c, l) => dedans(c, l) && carte.h[idx(c, l)] >= 2 && regles.cases[carte.types[idx(c, l)]].cout != null;
  const jeter = (cases, bouts) => {
    const avant = cases.map(([c, l]) => [c, l, carte.types[idx(c, l)], carte.h[idx(c, l)]]);
    if (!avant.length || avant.some(([, , , h]) => h > 0)) return false;
    for (const [c, l] of cases) poser(c, l, 'pont', carte.h[idx(...bouts[0])]);
    const depart = bande(camps[0]);
    if (camps.slice(1).some((k) => !aPied(carte, regles, depart, bande(k)))) {
      for (const [c, l, type, h] of avant) poser(c, l, type, h);
      return false;
    }
    for (const [c, l] of bouts) if (carte.types[idx(c, l)] === 'muret') poser(c, l, 'plancher', carte.h[idx(c, l)]);
    return true;
  };
  const suite = (n, m) => Array.from({ length: Math.max(0, m - n - 1) }, (_, i) => n + 1 + i);
  for (const a of batis) {
    for (const b of batis) {
      const cote = b.c0 > a.c1 && b.c0 - a.c1 <= 4 && b.l0 <= a.l1 && a.l0 <= b.l1;
      const dessous = b.l0 > a.l1 && b.l0 - a.l1 <= 4 && b.c0 <= a.c1 && a.c0 <= b.c1;
      if (!(cote || dessous) || !hasard(e.passerelles ?? 0.5)) continue;
      const possibles = [];
      if (cote) for (let l = Math.max(a.l0, b.l0); l <= Math.min(a.l1, b.l1); l++) possibles.push([[[a.c1, l], [b.c0, l]], suite(a.c1, b.c0).map((c) => [c, l])]);
      else for (let c = Math.max(a.c0, b.c0); c <= Math.min(a.c1, b.c1); c++) possibles.push([[[c, a.l1], [c, b.l0]], suite(a.l1, b.l0).map((l) => [c, l])]);
      const bons = possibles.filter(([[x, y]]) => marchable(...x) && marchable(...y) && carte.h[idx(...x)] === carte.h[idx(...y)]);
      while (bons.length) if (jeter(...bons.splice(tirage.entre(0, bons.length - 1), 1)[0].toReversed())) break;
    }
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
