// Les objets de la ville à l'encre : le camp (tentes, feu, étendard, charrette), la place (puits, étals,
// lanternes, brasero), le décor (sapins, rochers, ruines). L'origine de chaque objet est au milieu de son
// pied ; la lumière vient d'en haut à gauche, et la scène retourne ce qui est à gauche du feu. Chaque
// objet donne sa boîte, son dessin, son ombre au sol et, s'il y a lieu, ses lumières (feux), ce qui brille
// par soi-même (vif) et où dansent ses flammes. Aucune règle : seulement du dessin.

import { TAU, trace, ruban, ell, mel, alea } from '../encre.js';
import { VITRE, BRAISE, CORDE, GRILLE, rect, ligne, anneau, flammes } from './outils.js';

export function corbeau(S, x, y, k = 1) {
  const p = (pts) => pts.map(([a, b, r]) => [x + a * k, y + b * k, r]);
  S.noir(trace(p([[-42, 8], [-24, -14, 1], [0, -40, 1], [16, -46, 1], [38, -38], [20, -30], [22, -8, 1], [8, 10, 1], [-14, 8]])));
  S.trait(ligne(...p([[2, 8], [2, 24]])), 1.6); S.trait(ligne(...p([[-8, 8], [-9, 24]])), 1.6);
}
export function roue(S, x, y, r, loin) {
  const o = { decal: 3, loin: loin ? 0.4 : 0 };
  for (let a = 0; a < 8; a++) S.forme(ruban([[x, y], [x + Math.cos((a * TAU) / 8 + 0.2) * (r - 5), y + Math.sin((a * TAU) / 8 + 0.2) * (r - 5)]], [3, 2.4]), 'bois', { ...o, decal: 1.5, trait: 0.9 });
  S.forme(anneau(x, y, r, 10), 'boisSombre', o); S.forme(ell(x, y, 9, 9), 'fer', { ...o, metal: !loin });
}
export function caisse(S, x, l, h, p = 26) {
  S.forme(trace([[x, -h], [x + p * 0.7, -h - p], [x + l + p * 0.7, -h - p], [x + l, -h]]), 'bois', { decal: 3, eclat: 0.5 });
  S.forme(trace([[x + l, 0], [x + l, -h], [x + l + p * 0.7, -h - p], [x + l + p * 0.7, -p]]), 'boisSombre', { decal: 4 });
  S.forme(rect(x, -h, l, h), 'bois', { decal: 5 });
  S.pli(ligne([x + 4, -h * 0.5], [x + l - 4, -h * 0.5]), 1); S.pli(ligne([x + 6, -5], [x + l - 6, -h + 5]), 1.3);
}
export function tonneau(S, x, r = 34, h = 98) {
  S.forme(trace([[x - r * 0.8, 0], [x - r, -h * 0.5, 1], [x - r * 0.8, -h], [x + r * 0.8, -h], [x + r, -h * 0.5, 1], [x + r * 0.8, 0]]), 'bois', { decal: 8 });
  S.forme(ell(x, -h, r * 0.8, r * 0.26), 'boisSombre', { decal: 2 });
  for (const k of [0.2, 0.78]) S.pli(ligne([x - r * 0.92, -h * k], [x, -h * k + 7, 1], [x + r * 0.92, -h * k]), 2.6);
  for (const dx of [-r * 0.4, 0, r * 0.4]) S.pli(ligne([x + dx, -6], [x + dx * 1.2, -h * 0.5], [x + dx, -h + 8]), 0.9);
}
const tente = ({ l = 300, h = 290, cote = 220 } = {}) => {
  const fx = -cote / 2 - 10;
  return { l, h, fx, A: [fx - l / 2, 0], B: [fx + l / 2, 0], C: [fx, -h], D: [fx + l / 2 + cote, -cote * 0.2], E: [fx + cote, -h - cote * 0.13], O: [fx + l * 0.02, -h * 0.72] };
};

export const OBJETS = {
  tente: {
    boite: (o) => { const t = tente(o); return [t.A[0] - 84, t.E[1] - 60, t.D[0] + 76, 34]; },
    ombre: (o) => { const t = tente(o); return [(t.l + (o.cote ?? 220)) * 0.56, 34, (o.cote ?? 220) * 0.2, -10]; },
    dessin(S, o = {}) {
      const { toile = 'toile', fanion = false } = o, { l, h, fx, A, B, C, D, E, O } = tente(o);
      S.trait(ligne(E, [D[0] + 56, D[1] + 6]), 1.6, CORDE);
      // le pan qui fuit, dans l'ombre
      S.forme(trace([C, E, D, B]), toile, { decal: 16, loin: 0.3 });
      for (const k of [0.34, 0.67]) S.pli(ligne(mel(C, E, k), mel(B, D, k)), 1.1);
      S.hachurer(trace([mel(C, B, 0.5), mel(E, D, 0.5), D, B]), 0.5);
      // la façade, son entrée : un pan relevé sur le noir du dedans
      S.forme(trace([A, C, B]), toile, { decal: 13 });
      S.pli(ligne(mel(A, C, 0.5), [A[0] + l * 0.27, 0]), 1);
      S.noir(trace([O, [fx - l * 0.14, 0], [fx + l * 0.13, 0]]));
      S.forme(trace([O, [fx + l * 0.13, 0], [fx + l * 0.27, 0], [fx + l * 0.2, -h * 0.34, 1]]), toile, { decal: 5 });
      S.forme(trace([[fx - l * 0.31, -h * 0.2], [fx - l * 0.21, -h * 0.24], [fx - l * 0.19, -h * 0.12], [fx - l * 0.3, -h * 0.09]]), 'bure', { decal: 3, trait: 0.9 });
      // les mâts, le hauban, le piquet
      S.forme(ruban([[C[0], C[1] + 8], [C[0], C[1] - 24]], [3.6, 3]), 'bois', { decal: 2 });
      S.forme(ruban([[E[0], E[1] + 8], [E[0], E[1] - 18]], [3.4, 2.8]), 'boisSombre', { decal: 2 });
      S.trait(ligne([C[0], C[1] - 14], [A[0] - 62, 10]), 1.6, CORDE);
      S.forme(ruban([[A[0] - 66, 14], [A[0] - 58, -12]], [3.4, 2.6]), 'bois', { decal: 1.6 });
      if (fanion) S.forme(trace([[C[0] + 2, C[1] - 24], [C[0] + 60, C[1] - 12], [C[0] + 2, C[1] - 1]]), 'rouge', { decal: 4 });
    },
    vif(ctx, o = {}) {
      if (!o.allumee) return;
      const { l, h, fx } = tente(o), tri = (k, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(fx - l * 0.02, -h * 0.44 * k); ctx.lineTo(fx - l * 0.1 * k, 0); ctx.lineTo(fx + l * 0.09 * k, 0); ctx.closePath(); ctx.fill(); };
      tri(1, VITRE[0]); tri(0.6, VITRE[1]);
    },
    feux: (o = {}) => (o.allumee ? [{ x: tente(o).fx, y: -30, r: 240, f: 0.6, g: 0 }] : []),
  },
  feu: {
    boite: () => [-90, -150, 90, 40], ombre: () => null,
    dessin(S) {
      const pierres = (sens) => { for (let i = 0; i < 5; i++) { const a = (i / 4) * Math.PI, x = -Math.cos(a) * 60, y = -4 - sens * Math.sin(a) * 20; S.forme(ell(x, y - 7, 15 + (i % 2) * 4, 10), i % 2 ? 'pierre' : 'pierreSombre', { decal: 4 }); } };
      pierres(1);
      S.forme(ruban([[-46, -4], [20, -42]], [8, 7]), 'bois', { decal: 3 }); S.forme(ruban([[46, -6], [-18, -46]], [8, 7]), 'boisSombre', { decal: 3 }); S.forme(ruban([[-30, 0], [34, -6]], [9, 8]), 'boisSombre', { decal: 3 });
      pierres(-1);
    },
    vif(ctx, o, { flammes: avecFlammes }) {
      ctx.fillStyle = BRAISE; for (const [x, y] of [[-22, -8], [10, -4], [26, -12], [-6, -14]]) ctx.fillRect(x, y, 9, 5);
      if (avecFlammes) flammes(ctx, 0, -10, 46, 118);
    },
    feux: () => [{ x: 0, y: -40, r: 600, f: 1, g: 1 }, { x: 0, y: -30, r: 250, f: 0.5, g: 2 }],
    flamme: { x: 0, y: -12, l: 46, h: 118 },
  },
  etendard: {
    boite: () => [-90, -500, 90, 30], ombre: () => [44, 14],
    dessin(S, { fond = 'rouge', signe = null, glyphe = null } = {}) {
      for (const [x, y, r] of [[-22, -2, 18], [18, 0, 20], [-2, -16, 17]]) S.forme(ell(x, y - 6, r, r * 0.66), 'pierre', { decal: 5 });
      S.forme(ruban([[0, -14], [0, -440]], [5, 4]), 'bois', { decal: 2.4 });
      S.forme(ruban([[-74, -406], [74, -406]], [4, 4]), 'boisSombre', { decal: 2 });
      S.forme(trace([[0, -438], [-9, -454], [0, -488], [9, -454]]), 'fer', { decal: 3, metal: true });
      S.forme(trace([[-64, -402], [64, -402], [66, -262], [36, -226], [2, -258], [-32, -224], [-64, -260]]), fond, { decal: 12 });
      S.forme(rect(-64, -394, 128, 12), signe ?? 'or', { decal: 2, trait: 0.8 });
      // l'emblème choisi à la fondation (un glyphe de 24 de côté), sinon le corbeau
      if (glyphe && globalThis.Path2D) S.dans(-48, -372, 0, () => { S.ctx.fillStyle = S.couleur(signe ?? 'or'); S.ctx.fill(new Path2D(glyphe), 'evenodd'); S.trait(new Path2D(glyphe), 0.3); }, 4);
      else corbeau(S, 0, -296, 0.86);
      S.pli(ligne([-36, -380], [-38, -250]), 1); S.pli(ligne([30, -380], [33, -252]), 1);
    },
  },
  piquets: {
    boite: ({ n = 3, pas = 170 } = {}) => [(-(n - 1) / 2) * pas - 20, -135, ((n - 1) / 2) * pas + 20, 16], ombre: () => null,
    dessin(S, { n = 3, pas = 170 } = {}) {
      const xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * pas);
      for (let i = 0; i + 1 < n; i++) S.trait(ligne([xs[i] + 2, -94], [(xs[i] + xs[i + 1]) / 2, -66, 1], [xs[i + 1] + 2, -94]), 2.4, CORDE);
      for (const x of xs) { S.forme(trace([[x - 8, 0], [x - 7, -100], [x + 2, -122], [x + 9, -100], [x + 8, 0]]), 'bois', { decal: 3 }); S.pli(ligne([x - 8, -90], [x + 9, -95]), 1.8); }
    },
  },
  caisses: {
    boite: () => [-110, -150, 110, 20], ombre: () => [100, 22],
    dessin(S) { caisse(S, -96, 74, 62); caisse(S, -80, 56, 46 + 62, 22); tonneau(S, 46); },
  },
  charrette: {
    boite: () => [-190, -230, 350, 30], ombre: () => [200, 30, 40],
    dessin(S) {
      roue(S, 34, -56, 54, true);
      S.forme(trace([[-160, -82], [150, -82], [158, -98], [-152, -98]]), 'boisSombre', { decal: 3 });
      S.forme(trace([[-158, -98], [-166, -152], [152, -152], [160, -98]]), 'bois', { decal: 6 });
      for (const x of [-110, -56, 0, 56, 106]) S.pli(ligne([x, -100], [x - 1, -150]), 1.2);
      S.pli(ligne([-161, -126], [156, -126]), 1.2);
      // le chargement : des sacs sous une bâche
      S.forme(trace([[-152, -152], [-130, -198, 1], [-72, -210, 1], [-12, -188, 1], [38, -204, 1], [100, -192, 1], [146, -152]]), 'sac', { decal: 9 });
      S.pli(ligne([-70, -206], [-58, -154]), 1.1); S.pli(ligne([36, -202], [48, -154]), 1.1);
      S.forme(ruban([[156, -102], [296, -42], [330, -8]], [5, 4.6, 4]), 'bois', { decal: 2.4 });
      S.forme(ruban([[-120, -84], [-128, -4]], [4.4, 4]), 'boisSombre', { decal: 2 });
      roue(S, -22, -62, 62, false);
    },
  },
  ruine: {
    boite: () => [-215, -280, 240, 30], ombre: () => [200, 26],
    dessin(S) {
      const mur = [[-190, 0], [-190, -170], [-152, -178], [-142, -244], [-92, -256], [-70, -202], [-10, -198], [10, -150], [70, -142], [90, -92], [150, -86], [190, -30], [190, 0]];
      S.forme(trace(mur.map(([x, y]) => [x + 24, y - 18])), 'pierreSombre', { decal: 6, loin: 0.3 });
      S.forme(trace(mur), 'pierre', { decal: 15 });
      for (let y = -36; y > -250; y -= 38) { const fin = mur.filter(([, my]) => my <= y).map(([mx]) => mx); if (fin.length) S.pli(ligne([-188, y], [Math.max(...fin) + 14, y - 2]), 1); }
      for (const [x, y] of [[-150, -36], [-96, -36], [-30, -36], [40, -36], [110, -36], [-120, -74], [-60, -74], [10, -74], [70, -74], [-150, -112], [-90, -112], [-30, -112], [-120, -150], [-64, -150], [-160, -188], [-110, -226]]) S.pli(ligne([x, y], [x + 1, y + 36]), 0.9);
      S.noir(trace([[-178, -66], [-178, -128], [-164, -158, 1], [-150, -128], [-150, -66]]));
      S.forme(trace([[-60, -196], [-20, -198], [-8, -176], [-40, -180]]), 'mousse', { decal: 3, trait: 0.8 });
      S.forme(trace([[84, -90], [140, -86], [150, -70], [100, -74]]), 'mousse', { decal: 3, trait: 0.8 });
      for (const [x, y, r] of [[150, 4, 20], [196, 10, 15], [-204, 8, 16], [114, 14, 12]]) S.forme(ell(x, y - 8, r, r * 0.62), 'pierre', { decal: 5 });
    },
  },
  sapin: {
    boite: ({ h = 660, l = 280 } = {}) => [-l / 2 - 16, -h - 16, l / 2 + 16, 26], ombre: ({ l = 280 } = {}) => [l * 0.34, 18],
    dessin(S, { h = 660, l = 280, loin = 0.42 } = {}) {
      S.forme(ruban([[0, 4], [0, -h * 0.5]], [14, 9]), 'tronc', { decal: 4, loin: loin * 0.7 });
      const n = 6, pas = (h * 0.82) / n;
      for (let i = 0; i < n; i++) {
        const y0 = -h * 0.18 - pas * i, w = (l / 2) * (1 - i / (n + 0.4)), ht = pas * 1.56;
        S.forme(trace([[0, y0 - ht], [w * 0.48, y0 - ht * 0.44], [w * 0.36, y0 - ht * 0.42], [w, y0], [w * 0.56, y0 - 12], [w * 0.22, y0 + 10], [-w * 0.2, y0 - 8], [-w * 0.56, y0 + 8], [-w, y0], [-w * 0.36, y0 - ht * 0.42], [-w * 0.48, y0 - ht * 0.44]]), 'sapin', { decal: 11, loin });
      }
    },
  },
  arbreMort: {
    boite: () => [-150, -560, 190, 26], ombre: () => [46, 14],
    dessin(S) {
      S.forme(ruban([[0, 4], [-6, -150], [10, -300], [-4, -420], [8, -524]], [21, 15, 11, 7, 2.5]), 'tronc', { decal: 5 });
      for (const br of [[[6, -250], [70, -330], [120, -416], [152, -440]], [[-2, -330], [-70, -400], [-96, -470], [-128, -494]], [[2, -420], [44, -470], [52, -532]], [[92, -372], [132, -374], [172, -352]]]) S.forme(ruban(br, br.map((_, i) => 8 - i * 2)), 'tronc', { decal: 3 });
      corbeau(S, 112, -430, 0.5);
    },
  },
  torche: {
    boite: () => [-30, -270, 30, 20], ombre: () => [20, 8],
    dessin(S) {
      S.forme(ruban([[0, 2], [0, -200]], [5, 4]), 'bois', { decal: 2.2 });
      S.forme(trace([[-13, -196], [13, -196], [18, -226], [-18, -226]]), 'fer', { decal: 3, metal: true });
    },
    vif(ctx, o, { flammes: avecFlammes }) { ctx.fillStyle = BRAISE; ctx.fillRect(-10, -232, 20, 6); if (avecFlammes) flammes(ctx, 0, -228, 15, 42); },
    feux: () => [{ x: 0, y: -210, r: 330, f: 0.9, g: 3 }],
    flamme: { x: 0, y: -230, l: 13, h: 38 },
  },
  ratelier: {
    boite: () => [-100, -280, 110, 20], ombre: () => [90, 16],
    dessin(S) {
      for (const [x0, x1] of [[-52, -40], [-8, -14], [44, 30]]) { S.forme(ruban([[x0, 0], [x1, -244]], [3, 2.6]), 'bois', { decal: 1.6 }); S.forme(trace([[x1 - 7, -242], [x1, -272], [x1 + 7, -242], [x1, -234]]), 'fer', { decal: 2, metal: true }); }
      for (const x of [-78, 78]) S.forme(ruban([[x, 2], [x, -150]], [5.5, 5]), 'boisSombre', { decal: 2.4 });
      S.forme(ruban([[-84, -132], [84, -132]], [5, 5]), 'bois', { decal: 2.2 }); S.forme(ruban([[-84, -58], [84, -58]], [5, 5]), 'bois', { decal: 2.2 });
      S.forme(ell(28, -84, 40, 40), 'bois', { decal: 5 }); S.forme(ell(28, -84, 32, 32), 'rouge', { decal: 7 }); S.forme(ell(28, -84, 10, 10), 'fer', { decal: 3, metal: true });
    },
  },
  rondin: {
    boite: () => [-110, -50, 110, 20], ombre: () => [100, 14],
    dessin(S) {
      S.forme(ruban([[-84, -16], [84, -20]], [17, 17]), 'bois', { decal: 5 });
      S.forme(ell(-90, -16, 8, 16), 'sac', { decal: 2 });
      S.pli(ligne([-60, -24], [-10, -26]), 1); S.pli(ligne([10, -14], [66, -16]), 1);
    },
  },
  billot: {
    boite: () => [-60, -130, 80, 20], ombre: () => [44, 12],
    dessin(S) {
      S.forme(trace([[-34, 0], [-30, -44], [30, -44], [34, 0]]), 'tronc', { decal: 6 });
      S.forme(ell(0, -44, 30, 10), 'sac', { decal: 2 });
      S.forme(ruban([[6, -44], [48, -112]], [3.4, 3]), 'bois', { decal: 1.6 });
      S.forme(trace([[-8, -40], [20, -58], [28, -44], [6, -30]]), 'fer', { decal: 3, metal: true });
    },
  },
  rocher: {
    boite: ({ r = 80 } = {}) => [-r * 1.3, -r * 1.3, r * 1.3, 20], ombre: () => null,
    dessin(S, { r = 80, loin = 0.5 } = {}) {
      S.forme(trace([[-r * 1.15, 6], [-r, -r * 0.6, 1], [-r * 0.3, -r * 1.1], [r * 0.5, -r * 0.9, 1], [r * 1.15, -r * 0.2], [r * 1.1, 6]]), 'pierreSombre', { decal: 12, loin });
      S.pli(ligne([-r * 0.3, -r * 1.05], [-r * 0.1, -r * 0.4], [r * 0.3, -r * 0.1]), 1.2);
    },
  },
  buisson: {
    boite: ({ r = 80 } = {}) => [-r * 1.6, -r * 1.4, r * 1.6, 20], ombre: () => null,
    dessin(S, { r = 80, loin = 0.5 } = {}) {
      for (const [x, y, k] of [[-r * 0.8, -r * 0.3, 0.7], [r * 0.7, -r * 0.34, 0.74], [0, -r * 0.6, 1], [-r * 0.3, -r * 0.2, 0.6], [r * 0.3, -r * 0.16, 0.6]]) S.forme(ell(x, y, r * k, r * k * 0.74), 'sapin', { decal: 9, loin });
    },
  },
  puits: {
    boite: () => [-110, -290, 110, 24], ombre: () => [84, 18],
    dessin(S) {
      const o = { trait: 1.8, decal: 6 };
      for (const s of [-1, 1]) S.forme(ruban([[s * 58, -40], [s * 58, -214]], [6, 6]), 'boisSombre', { ...o, decal: 2.4 });
      S.forme(trace([[-66, -74], [-66, -8], [-30, 6, 1], [30, 6, 1], [66, -8], [66, -74]]), 'pierre', { ...o, decal: 10 });
      S.forme(ell(0, -74, 66, 20), 'pierreSombre', { ...o, decal: 3 }); S.noir(ell(0, -74, 48, 13));
      S.pli(ligne([-50, -40], [-10, -36]), 1.2); S.pli(ligne([8, -22], [48, -28]), 1.2);
      S.forme(ruban([[-64, -170], [64, -170]], [7, 7]), 'bois', { ...o, decal: 2.4 });
      S.trait(ligne([10, -170], [10, -96]), 1.8, CORDE); S.forme(trace([[-3, -98], [23, -98], [19, -72], [1, -72]]), 'bois', { trait: 1.2, decal: 3 });
      S.forme(trace([[-92, -200], [92, -200], [76, -262], [-76, -262]]), 'bardeau', { trait: 2, decal: 8 }); S.pli(ligne([-84, -230], [84, -230]), 1.4);
    },
  },
  etal: {
    boite: () => [-170, -290, 170, 24], ombre: () => [130, 18],
    dessin(S, { couleur = 'rouge' } = {}) {
      const o = { trait: 1.6, decal: 4 };
      for (const s of [-1, 1]) S.forme(ruban([[s * 112, 0], [s * 112, -250]], [5, 5]), 'boisSombre', { ...o, decal: 2 });
      S.forme(rect(-118, -78, 236, 62), 'bure', { ...o, decal: 8, loin: 0.2 }); S.forme(rect(-124, -92, 248, 16), 'planche', o);
      for (const [x, r, m] of [[-78, 26, 'sac'], [-34, 21, 'sac'], [8, 15, 'tuile'], [40, 17, 'tuile'], [86, 22, 'ocre']]) S.forme(ell(x, -92 - r * 0.62, r, r * 0.7), m, { trait: 1.2, decal: 4 });
      S.forme(trace([[-120, -262], [120, -262], [146, -190], [-146, -190]]), couleur, { trait: 1.8, decal: 9 });
      for (let i = 0; i < 6; i += 2) S.eclairer(trace([mel([-120, -262], [120, -262], i / 6), mel([-120, -262], [120, -262], (i + 1) / 6), mel([-146, -190], [146, -190], (i + 1) / 6), mel([-146, -190], [146, -190], i / 6)]), 0.3);
      for (let i = 0; i < 6; i++) S.forme(trace([[-146 + i * 48.7, -190], [-146 + (i + 1) * 48.7, -190], [-146 + (i + 0.5) * 48.7, -168]]), couleur, { trait: 1.2, decal: 3 });
      S.trait(ligne([60, -190], [60, -176]), 1.4, GRILLE); S.forme(rect(52, -176, 16, 22), 'fer', { trait: 1, decal: 2, metal: true });
    },
    vif(ctx) { ctx.fillStyle = VITRE[0]; ctx.fillRect(55, -173, 10, 16); },
    feux: () => [{ x: 60, y: -150, r: 300, f: 0.55, g: 1 }],
  },
  lanterne: {
    boite: () => [-40, -360, 90, 20], ombre: () => [22, 8],
    dessin(S) {
      S.forme(ruban([[0, 2], [0, -316]], [6, 4.4]), 'boisSombre', { decal: 2.4, trait: 1.6 });
      S.forme(ruban([[0, -306], [52, -318]], [3.4, 3]), 'fer', { decal: 1.6, trait: 1.2 });
      S.trait(ligne([48, -316], [48, -300]), 1.6, GRILLE);
      S.forme(trace([[34, -300], [62, -300], [58, -260], [38, -260]]), 'fer', { decal: 3, metal: true, trait: 1.4 });
      S.forme(trace([[30, -300], [48, -316], [66, -300]]), 'fer', { decal: 2, trait: 1.2 });
      for (const [x, y, r] of [[-14, 0, 14], [14, 2, 12]]) S.forme(ell(x, y - 6, r, r * 0.6), 'pierre', { decal: 4 });
    },
    vif(ctx) { ctx.fillStyle = VITRE[0]; ctx.fillRect(40, -296, 16, 32); ctx.fillStyle = VITRE[1]; ctx.fillRect(44, -290, 8, 20); },
    feux: () => [{ x: 48, y: -270, r: 430, f: 0.8, g: 2 }],
  },
  brasero: {
    boite: () => [-130, -290, 130, 40], ombre: () => [120, 26],
    dessin(S) {
      S.forme(trace([[-100, -36], [-100, 6], [-50, 22, 1], [50, 22, 1], [100, 6], [100, -36]]), 'pierre', { trait: 1.8, decal: 10 });
      S.forme(ell(0, -36, 100, 26), 'pierreSombre', { trait: 1.8, decal: 4 });
      S.forme(trace([[-62, -112], [62, -112], [46, -38], [-46, -38]]), 'fer', { trait: 1.6, decal: 6, metal: true });
      for (const x of [-36, -12, 12, 36]) S.pli(ligne([x * 1.2, -106], [x, -44]), 1.6);
      S.forme(rect(-68, -122, 136, 12), 'fer', { trait: 1.4, decal: 3, metal: true });
    },
    vif(ctx, o, { flammes: avecFlammes }) { ctx.fillStyle = BRAISE; ctx.fillRect(-52, -130, 104, 10); if (avecFlammes) flammes(ctx, 0, -124, 54, 140); },
    feux: () => [{ x: 0, y: -150, r: 900, f: 1, g: 1 }, { x: 0, y: -130, r: 360, f: 0.5, g: 2 }],
    flammes: [{ x: 0, y: -124, l: 54, h: 140 }],
  },
  tombes: {
    boite: ({ n = 4 } = {}) => [-70 - Math.min(n, 6) * 38, -190 - Math.floor((n - 1) / 6) * 20, 70 + Math.min(n, 6) * 38, 28 + Math.floor((n - 1) / 6) * 70], ombre: () => null,
    dessin(S, { n = 4, champions = 0 } = {}) {
      const h = alea(n * 7 + 3);
      for (let i = 0; i < n; i++) {
        const rang = Math.floor(i / 6), ici = Math.min(6, n - rang * 6), x = (i % 6 - (ici - 1) / 2) * 76 + (rang % 2) * 30 + (h() - 0.5) * 10, y = rang * 68, pen = (h() - 0.5) * 12;
        S.forme(ell(x, y + 4, 40, 12), 'terre', { trait: 1, decal: 3 });
        if (i < champions) {
          S.forme(ruban([[x, y], [x + pen * 0.5, y - 150]], [6, 5]), 'pierreSombre', { trait: 1.5, decal: 3 });
          S.forme(ruban([[x - 34 + pen * 0.4, y - 108], [x + 34 + pen * 0.4, y - 108]], [5, 5]), 'pierreSombre', { trait: 1.5, decal: 3 });
        } else {
          const w = 40 + h() * 10, hh = 70 + h() * 30;
          S.forme(trace([[x - w / 2, y], [x - w / 2 + pen, y - hh, 1], [x + w / 2 + pen, y - hh, 1], [x + w / 2, y]]), 'pierreSombre', { trait: 1.6, decal: 6 });
          S.pli(ligne([x - 8 + pen * 0.6, y - hh * 0.6], [x + 8 + pen * 0.6, y - hh * 0.6]), 1.2);
        }
      }
    },
  },
  tonneaux: { boite: () => [-90, -120, 80, 20], ombre: () => [80, 16], dessin(S) { tonneau(S, -44); tonneau(S, 30, 30, 84); } },
  tasDeBois: {
    boite: () => [-90, -110, 90, 20], ombre: () => [84, 14],
    dessin(S) { for (let r = 0; r < 3; r++) for (let c = 0; c < 5 - r; c++) { const x = -56 + c * 28 + r * 14, y = -14 - r * 24; S.forme(ell(x, y, 14, 14), r % 2 ? 'bois' : 'sac', { trait: 1.2, decal: 3 }); S.pli(ell(x, y, 6, 6), 0.9); } },
  },
  lutrin: {
    boite: () => [-80, -230, 90, 24], ombre: () => [56, 14],
    dessin(S) {
      S.forme(trace([[-40, 20], [-34, -6], [34, -6], [40, 20]]), 'boisSombre', { decal: 4, trait: 1.4 });
      S.forme(ruban([[0, -4], [0, -128]], [7, 6]), 'bois', { decal: 2.6, trait: 1.3 });
      S.forme(trace([[-58, -118], [52, -150], [56, -134], [-54, -102]]), 'boisSombre', { decal: 3, trait: 1.4 });
      // le grand livre ouvert, son signet
      S.forme(trace([[-50, -124], [-2, -138, 1], [0, -150], [-48, -138]]), 'os', { decal: 3, trait: 1.1, eclat: 0 });
      S.forme(trace([[0, -150], [2, -138, 1], [46, -152], [46, -164]]), 'os', { decal: 3, trait: 1.1, eclat: 0 });
      S.trait(ligne([-2, -144], [-2, -100]), 2.4, '#8e2b33');
      for (const k of [0.3, 0.55, 0.8]) S.pli(ligne([-44 + k * 4, -132 + k * 8], [-8, -142 + k * 8]), 0.7);
    },
    vif(ctx) { ctx.fillStyle = BRAISE; ctx.fillRect(58, -176, 6, 6); },
    feux: () => [{ x: 60, y: -170, r: 200, f: 0.55, g: 1 }],
  },
  souche: {
    boite: () => [-60, -70, 60, 20], ombre: () => [44, 10],
    dessin(S) { S.forme(trace([[-40, 10], [-34, -44], [30, -48], [44, 10]]), 'tronc', { decal: 6, trait: 1.4 }); S.forme(ell(-2, -46, 33, 10), 'sac', { decal: 2, trait: 1.1 }); S.pli(ell(-2, -46, 16, 5), 0.8); },
  },
  barque: {
    boite: () => [-170, -90, 170, 24], ombre: () => null,
    dessin(S) {
      S.forme(trace([[-150, -30], [-110, 6, 1], [100, 8, 1], [156, -40], [90, -34], [-90, -30]]), 'boisSombre', { decal: 8, trait: 1.5 });
      S.pli(ligne([-120, -14], [116, -14]), 1.1); for (const x of [-50, 40]) S.forme(rect(x, -36, 12, 26), 'bois', { decal: 2, trait: 1 });
      S.forme(ruban([[-40, -30], [80, -84]], [3, 2.6]), 'bois', { decal: 1.4, trait: 1 });
    },
  },
  banc: { boite: () => [-90, -60, 90, 20], ombre: () => [80, 12], dessin(S) { for (const x of [-64, 54]) S.forme(rect(x, -34, 10, 34), 'boisSombre', { trait: 1, decal: 2 }); S.forme(rect(-80, -46, 160, 13), 'planche', { trait: 1.4, decal: 3 }); } },
};
