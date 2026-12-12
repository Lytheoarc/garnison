// Les bâtisses de la scène en 3D (quartiers en ruine, 12 décembre) : les toits à deux pentes posés
// sur toute une maison, la charpente de celles qui l'ont perdu, les étals et les caisses des rues.
// Comme la scène, ce fichier ne connaît aucune règle : il dessine les types de cases de la carte.

import { toutesLesCases, centre, cle, voisins } from '../core/hex.js';
import { typeCase } from '../core/carte.js';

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

/** Les maisons debout de la carte : Map clé de case → { x0, x1, z0, z1, q, r } (la même pour toute la maison). */
export function maisonsEntieres(carte) {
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
      q: c.q, r: c.r,
      x0: Math.min(...points.map((p) => p.x)) - 0.95, x1: Math.max(...points.map((p) => p.x)) + 0.95,
      z0: Math.min(...points.map((p) => p.y)) - 1.1, z1: Math.max(...points.map((p) => p.y)) + 1.1,
    };
    for (const k of groupe) res.set(cle(k.q, k.r), maison);
  }
  return res;
}

const ARDOISES = ['#6b3a2a', '#5a3630', '#4a4650', '#63452f'];

/** Le toit d'une maison, ou sa charpente à nu. */
export function couvrirMaison(scene, { pignons, boites, blocs, cheminees, m, V, nuance, blanchir }) {
  const x = (m.x0 + m.x1) / 2;
  const z = (m.z0 + m.z1) / 2;
  const large = m.x1 - m.x0;
  const profond = m.z1 - m.z0;
  const long = large >= profond;
  const [faite, portee] = long ? [large, profond] : [profond, large];
  const pente = Math.min(2.1, portee * 0.34);
  const ry = long ? 0 : Math.PI / 2;
  const sort = Math.abs(m.q * 31 + m.r * 17);
  const bas = V.batiment;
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
