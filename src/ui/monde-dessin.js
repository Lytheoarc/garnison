// Les dessins de la carte du monde : une carte ancienne à l'encre sur parchemin sombre. Chaque
// fonction rend un morceau de SVG (du texte), sans rien savoir des règles. Les couleurs et les
// traits sont dans styles/monde.css ; ici, seulement les tracés. Tout ce qui varie d'une case à
// l'autre sort de ses coordonnées (alea) : la même carte se redessine toujours à l'identique.

import { GLYPHES } from '../render/icones.js';

/** Un nombre court pour un tracé. */
const n = (v) => String(Math.round(v * 10) / 10);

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
const polygone = (x, y, points) => `M${points.map(([a, b]) => `${n(x + a)} ${n(y + b)}`).join('L')}z`;
const ovale = (cx, cy, rx, ry) => `M${n(cx - rx)} ${n(cy)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0z`;

// ---------- Les terrains ----------

/** Un sapin : trois étages de branches et un bout de tronc. (x, y) est le pied, h la hauteur ; `fin` ajoute les petits traits. */
function sapin(x, y, h, fin) {
  const w = h * 0.36;
  const droite = [[0, -h], [0.6 * w, -0.64 * h], [0.3 * w, -0.64 * h], [0.85 * w, -0.36 * h], [0.45 * w, -0.36 * h], [w, -0.1 * h]];
  const gauche = droite.slice(1).reverse().map(([a, b]) => [-a, b]);
  return trace('d-sapin', `${polygone(x, y, [...droite, ...gauche])}M${n(x)} ${n(y - 0.1 * h)}V${n(y)}`)
    + (fin ? trace('d-fin', `M${n(x + 0.12 * w)} ${n(y - 0.5 * h)}l${n(0.3 * w)} ${n(0.1 * h)}M${n(x + 0.2 * w)} ${n(y - 0.24 * h)}l${n(0.4 * w)} ${n(0.1 * h)}`) : '');
}

/** Un feuillu : une couronne en trois bosses sur un tronc. */
function feuillu(x, y, h, fin) {
  const r = h * 0.42;
  const cy = y - h * 0.62;
  const couronne = `M${n(x - 0.95 * r)} ${n(cy + 0.35 * r)}A${n(0.55 * r)} ${n(0.55 * r)} 0 0 1 ${n(x - 0.6 * r)} ${n(cy - 0.6 * r)}A${n(0.65 * r)} ${n(0.65 * r)} 0 0 1 ${n(x + 0.5 * r)} ${n(cy - 0.7 * r)}A${n(0.6 * r)} ${n(0.6 * r)} 0 0 1 ${n(x + 0.95 * r)} ${n(cy + 0.3 * r)}A${n(1.3 * r)} ${n(1.3 * r)} 0 0 1 ${n(x - 0.95 * r)} ${n(cy + 0.35 * r)}z`;
  return trace('d-trait', `M${n(x)} ${n(y)}V${n(cy + 0.5 * r)}`) + trace('d-feuillu', couronne)
    + (fin ? trace('d-fin', `M${n(x + 0.2 * r)} ${n(cy - 0.25 * r)}q${n(0.35 * r)} ${n(0.2 * r)} ${n(0.3 * r)} ${n(0.6 * r)}`) : '');
}

/** Une colline : une bosse, hachurée sur son versant à l'ombre. */
function colline(x, y, w, h, fin) {
  return trace('d-colline', `M${n(x - w)} ${n(y)}Q${n(x - 0.35 * w)} ${n(y - 1.7 * h)} ${n(x + 0.25 * w)} ${n(y - 0.55 * h)}Q${n(x + 0.6 * w)} ${n(y - 0.05 * h)} ${n(x + w)} ${n(y)}`)
    + (fin ? trace('d-fin', `M${n(x - 0.02 * w)} ${n(y - 0.72 * h)}l${n(0.12 * w)} ${n(0.34 * h)}M${n(x + 0.2 * w)} ${n(y - 0.5 * h)}l${n(0.12 * w)} ${n(0.3 * h)}M${n(x + 0.42 * w)} ${n(y - 0.3 * h)}l${n(0.1 * w)} ${n(0.2 * h)}`) : '');
}

/** Une montagne : une cime dentelée, un versant dans l'ombre, un peu de neige. */
function montagne(x, y, w, h, fin) {
  return trace('d-montagne', polygone(x, y, [[-w, 0], [-0.42 * w, -0.6 * h], [-0.3 * w, -0.52 * h], [-0.08 * w, -h], [0.12 * w, -0.72 * h], [0.26 * w, -0.82 * h], [0.55 * w, -0.4 * h], [w, 0]]))
    + trace('d-ombre', polygone(x, y, [[-0.08 * w, -h], [0.12 * w, -0.72 * h], [0.26 * w, -0.82 * h], [0.55 * w, -0.4 * h], [w, 0], [0.3 * w, 0], [0.14 * w, -0.34 * h], [0.02 * w, -0.6 * h]]))
    + trace('d-neige', polygone(x, y, [[-0.08 * w, -h], [-0.27 * w, -0.7 * h], [-0.15 * w, -0.75 * h], [-0.06 * w, -0.62 * h], [0.03 * w, -0.76 * h]]))
    + (fin ? trace('d-fin', `M${n(x - 0.5 * w)} ${n(y - 0.3 * h)}l${n(0.1 * w)} ${n(0.22 * h)}M${n(x - 0.3 * w)} ${n(y - 0.34 * h)}l${n(0.08 * w)} ${n(0.2 * h)}`) : '');
}

/** Une touffe d'herbe ou de bruyère : trois brins. */
const touffe = (x, y, h) => `M${n(x - 0.45 * h)} ${n(y - 0.75 * h)}L${n(x)} ${n(y)}V${n(y - h)}M${n(x)} ${n(y)}l${n(0.5 * h)} ${n(-0.7 * h)}`;

/** Une pierre posée. */
const pierre = (x, y, t) => polygone(x, y, [[-t, 0], [-0.6 * t, -0.8 * t], [0.3 * t, -t], [t, -0.3 * t], [0.9 * t, 0]]);

/** Une ligne de vagues. */
function vagues(x, y, w, creux) {
  const pas = w / 4;
  return `M${n(x - w)} ${n(y)}q${n(pas / 2)} ${n(-creux)} ${n(pas)} 0${`t${n(pas)} 0`.repeat(7)}`;
}

function dessinForet(q, r, x, y, T, fin) {
  // Les bois vont par bosquets : ici plutôt des sapins, là plutôt des feuillus.
  const sombre = alea(Math.floor((q + r / 2) / 3), Math.floor(r / 3), 5) < 0.55;
  const places = [[-0.46, -0.08], [0.44, -0.2], [0, 0.52], [-0.04, -0.58]].slice(0, alea(q, r, 1) < 0.55 ? 4 : 3);
  return places
    .map(([a, b], i) => ({ x: x + (a + (alea(q, r, 10 + i) - 0.5) * 0.26) * T, y: y + (b + (alea(q, r, 20 + i) - 0.5) * 0.22) * T, h: (0.78 + alea(q, r, 30 + i) * 0.3) * T, sapin: (alea(q, r, 40 + i) < 0.84) === sombre }))
    .sort((a, b) => a.y - b.y)
    .map((a) => (a.sapin ? sapin(a.x, a.y, a.h, fin) : feuillu(a.x, a.y, a.h * 0.86, fin)))
    .join('');
}

function dessinPlaine(q, r, x, y, T, fin) {
  // Les champs se serrent autour du bourg (au centre de la carte) et se font rares au loin.
  const loin = (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
  const champs = loin <= 3 ? 0.42 : loin <= 5 ? 0.22 : 0.09;
  const v = alea(q, r, 1) - champs + 0.3;
  const dx = (alea(q, r, 2) - 0.5) * 0.3 * T;
  const dy = (alea(q, r, 3) - 0.5) * 0.3 * T;
  if (v < 0.3) {
    // Un champ : une parcelle et ses sillons, couchés d'un côté ou de l'autre.
    const pente = (alea(q, r, 4) < 0.5 ? -1 : 1) * (0.1 + alea(q, r, 5) * 0.14) * T;
    const w = 0.56 * T;
    const sillons = [-0.36, -0.18, 0, 0.18, 0.36].map((k) => `M${n(x + dx - w)} ${n(y + dy + k * T - pente)}L${n(x + dx + w)} ${n(y + dy + k * T + pente)}`).join('');
    const parcelle = polygone(x + dx, y + dy, [[-w, -0.45 * T - pente], [w, -0.45 * T + pente], [w, 0.45 * T + pente], [-w, 0.45 * T - pente]]);
    return trace(alea(q, r, 6) < 0.5 ? 'd-champ' : 'd-champ ble', parcelle) + trace('d-fin', sillons);
  }
  if (v < 0.62) {
    const brins = touffe(x + dx - 0.3 * T, y + dy + 0.1 * T, 0.2 * T) + (alea(q, r, 6) < 0.6 ? touffe(x + dx + 0.34 * T, y + dy - 0.22 * T, 0.17 * T) : '');
    return trace('d-fin', brins);
  }
  if (v < 0.7) return feuillu(x + dx, y + dy + 0.4 * T, 0.72 * T, fin);
  if (v < 0.78) {
    // Deux meules de foin.
    const meule = (a, b, t) => `M${n(a - t)} ${n(b)}q${n(t * 0.1)} ${n(-1.5 * t)} ${n(t)} ${n(-1.6 * t)}q${n(t * 0.9)} ${n(0.1 * t)} ${n(t)} ${n(1.6 * t)}z`;
    return trace('d-meule', meule(x + dx - 0.25 * T, y + dy + 0.2 * T, 0.2 * T)) + trace('d-meule', meule(x + dx + 0.28 * T, y + dy + 0.3 * T, 0.16 * T));
  }
  return v < 0.9 ? trace('d-fin', `M${n(x + dx)} ${n(y + dy)}h${n(0.14 * T)}M${n(x + dx + 0.3 * T)} ${n(y + dy + 0.24 * T)}h${n(0.12 * T)}M${n(x + dx - 0.34 * T)} ${n(y + dy + 0.3 * T)}h${n(0.12 * T)}`) : '';
}

function dessinColline(q, r, x, y, T, fin) {
  const dx = (alea(q, r, 2) - 0.5) * 0.24 * T;
  const fond = alea(q, r, 1) < 0.6 ? colline(x + dx + 0.34 * T, y - 0.12 * T, 0.42 * T, 0.36 * T, fin) : '';
  const brins = alea(q, r, 3) < 0.35 ? trace('d-fin', touffe(x + dx - 0.5 * T, y + 0.55 * T, 0.15 * T)) : '';
  return fond + colline(x + dx - 0.1 * T, y + 0.38 * T, (0.58 + alea(q, r, 4) * 0.12) * T, (0.42 + alea(q, r, 5) * 0.14) * T, fin) + brins;
}

function dessinMontagne(q, r, x, y, T, fin) {
  const dx = (alea(q, r, 2) - 0.5) * 0.2 * T;
  const cote = alea(q, r, 3) < 0.5 ? -1 : 1;
  const fond = alea(q, r, 1) < 0.55 ? montagne(x + dx + cote * 0.42 * T, y + 0.05 * T, 0.42 * T, 0.7 * T, fin) : '';
  return fond + montagne(x + dx - cote * 0.08 * T, y + 0.5 * T, (0.66 + alea(q, r, 4) * 0.14) * T, (1.05 + alea(q, r, 5) * 0.3) * T, fin);
}

function dessinMarais(q, r, x, y, T, fin) {
  const dx = (alea(q, r, 2) - 0.5) * 0.3 * T;
  const dy = (alea(q, r, 3) - 0.5) * 0.2 * T;
  const v = alea(q, r, 1);
  let dessin = '';
  if (v < 0.36) dessin += trace('d-mare', ovale(x + dx + 0.1 * T, y + dy + 0.28 * T, 0.5 * T, 0.17 * T));
  dessin += trace('d-eau', vagues(x + dx - 0.1 * T, y + dy - 0.3 * T, 0.3 * T, 0.1 * T) + (v > 0.2 ? vagues(x + dx + 0.2 * T, y + dy + 0.34 * T, 0.3 * T, 0.1 * T) : ''));
  if (alea(q, r, 4) < 0.68) {
    // Des roseaux : des tiges et leurs massettes.
    const pied = [x - dx - 0.25 * T, y + dy + 0.18 * T];
    const tiges = [[-0.14, 0.52], [0, 0.68], [0.15, 0.46]].slice(0, alea(q, r, 5) < 0.5 ? 2 : 3);
    dessin += trace('d-trait', tiges.map(([a, h]) => `M${n(pied[0] + a * T)} ${n(pied[1])}v${n(-h * T)}`).join(''))
      + trace('d-massette', tiges.map(([a, h]) => ovale(pied[0] + a * T, pied[1] - h * T, 0.045 * T, 0.12 * T)).join(''));
  }
  return dessin;
}

function dessinLande(q, r, x, y, T, fin) {
  const v = alea(q, r, 1);
  const p = (k, e) => (alea(q, r, k) - 0.5) * e * T;
  let dessin = trace('d-bruyere', touffe(x - 0.36 * T + p(2, 0.3), y - 0.1 * T + p(3, 0.3), 0.22 * T) + touffe(x + 0.34 * T + p(4, 0.3), y + 0.36 * T + p(5, 0.2), 0.2 * T) + (v < 0.5 ? touffe(x + 0.1 * T + p(6, 0.3), y - 0.42 * T + p(7, 0.2), 0.18 * T) : ''));
  if (v > 0.3) dessin += trace('d-pierre', pierre(x + 0.24 * T + p(8, 0.3), y - 0.02 * T + p(9, 0.3), (0.13 + alea(q, r, 10) * 0.08) * T));
  if (v > 0.62) dessin += trace('d-pierre', pierre(x - 0.2 * T + p(11, 0.3), y + 0.46 * T + p(12, 0.16), 0.11 * T));
  if (alea(q, r, 13) < 0.09) {
    // Un arbre mort, de loin en loin.
    const [a, b] = [x - 0.05 * T + p(14, 0.3), y + 0.2 * T];
    dessin += trace('d-trait', `M${n(a)} ${n(b)}v${n(-0.7 * T)}M${n(a)} ${n(b - 0.34 * T)}l${n(-0.24 * T)} ${n(-0.26 * T)}M${n(a)} ${n(b - 0.48 * T)}l${n(0.22 * T)} ${n(-0.24 * T)}`);
  }
  return dessin;
}

const TERRAINS = { foret: dessinForet, plaine: dessinPlaine, colline: dessinColline, montagne: dessinMontagne, marais: dessinMarais, lande: dessinLande };

/**
 * Le dessin à l'encre d'une case, selon son terrain : (x, y) est son centre, T sa taille. `fin` :
 * avec les petits traits (hachures, plis), à laisser de côté quand la carte montre loin.
 */
export function dessinTerrain(terrain, q, r, x, y, T, fin = true) {
  return TERRAINS[terrain]?.(q, r, x, y, T, fin) ?? '';
}

/** Un nuage dessiné, pour les terres que personne n'a encore vues. */
export function dessinNuage(q, r, x, y, T) {
  const t = (0.75 + alea(q, r, 2) * 0.5) * T;
  const [a, b] = [x + (alea(q, r, 3) - 0.5) * 0.5 * T, y + (alea(q, r, 4) - 0.5) * 0.4 * T];
  const corps = `M${n(a - 1.1 * t)} ${n(b + 0.3 * t)}a${n(0.36 * t)} ${n(0.36 * t)} 0 0 1 ${n(0.3 * t)} ${n(-0.62 * t)}a${n(0.5 * t)} ${n(0.5 * t)} 0 0 1 ${n(0.86 * t)} ${n(-0.26 * t)}a${n(0.42 * t)} ${n(0.42 * t)} 0 0 1 ${n(0.7 * t)} ${n(0.2 * t)}a${n(0.34 * t)} ${n(0.34 * t)} 0 0 1 ${n(0.3 * t)} ${n(0.68 * t)}z`;
  return trace('d-nuage', corps) + trace('d-nuage-pli', `M${n(a - 0.5 * t)} ${n(b + 0.02 * t)}q${n(0.3 * t)} ${n(-0.3 * t)} ${n(0.56 * t)} ${n(-0.04 * t)}M${n(a + 0.22 * t)} ${n(b + 0.04 * t)}q${n(0.2 * t)} ${n(-0.2 * t)} ${n(0.42 * t)} 0`);
}

// ---------- Les lieux ----------

// Chaque dessin tient dans une boîte de 24 de large, le sol à y = 6. Une lettre donne la matière :
// i trait d'encre, f trait fin, m mur clair, g pierre grise, b bois, t toit, v feuillage, o ouverture
// sombre, e eau (trait), l eau (nappe), n neige ou sel, a accent (fanion, feu), c chemin.
const VAGUES_BAS = 'M-12 5q1.500-2.200 3 0t3 0 3 0 3 0 3 0 3 0 3 0 3 0';
const VAGUES_HAUT = 'M-12 -1q1.500-2.200 3 0t3 0 3 0 3 0 3 0 3 0 3 0 3 0';
const sapinLieu = (x, h) => {
  const w = h * 0.36;
  return ['v', `M${x} ${n(6 - h)}l${n(0.6 * w)} ${n(0.36 * h)}h${n(-0.3 * w)}l${n(0.55 * w)} ${n(0.28 * h)}h${n(-0.4 * w)}l${n(0.55 * w)} ${n(0.26 * h)}h${n(-2 * w)}l${n(0.55 * w)} ${n(-0.26 * h)}h${n(-0.4 * w)}l${n(0.55 * w)} ${n(-0.28 * h)}h${n(-0.3 * w)}zM${x} ${n(6 - 0.1 * h)}V6`];
};

const LIEUX = {
  bourg: [
    ['t', 'M-9 -3l3.500-4.500 3.500 4.500zM3 -3l3-4 3 4z'],
    ['m', 'M-2 -3v-8h4v8z'], ['t', 'M-3.200 -11l3.200-6 3.200 6z'], ['i', 'M0 -17v-4.500'], ['a', 'M0 -21.500l5 1.500-5 1.500z'],
    ['m', 'M-13 6V-3h4v1.500h3V-3h4v1.500h4V-3h4v1.500h3V-3h4V6z'],
    ['m', 'M-16 6V-8h5V6z'], ['t', 'M-17 -8l3.500-6 3.500 6z'], ['m', 'M11 6V-8h5V6z'], ['t', 'M10 -8l3.500-6 3.500 6z'],
    ['o', 'M-2.500 6V2a2.500 2.500 0 015 0v4zM-14 -5h1v3h-1zM13 -5h1v3h-1z'],
    ['f', 'M-11 2h5M-9 4h4M5 2h5M4 4h4'],
  ],
  gue: [
    ['i', 'M8 -1v-6'], ['v', 'M8 -15c-5 0-6.500 5-5.500 9.500 1-2 2-2 2.500 0 .500-2.200 1.500-2.200 2.300 0 .700-2.200 1.700-2.200 2.400 0 .700-2 1.800-2 2.800 0 1.500-4.500.500-9.500-4.500-9.500z'],
    ['e', VAGUES_HAUT], ['e', VAGUES_BAS],
    ['g', 'M-9 2a2.200 1.300 0 104.400 0 2.200 1.300 0 10-4.400 0zM-3 1.500a2.200 1.300 0 104.400 0 2.200 1.300 0 10-4.400 0zM3.200 2.300a2.200 1.300 0 104.400 0 2.200 1.300 0 10-4.400 0z'],
  ],
  'moulin-abandonne': [
    ['m', 'M-4.500 6l1.500-12h6l1.500 12z'], ['t', 'M-4 -6l4-4.500 4 4.500z'], ['o', 'M-1.200 6V2.500h2.400V6zM-.800 -3h1.600v2h-1.600z'],
    ['b', 'M-10.500 -13.200l1.800-2.300 6.200 4.800-1.800 2.300zM8.600 -15.800l2.300 1.800-4.800 6.200-2.300-1.800z'],
    ['i', 'M0 -7.500l-9.500-7.200M0 -7.500l9-9M0 -7.500l9 6.500M0 -7.500l-6 6.500'],
  ],
  'chapelle-en-ruine': [
    ['m', 'M-11 6V-1l2-2.500 2 3 2.500-2H-1V6z'], ['m', 'M-1 6V-5l5-6.500 5 6.500V6z'],
    ['o', 'M2.500 6V1.500a1.500 1.500 0 013 0V6zM3 -5a1 1 0 102 0 1 1 0 10-2 0zM-8 1.500h1.500v3H-8z'],
    ['i', 'M4 -11.500v-6.500M1.800 -15.500h4.400'], ['g', 'M-14 6l1-2 2 .500.500 1.500zM10 6l.500-1.500 2-.500 1 2z'],
  ],
  'lisiere-de-foret': [sapinLieu(-1, 19), sapinLieu(-7.5, 14), sapinLieu(5.5, 15.5), ['b', 'M10 6V3.500h3V6z']],
  'bac-sur-la-riviere': [
    ['e', VAGUES_HAUT], ['i', 'M-13 1v-9M13 2v-9'], ['f', 'M-13 -7.500L-1 -9.500 13 -6.500'],
    ['b', 'M-9 -1.500h16l-2.500 4.500h-11z'], ['i', 'M-1 -1.500v-8'], ['m', 'M1.500 -1.500v-3h3.500v3z'], ['e', VAGUES_BAS],
  ],
  'village-pille': [
    ['m', 'M-11.500 6V0h8v6z'], ['t', 'M-13 0l5.500-5.500 5.500 5.500z'], ['m', 'M1 6v-7h9.500v7z'],
    ['i', 'M-.500 -1l6.200-6.500 6.300 6.500M2.800 -4.500h5.800M5.700 -7.500v6.500'], ['f', 'M6.500 -9c-2-2 2-3 0-5s2-3 0-5'],
    ['o', 'M-8.500 6V3h2v3zM4.500 6V2.500H7V6z'],
  ],
  'relais-de-poste': [
    ['m', 'M0 -8v-3.500h2.500v3.500z'], ['m', 'M-10 6v-8H3v8z'], ['t', 'M-12 -2l3-6.500H2l3 6.500z'],
    ['o', 'M-5 6V1.500h3V6zM-.500 0h2v2h-2zM-8.500 0h2v2h-2z'], ['i', 'M8 6V-9h6'], ['a', 'M9.800 -8h4.200v4.200H9.800z'],
  ],
  pont: [
    ['m', 'M-13 -1q13-7 26 0v3.500h-3a3.500 4 0 00-7 0h-6a3.500 4 0 00-7 0h-3z'], ['i', 'M-13 -3.500q13-7 26 0'],
    ['f', 'M-6 -3.500v2M0 -4.800v2M6 -3.500v2'], ['e', VAGUES_BAS],
  ],
  'champ-de-bataille-oublie': [
    ['i', 'M-7 6V-6.500M-9.800 -3h5.600M2.500 6L6 -11M-1 6v-16.500'], ['g', 'M6.300 -12.500l-2 3.600 2.800.600zM8 6a3 3 0 016 0z'],
    ['t', 'M-1 -10.500h-7l1.800 2-1.800 2 2.200 1.500-1.200 2h6z'], ['f', 'M-12 -13l1.500 1 1.500-1M8.500 -16l1.500 1 1.500-1M11 -9.500l1.200.800 1.200-.800'],
  ],
  saline: [
    ['l', 'M-13 6l3-5.500h8.500l-3 5.500zM-2 6l3-5.500h8.500l-3 5.500z'], ['n', 'M-9.500 -1.500l3-5 3 5zM1 -2.500l3.500-6 3.500 6z'],
    ['i', 'M11 6V-6'], ['f', 'M9 -6h4M9.500 -6v2M11 -6v2M12.500 -6v2'],
  ],
  'vignoble-en-terrasses': [
    ['m', 'M-2.500 -6.500v-4h5v4z'], ['t', 'M-3.700 -10.500l3.700-3.700 3.700 3.700z'],
    ['i', 'M-13 6q13-4.500 26 0M-10.500 1q10.500-3.800 21 0M-7.500 -4q7.500-3.200 15 0'],
    ['f', 'M-8.500 4.300v-3.200M-3 3.400v-3.200M3 3.400v-3.200M8.500 4.300v-3.200M-5.500 -.700v-3.200M0 -1.400v-3.200M5.500 -.700v-3.200'],
    ['v', 'M-9.600 1a1.100 1.100 0 102.200 0 1.100 1.100 0 10-2.200 0zM-4.100 .100a1.100 1.100 0 102.200 0 1.100 1.100 0 10-2.200 0zM1.900 .100a1.100 1.100 0 102.200 0 1.100 1.100 0 10-2.200 0zM7.400 1a1.100 1.100 0 102.200 0 1.100 1.100 0 10-2.200 0z'],
  ],
  'domaine-de-chasse': [
    sapinLieu(9.5, 15), ['b', 'M-10 6v-7.500H3V6z'], ['t', 'M-12 -1.500L-3.500 -9.500 5 -1.500z'], ['o', 'M-5 6V1.500h3V6z'],
    ['f', 'M-3.500 -2.500v-2.500c-2.200 0-3.200-1-3.200-2.800M-3.500 -5c2.200 0 3.200-1 3.200-2.800M-5.200 -5.600v-1.600M-1.800 -5.600v-1.600'],
  ],
  'foire-aux-bestiaux': [
    ['n', 'M-12 6l5.500-10.500L-1 6z'], ['f', 'M-8.800 0L-9.500 6M-4.200 0l.700 6'], ['o', 'M-7.500 6l1-4.500 1 4.500z'], ['i', 'M-6.500 -4.500v-4'], ['a', 'M-6.500 -8.500l3.500 1.100-3.500 1.100z'],
    ['t', 'M0 6l6-12.500L12 6z'], ['o', 'M5 6l1-5.500L7 6z'], ['i', 'M6 -6.500V-11'], ['a', 'M6 -11l3.500 1.100-3.500 1.100z'],
  ],
  'tour-en-ruine': [
    ['m', 'M-5 6V-9l2.500 1.500 1.500-4.500 2 3.500 2-1.500 2 4.500V6z'], ['o', 'M-1 -4.500h2v3.500h-2zM-1.500 6V2.500a1.500 1.500 0 013 0V6z'],
    ['f', 'M2.200 -2l1.300 2-1 2.200M-3.500 -6l1 1.500'], ['g', 'M6 6l1.500-2.500 2.500 1 1 1.500zM-10 6l1-1.800 2.200.300.800 1.500z'],
  ],
  'mine-effondree': [
    ['g', 'M-13.500 6c2-8.500 6.500-13.500 12.500-13.500S10.500 -2.500 13.500 6z'], ['o', 'M-4 6v-7h8v7z'],
    ['b', 'M-6.500 6V-3.500h13V6h-2.300V-1.200h-8.400V6z'], ['b', 'M-3.800 6l5.300-6.200 1.400 1-4.400 5.200z'],
    ['g', 'M.500 6l.800-1.800 2 .300.700 1.500z'], ['f', 'M-10 0l1.500 2.500M9.500 -1l-1 2'],
  ],
  cimetiere: [
    ['f', 'M-13 6h26'], ['g', 'M-10.500 6V.500a2.700 2.700 0 015.400 0V6zM3 6V2a2.200 2.200 0 014.400 0v4z'], ['f', 'M-9 1.500h2.400M-7.800 .300v3'],
    ['i', 'M-1.500 6V-6M-4.800 -2.500h6.600M11 6v-9.500l-2.800-3.200M11 -3.500l3-3.800M11 -1l-2.200-1.500'],
  ],
  'aqueduc-en-ruine': [
    ['m', 'M-14 6V-6.500H7v3.200l-2 1 1 2.300H4V6H1V1a2.500 2.500 0 00-5 0v5h-3V1a2.500 2.500 0 00-5 0v5z'], ['f', 'M-14 -4.300H6'],
    ['m', 'M9 6v-7l1.500-1.200 1.500 2.200v6z'], ['g', 'M5.500 6l.800-1.500 1.500.300.400 1.200z'],
  ],
  'village-sur-pilotis': [
    ['i', 'M-7.500 4.500v-6.500M-1 4.500v-6.500M5.500 4.500v-6.500'], ['b', 'M-10.500 -2h19v-1.800h-19z'], ['b', 'M-7.500 -3.800v-5h9.500v5z'],
    ['t', 'M-9.500 -8.800l7-6.200 7 6.200z'], ['o', 'M-4 -3.800v-3.200h2.200v3.200z'], ['e', VAGUES_BAS], ['f', 'M10.500 4v-7.500M12.500 4v-5.500'],
  ],
  'col-de-montagne': [
    ['g', 'M-14 6l8.500-18.500 5 10.500L0 6z'], ['g', 'M-2 6l2-7.500 6-9.500 8.500 17z'],
    ['n', 'M-5.500 -12.500l-2.400 5.300 2.300-1.300 1.700 1.500 1-1.500zM6 -11l-2.600 4.100 2.400-.800 1.600 1.600 1.400-1.200z'],
    ['f', 'M-3.500 -5l1.800 5.500M8.500 -4.500l2.800 6.500M10.800 -2l1.800 3.500'], ['c', 'M-1 6c-1.200-3 1.200-4.500 0-7.500'],
  ],
  'fort-abandonne': [
    ['g', 'M-13 6V-4h3v1.500h3V-4h3v1.500h2l1 2.200 2-1 1 2.800h2V6z'], ['g', 'M5.500 6V-10.500h2.300v1.700h1.900v-1.700H12V6z'],
    ['o', 'M-6.500 6V1.500a2 2 0 014 0V6zM8.300 -5.500h1v3.200h-1z'], ['i', 'M8.700 -10.500V-15'], ['f', 'M-11 1h4M-10 3.500h3M8.700 -15l3 2'],
  ],
  'foret-petrifiee': [
    ['p', 'M-7 6V-5M-7 -1l-3.500-4M-7 -3l3-3.500M-7 -5l-1.500-4M-7 -5l2-4M4 6V-8M4 -2l-4-4M4 -5l4-4M4 -8l-2-4.500M4 -8l2.500-4M8 -9l.500-3'],
    ['g', 'M-2.500 6l1-2.500 2.500-.500 1.500 3zM9 6l1-2 2 .500.800 1.500z'],
  ],
  marais: [
    ['l', 'M-12 3.500a7.500 2.600 0 1015 0 7.500 2.600 0 10-15 0z'], ['i', 'M-7 3V-6M-4 3V-8.500M-1 3v-8'],
    ['b', 'M-7.800 -6a.800 2 0 101.600 0 .800 2 0 10-1.600 0zM-4.800 -8.500a.800 2 0 101.600 0 .800 2 0 10-1.600 0zM-1.800 -5a.800 2 0 101.600 0 .800 2 0 10-1.600 0z'],
    ['i', 'M9 6V-5l-3-3.200M9 -2.500l3.200-3.200'], ['e', 'M4 6q1.500-2 3 0t3 0 3 0'],
  ],
  'camp-de-brigands': [
    ['m', 'M-13 6l6.500-11L0 6z'], ['o', 'M-8 6l1.500-5.500L-5 6z'], ['f', 'M-6.500 -5l-1-2M-6.500 -5l1-2'],
    ['t', 'M4 6l4.500-8.500L13 6z'], ['i', 'M13.500 6V-12'], ['t', 'M13.500 -12l-5.500 1.600 5.500 2.200z'],
    ['i', 'M-.500 6l4.500-1.500M-.500 4.500l4.500 1.500'], ['a', 'M1.800 0c1.200 1.600 2 2.500 2 3.700a2 2 0 01-4 0c0-1.200.800-2.100 2-3.700z'],
  ],
  'grotte-de-glace': [
    ['g', 'M-13.500 6c1-9.500 5-15.500 12.500-15.500 8 0 12.500 6 14.500 15.500z'], ['o', 'M-6.500 6c0-6.500 2.200-9.500 6-9.500s6 3 6 9.500z'],
    ['n', 'M-5 -1.500l1 4.500 1-5.300zM-1.800 -3.300l1.200 5.800 1.200-5.800zM1.700 -2.700l1 4.700 1.100-4zM-6.500 -7c2.500-2.500 8.500-3.200 13 .500-3.200-1-4.500 1-6.500 0s-3.500 0-6.500-.500z'],
  ],
  defaut: [['m', 'M-3.500 6v-9h7v9z'], ['t', 'M-4.700 -3l4.700-5.500 4.700 5.500z'], ['o', 'M-1 6V2.500h2V6z']],
};

/** Les genres de lieu qui ont leur dessin (les autres prennent le dessin par défaut). */
export const LIEUX_DESSINES = Object.keys(LIEUX).filter((k) => k !== 'defaut' && k !== 'bourg');

const groupe = (traces, x, y, e, classe) => `<g class="${classe}" transform="translate(${n(x)} ${n(y)}) scale(${e.toFixed(3)})">${traces.map(([k, d]) => `<path class="l-${k}" d="${d}"/>`).join('')}</g>`;

/** Le petit dessin d'un lieu selon son genre, posé en (x, y), à l'échelle e (1 : 24 de large). */
export const dessinLieu = (genre, x, y, e) => groupe(LIEUX[genre] ?? LIEUX.defaut, x, y, e, 'dessin-lieu');

/** Le bourg des joueurs : une enceinte, deux tours, un clocher et son fanion. */
export const dessinBourg = (x, y, e) => groupe(LIEUX.bourg, x, y, e, 'dessin-lieu dessin-bourg');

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

/** Les filtres et dégradés de la carte : lavis fondu, grain du parchemin, tremblé de la plume, ombre des bords. */
export function reserves(x, y, l, h, T, u) {
  const zone = `filterUnits="userSpaceOnUse" x="${n(x)}" y="${n(y)}" width="${n(l)}" height="${n(h)}"`;
  return `<defs>
    <filter id="carte-lavis" ${zone}><feGaussianBlur stdDeviation="${n(T * 0.42)}"/></filter>
    <filter id="carte-grain" ${zone} color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${(0.011 / u).toFixed(4)}" numOctaves="5" seed="11" result="taches"/>
      <feColorMatrix in="taches" type="matrix" values="0 0 0 0 0.07  0 0 0 0 0.05  0 0 0 0 0.02  1.25 0 0 0 -0.47"/>
    </filter>
    <filter id="carte-fibres" ${zone} color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${(0.5 / u).toFixed(4)} ${(0.09 / u).toFixed(4)}" numOctaves="2" seed="4"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0.9  0 0 0 0 0.82  0 0 0 0 0.62  0.9 0 0 0 -0.36"/>
    </filter>
    <filter id="carte-plume" ${zone}>
      <feTurbulence type="fractalNoise" baseFrequency="${(0.045 / u).toFixed(4)}" numOctaves="2" seed="3" result="bruit"/>
      <feDisplacementMap in="SourceGraphic" in2="bruit" scale="${n(1.5 * u)}" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <radialGradient id="carte-ombre" cx="50%" cy="48%" r="72%"><stop offset="0.55" stop-color="#0c0906" stop-opacity="0"/><stop offset="1" stop-color="#0c0906" stop-opacity="0.72"/></radialGradient>
    <radialGradient id="carte-halo"><stop offset="0" stop-color="#7a6947" stop-opacity="0.95"/><stop offset="0.62" stop-color="#75643f" stop-opacity="0.72"/><stop offset="1" stop-color="#6b5b40" stop-opacity="0"/></radialGradient>
  </defs>`;
}
