// La tête d'un personnage à l'encre illustrée : le visage, les cheveux, la barbe, et ce qui la
// coiffe. De face comme de dos. Aucune règle : seulement du dessin.

import { plus, mel, trace, ruban, ell } from './encre.js';
import { piece } from './corps.js';

// ---------- La tête ----------

export function tete(S, g, s, d, dos) {
  const peau = d.os ? 'os' : 'peau';
  const ex = d.extras;
  S.forme(ruban([plus(s.cou, [0, 2]), mel(s.cou, s.tete, 0.75)], [d.os ? 2.6 : 6.6, d.os ? 2.4 : 5.6]), peau, { decal: 5 });
  if (ex.has('camail')) S.dans(s.cou[0], s.cou[1], s.penche, () => S.forme(trace([[-16, 7, 1], [-11, -9, 1], [3, -12, 1], [13, -7, 1], [17, 8, 1], [2, 12, 1]]), 'maille', { decal: 5 }));
  if (ex.has('echarpe')) S.dans(s.cou[0], s.cou[1], s.penche, () => {
    if (!dos) {
      S.forme(ruban([[6, 3], [9, 16], [6, 30]], [4.2, 3.6, 4.6]), 'echarpe', { decal: 2.4 });
      for (const x of [-3, 0, 3]) S.pli(trace([[6 + x, 32], [6 + x * 1.3, 38]], false), 0.9);
    }
    S.forme(trace([[-13, 4, 1], [-10, -9, 1], [4, -12, 1], [14, -6, 1], [13, 5, 1], [0, 9, 1]]), 'echarpe', { decal: 3.4 });
    S.pli(trace([[-9, -2], [2, 2, 1], [12, -2]], false), 0.8);
    S.pli(trace([[-7, -7], [3, -5, 1], [11, -8]], false), 0.6);
  });
  if (d.tete === 'lezard') return S.dans(s.tete[0], s.tete[1], s.hoche, () => teteDeLezard(S, dos), g.tete / 15);
  S.dans(s.tete[0], s.tete[1], s.hoche, () => {
    if (d.tete === 'capuche') S.forme(trace([[-2, -25, 1], [-22, -17, 1], [-27, 4, 1], [-24, 22], [-14, 17], [-8, 26], [-5, 12], [6, 18], [14, 6], [17, -8], [10, -22, 1]]), 'tissu', { decal: 7 });
    if (dos) {
      S.forme(trace([[-1, -17, 1], [-13, -14, 1], [-16, -3, 1], [-12, 9, 1], [-3, 14, 1], [7, 12, 1], [13, 3, 1], [11, -12, 1]]), peau, { decal: 4 });
      if (!d.os) {
        if (!ex.has('chauve')) S.forme(trace([[-1, -18.5, 1], [-14, -15, 1], [-17.5, -3, 1], [-13, 11, 1], [-2, 13, 1], [8, 8, 1], [12.5, -4, 1], [10, -14, 1]]), 'cheveux', { decal: 4 });
        if (LONGS(d, ex)) S.forme(trace([[-13, 2], [9, 4], [12, 22], [6, 34], [1, 27], [-4, 36], [-9, 28], [-14, 32], [-16, 14]]), 'cheveux', { decal: 4 });
        if (ex.has('catogan')) {
          S.forme(trace([[-5, 9], [1, 9], [2, 20], [-1, 30], [-3, 23], [-6, 28], [-6, 18]]), 'cheveux', { decal: 2.5 });
          S.forme(trace([[-6, 9], [2, 8.4], [2.4, 12.4], [-6, 13]]), 'tissu', { decal: 1, trait: 0.8 });
        }
        if (ex.has('camail')) S.forme(trace([[-15, -6], [13, -6], [16, 16, 1], [0, 21, 1], [-17, 16, 1]]), 'maille', { decal: 5 });
      }
    } else if (d.os) {
      if (d.tete === 'capuche') S.noir(trace([[-9, -15], [10, -17], [16, -6], [14, 9], [5, 20], [-9, 13]]));
      S.forme(trace([[-2, -15, 1], [-11, -12, 1], [-13, -2, 1], [-10, 6], [-3.5, 7.5], [-2.5, 12], [1, 18], [8.5, 19], [11.5, 15.5], [10.8, 10.5], [14, 8.5], [15, 2], [12.8, -2], [14, -7.5], [9.5, -13, 1]]), 'os', { decal: 5 });
      S.noir(trace([[3.6, -6.4], [12, -6], [13, -1], [8.6, 2.6], [4.2, 0.8]]));
      S.noir(trace([[12.8, 3], [14.6, 7.4], [11.6, 7]]));
      S.noir(trace([[1.5, 4.5], [8.5, 6.5], [2.5, 9.5]]));
      S.pli(trace([[2.5, 12], [11, 10.8]], false), 1.1);
      for (const x of [4.6, 6.8, 9]) S.pli(trace([[x, 9.6], [x + 0.3, 14.2]], false), 0.8);
      S.pli(trace([[-5, -12], [-2, -6], [-6, -1]], false), 0.6);
      S.lueur(8.4, -2.4, 8, S.couleur('lueur'), 0.75);
      S.point(8.6, -2.4, 1.5, 'lueur');
    } else {
      if (ex.has('catogan')) {
        S.forme(trace([[-12, -2], [-17, 4, 1], [-25, 13], [-31, 25], [-24, 20], [-20, 27], [-17, 15], [-11, 8]]), 'cheveux', { decal: 2.5 });
        S.forme(trace([[-16.5, 2], [-12, 6], [-14.5, 9.5], [-19, 5.5]]), 'tissu', { decal: 1, trait: 0.8 });
      }
      if (LONGS(d, ex)) S.forme(trace([[-9, -6], [-17, 2, 1], [-22, 18], [-20, 34], [-15, 27], [-12, 36], [-8, 24], [-5, 10]]), 'cheveux', { decal: 3 });
      const nez = d.nez ?? 0;
      S.forme(trace([[-2, -17, 1], [-13, -14, 1], [-16, -3, 1], [-13.5, 8], [-7, 13.5], [2.5, 20], [10.5, 18.5], [12.8, 12], [11.6, 8.4], [18.8 + nez, 5.4 + nez * 0.4], [13.6, -2.5], [15.2, -7], [11.5, -14, 1]]), 'peau', { decal: 6 });
      S.pli(trace([[1.5, 1.5], [7, 4.5, 1], [8.5, 9.5]], false), 0.7);
      if (d.creuse) S.hachurer(trace([[2, 4.5], [8, 6.5], [8, 12], [1, 13]]), 0.8);
      if (!ex.has('chauve')) S.forme(trace([[1, -18.5, 1], [-14, -15.5, 1], [-18, -3, 1], [-14.5, 10], [-9.5, 8.5], [-8.5, -3], [-2, -8], [7, -9.5], [12, -14, 1]]), 'cheveux', { decal: 3.5 });
      if (ex.has('meches')) for (const [x, y] of [[-12, 21], [-8.6, 26]]) S.forme(ruban([[x, 5], [x - 1.6, (5 + y) / 2], [x + 0.6, y]], [1.5, 1.1, 0.4]), 'cheveux', { decal: 0.8, trait: 0.8 });
      // L'orbite : un creux d'ombre sous l'arcade. La lueur de l'œil vient après la coiffe.
      S.noir(trace([[3, -8], [15, -7.4], [14.2, -1.2], [9, 0.4], [4.6, -1.2]]));
      S.pli(trace([[12.4, 0], [13.6, 5.2, 1], [11.6, 7.6]], false), 0.7);
      S.pli(trace([[6.5, 11.4], [12, 10.6]], false), 1.1);
      S.pli(trace([[7.5, 14.4], [10.5, 14]], false), 0.6);
      S.point(14.6 + nez * 0.7, 6.4 + nez * 0.3, 0.7);
      S.pli(trace([[-6, 4], [-2, 13, 1], [3.5, 18.6]], false), 0.7);
      if (ex.has('balafre')) {
        S.pli(trace([[4.2, 1.5], [7.6, 8.6]], false), 0.9);
      }
    }
    if (!dos && ex.has('barbe')) {
      S.forme(trace([[-8, 3], [3, 8], [12, 7.5], [16.5, 12], [15, 22], [11, 27], [8, 23], [4, 31], [0, 24], [-4, 26], [-7, 18]]), 'cheveux', { decal: 3.5 });
      for (const [x, y] of [[2, 12], [7, 13], [11.5, 13]]) S.pli(trace([[x, y], [x + 0.6, y + 9]], false), 0.6);
    }
    if (!dos && ex.has('barbe-longue')) {
      S.forme(trace([[-8, 3], [3, 8], [12, 7.5], [17, 12], [16.5, 26], [12, 41], [8.5, 34], [5, 47], [0.5, 36], [-4, 41], [-7, 24]]), 'cheveux', { decal: 3.5 });
      for (const [x, y] of [[2, 12], [7, 13], [12, 13]]) S.pli(trace([[x, y], [x + 0.8, y + 17]], false), 0.6);
      S.forme(trace([[1.5, 33], [9, 32.4], [9.2, 36.4], [1.7, 37]]), 'accent', { decal: 0.8, trait: 0.8 });
    }
    if (!dos && ex.has('moustache')) {
      S.forme(trace([[8.5, 6.8], [15, 6], [24, 1.5], [18.5, 10, 1], [10.5, 10]]), 'cheveux', { decal: 1.2, trait: 1 });
      S.forme(trace([[4.5, 15], [11, 15.5], [10.5, 25]]), 'cheveux', { decal: 1.2, trait: 1 });
    }
    coiffe(S, d, dos);
    if (!dos && !d.os && !SANS_REGARD.has(d.tete)) S.point(10.8, -3.3, 1.25, S.couleur('regard'));
  }, g.tete / 15);
}

/** Ce qui coiffe la tête, dans son repère (le crâne fait environ 15 unités de rayon). */
function coiffe(S, d, dos) {
  if (d.tete === 'chapeau-plume') {
    if (!dos) S.noir(trace([[-12, -10], [15.5, -7.5], [14, -3], [2, -2.4], [-10, -5]]));
    // Deux plumes : une de couleur, derrière, et la grande, avec ses barbes.
    S.forme(trace([[-4, -22], [-10, -44, 1], [-30, -57, 1], [-52, -50], [-34, -43, 1], [-20, -24, 1]]), 'tissu', { decal: 3 });
    S.pli(trace([[-8, -25], [-26, -45, 1], [-48, -50]], false), 0.7);
    S.forme(trace([[-3, -20], [-15, -37, 1], [-42, -45, 1], [-66, -30], [-58, -24], [-39, -27, 1], [-19, -16, 1]]), 'plume', { decal: 3.2 });
    S.pli(trace([[-6, -21], [-30, -36, 1], [-61, -29]], false), 0.9);
    for (const [x, y] of [[-18, -29.5], [-28, -34.5], [-38, -36.5], [-48, -34.5]]) { S.pli(trace([[x, y], [x - 6, y + 6.5]], false), 0.55); S.pli(trace([[x, y], [x - 7, y - 5]], false), 0.55); }
    S.forme(trace([[-12, -11], [-14.5, -23, 1], [-3, -31, 1], [10, -25, 1], [13, -10]]), 'feutre', { decal: 4.5 });
    S.forme(trace([[-13, -15.8], [12.4, -15], [13, -10.5], [-12.2, -11]]), 'accent', { decal: 1.5, trait: 1 });
    if (!dos) S.forme(trace([[2, -17.2], [7.4, -17], [7.6, -9.4], [2.2, -9.6]]), 'metal', { decal: 1, trait: 0.9 });
    S.forme(trace([[36, -3], [14, -13.5, 1], [-10, -18.5, 1], [-34, -21], [-30, -13], [-13, -8.5, 1], [9, -5, 1]]), 'feutre', { decal: 2.6 });
  } else if (d.tete === 'casque' || d.tete === 'casque-plumet') {
    if (!dos) S.noir(trace([[-10, -8], [15.2, -7], [13.6, -3], [3, -2.6], [-8, -4]]));
    if (d.tete === 'casque-plumet') {
      S.forme(trace([[-1, -29], [-8, -46, 1], [-26, -52, 1], [-40, -38], [-27, -40, 1], [-15, -28, 1], [-6, -24]]), 'cape', { decal: 3 });
      S.pli(trace([[-4, -30], [-22, -46, 1], [-37, -39]], false), 0.7);
    }
    S.forme(trace([[-13.5, -9], [-14, -21, 1], [0, -30, 1], [13.5, -21, 1], [14.5, -9]]), 'metal', { metal: true, decal: 5 });
    S.forme(trace([[-1.8, -30.5], [2.6, -31], [3.4, -13], [-1, -13]]), 'metal', { metal: true, decal: 1.2, trait: 0.9 });
    S.pli(trace([[-9, -24], [-6.5, -19.5]], false), 0.7);
    S.forme(trace([[-23, -9], [-12, -13.5, 1], [12, -13.5, 1], [25, -6.5], [12, -5.5, 1], [-12, -6, 1]]), 'metal', { metal: true, decal: 2.4 });
    for (const x of [-15, -9, -3, 3, 9, 15]) S.point(x, -9.4 + Math.abs(x) * 0.04, 0.85, 'accent');
    if (!dos) S.pli(trace([[-9, -6], [-7, 6, 1], [-2, 14]], false), 0.9);
  } else if (d.tete === 'chapeau-mou') {
    if (!dos) S.noir(trace([[-12, -8], [16, -6], [14.4, -1.4], [2, -1], [-10, -3]]));
    S.forme(trace([[-11, -9], [-14.5, -24, 1], [-8, -40, 1], [5, -33, 1], [10.5, -22], [13, -9]]), 'feutre', { decal: 4.5 });
    S.pli(trace([[-6.5, -36], [2, -26, 1], [9, -22.5]], false), 1);
    if (!dos) piece(S, [[-9.5, -27], [-3, -28.5], [-2.2, -21], [-9, -19.5]]);
    S.forme(trace([[-12.4, -14], [12, -13.5], [12.8, -9.5], [-11.6, -10]]), 'cuir', { decal: 1.4, trait: 1 });
    S.forme(trace([[-36, -1], [-21, -13.5, 1], [0, -12.5, 1], [21, -11.5, 1], [38, 2.5], [30, -0.5], [27, 3.4], [17, -4.5, 1], [-2, -5.5, 1], [-19, -5.5, 1]]), 'feutre', { decal: 2.6 });
  } else if (d.tete === 'capuche') {
    if (dos) { S.forme(trace([[-2, -25, 1], [-22, -17, 1], [-27, 4, 1], [-24, 22], [-10, 17], [3, 21], [14, 11], [17, -8], [10, -22, 1]]), 'tissu', { decal: 8 }); S.pli(trace([[-4, -23], [-7, 0, 1], [-5, 17]], false), 1); return; }
    S.forme(trace([[-12, -14], [1, -25, 1], [17, -18], [18.5, -7], [14, -10.5], [4, -14.5, 1], [-9, -6]]), 'tissu', { decal: 3.5 });
    S.pli(trace([[-6, -16], [2, -21, 1], [12, -17]], false), 0.6);
  } else if (d.tete === 'bandeau' || d.tete === 'foulard' || d.tete === 'bandeau-yeux') {
    // Une étoffe nouée derrière la tête : sur le front, sur le crâne, ou sur les yeux.
    const m = d.tete === 'bandeau-yeux' ? 'linge' : 'accent';
    const y = d.tete === 'bandeau-yeux' ? 6.6 : 0;
    if (d.tete === 'foulard') {
      S.forme(trace([[-15.5, -4], [-15, -15, 1], [-2, -20.5, 1], [11, -16, 1], [13.6, -8], [0, -9.5, 1]]), m, { decal: 3.4 });
      S.pli(trace([[-10, -14], [0, -12, 1], [10, -13]], false), 0.6);
    } else S.forme(trace([[-15.5, -11 + y], [12.6, -12.5 + y], [14.4, -7.4 + y], [-15, -6 + y]]), m, { decal: 1.4, trait: 1 });
    S.forme(trace([[-15, -10 + y], [-22, -6 + y], [-28, 5 + y], [-22, 1 + y], [-21, 10 + y], [-16, -2 + y]]), m, { decal: 1.4, trait: 0.9 });
  } else if (d.tete === 'tonsure') {
    S.forme(trace([[-9, -15.5, 1], [0, -19.5, 1], [9, -15, 1], [5, -12.6, 1], [-6, -12.8, 1]]), 'peau', { decal: 2, trait: 0.9 });
  } else if (d.tete === 'oreilles') {
    // L'oreille en pointe, et un fin bandeau.
    if (!dos) S.forme(trace([[-7, -2], [-17, -18], [-3, -8], [-2, 2, 1], [-6, 4, 1]]), 'peau', { decal: 1.6, trait: 1 });
    S.forme(trace([[-15.5, -9], [12.5, -11.5], [13, -8.6], [-15.2, -6]]), 'accent', { decal: 1, trait: 0.8 });
  } else if (d.tete === 'chapeau-pointu') {
    if (!dos) S.noir(trace([[-12, -9], [16, -7], [14.4, -2.4], [2, -2], [-10, -4]]));
    // La pointe retombe en arrière ; une pièce cousue, un galon, un large bord.
    S.forme(trace([[-12, -10], [-11, -30, 1], [-4, -52, 1], [-17, -72], [-25, -64], [-14, -60, 1], [8, -40, 1], [13, -10]]), 'tissu', { decal: 5 });
    S.pli(trace([[-8, -50], [0, -38, 1], [8, -30]], false), 0.9);
    if (!dos) piece(S, [[-7, -34], [-1, -36], [0, -28], [-6.4, -26.6]]);
    S.forme(trace([[-12.4, -15], [12.2, -14.4], [12.8, -10], [-11.8, -10.6]]), 'accent', { decal: 1.4, trait: 1 });
    S.forme(trace([[-35, -3], [-19, -13.5, 1], [0, -12.5, 1], [20, -11.5, 1], [37, 0], [18, -4.5, 1], [-2, -5.5, 1], [-18, -5.5, 1]]), 'tissu', { decal: 2.6 });
  } else if (d.tete === 'tricorne') {
    if (!dos) S.noir(trace([[-12, -10], [15.5, -7.5], [14, -3], [2, -2.4], [-10, -5]]));
    // La calotte, puis les bords relevés : une corne devant, une derrière, un galon.
    S.forme(trace([[-12, -11], [-13, -21, 1], [-2, -27, 1], [10, -22, 1], [13, -10]]), 'feutre', { decal: 4.5 });
    S.forme(trace([[35, -9], [14, -22.5, 1], [0, -19, 1], [-16, -24.5, 1], [-33, -12], [-14, -8, 1], [9, -6, 1]]), 'feutre', { decal: 2.8 });
    S.trait(trace([[33, -10], [14, -21, 1], [0, -17.6, 1], [-16, -23, 1], [-31, -12.6]], false), 1.5, S.couleur('accent'));
    if (!dos) S.forme(trace([[3, -18.5], [8, -19], [8.4, -12], [3.4, -11.6]]), 'accent', { decal: 1, trait: 0.9 });
  } else if (d.tete === 'voile') {
    if (dos) {
      S.forme(trace([[-2, -22, 1], [-18, -16, 1], [-23, 6, 1], [-22, 34], [-10, 28], [0, 36], [9, 28], [17, 32], [17, 2, 1], [11, -18, 1]]), 'tissu', { decal: 8 });
      S.pli(trace([[-3, -20], [-5, 10, 1], [-2, 32]], false), 1);
      return;
    }
    // La guimpe blanche serre le visage, le voile sombre retombe sur la nuque.
    S.forme(trace([[-13, -14], [2, -19.5, 1], [13.5, -13], [12.5, -8], [6, -9.5], [-1, -4], [-3, 10], [3, 21], [-2, 26], [-13, 18]]), 'linge', { decal: 3, trait: 1 });
    S.forme(trace([[11, -17], [0, -23, 1], [-16, -18, 1], [-25, 2, 1], [-27, 30], [-17, 26], [-12, 34], [-9, 8], [-8, -8], [2, -14.5], [12, -12.5]]), 'tissu', { decal: 6 });
    S.pli(trace([[-14, -10], [-18, 10, 1], [-19, 28]], false), 0.9);
  } else if (d.tete === 'cagoule') {
    // Une cagoule en pointe, deux trous pour les yeux.
    S.forme(trace([[-13, 22], [-16, -6, 1], [-8, -30, 1], [0, -47], [4, -30, 1], [15, -8, 1], [19, 8], [15, 24], [6, 28], [-4, 24]]), 'tissu', { decal: 6 });
    S.pli(trace([[0, -45], [2, -20, 1], [3, -4]], false), 0.8);
    if (!dos) {
      S.noir(ell(10, -2.5, 3, 2.3));
      S.noir(ell(2.4, -1.6, 2, 2));
      S.pli(trace([[10, 10], [13, 21]], false), 0.6);
    }
  } else if (d.tete === 'crane') {
    // Un crâne porté en casque (les morts, eux, n'ont que le leur).
    S.forme(trace([[-13, -8], [-14, -20, 1], [-2, -28, 1], [11, -24, 1], [16, -14], [22, -12], [20, -5], [13, -6.5], [8, -9], [-3, -7]]), 'os', { decal: 4 });
    if (!dos) {
      S.noir(ell(8, -14.5, 3.4, 3));
      for (const x of [13.5, 16.5, 19.5]) S.pli(trace([[x, -6.6 - (x - 13) * 0.2], [x + 0.2, -10.5]], false), 0.6);
    }
  } else if (d.tete === 'heaume') {
    // Un heaume fermé : le dessus plat, la fente, le renfort en croix, les trous pour respirer.
    S.forme(trace([[-13.5, 17], [-14.5, -17, 1], [-10, -22], [11, -22], [16, -16, 1], [17.5, 4], [15, 19], [2, 21.5, 1]]), 'metal', { metal: true, decal: 6 });
    S.forme(trace([[-11, -22], [11.5, -22], [9, -26.5, 1], [-8.5, -26.5, 1]]), 'metal', { metal: true, decal: 2 });
    S.pli(trace([[-13.6, 9], [16.6, 10.5]], false), 0.7);
    if (dos) { S.pli(trace([[-1, -22], [-2, 19]], false), 0.8); return; }
    S.noir(trace([[1, -6.5], [17, -5.5], [17.2, -2.5], [1.2, -3.2]]));
    S.forme(trace([[7.4, -20.5], [10.2, -20.5], [10.8, 19.5], [8, 20.4]]), 'accent', { decal: 0.8, trait: 0.7 });
    for (const [x, y] of [[4, 4.5], [4, 9], [14, 5], [14, 9.6]]) S.point(x, y, 0.9);
  }
}

/** Les têtes dont on ne voit pas le regard. */
const SANS_REGARD = new Set(['cagoule', 'heaume', 'bandeau-yeux']);
/** Des cheveux longs : choisis à la création, ou ceux des elfes. */
const LONGS = (d, ex) => ex.has('cheveux-longs') || (d.tete === 'oreilles' && !ex.has('cheveux-courts') && !ex.has('chauve'));

/** La tête d'un homme-lézard : une crête, un crâne plat, un long museau denté. */
function teteDeLezard(S, dos) {
  for (const [x, y, h] of [[-12, -8, 9], [-6, -15, 11], [2, -18, 10]]) S.forme(trace([[x - 4, y + 3], [x - 3, y - h], [x + 4, y + 1]]), 'accent', { decal: 1.2, trait: 0.9 });
  S.forme(trace([[-14, 12], [-17, -4, 1], [-8, -16, 1], [8, -15, 1], [22, -6], [34, -2, 1], [36, 5, 1], [28, 9], [12, 12], [4, 20, 1], [-8, 19, 1]]), 'peau', { decal: 6 });
  for (const [x, y] of [[-6, -4], [0, 2], [-9, 6], [4, -8]]) S.pli(trace([[x, y], [x + 3, y + 1.5]], false), 0.5);
  if (dos) return;
  S.forme(trace([[6, 11], [28, 9.5], [33, 11, 1], [26, 15.5], [8, 17]]), 'peau', { decal: 2, trait: 1 });
  for (const x of [16, 21, 26, 30]) S.forme(trace([[x - 1.6, 9.6], [x + 1.6, 9.4], [x, 13]]), 'os', { ombre: 0, trait: 0.7 });
  S.noir(trace([[9, -9], [19, -8], [17.5, -3.5], [10.5, -3.5]]));
  S.point(14, -6, 1.5, '#f0c040');
  S.point(32, -0.5, 0.8);
}
