// Les bâtisses de la scène en 3D (quartiers en ruine, 12 décembre) : les murs et les couleurs de chacune
// d'après le plan du quartier (carte.batis), les toits à deux pentes posés sur toute une maison, la
// charpente de celles qui l'ont perdu, ce qui la fait reconnaître de loin (les ailes du moulin, la croix
// du clocher, la bannière de la tour, la charpente de la halle), les étals et les caisses des rues.
// Comme la scène, ce fichier ne connaît aucune règle : il dessine les types de cases de la carte.

import { toutesLesCases, centre, cle, versAxial, voisins } from '../core/hex.js';
import { typeCase, hauteurCase } from '../core/carte.js';
import { hacher } from './variantes.js';

const PLUS_PETITE = 4; // en dessous de ce nombre de cases, chaque case garde son petit toit

/** Le pignon : un prisme à deux pentes, posé sur le sol, large de 1, profond de 1, haut de 1. */
export function geometriesDesToits(T) {
  const g = new T.BufferGeometry();
  const pointes = [
    // Les deux pentes, puis les deux pignons.
    -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 0, -0.5, 1, 0,
    0.5, 0, -0.5, -0.5, 0, -0.5, -0.5, 1, 0, 0.5, 0, -0.5, -0.5, 1, 0, 0.5, 1, 0,
    0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0,
    -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0,
  ];
  const images = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 0.3, 0, 0.15, 0.3, 0, 0, 0.3, 0, 0.15, 0.3];
  g.setAttribute('position', new T.Float32BufferAttribute(pointes, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(images, 2));
  g.computeVertexNormals();
  return { pignon: g };
}

/** La texture des tuiles : des rangs d'écailles, quelques-unes manquantes. */
export const peindreTuiles = (encre) => (ctx, L, H) => {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, L, H);
  const rangs = 9;
  const pas = L / 12;
  for (let j = 0; j < rangs; j++) {
    const y = (j * H) / rangs;
    for (let i = -1; i < 13; i++) {
      const x = i * pas + (j % 2 ? pas / 2 : 0);
      const sort = (i * 73 + j * 151 + 400) % 17;
      ctx.fillStyle = `${encre}${sort < 2 ? 0.5 : 0.04 + (sort % 5) * 0.04})`;
      ctx.fillRect(x, y, pas, H / rangs);
      ctx.strokeStyle = `${encre}0.5)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + H / rangs);
      ctx.stroke();
    }
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(L, y);
    ctx.stroke();
  }
};

// Les murs d'une bâtisse : le lot d'objets qui les porte, et leurs enduits possibles.
const ENDUITS = ['#d9cfb9', '#c9a878', '#b98a72', '#a9b09a', '#9fa9b4', '#cdbf8f'];
const BRIQUES = ['#a8644c', '#96584a', '#b07a58'];
const BOIS = ['#8a6a48', '#75583c', '#9a7a56'];
const PIERRES = ['#7a7062', '#6b6152', '#7f7a70'];
const TOITS = ['#7a4432', '#6a3c38', '#50505e', '#735238', '#4f5a4c'];
const MURS = {
  tour: [['murs', PIERRES]], aqueduc: [['murs', PIERRES]], chapelle: [['murs', ['#8a8274', '#7f7a70']]], moulin: [['maisons', ['#e2dac6', '#d9cfb9']]],
  grenier: [['bardages', BOIS]], halle: [['bardages', BOIS]], atelier: [['briques', BRIQUES], ['murs', PIERRES]],
  gradins: [['murs', PIERRES], ['maisons', ENDUITS], ['briques', BRIQUES]], jardin: [['murs', PIERRES]], cimetiere: [['murs', PIERRES]],
};
const PARTOUT = [['maisons', ENDUITS], ['maisons', ENDUITS], ['briques', BRIQUES], ['bardages', BOIS]];

/** Le plan du quartier : Map clé de case → { genre, murs, teinte, toit, sort, c0, c1, l0, l1 }. */
export function planDesBatisses(carte) {
  const plan = new Map();
  for (const b of carte.batis ?? []) {
    const sort = hacher(b.c0, b.l0, 13);
    const choix = MURS[b.genre] ?? PARTOUT;
    const [murs, teintes] = choix[sort % choix.length];
    const bati = { ...b, sort, murs, teinte: teintes[(sort >>> 4) % teintes.length], toit: TOITS[(sort >>> 8) % TOITS.length] };
    for (let l = b.l0; l <= b.l1; l++) for (let c = b.c0; c <= b.c1; c++) {
      const a = versAxial(c, l);
      plan.set(cle(a.q, a.r), bati);
    }
  }
  return plan;
}

/**
 * Les maisons debout de la carte : Map clé de case → { x0, x1, z0, z1, q, r, volume } (la même pour toute
 * la maison). `base` : la hauteur d'un mur ; une grande maison sur deux a un étage de plus.
 */
export function maisonsEntieres(carte, base) {
  const res = new Map();
  for (const c of toutesLesCases(carte)) {
    if (typeCase(carte, c.q, c.r) !== 'batiment' || res.has(cle(c.q, c.r))) continue;
    const groupe = [];
    const vus = new Set([cle(c.q, c.r)]);
    const file = [c];
    while (file.length) {
      const k = file.pop();
      groupe.push(k);
      for (const v of voisins(k.q, k.r)) {
        if (vus.has(cle(v.q, v.r)) || typeCase(carte, v.q, v.r) !== 'batiment') continue;
        vus.add(cle(v.q, v.r));
        file.push(v);
      }
    }
    if (groupe.length < PLUS_PETITE) continue;
    const points = groupe.map((k) => centre(k.q, k.r, 1));
    const maison = {
      q: c.q, r: c.r, volume: base * (groupe.length >= 9 ? [1, 1.35, 1.6][hacher(c.q, c.r, 21) % 3] : 1),
      x0: Math.min(...points.map((p) => p.x)) - 0.95, x1: Math.max(...points.map((p) => p.x)) + 0.95,
      z0: Math.min(...points.map((p) => p.y)) - 1.1, z1: Math.max(...points.map((p) => p.y)) + 1.1,
    };
    for (const k of groupe) res.set(cle(k.q, k.r), maison);
  }
  return res;
}

const ARDOISES = ['#6b3a2a', '#5a3630', '#4a4650', '#63452f'];

/** Le toit d'une maison, ou sa charpente à nu. */
export function couvrirMaison(scene, { pignons, boites, blocs, cheminees, m, nuance, blanchir }) {
  const x = (m.x0 + m.x1) / 2;
  const z = (m.z0 + m.z1) / 2;
  const large = m.x1 - m.x0;
  const profond = m.z1 - m.z0;
  const long = large >= profond;
  const [faite, portee] = long ? [large, profond] : [profond, large];
  const pente = Math.min(2.1, portee * 0.34);
  const ry = long ? 0 : Math.PI / 2;
  const sort = Math.abs(m.q * 31 + m.r * 17);
  const bas = m.volume;
  if (sort % 3 !== 0) {
    pignons.ajouter(scene.matrice(x, bas, z, faite, pente, portee, ry), blanchir(nuance(ARDOISES[sort % ARDOISES.length], m.q, m.r, 4), 0.6));
    const d = faite * 0.28;
    const cx = x + (long ? d : 0);
    const cz = z + (long ? -0.3 : d);
    blocs.ajouter(scene.matrice(cx, bas + pente * 0.5, cz, 0.36, pente * 0.5 + 0.45, 0.36), nuance('#5a5046', m.q, m.r, 9));
    if (sort % 2) cheminees.push({ x: cx, y: bas + pente + 0.5, z: cz });
    return;
  }
  // La charpente : la faîtière, et des chevrons dont certains manquent.
  const poutre = '#2f2318';
  boites.ajouter(scene.matrice(x, bas, z, faite * 0.98, 0.06, portee * 0.96, ry), '#171310');
  boites.ajouter(scene.matrice(x, bas + pente - 0.1, z, faite * 0.7, 0.12, 0.12, ry), poutre);
  const demi = portee / 2;
  const oblique = Math.atan2(pente, demi);
  const longueur = Math.hypot(pente, demi);
  for (let k = 0, n = Math.max(3, Math.round(faite / 1.3)); k <= n; k++) {
    const le = -faite / 2 + 0.15 + (k * (faite - 0.3)) / n;
    for (const cote of [-1, 1]) {
      if ((sort + k * 5 + cote) % 4 === 0) continue;
      const mx = long ? x + le : x + cote * (demi / 2);
      const mz = long ? z + cote * (demi / 2) : z + le;
      const m4 = long ? scene.matrice(mx, bas + pente / 2, mz, 0.1, 0.1, longueur, 0, cote * oblique) : scene.matrice(mx, bas + pente / 2, mz, longueur, 0.1, 0.1, 0, 0, -cote * oblique);
      boites.ajouter(m4, poutre);
    }
  }
}

const TOILES = ['#7a2f28', '#3f5a4a', '#8a6a2c', '#4a4a66'];

/** Un étal et son auvent, une pile de caisses, ou une charrette versée. */
export function garnirEtal(scene, { boites, tonneaux, x, haut, z, v, de, al, nuance }) {
  const ry = (al() - 0.5) * 0.5;
  const bois = nuance('#6a4a2a', 9);
  if (v === 0) {
    boites.ajouter(scene.matrice(x, haut + 0.3, z, 1.3, 0.07, 0.6, ry), bois);
    for (const [dx, dz] of [[-0.58, -0.24], [0.58, -0.24], [-0.58, 0.24], [0.58, 0.24]]) {
      const c = Math.cos(ry);
      const s = Math.sin(ry);
      boites.ajouter(scene.matrice(x + dx * c + dz * s, haut, z - dx * s + dz * c, 0.07, dz < 0 ? 1.15 : 0.95, 0.07, ry), '#3a2a1c');
    }
    boites.ajouter(scene.matrice(x, haut + 1.02, z, 1.5, 0.05, 0.85, ry, 0.22), nuance(TOILES[Math.floor(de) % TOILES.length], 4));
    boites.ajouter(scene.matrice(x - 0.25, haut + 0.37, z, 0.3, 0.14, 0.3, ry + 0.3), nuance('#8a6a3a', 5));
    return;
  }
  if (v === 1) {
    boites.ajouter(scene.matrice(x - 0.28, haut, z - 0.1, 0.56, 0.48, 0.52, ry), bois);
    boites.ajouter(scene.matrice(x + 0.32, haut, z + 0.08, 0.5, 0.42, 0.5, ry + 0.4), nuance('#5a3f24', 5));
    boites.ajouter(scene.matrice(x - 0.12, haut + 0.48, z - 0.06, 0.42, 0.36, 0.42, ry + 0.8), nuance('#7a5730', 6));
    tonneaux.ajouter(scene.matrice(x + 0.1, haut, z + 0.48, 1, 1, 1, al()), nuance('#5a3f24', 10));
    return;
  }
  // Une charrette versée : le plateau penché et ses deux roues.
  boites.ajouter(scene.matrice(x, haut + 0.22, z, 1.35, 0.08, 0.75, ry, 0.35), bois);
  for (const dz of [-0.42, 0.42]) boites.ajouter(scene.matrice(x, haut + 0.34 - dz * 0.36, z + dz, 1.35, 0.22, 0.05, ry, 0.35), nuance('#5a3f24', 5));
  for (const dx of [-0.35, 0.4]) tonneaux.ajouter(scene.matrice(x + dx, haut + 0.32, z + 0.52, 1.7, 0.18, 1.7, 0, Math.PI / 2), '#3a2a1c');
}

// ---------- Ce qui fait reconnaître une bâtisse ----------

const POUTRE = '#3a2a1c';

/** La place d'une case du lot, en colonne et en ligne, avec la hauteur de son sol à l'écran. */
function placeDe(carte, c, l, hm) {
  const a = versAxial(c, l);
  const p = centre(a.q, a.r, 1);
  const h = hauteurCase(carte, a.q, a.r);
  return { c, l, x: p.x, z: p.y, h, y: h * hm, type: typeCase(carte, a.q, a.r) };
}

/** Une bannière : sa hampe et son étoffe en deux pans. */
function banniere(scene, { boites, ailes, x, y, z, couleur, haut = 1.9 }) {
  boites.ajouter(scene.matrice(x, y, z, 0.07, haut, 0.07), '#2a2118');
  ailes.ajouter(scene.matrice(x + 0.36, y + haut - 0.5, z, 0.66, 0.42, 0.03, -0.18), couleur);
  ailes.ajouter(scene.matrice(x + 0.82, y + haut - 0.44, z - 0.06, 0.34, 0.26, 0.03, 0.3), couleur);
}

const COULEURS_DE_BANNIERE = ['#8c2f28', '#31506a', '#7a6426', '#4c5f3a'];

/** Le décor propre à une bâtisse, posé une fois sur tout son lot. */
export function orner(scene, o) {
  const { b, carte, hm, V, boites, ailes, blocs, tonneaux, lanterne, cheminees, nuance } = o;
  const cases = [];
  for (let l = b.l0; l <= b.l1; l++) for (let c = b.c0; c <= b.c1; c++) cases.push(placeDe(carte, c, l, hm));
  const sommet = Math.max(...cases.map((k) => k.h));
  const enHaut = cases.filter((k) => k.h === sommet);
  const devant = (liste) => liste.toSorted((m, n) => n.z - m.z || m.x - n.x);
  if (b.genre === 'tour' && sommet >= 4) {
    const coin = enHaut.filter((k) => k.type === 'muret').sort((m, n) => m.z - n.z)[0] ?? enHaut[0];
    banniere(scene, { boites, ailes, x: coin.x, y: coin.y, z: coin.z, couleur: COULEURS_DE_BANNIERE[b.sort % 4], haut: 2.1 });
  } else if (b.genre === 'aqueduc') {
    // Une arcade aveugle sur chaque face : un pilier à chaque jointure, une arche d'ombre entre deux, une
    // corniche dessous le passage. On ne passe pas sous les arches, elles sont murées.
    for (const k of cases) {
      const teinte = (n) => nuance(PIERRES[b.sort % PIERRES.length], k.c, k.l, n);
      const [large, retrait] = [1.12, 0.5];
      for (const face of [-1, 1]) {
        const z = k.z + face * 0.93;
        const cintre = Math.max(0.5, k.y - retrait - large / 2);
        boites.ajouter(scene.matrice(k.x, 0, z + face * 0.06, large, cintre, 0.05), '#17130f');
        tonneaux.ajouter(scene.matrice(k.x, cintre, z + face * 0.06 - 0.025, large / 0.4, 0.12, large / 0.4, 0, Math.PI / 2), '#17130f');
        blocs.ajouter(scene.matrice(k.x, k.y - 0.3, z, 1.74, 0.26, 0.36), teinte(4));
        for (const bout of k.c === b.c1 ? [-1, 1] : [-1]) blocs.ajouter(scene.matrice(k.x + bout * 0.866, 0, z - face * 0.05, 0.46, k.y - 0.3, 0.42), teinte(5));
      }
    }
  } else if (b.genre === 'moulin' && sommet >= 4) {
    // Les ailes tournent le dos à la lune : une croix de toile sur la façade, devant.
    const f = devant(enHaut);
    const bas = f.filter((k) => k.z > f[0].z - 0.1);
    const x = bas.reduce((s, k) => s + k.x, 0) / bas.length;
    const [y, z] = [f[0].y - 0.25, f[0].z + 1.12];
    tonneaux.ajouter(scene.matrice(x, y, z - 0.3, 0.9, 1.2, 0.9, 0, Math.PI / 2), POUTRE);
    for (let i = 0; i < 4; i++) {
      const a = 0.45 + (i * Math.PI) / 2;
      const [cx, cy] = [Math.cos(a), Math.sin(a)];
      boites.ajouter(scene.matrice(x + cx * 0.05, y + cy * 0.05, z, 0.08, 2.3, 0.08, 0, 0, a - Math.PI / 2), POUTRE);
      ailes.ajouter(scene.matrice(x + cx * 0.75 - cy * 0.24, y + cy * 0.75 + cx * 0.24, z + 0.03, 0.44, 1.45, 0.03, 0, 0, a - Math.PI / 2), '#cfc3a4');
    }
  } else if (b.genre === 'chapelle') {
    // Le clocher : quatre poteaux, une cloche, une croix. La nef garde ses arcs, sans son toit.
    if (sommet < 5) return;
    const cx = enHaut.reduce((s, k) => s + k.x, 0) / enHaut.length;
    const cz = Math.min(...enHaut.map((k) => k.z));
    const y = enHaut[0].y;
    for (const dx of [-0.75, 0.75]) blocs.ajouter(scene.matrice(cx + dx, y, cz - 0.5, 0.2, 2.2, 0.2), nuance('#7f7a70', b.c0, b.l0, 3));
    blocs.ajouter(scene.matrice(cx, y + 2.2, cz - 0.5, 1.9, 0.18, 0.34), nuance('#8a8274', b.c0, b.l0, 4));
    tonneaux.ajouter(scene.matrice(cx, y + 1.55, cz - 0.5, 1.5, 1.2, 1.5), '#8a6a34');
    boites.ajouter(scene.matrice(cx, y + 2.38, cz - 0.5, 0.1, 0.95, 0.1), '#2a2118');
    boites.ajouter(scene.matrice(cx, y + 2.95, cz - 0.5, 0.5, 0.1, 0.1), '#2a2118');
    const nef = cases.filter((k) => k.type === 'mur' && k.h === 0);
    for (const m of nef) {
      const n = nef.find((k) => (k.c === m.c && k.l > m.l + 1) || (k.l === m.l && k.c > m.c + 1));
      if (!n || (m.c + m.l) % 2) continue;
      const d = Math.hypot(n.x - m.x, n.z - m.z);
      const ry = -Math.atan2(n.z - m.z, n.x - m.x);
      boites.ajouter(scene.matrice((m.x + n.x) / 2, V.mur + 1.05, (m.z + n.z) / 2, d, 0.14, 0.14, ry), nuance('#7a7062', m.c, m.l, 3));
      for (const p of [m, n]) boites.ajouter(scene.matrice(p.x, V.mur, p.z, 0.18, 1.1, 0.18, ry), nuance('#7a7062', p.c, p.l, 3));
    }
  } else if (b.genre === 'halle') {
    // La charpente sans ses tuiles : des poteaux, les sablières, la faîtière et des chevrons.
    const pieds = cases.filter((k) => k.type === 'pilier');
    if (pieds.length < 4) return;
    const [x0, x1, z0, z1] = [Math.min(...pieds.map((k) => k.x)), Math.max(...pieds.map((k) => k.x)), Math.min(...pieds.map((k) => k.z)), Math.max(...pieds.map((k) => k.z))];
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const y = 2.05;
    for (const bz of [z0, z1]) boites.ajouter(scene.matrice(x, y, bz, x1 - x0 + 0.6, 0.12, 0.12), POUTRE);
    boites.ajouter(scene.matrice(x, y + 0.85, z, x1 - x0 + 0.6, 0.12, 0.12), POUTRE);
    const demi = (z1 - z0) / 2;
    for (let i = 0, n = Math.max(2, Math.round((x1 - x0) / 1.6)); i <= n; i++) for (const cote of [-1, 1]) {
      if ((b.sort + i * 3 + cote) % 5 === 0) continue;
      boites.ajouter(scene.matrice(x0 + ((x1 - x0) * i) / n, y + 0.45, z + cote * (demi / 2), 0.09, 0.09, Math.hypot(demi, 0.85), 0, cote * Math.atan2(0.85, demi)), POUTRE);
    }
  } else if (b.genre === 'auberge') {
    // L'enseigne pend au bout de sa potence, une lanterne au-dessus de la porte.
    const k = devant(cases.filter((p) => p.h === 2))[0];
    if (!k) return;
    boites.ajouter(scene.matrice(k.x, k.y, k.z + 0.6, 0.08, 1.5, 0.08), POUTRE);
    boites.ajouter(scene.matrice(k.x + 0.4, k.y + 1.42, k.z + 0.6, 0.85, 0.07, 0.07), POUTRE);
    ailes.ajouter(scene.matrice(k.x + 0.5, k.y + 0.88, k.z + 0.6, 0.56, 0.44, 0.05), COULEURS_DE_BANNIERE[b.sort % 4]);
    lanterne(k.x - 0.1, k.y, k.z + 0.62, 1.1, true);
  } else if (b.genre === 'atelier') {
    const k = cases.find((p) => p.type === 'batiment');
    if (k) cheminees.push({ x: k.x + 0.3, y: V.batiment + 1.6, z: k.z });
  }
}
