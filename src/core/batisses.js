// Les bâtisses des quartiers (12 décembre), une fonction chacune : elle pose ses cases sur son lot, avec
// leurs hauteurs. Les cases d'à côté qui ne diffèrent que d'un mètre se montent à pied : terrasses,
// escaliers, toits qui se suivent. Au-delà, il faut une échelle. Laquelle sort, et où, se règle dans
// data/generation-cartes.json (poids des quartiers) ; le plan du quartier est dans quartiers.js, le
// dessin dans src/render/batisses3d.js.

/** Le plus petit lot qui convient à une bâtisse (largeur, profondeur) ; en dessous, une plus simple. */
const MINIMUM = {
  chapelle: [5, 4], halle: [5, 3], auberge: [5, 4], atelier: [4, 3], cimetiere: [4, 3], bloc: [4, 3], gradins: [4, 3], grenier: [4, 3], jardin: [4, 3], tour: [3, 3], moulin: [3, 3],
};
const DE_RECHANGE = { chapelle: 'ruine', halle: 'cour', auberge: 'maison', atelier: 'maison', cimetiere: 'cour', bloc: 'etage', gradins: 'etage', grenier: 'etage', jardin: 'cour', tour: 'etage', moulin: 'etage' };

/** La bâtisse qui tient sur ce lot. */
export const convient = (genre, lot) => {
  const [l, p] = MINIMUM[genre] ?? [3, 3];
  return lot.c1 - lot.c0 + 1 >= l && lot.l1 - lot.l0 + 1 >= p ? genre : DE_RECHANGE[genre] ?? genre;
};

/**
 * Les bâtisses, avec leurs outils : `o` = { poser(c, l, type, h), hauteur(c, l), type(c, l), echelle(c, l),
 * cotes(c, l), casesDuLot(lot), surRue(lot, cases), hasard(part), tirage, e, etage }.
 */
export function batisses(o) {
  const { poser, hauteur, type, echelle, aEchelle, cotes, casesDuLot, surRue, hasard, tirage, e, etage } = o;
  const dans = (lot, c, l) => c >= lot.c0 && c <= lot.c1 && l >= lot.l0 && l <= lot.l1;
  /** Le rang d'une case le long d'un axe du lot : 0 au premier bord. */
  const axeDe = (lot) => {
    const long = lot.c1 - lot.c0 >= lot.l1 - lot.l0;
    const sens = hasard(0.5);
    const taille = long ? lot.c1 - lot.c0 + 1 : lot.l1 - lot.l0 + 1;
    const rang = (k) => { const x = long ? k.c - lot.c0 : k.l - lot.l0; return sens ? x : taille - 1 - x; };
    return { long, taille, rang };
  };
  /** Une échelle sur une case du lot qui touche la rue (ou une case plus basse). */
  const monter = (cases) => {
    if (!cases.length) return null;
    const k = tirage.choisir(cases);
    poser(k.c, k.l, 'plancher', hauteur(k.c, k.l));
    echelle(k.c, k.l);
    return k;
  };

  /** Une tour : un fût carré de 3 m, des paliers en colimaçon reliés par des échelles, des merlons en haut. */
  const fut = (lot, sommet) => {
    const c0 = lot.c0 + tirage.entre(0, lot.c1 - lot.c0 - 2);
    const l0 = lot.l0 + tirage.entre(0, lot.l1 - lot.l0 - 2);
    const tour = { c0, c1: c0 + 2, l0, l1: l0 + 2 };
    for (const k of casesDuLot(lot)) if (!dans(tour, k.c, k.l)) poser(k.c, k.l, hasard(0.14) ? 'etal' : hasard(0.1) ? 'ruine' : 'chemin');
    const cases = casesDuLot(tour);
    for (const k of cases) poser(k.c, k.l, k.coin ? 'muret' : 'plancher', sommet);
    // Les paliers se suivent sur le pourtour, 2 m plus haut à chaque fois.
    const pourtour = [[0, 2], [1, 2], [2, 2], [2, 1], [2, 0], [1, 0], [0, 0], [0, 1]].map(([x, y]) => [c0 + x, l0 + y]);
    const depart = tirage.entre(0, 7);
    let n = 0;
    for (let h = 2; h <= sommet; h += 2, n++) {
      const [c, l] = pourtour[(depart + n) % 8];
      poser(c, l, 'plancher', h);
      echelle(c, l);
    }
    return tour;
  };

  const B = {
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
      for (const [c, l] of cotes(angle.c, angle.l)) if (type(c, l) === 'muret' && hauteur(c, l) === etage) poser(c, l, 'plancher', etage);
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
      const dessus = cases.filter((k) => k !== angle && (droite ? k.c > lot.c1 - large : k.c < lot.c0 + large) && !aEchelle(k.c, k.l));
      for (const k of dessus) poser(k.c, k.l, k.bord && hasard(0.35) ? 'muret' : 'plancher', 2 * etage);
      monter(dessus.filter((k) => cotes(k.c, k.l).some(([c, l]) => hauteur(c, l) === etage)));
    },
    haute(lot) { B.etage(lot, true); },
    // Une maison écroulée : des gravats, des pans de mur, un tas où l'on grimpe.
    effondree(lot) {
      for (const k of casesDuLot(lot)) {
        const x = tirage.nombre();
        poser(k.c, k.l, x < 0.4 ? 'ruine' : x < 0.54 ? 'muret' : x < 0.68 && k.bord ? 'mur' : 'sol');
      }
      const c = Math.floor((lot.c0 + lot.c1) / 2);
      const l = Math.floor((lot.l0 + lot.l1) / 2);
      for (const [x, y] of [[c, l], ...cotes(c, l).slice(0, tirage.entre(1, 3))]) if (dans(lot, x, y)) poser(x, y, 'ruine', 1);
    },
    // Une cour close d'un muret, avec son arbre, son puits et ses caisses.
    cour(lot) {
      const cases = casesDuLot(lot);
      for (const k of cases) poser(k.c, k.l, k.bord && !hasard(0.25) ? 'muret' : 'sol');
      const milieu = cases.filter((k) => !k.bord);
      for (const t of ['arbre', 'puits', 'etal', 'arbre']) if (milieu.length) {
        const k = milieu.splice(tirage.entre(0, milieu.length - 1), 1)[0];
        poser(k.c, k.l, t);
      }
    },
    // Des maisons à flanc de pente : une terrasse par palier d'un mètre, on monte jusqu'en haut à pied.
    gradins(lot) {
      const { taille, rang } = axeDe(lot);
      const niveaux = Math.min(4, taille);
      for (const k of casesDuLot(lot)) {
        const h = 1 + Math.min(niveaux - 1, Math.floor((rang(k) * niveaux) / taille));
        poser(k.c, k.l, h > 1 && k.bord && hasard(0.28) ? 'muret' : 'terrasse', h);
      }
    },
    // Un pâté de maisons : des toits de hauteurs voisines, on court de l'un à l'autre.
    bloc(lot) {
      const { taille, rang } = axeDe(lot);
      const tranches = taille >= 6 ? 3 : 2;
      const hauteurs = [tirage.entre(2, 3)];
      while (hauteurs.length < tranches) {
        const d = hasard(0.65) ? 1 : -1;
        hauteurs.push(Math.max(2, Math.min(5, hauteurs.at(-1) + (hauteurs.at(-1) + d < 2 ? 1 : d))));
      }
      const cases = casesDuLot(lot).map((k) => ({ ...k, t: Math.min(tranches - 1, Math.floor((rang(k) * tranches) / taille)) }));
      for (const k of cases) poser(k.c, k.l, k.bord && hasard(0.14) ? 'cheminee' : 'toit', hauteurs[k.t]);
      const bas = hauteurs.indexOf(Math.min(...hauteurs));
      const k = monter(surRue(lot, cases).filter((x) => x.t === bas));
      // De l'autre côté, des caisses empilées pour y grimper sans échelle quand le toit est bas.
      const autres = surRue(lot, cases).filter((x) => x !== k && hauteurs[x.t] === 2);
      if (autres.length) {
        const x = tirage.choisir(autres);
        poser(x.c, x.l, 'escalier', 1);
        for (const [c, l] of cotes(x.c, x.l)) if (type(c, l) === 'cheminee') poser(c, l, 'toit', hauteur(c, l));
      }
      // Des cheminées n'enferment pas un bout de toit : personne ne pourrait y déloger celui qui s'y tient.
      for (const { c, l } of cases) {
        const deplain = cotes(c, l).filter(([x, y]) => dans(lot, x, y) && Math.abs(hauteur(x, y) - hauteur(c, l)) <= 1);
        if (type(c, l) === 'toit' && deplain.length && deplain.every(([x, y]) => type(x, y) === 'cheminee')) poser(...deplain[0], 'toit', hauteur(...deplain[0]));
      }
    },
    // Un grenier sur pilotis : un plancher à 2 m, un escalier à chaque bout.
    grenier(lot) {
      const { taille, rang } = axeDe(lot);
      for (const k of casesDuLot(lot)) {
        const r = rang(k);
        if (r === 0 || r === taille - 1) {
          const marche = hasard(0.75);
          poser(k.c, k.l, marche ? 'escalier' : 'etal', marche ? 1 : 0);
        }
        else poser(k.c, k.l, k.bord && hasard(0.3) ? 'muret' : hasard(0.12) ? 'etal' : 'plancher', 2);
      }
    },
    tour(lot) { fut(lot, lot.c1 - lot.c0 >= 3 || hasard(0.4) ? 6 : 4); },
    moulin(lot) { fut(lot, 4); },
    // Une chapelle : la nef et ses bancs, le chœur surélevé, le clocher qui domine tout.
    chapelle(lot) {
      const { long, taille, rang } = axeDe(lot);
      const cases = casesDuLot(lot);
      for (const k of cases) {
        const choeur = rang(k) >= taille - 2;
        if (choeur) poser(k.c, k.l, 'terrasse', 1);
        else if (k.bord && rang(k) > 0) poser(k.c, k.l, hasard(0.3) ? 'muret' : 'mur');
        else if (rang(k) === 0) poser(k.c, k.l, k.coin ? 'mur' : 'chemin');
        else poser(k.c, k.l, rang(k) % 2 === 1 && hasard(0.5) ? 'banc' : 'chemin');
      }
      // Le clocher, dans un angle du chœur : un palier à 3 m, la chambre des cloches à 5 m.
      const cote = hasard(0.5);
      const fond = cases.filter((k) => rang(k) >= taille - 2).filter((k) => { const x = long ? k.l - lot.l0 : k.c - lot.c0; const n = long ? lot.l1 - lot.l0 : lot.c1 - lot.c0; return cote ? x < 2 : x > n - 2; });
      for (const k of fond) poser(k.c, k.l, 'plancher', 5);
      const palier = fond.find((k) => cotes(k.c, k.l).some(([c, l]) => type(c, l) === 'terrasse'));
      if (!palier) return;
      poser(palier.c, palier.l, 'plancher', 3);
      echelle(palier.c, palier.l);
      monter(fond.filter((k) => k !== palier && cotes(k.c, k.l).some(([c, l]) => c === palier.c && l === palier.l)));
    },
    // Une halle : des piliers, des étals dessous, une galerie à un bout.
    halle(lot) {
      const { taille, rang } = axeDe(lot);
      for (const k of casesDuLot(lot)) {
        const r = rang(k);
        if (r === taille - 1) poser(k.c, k.l, 'plancher', 2);
        else if (r === taille - 2) {
          const marche = hasard(0.5);
          poser(k.c, k.l, marche ? 'escalier' : 'etal', marche ? 1 : 0);
        }
        else if (k.bord && (k.c + k.l) % 2 === 0) poser(k.c, k.l, 'pilier');
        else poser(k.c, k.l, !k.bord && hasard(0.35) ? 'etal' : 'chemin');
      }
    },
    // Une auberge : un corps de logis fermé, sa galerie à l'étage, sa cour et son puits.
    auberge(lot) {
      const haut = hasard(0.5);
      const prof = lot.l1 - lot.l0 + 1;
      const logis = prof >= 5 ? 2 : 1;
      const cases = casesDuLot(lot);
      const rang = (k) => (haut ? k.l - lot.l0 : lot.l1 - k.l);
      for (const k of cases) {
        if (rang(k) < logis) poser(k.c, k.l, 'batiment');
        else if (rang(k) === logis) poser(k.c, k.l, hasard(0.15) ? 'muret' : 'plancher', 2);
        else poser(k.c, k.l, k.bord && hasard(0.45) ? 'muret' : hasard(0.16) ? 'etal' : 'chemin');
      }
      const pied = cases.filter((k) => rang(k) === logis + 1);
      for (const k of [pied[0], pied.at(-1)]) {
        poser(k.c, k.l, 'escalier', 1);
        for (const [c, l] of cotes(k.c, k.l)) if (dans(lot, c, l) && hauteur(c, l) === 2) poser(c, l, 'plancher', 2);
      }
      const cour = cases.filter((k) => rang(k) > logis && !k.bord);
      if (cour.length) { const k = tirage.choisir(cour); poser(k.c, k.l, 'puits'); }
    },
    // Un atelier : la forge ouverte sur la rue, son brasero, et la maison derrière.
    atelier(lot) {
      const { taille, rang } = axeDe(lot);
      const ferme = Math.floor(taille / 2);
      const cases = casesDuLot(lot);
      for (const k of cases) {
        if (rang(k) < ferme) poser(k.c, k.l, 'batiment');
        else poser(k.c, k.l, k.coin ? 'pilier' : hasard(0.25) ? 'etal' : 'chemin');
      }
      const k = cases.find((x) => rang(x) === ferme && !x.bord);
      if (k) poser(k.c, k.l, 'brasero');
    },
    // Un jardin en terrasse : un mètre au-dessus de la rue, ses murets, ses arbres, sa statue.
    jardin(lot) {
      const cases = casesDuLot(lot);
      for (const k of cases) poser(k.c, k.l, k.bord && hasard(0.4) ? 'muret' : 'terrasse', 1);
      const milieu = cases.filter((k) => !k.bord);
      for (const t of ['statue', 'arbre', 'banc', 'arbre']) if (milieu.length) {
        const k = milieu.splice(tirage.entre(0, milieu.length - 1), 1)[0];
        poser(k.c, k.l, t, 1);
      }
    },
    // Un cimetière : des tombes en rangs, un muret troué, un mausolée où l'on monte.
    cimetiere(lot) {
      const cases = casesDuLot(lot);
      for (const k of cases) poser(k.c, k.l, k.bord ? (hasard(0.55) ? 'muret' : 'sol') : (k.c + k.l) % 2 === 0 && hasard(0.8) ? 'tombe' : 'sol');
      const milieu = cases.filter((k) => !k.bord);
      if (milieu.length < 2) return;
      const k = tirage.choisir(milieu);
      const voisines = cotes(k.c, k.l).filter(([c, l]) => dans(lot, c, l));
      poser(k.c, k.l, 'terrasse', 2);
      const [c, l] = tirage.choisir(voisines);
      poser(c, l, 'escalier', 1);
      const reste = milieu.filter((x) => type(x.c, x.l) === 'sol');
      for (const t of ['statue', 'arbre']) if (reste.length) {
        const x = reste.splice(tirage.entre(0, reste.length - 1), 1)[0];
        poser(x.c, x.l, t);
      }
    },
  };
  return B;
}
