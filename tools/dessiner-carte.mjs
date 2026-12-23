// Dessine la carte du monde (data/carte-du-monde.json) en image SVG, pour la relire.
// Lancer : node tools/dessiner-carte.mjs  → écrit data/carte-du-monde.svg

import { readFile, writeFile } from 'node:fs/promises';

const carte = JSON.parse(await readFile(new URL('../data/carte-du-monde.json', import.meta.url), 'utf8'));

/** Jours de marche depuis la ville pour chaque lieu (plus court chemin). */
export function joursDepuisLaVille(carte) {
  const voisins = new Map();
  for (const [a, b, jours] of carte.routes) {
    if (!voisins.has(a)) voisins.set(a, []);
    if (!voisins.has(b)) voisins.set(b, []);
    voisins.get(a).push([b, jours]);
    voisins.get(b).push([a, jours]);
  }
  const distance = new Map([[carte.ville.id, 0]]);
  const aVisiter = [carte.ville.id];
  while (aVisiter.length) {
    aVisiter.sort((x, y) => distance.get(x) - distance.get(y));
    const lieu = aVisiter.shift();
    for (const [voisin, jours] of voisins.get(lieu) ?? []) {
      const d = distance.get(lieu) + jours;
      if (!distance.has(voisin) || d < distance.get(voisin)) {
        distance.set(voisin, d);
        aVisiter.push(voisin);
      }
    }
  }
  return distance;
}

const ECHELLE = 10;
const TAILLE = 900;
const px = (v) => TAILLE / 2 + v * ECHELLE;
const COULEURS = { 1: '#7fae6b', 2: '#c9a25a', 3: '#d17f3f', 4: '#b8483f' };
const echapper = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const tous = [{ ...carte.ville, anneau: 0 }, ...carte.lieux];
const parId = new Map(tous.map((l) => [l.id, l]));
const jours = joursDepuisLaVille(carte);

const morceaux = [];
morceaux.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TAILLE} ${TAILLE}" width="${TAILLE}" height="${TAILLE}" font-family="system-ui, sans-serif">`);
morceaux.push(`<rect width="${TAILLE}" height="${TAILLE}" fill="#16140f"/>`);
for (const [anneau, rayon] of [[1, 10], [2, 19], [3, 28], [4, 37]]) {
  morceaux.push(`<circle cx="${px(0)}" cy="${px(0)}" r="${rayon * ECHELLE}" fill="none" stroke="#3b352a" stroke-dasharray="4 6"/>`);
  morceaux.push(`<text x="${px(0) + 4}" y="${px(-rayon) + 14}" fill="#6f6758" font-size="11">anneau ${anneau}</text>`);
}
const positionsNations = { nord: [0, -37.5], est: [36.5, 2], sud: [0, 37.8] };
for (const n of carte.nations) {
  const [x, y] = positionsNations[n.direction] ?? [0, 0];
  morceaux.push(`<text x="${px(x)}" y="${px(y)}" fill="#8f86a8" font-size="13" text-anchor="middle" font-style="italic">${echapper(n.nom)}</text>`);
}
for (const r of carte.rivieres ?? []) {
  morceaux.push(`<polyline points="${r.cours.map(([x, y]) => `${px(x)},${px(y)}`).join(' ')}" fill="none" stroke="#4f6f8a" stroke-width="4" stroke-linejoin="round"/>`);
  const [x, y] = r.cours[1];
  morceaux.push(`<text x="${px(x) + 8}" y="${px(y) - 6}" fill="#7f9fba" font-size="11" font-style="italic">${echapper(r.nom)}</text>`);
}
for (const [a, b, j] of carte.routes) {
  const la = parId.get(a);
  const lb = parId.get(b);
  morceaux.push(`<line x1="${px(la.x)}" y1="${px(la.y)}" x2="${px(lb.x)}" y2="${px(lb.y)}" stroke="#5a5242" stroke-width="2"/>`);
  morceaux.push(`<text x="${(px(la.x) + px(lb.x)) / 2}" y="${(px(la.y) + px(lb.y)) / 2 - 3}" fill="#a39a85" font-size="10" text-anchor="middle">${j} j</text>`);
}
for (const l of carte.lieux) {
  morceaux.push(`<circle cx="${px(l.x)}" cy="${px(l.y)}" r="6" fill="${COULEURS[l.anneau]}"/>`);
  const detail = `${l.type.replace(/-/g, ' ')} · ${jours.get(l.id)} j${l.saison ? ' · ' + l.saison : ''}`;
  morceaux.push(`<text x="${px(l.x)}" y="${px(l.y) - 10}" fill="#e8e0cc" font-size="12" text-anchor="middle">${echapper(l.nom)}</text>`);
  morceaux.push(`<text x="${px(l.x)}" y="${px(l.y) + 18}" fill="#a39a85" font-size="10" text-anchor="middle">${echapper(detail)}</text>`);
}
morceaux.push(`<rect x="${px(0) - 9}" y="${px(0) - 9}" width="18" height="18" fill="#c9a25a" stroke="#16140f" stroke-width="2"/>`);
morceaux.push(`<text x="${px(0)}" y="${px(0) + 26}" fill="#c9a25a" font-size="14" font-weight="bold" text-anchor="middle">${echapper(carte.ville.nom)}</text>`);
morceaux.push('</svg>');

await writeFile(new URL('../data/carte-du-monde.svg', import.meta.url), morceaux.join('\n') + '\n');
console.log(`data/carte-du-monde.svg écrite : ${carte.lieux.length} lieux, ${carte.routes.length} routes, ${(carte.rivieres ?? []).length} rivières.`);
for (const l of carte.lieux) console.log(`${l.nom.padEnd(26)} anneau ${l.anneau}  ${jours.get(l.id)} jour(s)`);
