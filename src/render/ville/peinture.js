// La peinture de la ville à l'encre. Une scène (scene.js) est peinte une fois en couleurs « vraies », chaque
// chose sur sa propre vignette, du fond vers l'avant. L'heure se pose ensuite par calques : la nuit de veille
// ou le jour de cendre éteignent tout, et chaque feu rend leurs couleurs aux choses qu'il atteint. Ce qui
// bouge (flammes, fumées, brume, saison) se peint à part, sur une toile posée par-dessus. Aucune règle.

import { Illustre, finir, toile, TAU, alea } from '../encre.js';
import { TEINTES, FEU, BRAISE } from './outils.js';
import { peindreTerrain } from './terrain.js';
import { peindrePersonnage, skinsAvecHabitants } from './habitants.js';

/** Les deux heures de la ville, toutes deux sombres : la couleur de l'ombre, ce qu'il reste des teintes, la force des feux. */
export const HEURES = {
  nuit: { nom: 'Nuit de veille', ombre: '#4a5c8a', eteint: 0.5, feux: 1, brume: '70,88,128', voile: 0.2, bord: 0.78, fumee: '112,120,146' },
  cendre: { nom: 'Jour de cendre', ombre: '#aab0b2', eteint: 0.42, feux: 0.4, brume: '158,164,166', voile: 0.17, bord: 0.55, fumee: '176,178,178' },
};

// Les vignettes déjà peintes, d'une scène à l'autre : une bâtisse ne se repeint pas tant qu'elle ne change pas.
const VIGNETTES = new Map();
const garder = (cle, faire) => { if (!VIGNETTES.has(cle)) { if (VIGNETTES.size > 600) VIGNETTES.clear(); VIGNETTES.set(cle, faire()); } return VIGNETTES.get(cle); };

/** Une vignette : un objet peint seul à g points par centimètre, avec son ancre (son pied) en points. */
function vignette(g, boite, peindre, vive = false, brut = false) {
  const [x0, y0, x1, y1] = boite, ax = Math.ceil(-x0 * g) + 3, ay = Math.ceil(-y0 * g) + 3, l = ax + Math.ceil(x1 * g) + 3, h = ay + Math.ceil(y1 * g) + 3;
  const image = toile(l, h), x = image.getContext('2d');
  x.setTransform(g, 0, 0, g, ax, ay);
  if (vive) { peindre(x); return { c: image, ax, ay }; }
  const S = new Illustre(x, TEINTES, 1);
  S.halo = toile(1, 1).getContext('2d');
  peindre(S);
  if (brut) return { c: image, ax, ay }; // une enceinte se pose par tronçons : pas de liseré propre à chacun
  const c = toile(l, h);
  finir(c.getContext('2d'), image, g);
  return { c, ax, ay };
}
function poser(ctx, v, X, Y, miroir) {
  if (!miroir) { ctx.drawImage(v.c, X - v.ax, Y - v.ay); return; }
  ctx.save(); ctx.translate(X + v.ax, Y - v.ay); ctx.scale(-1, 1); ctx.drawImage(v.c, 0, 0); ctx.restore();
}
/** L'ombre d'une chose au sol, fondue. */
function ombre(ctx, x, y, rx, ry) {
  const d = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  d.addColorStop(0, 'rgba(8,6,12,0.6)'); d.addColorStop(0.6, 'rgba(8,6,12,0.34)'); d.addColorStop(1, 'rgba(8,6,12,0)');
  ctx.save(); ctx.translate(x, y); ctx.scale(rx * 1.15, ry * 1.25); ctx.fillStyle = d; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore();
}
/** Le grain du papier sur le sol : de larges taches de lavis, des points, des griffures. */
function grain(ctx, l, h, g) {
  const r = alea(23);
  for (let i = 0; i < 60; i++) { const x = r() * l, y = r() * h, t = (40 + r() * 110) * g * 3, d = ctx.createRadialGradient(x, y, 0, x, y, t); d.addColorStop(0, `rgba(12,10,16,${0.05 + r() * 0.1})`); d.addColorStop(1, 'rgba(12,10,16,0)'); ctx.fillStyle = d; ctx.fillRect(x - t, y - t, t * 2, t * 2); }
  for (let i = 0; i < l * h * 0.004; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? '14,10,8' : '220,200,160'},${0.05 + r() * 0.12})`; ctx.beginPath(); ctx.arc(r() * l, r() * h, 0.5 + r() * 0.9, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = 'rgba(12,9,8,0.2)'; ctx.lineWidth = 0.9;
  for (let i = 0; i < 900; i++) { const x = r() * l, y = r() * h; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3 + r() * 6, y - 3 - r() * 6); ctx.stroke(); }
}
const flammesDe = (objet, o) => (typeof objet.flammes === 'function' ? objet.flammes(o) : objet.flammes ?? (objet.flamme ? [objet.flamme] : []));

/** Peint une scène en couleurs vraies : { l, h, g, toile, masque (ce qui brille), lumieres, flammes, fumees }, en points. */
export function peindreScene(scene, skins, g) {
  const { cadre, feu } = scene, l = Math.round(cadre.l * g), h = Math.round(cadre.h * g), sol = toile(l, h), ctx = sol.getContext('2d');
  { const x = ctx; x.save(); x.setTransform(g, 0, 0, g, 0, 0); peindreTerrain(new Illustre(x, TEINTES, 1), cadre, scene.terrain); x.restore(); }
  const masque = toile(l, h), mx = masque.getContext('2d', { willReadFrequently: true }), lumieres = [], flammes = [], fumees = [];
  const gens = skinsAvecHabitants(skins);
  const choses = scene.choses.map((c) => {
    const X = Math.round((c.x - cadre.x) * g), Y = Math.round((c.y - cadre.y) * g), sens = c.miroir ? -1 : 1;
    if (c.personnage) return { ...c, X, Y, sens, v: garder(`${g}|${c.cle}`, () => peindrePersonnage(gens, c.personnage, g)) };
    const boite = c.objet.boite(c.o);
    const v = garder(`${g}|${c.cle}`, () => vignette(g, boite, (S) => c.objet.dessin(S, c.o), false, c.objet.brut));
    const vif = c.objet.vif ? garder(`${g}|vif|${c.cle}`, () => vignette(g, boite, (x) => c.objet.vif(x, c.o, { flammes: false }), true)) : null;
    return { ...c, X, Y, sens, v, vif };
  });
  grain(ctx, l, h, g);
  for (const c of choses) {
    const om = c.personnage ? [46, 13] : c.objet.ombre?.(c.o);
    if (!om) continue;
    const [rx, ry, dx = 0, dy = 0] = om;
    ombre(ctx, c.X + dx * g * c.sens, c.Y + dy * g, rx * g, ry * g);
  }
  // du fond vers l'avant ; ce qui passe devant cache ce qui brille derrière
  for (const c of choses.sort((a, b) => a.y - b.y)) {
    poser(ctx, c.v, c.X, c.Y, c.miroir);
    mx.globalCompositeOperation = 'destination-out'; poser(mx, c.v, c.X, c.Y, c.miroir); mx.globalCompositeOperation = 'source-over';
    if (c.personnage) { if (c.personnage.habitant === 'veilleur') lumieres.push({ x: c.X + 50 * g * c.sens, y: c.Y - 60 * g, r: 210 * g, f: 0.8, g: 2 }); continue; }
    if (c.vif) { poser(ctx, c.vif, c.X, c.Y, c.miroir); poser(mx, c.vif, c.X, c.Y, c.miroir); }
    const ici = (p) => ({ ...p, x: c.X + p.x * g * c.sens, y: c.Y + p.y * g });
    for (const f of c.objet.feux?.(c.o) ?? []) lumieres.push({ ...ici(f), r: f.r * g });
    for (const f of flammesDe(c.objet, c.o)) flammes.push({ ...ici(f), l: f.l * g, h: f.h * g });
    for (const f of c.objet.fumees?.(c.o) ?? []) fumees.push(ici(f));
  }
  // une flamme cachée par ce qui est devant elle ne danse pas par-dessus
  const m = mx.getImageData(0, 0, l, h).data;
  const vue = (f) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = Math.round(f.x) + i, Y = Math.round(f.y + 1.5 * g) + j; if (X >= 0 && Y >= 0 && X < l && Y < h && m[(Y * l + X) * 4 + 3] > 0) return true; } return false; };
  return { l, h, g, toile: sol, masque, lumieres, flammes: flammes.filter(vue), fumees };
}

/** Une flamme : des langues qui ondulent, du rouge au jaune pâle, et quelques étincelles. */
function flamme(x, f, t, n) {
  const [rouge, orange, jaune, pale] = FEU;
  const langue = (dx, kl, kh, couleur, v) => {
    const w = f.l * kl, hh = f.h * kh * (0.9 + 0.12 * Math.sin(t * v * 1.3 + n + dx * 7)), cx = f.x + dx * f.l, bout = Math.sin(t * v + n * 1.7 + dx * 5) * w * 0.55, ventre = Math.sin(t * v * 0.8 + n + dx * 3) * w * 0.3;
    x.fillStyle = couleur; x.beginPath(); x.moveTo(cx - w, f.y);
    x.bezierCurveTo(cx - w * 1.15, f.y - hh * 0.42, cx - w * 0.3 + ventre, f.y - hh * 0.62, cx + bout, f.y - hh);
    x.bezierCurveTo(cx + w * 0.45 + ventre, f.y - hh * 0.6, cx + w * 1.1, f.y - hh * 0.36, cx + w, f.y); x.closePath(); x.fill();
  };
  langue(-0.36, 0.55, 0.7, rouge, 1.3); langue(0.38, 0.52, 0.62, rouge, 1.7); langue(0, 0.85, 1, rouge, 1);
  langue(-0.26, 0.4, 0.5, orange, 1.5); langue(0.26, 0.38, 0.45, orange, 1.9); langue(0, 0.6, 0.76, orange, 1.2);
  langue(0, 0.38, 0.5, jaune, 1.4); langue(0, 0.18, 0.26, pale, 1.6);
  for (let k = 0; k < 3; k++) {
    const a = (t * 0.6 + k * 7 + n * 3) % 20; if (a > 12) continue;
    x.fillStyle = a < 6 ? jaune : BRAISE; x.beginPath(); x.arc(f.x + Math.sin(a * 0.8 + k * 2 + n) * (f.l * 0.4 + a * f.l * 0.05), f.y - f.h - (a * f.h) / 14, Math.max(0.8, f.l * 0.05), 0, TAU); x.fill();
  }
}
/** Une fumée : des bouffées pâles qui montent, s'élargissent et se perdent. */
function fumee(x, f, t, n, g, rvb) {
  const vie = 30;
  for (let k = 0; k < 5; k++) {
    const age = (t * 0.22 + (k * vie) / 5 + n * 3.7) % vie, q = age / vie, px = f.x + (Math.sin(age * 0.3 + n + k) * 10 + q * q * 150) * g, py = f.y - age * 15 * g, r = (18 + q * 64) * g;
    const d = x.createRadialGradient(px, py, 0, px, py, r); d.addColorStop(0, `rgba(${rvb},${0.34 * (1 - q)})`); d.addColorStop(1, `rgba(${rvb},0)`);
    x.fillStyle = d; x.fillRect(px - r, py - r, r * 2, r * 2);
  }
}
/** Ce que la saison met dans l'air : la neige, les feuilles, les pétales, les lucioles des nuits d'été. */
function saison(x, sorte, t, l, h, nuit) {
  const r = alea(11), n = sorte === 'ete' ? (nuit ? 14 : 0) : sorte === 'printemps' ? 14 : 46;
  for (let i = 0; i < n; i++) {
    const x0 = r() * l, y0 = r() * h, v = 0.5 + r(), d = r() * TAU;
    if (sorte === 'ete') { const k = 0.5 + 0.5 * Math.sin(t * 0.7 * v + d); x.fillStyle = `rgba(220,240,130,${0.75 * k})`; x.beginPath(); x.arc(x0 + Math.sin(t * 0.2 * v + d) * 26, h * 0.45 + y0 * 0.5 + Math.cos(t * 0.16 * v + d) * 14, 1.5, 0, TAU); x.fill(); continue; }
    const chute = sorte === 'hiver' ? 18 : 11, py = (y0 + t * chute * v) % (h + 20) - 10, px = (x0 + Math.sin(t * 0.5 * v + d) * 22 - t * 5 * v) % l;
    x.fillStyle = sorte === 'hiver' ? 'rgba(226,232,238,0.8)' : sorte === 'automne' ? `rgba(${i % 2 ? '176,104,44' : '142,70,40'},0.85)` : 'rgba(222,168,176,0.7)';
    x.beginPath();
    if (sorte === 'hiver') x.arc((px + l) % l, py, 1 + v * 0.7, 0, TAU); else x.ellipse((px + l) % l, py, 2.6, 1.3, t * v + d, 0, TAU);
    x.fill();
  }
}

/**
 * Prépare une scène pour l'écran, à g points par centimètre. Rend { l, h, eclairer(ctx, heure), vie(ctx, t, heure) } :
 * eclairer pose la scène à l'heure dite sur une toile de l × h ; vie peint ce qui bouge sur une toile de même
 * taille posée par-dessus (t en secondes).
 */
export function preparerVille(scene, skins, g) {
  const sc = peindreScene(scene, skins, g), { l, h } = sc;
  // ce qui brille, à part, pour le reposer par-dessus la nuit
  const vif = toile(l, h); { const x = vif.getContext('2d'); x.drawImage(sc.toile, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(sc.masque, 0, 0); }
  const vie = (x, t, heure) => {
    const a = HEURES[heure];
    x.clearRect(0, 0, l, h);
    for (let i = 0; i < 4; i++) { // la brume dérive lentement d'un bord à l'autre
      const bx = (((i * 0.37 + t * 0.0012 * (1 + i * 0.4)) % 1.5) - 0.25) * l, by = (0.34 + i * 0.16) * h, rx = l * 0.2, d = x.createRadialGradient(0, 0, 0, 0, 0, 1);
      d.addColorStop(0, `rgba(${a.brume},${a.voile * 0.55})`); d.addColorStop(1, `rgba(${a.brume},0)`);
      x.save(); x.translate(bx, by); x.scale(rx, rx * 0.16); x.fillStyle = d; x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.fill(); x.restore();
    }
    sc.fumees.forEach((f, n) => fumee(x, f, t, n, g, a.fumee));
    sc.flammes.forEach((f, n) => { if (f.h > 90 * g) fumee(x, { x: f.x, y: f.y - f.h * 0.8 }, t, n + 9, g, a.fumee); });
    x.globalCompositeOperation = 'lighter';
    sc.flammes.forEach((f, n) => {
      const k = (0.1 + 0.05 * Math.sin(t * 0.9 + n * 2.1) + 0.03 * Math.sin(t * 2.3 + n)) * a.feux, r = f.h * 3.4, y = f.y - f.h * 0.4, d = x.createRadialGradient(f.x, y, 0, f.x, y, r);
      d.addColorStop(0, `rgba(255,170,80,${k})`); d.addColorStop(1, 'rgba(255,150,70,0)'); x.fillStyle = d; x.fillRect(f.x - r, y - r, r * 2, r * 2);
    });
    x.globalCompositeOperation = 'source-over';
    sc.flammes.forEach((f, n) => flamme(x, f, t, n));
    saison(x, scene.terrain.saison, t, l, h, heure === 'nuit');
  };
  const eclairer = (ctx, heure) => {
    const a = HEURES[heure], carte = toile(l, h), x = carte.getContext('2d'), couleur = toile(l, h), cx = couleur.getContext('2d');
    x.fillStyle = a.ombre; x.fillRect(0, 0, l, h); x.globalCompositeOperation = 'lighter';
    // chaque feu : une nappe de lumière chaude, un peu écrasée, qui s'éteint doucement
    const nappe = (c, f, rvb, k) => {
      const d = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      d.addColorStop(0, `rgba(${rvb},${k})`); d.addColorStop(0.45, `rgba(${rvb},${k * 0.72})`); d.addColorStop(0.78, `rgba(${rvb},${k * 0.3})`); d.addColorStop(1, `rgba(${rvb},0)`);
      c.fillStyle = d; c.save(); c.translate(0, f.y * 0.18); c.scale(1, 0.82); c.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); c.restore();
    };
    for (const f of sc.lumieres) { const k = Math.min(1, f.f * a.feux); nappe(x, f, '255,208,150', k); nappe(cx, f, '0,0,0', Math.min(1, k * 1.3)); }
    // la scène éteinte, puis sa couleur là où la lumière porte
    cx.globalCompositeOperation = 'source-in'; cx.drawImage(sc.toile, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.filter = `saturate(${a.eteint})`; ctx.drawImage(sc.toile, 0, 0); ctx.filter = 'none';
    ctx.drawImage(couleur, 0, 0);
    ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(carte, 0, 0);
    // la brume, puis l'ombre des bords
    ctx.globalCompositeOperation = 'source-over';
    const r = alea(41);
    for (let i = 0; i < 9; i++) {
      const bx = r() * l, by = (i < 5 ? 0.16 + r() * 0.2 : 0.82 + r() * 0.2) * h, rx = (0.2 + r() * 0.24) * l, d = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      d.addColorStop(0, `rgba(${a.brume},${a.voile})`); d.addColorStop(1, `rgba(${a.brume},0)`);
      ctx.save(); ctx.translate(bx, by); ctx.scale(rx, rx * 0.2); ctx.fillStyle = d; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore();
    }
    const d = ctx.createRadialGradient(l / 2, h * 0.56, h * 0.34, l / 2, h * 0.56, l * 0.66); d.addColorStop(0, 'rgba(4,4,10,0)'); d.addColorStop(1, `rgba(4,4,10,${a.bord})`); ctx.fillStyle = d; ctx.fillRect(0, 0, l, h);
    // les flammes et les braises, et leur halo
    ctx.drawImage(vif, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const f of sc.lumieres) { const rr = f.r * 0.2, k = 0.4 * f.f * a.feux, dd = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rr); dd.addColorStop(0, `rgba(255,180,90,${k})`); dd.addColorStop(1, 'rgba(255,150,70,0)'); ctx.fillStyle = dd; ctx.fillRect(f.x - rr, f.y - rr, rr * 2, rr * 2); }
    ctx.globalCompositeOperation = 'source-over';
  };
  return { l, h, eclairer, vie };
}

/** Peint une chose seule sur toute la toile `cv`, pour la fiche d'un bâtiment : `objet` et `o` viennent de batisseDe (batisses.js). */
export function peindreVignette(cv, objet, o) {
  const [x0, y0, x1, y1] = objet.boite(o), g = Math.min((cv.width - 12) / (x1 - x0), (cv.height - 12) / (y1 - y0 + 20));
  const v = vignette(g, [x0, y0, x1, y1], (S) => objet.dessin(S, o), false, false);
  const vif = objet.vif ? vignette(g, [x0, y0, x1, y1], (x) => objet.vif(x, o, { flammes: true }), true) : null;
  const ctx = cv.getContext('2d'), X = Math.round((cv.width - (x1 + x0) * g) / 2), Y = Math.round(cv.height - 6 - Math.max(y1, 20) * g);
  ombre(ctx, X + ((x1 + x0) / 2) * g, Y, ((x1 - x0) / 2.6) * g, 20 * g);
  poser(ctx, v, X, Y, false);
  if (vif) poser(ctx, vif, X, Y, false);
}
