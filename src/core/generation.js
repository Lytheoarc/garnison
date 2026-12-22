// Génération des cartes de mission (diversité des cartes, 9 décembre ; quartiers en ruine, 12
// décembre) : l'élément propre au lieu d'abord, puis les maisons, puis les petits obstacles, et
// toujours un chemin entre les deux camps. Les règles de la carte sont dans src/core/carte.js.

import { cle, versAxial, versDecale, voisins } from './hex.js';
import { typeCase, hauteurCase, aUneEchelle } from './carte.js';
import { batirQuartier } from './quartiers.js';

/**
 * Génère une carte de combat (diversité des cartes, 9 décembre). Paramètres : largeur et hauteur
 * (ou cote), deploiement (« face » ou « defense » : le groupe au centre, l'ennemi par deux bords),
 * distance entre les camps, tour (true, ou { etages } pour une grande tour éventrée), paliers
 * ({ nombre, hauteur } : le terrain monte en terrasses), batiments [min, max], arbres, rochers, murets, bloquantesMax, et
 * elements, posés dans l'ordre : riviere, foret, bosquets, flaques, falaises, enceinte, rangees,
 * aqueduc, rue, quartier (voir data/generation-cartes.json). Rend { carte, bandes } ; en défense,
 * bandes.ennemis2 est le second bord d'où arrive l'ennemi. `carte.terrasses` : ses hauteurs sont du
 * terrain, pas des étages.
 */
export function genererCarte(tirage, parametres, regles) {
  const { cote = 24, tour = false, paliers = null, batiments = [1, 2], arbres = 0.05, rochers = 0.03, murets = 2, elements = [], deploiement = 'face', bloquantesMax = 0.3 } = parametres;
  const L = parametres.largeur ?? cote;
  const H = parametres.hauteur ?? cote;
  const carte = { largeur: L, hauteur: H, types: new Array(L * H).fill('sol'), h: new Array(L * H).fill(0), acces: {} };
  const D = parametres.distance ?? regles.deploiement.distanceEntreCamps;
  const P = regles.deploiement.profondeur;
  let bandes;
  if (deploiement === 'defense') {
    const m0 = Math.floor((H - P) / 2);
    bandes = { joueurs: [m0, m0 + P - 1], ennemis: [0, P - 1], ennemis2: [H - P, H - 1] };
  } else {
    const e0 = Math.max(0, Math.floor((H - (2 * P + D - 2)) / 2));
    const p0 = Math.min(H - P, e0 + P - 1 + D);
    bandes = { ennemis: [e0, e0 + P - 1], joueurs: [p0, p0 + P - 1] };
  }
  const zones = [bandes.ennemis, bandes.joueurs, bandes.ennemis2].filter(Boolean);
  const protegee = (l) => zones.some(([a, b]) => l >= a - 1 && l <= b + 1);
  // Les lignes du milieu, où se posent les éléments du lieu.
  const haut = deploiement === 'defense' ? P + 1 : bandes.ennemis[1] + 2;
  const bas = deploiement === 'defense' ? H - P - 2 : bandes.joueurs[0] - 2;
  const idx = (c, l) => l * L + c;
  const dedans = (c, l) => c >= 0 && l >= 0 && c < L && l < H;
  const libre = (c, l) => dedans(c, l) && carte.types[idx(c, l)] === 'sol' && carte.h[idx(c, l)] === 0 && !protegee(l);
  const poser = (c, l, type) => { if (dedans(c, l)) carte.types[idx(c, l)] = type; };
  const entre = (v) => (Array.isArray(v) ? tirage.entre(v[0], v[1]) : v);
  const ligneAuMilieu = (marge = 0) => tirage.entre(haut + marge, Math.max(haut + marge, bas - marge));
  // Les bandes de lignes d'un seul tenant : tout le milieu face à face ; en défense, une de chaque côté du groupe.
  const etendues = deploiement === 'defense' ? [[haut, bandes.joueurs[0] - 2], [bandes.joueurs[1] + 2, bas]] : [[haut, bas]];
  const occupees = new Set();
  const occuper = (c, l) => { const a = versAxial(c, l); occupees.add(cle(a.q, a.r)); };
  const elever = (c, l, type, h) => { poser(c, l, type); carte.h[idx(c, l)] = h; occuper(c, l); };
  const echelle = (c, l) => { const a = versAxial(c, l); carte.acces[cle(a.q, a.r)] = 'echelle'; };
  // Les cases à `r` pas ou moins d'un centre, en colonnes et lignes.
  const autour = (c, l, r) => {
    const a = versAxial(c, l);
    const res = [];
    for (let dq = -r; dq <= r; dq++) {
      for (let dr = Math.max(-r, -dq - r); dr <= Math.min(r, -dq + r); dr++) {
        const o = versDecale(a.q + dq, a.r + dr);
        if (dedans(o.colonne, o.ligne)) res.push([o.colonne, o.ligne]);
      }
    }
    return res;
  };

  const ELEMENTS = {
    // Une rivière d'un bord à l'autre, entre les camps, avec ses ponts et des roseaux sur les berges.
    // En défense, elle coule d'un seul côté du groupe : elle ne traverse jamais sa zone de départ.
    riviere(e) {
      const [a, b] = etendues.length > 1 ? tirage.choisir(etendues) : etendues[0];
      const large = Math.min(entre(e.largeur ?? [2, 3]), b - a + 1);
      const type = e.profonde ? 'eau-profonde' : 'eau';
      const dansLeLit = (l) => Math.max(a, Math.min(b - large + 1, l));
      let centre = dansLeLit(tirage.entre(a + 1, Math.max(a + 1, b - 1)));
      const lit = [];
      for (let c = 0; c < L; c++) {
        if (c > 0 && tirage.entre(1, 4) === 1) centre = dansLeLit(centre + tirage.choisir([-1, 1]));
        lit.push(centre);
        for (let l = centre; l < centre + large; l++) poser(c, l, type);
      }
      const lp = e.largeurPont ?? 3;
      for (let n = 0, ponts = entre(e.ponts ?? [1, 2]); n < ponts; n++) {
        const c0 = tirage.entre(1, Math.max(1, L - lp - 1));
        for (let c = c0; c < c0 + lp && c < L; c++) for (let l = lit[c]; l < lit[c] + large; l++) poser(c, l, 'pont');
      }
      for (let c = 0; c < L; c++) for (const l of [lit[c] - 1, lit[c] + large]) if (libre(c, l) && tirage.nombre() < (e.roseaux ?? 0.25)) poser(c, l, 'roseaux');
    },
    // Une forêt sur un côté de la carte, avec des clairières.
    foret(e) {
      const gauche = tirage.entre(0, 1) === 0;
      const limite = Math.floor(L * (e.part ?? 0.5));
      for (let l = 0; l < H; l++) {
        const bord = limite + tirage.entre(-1, 1);
        for (let c = 0; c < L; c++) {
          const dedansForet = gauche ? c < bord : c >= L - bord;
          if (dedansForet && libre(c, l) && tirage.nombre() < (e.densite ?? 0.5)) poser(c, l, e.type ?? 'arbre');
        }
      }
    },
    // Des bosquets, ou des blocs de pierre, semés au milieu.
    bosquets(e) {
      for (let n = 0, total = entre(e.nombre ?? [3, 5]); n < total; n++) {
        const c0 = tirage.entre(1, L - 2);
        const l0 = ligneAuMilieu();
        for (const [c, l] of autour(c0, l0, entre(e.rayon ?? [1, 2]))) if (libre(c, l) && tirage.nombre() < (e.densite ?? 0.6)) poser(c, l, e.type ?? 'arbre');
      }
    },
    // Des flaques (eau peu profonde, glace, sel) sur une part du milieu.
    flaques(e) {
      const cible = Math.floor((e.part ?? 0.2) * L * Math.max(1, bas - haut + 1));
      let posees = 0;
      for (let essai = 0; posees < cible && essai < 300; essai++) {
        for (const [c, l] of autour(tirage.entre(0, L - 1), ligneAuMilieu(), entre(e.rayon ?? [1, 2]))) {
          if (libre(c, l)) {
            poser(c, l, e.type ?? 'eau');
            posees++;
          }
        }
      }
    },
    // Deux falaises ne laissent qu'un passage au milieu. Il s'élargit quand elles couvriraient plus de
    // `partMax` de la carte : en défense, elles longent toute sa profondeur.
    falaises(e) {
      const lignes = [];
      for (let l = haut; l <= bas; l++) if (!protegee(l)) lignes.push(l);
      const passage = Math.max(e.passage ?? 8, Math.ceil(L - ((e.partMax ?? 1) * L * H) / lignes.length));
      const bord = Math.max(2, Math.floor((L - passage) / 2));
      for (const l of lignes) {
        const g = bord + tirage.entre(-1, 1);
        const d = L - bord + tirage.entre(-1, 1);
        for (let c = 0; c < L; c++) if (c < g || c >= d) poser(c, l, e.type ?? 'mur');
      }
    },
    // Une enceinte (palissade, murs ou murets) autour d'un camp ou du centre, percée de portes.
    enceinte(e) {
      const zone = e.autour === 'joueurs' ? bandes.joueurs : e.autour === 'ennemis' ? bandes.ennemis : [Math.floor(H / 2) - 2, Math.floor(H / 2) + 2];
      const marge = e.marge ?? 2;
      const l0 = Math.max(0, zone[0] - marge);
      const l1 = Math.min(H - 1, zone[1] + marge);
      const large = Math.min(L - 4, Math.max(8, Math.floor(L * (e.largeur ?? 0.6))));
      const c0 = Math.floor((L - large) / 2);
      const c1 = c0 + large - 1;
      for (let l = l0; l <= l1; l++) {
        for (let c = c0; c <= c1; c++) {
          if (l !== l0 && l !== l1 && c !== c0 && c !== c1) continue;
          if ((l === 0 || l === H - 1) && l !== zone[0] - marge && l !== zone[1] + marge) continue;
          poser(c, l, e.type ?? 'palissade');
          occuper(c, l);
        }
      }
      // Les portes, sur les côtés qui donnent sur le reste de la carte.
      const cotes = [l0, l1].filter((l) => l > 0 && l < H - 1);
      for (let n = 0, portes = e.portes ?? 2; n < portes && cotes.length; n++) {
        const l = cotes[n % cotes.length];
        const c = tirage.entre(c0 + 2, Math.max(c0 + 2, c1 - 3));
        for (let k = 0; k < (e.largeurPorte ?? 2); k++) poser(c + k, l, 'sol');
      }
    },
    // Des rangées parallèles : tombes, vignes, enclos.
    rangees(e) {
      const lignes = [];
      for (let l = haut + 1; l <= bas - 1; l += 2) if (!protegee(l)) lignes.push(l);
      for (let n = 0, total = entre(e.nombre ?? [4, 6]); n < total && lignes.length; n++) {
        const l = lignes.splice(tirage.entre(0, lignes.length - 1), 1)[0];
        let c = tirage.entre(1, 4);
        while (c < L - 2) {
          for (let i = 0, long = entre(e.longueur ?? [3, 5]); i < long && c < L - 1; i++, c++) if (libre(c, l)) poser(c, l, e.type ?? 'muret');
          c += entre(e.ecart ?? [2, 3]);
        }
      }
    },
    // Un aqueduc rompu : des tronçons qu'on parcourt par le dessus, des brèches où l'on passe à pied.
    // Un bout de chaque tronçon s'est affaissé : ses éboulis font des paliers, car une échelle d'un seul
    // tenant serait plus haute que ce qu'on grimpe en un tour. Du dernier, on voit et on atteint celui qui
    // tient le passage juste derrière l'échelle.
    aqueduc(e) {
      const [a, b] = etendues.length > 1 ? tirage.choisir(etendues) : etendues[0];
      const l = tirage.entre(a + 1, Math.max(a + 1, b - 1));
      const sommet = e.hauteur ?? 2 * regles.etage;
      const paliers = e.paliers ?? [Math.ceil(sommet / 2)];
      const [court, long] = e.troncon ?? [6, 9];
      carte.batis ??= [];
      for (let c0 = tirage.entre(1, 3); c0 + court < L; c0 += entre(e.breche ?? [2, 3])) {
        const c1 = Math.min(L - 2, c0 + tirage.entre(court, long) - 1);
        const gauche = tirage.entre(0, 1) === 0;
        const depuisLeBout = (n) => (gauche ? c0 + n : c1 - n);
        const suivante = depuisLeBout(paliers.length);
        for (let c = c0; c <= c1; c++) {
          elever(c, l, c !== suivante && tirage.nombre() < (e.parapets ?? 0.2) ? 'muret' : 'terrasse', sommet);
        }
        paliers.forEach((h, n) => { elever(depuisLeBout(n), l, 'ruine', h); echelle(depuisLeBout(n), l); });
        echelle(suivante, l);
        carte.batis.push({ c0, c1, l0: l, l1: l, genre: 'aqueduc' });
        c0 = c1 + 1;
      }
      // Rien n'encombre les brèches.
      for (let c = 0; c < L; c++) if (libre(c, l)) poser(c, l, 'chemin');
    },
    // Un quartier en ruine : des rangées de maisons, des rues, une place (src/core/quartiers.js).
    quartier(e) {
      batirQuartier({ carte, regles, tirage, bandes, L, H, protegee, occuper }, e);
    },
    // Une rue d'un camp à l'autre ; les maisons s'alignent ensuite le long.
    rue(e) {
      const c0 = Math.floor(L / 2) + tirage.entre(-3, 3);
      for (let l = 0; l < H; l++) {
        for (let k = 0; k < (e.largeur ?? 2); k++) {
          const c = c0 + k;
          if (dedans(c, l) && carte.types[idx(c, l)] === 'sol' && carte.h[idx(c, l)] === 0) poser(c, l, 'chemin');
        }
      }
    },
  };
  for (const e of elements) {
    const [nom, reglage] = Object.entries(e)[0];
    ELEMENTS[nom]?.(reglage === true ? {} : reglage);
  }

  // La grande tour éventrée : ses étages s'enroulent autour du centre, chacun ouvert sur le ciel. Une
  // échelle mène au premier, puis une à chaque étage, à l'abri à l'intérieur. Une marche au pied de chacune
  // coupe la montée en deux : les plus lents, qui font 2 m par tour, y arrivent aussi.
  if (tour?.etages > 1) {
    const [cc, lc] = [Math.floor(L / 2) + tirage.entre(-4, 4), Math.floor((haut + bas) / 2)];
    const milieu = versAxial(cc, lc);
    const interieur = voisins(milieu.q, milieu.r).map((v) => { const o = versDecale(v.q, v.r); return [o.colonne, o.ligne]; });
    const dansLaTour = autour(cc, lc, 2);
    const sens = tirage.choisir([-1, 1]);
    // Le tour d'une case autour du centre, de 0 à 1. Le premier étage est toujours devant, du côté du bas
    // de la carte : les autres montent derrière lui sans le cacher. Le centre est au dernier.
    const tourDe = ([c, l]) => ((sens * (Math.atan2(l - lc, c + (l & 1) / 2 - cc - (lc & 1) / 2) - Math.PI / 2)) / (2 * Math.PI) + 0.5 / tour.etages + 2) % 1;
    const etageDe = (k) => (k[0] === cc && k[1] === lc ? tour.etages : 1 + Math.floor(tourDe(k) * tour.etages));
    const estDedans = ([c, l]) => interieur.some(([x, y]) => x === c && y === l);
    for (const k of dansLaTour) {
      const x = tirage.nombre();
      const bord = !estDedans(k) && !(k[0] === cc && k[1] === lc);
      elever(...k, bord && x < 0.4 ? 'muret' : bord && x < 0.55 ? 'ruine' : 'plancher', etageDe(k) * regles.etage);
    }
    const cotes = ([c, l]) => { const a = versAxial(c, l); return voisins(a.q, a.r).map((v) => { const o = versDecale(v.q, v.r); return [o.colonne, o.ligne]; }); };
    const niveauDe = (v) => (dansLaTour.some(([c, l]) => c === v[0] && l === v[1]) ? etageDe(v) : 0);
    const sansEchelle = ([c, l]) => { const a = versAxial(c, l); return !aUneEchelle(carte, a.q, a.r); };
    const auPied = (k, n) => cotes(k).filter((v) => dedans(...v) && niveauDe(v) === n - 1 && sansEchelle(v));
    const monter = (cases, n) => {
      if (!cases.length) return;
      const k = tirage.choisir(cases);
      poser(...k, 'plancher');
      echelle(...k);
      const pieds = auPied(k, n);
      if (pieds.length) elever(...tirage.choisir(pieds), 'escalier', (n - 1) * regles.etage + regles.marche);
    };
    // La première, au milieu du premier étage, loin des parois ; les autres, contre l'étage du dessous.
    const premier = dansLaTour.filter((k) => !estDedans(k) && etageDe(k) === 1);
    const ecart = (k) => Math.abs(tourDe(k) * tour.etages - 0.5);
    monter(premier.toSorted((a, b) => ecart(a) - ecart(b)).slice(0, 2), 1);
    for (let n = 2; n <= tour.etages; n++) monter(interieur.filter((k) => etageDe(k) === n && auPied(k, n).length), n);
    (carte.batis ??= []).push({ c0: cc - 2, c1: cc + 2, l0: lc - 2, l1: lc + 2, genre: 'tour' });
  } else if (tour) {
    // La petite tour en ruine : un étage, une échelle tournée vers les joueurs.
    const centre = versAxial(Math.floor(L / 2) + tirage.entre(-4, 4), Math.floor((haut + bas) / 2));
    const bloc = [centre, ...voisins(centre.q, centre.r)];
    for (const c of bloc) {
      const o = versDecale(c.q, c.r);
      if (!dedans(o.colonne, o.ligne)) continue;
      carte.types[idx(o.colonne, o.ligne)] = 'sol';
      carte.h[idx(o.colonne, o.ligne)] = regles.etage;
      occupees.add(cle(c.q, c.r));
    }
    const pied = bloc.slice(1).reduce((a, b) => (b.r > a.r || (b.r === a.r && b.q < a.q) ? b : a));
    carte.acces[cle(pied.q, pied.r)] = 'echelle';
  }

  // Maisons en ruine : murs autour, gravats dedans, deux brèches.
  const nbMaisons = entre(batiments);
  const grandes = Boolean(parametres.grandesMaisons);
  const hauteur = grandes ? 4 : 3;
  let maisons = 0;
  const isolee = (c, l) => { const a = versAxial(c, l); return ![a, ...voisins(a.q, a.r)].some((v) => occupees.has(cle(v.q, v.r))); };
  /** Toutes les cases du rectangle, élargi de `marge`, conviennent-elles ? */
  const tient = (c0, l0, largeur, marge, convient) => {
    for (let l = l0 - marge; l < l0 + hauteur + marge; l++) for (let c = c0 - marge; c < c0 + largeur + marge; c++) if (!convient(c, l) || !isolee(c, l)) return false;
    return true;
  };
  const batirMaison = (c0, l0, largeur) => {
    const bord = [];
    for (let l = l0; l < l0 + hauteur; l++) {
      for (let c = c0; c < c0 + largeur; c++) {
        const auBord = l === l0 || l === l0 + hauteur - 1 || c === c0 || c === c0 + largeur - 1;
        const coin = (l === l0 || l === l0 + hauteur - 1) && (c === c0 || c === c0 + largeur - 1);
        poser(c, l, auBord ? 'mur' : 'ruine');
        occuper(c, l);
        if (auBord && !coin) bord.push([c, l]);
      }
    }
    for (let b = 0; b < 2 && bord.length; b++) {
      const [c, l] = bord.splice(tirage.entre(0, bord.length - 1), 1)[0];
      poser(c, l, 'ruine');
    }
    maisons++;
  };
  // D'abord au hasard, sur du sol nu et bien dégagé.
  for (let essais = 0; maisons < nbMaisons && essais < 80; essais++) {
    const largeur = grandes ? tirage.entre(5, 7) : tirage.entre(4, 5);
    const c0 = tirage.entre(1, Math.max(1, L - largeur - 1));
    const l0 = tirage.entre(haut, Math.max(haut, bas - hauteur + 1));
    if (tient(c0, l0, largeur, 1, libre)) batirMaison(c0, l0, largeur);
  }
  // Il en manque sous le minimum du lieu (petite carte, enceinte, rangées de tombes) : la plus petite
  // maison prend une des places restantes, quitte à remplacer de petits obstacles.
  const cedeLaPlace = (c, l) => dedans(c, l) && !protegee(l) && carte.h[idx(c, l)] === 0 && CEDENT_LA_PLACE.has(carte.types[idx(c, l)]);
  while (maisons < (Array.isArray(batiments) ? batiments[0] : batiments)) {
    const largeur = grandes ? 5 : 4;
    const places = [];
    for (let l = haut; l <= bas - hauteur + 1; l++) for (let c = 1; c < L - largeur; c++) if (tient(c, l, largeur, 0, cedeLaPlace)) places.push([c, l]);
    if (!places.length) break;
    batirMaison(...tirage.choisir(places), largeur);
  }

  // Murets : segments de 3 cases dans une direction au hasard.
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  for (let n = 0, essais = 0; n < murets && essais < 40; essais++) {
    const c = tirage.entre(1, L - 2);
    const l = tirage.entre(1, H - 2);
    if (!libre(c, l)) continue;
    const [dq, dr] = tirage.choisir(DIRS);
    let a = versAxial(c, l);
    for (let i = 0; i < 3; i++) {
      const o = versDecale(a.q, a.r);
      if (libre(o.colonne, o.ligne)) poser(o.colonne, o.ligne, 'muret');
      a = { q: a.q + dq, r: a.r + dr };
    }
    n++;
  }

  // Arbres et rochers semés au hasard.
  for (let l = 0; l < H; l++) {
    for (let c = 0; c < L; c++) {
      if (!libre(c, l)) continue;
      const x = tirage.nombre();
      if (x < arbres) poser(c, l, 'arbre');
      else if (x < arbres + rochers) poser(c, l, 'rocher');
    }
  }

  // Une part limitée de cases infranchissables (30 % d'ordinaire).
  const bloquantes = () => carte.types.map((t, i) => (regles.cases[t].cout == null ? i : -1)).filter((i) => i >= 0);
  let liste = bloquantes();
  while (liste.length > bloquantesMax * L * H) {
    const i = liste[tirage.entre(0, liste.length - 1)];
    carte.types[i] = ouvrir(carte.types[i]);
    liste = bloquantes();
  }

  // Un chemin praticable relie toujours le groupe à chaque bord d'où vient l'ennemi.
  for (const cible of [bandes.ennemis, bandes.ennemis2].filter(Boolean)) {
    if (relie(carte, regles, { joueurs: bandes.joueurs, ennemis: cible })) continue;
    const c = Math.floor(L / 2);
    const [a, b] = cible[0] < bandes.joueurs[0] ? [cible[1], bandes.joueurs[0]] : [bandes.joueurs[1], cible[0]];
    for (let l = a; l <= b; l++) {
      const t = carte.types[idx(c, l)];
      if (regles.cases[t].cout == null) poser(c, l, ouvrir(t));
      carte.h[idx(c, l)] = 0;
    }
  }

  // Le terrain en terrasses : entre les camps, il monte par paliers jusqu'à une crête et redescend
  // pareil de l'autre côté. Tout ce qui est posé dessus monte avec lui.
  if (paliers) {
    const { nombre, hauteur: marche } = paliers;
    for (const [a, b] of etendues) {
      const profondeur = Math.max(1, Math.floor((b - a + 1) / (2 * nombre - 1)));
      // Les terrasses ondulent d'une ligne au plus, si elles sont assez profondes pour qu'on ne saute jamais un palier.
      let ecart = 0;
      for (let c = 0; c < L; c++) {
        if (profondeur > 1 && tirage.entre(1, 5) === 1) ecart = Math.max(-1, Math.min(1, ecart + tirage.choisir([-1, 1])));
        for (let l = a; l <= b; l++) {
          const rang = 1 + Math.floor(Math.max(0, Math.min(l - a + ecart, b - l - ecart)) / profondeur);
          carte.h[idx(c, l)] += Math.min(nombre, rang) * marche;
        }
      }
    }
    carte.terrasses = true;
  }
  return { carte, bandes };
}

/** Les petits obstacles qu'une maison peut remplacer quand la place manque. */
const CEDENT_LA_PLACE = new Set(['sol', 'arbre', 'rocher', 'muret', 'roseaux', 'glace']);

/** Ce que devient une case bloquante qu'on ouvre : brèche, gué, porte. */
function ouvrir(type) {
  return { mur: 'ruine', 'eau-profonde': 'eau', palissade: 'sol' }[type] ?? 'sol';
}

/** Les deux bandes de déploiement sont-elles reliées par des cases franchissables ? */
export function relie(carte, regles, bandes) {
  const dessus = bandes.ennemis[0] < bandes.joueurs[0];
  const depart = versAxial(Math.floor(carte.largeur / 2), dessus ? bandes.joueurs[0] : bandes.joueurs[1]);
  const vus = new Set([cle(depart.q, depart.r)]);
  const file = [depart];
  while (file.length) {
    const c = file.shift();
    const l = versDecale(c.q, c.r).ligne;
    if (dessus ? l <= bandes.ennemis[1] : l >= bandes.ennemis[0]) return true;
    for (const v of voisins(c.q, c.r)) {
      const k = cle(v.q, v.r);
      const type = typeCase(carte, v.q, v.r);
      if (vus.has(k) || !type || regles.cases[type].cout == null) continue;
      vus.add(k);
      file.push(v);
    }
  }
  return false;
}

/**
 * Cases de déploiement : on remplit les lignes dans l'ordre donné (le front d'abord),
 * une case sur deux en partant du centre de la carte.
 */
export function positionsDeploiement(carte, regles, lignes, nombre) {
  const positions = [];
  const milieu = Math.floor(carte.largeur / 2);
  for (const l of lignes) {
    for (let i = 0; positions.length < nombre && i <= carte.largeur; i++) {
      const decalage = i % 2 === 0 ? i : -(i + 1);
      const c = milieu + decalage;
      if (c < 1 || c > carte.largeur - 2) continue;
      const a = versAxial(c, l);
      const type = typeCase(carte, a.q, a.r);
      if (type && regles.cases[type].cout != null && hauteurCase(carte, a.q, a.r) === 0) positions.push(a);
    }
    if (positions.length >= nombre) break;
  }
  return positions;
}
