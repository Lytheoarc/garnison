// Les images des capacités, à l'encre illustrée : de petites scènes dans un carré de 80 unités centré
// sur l'origine. Une capacité sans scène montre son glyphe peint (vignettes.js). Pour en ajouter une :
// une fonction de plus dans EMBLEMES, sous l'identifiant de la capacité (data/capacites.tsv).

import { trace, ruban, ell } from './encre.js';
import { ARMES, OBJETS } from './attirail.js';

/** Une flèche courbe : le geste que l'image raconte. */
function fleche(S, pts, m = 'tissu', ep = 1.7) {
  const n = pts.length;
  const a = Math.atan2(pts[n - 1][1] - pts[n - 2][1], pts[n - 1][0] - pts[n - 2][0]);
  const P = (d, r) => [pts[n - 1][0] + Math.cos(a + d) * r, pts[n - 1][1] + Math.sin(a + d) * r];
  S.forme(ruban(pts, pts.map(() => ep)), m, { decal: 1, trait: 0.9 });
  S.forme(trace([P(0, 8), P(2.2, 6), P(-2.2, 6)]), m, { decal: 1, trait: 0.9 });
}
/** L'étincelle de deux fers qui se touchent. */
const etincelle = (S, x, y, r) => S.forme(trace([[x, y - r], [x + r * 0.26, y - r * 0.26], [x + r, y], [x + r * 0.26, y + r * 0.26], [x, y + r], [x - r * 0.26, y + r * 0.26], [x - r, y], [x - r * 0.26, y - r * 0.26]]), 'lueur', { ombre: 0, trait: 1 });

export const EMBLEMES = {
  // La lame part d'un côté et frappe de l'autre.
  feinte(S) {
    S.dans(-12, 20, 24, () => ARMES.dague(S), 1.25);
    fleche(S, [[-22, -8], [-14, -28], [8, -32], [26, -18], [24, 4]]);
  },
  // Deux fers croisés, l'étincelle au contact.
  riposte(S) {
    S.dans(-17, 19, 40, () => ARMES.dague(S), 1.25);
    S.dans(17, 19, -40, () => ARMES.dague(S), 1.25);
    etincelle(S, 0, -1, 10);
  },
  // Deux empreintes, l'une à côté de l'autre.
  'pas-de-cote'(S) {
    const pas = (x, y, a) => S.dans(x, y, a, () => { S.forme(ell(0, -5, 5.6, 9.4), 'cuir', { decal: 2 }); S.forme(ell(0, 10, 4.2, 4.8), 'cuir', { decal: 1.6 }); });
    pas(-18, 8, -10);
    pas(16, -10, 10);
    fleche(S, [[-10, 26], [4, 30], [18, 16]]);
  },
  // Un gantelet jeté.
  defi(S) {
    S.dans(-2, 4, -22, () => {
      S.forme(trace([[-11, 12], [11, 12], [15, 31], [-15, 31]]), 'metal', { metal: true, decal: 3 });
      S.forme(trace([[-10, -8], [10, -8], [11, 12], [-11, 12]]), 'metal', { metal: true, decal: 3 });
      for (const x of [-7.5, -2.5, 2.5, 7.5]) S.forme(trace([[x - 2.3, -27 + Math.abs(x) * 0.5], [x + 2.3, -27 + Math.abs(x) * 0.5], [x + 2.3, -7], [x - 2.3, -7]]), 'metal', { metal: true, decal: 1.2, trait: 1 });
      S.forme(trace([[10, -4], [17, -13], [21, -9], [13, 7]]), 'metal', { metal: true, decal: 1.4, trait: 1 });
      for (const y of [-14, -20]) S.pli(trace([[-9.6, y], [9.6, y]], false), 0.6);
      S.forme(trace([[-11.6, 10.4], [11.6, 10.4], [11.8, 14], [-11.8, 14]]), 'accent', { decal: 1, trait: 0.9 });
    });
  },
  // Trois lames qui tournent.
  'danse-des-lames'(S) {
    for (const a of [0, 120, 240]) S.dans(0, 3, a, () => S.dans(0, -7, 0, () => ARMES.dague(S), 0.72));
    for (const a of [60, 180, 300]) S.dans(0, 3, a, () => S.pli(trace([[-13, -27], [0, -32, 1], [13, -27]], false), 1.1));
  },
  // Le bouclier levé devant l'épée.
  garde(S) {
    S.dans(4, 18, 34, () => ARMES.epee(S, { nue: true }), 0.6);
    S.dans(-6, 2, -6, () => OBJETS.bouclier(S, false), 1.25);
  },
  'mur-de-boucliers'(S) {
    for (const [x, y, k] of [[-20, -3, 0.95], [20, -3, 0.95], [0, 4, 1.12]]) S.dans(x, y, 0, () => OBJETS.bouclier(S, false), k);
  },
  // Le bouclier qui cogne, les éclats du choc.
  'coup-de-bouclier'(S) {
    S.dans(-10, 2, -14, () => OBJETS.bouclier(S, false), 1.15);
    for (const [a, l] of [[-52, 11], [-20, 15], [12, 14], [44, 10]]) S.dans(14, -2, a, () => S.forme(trace([[8, -2], [8 + l, 0], [8, 2]]), 'lueur', { ombre: 0, trait: 0.9 }));
  },
  // Une bannière qu'on relève.
  ralliement(S) {
    S.forme(trace([[-18, -32], [-14.6, -32], [-14.6, 36], [-18, 36]]), 'bois', { decal: 1.4 });
    S.forme(trace([[-14.6, -30], [23, -28], [17, -16], [25, -4], [-14.6, -2]]), 'tissu', { decal: 4 });
    S.forme(trace([[-14.6, -20], [18.4, -18.6], [16.6, -14.6], [-14.6, -13]]), 'accent', { decal: 1.2, trait: 0.9 });
    S.forme(ell(-16.3, -34.4, 3.2, 3.2), 'accent', { decal: 1.2 });
  },
  // Une grille de cimetière.
  'grilles-rouillees'(S) {
    for (const y of [-10, 22]) S.forme(trace([[-33, y - 2.2], [33, y - 2.2], [33, y + 2.2], [-33, y + 2.2]]), 'rouille', { decal: 1.4, trait: 1 });
    for (let i = -2; i <= 2; i++) {
      const x = i * 13.5;
      const h = i % 2 ? -22 : -31;
      S.forme(trace([[x - 2, 33], [x + 2, 33], [x + 2, h + 8], [x - 2, h + 8]]), 'rouille', { decal: 1.2, trait: 1 });
      S.forme(trace([[x - 4.6, h + 8], [x, h - 4], [x + 4.6, h + 8], [x, h + 12]]), 'metal', { metal: true, decal: 1.4, trait: 1 });
    }
  },
  // L'épée droite entre deux parades : celui qu'on ne touche plus.
  'maitre-d-escrime'(S) {
    for (const k of [-1, 1]) S.forme(ruban([[k * 13, -27], [k * 26, -7], [k * 23, 17], [k * 11, 30]], [1.4, 2.7, 2.7, 1.4]), 'accent', { decal: 1.2, trait: 0.9 });
    S.dans(0, 24, 0, () => ARMES.epee(S, { nue: true }), 0.56);
  },
  // La cloche des morts.
  glas(S) {
    S.forme(trace([[-22, -31], [22, -31], [22, -25], [-22, -25]]), 'bois', { decal: 1.6 });
    S.forme(trace([[-4, -25], [4, -25], [4, -17], [-4, -17]]), 'metal', { decal: 1, trait: 1 });
    S.forme(trace([[-7, -17], [7, -17], [12, 2, 1], [21, 17], [-21, 17], [-12, 2, 1]]), 'accent', { metal: true, decal: 5 });
    S.forme(trace([[-22, 15], [22, 15], [22, 20], [-22, 20]]), 'accent', { decal: 1.4, trait: 1 });
    S.forme(ell(0, 25, 4, 4), 'metal', { decal: 1.4 });
    for (const k of [-1, 1]) {
      S.pli(trace([[k * 27, 2], [k * 31, 9, 1], [k * 27, 16]], false), 1.1);
      S.pli(trace([[k * 33, -3], [k * 39, 9, 1], [k * 33, 21]], false), 0.9);
    }
  },
};
