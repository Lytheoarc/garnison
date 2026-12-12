// Ce qui habille chaque case de la scène en 3D : pans de mur, portes, lanternes, lattes, caisses,
// tombes, arbres, herbes, tonneaux… Un type de case, un dessin. La scène (scene3d.js) pose le sol et
// les murs ; les bâtisses entières sont dans batisses3d.js.

import { cle } from '../core/hex.js';
import { eclaircir, melanger } from './couleurs.js';
import { garnirEtal } from './batisses3d.js';
import { tirage, hacher, TAU } from './variantes.js';

/**
 * Habille une case et rend la hauteur de ce qui s'y dresse. `k` : les lots d'objets, les teintes de la
 * saison, et la case : type, h (mètres), haut (hauteur à l'écran), x, z, v (variante), al (hasard de la
 * case), de (0 à 100 : garnie ou nue), autour (voisines), bati (sa bâtisse).
 */
export function garnirCase(scene, k) {
  const {
    murs, toits, blocs, boites, pieux, pointes, troncs, sapins, feuillages, lames, roches, tonneaux, buches, rebords, V, R, pierre, nuance, blanchir, neige, glace, couleurSapin, couleurFeuillu, couleurHerbe, lanterne, cheminees, type, h, haut, x, z, v, al, de, autour, c, toitures, bati, gelee,
  } = k;
  let volume = 0;
  const pres = (genre) => autour.find((n) => n.type === genre);

  if (type === 'mur') {
    volume = V.mur * (0.92 + al() * 0.16);
    murs.ajouter(scene.matrice(x, haut + volume, z, 0.995, volume, 0.995), nuance(pierre, c.q, c.r, 2));
    // Des créneaux : un bloc sur un coin sur deux.
    for (let k = v % 2; k < 6; k += 2) {
      const a = (Math.PI / 3) * k + Math.PI / 6;
      blocs.ajouter(scene.matrice(x + Math.cos(a) * 0.7, haut + volume, z + Math.sin(a) * 0.7, 0.34, 0.2, 0.34, -a), blanchir(nuance(pierre, c.q + k, c.r, 7), 0.6));
    }
    // Une torche accrochée au mur, du côté où l'on marche.
    const libre = autour.find((n) => n.dz > 0 && ['sol', 'chemin'].includes(n.type));
    if (libre && de < 7) lanterne(x + libre.dx * 0.52, haut, z + libre.dz * 0.52, volume * 0.72, true);
  } else if (type === 'batiment') {
    const maison = toitures.get(cle(c.q, c.r));
    volume = maison?.volume ?? V.batiment;
    // Une maison haute a deux étages : le mur se répète, il ne s'étire pas.
    const etages = volume > V.batiment * 1.2 ? 2 : 1;
    for (let n = 1; n <= etages; n++) k[bati?.murs ?? 'maisons'].ajouter(scene.matrice(x, haut + (volume * n) / etages, z, 0.995, volume / etages, 0.995), nuance(bati?.teinte ?? '#e9e1d0', c.q, c.r, 2));
    const commun = Boolean(maison);
    const pente = commun ? 0 : 0.8 + al() * 0.5;
    if (!commun) toits.ajouter(scene.matrice(x, haut + volume, z, 1, pente, 1), blanchir(nuance(v % 2 ? '#4a2a20' : '#3d2c2a', c.q, c.r, 4), 0.62));
    // Une porte sur une façade tournée vers nous, une cheminée, parfois une lanterne à la porte.
    const facade = autour.find((n) => n.dz > 0 && ['sol', 'chemin'].includes(n.type));
    if (facade && v % 2 === 0) {
      const ry = Math.atan2(facade.dx, facade.dz);
      boites.ajouter(scene.matrice(x + facade.dx * 0.5, haut, z + facade.dz * 0.5, 0.36, 0.66, 0.06, ry), '#2a1c12');
      boites.ajouter(scene.matrice(x + facade.dx * 0.5, haut + 0.66, z + facade.dz * 0.5, 0.46, 0.07, 0.1, ry), '#3a2a1c');
      if (de < 40) lanterne(x + facade.dx * 0.53 + Math.cos(ry) * 0.34, haut, z + facade.dz * 0.53 - Math.sin(ry) * 0.34, 0.86, true);
    }
    if (de < 55 && !commun) {
      const cx = x + 0.34;
      const cz = z - 0.22;
      blocs.ajouter(scene.matrice(cx, haut + volume + pente * 0.25, cz, 0.24, 0.62, 0.24, 0.2), nuance('#5a5046', c.q, c.r, 9));
      if (de < 30) cheminees.push({ x: cx, y: haut + volume + pente * 0.25 + 0.66, z: cz });
    }
    volume += 0.6;
  } else if (type === 'plancher') {
    // Les lattes, et parfois une poutre cassée qui dépasse.
    for (const dz of [-0.5, 0, 0.5]) boites.ajouter(scene.matrice(x, haut, z + dz, 1.66, 0.02, 0.04), '#33261a');
    const vide = autour.find((n) => n.h < h);
    if (vide && de < 22) boites.ajouter(scene.matrice(x + vide.dx * 0.4, haut, z + vide.dz * 0.4, 0.14, 0.6 + al() * 0.7, 0.14, al(), 0, (al() - 0.5) * 0.3), '#3a2a1c');
  } else if (type === 'toit') {
    // Des rangs de tuiles qui dépassent, et de loin en loin une lucarne ou des planches de couvreur.
    for (const dz of [-0.56, -0.18, 0.2, 0.58]) boites.ajouter(scene.matrice(x, haut, z + dz, 1.5 - Math.abs(dz) * 0.5, 0.045, 0.1), nuance(melanger(bati?.toit ?? '#5a3630', scene.encre, 0.3), c.q, c.r, 3));
    if (de < 9) boites.ajouter(scene.matrice(x + 0.3, haut, z - 0.3, 0.5, 0.06, 0.9, 0.2), '#6a4a2a');
  } else if (type === 'terrasse') {
    // Un pot, un banc de mousse, une amphore : la terrasse est habitée.
    if (de < 10) {
      tonneaux.ajouter(scene.matrice(x + 0.48, haut, z - 0.3, 0.9, 0.6, 0.9), nuance('#8a5a3c', c.q, c.r, 4));
      feuillages.ajouter(scene.matrice(x + 0.48, haut + 0.38, z - 0.3, 0.2, 0.2, 0.2, al() * TAU), blanchir(nuance(couleurFeuillu ?? '#4a4636', c.q, c.r, 5), 0.4));
    } else if (de < 14) lanterne(x + 0.5, haut, z - 0.4, 1.1);
  } else if (type === 'escalier') {
    // Trois marches qui montent vers la case la plus haute.
    const vers = autour.toSorted((m, n) => n.h - m.h)[0];
    const ry = vers ? Math.atan2(vers.dx, vers.dz) : 0;
    const [cx, cz] = [Math.sin(ry), Math.cos(ry)];
    for (let i = 0; i < 3; i++) boites.ajouter(scene.matrice(x + cx * (i * 0.34 - 0.2), haut, z + cz * (i * 0.34 - 0.2), 1.25, 0.12 * (i + 1), 0.34, ry), nuance('#8a7f6a', c.q, c.r + i, 4));
    rebords.ajouter(scene.matrice(x + cx * 0.3, haut + 0.36, z + cz * 0.3, 1.2, 0.025, 0.05, ry), R.hauteurs.echelle);
  } else if (type === 'cheminee') {
    blocs.ajouter(scene.matrice(x, haut, z, 0.62, 0.95, 0.5), nuance('#7a5244', c.q, c.r, 2));
    blocs.ajouter(scene.matrice(x, haut + 0.95, z, 0.74, 0.12, 0.62), nuance('#5a5046', c.q, c.r, 3));
    if (de < 45) cheminees.push({ x, y: haut + 1.15, z });
    volume = 1;
  } else if (type === 'pilier') {
    blocs.ajouter(scene.matrice(x, haut, z, 0.42, 2.05, 0.42), nuance('#6a4a2e', c.q, c.r, 2));
    blocs.ajouter(scene.matrice(x, haut, z, 0.62, 0.3, 0.62), nuance(pierre, c.q, c.r, 3));
    volume = 1;
  } else if (type === 'banc') {
    const ry = [0, Math.PI / 2][v % 2];
    boites.ajouter(scene.matrice(x, haut + 0.26, z, 1.3, 0.08, 0.36, ry), nuance('#6a4a2a', c.q, c.r, 2));
    boites.ajouter(scene.matrice(x - Math.sin(ry) * 0.18, haut + 0.32, z - Math.cos(ry) * 0.18, 1.3, 0.34, 0.06, ry), nuance('#5a3f24', c.q, c.r, 3));
    for (const d of [-0.5, 0.5]) boites.ajouter(scene.matrice(x + Math.cos(ry) * d, haut, z - Math.sin(ry) * d, 0.08, 0.28, 0.32, ry), '#3a2a1c');
  } else if (type === 'tombe') {
    const ry = (al() - 0.5) * 0.3;
    const teinte = nuance('#857d6e', c.q, c.r, 2);
    boites.ajouter(scene.matrice(x, haut, z + 0.2, 0.62, 0.1, 0.95, ry), nuance('#4a4234', c.q, c.r, 3));
    boites.ajouter(scene.matrice(x, haut, z - 0.32, 0.56, 0.62, 0.14, ry, (al() - 0.5) * 0.24), teinte);
    if (v % 2) {
      boites.ajouter(scene.matrice(x, haut + 0.62, z - 0.32, 0.1, 0.36, 0.1, ry), teinte);
      boites.ajouter(scene.matrice(x, haut + 0.76, z - 0.32, 0.34, 0.1, 0.1, ry), teinte);
    }
    volume = 0.5;
  } else if (type === 'puits') {
    tonneaux.ajouter(scene.matrice(x, haut, z, 3.4, 1.05, 3.4), nuance(pierre, c.q, c.r, 2));
    tonneaux.ajouter(scene.matrice(x, haut + 0.12, z, 2.7, 0.84, 2.7), '#10151a');
    for (const dx of [-0.6, 0.6]) boites.ajouter(scene.matrice(x + dx, haut, z, 0.1, 1.5, 0.1), '#3a2a1c');
    boites.ajouter(scene.matrice(x, haut + 1.3, z, 1.2, 0.09, 0.09), '#3a2a1c');
    toits.ajouter(scene.matrice(x, haut + 1.5, z, 0.78, 0.5, 0.78), blanchir(nuance('#5a3630', c.q, c.r, 4), 0.62));
    volume = 0.6;
  } else if (type === 'statue') {
    // Un fondateur sur son socle, usé, une main en moins.
    const teinte = nuance('#8f8a7c', c.q, c.r, 2);
    blocs.ajouter(scene.matrice(x, haut, z, 0.95, 0.55, 0.95), nuance(pierre, c.q, c.r, 3));
    blocs.ajouter(scene.matrice(x, haut + 0.55, z, 0.46, 0.95, 0.36, 0.2), teinte);
    roches.ajouter(scene.matrice(x, haut + 1.66, z, 0.2, 0.24, 0.2, 0.4), teinte);
    boites.ajouter(scene.matrice(x + 0.36, haut + 1.2, z + 0.1, 0.4, 0.14, 0.14, 0.2, 0, 0.5), teinte);
    volume = 0.9;
  } else if (type === 'brasero') {
    tonneaux.ajouter(scene.matrice(x, haut, z, 2.1, 1.2, 2.1), nuance('#3a3632', c.q, c.r, 2));
    roches.ajouter(scene.matrice(x, haut + 0.55, z, 0.3, 0.16, 0.3, al() * TAU), '#c8541e');
    lanterne(x, haut + 0.1, z, 0.62, true);
    volume = 0.4;
  } else if (type === 'etal') {
    garnirEtal(scene, { boites, tonneaux, x, haut, z, v, de, al, nuance: (couleur, sel) => nuance(couleur, c.q, c.r, sel) });
  } else if (type === 'fontaine') {
    tonneaux.ajouter(scene.matrice(x, haut, z, 4.2, 0.95, 4.2), nuance(pierre, c.q, c.r, 2));
    tonneaux.ajouter(scene.matrice(x, haut + 0.1, z, 3.5, 0.82, 3.5), glace ? '#a9c0c8' : '#2c4c60');
    tonneaux.ajouter(scene.matrice(x, haut, z, 0.9, 2.6, 0.9), nuance(pierre, c.q, c.r, 5));
    roches.ajouter(scene.matrice(x, haut + 1.2, z, 0.24, 0.2, 0.24, 0.4), nuance('#8a8172', c.q, c.r, 6));
    volume = 0.45;
  } else if (type === 'palissade') {
    scene.planterPieux(pieux, pointes, x, haut, z, al, V.palissade);
    volume = V.palissade;
  } else if (type === 'rocher') {
    roches.ajouter(scene.matrice(x + (al() - 0.5) * 0.2, haut + 0.24, z + (al() - 0.5) * 0.2, 0.66, 0.5 + al() * 0.16, 0.56, al() * TAU, al() * 0.5), blanchir(nuance('#6f685a', c.q, c.r, 2), 0.25));
    roches.ajouter(scene.matrice(x + 0.5, haut + 0.1, z + 0.32, 0.24, 0.2, 0.22, al() * TAU), nuance('#5f584c', c.q, c.r, 5));
    if (v === 1) roches.ajouter(scene.matrice(x - 0.46, haut + 0.07, z + 0.4, 0.16, 0.13, 0.15, al() * TAU), nuance('#665e50', c.q, c.r, 6));
    volume = V.rocher;
  } else if (type === 'muret') {
    // Sur un étage, un pan de façade resté debout du côté du vide.
    const vide = h > R.bati.marche ? autour.filter((n) => n.h < h).sort((m, n) => m.h - n.h || n.dz - m.dz)[0] : null;
    const ry = vide ? Math.atan2(vide.dx, vide.dz) : [0, Math.PI / 3, -Math.PI / 3][v % 3];
    if (vide) {
      boites.ajouter(scene.matrice(x + vide.dx * 0.42, haut, z + vide.dz * 0.42, 1.02, V.muret * 1.5, 0.12, ry), nuance('#cfc3a8', c.q, c.r, 2));
      boites.ajouter(scene.matrice(x + vide.dx * 0.42, haut + V.muret * 1.5, z + vide.dz * 0.42, 1.06, 0.07, 0.16, ry), '#33261a');
      volume = V.muret;
    } else {
    boites.ajouter(scene.matrice(x, haut, z, 1.62, V.muret, 0.42, ry), nuance(pierre, c.q, c.r, 2));
    // Deux pierres dépassent : le muret est fait de moellons, pas d'un bloc.
    boites.ajouter(scene.matrice(x + Math.cos(ry) * 0.4, haut + V.muret, z - Math.sin(ry) * 0.4, 0.4, 0.1, 0.36, ry), nuance(pierre, c.q, c.r, 5));
    boites.ajouter(scene.matrice(x - Math.cos(ry) * 0.45, haut + V.muret, z + Math.sin(ry) * 0.45, 0.3, 0.07, 0.34, ry), nuance(pierre, c.q, c.r, 6));
    volume = V.muret;
    }
  } else if (type === 'arbre') {
    const ax = x + (al() - 0.5) * 0.5;
    const az = z - 0.34;
    if (v === 3 || (v === 1 && !couleurFeuillu)) {
      // Un arbre mort ou nu : un tronc, deux branches.
      troncs.ajouter(scene.matrice(ax, haut, az, 1.2, 1.9, 1.2, 0, 0, (al() - 0.5) * 0.2), '#3a2e24');
      troncs.ajouter(scene.matrice(ax, haut + 1.05, az, 0.6, 0.8, 0.6, 0, 0, 0.95), '#3a2e24');
      troncs.ajouter(scene.matrice(ax, haut + 1.4, az, 0.5, 0.6, 0.5, 0, 0, -0.85), '#3a2e24');
    } else if (v === 1) {
      // Un feuillu : un tronc épais, trois masses de feuilles.
      const g = 0.9 + al() * 0.35;
      troncs.ajouter(scene.matrice(ax, haut, az, 1.3, 1.2 * g, 1.3), '#3b2d21');
      feuillages.ajouter(scene.matrice(ax, haut + 1.5 * g, az, 0.62 * g, 0.5 * g, 0.6 * g, al() * TAU), nuance(couleurFeuillu, c.q, c.r, 2));
      feuillages.ajouter(scene.matrice(ax + 0.34 * g, haut + 1.22 * g, az + 0.1, 0.42 * g, 0.36 * g, 0.4 * g, al() * TAU), nuance(melanger(couleurFeuillu, scene.encre, 0.18), c.q, c.r, 5));
      feuillages.ajouter(scene.matrice(ax - 0.32 * g, haut + 1.3 * g, az - 0.06, 0.4 * g, 0.34 * g, 0.4 * g, al() * TAU), nuance(eclaircir(couleurFeuillu, 0.08), c.q, c.r, 6));
    } else {
      const g = 0.85 + al() * 0.4;
      troncs.ajouter(scene.matrice(ax, haut, az, 1, 1.05 * g, 1), '#3b2d21');
      sapins.ajouter(scene.matrice(ax, haut + 0.75 * g, az, 0.6 * g, 1.05 * g, 0.6 * g, al() * TAU), nuance(couleurSapin, c.q, c.r, 2));
      sapins.ajouter(scene.matrice(ax, haut + 1.35 * g, az, 0.43 * g, 0.9 * g, 0.43 * g, al() * TAU), nuance(eclaircir(couleurSapin, 0.06), c.q, c.r, 5));
      if (neige) sapins.ajouter(scene.matrice(ax, haut + 1.78 * g, az, 0.25 * g, 0.49 * g, 0.25 * g, al() * TAU), '#e4e9ee');
    }
    // Le sous-bois : quelques herbes, un champignon ou une souche.
    if (!neige) for (let k = 0; k < 3; k++) lames.ajouter(scene.matrice(x + 0.42 + k * 0.08, haut, z + 0.3, 0.8, 0.2 + al() * 0.14, 0.8, 0, 0, (k - 1) * 0.3), couleurHerbe);
    if (de < 14) troncs.ajouter(scene.matrice(x - 0.5, haut, z + 0.34, 1.5, 0.2, 1.5), '#4a3a2a');
  } else if (type === 'roseaux') {
    for (let k = 0; k < 7; k++) {
      const a = al() * TAU;
      const d = 0.15 + al() * 0.5;
      lames.ajouter(scene.matrice(x + Math.cos(a) * d, haut, z + Math.sin(a) * d, 1, 0.55 + al() * 0.5, 1, 0, (al() - 0.5) * 0.3, (al() - 0.5) * 0.3), nuance(neige ? '#9a9a7a' : '#7c8046', k, c.q + c.r, 6));
    }
  } else if (type === 'ruine') {
    for (let k = 0; k < 4; k++) {
      const a = al() * TAU;
      const d = 0.2 + al() * 0.45;
      const t = 0.1 + al() * 0.1;
      roches.ajouter(scene.matrice(x + Math.cos(a) * d, haut + t * 0.5, z + Math.sin(a) * d, t * 1.3, t, t * 1.1, al() * TAU), nuance('#6a6152', k, c.q + c.r, 6));
    }
    if (v < 2) boites.ajouter(scene.matrice(x - 0.1, haut, z - 0.42, 0.95, 0.45 + al() * 0.6, 0.3, (al() - 0.5) * 0.5), nuance(pierre, c.q, c.r, 2));
    if (de < 34) {
      // Une tombe : une dalle dressée et sa croix.
      const tx = x + 0.38;
      const tz = z + 0.1;
      const ry = (al() - 0.5) * 0.5;
      boites.ajouter(scene.matrice(tx, haut, tz, 0.3, 0.42, 0.09, ry, 0, (al() - 0.5) * 0.16), nuance('#7a7264', c.q, c.r, 9));
      boites.ajouter(scene.matrice(tx, haut + 0.42, tz, 0.08, 0.2, 0.07, ry), '#7a7264');
      boites.ajouter(scene.matrice(tx, haut + 0.5, tz, 0.2, 0.06, 0.07, ry), '#7a7264');
    } else if (de < 46) {
      // Un fût de colonne brisée.
      tonneaux.ajouter(scene.matrice(x + 0.4, haut, z + 0.2, 0.9, 1.5 + al(), 0.9), nuance('#8a8172', c.q, c.r, 9));
    }
  } else if (type === 'pont') {
    for (const dz of [-0.5, 0, 0.5]) boites.ajouter(scene.matrice(x, haut, z + dz, 1.7, 0.03, 0.05), '#33261a');
    // Un garde-corps de part et d'autre, là où il y a de l'eau.
    for (const n of autour) {
      if (!n.type.startsWith('eau')) continue;
      const bx = x + n.dx * 0.46;
      const bz = z + n.dz * 0.46;
      boites.ajouter(scene.matrice(bx, haut, bz, 0.07, 0.42, 0.07), '#3a2a1c');
      boites.ajouter(scene.matrice(bx, haut + 0.36, bz, 0.9, 0.06, 0.06, Math.atan2(n.dx, n.dz) + Math.PI / 2), '#4a3626');
    }
  } else if ((type === 'eau' || type === 'eau-profonde') && !gelee) {
    // Quelques joncs au bord de l'eau, près de la rive.
    if (type === 'eau' && de < 16 && autour.some((n) => !n.type.startsWith('eau'))) {
      for (let k = 0; k < 4; k++) lames.ajouter(scene.matrice(x + (al() - 0.5) * 0.9, haut, z + (al() - 0.5) * 0.9, 0.8, 0.4 + al() * 0.3, 0.8, 0, 0, (al() - 0.5) * 0.3), '#6a7040');
    }
  } else if (type === 'sol' || type === 'chemin') {
    const maison = pres('batiment');
    const bx = maison ? x + maison.dx * 0.34 : x;
    const bz = maison ? z + maison.dz * 0.34 : z;
    if (maison && de < 12) {
      // Deux tonneaux contre le mur.
      tonneaux.ajouter(scene.matrice(bx, haut, bz, 1, 1, 1, al() * TAU), nuance('#6a4a2a', c.q, c.r, 9));
      tonneaux.ajouter(scene.matrice(bx + 0.34, haut, bz + 0.12, 0.85, 0.9, 0.85, al() * TAU), nuance('#5a3f24', c.q, c.r, 10));
    } else if (maison && de < 22) {
      // Des caisses empilées.
      boites.ajouter(scene.matrice(bx, haut, bz, 0.4, 0.36, 0.4, al()), nuance('#8a6a3c', c.q, c.r, 9));
      boites.ajouter(scene.matrice(bx + 0.06, haut + 0.36, bz, 0.3, 0.26, 0.3, al()), nuance('#7a5c32', c.q, c.r, 10));
    } else if (maison && de < 31) {
      // Un tas de bûches.
      for (let k = 0; k < 5; k++) buches.ajouter(scene.matrice(bx + (k % 3) * 0.02, haut + 0.07 + (k > 2 ? 0.13 : 0), bz - 0.14 + (k % 3) * 0.14 + (k > 2 ? 0.07 : 0), 1, 1, 1, Math.atan2(maison.dz, maison.dx) + Math.PI / 2), nuance('#6b4e2e', c.q + k, c.r, 9));
    } else if (type === 'chemin' && de < 8) {
      lanterne(x + 0.5, haut, z - 0.42, 1.2);
    } else if (de < 5) {
      // Un buisson.
      feuillages.ajouter(scene.matrice(x + 0.42, haut + 0.16, z - 0.36, 0.3, 0.2, 0.26, al() * TAU), blanchir(nuance(couleurFeuillu ?? '#4a4636', c.q, c.r, 9), 0.4));
      feuillages.ajouter(scene.matrice(x + 0.62, haut + 0.12, z - 0.2, 0.2, 0.15, 0.18, al() * TAU), blanchir(nuance(couleurSapin, c.q, c.r, 10), 0.4));
    } else if (de < 8 && pres('arbre')) {
      // Une souche.
      troncs.ajouter(scene.matrice(x + 0.46, haut, z + 0.3, 1.6, 0.22, 1.6), '#4a3a2a');
    } else if (de < 10) {
      // Des ossements : un crâne et deux os.
      roches.ajouter(scene.matrice(x - 0.46, haut + 0.07, z + 0.36, 0.09, 0.08, 0.1, al() * TAU), '#cfc6b0');
      boites.ajouter(scene.matrice(x - 0.3, haut, z + 0.44, 0.22, 0.035, 0.04, al() * TAU), '#cfc6b0');
      boites.ajouter(scene.matrice(x - 0.36, haut, z + 0.5, 0.18, 0.035, 0.04, al() * TAU), '#bdb49e');
    } else if (v === 2) {
      // Un caillou ou une touffe d'herbe, de loin en loin.
      if (al() < 0.5) roches.ajouter(scene.matrice(x + (al() - 0.5), haut + 0.03, z + (al() - 0.5) * 0.8, 0.1, 0.07, 0.09, al() * TAU), '#5a5348');
      else for (let k = 0; k < 3; k++) lames.ajouter(scene.matrice(x + 0.3 + k * 0.07, haut, z + 0.2, 0.8, 0.22 + al() * 0.12, 0.8, 0, 0, (k - 1) * 0.3), couleurHerbe);
    } else if (type === 'sol' && v === 0 && !neige && scene.ambiance.saison === 'printemps') {
      // Au printemps, quelques fleurs.
      for (let k = 0; k < 3; k++) roches.ajouter(scene.matrice(x - 0.5 + k * 0.12, haut + 0.05, z + 0.42 - k * 0.05, 0.035, 0.035, 0.035), k % 2 ? '#e8d870' : '#d8a0c0');
    }
  }
  return volume;
}
