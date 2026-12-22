// Les armes et les objets tenus, à l'encre illustrée : chacun a sa forme et un détail d'histoire
// (une faveur au pommeau, une entaille par mort, une cloche, des clés). La poignée est à l'origine,
// la pointe vers le haut ; ce qui pend reste d'aplomb. Aucune règle : seulement du dessin.

import { TAU, trace, ruban, ell } from './encre.js';

// ---------- Armes et objets : la poignée à l'origine, la pointe vers le haut ----------

/** Le pan d'une lame qui reste dans l'ombre : -1 ou 1 (en x), selon la lumière. */
const coteOmbre = (S) => (S.L[0] >= 0 ? -1 : 1);

// ---------- Ce qui donne son histoire à une arme ----------
// Tout cela se dessine dans un repère d'aplomb (S.pendre) : l'origine est le point d'attache, l'axe des y descend.

/** Un ruban noué : la couleur de celui qui porte l'arme. */
function faveur(S, m = 'tissu', l = 1) {
  S.forme(trace([[-1.6, 0], [1.8, 0.4], [4.4, 8 * l], [2.6, 15 * l], [5.4, 22 * l], [1.2, 19.5 * l], [-0.6, 24 * l], [-1.2, 14 * l], [0.8, 8 * l]]), m, { decal: 1.4, trait: 0.9 });
  S.forme(trace([[-1.4, 0.6], [-4.6, 7 * l], [-3.4, 13 * l], [-6.2, 11.5 * l], [-5.8, 5 * l]]), m, { decal: 1.2, trait: 0.9 });
  S.forme(ell(0, 0, 2.3, 1.9), m, { decal: 0.8, trait: 0.9 });
}
/** Au bout d'un lien : une dent gardée, une cloche, une clé. */
function breloque(S, l, quoi) {
  S.trait(trace([[0, 0], [0, l]], false), 0.8, S.couleur('corde'));
  S.dans(0, l, 0, () => {
    if (quoi === 'dent') S.forme(trace([[-2, 0], [2, 0], [1.4, 4, 1], [-0.6, 8.6]]), 'os', { decal: 0.9, trait: 0.8 });
    else if (quoi === 'cloche') { S.forme(trace([[-1.4, 0], [1.4, 0], [2.6, 4, 1], [4, 7], [-4, 7], [-2.6, 4, 1]]), 'accent', { decal: 1.2, trait: 0.8 }); S.point(0, 8.2, 1.1); }
    else {
      S.forme(ell(0, 2.4, 2.4, 2.4), 'metal', { decal: 0.9, trait: 0.8 });
      S.point(0, 2.4, 0.9);
      S.forme(trace([[-0.8, 4.6], [0.8, 4.6], [0.8, 10], [3.2, 10], [3.2, 12], [-0.8, 12]]), 'metal', { decal: 0.6, trait: 0.7 });
    }
  });
}
/** Deux plumes nouées. */
function plumes(S, m = 'linge') {
  for (const [a, l] of [[-14, 15], [10, 19]]) S.dans(0, 0, a, () => {
    S.trait(trace([[0, 0], [0, l * 0.4]], false), 0.7, S.couleur('corde'));
    S.forme(trace([[0, l * 0.36], [2.6, l * 0.62, 1], [1.4, l, 1], [0, l * 1.12], [-1.6, l, 1], [-2.6, l * 0.62, 1]]), m, { decal: 1, trait: 0.8 });
    S.pli(trace([[0, l * 0.42], [0, l * 1.04]], false), 0.5);
    S.ombrer(trace([[-1.6, l], [0, l * 0.86], [1.4, l], [0, l * 1.12]]), 0.6);
  });
}
/** Des entailles au couteau : un compte que le porteur tient. */
function entailles(S, x, y, n, l = 4) { for (let i = 0; i < n; i++) S.pli(trace([[x - l / 2, y + i * 2.6 + 0.5], [x + l / 2, y + i * 2.6 - 0.5]], false), 0.7); }

/** Une dragonne de cuir au talon du manche. */
function dragonne(S, y) {
  S.pendre(0, y + 1, () => { const boucle = ell(0, 8.6, 3.2, 8); S.trait(boucle, 2.5); S.trait(boucle, 1.2, S.couleur('cuir')); });
}
/** Une boule de fer hérissée de pointes. */
function boule(S, x, y, r) {
  for (let i = 0; i < 8; i++) S.dans(x, y, i * 45 + 22, () => S.forme(trace([[-r * 0.2, -r * 0.8], [r * 0.2, -r * 0.8], [0, -r * 1.62]]), 'metal', { decal: 0.6, trait: 0.7 }));
  S.forme(ell(x, y, r, r), 'metal', { metal: true, decal: r * 0.36 });
  for (const [a, b] of [[-0.3, -0.3], [0.34, 0.1], [-0.1, 0.42]]) S.point(x + a * r, y + b * r, r * 0.11, 'accent');
}
/** Jusqu'où descend une hampe : son talon, ou le sol s'il est plus près de la main. */
const talon = (o, long) => Math.min(long, o.sol ?? long);

export const ARMES = {
  epee(S, o = {}) {
    const fer = o.rouille ? 'rouille' : 'metal';
    const garde = o.rouille ? 'rouille' : o.cran === 1 ? 'metal' : 'accent';
    const k = coteOmbre(S);
    if (o.cran === 3) S.lueur(0, -58, 46, '#bfe0ff', 0.3);
    const lame = o.rouille
      ? [[-4.6, -10], [-4.2, -50], [-2.8, -54], [-4, -58], [-3.6, -84], [-1, -96], [1.4, -90], [3.4, -86], [4, -40], [2.4, -36], [4.4, -32], [4.6, -10]]
      : [[-4.8, -10], [-4.5, -52], [-3.1, -54.6], [-4.4, -57.6], [-4.2, -84], [0, -104], [4.2, -84], [4.8, -10]];
    S.forme(trace(lame), fer, { metal: !o.rouille, decal: 1.4 });
    // L'arête : un pan clair, un pan sombre, et la gorge au milieu.
    S.ombrer(trace([[0, -10], [0, o.rouille ? -92 : -103], [k * 3.6, -84], [k * 4.4, -10]]), o.rouille ? 0.3 : 0.38);
    S.pli(trace([[0, -15], [0, -70]], false), 0.9);
    S.eclairer(trace([[-k * 0.7, -15], [-k * 1.8, -15], [-k * 1.5, -68], [-k * 0.7, -70]]), 0.45);
    if (o.rouille) for (const [x, y, r] of [[-2, -30, 2.2], [2, -62, 1.8], [-1.5, -76, 1.5], [1.8, -20, 1.4]]) S.ombrer(ell(x, y, r, r * 1.3), 0.34);
    // La garde : un écusson sur la lame, deux quillons évasés.
    S.forme(trace([[-3.2, -13], [0, -20], [3.2, -13]]), garde, { decal: 1, trait: 0.9 });
    if (o.rouille) S.forme(trace([[-18, -14.5, 1], [-10, -11.2], [10, -11.2], [18, -14.5, 1], [19, -7.6, 1], [10, -6.4], [-10, -6.4], [-19, -7.6, 1]]), garde, { decal: 1.8 });
    else {
      // Une garde en S : un quillon remonte vers la lame, l'autre couvre la main.
      S.forme(ruban([[-17, -20], [-14.5, -11], [0, -8.8], [14.5, -6.6], [17, 2.5]], [1.5, 2.3, 2.9, 2.3, 1.5]), garde, { decal: 1.6 });
      S.forme(ell(-17, -20.6, 2.5, 2.5), garde, { decal: 1 });
      S.forme(ell(17, 3.1, 2.5, 2.5), garde, { decal: 1 });
    }
    // La fusée ficelée, le pommeau.
    S.forme(trace([[-2.7, -6.4], [2.7, -6.4], [2.3, 8.6], [-2.3, 8.6]]), 'cuir', { decal: 1.4, trait: 1.1 });
    for (const y of [-3.4, -0.2, 3, 6.2]) S.pli(trace([[-2.5, y + 1], [2.5, y - 0.8]], false), 0.55);
    S.forme(trace([[-4.4, 9.2, 1], [0, 7.6], [4.4, 9.2, 1], [4.6, 13.8, 1], [0, 16.4], [-4.6, 13.8, 1]]), garde, { decal: 1.4 });
    S.point(0, 12, 0.9);
    // Au dernier cran de forge : des incrustations le long de la gorge.
    if (o.cran === 3) for (const y of [-24, -38, -52]) S.forme(trace([[0, y - 3.2], [1.5, y], [0, y + 3.2], [-1.5, y]]), 'accent', { decal: 0.6, trait: 0.6 });
    // La faveur nouée au pommeau.
    if (!o.rouille && !o.nue) S.pendre(0, 13, () => faveur(S, 'tissu', 1.3));
  },
  hache(S) {
    // Le manche, ses ligatures, son talon ferré.
    S.forme(trace([[-2.6, 20], [2.6, 20], [2.2, -72], [-2.2, -72]]), 'bois', { decal: 1.6 });
    for (const y of [12, 8, 4]) S.pli(trace([[-2.6, y], [2.6, y - 1.6]], false), 0.6);
    S.forme(trace([[-3.2, 20], [3.2, 20], [3.4, 24], [-3.4, 24]]), 'metal', { decal: 1, trait: 0.9 });
    // Le fer : une barbe, un tranchant biseauté.
    S.forme(trace([[1.6, -68], [10, -69], [24, -82], [34, -60, 1], [32, -47.4], [29.4, -45.4], [31.2, -42.6], [27, -24], [19, -37], [10, -46], [1.6, -47]]), 'metal', { metal: true, decal: 3.2 });
    S.eclairer(trace([[24, -82], [34, -60, 1], [32, -47.4], [29.4, -45.4], [31.2, -42.6], [27, -24], [24.6, -31], [28.4, -43], [27.2, -46], [29.6, -49], [30.4, -60, 1], [22.8, -76.6]]), 0.5);
    S.pli(trace([[22.8, -76.6], [30.4, -60, 1], [28.6, -47], [24.6, -31]], false), 0.7);
    S.pli(trace([[10, -69], [10, -46]], false), 0.7);
    S.forme(trace([[-1.6, -66], [-12, -60], [-1.6, -50]]), 'metal', { metal: true, decal: 1.6 });
    // L'œil, ses rivets, une lanière.
    S.forme(trace([[-3.4, -70], [3.4, -70], [3.4, -45], [-3.4, -45]]), 'metal', { decal: 1.2, trait: 0.9 });
    S.point(0, -64, 0.9, 'accent'); S.point(0, -51, 0.9, 'accent');
    S.forme(trace([[-3, -43], [3, -43], [3, -39], [-3, -39]]), 'cuir', { decal: 1, trait: 1 });
    // Une entaille par mort, et une dent gardée en souvenir.
    entailles(S, -0.4, -30, 5);
    S.pendre(-3, -40, () => breloque(S, 9, 'dent'));
  },
  masse(S) {
    S.forme(trace([[-2.5, 18], [2.5, 18], [2.1, -52], [-2.1, -52]]), 'bois', { decal: 1.6 });
    for (const y of [12, 8, 4]) S.pli(trace([[-2.5, y], [2.5, y - 1.6]], false), 0.6);
    S.forme(ell(0, 20, 3.4, 2.6), 'metal', { decal: 1, trait: 0.9 });
    // Les ailettes, et leur arête.
    for (const k of [-1, 1]) S.forme(trace([[k * 2, -50], [k * 9, -54], [k * 13.5, -64], [k * 9, -74], [k * 2, -78]]), 'metal', { metal: true, decal: 2 });
    for (const k of [-1, 1]) S.pli(trace([[k * 2.6, -54], [k * 9, -64], [k * 2.6, -74]], false), 0.6);
    S.forme(trace([[-4, -47], [4, -47], [4, -79], [0, -87], [-4, -79]]), 'metal', { metal: true, decal: 1.6 });
    S.forme(trace([[-4.6, -50], [4.6, -50], [4.6, -46.4], [-4.6, -46.4]]), 'accent', { decal: 1, trait: 0.9 });
    S.forme(trace([[-4.6, -80], [4.6, -80], [4.6, -77], [-4.6, -77]]), 'accent', { decal: 1, trait: 0.9 });
    for (const k of [-1, 1]) S.point(k * 9.4, -64, 1.1, 'accent');
    dragonne(S, 20);
  },
  lance(S, o = {}) {
    const k = coteOmbre(S);
    const bas = talon(o, 78);
    S.forme(trace([[-2, bas], [2, bas], [1.8, -78], [-1.8, -78]]), 'bois', { decal: 1.4 });
    S.forme(trace([[-2.6, bas], [2.6, bas], [1, bas + 10], [-1, bas + 10]]), 'metal', { decal: 1, trait: 0.9 });
    // La flamme, derrière le fer.
    S.forme(trace([[2, -72], [24, -69], [18, -63], [27, -57], [15, -55], [20, -50], [2, -53]]), 'tissu', { decal: 2.4 });
    S.trait(trace([[2.5, -69.8], [19, -67.4]], false), 1.2, S.couleur('accent'));
    // Le fer en feuille, son arête, la douille et ses ailerons.
    S.forme(trace([[-2.6, -76], [-7.5, -92], [0, -120], [7.5, -92], [2.6, -76]]), 'metal', { metal: true, decal: 1.4 });
    S.ombrer(trace([[0, -76], [0, -119], [k * 7, -92], [k * 2.6, -76]]), 0.38);
    S.pli(trace([[0, -78], [0, -114]], false), 0.8);
    S.forme(trace([[-3, -66], [3, -66], [2.6, -78], [-2.6, -78]]), 'metal', { decal: 1.2, trait: 0.9 });
    S.forme(trace([[-9, -73.4], [9, -73.4], [9, -70.6], [-9, -70.6]]), 'metal', { decal: 1, trait: 0.9 });
    for (const y of [-60, -56]) S.pli(trace([[-2, y], [2, y - 1.4]], false), 0.6);
    S.pendre(-2, -62, () => plumes(S));
  },
  pelle(S, o = {}) {
    const k = coteOmbre(S);
    const bas = talon(o, 82);
    S.forme(trace([[-2.3, bas], [2.3, bas], [2, -68], [-2, -68]]), 'bois', { decal: 1.5 });
    // Un chiffon noué au manche.
    S.forme(trace([[2.6, -38], [10, -30], [7, -24], [9, -18], [4.5, -22], [2.6, -32]]), 'linge', { decal: 1.4, trait: 0.9 });
    S.forme(trace([[-3, -40], [3, -41], [3.2, -33], [-3.2, -32]]), 'linge', { decal: 1, trait: 0.9 });
    // Le fer, sa nervure, la terre qui y colle.
    S.forme(trace([[-11, -66], [11, -66], [12, -88], [0, -108, 1], [-12, -88]]), 'metal', { metal: true, decal: 2.2 });
    S.ombrer(trace([[0, -66], [0, -106], [k * 6.5, -99], [k * 11.4, -88], [k * 10.4, -66]]), 0.3);
    S.pli(trace([[0, -68], [0, -96]], false), 0.9);
    S.ombrer(trace([[-9, -91], [-4.5, -97], [0.5, -93.5], [5.5, -98.5], [9, -92], [4, -103], [-4, -103]]), 0.45);
    S.forme(trace([[-3.2, -60], [3.2, -60], [3.4, -68], [-3.4, -68]]), 'metal', { decal: 1, trait: 1 });
    S.point(0, -64, 0.8, 'accent');
    // La cloche prévient les morts ; une entaille par fosse.
    S.pendre(-3, -58, () => breloque(S, 6, 'cloche'));
    entailles(S, -0.2, -8, 4, 3.6);
  },
  dague(S) {
    const k = coteOmbre(S);
    // Un brise-lame : trois dents sur un tranchant, pour prendre le fer d'en face.
    S.forme(trace([[-3.4, -6], [-3.3, -11], [-5.8, -12.4], [-3.2, -15.6], [-5.6, -17], [-3.1, -20.2], [-5.4, -21.6], [-3, -24.8], [-2.8, -32], [0, -44], [2.8, -32], [3.4, -6]]), 'metal', { metal: true, decal: 1.2 });
    S.ombrer(trace([[0, -6], [0, -43], [k * 2.5, -32], [k * 3.1, -6]]), 0.38);
    S.pli(trace([[0, -9], [0, -34]], false), 0.7);
    S.forme(ruban([[-10.5, -14], [-8, -7], [0, -6], [8, -7], [10.5, -14]], [1.2, 1.9, 2.3, 1.9, 1.2]), 'accent', { decal: 1.2 });
    S.forme(trace([[-2.1, -4.4], [2.1, -4.4], [1.9, 7], [-1.9, 7]]), 'cuir', { decal: 1.2, trait: 1 });
    for (const y of [-2, 1, 4]) S.pli(trace([[-2, y + 0.8], [2, y - 0.6]], false), 0.5);
    S.forme(ell(0, 9.4, 3, 3), 'accent', { decal: 1.1 });
  },
  arc(S, o = {}) {
    S.trait(trace([[2, -64], [2, 64]], false), 0.8, S.couleur('linge'));
    // Une flèche encochée.
    S.forme(ruban([[13, 0], [-31, 0]], [0.8, 0.8]), 'bois', { decal: 0.6, trait: 0.8 });
    S.forme(trace([[-30, -2.8], [-39, 0], [-30, 2.8]]), 'metal', { decal: 0.8, trait: 0.8 });
    S.forme(trace([[4, 0], [8, -3.6], [14, -3.6], [11, 0], [14, 3.6], [8, 3.6]]), 'tissu', { decal: 1, trait: 0.8 });
    S.forme(trace([[2, -64], [-6, -57, 1], [-18, -22, 1], [-15.5, 0], [-18, 22, 1], [-6, 57, 1], [2, 64], [-3, 51, 1], [-12.6, 22, 1], [-10.5, 0], [-12.6, -22, 1], [-3, -51, 1]]), 'bois', { decal: 1.6 });
    for (const k of [-1, 1]) S.forme(trace([[3.6, k * 67], [-2.5, k * 60], [0.5, k * 54], [3.4, k * 60]]), 'os', { decal: 1, trait: 0.9 });
    S.forme(trace([[-18, -7], [-9.5, -7], [-9.5, 7], [-18, 7]]), 'cuir', { decal: 1.2, trait: 1 });
    for (const y of [-4, 0, 4]) S.pli(trace([[-18, y + 0.8], [-9.5, y - 0.8]], false), 0.5);
    if (o.vivant) {
      // Un arc des forêts : le bois a gardé ses feuilles.
      for (const [x, y, a] of [[-9, -44, -50], [-15, -26, -80], [-9, 46, -130], [-16, 14, -100]]) S.dans(x, y, a, () => S.forme(trace([[0, 0], [3, -5, 1], [0, -11], [-3, -5, 1]]), '#5d7a4a', { decal: 1, trait: 0.8 }));
    } else S.pendre(-5, -55, () => plumes(S, 'tissu'));
  },
  'arc-court'(S, o) { S.dans(0, 0, 0, () => ARMES.arc(S, o), 0.8); },
  'arc-long'(S, o) { S.dans(0, 0, 0, () => ARMES.arc(S, o), 1.2); },
  'arc-des-forets'(S, o) { ARMES.arc(S, { ...o, vivant: true }); },
  arbalete(S, o = {}) {
    S.forme(ruban([[-5, -40], [-6, -50], [0, -55], [6, -50], [5, -40]], [1.1, 1.1, 1.1, 1.1, 1.1]), 'metal', { decal: 0.8, trait: 0.9 });
    S.forme(trace([[-3.4, 34], [3.4, 34], [4.2, 8], [3.4, -40], [-3.4, -40], [-4.2, 8]]), 'bois', { decal: 1.8 });
    S.forme(trace([[-36, -24], [-21, -37.5, 1], [0, -41, 1], [21, -37.5, 1], [36, -24], [21, -33, 1], [0, -36, 1], [-21, -33, 1]]), 'metal', { metal: true, decal: 1.6 });
    for (const x of [-5.6, 5.6]) S.forme(trace([[x - 1.7, -41.5], [x + 1.7, -41.5], [x + 1.7, -33.5], [x - 1.7, -33.5]]), 'linge', { decal: 0.8, trait: 0.8 });
    S.trait(trace([[-35, -25], [0, -10], [35, -25]], false), 0.9, S.couleur('linge'));
    S.forme(ruban([[2, 8], [9, 21]], [1.3, 0.9]), 'metal', { decal: 0.8, trait: 0.8 });
    S.forme(trace([[-1.3, -11], [1.3, -11], [1.1, -50], [0, -58], [-1.1, -50]]), 'metal', { decal: 1, trait: 0.9 });
    S.forme(ell(0, -10, 2.5, 2.5), 'metal', { decal: 1, trait: 0.9 });
    // La crosse ferrée, et le compte des carreaux qui ont porté.
    S.forme(trace([[-3.7, 28], [3.7, 28], [3.4, 34.6], [-3.4, 34.6]]), 'accent', { decal: 1, trait: 0.9 });
    entailles(S, -0.6, 13, 4);
    if (o.chargeur) {
      // Le magasin : une boîte de carreaux posée sur l'arbrier, et son levier.
      S.forme(trace([[-5.4, -32], [5.4, -32], [5.4, -6], [-5.4, -6]]), 'bois', { decal: 2 });
      for (const y of [-26, -19, -12]) S.pli(trace([[-5.2, y], [5.2, y]], false), 0.5);
      S.forme(ruban([[5.4, -10], [12, 2]], [1.3, 1]), 'metal', { decal: 0.8, trait: 0.8 });
    }
  },
  'arbalete-de-poing'(S, o) { S.dans(0, 0, 0, () => ARMES.arbalete(S, o), 0.62); },
  'arbalete-a-repetition'(S, o) { ARMES.arbalete(S, { ...o, chargeur: true }); },
  gourdin(S) {
    // Une branche noueuse, plus lourde vers la tête, cerclée de fer et hérissée de clous.
    for (const [x, y, a] of [[-6.6, -54, -72], [6.6, -52, 72], [-5, -63, -38], [5.2, -62, 42], [0, -67, 0]]) S.dans(x, y, a, () => S.forme(trace([[-1.4, 1], [1.4, 1], [0, -5.6]]), 'metal', { decal: 0.6, trait: 0.7 }));
    S.forme(trace([[-2.4, 16], [2.4, 16], [3, -20], [6.4, -44], [7, -60, 1], [0, -68, 1], [-7, -60, 1], [-6.4, -44], [-3, -20]]), 'bois', { decal: 2.4 });
    S.pli(trace([[-1, -24], [-2.4, -40, 1], [-1.4, -56]], false), 0.7);
    S.forme(trace([[-6.6, -47], [6.6, -47], [7, -42], [-7, -42]]), 'metal', { decal: 1.2, trait: 0.9 });
    for (const y of [10, 6, 2]) S.pli(trace([[-2.5, y], [2.5, y - 1.4]], false), 0.6);
    dragonne(S, 16);
  },
  /** Une arme lourde : un marteau de guerre à deux mains, la tête carrée, le bec derrière. */
  'arme-lourde'(S) {
    S.forme(trace([[-2.8, 30], [2.8, 30], [2.4, -84], [-2.4, -84]]), 'bois', { decal: 1.6 });
    for (const y of [22, 18, 14, -18, -22]) S.pli(trace([[-2.8, y], [2.8, y - 1.6]], false), 0.6);
    S.forme(trace([[-3.4, 30], [3.4, 30], [3.6, 35], [-3.6, 35]]), 'metal', { decal: 1, trait: 0.9 });
    // La tête : un bloc de fer d'un côté, un bec de corbin de l'autre, une pointe au bout.
    S.forme(trace([[-2.4, -92], [-1.4, -108], [1.4, -108], [2.4, -92]]), 'metal', { metal: true, decal: 1.2 });
    S.forme(trace([[-2, -90], [-16, -86], [-25, -72], [-14, -78], [-2, -74]]), 'metal', { metal: true, decal: 1.8 });
    S.forme(trace([[2, -94], [20, -96], [22, -68], [2, -70]]), 'metal', { metal: true, decal: 4 });
    for (const y of [-89, -82, -75]) S.pli(trace([[17, y], [21.4, y]], false), 0.7);
    S.pli(trace([[14, -95], [14.6, -69]], false), 0.7);
    S.forme(trace([[-4, -96], [4, -96], [4, -68], [-4, -68]]), 'metal', { decal: 1.2, trait: 0.9 });
    S.point(0, -90, 1, 'accent'); S.point(0, -74, 1, 'accent');
    // Une entaille par porte enfoncée.
    entailles(S, -0.4, -52, 4);
    S.pendre(-3, -66, () => faveur(S, 'tissu', 0.8));
  },
  fleau(S) {
    S.forme(trace([[-2.4, 18], [2.4, 18], [2, -46], [-2, -46]]), 'bois', { decal: 1.5 });
    for (const y of [12, 8, 4]) S.pli(trace([[-2.4, y], [2.4, y - 1.5]], false), 0.6);
    S.forme(trace([[-3, -44], [3, -44], [2.6, -52], [-2.6, -52]]), 'metal', { decal: 1.1, trait: 0.9 });
    S.forme(ell(0, -54, 2.8, 2.8), 'metal', { decal: 1, trait: 0.9 });
    // La chaîne et la boule pendent : c'est leur poids qui frappe.
    S.pendre(0, -54, () => {
      for (let i = 0; i < 4; i++) { const maillon = ell(0, 5 + i * 5.4, i % 2 ? 1.2 : 2.1, 3.3); S.trait(maillon, 2.3); S.trait(maillon, 1, S.couleur('metal')); }
      boule(S, 0, 34, 8.4);
    });
    dragonne(S, 18);
  },
  /** Une étoile du matin : la boule hérissée tient au bout du manche. */
  'boule-a-pointes'(S) {
    S.forme(trace([[-2.4, 18], [2.4, 18], [2.1, -52], [-2.1, -52]]), 'bois', { decal: 1.5 });
    for (const y of [12, 8, 4]) S.pli(trace([[-2.4, y], [2.4, y - 1.5]], false), 0.6);
    boule(S, 0, -62, 10);
    S.forme(trace([[-3.4, -46], [3.4, -46], [3, -53], [-3, -53]]), 'accent', { decal: 1, trait: 0.9 });
    S.pendre(-2.4, -44, () => breloque(S, 7, 'dent'));
  },
  fronde(S) {
    // Deux lanières, une poche de cuir, un galet : tout pend de la main.
    S.forme(trace([[-2.4, -7], [2.4, -7], [2.2, 3], [-2.2, 3]]), 'cuir', { decal: 1, trait: 0.9 });
    S.pendre(0, 2, () => {
      for (const x of [-1, 1]) { const brin = trace([[x * 0.8, 0], [x * 4.6, 16, 1], [x * 4.2, 31]], false); S.trait(brin, 2); S.trait(brin, 0.9, S.couleur('corde')); }
      S.forme(ell(0, 34, 5.6, 4.6), '#8d8a80', { decal: 1.6, trait: 0.9 });
      S.forme(trace([[-6.6, 31], [6.6, 31], [5, 39, 1], [0, 41.4, 1], [-5, 39, 1]]), 'cuir', { decal: 1.6, trait: 1 });
    });
  },
  /** Trois couteaux de lancer tenus en éventail : pas de garde, un anneau au talon. */
  'couteaux-de-lancer'(S) {
    const k = coteOmbre(S);
    for (const a of [-24, 22, 0]) S.dans(0, 3, a, () => {
      S.forme(trace([[-1.5, -6], [-3.6, -22, 1], [0, -40], [3.6, -22, 1], [1.5, -6]]), 'metal', { metal: true, decal: 1.1 });
      S.ombrer(trace([[0, -6], [0, -39], [k * 3.3, -22], [k * 1.5, -6]]), 0.36);
      S.forme(trace([[-1.6, -6], [1.6, -6], [1.4, 3], [-1.4, 3]]), 'cuir', { decal: 0.8, trait: 0.9 });
      const anneau = ell(0, 5.6, 2.2, 2.2); S.trait(anneau, 2.1); S.trait(anneau, 0.9, S.couleur('accent'));
    });
  },
  /** Une lame elfique : en feuille de saule, à peine courbe, presque sans garde. */
  'lame-elfique'(S, o = {}) {
    S.forme(trace([[-3, -10], [-4.6, -40, 1], [-3.4, -78, 1], [3, -108], [5.4, -74, 1], [4.6, -36, 1], [3, -10]]), 'metal', { metal: true, decal: 1.3 });
    S.pli(trace([[0.2, -14], [0.8, -62, 1], [2.4, -98]], false), 0.7);
    S.eclairer(trace([[-1.2, -14], [-2.6, -40, 1], [-1.6, -76, 1], [1.2, -94], [-0.4, -62, 1], [-0.6, -14]]), 0.4);
    S.forme(trace([[-6, -13.6], [0, -17, 1], [7, -12], [3.4, -8], [-3.4, -8]]), 'accent', { decal: 1.2, trait: 0.9 });
    S.forme(trace([[-2.2, -8], [2.2, -8], [1.8, 12], [-1.8, 12]]), 'linge', { decal: 1.2, trait: 1 });
    for (const y of [-5, -1, 3, 7]) S.pli(trace([[-2.2, y + 1.2], [2.2, y - 1]], false), 0.5);
    S.forme(trace([[-3.2, 12], [3.2, 12], [0, 19.6]]), 'accent', { decal: 1, trait: 0.9 });
    S.point(0, 14.6, 1.2, '#7fd0c0');
    if (!o.nue) S.pendre(0, 17, () => plumes(S, 'linge'));
  },
  /** Une épée d'acier nain : courte, large, frappée de runes, un pommeau en tête de marteau. */
  'epee-d-acier-nain'(S) {
    const k = coteOmbre(S);
    S.forme(trace([[-6.8, -10], [-6.8, -62], [0, -80], [6.8, -62], [6.8, -10]]), 'metal', { metal: true, decal: 1.6 });
    S.ombrer(trace([[0, -10], [0, -79], [k * 6.4, -62], [k * 6.4, -10]]), 0.36);
    for (const x of [-2.4, 2.4]) S.pli(trace([[x, -14], [x, -60]], false), 0.6);
    for (const y of [-24, -37, -50]) S.trait(trace([[-1.5, y + 3.4], [0, y - 3.4], [1.5, y + 3.4], [0, y]], false), 0.9, S.couleur('accent'));
    S.forme(trace([[-13, -13], [13, -13], [14.4, -6.4], [-14.4, -6.4]]), 'accent', { decal: 1.6 });
    for (const x of [-10, 10]) S.point(x, -9.6, 1);
    S.forme(trace([[-2.8, -6.4], [2.8, -6.4], [2.6, 8.6], [-2.6, 8.6]]), 'cuir', { decal: 1.4, trait: 1.1 });
    for (const y of [-3, 0.4, 3.8]) S.pli(trace([[-2.6, y + 1], [2.6, y - 0.8]], false), 0.55);
    S.forme(trace([[-5.6, 8.6], [5.6, 8.6], [6.2, 15.4], [-6.2, 15.4]]), 'metal', { metal: true, decal: 1.4 });
  },
  pistolet(S) {
    // Le fût et la crosse en bec, sa calotte ferrée.
    S.forme(trace([[-3, -34], [3.2, -34], [4, -8], [6, 2], [11.4, 12, 1], [8.8, 17.4, 1], [3, 13], [-1, 4], [-3.4, -6]]), 'bois', { decal: 2 });
    S.forme(ell(9.8, 15.2, 3.7, 3.1), 'accent', { decal: 1.1, trait: 0.9 });
    // Le canon, ses bagues, la bouche évasée.
    S.forme(trace([[-3.8, -6], [-0.2, -6], [0, -46], [-4, -46]]), 'metal', { metal: true, decal: 1.2 });
    S.forme(trace([[-5.2, -46], [1.2, -46], [1.6, -50.4], [-5.6, -50.4]]), 'metal', { metal: true, decal: 1, trait: 0.9 });
    for (const y of [-18, -32]) S.forme(trace([[-4.6, y], [3.8, y], [3.8, y + 2.8], [-4.6, y + 2.8]]), 'accent', { decal: 0.8, trait: 0.8 });
    // Le chien, sa pierre, et le pontet.
    S.forme(trace([[-4, -9], [-9.6, -13], [-11, -7.4], [-7, -3], [-4, -2]]), 'metal', { decal: 1, trait: 0.9 });
    S.point(-10, -10.4, 1, '#d8c9a8');
    const pontet = trace([[4.4, -9], [9.4, -5, 1], [6.4, 2]], false); S.trait(pontet, 2.3); S.trait(pontet, 1, S.couleur('metal'));
    entailles(S, 0.4, -27, 3, 3);
  },
  arquebuse(S) {
    // La crosse évasée, le long fût.
    S.forme(trace([[-3.2, -58], [3.2, -58], [4, -8], [6, 6], [13, 30], [3, 36], [-2, 12], [-3.6, -6]]), 'bois', { decal: 2.2 });
    S.forme(trace([[2.4, 30.6], [13.6, 28], [14.4, 31.6], [3.4, 37.6]]), 'accent', { decal: 1, trait: 0.9 });
    // Le canon à pans, ses bagues, la bouche.
    S.forme(trace([[-4, -6], [-0.2, -6], [0, -84], [-4.2, -84]]), 'metal', { metal: true, decal: 1.2 });
    S.forme(trace([[-5.4, -84], [1.2, -84], [1.6, -89], [-5.8, -89]]), 'metal', { metal: true, decal: 1, trait: 0.9 });
    for (const y of [-24, -46, -68]) S.forme(trace([[-4.8, y], [3.8, y], [3.8, y + 2.8], [-4.8, y + 2.8]]), 'accent', { decal: 0.8, trait: 0.8 });
    // Le serpentin, et la mèche qui se consume.
    S.forme(trace([[-4, -10], [-10, -16], [-11.6, -10.6], [-7, -4], [-4, -3]]), 'metal', { decal: 1, trait: 0.9 });
    const pontet = trace([[4.4, -10], [9.6, -5, 1], [6.6, 3]], false); S.trait(pontet, 2.3); S.trait(pontet, 1, S.couleur('metal'));
    S.pendre(-10.6, -13, () => {
      const meche = trace([[0, 0], [-2.4, 7, 1], [1, 15, 1], [-1, 22]], false); S.trait(meche, 2); S.trait(meche, 0.9, S.couleur('corde'));
      S.lueur(-1, 22, 9, '#ff9a3c', 0.8);
      S.point(-1, 22, 1.2, '#ffb45a');
    });
  },
  hallebarde(S, o = {}) {
    const k = coteOmbre(S);
    const bas = talon(o, 96);
    S.forme(trace([[-2.1, bas], [2.1, bas], [1.9, -86], [-1.9, -86]]), 'bois', { decal: 1.4 });
    S.forme(trace([[-2.6, bas], [2.6, bas], [1, bas + 9], [-1, bas + 9]]), 'metal', { decal: 1, trait: 0.9 });
    // Le fer de hache en croissant, l'estoc au bout, le crochet derrière.
    S.forme(trace([[1.6, -92], [12, -98], [22, -112], [27.4, -92, 1], [22, -72], [12, -80], [1.6, -78]]), 'metal', { metal: true, decal: 2.6 });
    S.pli(trace([[19.4, -106], [23.2, -92, 1], [19.4, -78]], false), 0.7);
    S.forme(trace([[-2.4, -92], [-4.6, -104], [0, -132], [4.6, -104], [2.4, -92]]), 'metal', { metal: true, decal: 1.3 });
    S.ombrer(trace([[0, -92], [0, -131], [k * 4.2, -104], [k * 2.4, -92]]), 0.38);
    S.forme(trace([[-1.6, -90], [-14, -94], [-18, -84], [-12, -87], [-1.6, -80]]), 'metal', { metal: true, decal: 1.4 });
    S.forme(trace([[-3, -76], [3, -76], [3, -93], [-3, -93]]), 'metal', { decal: 1.1, trait: 0.9 });
    S.point(0, -80, 0.9, 'accent'); S.point(0, -89, 0.9, 'accent');
    for (const y of [-58, -54]) S.pli(trace([[-2, y], [2, y - 1.4]], false), 0.6);
    // Un gland aux couleurs de la compagnie.
    S.pendre(-2.4, -74, () => faveur(S, 'tissu', 0.9));
  },
  baton(S, o = {}) {
    const bas = talon(o, 98);
    // Un bois tordu, une ligature, la tête refermée sur une pierre qui luit.
    S.forme(trace([[-2.2, bas], [2.2, bas], [2.4, 20], [1.6, -30], [3, -70], [-1.6, -70], [-2.6, -30], [-2, 20]]), 'bois', { decal: 1.5 });
    S.lueur(3, -90, 30, S.couleur('lueur'), 0.5);
    S.forme(trace([[3, -97.4], [7.6, -90], [3, -82.6], [-1.6, -90]]), 'lueur', { ombre: 0, eclat: 0, decal: 0, trait: 1 });
    S.forme(ruban([[0.6, -68], [-6, -84], [-3, -101], [7, -105], [12.4, -94]], [2.3, 2.2, 2, 1.7, 1.2]), 'bois', { decal: 1.4 });
    S.forme(trace([[-3.2, -34], [3.2, -35], [3.4, -26], [-3.4, -25]]), 'cuir', { decal: 1, trait: 0.9 });
    S.pendre(-2.8, -27, () => plumes(S, 'accent'));
  },
  crosse(S, o = {}) {
    const bas = talon(o, 98);
    S.forme(trace([[-2, bas], [2, bas], [1.8, -76], [-1.8, -76]]), 'bois', { decal: 1.4 });
    for (const y of [-46, -42]) S.pli(trace([[-2, y], [2, y - 1.4]], false), 0.6);
    // La volute, son nœud, une clochette pour dire qui vient.
    S.forme(ruban([[0, -76], [-1, -97], [8, -109], [17.4, -100], [15, -89], [8, -90.6]], [2.2, 2.2, 2.2, 2, 1.7, 1.2]), 'accent', { decal: 1.6 });
    S.forme(ell(0, -77, 3.7, 3), 'accent', { decal: 1.2, trait: 0.9 });
    S.pendre(8, -90, () => breloque(S, 5, 'cloche'));
  },
};

/** La portée de chaque arme : de la main à sa pointe, dans ses unités (90 pour les autres). Sert à la garder dans la toile. */
export const PORTEES = {
  dague: 44, 'couteaux-de-lancer': 44, fronde: 12, pistolet: 51, fleau: 60, arbalete: 58, 'arbalete-a-repetition': 58, 'arbalete-de-poing': 36,
  arc: 40, 'arc-court': 32, 'arc-long': 48, 'arc-des-forets': 40, gourdin: 68, 'epee-d-acier-nain': 80, 'boule-a-pointes': 78,
  epee: 104, 'lame-elfique': 108, 'arme-lourde': 108, pelle: 108, baton: 106, crosse: 110, lance: 120, hallebarde: 132,
};

export const OBJETS = {
  bouclier(S, dos) {
    const forme = trace([[-15, -23], [0, -26, 1], [15, -23], [16.5, 2], [9, 18, 1], [0, 27], [-9, 18, 1], [-16.5, 2]]);
    if (dos) {
      S.forme(forme, 'bois', { decal: 4 });
      for (const x of [-7, 0, 7]) S.pli(trace([[x, -23], [x, 20 - Math.abs(x)]], false), 0.9);
      S.forme(trace([[-13, -8], [13, -8], [13, -3], [-13, -3]]), 'cuir', { decal: 1.2, trait: 1 });
      return;
    }
    S.forme(forme, 'metal', { metal: true, decal: 3 });
    S.dans(0, 0, 0, () => {
      S.forme(forme, 'tissu', { decal: 5, trait: 1.2 });
      S.forme(trace([[-17, -4], [0, -17], [17, -4], [17, 6], [0, -7], [-17, 6]]), 'accent', { decal: 2, trait: 1.1 });
      S.forme(ell(0, 9, 3.4, 3.4), 'accent', { decal: 1.2, trait: 1 });
      // Les coups reçus.
      S.pli(trace([[-9, -19], [-3, -11]], false), 0.9);
      S.pli(trace([[6, 11], [11, 4.5]], false), 0.8);
      S.pli(trace([[8.5, 13], [11.5, 8.5]], false), 0.6);
      // Une flèche y est restée.
      S.forme(ruban([[-8, 8], [-15, 17]], [0.9, 0.9]), 'bois', { decal: 0.6, trait: 0.8 });
      S.forme(trace([[-13, 13], [-18.5, 15.5], [-16.5, 20.5], [-12, 17]]), 'linge', { decal: 0.8, trait: 0.8 });
      S.point(-8, 8, 1.2);
    }, 0.8);
    for (const [x, y] of [[-13.6, -20.4], [13.6, -20.4], [-14.8, -2], [14.8, -2], [-8.8, 15.4], [8.8, 15.4], [0, -23.6], [0, 23.8]]) S.point(x, y, 0.85, 'accent');
  },
  rondache(S, dos) {
    S.forme(ell(0, 0, 15, 15), dos ? 'bois' : 'metal', { metal: !dos, decal: 3 });
    if (dos) { S.forme(trace([[-12, -3], [12, -3], [12, 3], [-12, 3]]), 'cuir', { decal: 1.2, trait: 1 }); return; }
    S.forme(ell(0, 0, 12, 12), 'cuir', { decal: 3.5, trait: 1.1 });
    // Un cercle peint à la couleur de son porteur.
    S.forme(ell(0, 0, 9, 9), 'tissu', { decal: 2.6, trait: 0.9 });
    S.forme(ell(0, 0, 6.6, 6.6), 'cuir', { decal: 2, trait: 0.9 });
    for (const x of [-6, 0, 6]) { const h = Math.sqrt(144 - x * x) - 0.8; S.pli(trace([[x, -h], [x, h]], false), 0.6); }
    for (let i = 0; i < 8; i++) S.point(Math.cos((i / 8) * TAU + 0.4) * 10.6, Math.sin((i / 8) * TAU + 0.4) * 10.6, 1, 'accent');
    S.forme(ell(0, 0, 5, 5), 'metal', { metal: true, decal: 1.8 });
    S.point(0, 0, 1.1, 'accent');
  },
  lanterne(S) {
    S.pli(trace([[0, 0], [0, 7]], false), 1.4);
    S.lueur(0, 22, 56, S.couleur('lueur'), 0.5);
    S.forme(trace([[-2.4, 6], [2.4, 6], [2.8, 10], [-2.8, 10]]), 'metal', { decal: 1, trait: 0.9 });
    S.forme(trace([[-5, 10], [5, 10], [9, 15.5], [-9, 15.5]]), 'metal', { decal: 1.5 });
    S.forme(trace([[-7, 15.5], [7, 15.5], [6.4, 31], [-6.4, 31]]), 'lueur', { ombre: 0, eclat: 0, decal: 0, trait: 1.3 });
    S.eclairer(trace([[0, 18.5], [2.8, 25, 1], [0, 29.5, 1], [-2.8, 25, 1]]), 0.8);
    S.pli(trace([[0, 15.5], [0, 31]], false), 1);
    S.pli(trace([[-6.8, 23], [6.8, 23]], false), 0.8);
    S.forme(trace([[-8.4, 31], [8.4, 31], [6.6, 35], [-6.6, 35]]), 'metal', { decal: 1.5 });
    S.lueur(0, 23, 22, '#fff1c8', 0.55);
    // Les clés du cimetière.
    S.pendre(6.2, 34, () => breloque(S, 5, 'cle'));
  },
};

