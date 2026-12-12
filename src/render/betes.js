// Les bêtes : quatre pattes aux proportions de chaque espèce, et l'araignée. Les petites servent aux
// bandes ; agrandies, elles font la base de quelques monstres (figures-monstres.js).

import { melanger } from './couleurs.js';
import { ENCRE, OS, forme, ell, poly, membre, filet, point } from './trace.js';

/** Les proportions de chaque espèce à quatre pattes. */
const ESPECES = {
  loup: { L: 60, H: 34, corps: 12.5, tete: 9.5, museau: 13, cou: 0.55, patte: 4.6, queue: 'touffue', oreille: 'pointue', criniere: true, crocs: true },
  chien: { L: 52, H: 30, corps: 9.5, tete: 8.5, museau: 10, cou: 0.9, patte: 3.6, queue: 'fine', oreille: 'tombante', cotes: true, crocs: true },
  limier: { L: 48, H: 30, corps: 10.5, tete: 9, museau: 11, cou: 1.05, patte: 3.9, queue: 'dressee', oreille: 'tombante', collier: true },
  sanglier: { L: 60, H: 30, corps: 17, tete: 13, museau: 13, cou: -0.25, patte: 5, queue: 'courte', oreille: 'pointue', defenses: true, crete: true },
  ours: { L: 74, H: 44, corps: 23, tete: 14, museau: 9, cou: 0.12, patte: 8.5, queue: 'courte', oreille: 'ronde', bosse: true, crocs: true },
  rat: { L: 46, H: 17, corps: 12, tete: 8, museau: 11, cou: 0.15, patte: 3.2, queue: 'longue', oreille: 'ronde', crocs: true },
  cornu: { L: 80, H: 62, corps: 20, tete: 11, museau: 16, cou: 1.45, patte: 6, queue: 'courte', oreille: 'pointue', criniere: true, bois: true },
  lion: { L: 78, H: 44, corps: 20, tete: 14, museau: 10, cou: 0.7, patte: 8, queue: 'aucune', oreille: 'ronde', crocs: true },
};

export function quadrupede(ctx, s, c, brisees = 0) {
  const e = ESPECES[s.espece] ?? ESPECES.loup;
  const { L, H, corps, tete: t, museau, patte } = e;
  const yc = -H;
  const poil = c.pelage;
  const sombre = melanger(poil, ENCRE, 0.38);
  const haut = yc + corps * 0.45;
  const pattes = (dx, couleur) => {
    for (const [x, jarret] of [[-L * 0.33, -5], [L * 0.3, 1.5]]) {
      membre(ctx, [[x + dx, haut], [x + dx + jarret, haut / 2 + 1], [x + dx + 1, -2.5]], patte, couleur);
      forme(ctx, ell(ctx, x + dx + 2.5, -1.6, patte * 0.85, 2.4), couleur, { ombre: 0, trait: 1.8 });
    }
  };
  pattes(5, sombre);
  // La queue.
  if (e.queue === 'touffue') forme(ctx, poly(ctx, [[-L / 2 + 3, yc - 4], [-L / 2 - 9, yc + 2], [-L / 2 - 17, yc + 15], [-L / 2 - 8, yc + 12], [-L / 2 + 1, yc + 5]]), poil, { decal: 2 });
  else if (e.queue === 'fine') membre(ctx, [[-L / 2 + 2, yc - 2], [-L / 2 - 9, yc - 10], [-L / 2 - 12, yc - 18]], 2, poil);
  else if (e.queue === 'dressee') membre(ctx, [[-L / 2 + 2, yc - 3], [-L / 2 - 3, yc - 14]], 2.6, poil);
  else if (e.queue === 'longue') membre(ctx, [[-L / 2 + 2, yc + 2], [-L / 2 - 12, yc + 10], [-L / 2 - 24, yc + 6], [-L / 2 - 32, yc + 12]], 2, c.accent);
  else if (e.queue !== 'aucune') membre(ctx, [[-L / 2 + 1, yc - 2], [-L / 2 - 5, yc + 2]], 2.6, poil);
  // Le cou et le corps.
  const T = [L / 2 + t * 0.45, yc - corps * e.cou - t * 0.3];
  membre(ctx, [[L * 0.34, yc - corps * 0.35], [T[0] - t * 0.3, T[1] + t * 0.1]], t * 1.5, poil);
  forme(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-L / 2, yc);
    ctx.bezierCurveTo(-L / 2, yc - corps * 1.3, L * 0.1, yc - corps * (e.bosse ? 1.55 : 1.15), L * 0.42, yc - corps * 1.05);
    ctx.bezierCurveTo(L * 0.57, yc - corps * 0.6, L * 0.57, yc + corps * 0.25, L * 0.46, yc + corps * 0.6);
    ctx.bezierCurveTo(L * 0.2, yc + corps * 1.05, -L * 0.2, yc + corps * (e.cotes ? 0.5 : 0.85), -L / 2 + 4, yc + corps * 0.7);
    ctx.bezierCurveTo(-L / 2 - 2, yc + corps * 0.5, -L / 2 - 1, yc + corps * 0.2, -L / 2, yc);
    ctx.closePath();
  }, poil, { decal: 5 });
  if (e.cotes) for (const x of [-4, 3, 10]) filet(ctx, [[x, yc - corps * 0.4], [x + 2, yc + corps * 0.45]], 1.3);
  if (e.criniere || e.crete) {
    const pts = [];
    const x0 = e.crete ? -L * 0.42 : L * 0.05;
    const x1 = L * 0.44;
    const n = e.crete ? 11 : 7;
    for (let i = 0; i <= n; i++) pts.push([x0 + ((x1 - x0) * i) / n, yc - corps * (1.02 + (i % 2 ? 0.42 : 0)) - (e.bosse ? 2 : 0)]);
    pts.push([x1, yc - corps * 0.7], [x0, yc - corps * 0.8]);
    forme(ctx, poly(ctx, pts), sombre, { ombre: 0, trait: 1.8 });
  }
  pattes(-2, poil);
  // Les bois : deux ramures, la plus loin d'abord. Un bois cassé reste court.
  if (e.bois) {
    for (const [dx, court] of [[-5, false], [3, brisees > 0]]) {
      const [x, y] = [T[0] - t * 0.2 + dx, T[1] - t * 0.8];
      if (court) membre(ctx, [[x, y], [x - 4, y - 16]], 4, OS);
      else {
        membre(ctx, [[x, y], [x - 12, y - 24], [x - 6, y - 52]], 4, OS);
        for (const [a, b, u, v] of [[-9, -18, 10, -26], [-11, -32, -28, -44], [-8, -42, 10, -54]]) membre(ctx, [[x + a, y + b], [x + u, y + v]], 2.8, OS);
      }
    }
  }
  if (e.collier) filet(ctx, [[L * 0.36, yc - corps * 1.1], [L * 0.5, yc + corps * 0.1]], 3, c.accent);
  // La tête.
  if (e.oreille === 'ronde') forme(ctx, ell(ctx, T[0] - t * 0.45, T[1] - t * 0.85, t * 0.36, t * 0.36), poil, { decal: 1.4, trait: 1.8 });
  forme(ctx, poly(ctx, [[T[0] - t, T[1] - t * 0.3], [T[0] - t * 0.4, T[1] - t], [T[0] + t * 0.5, T[1] - t * 0.75], [T[0] + t * 0.7 + museau, T[1] - t * 0.05], [T[0] + t * 0.7 + museau, T[1] + t * 0.42], [T[0] + t * 0.3, T[1] + t * 0.9], [T[0] - t * 0.7, T[1] + t * 0.8]]), poil, { decal: 3.4 });
  if (e.oreille === 'pointue') forme(ctx, poly(ctx, [[T[0] - t * 0.75, T[1] - t * 0.6], [T[0] - t * 0.7, T[1] - t * 1.75], [T[0] - t * 0.05, T[1] - t * 0.85]]), poil, { decal: 1.4, trait: 1.8 });
  if (e.oreille === 'tombante') forme(ctx, poly(ctx, [[T[0] - t * 0.6, T[1] - t * 0.8], [T[0] - t * 1.2, T[1] + t * 0.3], [T[0] - t * 0.5, T[1] + t * 0.2], [T[0] - t * 0.1, T[1] - t * 0.7]]), sombre, { ombre: 0, trait: 1.8 });
  filet(ctx, [[T[0] + t * 0.7 + museau, T[1] + t * 0.28], [T[0] + t * 0.35, T[1] + t * 0.42]], 1.5);
  if (e.crocs) for (let i = 0; i < 3; i++) forme(ctx, poly(ctx, [[T[0] + t * 0.7 + museau - 2 - i * 3.4, T[1] + t * 0.3], [T[0] + t * 0.7 + museau - 3.4 - i * 3.4, T[1] + t * 0.3 + 3.6], [T[0] + t * 0.7 + museau - 4.8 - i * 3.4, T[1] + t * 0.32]]), OS, { ombre: 0, trait: 0.9 });
  if (e.defenses) for (const dx of [0, 4]) forme(ctx, poly(ctx, [[T[0] + t * 0.5 + museau * 0.55 + dx, T[1] + t * 0.4], [T[0] + t * 0.5 + museau * 0.75 + dx, T[1] - t * 0.5], [T[0] + t * 0.5 + museau * 0.3 + dx, T[1] + t * 0.35]]), OS, { ombre: 0, trait: 1.4 });
  point(ctx, T[0] + t * 0.7 + museau - 0.5, T[1] - t * 0.02, 1.9);
  point(ctx, T[0] + t * 0.22, T[1] - t * 0.28, t * 0.16, s.balafre ? c.accent : '#e6c24a');
  filet(ctx, [[T[0] - t * 0.15, T[1] - t * 0.55], [T[0] + t * 0.55, T[1] - t * 0.3]], 1.7);
  if (s.balafre) {
    filet(ctx, [[T[0] + t * 0.05, T[1] - t * 0.85], [T[0] + t * 0.5, T[1] + t * 0.3]], 1.5, '#c9a79a');
    filet(ctx, [[-L * 0.1, yc - corps * 0.3], [L * 0.1, yc + corps * 0.3]], 1.5, '#c9a79a');
  }
  return { tete: { x: T[0] + museau * 0.3, y: T[1], r: t * 1.2 } };
}

export function araignee(ctx, s, c) {
  const poil = c.pelage;
  const sombre = melanger(poil, ENCRE, 0.4);
  const pattes = (dy, couleur, l) => {
    for (const d of [-48, -28, 24, 44]) membre(ctx, [[8, -17 + dy], [8 + d * 0.55, -44 - Math.abs(d) * 0.12 + dy], [8 + d, -1]], l, couleur);
  };
  pattes(-3, sombre, 2.8);
  forme(ctx, ell(ctx, -17, -25, 22, 17, -0.15), poil, { decal: 5 });
  forme(ctx, poly(ctx, [[-22, -36], [-12, -36], [-15, -27], [-10, -18], [-24, -18], [-19, -27]]), c.accent, { ombre: 0, trait: 1.4 });
  for (let i = 0; i < 6; i++) filet(ctx, [[-34 + i * 6, -39 + Math.abs(i - 2.5) * 1.6], [-35 + i * 6, -44 + Math.abs(i - 2.5) * 1.6]], 1.4);
  forme(ctx, ell(ctx, 9, -18, 11.5, 9.5), poil, { decal: 3 });
  forme(ctx, ell(ctx, 20, -15, 6.5, 6), sombre, { decal: 1.6 });
  for (const [x, y] of [[21, -18], [24, -16.5], [19, -15], [23, -13.5]]) point(ctx, x, y, 1.1, '#d8463a');
  for (const x of [22, 25.5]) forme(ctx, poly(ctx, [[x - 1.5, -10.5], [x + 1.5, -10.5], [x + 0.5, -4.5]]), OS, { ombre: 0, trait: 1.1 });
  pattes(2, poil, 3.4);
  return { tete: { x: 16, y: -17, r: 12 } };
}
