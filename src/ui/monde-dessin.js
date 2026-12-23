// Les dessins de la carte du monde : une carte à l'encre sur un parchemin clair, que le noir mange là
// où le groupe n'est jamais allé. Chaque fonction rend un morceau de SVG (du texte), sans rien
// savoir des règles. Les couleurs et les épaisseurs sont dans styles/monde.css ; ici, seulement les
// tracés. Tout ce qui varie d'une case à l'autre sort de ses coordonnées (alea) : la même carte se
// redessine toujours à l'identique.

import { GLYPHES } from '../render/icones.js';

/** Un nombre court pour un tracé. */
export const n = (v) => String(Math.round(v * 10) / 10);

/** Un nombre entre 0 et 1, toujours le même pour la même case (q, r) et le même rang k. */
export function alea(q, r, k = 0) {
  let h = (Math.imul(q | 0, 374761393) + Math.imul(r | 0, 668265263) + Math.imul(k | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const trace = (classe, d) => `<path class="${classe}" d="${d}"/>`;
const pt = (x, y) => `${n(x)} ${n(y)}`;
/** Une ligne brisée qui passe par chaque point [x, y]. */
const ligne = (...pts) => `M${pts.map(([a, b]) => pt(a, b)).join('L')}`;
const ovale = (cx, cy, rx, ry = rx) => `M${pt(cx - rx, cy)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0z`;

// ---------- Les terrains ----------

// Chaque relief est posé sur sa case, un peu bousculé, et la déborde volontiers : les cases du bas
// passent devant celles du haut. (x, y) est le centre de la case, T sa taille.

/** Un sapin plein d'encre : trois étages de branches et un bout de tronc. (x, y) est le pied, h la hauteur. */
function sapin(x, y, h) {
  const l = 0.42 * h;
  const etages = [[-l, 0], [-0.3 * l, -0.34 * h], [-0.7 * l, -0.34 * h], [-0.15 * l, -0.66 * h], [-0.45 * l, -0.66 * h], [0, -h], [0.45 * l, -0.66 * h], [0.15 * l, -0.66 * h], [0.7 * l, -0.34 * h], [0.3 * l, -0.34 * h], [l, 0]];
  return `${ligne(...etages.map(([a, b]) => [x + a, y + b]))}zM${pt(x - 0.04 * h, y)}v${n(0.14 * h)}h${n(0.08 * h)}v${n(-0.14 * h)}z`;
}

/** La couronne d'un feuillu, d'un seul geste. (x, y) est le pied du tronc, e l'échelle (1 : 40 de haut). */
const couronne = (x, y, e) => `M${pt(x - 16 * e, y - 14 * e)}q${n(-4 * e)} ${n(-22 * e)} ${n(16 * e)} ${n(-26 * e)}q${n(22 * e)} ${n(2 * e)} ${n(16 * e)} ${n(24 * e)}q${n(-16 * e)} ${n(10 * e)} ${n(-32 * e)} ${n(2 * e)}z`;

/** Trois brins d'herbe. */
const herbe = (x, y, e) => ligne([x - 5 * e, y], [x - 7 * e, y - 7 * e]) + ligne([x, y], [x, y - 9 * e]) + ligne([x + 5 * e, y], [x + 8 * e, y - 7 * e]);

/** Où poser le relief d'une case : son centre, bousculé d'une fraction de sa taille. */
const pose = (q, r, x, y, T, bas) => [x + (alea(q, r, 2) - 0.5) * 0.55 * T, y + bas * T + (alea(q, r, 3) - 0.5) * 0.45 * T];

function dessinForet(q, r, x, y, T) {
  const a = alea(q, r, 1);
  const [cx, pied] = pose(q, r, x, y, T, 0.5);
  if (a < 0.06) return ''; // une clairière
  if (a < 0.22) {
    const e = ((1.2 + 0.6 * alea(q, r, 4)) * T) / 40;
    return trace('d-trait', `M${pt(cx - 2 * e, pied)}v${n(-14 * e)}`) + trace('d-feuillu', couronne(cx, pied, e));
  }
  const voisin = alea(q, r, 5) < 0.4 ? sapin(cx + (alea(q, r, 6) < 0.5 ? -0.62 : 0.62) * T, pied - 0.3 * T, (1 + 0.5 * alea(q, r, 7)) * T) : '';
  return trace('d-plein', voisin + sapin(cx, pied, (1.45 + 1.1 * alea(q, r, 4)) * T));
}

function dessinPlaine(q, r, x, y, T, fin) {
  // Les champs se serrent autour du bourg (au centre de la carte) et disparaissent au loin.
  const loin = (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
  const a = alea(q, r, 1);
  const [cx, cy] = pose(q, r, x, y, T, 0);
  if (loin > 1 && loin <= 5 && a < (loin <= 3 ? 0.36 : 0.18)) {
    // Un champ : une parcelle et ses sillons, couchés d'un côté ou de l'autre.
    const pente = (alea(q, r, 4) < 0.5 ? -1 : 1) * (0.1 + alea(q, r, 5) * 0.14) * T;
    const w = 0.56 * T;
    const sillons = [-0.3, -0.1, 0.1, 0.3].map((k) => ligne([cx - w, cy + k * T - pente], [cx + w, cy + k * T + pente])).join('');
    return trace('d-champ', `${ligne([cx - w, cy - 0.45 * T - pente], [cx + w, cy - 0.45 * T + pente], [cx + w, cy + 0.45 * T + pente], [cx - w, cy + 0.45 * T - pente])}z`) + (fin ? trace('d-fin', sillons) : '');
  }
  return fin && a > 0.72 ? trace('d-fin', herbe(cx, cy + 0.2 * T, 0.056 * T)) : '';
}

function dessinColline(q, r, x, y, T, fin) {
  const a = alea(q, r, 1);
  const [cx, pied] = pose(q, r, x, y, T, 0.4);
  if (a < 0.28) return fin && a < 0.12 ? trace('d-fin', herbe(cx, pied, 0.056 * T)) : '';
  // Deux bosses d'un trait, le versant à l'ombre hachuré.
  const l = (1.3 + 0.85 * alea(q, r, 4)) * T;
  const bosses = `M${pt(cx - l, pied)}q${n(0.5 * l)} ${n(-0.95 * l)} ${n(l)} ${n(-0.5 * l)}q${n(0.6 * l)} ${n(-0.1 * l)} ${n(l)} ${n(0.5 * l)}`;
  const hachures = ligne([cx - 0.5 * l, pied - 0.17 * T], [cx - 0.2 * l, pied - 0.42 * l]) + ligne([cx - 0.25 * l, pied - 0.17 * T], [cx + 0.02 * l, pied - 0.38 * l]);
  return trace('d-colline', bosses) + (fin ? trace('d-fin', hachures) : '');
}

function dessinMontagne(q, r, x, y, T, fin) {
  const a = alea(q, r, 1);
  const [cx, pied] = pose(q, r, x, y, T, 0.6);
  // Une case sur deux porte une cime, les autres un éboulis ou rien : les cimes débordent largement.
  if (a < 0.44) return a < 0.2 ? '' : trace('d-roc', `M${pt(cx - 0.45 * T, pied)}q${n(0.45 * T)} ${n(-0.75 * T)} ${n(0.95 * T)} 0z`);
  const h = (2.5 + 2.3 * alea(q, r, 4)) * T;
  const l = 0.62 * h;
  const s = [cx + (alea(q, r, 5) - 0.5) * 0.55 * T, pied - h];
  const [gauche, droite, arete] = [[cx - l, pied], [cx + 0.9 * l, pied], [cx + 0.1 * l, pied - 0.55 * h]];
  const vers = (p, t) => [s[0] + (p[0] - s[0]) * t, s[1] + (p[1] - s[1]) * t];
  // Le versant au jour, le versant dans l'ombre, puis le contour et l'arête.
  let d = trace('d-face', `${ligne(gauche, s, droite)}z`) + trace('d-ombre', `${ligne(gauche, s, [cx - 0.1 * l, pied - 0.4 * h], [cx + 0.05 * l, pied])}z`);
  if (h > 3.9 * T) {
    // Les plus hautes gardent de la neige sous la cime.
    const [p1, p2] = [vers(droite, 0.3), vers(arete, 0.66)];
    d += trace('d-neige', `${ligne(s, p1, [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2 - 0.07 * h], p2)}z`);
  }
  d += trace('d-gros', ligne(gauche, s, droite)) + trace('d-trait', ligne(s, arete, [cx + 0.32 * l, pied - 0.3 * h]));
  if (fin) d += trace('d-fin', [1, 2, 3, 4].map((k) => ligne([cx + 0.2 * l * k, pied - 0.17 * T], [cx + 0.2 * l * k - 0.45 * T, pied - h * (0.5 - 0.09 * k)])).join(''));
  return d;
}

/** Une touffe de roseaux et sa massette, les pieds dans l'eau. e : l'échelle ; penche : de 0 à 1. */
function roseaux(x, y, e, penche) {
  const tiges = [-9, 0, 8].map((dx) => ligne([x + dx * e, y], [x + (dx + (penche - 0.5) * 6) * e, y - (16 + penche * 10) * e])).join('');
  return [tiges, ovale(x - 9 * e, y - (20 + penche * 8) * e, 2.6 * e, 6 * e)];
}
const eauDormante = (x, y, e) => ligne([x - 26 * e, y + 6 * e], [x - 6 * e, y + 6 * e]) + ligne([x + 4 * e, y + 11 * e], [x + 30 * e, y + 11 * e]);

function dessinMarais(q, r, x, y, T) {
  const e = 0.056 * T;
  const [cx, cy] = pose(q, r, x, y, T, 0.25);
  const eau = trace('d-eau', eauDormante(cx, cy, e));
  if (alea(q, r, 1) < 0.3) return eau;
  const [tiges, massette] = roseaux(cx, cy, e, alea(q, r, 4));
  return trace('d-trait', tiges) + trace('d-plein', massette) + eau;
}

function dessinLande(q, r, x, y, T) {
  const a = alea(q, r, 1);
  const e = 0.056 * T;
  const [cx, cy] = pose(q, r, x, y, T, 0.2);
  const cailloux = trace('d-points', [0, 1, 2, 3].map((k) => ovale(cx + (-14 + 9 * k + 4 * a) * e, cy - (k % 2) * 6 * e, 1.7 * e)).join(''));
  // Un arbre mort ici, une pierre là.
  if (a > 0.74) return cailloux + trace('d-trait', ligne([cx, cy], [cx + 2 * e, cy - 18 * e], [cx - 7 * e, cy - 28 * e]) + ligne([cx + 2 * e, cy - 16 * e], [cx + 10 * e, cy - 26 * e]));
  if (a < 0.25) return cailloux + trace('d-roc', `M${pt(cx - 8 * e, cy + 4 * e)}q${n(8 * e)} ${n(-12 * e)} ${n(17 * e)} 0z`);
  return cailloux;
}

const TERRAINS = { foret: dessinForet, plaine: dessinPlaine, colline: dessinColline, montagne: dessinMontagne, marais: dessinMarais, lande: dessinLande };

/**
 * Le dessin à l'encre d'une case, selon son terrain : (x, y) est son centre, T sa taille. `fin` :
 * avec les petits traits (hachures, herbes), à laisser de côté quand la carte montre loin.
 */
export function dessinTerrain(terrain, q, r, x, y, T, fin = true) {
  return TERRAINS[terrain]?.(q, r, x, y, T, fin) ?? '';
}

// ---------- Les rivières et les chemins ----------

/**
 * Le cours d'une rivière, avec ses méandres : entre deux points donnés, un point de plus toutes les
 * quatre cases environ, poussé d'un côté puis de l'autre. `points` : des { x, y } ; T : la taille d'une case.
 */
export function meandres(points, T) {
  const cours = [];
  points.forEach((b, k) => {
    const a = cours.at(-1);
    if (!a) return cours.push(b);
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    if (!long) return null;
    const pas = Math.max(1, Math.round(long / (4.5 * T)));
    for (let j = 1; j < pas; j++) {
      const cote = ((k + j) % 2 ? 0.75 : -0.75) * T;
      cours.push({ x: a.x + ((b.x - a.x) * j) / pas - ((b.y - a.y) / long) * cote, y: a.y + ((b.y - a.y) * j) / pas + ((b.x - a.x) / long) * cote });
    }
    return cours.push(b);
  });
  return cours;
}

/** Une courbe lisse qui passe par chaque point { x, y }. */
function lisse(p) {
  let d = `M${pt(p[0].x, p[0].y)}`;
  for (let i = 0; i + 1 < p.length; i++) {
    const [avant, a, b, apres] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]];
    d += `C${pt(a.x + (b.x - avant.x) / 6, a.y + (b.y - avant.y) / 6)} ${pt(b.x - (apres.x - a.x) / 6, b.y - (apres.y - a.y) / 6)} ${pt(b.x, b.y)}`;
  }
  return d;
}

/** Une rivière : ses rives à l'encre, son eau, un reflet en pointillés. `cours` vient de meandres. */
export function dessinRiviere(cours, T, nom) {
  const d = lisse(cours);
  const trait = (classe, largeur, tirets = '') => `<path class="${classe}" d="${d}" style="stroke-width:${n(largeur * T)}px${tirets}"/>`;
  return `<g class="riviere"><title>${nom}</title>${trait('riviere-rive', 0.74)}${trait('riviere-eau', 0.46)}${trait('riviere-reflet', 0.11, `;stroke-dasharray:${n(0.8 * T)} ${n(1.25 * T)}`)}</g>`;
}

/** Les chemins entre les lieux connus : des pointillés rouges, un peu courbes, comme tracés à main levée. `paires` : des [a, b] en { x, y }. */
export function dessinChemins(paires, u) {
  const d = paires.map(([a, b]) => `M${pt(a.x, a.y)}Q${pt((a.x + b.x) / 2 + (b.y - a.y) * 0.12, (a.y + b.y) / 2 - (b.x - a.x) * 0.12)} ${pt(b.x, b.y)}`).join('');
  return d ? `<path class="chemins" d="${d}" style="stroke-width:${n(1.5 * u)}px;stroke-dasharray:${n(0.2 * u)} ${n(4.8 * u)}"/>` : '';
}

// ---------- Les lieux ----------

// Chaque vignette est dessinée autour de son pied (0, 0), large d'une cinquantaine d'unités ; elle
// est posée à l'échelle voulue par dessinLieu. Une lettre donne la matière : m mur clair, o pan dans
// l'ombre (sans trait), x pan sombre cerné, r rouge (toit, fanion, toile), e encre pleine (porte,
// sapin), t trait, f trait fin, eau, p roche, g glace, s sel, t5 et t9 gros traits, arc et
// arc-clair (le pont), grain (le raisin), braise (un feu).
const forme = (classe, ...pts) => [classe, `${ligne(...pts)}z`];
const baton = (classe, ...pts) => [classe, ligne(...pts)];
const porte = (x, l, h) => ['e', `M${x - l} 0v${-h}q${l} ${-1.35 * l} ${2 * l} 0v${h}z`];
const maisonnette = (x, y, l = 22, h = 14) => [
  forme('m', [x - l / 2, y], [x + l / 2, y], [x + l / 2, y - h], [x - l / 2, y - h]),
  forme('o', [x - l / 2, y], [x - 1, y], [x - 1, y - h], [x - l / 2, y - h]),
  forme('r', [x - l / 2 - 4, y - h], [x + l / 2 + 4, y - h], [x + 1, y - h - 16]),
];
const tour = (x) => [
  forme('m', [x, 0], [x + 16, 0], [x + 16, -52], [x, -52]),
  forme('o', [x, 0], [x + 7, 0], [x + 7, -52], [x, -52]),
  forme('r', [x - 4, -52], [x + 20, -52], [x + 8, -78]),
];
const touffe = (x, y, penche) => {
  const [tiges, massette] = roseaux(x, y, 1, penche);
  return [['f', tiges], ['e', massette], ['eau', eauDormante(x, y, 1)]];
};

const VIGNETTES = {
  // Les trois âges du bourg des joueurs : le camp, le village, la ville close.
  camp: [
    forme('r', [-26, 0], [-4, 0], [-15, -24]), forme('m', [4, 2], [28, 2], [16, -22]), forme('o', [4, 2], [16, 2], [16, -22]),
    baton('t', [-15, -24], [-15, -32]), baton('t', [0, 0], [0, -44]), forme('r', [1, -43], [19, -38], [1, -31]),
    baton('f', [-34, 4], [-34, -9]), baton('f', [-30, 5], [-30, -8]), baton('f', [33, 5], [33, -8]), baton('f', [37, 4], [37, -9]),
    ['braise', ovale(-1, 5, 3.2, 2.2)],
  ],
  village: [
    ...maisonnette(-25, 1, 22, 14), ...maisonnette(25, 3, 20, 12),
    forme('m', [-10, 0], [10, 0], [10, -18], [0, -32], [-10, -18]), forme('o', [-10, 0], [0, 0], [0, -32], [-10, -18]),
    baton('t', [0, -32], [0, -48]), baton('t', [-5, -42], [5, -42]), porte(0, 3.5, 6),
    baton('f', [-42, 6], [-42, -6]), baton('f', [-38, 7], [-38, -5]), baton('f', [40, 7], [40, -5]), baton('f', [44, 6], [44, -6]),
  ],
  ville: [
    forme('m', [-40, 0], [40, 0], [40, -30], [-40, -30]), forme('o', [-40, 0], [-4, 0], [-4, -30], [-40, -30]),
    ...tour(-40), ...tour(26),
    forme('m', [-12, -30], [14, -30], [14, -62], [-12, -62]), forme('r', [-16, -62], [18, -62], [1, -92]),
    porte(0, 7, 14), baton('t', [1, -92], [1, -116]), forme('r', [2, -114], [24, -108], [2, -100]),
  ],
  maisons: [...maisonnette(-14, 0, 22, 14), ...maisonnette(13, 3, 20, 12)],
  ruine: [
    forme('m', [-14, 0], [14, 0], [14, -12], [8, -22], [4, -14], [-2, -30], [-8, -18], [-14, -26]),
    forme('o', [-14, 0], [-2, 0], [-2, -30], [-8, -18], [-14, -26]), porte(6, 4, 7),
  ],
  tour: [forme('m', [-9, 0], [9, 0], [8, -36], [2, -30], [-3, -42], [-8, -34]), forme('o', [-9, 0], [-1, 0], [-3, -42], [-8, -34]), baton('t', [3, -12], [3, -20])],
  fort: [
    forme('m', [-22, 0], [22, 0], [22, -22], [-22, -22]), forme('o', [-22, 0], [-2, 0], [-2, -22], [-22, -22]),
    ...[-22, -11, 0, 11].map((k) => forme(k < 0 ? 'x' : 'm', [k, -22], [k + 6, -22], [k + 6, -29], [k, -29])), porte(0, 5, 9),
  ],
  chapelle: [
    forme('m', [-12, 0], [12, 0], [12, -16], [0, -32], [-12, -16]), forme('o', [-12, 0], [0, 0], [0, -32], [-12, -16]),
    baton('t', [0, -32], [0, -50]), baton('t', [-6, -43], [6, -43]),
  ],
  moulin: [
    forme('m', [-9, 0], [9, 0], [6, -28], [-6, -28]), forme('o', [-9, 0], [-1, 0], [-1, -28], [-6, -28]),
    baton('t', [-22, -46], [22, -12]), baton('t', [20, -48], [-20, -10]),
  ],
  tombes: [
    ...[[-14, 0], [0, -5], [13, 1]].map(([dx, dy]) => ['m', `M${dx - 5} ${dy}v-13q5 -8 10 0v13z`]),
    baton('t', [24, 2], [25, -20]), baton('t', [18, -13], [31, -14]),
  ],
  pont: [['arc', 'M-26 0q26 -28 52 0'], ['arc-clair', 'M-26 0q26 -28 52 0'], baton('t', [-10, -8], [-10, 5]), baton('t', [10, -8], [10, 5])],
  bac: [forme('m', [-18, 0], [18, 0], [13, 8], [-13, 8]), baton('t', [0, 0], [0, -24]), forme('r', [1, -23], [16, -18], [1, -10])],
  gue: [
    ...[[-18, 4], [-4, -1], [10, 5], [22, 0]].map(([dx, dy]) => ['m', ovale(dx, dy, 7, 3.5)]),
    ['x', 'M-8 -8q-2 -24 10 -30q16 2 12 22q-10 8 -22 8z'],
  ],
  mine: [forme('p', [-24, 0], [-8, -30], [8, -34], [26, 0]), porte(0, 9, 12), baton('t', [-12, 0], [-11, -16], [12, -16], [12, 0])],
  grotte: [forme('g', [-24, 0], [-12, -28], [0, -20], [10, -36], [26, 0]), porte(0, 9, 10)],
  col: [
    forme('p', [-34, 0], [-16, -40], [-2, 0]), forme('p', [2, 0], [18, -46], [36, 0]),
    baton('t', [0, 0], [0, -22]), forme('r', [1, -22], [13, -18], [1, -13]),
  ],
  repaire: [
    forme('m', [-22, 0], [-2, 0], [-12, -22]), forme('x', [0, 3], [24, 3], [12, -18]),
    baton('t', [-12, -22], [-12, -36]), forme('e', [-11, -36], [2, -32], [-11, -27]),
  ],
  arbre: [baton('t', [-2, 0], [-2, -14]), ['x', couronne(0, 0, 1)], ['e', sapin(22, 2, 34)]],
  vigne: [0, 9, 18].flatMap((dy) => [
    baton('t', [-22 + dy / 2, -dy], [22 - dy / 2, -dy]),
    ...[-14, -4, 6].map((dx) => ['grain', ovale(dx + dy / 3, -dy - 5, 3)]),
  ]),
  sel: [forme('s', [-22, 0], [-2, 0], [-2, -10], [-22, -10]), forme('s', [2, 3], [24, 3], [24, -7], [2, -7]), forme('s', [-6, -14], [8, -14], [1, -30])],
  arches: [baton('t9', [-30, -26], [18, -26]), ...[-26, -10, 6].map((dx) => ['t5', `M${dx} 0v-22M${dx + 12} 0v-22`]), baton('t', [26, 0], [28, -14])],
  pilotis: [...maisonnette(-12, -10, 18, 11), ...maisonnette(12, -8, 18, 11), ...[-18, -6, 6, 18].map((dx) => baton('t', [dx, -9], [dx, 6]))],
  bataille: [
    baton('t', [-14, 0], [-6, -34]), baton('t', [2, 2], [-2, -28]), baton('t', [14, 0], [12, -30]),
    forme('r', [-5, -30], [10, -26], [-4, -20]), ['m', ovale(-16, 4, 5)],
  ],
  pierres: [[-12, 30], [2, 40], [15, 26]].flatMap(([dx, h]) => [
    baton('t5', [dx, 0], [dx + 1, -h]), baton('t', [dx + 1, -h * 0.6], [dx - 8, -h * 0.9]), baton('t', [dx + 1, -h * 0.5], [dx + 8, -h * 0.75]),
  ]),
  roseaux: [...touffe(-10, 0, 0.9), ...touffe(14, 3, 0.4)],
  tentes: [forme('r', [-24, 0], [-2, 0], [-13, -24]), forme('m', [2, 2], [26, 2], [14, -22]), baton('t', [-13, -24], [-13, -32]), baton('t', [14, -22], [14, -30])],
};

// Quelle vignette pour quel genre de lieu (les genres : data/generation-cartes.json).
const VIGNETTE_DU_GENRE = {
  gue: 'gue', 'moulin-abandonne': 'moulin', 'chapelle-en-ruine': 'chapelle', 'lisiere-de-foret': 'arbre', 'bac-sur-la-riviere': 'bac',
  'village-pille': 'maisons', 'relais-de-poste': 'maisons', pont: 'pont', 'champ-de-bataille-oublie': 'bataille', saline: 'sel',
  'vignoble-en-terrasses': 'vigne', 'domaine-de-chasse': 'maisons', 'foire-aux-bestiaux': 'tentes', 'tour-en-ruine': 'tour',
  'mine-effondree': 'mine', cimetiere: 'tombes', 'aqueduc-en-ruine': 'arches', 'village-sur-pilotis': 'pilotis', 'col-de-montagne': 'col',
  'fort-abandonne': 'fort', 'foret-petrifiee': 'pierres', marais: 'roseaux', 'camp-de-brigands': 'repaire', 'grotte-de-glace': 'grotte',
};
// Le bourg des joueurs, à chacune de ses trois étapes (src/render/ville/plan.js, etapeDuRang) : sa
// vignette, l'échelle qui lui garde à peu près la même largeur, puis sa demi-largeur et sa hauteur
// une fois posé à l'échelle 1.
const BOURGS = [['camp', 1.25, 24, 29], ['village', 1, 23, 26], ['ville', 0.8, 19, 47]];

const groupe = (traces, x, y, e, classe, filtre = '') => `<g class="${classe}" transform="translate(${n(x)} ${n(y)}) scale(${e.toFixed(3)})"${filtre}>${traces.map(([k, d]) => `<path class="l-${k}" d="${d}"/>`).join('')}</g>`;
const TREMBLE = ' filter="url(#carte-plume-lieu)"';

/** La vignette d'un lieu selon son genre, posée sur son pied (x, y), à l'échelle e (1 : 24 de large). */
export const dessinLieu = (genre, x, y, e) => groupe(VIGNETTES[VIGNETTE_DU_GENRE[genre]] ?? VIGNETTES.ruine, x, y, 0.5 * e, 'dessin-lieu', TREMBLE);

/** Le bourg des joueurs, à son étape (0 le camp, 1 le village, 2 la ville close), large de 34 à l'échelle 1. */
export function dessinBourg(etape, x, y, e) {
  const [vignette, taille] = BOURGS[etape] ?? BOURGS[0];
  return groupe(VIGNETTES[vignette], x, y, 0.5 * taille * e, 'dessin-lieu dessin-bourg', TREMBLE);
}

/** La place que prend le bourg à son étape : [demi-largeur, hauteur], à l'échelle 1. */
export const encombrementBourg = (etape) => (BOURGS[etape] ?? BOURGS[0]).slice(2);

/** Le sceau de cire d'une mission proposée, centré en (x, y), à l'échelle e (1 : 42 de large) ; son numéro se pose par-dessus. */
export const dessinSceau = (x, y, e) => `<g class="sceau" transform="translate(${n(x)} ${n(y)}) scale(${e.toFixed(3)})"><path class="sceau-cire" d="M0 -21q9 2 15 -6q4 10 13 11q-6 9 -1 18q-10 1 -12 11q-8 -6 -17 -2q-1 -10 -11 -13q7 -8 2 -17q10 -1 11 -12z"/><circle class="sceau-coeur" r="12.5"/></g>`;

/** Le pion du groupe : une bannière plantée sur son socle. (x, y) est le pied. */
export function dessinPion(x, y, e) {
  return groupe([
    ['socle', 'M-6 0a6 2.600 0 1012 0 6 2.600 0 10-12 0z'],
    ['hampe', 'M0 0V-21'],
    ['etoffe', 'M0 -20.500h10.500l-2.800 4.200 2.800 4.300H0z'],
    ['f', 'M2.500 -17.800h4M2.500 -15h3'],
    ['pomme', 'M-1.500 -21.500a1.500 1.500 0 103 0 1.500 1.500 0 10-3 0z'],
  ], x, y, e, 'dessin-pion');
}

// ---------- L'inconnu ----------

/**
 * Le noir de l'inconnu : trois bords déchirés autour de ce que le groupe connaît (R cases autour de
 * (cx, cy)), du voile au noir plein. Rend le masque à ranger dans les réserves ; le noir lui-même est
 * un rectangle qui porte mask="url(#carte-connu)". `ouvertures` : des tracés noirs en plus, là où
 * le noir s'écarte (une route qui sort des terres connues). `zone` : les x, y, width, height de la carte.
 */
export function masqueDuConnu(zone, cx, cy, R, T, ouvertures = '') {
  const bord = (ecart, pas, couche) => {
    let d = '';
    for (let i = 0; i * pas < 2 * Math.PI; i++) {
      const [c, s] = [Math.cos(i * pas), Math.sin(i * pas)];
      // Combien de cases parcourt un pas dans cette direction : le bord suit l'hexagone des cases connues.
      const [qf, rf] = [(Math.sqrt(3) / 3) * c - s / 3, (2 / 3) * s];
      const cases = Math.max(0, R + ecart + (alea(i, couche, 103) - 0.5) * 2.2 + Math.sin(i * pas * 5) * 0.8);
      const rayon = (cases * T * 2) / (Math.abs(qf) + Math.abs(rf) + Math.abs(qf + rf));
      d += `${i ? 'L' : 'M'}${pt(cx + c * rayon, cy + s * rayon)}`;
    }
    return `${d}z`;
  };
  return `<mask id="carte-connu" maskUnits="userSpaceOnUse" ${zone}><rect ${zone} fill="#fff"/><path d="${bord(2.9, 0.05, 3)}" fill="#ccc"/><path d="${bord(1.7, 0.07, 2)}" fill="#8c8c8c"/><path d="${bord(0.6, 0.09, 1)}" fill="#000"/>${ouvertures}</mask>`;
}

// ---------- L'habillage ----------

/** Un glyphe du jeu (src/render/icones.js) centré en (x, y), haut de `taille`. */
export function glyphe(nom, x, y, taille, classe = 'glyphe') {
  if (!GLYPHES[nom]) return '';
  const e = taille / 24;
  return `<path class="${classe}" fill-rule="evenodd" transform="translate(${n(x - taille / 2)} ${n(y - taille / 2)}) scale(${e.toFixed(3)})" d="${GLYPHES[nom]}"/>`;
}

/** La rose des vents : huit branches, le nord marqué d'une lettre (le nord est en haut de la carte). */
export function roseDesVents(x, y, R) {
  const branche = (angle, long, large, classe) => {
    const a = (angle * Math.PI) / 180;
    const [px, py] = [Math.sin(a) * long, -Math.cos(a) * long];
    const [gx, gy] = [Math.sin(a - Math.PI / 4) * large, -Math.cos(a - Math.PI / 4) * large];
    const [dx, dy] = [Math.sin(a + Math.PI / 4) * large, -Math.cos(a + Math.PI / 4) * large];
    return `<path class="rose-claire${classe}" d="M0 0L${n(gx)} ${n(gy)}L${n(px)} ${n(py)}z"/><path class="rose-sombre${classe}" d="M0 0L${n(dx)} ${n(dy)}L${n(px)} ${n(py)}z"/>`;
  };
  const petites = [45, 135, 225, 315].map((a) => branche(a, 0.56 * R, 0.14 * R, '')).join('');
  const grandes = [90, 180, 270].map((a) => branche(a, 0.8 * R, 0.17 * R, '')).join('') + branche(0, R, 0.17 * R, ' nord');
  const graduations = Array.from({ length: 32 }, (_, i) => {
    const a = (i * Math.PI) / 16;
    const [r1, r2] = [0.62 * R, (i % 4 ? 0.67 : 0.72) * R];
    return `M${n(Math.sin(a) * r1)} ${n(-Math.cos(a) * r1)}L${n(Math.sin(a) * r2)} ${n(-Math.cos(a) * r2)}`;
  }).join('');
  return `<g class="rose-des-vents" transform="translate(${n(x)} ${n(y)})"><circle class="rose-fond" r="${n(0.74 * R)}"/><circle class="rose-cercle" r="${n(0.62 * R)}"/><path class="rose-cercle" d="${graduations}"/>${petites}${grandes}<circle class="rose-coeur" r="${n(0.07 * R)}"/><text class="rose-lettre" y="${n(-1.1 * R)}" style="font-size:${n(0.4 * R)}px">N</text></g>`;
}

/** Le bord décoré : une bande sombre entre deux filets, graduée comme sur une vieille carte, et quatre coins. */
export function cadre(x, y, l, h, u) {
  const b = 7 * u;
  const m = b / 2;
  const coin = (cx, cy) => `<g transform="translate(${n(cx)} ${n(cy)})"><rect class="cadre-coin" x="${n(-m)}" y="${n(-m)}" width="${n(b)}" height="${n(b)}"/><path class="cadre-fleuron" d="M0 ${n(-0.34 * b)}L${n(0.34 * b)} 0L0 ${n(0.34 * b)}L${n(-0.34 * b)} 0z"/></g>`;
  return `<g class="cadre">
    <rect class="cadre-bande" x="${n(x + m)}" y="${n(y + m)}" width="${n(l - b)}" height="${n(h - b)}" style="stroke-width:${n(b)}px"/>
    <rect class="cadre-graduation" x="${n(x + m)}" y="${n(y + m)}" width="${n(l - b)}" height="${n(h - b)}" style="stroke-width:${n(0.3 * b)}px;stroke-dasharray:${n(12 * u)} ${n(12 * u)}"/>
    <rect class="cadre-filet" x="${n(x + 0.5 * u)}" y="${n(y + 0.5 * u)}" width="${n(l - u)}" height="${n(h - u)}" style="stroke-width:${n(u)}px"/>
    <rect class="cadre-filet" x="${n(x + b)}" y="${n(y + b)}" width="${n(l - 2 * b)}" height="${n(h - 2 * b)}" style="stroke-width:${n(1.2 * u)}px"/>
    <rect class="cadre-filet fin" x="${n(x + b + 2.5 * u)}" y="${n(y + b + 2.5 * u)}" width="${n(l - 2 * b - 5 * u)}" height="${n(h - 2 * b - 5 * u)}" style="stroke-width:${n(0.6 * u)}px"/>
    ${coin(x + m, y + m)}${coin(x + l - m, y + m)}${coin(x + m, y + h - m)}${coin(x + l - m, y + h - m)}</g>`;
}

/** Le cartouche du titre : une banderole aux bouts repliés, centrée en (x, y). */
export function cartouche(x, y, l, h, u, texte) {
  const [g, d, haut, bas] = [x - l / 2, x + l / 2, y - h / 2, y + h / 2];
  const pli = 9 * u;
  const queue = (cote, s) => `<path class="cartouche-queue" d="M${n(cote)} ${n(haut + 3 * u)}h${n(s * pli)}l${n(-s * 3.5 * u)} ${n(h / 2)}l${n(s * 3.5 * u)} ${n(h / 2)}h${n(-s * pli)}z"/><path class="cartouche-pli" d="M${n(cote)} ${n(bas)}v${n(3 * u)}l${n(s * 4 * u)} ${n(-3 * u)}z"/>`;
  return `<g class="cartouche">${queue(g + 4 * u, -1)}${queue(d - 4 * u, 1)}
    <path class="cartouche-fond" d="M${n(g)} ${n(haut)}H${n(d)}V${n(bas)}H${n(g)}z" style="stroke-width:${n(1.1 * u)}px"/>
    <path class="cartouche-filet" d="M${n(g + 3 * u)} ${n(haut + 2.2 * u)}H${n(d - 3 * u)}M${n(g + 3 * u)} ${n(bas - 2.2 * u)}H${n(d - 3 * u)}" style="stroke-width:${n(0.5 * u)}px"/>
    <text class="cartouche-titre" x="${n(x)}" y="${n(y + 0.3 * h * 0.62)}" style="font-size:${n(0.62 * h)}px">${texte}</text></g>`;
}

/** L'échelle : une règle de `cases` cases, alternée clair et sombre, et sa légende. (x, y) : le bout gauche. */
export function echelle(x, y, pas, cases, u, legende) {
  const segments = Array.from({ length: cases }, (_, i) => `<rect class="echelle-${i % 2 ? 'claire' : 'sombre'}" x="${n(x + i * pas)}" y="${n(y)}" width="${n(pas)}" height="${n(3 * u)}" style="stroke-width:${n(0.6 * u)}px"/>`).join('');
  return `<g class="echelle">${segments}<path class="echelle-trait" d="M${n(x)} ${n(y - 2 * u)}v${n(5 * u)}M${n(x + cases * pas)} ${n(y - 2 * u)}v${n(5 * u)}" style="stroke-width:${n(0.8 * u)}px"/>
    <text class="echelle-legende" x="${n(x + (cases * pas) / 2)}" y="${n(y - 3.5 * u)}" style="font-size:${n(8.5 * u)}px;stroke-width:${n(2.4 * u)}px">${legende}</text></g>`;
}

/** Le bord brûlé de la carte : le parchemin s'arrête en dents noires avant le cadre (x, y, l, h), sous un premier voile. */
export function bordBrule(x, y, l, h, u) {
  const dents = (fond, relief, pas, couche) => {
    const cotes = [[x, y, 1, 0, l], [x + l, y, 0, 1, h], [x + l, y + h, -1, 0, l], [x, y + h, 0, -1, h]];
    const pts = cotes.flatMap(([a, b, dx, dy, long], c) => Array.from({ length: Math.ceil(long / (pas * u)) }, (_, i) => {
      const [t, creux] = [Math.min(long, (i + 0.5 * alea(i, c, couche)) * pas * u), (fond + relief * alea(i, c, couche + 1) ** 2) * u];
      return [a + dx * t - dy * creux, b + dy * t + dx * creux];
    }));
    return `M${pt(x, y)}H${n(x + l)}V${n(y + h)}H${n(x)}z${ligne(...pts)}z`;
  };
  return `<path class="brule voile" fill-rule="evenodd" d="${dents(15, 26, 13, 71)}"/><path class="brule" fill-rule="evenodd" d="${dents(10, 17, 9, 81)}"/>`;
}

/** Les taches du parchemin : des auréoles claires et brunes, fondues, semées dans le cadre (x, y, l, h). */
export function taches(x, y, l, h) {
  return Array.from({ length: 14 }, (_, i) => {
    const [a, b, c, d, e] = [1, 2, 3, 4, 5].map((k) => alea(i, k, 55));
    return `<ellipse class="${i % 3 ? 'tache-brune' : 'tache-claire'}" cx="${n(x + a * l)}" cy="${n(y + b * h)}" rx="${n((0.04 + 0.13 * c) * l)}" ry="${n((0.03 + 0.09 * d) * l)}" opacity="${(0.06 + 0.1 * e).toFixed(2)}"/>`;
  }).join('');
}

/**
 * Les filtres et dégradés de la carte : lavis fondu, taches et grain du parchemin, tremblé de la
 * plume (sur toute la carte, et sur une seule vignette), ombre des bords. `masque` : le masque du
 * connu, s'il reste de l'inconnu (masqueDuConnu).
 */
export function reserves(x, y, l, h, T, u, masque = '') {
  const zone = `filterUnits="userSpaceOnUse" x="${n(x)}" y="${n(y)}" width="${n(l)}" height="${n(h)}"`;
  const tremble = `<feTurbulence type="fractalNoise" baseFrequency="${(0.045 / u).toFixed(4)}" numOctaves="2" seed="3" result="bruit"/><feDisplacementMap in="SourceGraphic" in2="bruit" scale="${n(1.9 * u)}" xChannelSelector="R" yChannelSelector="G"/>`;
  return `<defs>
    <filter id="carte-lavis" ${zone}><feGaussianBlur stdDeviation="${n(T * 0.5)}"/></filter>
    <filter id="carte-flou" ${zone}><feGaussianBlur stdDeviation="${n(0.016 * l)}"/></filter>
    <filter id="carte-grain" ${zone} color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${(0.011 / u).toFixed(4)} ${(0.026 / u).toFixed(4)}" numOctaves="4" seed="11" result="taches"/>
      <feColorMatrix in="taches" type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.16  0 0 0 0 0.07  1.1 0 0 0 -0.4"/>
    </filter>
    <filter id="carte-fibres" ${zone} color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${(0.5 / u).toFixed(4)} ${(0.09 / u).toFixed(4)}" numOctaves="2" seed="4"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0.9  0 0 0 0 0.82  0 0 0 0 0.62  0.9 0 0 0 -0.36"/>
    </filter>
    <filter id="carte-plume" ${zone} color-interpolation-filters="sRGB">${tremble}</filter>
    <filter id="carte-plume-lieu" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">${tremble}</filter>
    <radialGradient id="carte-parchemin" gradientUnits="userSpaceOnUse" cx="${n(x + l / 2)}" cy="${n(y + h / 2)}" r="${n(0.78 * Math.max(l, h))}"><stop offset="0" stop-color="#ccb07a"/><stop offset="0.6" stop-color="#b5945c"/><stop offset="1" stop-color="#5e4526"/></radialGradient>
    <radialGradient id="carte-ombre" cx="50%" cy="48%" r="72%"><stop offset="0.6" stop-color="#0c0906" stop-opacity="0"/><stop offset="1" stop-color="#0c0906" stop-opacity="0.6"/></radialGradient>
    <radialGradient id="carte-halo"><stop offset="0" stop-color="#cdb98c" stop-opacity="0.95"/><stop offset="0.62" stop-color="#c9b384" stop-opacity="0.75"/><stop offset="1" stop-color="#c3ab7b" stop-opacity="0"/></radialGradient>
    ${masque}
  </defs>`;
}
