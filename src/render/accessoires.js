// Ce qu'un personnage porte en plus de son habit, à l'encre illustrée : un carquois, une sacoche,
// des chaînes, un collier d'os, une queue de lézard. Tout se dessine dans le repère du torse
// (l'origine au bassin, l'axe des y le long du dos). Aucune règle : seulement du dessin.

import { mel, trace, ruban, ell } from './encre.js';
import { piece } from './corps.js';
import { ARMES, OBJETS } from './attirail.js';

/** Une chaîne tendue entre deux points : des maillons, un sur deux de profil. */
function chaine(S, a, b, m = 'metal') {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
  const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI - 90;
  for (let i = 0; i <= n; i++) {
    const [x, y] = mel(a, b, i / n);
    S.dans(x, y, angle, () => { const maillon = ell(0, 0, i % 2 ? 1 : 2, 3.1); S.trait(maillon, 2.2); S.trait(maillon, 1, S.couleur(m)); });
  }
}
/** Une perle : un point de couleur cerné d'encre. */
const perle = (S, x, y, r, m) => { S.point(x, y, r + 0.7); S.point(x, y, r, m); };

function carquois(S) {
  for (const [x, a] of [[-3, -8], [0.6, 2], [3.6, 10]]) S.dans(x, -17, a, () => {
    S.forme(ruban([[0, 0], [0, -14]], [0.7, 0.7]), 'bois', { decal: 0.5, trait: 0.7 });
    S.forme(trace([[0, -8], [3, -11], [3, -18], [0, -15], [-3, -18], [-3, -11]]), 'linge', { decal: 0.9, trait: 0.8 });
  });
  S.forme(trace([[-6, -18], [6, -18], [5, 20, 1], [0, 23, 1], [-5, 20, 1]]), 'cuir', { decal: 3 });
  S.forme(trace([[-6.6, -18.6], [6.6, -18.6], [6.4, -13.6], [-6.4, -13.6]]), 'accent', { decal: 1, trait: 0.9 });
  S.pli(trace([[-5.6, 4], [5.6, 2.6]], false), 0.7);
}

function pioche(S) {
  S.forme(trace([[-2, 40], [2, 40], [1.8, -34], [-1.8, -34]]), 'bois', { decal: 1.4 });
  S.forme(trace([[-23, -26], [-10, -36, 1], [0, -38], [10, -36, 1], [23, -26], [9, -31, 1], [0, -32.4], [-9, -31, 1]]), 'metal', { metal: true, decal: 1.6 });
  S.forme(trace([[-3, -39], [3, -39], [3, -30], [-3, -30]]), 'metal', { decal: 1, trait: 0.9 });
}

/** Ce qui se porte dans le dos : dessiné avant le corps de face, après lui de dos. */
export function dansLeDos(S, g, s, d) {
  const ex = d.extras;
  const { epaule: E, bassin: B, torse: H } = g;
  if (ex.has('queue')) {
    // La queue d'un homme-lézard : elle part des reins, traîne au sol et se relève, une crête d'écailles dessus.
    const [x, y] = s.bassin;
    const fil = [[x - 2, y + 6], [x - 28, y + 28], [x - 50, -20], [x - 72, -7], [x - 90, -15]];
    for (const [i, t] of [[1, 0.5], [2, 0], [2, 0.5], [3, 0]]) { const [px, py] = mel(fil[i - 1], fil[i], 1 - t); S.forme(trace([[px - 4, py - B * 0.3], [px - 1, py - B * 0.3 - 8], [px + 4, py - B * 0.3]]), 'accent', { decal: 1, trait: 0.9 }); }
    S.forme(ruban(fil, [B * 0.62, B * 0.56, B * 0.4, B * 0.24, 1.6]), 'peau', { decal: 5 });
    for (const t of [0.3, 0.6]) { const [px, py] = mel(fil[1], fil[2], t); S.pli(trace([[px - 4, py - 3], [px + 3, py + 2]], false), 0.6); }
  }
  S.dans(s.bassin[0], s.bassin[1], s.penche, () => {
    if (ex.has('pelle')) S.dans(-E * 0.3, -H * 0.4, -22, () => ARMES.pelle(S, { sol: 44 }), 0.82);
    if (ex.has('pioche')) S.dans(-E * 0.34, -H * 0.46, -30, () => pioche(S));
    if (ex.has('carquois')) S.dans(-E * 0.66, -H + 14, -24, () => carquois(S));
  });
}

/** Ce qui se porte sur l'habit, de face (de dos, on n'en voit que les sangles). */
export function surLHabit(S, g, s, d, dos) {
  const ex = d.extras;
  const { epaule: E, bassin: B, torse: H } = g;
  S.dans(s.bassin[0], s.bassin[1], s.penche, () => {
    if (ex.has('rapieces') && !dos) {
      piece(S, [[-E * 0.5, -H * 0.5], [-E * 0.2, -H * 0.54], [-E * 0.16, -H * 0.36], [-E * 0.48, -H * 0.33]]);
      piece(S, [[B * 0.2, 6], [B * 0.8, 4], [B * 0.9, 16], [B * 0.26, 18]]);
    }
    if (ex.has('tablier') && !dos) {
      // Un tablier de toile, ses bretelles, une poche, ce qui l'a taché.
      for (const k of [-1, 1]) S.pli(trace([[k * B * 0.8, -H * 0.62], [k * E * 0.5, -H + 2]], false), 1.6);
      S.forme(trace([[-B - 1, -H * 0.62], [B + 2, -H * 0.64], [B + 5, -8], [B + 9, 34], [-B - 7, 36], [-B - 3, -8]]), 'linge', { decal: 6 });
      S.forme(trace([[-2, 6], [B + 2, 5], [B + 3, 18], [-1, 19]]), 'linge', { decal: 1.2, trait: 0.9 });
      S.ombrer(ell(-B * 0.5, 22, 4.6, 6), 0.22);
      S.ombrer(ell(B * 0.2, -H * 0.3, 3.4, 4.4), 0.18);
    }
    if (ex.has('fourrure')) {
      // Une peau jetée sur les épaules, le poil en mèches.
      S.forme(trace([[-E * 1.06, -H + 13], [-E * 0.92, -H - 1, 1], [-6, -H - 6], [10, -H - 6], [E * 0.94, -H, 1], [E * 1.02, -H + 12], [E * 0.8, -H + 21], [E * 0.6, -H + 14], [E * 0.38, -H + 23], [E * 0.14, -H + 15], [-E * 0.1, -H + 24], [-E * 0.36, -H + 15], [-E * 0.6, -H + 23], [-E * 0.84, -H + 14]]), 'pelage', { decal: 5 });
      for (const x of [-0.7, -0.3, 0.1, 0.5]) S.pli(trace([[E * x, -H + 2], [E * x + 2.4, -H + 10]], false), 0.6);
    }
    if (ex.has('bandouliere') || ex.has('sacoche')) {
      // La sangle en travers du torse, et sa boucle.
      S.forme(trace([[-E * 0.62, -H + 4], [-E * 0.4, -H + 1], [B + 4, -12], [B + 1.6, -6]]), 'cuir', { decal: 1.6, trait: 1 });
      if (!dos) S.forme(trace([[-1.4, -H * 0.56], [4.6, -H * 0.5], [2.6, -H * 0.42], [-3.4, -H * 0.48]]), 'accent', { decal: 1, trait: 0.9 });
    }
    if (ex.has('couteaux') && !dos) {
      // Une rangée de couteaux glissés dans un baudrier.
      S.forme(trace([[E * 0.6, -H + 5], [E * 0.4, -H + 2], [-B - 4, -13], [-B - 1.6, -7]]), 'cuir', { decal: 1.6, trait: 1 });
      for (let i = 0; i < 3; i++) S.dans(E * 0.28 - i * 7.4, -H * 0.72 + i * 7.6, 30, () => {
        S.forme(trace([[-1.5, 0], [1.5, 0], [0, 9.6]]), 'metal', { decal: 0.6, trait: 0.7 });
        S.forme(trace([[-1.4, -5.4], [1.4, -5.4], [1.4, 0], [-1.4, 0]]), 'bois', { decal: 0.6, trait: 0.7 });
      });
    }
    if (ex.has('chaines')) {
      // Des chaînes en croix sur la poitrine, un cadenas où elles se croisent.
      chaine(S, [-E * 0.7, -H + 6], [B + 3, -8]);
      chaine(S, [E * 0.68, -H + 6], [-B - 3, -8]);
      if (!dos) S.forme(trace([[-1.6, -H * 0.56], [5.4, -H * 0.56], [5.4, -H * 0.44], [-1.6, -H * 0.44]]), 'metal', { metal: true, decal: 1.6, trait: 1 });
    }
    if (ex.has('chaine-office') && !dos) {
      // Une chaîne d'office : elle dit qui commande.
      chaine(S, [-E * 0.52, -H + 5], [2, -H * 0.56], 'accent');
      chaine(S, [E * 0.5, -H + 5], [5, -H * 0.56], 'accent');
      S.forme(ell(3.4, -H * 0.47, 4.6, 4.6), 'accent', { decal: 1.4, trait: 1 });
      S.point(3.4, -H * 0.47, 1.3);
    }
    if (ex.has('os') && !dos) {
      // Un collier de dents et de petits os.
      S.trait(trace([[-E * 0.42, -H + 3], [3, -H * 0.72, 1], [E * 0.42, -H + 3]], false), 0.9, S.couleur('corde'));
      for (const [k, l] of [[-0.3, 5.4], [-0.14, 7], [0.04, 8.4], [0.2, 7], [0.34, 5.4]]) { const x = E * k + 2; const y = -H * 0.82 + (1 - Math.abs(k) * 2.6) * 4.6; S.forme(trace([[x - 1.6, y], [x + 1.6, y], [x, y + l]]), 'os', { decal: 0.8, trait: 0.8 }); }
    }
    if (ex.has('sacoche') && !dos) {
      S.forme(trace([[B - 9, -5], [B + 8, -7], [B + 10, 10, 1], [B, 14, 1], [B - 10, 11, 1]]), 'cuir', { decal: 3 });
      S.forme(trace([[B - 9.6, -5.6], [B + 8.6, -7.6], [B + 9, 1], [B - 0.4, 4.6], [B - 10, 2]]), 'revers', { decal: 1.6, trait: 1 });
      S.point(B - 0.4, 2, 1.2, 'accent');
    }
    if (ex.has('livre') && !dos) S.pendre(-B * 0.7, -5, () => {
      // Un livre pendu à la ceinture : ses coins ferrés, son fermoir, la tranche des pages.
      S.trait(trace([[0, 0], [0, 8]], false), 0.9, S.couleur('corde'));
      S.forme(trace([[-7, 8], [7, 8], [7, 27], [-7, 27]]), 'revers', { decal: 2.4 });
      S.forme(trace([[5, 9.4], [7, 9.4], [7, 25.6], [5, 25.6]]), 'linge', { ombre: 0, trait: 0.7 });
      for (const [x, y] of [[-5.6, 9.6], [-5.6, 25.4], [3.6, 9.6], [3.6, 25.4]]) S.point(x, y, 1.1, 'accent');
      S.forme(trace([[-2.4, 15], [1.6, 15], [1.6, 20], [-2.4, 20]]), 'accent', { decal: 0.8, trait: 0.8 });
    });
    if (ex.has('chapelet') && !dos) S.pendre(B * 0.5, -5, () => {
      // Un chapelet à la ceinture : des grains, une breloque.
      for (let i = 0; i < 6; i++) perle(S, Math.sin(i * 1.1) * 0.8, 3 + i * 3.7, 1.3, 'accent');
      S.forme(trace([[0, 24.6], [3, 29], [0, 34], [-3, 29]]), 'os', { decal: 0.9, trait: 0.8 });
    });
    // Une lanterne qu'on ne tient pas pend à la ceinture.
    if (ex.has('lanterne') && d.objet !== 'lanterne' && !dos) S.pendre(B * 0.86, -4, () => OBJETS.lanterne(S), 0.6);
  });
}
