// Les bâtisses du jeu, à l'encre : une par bâtiment de data/batiments.tsv, sous le même identifiant. Au niveau 1,
// du bois, du torchis et du chaume ; au niveau 2, plus grand, en pierre ou sous la tuile. Chaque bâtisse reçoit
// ses options { n : son niveau, etat : « chantier » ou « abime » } et donne, comme un objet (objets.js), sa
// boîte, son dessin, ses lumières et ses flammes. Une bâtisse abîmée est éteinte et noircie. Mesures en
// centimètres, origine au milieu du pied de la façade. Aucune règle : seulement du dessin.

import { trace, ruban, ell, alea } from '../encre.js';
import { VITRE, BRAISE, FEU, NOIR, CORDE, GRILLE, rect, ligne, arche, flammes, braise, flammeDe } from './outils.js';
import { TR, batisse, SORTES, joints, lits, porte, torchere, oculus, fuite, vers } from './logis.js';
import { OBJETS, corbeau } from './objets.js';
import { ENCEINTE } from './enceinte.js';

/** a au niveau 1, b au niveau 2. */
const niv = (o, a, b) => ((o.n ?? 1) >= 2 ? b : a);
/** Une bâtisse abîmée n'a plus de lumière. */
const etat = (o) => ({ eteinte: o.etat === 'abime' });
const OS = '#cfc4a6';

// ---------------------------------------------------------------- ce qui se pose autour d'une bâtisse

/** Un auvent : une toile qui part du mur et descend vers deux poteaux plantés devant. */
function auvent(S, x0, x1, h, matiere = 'toile') {
  S.ombrer(rect(x0, -h + 10, x1 - x0, h - 10), 0.28);
  S.forme(trace([[x0, -h - 44], [x1, -h - 44], [x1 + 12, -h + 16], [x0 - 12, -h + 16]]), matiere, { trait: 1.8, decal: 8 });
  for (const x of [x0 - 6, x1 + 6]) S.forme(ruban([[x, 36], [x, -h + 12]], [5, 5]), 'boisSombre', { trait: 1.4, decal: 2.4 });
}
/** Un chaudron pendu à son trépied. */
function marmite(S, x) {
  for (const dx of [-52, 52, 8]) S.forme(ruban([[x + dx, 30 - Math.abs(dx) * 0.2], [x, -170]], [3.4, 2.6]), 'boisSombre', { decal: 1.6, trait: 1 });
  S.trait(ligne([x, -168], [x, -96]), 1.6, GRILLE);
  S.forme(trace([[x - 40, -96], [x + 40, -96], [x + 34, -52, 1], [x, -36, 1], [x - 34, -52, 1]]), 'fer', { decal: 6, metal: true, trait: 1.4 });
  S.forme(ell(x, -96, 40, 9), 'pierreSombre', { decal: 2, trait: 1 });
}
/** Un four à pain : sa voûte de pierre, sa gueule, sa souche. */
function four(S, x) {
  S.forme(rect(x + 30, -196, 36, 80), 'pierreSombre', { trait: 1.4, decal: 5 });
  S.forme(trace([[x - 96, 0], [x - 96, -64, 1], [x - 60, -138, 1], [x + 60, -138, 1], [x + 96, -64, 1], [x + 96, 0]]), 'pierre', { trait: 1.8, decal: 12 });
  S.forme(arche(x - 8, 0, 84, 84), 'pierreSombre', { trait: 1.4, decal: 3 }); S.noir(arche(x - 8, 0, 64, 70));
  S.pli(ligne([x - 80, -40], [x - 56, -42]), 1.1); S.pli(ligne([x + 40, -30], [x + 84, -34]), 1.1); S.pli(ligne([x - 40, -110], [x + 30, -112]), 1.1);
}
/** Une meule de foin. */
function meule(S, x, r = 120) {
  S.forme(trace([[x - r, 0], [x - r * 0.9, -r * 0.9, 1], [x, -r * 1.7, 1], [x + r * 0.9, -r * 0.9, 1], [x + r, 0]]), 'chaume', { trait: 1.8, decal: 12 });
  for (const k of [0.35, 0.7, 1.05]) S.pli(ligne([x - r * (1 - k * 0.32), -r * k], [x, -r * k - 14, 1], [x + r * (1 - k * 0.32), -r * k]), 1.1);
  S.forme(ruban([[x, -r * 1.6], [x, -r * 1.95]], [3, 2.4]), 'bois', { decal: 1.4, trait: 1 });
}
/** Une clôture de perches. */
function cloture(S, x0, x1, y = 0) {
  for (let x = x0; x <= x1; x += 70) S.forme(ruban([[x, y + 4], [x, y - 84]], [4.4, 4]), 'bois', { decal: 2, trait: 1.1 });
  for (const h of [-34, -66]) S.forme(ruban([[x0 - 8, y + h], [x1 + 8, y + h + 3]], [3.4, 3.4]), 'boisSombre', { decal: 1.6, trait: 1 });
}
/** Une bannière pendue à sa traverse. */
function banniere(S, x, y, couleur = 'rouge', l = 60, h = 170) {
  S.forme(ruban([[x - l / 2 - 8, y], [x + l / 2 + 8, y]], [3.6, 3.6]), 'boisSombre', { decal: 1.6, trait: 1 });
  S.forme(trace([[x - l / 2, y + 4], [x + l / 2, y + 4], [x + l / 2, y + h], [x, y + h - 30], [x - l / 2, y + h]]), couleur, { trait: 1.8, decal: 8 });
}
/** Un drapeau au bout de sa hampe, plantée en biais dans une façade. */
function drapeau(S, x, y, couleur) {
  S.forme(ruban([[x, y], [x - 46, y - 150]], [3.2, 2.6]), 'bois', { decal: 1.4, trait: 1 });
  S.forme(trace([[x - 44, y - 146], [x + 30, y - 132], [x + 24, y - 66], [x - 6, y - 84, 1], [x - 26, y - 70]]), couleur, { trait: 1.5, decal: 6 });
}
/** Un perron : trois marches devant une porte surélevée de 40 cm. */
function perron(S, x, l) { for (let k = 0; k < 3; k++) S.forme(rect(x - l / 2 - k * 22, -40 + k * 20, l + k * 44, 22), 'dalle', { trait: 1.6, decal: 4 }); }
/** Un clocheton sur un faîte : deux montants, la cloche, un petit toit ou une flèche. */
function clocheton(S, x, y, pierre) {
  for (const s of [-1, 1]) S.forme(ruban([[x + s * 30, y + 24], [x + s * 30, y - 96]], [6, 6]), pierre ? 'pierre' : 'colombage', { decal: 2.4, trait: 1.4 });
  S.forme(ell(x, y - 44, 17, 22), 'fer', { decal: 5, metal: true, trait: 1.2 });
  S.forme(trace([[x - 52, y - 90], [x, y - (pierre ? 216 : 168)], [x + 52, y - 90]]), pierre ? 'ardoise' : 'bardeau', { trait: 2, decal: 8 });
}
/** Des bûches rangées en tas : `large` bûches au sol, `rangs` rangs. */
function bois(S, x, rangs = 3, large = 5) {
  for (let r = 0; r < rangs; r++) for (let c = 0; c < large - r; c++) { const px = x + c * 28 + r * 14, py = -14 - r * 24; S.forme(ell(px, py, 14, 14), r % 2 ? 'bois' : 'sac', { trait: 1.2, decal: 3 }); S.pli(ell(px, py, 6, 6), 0.9); }
}
/** Des blocs de pierre taillée, empilés. */
function blocs(S, x, n = 4) {
  const h = alea(n + 3);
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / 2), px = x + (i % 2) * 110 + r * 34 + h() * 8, py = -r * 56;
    S.forme(trace([[px, py], [px, py - 54], [px + 26, py - 70], [px + 104, py - 70], [px + 104, py - 16], [px + 78, py]]), 'pierre', { trait: 1.6, decal: 7 });
    S.pli(ligne([px, py - 54], [px + 78, py - 54], [px + 78, py]), 1.2); S.pli(ligne([px + 78, py - 54], [px + 104, py - 70]), 1.2);
  }
}
/** Une cuve de bois, pleine. */
function cuve(S, x, r = 62, liquide = 'cuir') {
  S.forme(trace([[x - r, -70], [x - r * 0.9, 0], [x + r * 0.9, 0], [x + r, -70]]), 'bois', { trait: 1.5, decal: 8 });
  for (const k of [0.25, 0.7]) S.pli(ligne([x - r * 0.96, -70 * k], [x, -70 * k + 8, 1], [x + r * 0.96, -70 * k]), 2);
  S.forme(ell(x, -70, r, r * 0.3), 'boisSombre', { trait: 1.3, decal: 2 }); S.forme(ell(x, -70, r - 9, r * 0.3 - 4), liquide, { trait: 0.8, decal: 2, eclat: 0 });
}
/** Une peau tendue sur son cadre. */
function cadreDePeau(S, x, couleur = 'cuir') {
  for (const s of [-1, 1]) S.forme(ruban([[x + s * 62, 6], [x + s * 50, -190]], [4.4, 3.6]), 'boisSombre', { decal: 2, trait: 1.1 });
  S.forme(ruban([[x - 56, -180], [x + 56, -180]], [3.6, 3.6]), 'bois', { decal: 1.6, trait: 1 });
  S.forme(trace([[x - 40, -168], [x - 12, -160, 1], [x + 40, -170], [x + 46, -100, 1], [x + 34, -30], [x - 6, -44, 1], [x - 38, -28], [x - 46, -100, 1]]), couleur, { trait: 1.4, decal: 7 });
}
/** Des bottes de simples pendues à une poutre, de x0 à x1, sauf devant la porte (sauf). */
function bottes(S, x0, x1, y, sauf = null) {
  const couleurs = ['mousse', 'sapin', 'ocre'];
  for (let x = x0, i = 0; x <= x1; x += 34, i++) {
    if (sauf != null && Math.abs(x - sauf) < 62) continue;
    S.trait(ligne([x, y], [x, y + 14]), 1.2, CORDE);
    S.forme(trace([[x - 9, y + 14], [x + 9, y + 14], [x + 13, y + 60, 1], [x, y + 72], [x - 13, y + 60, 1]]), couleurs[i % 3], { trait: 1, decal: 4 });
  }
}
/** Un échafaudage devant une façade, de x0 à x1, haut de h : des perches, deux planchers, une échelle. */
function echafaudage(S, x0, x1, h) {
  const o = { trait: 1.2, decal: 2 }, pas = (x1 - x0) / 3;
  for (let i = 0; i < 3; i++) S.forme(ruban([[x0 + i * pas, 40 - h * 0.45], [x0 + (i + 1) * pas, 40]], [2.6, 2.6]), 'boisSombre', o);
  for (let i = 0; i <= 3; i++) S.forme(ruban([[x0 + i * pas, 44], [x0 + i * pas, 30 - h]], [4.4, 3.6]), 'bois', o);
  for (const k of [0.45, 0.85]) S.forme(rect(x0 - 14, 36 - h * k, x1 - x0 + 28, 10), 'planche', o);
  const e = x0 + pas * 0.5;
  for (const dx of [0, 34]) S.forme(ruban([[e + dx - 40, 50], [e + dx, 40 - h * 0.45]], [3, 3]), 'bois', o);
  for (let k = 0.12; k < 1; k += 0.16) S.pli(ligne([e - 40 + 40 * k, 50 - (h * 0.45 + 10) * k], [e - 6 + 40 * k, 50 - (h * 0.45 + 10) * k]), 2);
}
/** Les dégâts : la suie, le toit crevé, une poutre tombée. b : la boîte de la bâtisse. */
function degats(S, [x0, y0, x1]) {
  const h = alea(Math.round(x1 - x0) + 5), l = x1 - x0, H = -y0 - 130;
  for (let i = 0; i < 6; i++) S.ombrer(ell(x0 + l * (0.2 + h() * 0.5), -H * (0.12 + h() * 0.7), 60 + h() * 80, 40 + h() * 70), 0.3);
  const cx = x0 + l * 0.42, cy = -H * 0.78, trou = [];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, r = (i % 2 ? 46 : 92) * (0.8 + h() * 0.4); trou.push([cx + Math.cos(a) * r * 1.2, cy + Math.sin(a) * r * 0.7]); }
  S.noir(trace(trou));
  S.forme(ruban([[cx - 70, cy + 40], [cx + 40, cy - 60]], [6, 5]), 'boisSombre', { trait: 1.3, decal: 2 });
  S.forme(ruban([[x0 + l * 0.2, 30], [x0 + l * 0.34, -H * 0.42]], [7, 6]), 'boisSombre', { trait: 1.4, decal: 2.4 });
  for (const [x, r] of [[x0 + l * 0.22, 26], [x0 + l * 0.3, 18], [x0 + l * 0.14, 16]]) S.forme(ell(x, 30, r, r * 0.6), 'pierreSombre', { trait: 1.1, decal: 4 });
}

// ---------------------------------------------------------------- les bâtisses

const BATIES = {
  // ------------------------------------------------------------ les Fermes
  cantine: batisse((o) => ({ pignon: false, l: niv(o, 500, 580), hm: niv(o, 250, 270), hr: niv(o, 210, 230), p: 320, graine: 21, toit: niv(o, 'chaume', 'tuile'), ...etat(o),
    porte: { x: 150, l: 104 }, fenetres: [[-30, -136, 62, 78], ...niv(o, [], [[-170, -136, 62, 78]])] }), {
    boite: (b) => [b[0] - 330, b[1], b[2], 70],
    apres(S, m) {
      const g = -m.l / 2;
      auvent(S, g - 290, g - 30, 250); marmite(S, g - 160);
      S.forme(rect(g + 40, -52, 190, 12), 'planche', { trait: 1.4, decal: 3 }); for (const x of [g + 50, g + 212]) S.forme(rect(x, -40, 10, 40), 'boisSombre', { trait: 1, decal: 2 });
    },
    vif(ctx, m, { flammes: fixes }) { const x = -m.l / 2 - 160; ctx.fillStyle = BRAISE; ctx.fillRect(x - 30, -10, 60, 8); if (fixes) flammes(ctx, x, -8, 26, 44); },
    feux: (m) => [{ x: -m.l / 2 - 160, y: -40, r: 520, f: 0.9, g: 1 }],
    flammes: (m) => [{ x: -m.l / 2 - 160, y: -8, l: 26, h: 44 }],
  }),
  puits: {
    boite: () => [-130, -290, 240, 40], ombre: () => [100, 18],
    dessin(S, o = {}) {
      OBJETS.puits.dessin(S);
      if (niv(o, false, true)) { S.forme(trace([[100, 22], [96, -28], [216, -28], [212, 22]]), 'pierre', { trait: 1.5, decal: 7 }); S.forme(rect(104, -30, 104, 9), 'eau', { trait: 0.8, decal: 2, eclat: 0 }); }
    },
  },
  boulangerie: batisse((o) => ({ ...SORTES.chaumiere, l: niv(o, 380, 440), hm: niv(o, 240, 262), toit: niv(o, 'chaume', 'tuile'), graine: 22, cheminee: 0.3, ...etat(o),
    porte: { x: -80 }, fenetres: [[70, -128, 70, 76]] }), {
    boite: (b) => [b[0], b[1], b[2] + 60, 60],
    apres(S, m) {
      four(S, m.l / 2 + 150);
      S.forme(rect(28, -86, 100, 10), 'planche', { trait: 1.2, decal: 2.4 });
      for (const x of [48, 80, 108]) S.forme(ell(x, -96, 15, 10), 'ocre', { trait: 1, decal: 3 });
    },
    vif(ctx, m) { const x = m.l / 2 + 142; ctx.fillStyle = BRAISE; ctx.fill(arche(x, -2, 56, 60)); ctx.fillStyle = FEU[2]; ctx.fill(arche(x, -2, 34, 34)); },
    feux: (m) => [{ x: m.l / 2 + 142, y: -30, r: 420, f: 0.85, g: 1 }],
  }),
  'cabane-de-chasseur': batisse((o) => ({ l: niv(o, 300, 360), hm: niv(o, 200, 220), hr: 180, p: 260, mur: 'planche', pans: false, toit: 'bardeau', graine: 23, cheminee: niv(o, null, 0.6), ...etat(o),
    porte: { x: niv(o, 0, -70), l: 88, h: 176 }, fenetres: niv(o, [], [[80, -120, 50, 60]]) }), {
    boite: (b, m) => [b[0], b[1] - 40, b[2] + (m.n > 1 ? 190 : 40), 50],
    apres(S, m) {
      const y = -m.H - m.hr * 0.42;
      // les bois d'un cerf au pignon
      for (const s of [-1, 1]) { S.trait(ligne([0, y], [s * 30, y - 30, 1], [s * 44, y - 70]), 4.2, OS); S.trait(ligne([s * 26, y - 28], [s * 52, y - 34]), 3.4, OS); S.trait(ligne([s * 38, y - 52], [s * 62, y - 64]), 3, OS); }
      S.forme(ell(0, y + 6, 12, 15), 'os', { trait: 1, decal: 3 });
      cadreDePeau(S, m.l / 2 + 150); if (m.n > 1) cadreDePeau(S, m.l / 2 + 300, 'sac');
    },
  }),
  ferme: batisse((o) => ({ ...SORTES.longere, l: niv(o, 520, 600), hm: niv(o, 232, 250), toit: niv(o, 'chaume', 'bardeau'), graine: 24, ...etat(o),
    porte: { x: -130, l: niv(o, 96, 150), double: niv(o, false, true) }, fenetres: [[20, -128], [160, -128]] }), {
    boite: (b) => [b[0] - 360, b[1], b[2], 70],
    apres(S, m) { const g = -m.l / 2; if (m.n > 1) meule(S, g - 290, 80); meule(S, g - 150, niv(m, 100, 120)); cloture(S, g - 330, g - 20, 40); },
  }),

  // ------------------------------------------------------------ les Chantiers
  bucheron: {
    boite: () => [-360, -400, 520, 70], ombre: () => [330, 34, 40],
    dessin(S, o = {}) {
      const L = niv(o, 230, 290), v = fuite(260), H = 290;
      for (const x of [-L, L]) S.forme(ruban([[x + v[0], v[1]], [x + v[0], -H + 40 + v[1]]], [7, 7]), 'boisSombre', { trait: 1.4, decal: 2.4, loin: 0.3 });
      S.ombrer(trace([[-L, 0], [L, 0], [L + v[0], v[1]], [-L + v[0], v[1]]]), 0.34);
      bois(S, -L + 44, 4, niv(o, 12, 16));
      for (const x of [-L, L]) S.forme(ruban([[x, 0], [x, -H]], [8, 8]), 'boisSombre', { trait: 1.5, decal: 2.6 });
      const G = [-L - 34, -H + 6], E = [L + 34, -H + 6], F = [L + 34 + v[0], -H + 30 + v[1]], C = [-L - 34 + v[0], -H + 30 + v[1]];
      S.forme(trace([G, E, F, C]), 'bardeau', { trait: TR, decal: 14 }); lits(S, C, F, G, E, 3);
      // le chevalet et sa bille, le billot et la hache
      const x = L + 150;
      for (const s of [-1, 1]) { S.forme(ruban([[x + s * 60 - 26, 44], [x + s * 60 + 18, -70]], [4.4, 4]), 'bois', { decal: 2, trait: 1.1 }); S.forme(ruban([[x + s * 60 + 26, 44], [x + s * 60 - 18, -70]], [4.4, 4]), 'boisSombre', { decal: 2, trait: 1.1 }); }
      S.forme(ruban([[x - 110, -58], [x + 116, -62]], [17, 16]), 'bois', { decal: 5, trait: 1.4 }); S.forme(ell(x - 114, -58, 8, 16), 'sac', { decal: 2, trait: 1 });
      S.dans(-L - 80, 40, 0, () => OBJETS.billot.dessin(S));
      S.trait(ligne([-L + 26, -H + 4], [-L + 26, -H + 40]), 1.6, GRILLE); S.forme(rect(-L + 16, -H + 40, 20, 26), 'fer', { trait: 1, decal: 2, metal: true });
    },
    vif(ctx, o = {}) { if (o.etat === 'abime') return; const L = niv(o, 230, 290); ctx.fillStyle = VITRE[1]; ctx.fillRect(-L + 19, -246, 14, 20); },
    feux: (o = {}) => (o.etat === 'abime' ? [] : [{ x: -niv(o, 230, 290) + 26, y: -220, r: 420, f: 0.7, g: 1 }]),
  },
  carriere: {
    boite: () => [-430, -500, 430, 60], ombre: () => [340, 30],
    dessin(S, o = {}) {
      const h = alea(17);
      // le front de taille : des bancs de roche en gradins, une entaille
      S.forme(trace([[-400, 0], [-400, -150], [-330, -230, 1], [-250, -330], [-120, -360, 1], [0, -300], [110, -330, 1], [220, -250], [300, -150, 1], [400, -60], [400, 0]]), 'roche', { trait: TR, decal: 22, loin: 0.18 });
      for (const [a, b] of [[[-390, -150], [-140, -170]], [[-250, -250], [60, -240]], [[-60, -110], [330, -100]], [[-330, -70], [-90, -64]]]) S.pli(ligne(a, b), 1.6);
      for (let i = 0; i < 9; i++) { const x = -340 + h() * 600, y = -40 - h() * 230; S.pli(ligne([x, y], [x + 6, y + 40 + h() * 30]), 1.1); }
      S.noir(trace([[-40, 0], [-40, -90], [0, -120, 1], [60, -96], [60, 0]]));
      S.dans(0, 30, 0, () => blocs(S, -380, niv(o, 4, 6)));
      // la chèvre : deux montants, un palan, un bloc pendu
      const X = 230, H = niv(o, 380, 460);
      S.forme(ruban([[X - 120, 40], [X, -H]], [7, 5]), 'boisSombre', { trait: 1.5, decal: 2.6 }); S.forme(ruban([[X + 120, 40], [X, -H]], [7, 5]), 'bois', { trait: 1.5, decal: 2.6 });
      S.forme(ruban([[X - 78, -110], [X + 78, -110]], [5, 5]), 'boisSombre', { trait: 1.3, decal: 2 });
      S.trait(ligne([X, -H + 10], [X, -160]), 2, CORDE); S.forme(rect(X - 46, -160, 92, 64), 'pierre', { trait: 1.6, decal: 7 }); S.trait(ligne([X - 46, -128], [X + 46, -128]), 1.6, CORDE);
      S.forme(ell(X, -H + 6, 13, 13), 'fer', { trait: 1.1, decal: 3, metal: true });
      // le brasero des carriers
      for (const s of [-1, 1]) S.forme(ruban([[-150 + s * 26, 44], [-150 + s * 10, -34]], [3, 3]), 'fer', { trait: 1, decal: 1.6, metal: true });
      S.forme(trace([[-178, -70], [-122, -70], [-132, -30], [-168, -30]]), 'fer', { trait: 1.3, decal: 4, metal: true });
    },
    vif(ctx, o = {}, { flammes: fixes } = {}) { if (o.etat === 'abime') return; ctx.fillStyle = BRAISE; ctx.fillRect(-172, -76, 44, 8); if (fixes) flammes(ctx, -150, -72, 20, 50); },
    feux: (o = {}) => (o.etat === 'abime' ? [] : [{ x: -150, y: -70, r: 460, f: 0.8, g: 2 }]),
    flammes: (o = {}) => (o.etat === 'abime' ? [] : [{ x: -150, y: -72, l: 20, h: 50 }]),
  },

  // ------------------------------------------------------------ le Marché
  marche: {
    boite: (o = {}) => (niv(o, false, true) ? [-410, -540, 620, 60] : [-470, -300, 470, 40]), ombre: () => [400, 30],
    dessin(S, o = {}) {
      if (!niv(o, false, true)) { for (const [x, c] of [[-290, 'rouge'], [0, 'ocre'], [290, 'bleu']]) S.dans(x, 0, 0, () => OBJETS.etal.dessin(S, { couleur: c })); return; }
      // la halle du marché : un grand toit sur ses poteaux, les étals dessous
      const L = 330, v = fuite(300), H = 290;
      for (const x of [-L, 0, L]) S.forme(ruban([[x + v[0], v[1]], [x + v[0], -H + v[1]]], [8, 8]), 'boisSombre', { trait: 1.4, decal: 2.6, loin: 0.3 });
      S.ombrer(trace([[-L, 0], [L, 0], [L + v[0], v[1]], [-L + v[0], v[1]]]), 0.34);
      for (const [x, c] of [[-210, 'rouge'], [10, 'ocre'], [230, 'bleu']]) S.dans(x, -20, 0, () => OBJETS.etal.dessin(S, { couleur: c }), 0.7);
      for (const x of [-L, 0, L]) S.forme(ruban([[x, 0], [x, -H]], [9, 9]), 'boisSombre', { trait: 1.5, decal: 2.6 });
      const C = [-L - 30 + v[0] / 2, -H - 220 + v[1] / 2], F = [L + 30 + v[0] / 2, -H - 220 + v[1] / 2], G = [-L - 40, -H + 10], E = [L + 40, -H + 10];
      S.forme(trace([E, F, [L + 40 + v[0], -H + 10 + v[1]]]), 'planche', { trait: TR, decal: 10, loin: 0.3 });
      S.forme(trace([G, E, F, C]), 'tuile', { trait: TR, decal: 18 }); lits(S, C, F, G, E, 5);
    },
    vif(ctx, o = {}) { const k = niv(o, false, true); for (const x of k ? [-210, 10, 230] : [-290, 0, 290]) { ctx.save(); ctx.translate(x, k ? -20 : 0); if (k) ctx.scale(0.7, 0.7); OBJETS.etal.vif(ctx); ctx.restore(); } },
    feux: (o = {}) => (niv(o, false, true) ? [-210, 10, 230] : [-290, 0, 290]).map((x, i) => ({ x: x + 50, y: -150, r: 300, f: 0.55, g: i })),
  },

  // ------------------------------------------------------------ le Sanctuaire
  herboriste: batisse((o) => ({ l: niv(o, 300, 360), hm: niv(o, 210, 230), hr: 210, p: 250, toit: niv(o, 'chaume', 'bardeau'), graine: 25, cheminee: 0.5, ...etat(o),
    porte: { x: niv(o, -60, -84), l: 86, h: 180, arc: true }, fenetres: [[niv(o, 66, 78), -118, 56, 64]] }), {
    boite: (b) => [b[0] - 160, b[1], b[2], 60],
    apres(S, m) {
      bottes(S, -m.l / 2 + 26, m.l / 2 - 26, -m.H + 2, m.porte.x);
      // le jardin de simples : des pots de terre
      const g = -m.l / 2;
      for (const [x, r, c] of [[g - 40, 20, 'mousse'], [g - 92, 26, 'sapin'], [g - 132, 18, 'herbeClaire']]) { S.forme(trace([[x - r * 0.7, 30], [x - r * 0.9, -4], [x + r * 0.9, -4], [x + r * 0.7, 30]]), 'tuile', { trait: 1.1, decal: 3 }); S.forme(ell(x, -4 - r * 0.7, r, r * 0.8), c, { trait: 1, decal: 5 }); }
    },
  }),
  chapelle: batisse((o) => {
    const pierre = niv(o, false, true);
    return { l: 330, hm: 320, hr: 300, p: 440, cheminee: null, graine: 8, pierre, ...etat(o), porte: pierre ? null : { x: 0, l: 104, h: 214, arc: true }, ...(pierre ? { mur: 'pierre', toit: 'ardoise', pans: false } : { toit: 'bardeau' }) };
  }, {
    boite: (b, m) => [b[0], m.pierre ? -996 : b[1] - 60, b[2], b[3]],
    apres(S, m) {
      if (!m.pierre) {
        const y = -m.H - m.hr;
        S.forme(ell(0, -m.H - 70, 34, 34), 'colombage', { trait: 1.4, decal: 3 }); S.noir(ell(0, -m.H - 70, 25, 25));
        for (const s of [-1, 1]) S.forme(ruban([[s * 24, y + 30], [s * 24, y - 66]], [5, 5]), 'colombage', { decal: 2, trait: 1.3 });
        S.forme(ell(0, y - 26, 13, 17), 'fer', { decal: 4, metal: true, trait: 1.2 });
        S.forme(trace([[-44, y - 60], [0, y - 112], [44, y - 60]]), 'bardeau', { decal: 6, trait: 2 });
        return;
      }
      // le clocher-porche, devant la nef
      const h = alea(4), hc = 700;
      S.forme(rect(-92, -hc, 184, hc), 'pierre', { trait: TR, decal: 20 });
      joints(S, -84, -hc + 160, 84, -240, 22, h);
      S.pli(ligne([-92, -hc + 150], [92, -hc + 150]), 2); S.pli(ligne([-92, -290], [92, -290]), 2);
      for (const x of [-38, 38]) S.noir(arche(x, -hc + 136, 44, 100));
      S.forme(ell(0, -360, 30, 30), 'pierreSombre', { trait: 1.4, decal: 3 }); S.noir(ell(0, -360, 22, 22));
      porte(S, { x: 0, l: 104, h: 214, arc: true, pierre: true });
      S.forme(trace([[-108, -hc + 6], [0, -990], [108, -hc + 6]]), 'ardoise', { trait: TR, decal: 18 }); S.pli(ligne([0, -980], [-2, -hc + 4]), 1.4);
    },
    vif(ctx, m) { oculus(ctx, 0, m.pierre ? -360 : -m.H - 70, m.pierre ? 22 : 25); },
    feux: (m) => [{ x: 0, y: (m.pierre ? -360 : -m.H - 70) + 40, r: 380, f: 0.45, g: 2 }],
  }),

  // ------------------------------------------------------------ les Artisans
  forge: batisse((o) => ({ l: niv(o, 420, 480), hm: niv(o, 250, 270), hr: 190, p: 320, mur: 'pierre', pans: false, toit: niv(o, 'bardeau', 'tuile'), cheminee: 0.62, graine: 6, ...etat(o) }), {
    boite: (b) => [-290, b[1] - 40, b[2], 80],
    apres(S) {
      S.noir(trace([[-160, 0], [-160, -150], [-110, -204, 1], [70, -204, 1], [120, -150], [120, 0]]));
      S.forme(rect(-30, -92, 130, 92), 'pierreSombre', { trait: 1.6, decal: 8, loin: 0.2 });
      S.forme(trace([[-44, -200], [-20, -150], [90, -150], [112, -200]]), 'fer', { trait: 1.4, decal: 5, loin: 0.3 });
      // l'enclume sur son billot, la masse
      S.forme(trace([[-246, 44], [-242, 4], [-196, 4], [-192, 44]]), 'tronc', { decal: 5, trait: 1.6 });
      S.forme(trace([[-266, 4], [-258, -14], [-214, -14], [-214, -26], [-170, -26], [-176, -10], [-196, -8], [-196, 4]]), 'fer', { decal: 4, metal: true, trait: 1.4 });
      S.forme(ruban([[-150, 40], [-128, -70]], [3.4, 3]), 'bois', { decal: 1.6 }); S.forme(rect(-142, -86, 30, 18), 'fer', { decal: 3, metal: true });
    },
    vif(ctx, m, { flammes: fixes }) { ctx.fillStyle = BRAISE; ctx.fillRect(-18, -100, 106, 10); ctx.fillStyle = FEU[1]; ctx.fillRect(0, -104, 70, 5); if (fixes) flammes(ctx, 36, -98, 26, 56); },
    feux: () => [{ x: 30, y: -100, r: 560, f: 0.95, g: 1 }],
    flammes: () => [{ x: 36, y: -98, l: 26, h: 56 }],
  }),
  tannerie: batisse((o) => ({ pignon: false, l: niv(o, 440, 520), hm: 232, hr: 196, p: 300, mur: 'planche', pans: false, toit: niv(o, 'chaume', 'bardeau'), graine: 27, ...etat(o),
    porte: { x: 120, l: 110, double: true }, fenetres: [[-80, -130, 56, 64]] }), {
    boite: (b, m) => [b[0] - (m.n > 1 ? 470 : 330), b[1], b[2], 70],
    apres(S, m) {
      const g = -m.l / 2;
      cadreDePeau(S, g - 100); cuve(S, g - 250, 62, 'ocre');
      if (m.n > 1) { cuve(S, g - 390, 56, 'cuir'); S.dans(0, 36, 0, () => cadreDePeau(S, g - 180, 'sac')); }
      // des peaux à sécher sur une perche, sous l'avant-toit
      S.forme(ruban([[g + 30, -m.H + 26], [g + 190, -m.H + 26]], [3, 3]), 'boisSombre', { decal: 1.4, trait: 1 });
      for (const [x, c] of [[g + 62, 'cuir'], [g + 112, 'sac'], [g + 158, 'cuir']]) S.forme(trace([[x - 20, -m.H + 28], [x + 20, -m.H + 28], [x + 16, -m.H + 104, 1], [x, -m.H + 92], [x - 16, -m.H + 106, 1]]), c, { trait: 1.1, decal: 5 });
    },
  }),

  // ------------------------------------------------------------ le quartier militaire
  caserne: batisse((o) => ({ pignon: false, l: niv(o, 600, 660), hm: niv(o, 250, 262), etage: niv(o, 0, 214), hr: 208, p: 330, graine: 28, ...etat(o),
    ...niv(o, { mur: 'planche', pans: false, toit: 'bardeau' }, { mur: 'pierre', pans: false, toit: 'ardoise' }),
    porte: { x: 0, l: 150, h: 214, double: true, arc: niv(o, false, true), pierre: niv(o, false, true) },
    fenetres: [[-200, -136, 46, 78], [200, -136, 46, 78], ...niv(o, [], [[-200, -366, 46, 70], [0, -366, 46, 70], [200, -366, 46, 70]])] }), {
    boite: (b) => [b[0] - 250, b[1] - 20, b[2], 70],
    apres(S, m) {
      const g = -m.l / 2;
      for (const s of [-1, 1]) banniere(S, s * 112, -m.hm + 6, 'rouge', 46, 128);
      for (const s of [-1, 1]) torchere(S, s * 96, -150);
      // le râtelier d'armes et le mannequin de paille
      S.dans(g - 60, 30, 0, () => OBJETS.ratelier.dessin(S), 0.9);
      const x = g - 190;
      S.forme(ruban([[x, 36], [x, -168]], [5, 4.4]), 'bois', { decal: 2, trait: 1.2 }); S.forme(ruban([[x - 54, -128], [x + 54, -128]], [4, 4]), 'bois', { decal: 1.6, trait: 1 });
      S.forme(trace([[x - 30, -150], [x + 30, -150], [x + 34, -56, 1], [x - 34, -56, 1]]), 'sac', { trait: 1.4, decal: 7 }); S.forme(ell(x, -178, 20, 22), 'sac', { trait: 1.3, decal: 5 });
      S.pli(ligne([x - 30, -104], [x + 30, -104]), 1.6); S.pli(ligne([x - 16, -178], [x + 16, -178]), 1.2);
    },
    vif(ctx, m, { flammes: fixes }) { for (const s of [-1, 1]) braise(ctx, s * 96, -150, fixes); },
    feux: () => [{ x: 0, y: -140, r: 460, f: 0.8, g: 0 }],
    flammes: () => [flammeDe(-96, -150), flammeDe(96, -150)],
  }),

  // ------------------------------------------------------------ le Conseil
  'hotel-de-ville': batisse((o) => ({ l: niv(o, 440, 500), hm: 270, etage: niv(o, 230, 250), hr: 250, p: 360, graine: 29, ...etat(o),
    ...niv(o, { toit: 'bardeau' }, { mur: 'pierre', pans: false, toit: 'ardoise' }),
    porte: { x: 0, y: -40, l: 124, h: 216, arc: true, double: true, pierre: niv(o, false, true) },
    fenetres: [[-150, -180, 56, 80], [150, -180, 56, 80], [-130, -410, 56, 78], [0, -410, 56, 78], [130, -410, 56, 78]] }), {
    boite: (b) => [b[0], b[1] - 130, b[2], 60],
    apres(S, m) {
      perron(S, 0, 170);
      clocheton(S, 0, -m.H - m.hr + 6, m.n > 1);
      for (const s of [-1, 1]) banniere(S, s * 74, -m.hm - 4, s > 0 ? 'bleu' : 'rouge', 40, 110);
    },
  }),
  guilde: batisse((o) => ({ ...SORTES.bourgeoise, l: niv(o, 420, 460), toit: niv(o, 'bardeau', 'tuile'), graine: 30, ...etat(o), ...niv(o, {}, { mur: 'pierre', pans: false }),
    porte: { x: -90, l: 104, h: 206, arc: true }, fenetres: [[70, -140, 76, 84], [-100, -388], [70, -388]] }), {
    boite: (b) => [b[0] - 60, b[1], b[2] + 200, 60],
    apres(S, m) {
      // l'enseigne à la balance, pendue à sa potence
      const x = -m.l / 2 - 6, y = -m.hm - 40;
      S.forme(ruban([[x + 20, y], [x - 74, y]], [4, 4]), 'fer', { decal: 1.6, trait: 1, metal: true });
      S.forme(rect(x - 70, y + 12, 60, 64), 'planche', { trait: 1.5, decal: 5 });
      S.trait(ligne([x - 58, y + 34], [x - 22, y + 34]), 2.2, '#c9a04a'); S.trait(ligne([x - 40, y + 24], [x - 40, y + 62]), 2.2, '#c9a04a');
      for (const dx of [-56, -24]) S.trait(ligne([x + dx - 7, y + 48], [x + dx, y + 54, 1], [x + dx + 7, y + 48]), 2, '#c9a04a');
      // les ballots, les caisses, les tonneaux du négoce
      const d = m.l / 2 + 40;
      S.dans(d + 40, 30, 0, () => OBJETS.tonneaux.dessin(S));
      S.forme(rect(d + 120, -70, 86, 70), 'planche', { trait: 1.5, decal: 7 }); S.pli(ligne([d + 120, -36], [d + 206, -36]), 1.2);
      S.forme(trace([[d + 112, 34], [d + 108, -8, 1], [d + 150, -24, 1], [d + 194, -8, 1], [d + 190, 34]]), 'sac', { trait: 1.4, decal: 7 });
    },
  }),
  ambassade: batisse((o) => ({ pignon: false, l: niv(o, 500, 560), hm: 270, etage: 236, hr: 214, p: 330, mur: 'pierre', pans: false, toit: niv(o, 'tuile', 'ardoise'), graine: 31, ...etat(o),
    porte: { x: 0, y: -40, l: 120, h: 214, arc: true, pierre: true, double: true },
    fenetres: [[-170, -184, 56, 84], [170, -184, 56, 84], [-170, -416, 56, 80], [0, -416, 56, 80], [170, -416, 56, 80]] }), {
    boite: (b) => [b[0] - 60, b[1] - 60, b[2] + 40, 60],
    apres(S, m) {
      perron(S, 0, 160);
      // les couleurs des puissances voisines, à la façade
      const couleurs = m.n > 1 ? ['bleu', 'ocre', 'sapin', 'rouge'] : ['bleu', 'ocre'];
      couleurs.forEach((c, i) => drapeau(S, (i - (couleurs.length - 1) / 2) * 150, -m.hm - 10, c));
      for (const s of [-1, 1]) torchere(S, s * 100, -190);
    },
    vif(ctx, m, { flammes: fixes }) { for (const s of [-1, 1]) braise(ctx, s * 100, -190, fixes); },
    feux: () => [{ x: 0, y: -170, r: 420, f: 0.7, g: 2 }],
    flammes: () => [flammeDe(-100, -190), flammeDe(100, -190)],
  }),

  // ------------------------------------------------------------ les Remparts (le reste est dans enceinte.js)
  'relais-des-eclaireurs': batisse((o) => ({ l: niv(o, 300, 340), hm: 220, etage: niv(o, 0, 200), hr: 190, p: 260, mur: 'planche', pans: false, toit: 'bardeau', graine: 32, cheminee: null, ...etat(o),
    porte: { x: -60, l: 88, h: 178 }, fenetres: [[70, -124, 46, 58]] }), {
    boite: (b) => [b[0] - 60, b[1] - 330, b[2] + 230, 60],
    apres(S, m) {
      // le mât de signaux, sa hune et son fanion ; la barre où l'on attache les montures
      const x = m.l / 2 + 120, H = m.H + m.hr + 300;
      S.forme(ruban([[x, 36], [x, -H]], [8, 5]), 'boisSombre', { trait: 1.5, decal: 2.6 });
      for (const s of [-1, 1]) S.forme(ruban([[x + s * 90, 30], [x, -H * 0.45]], [3.4, 3]), 'bois', { decal: 1.6, trait: 1 });
      S.forme(trace([[x - 46, -H + 96], [x + 46, -H + 96], [x + 38, -H + 150], [x - 38, -H + 150]]), 'planche', { trait: 1.5, decal: 5 });
      S.forme(trace([[x + 4, -H + 4], [x + 110, -H + 30], [x + 4, -H + 62]]), 'ocre', { trait: 1.5, decal: 6 });
      for (let k = 1; k < 7; k++) S.pli(ligne([x - 13, -H * 0.45 * (k / 7) - 20], [x + 13, -H * 0.45 * (k / 7) - 20]), 1.6);
      const b = -m.l / 2 - 30;
      for (const dx of [0, 150]) S.forme(ruban([[b - dx, 36], [b - dx, -96]], [4.6, 4]), 'bois', { decal: 2, trait: 1.1 });
      S.forme(ruban([[b - 164, -88], [b + 14, -88]], [4, 4]), 'boisSombre', { decal: 1.6, trait: 1 });
      corbeau(S, x - 4, -H - 2, 0.9);
    },
  }),

  // ------------------------------------------------------------ les logis des habitants, la taverne
  maison: batisse((o) => ({ ...SORTES[o.sorte ?? 'chaumiere'], ...etat(o) })),
  taverne: batisse((o) => ({ pignon: false, l: 560, hm: 270, hr: 232, p: 340, graine: 9, toit: niv(o, 'chaume', 'tuile'), etage: niv(o, 0, 236), porte: { x: -160, l: 104 },
    fenetres: [[10, -138, 66, 80], [170, -138, 66, 80], ...niv(o, [], [[-180, -398], [-10, -398], [160, -398]])] }), {
    apres(S) {
      S.forme(rect(-204, -268, 88, 44), 'planche', { trait: 1.6, decal: 4 });
      S.noir(trace([[-176, -258], [-152, -258], [-154, -234], [-174, -234]])); S.trait(ligne([-152, -254], [-140, -248, 1], [-152, -240]), 2.4);
      S.forme(rect(-30, -46, 250, 12), 'planche', { trait: 1.4, decal: 3 }); for (const x of [-20, 200]) S.forme(rect(x, -34, 10, 34), 'boisSombre', { trait: 1, decal: 2 });
    },
  }),
};

// ---------------------------------------------------------------- la maison de la garnison, selon l'étape

/** La halle de planches du village : la grande porte, la bannière au corbeau. */
const halle = batisse({ l: 640, hm: 300, hr: 300, p: 560, mur: 'planche', toit: 'bardeau', poteaux: [-0.28, 0.28], graine: 5, porte: { x: 0, l: 210, h: 248, double: true }, fenetres: [[-226, -150, 60, 92], [226, -150, 60, 92]] }, {
  apres(S, m) {
    const y = -m.H - 30;
    S.forme(ruban([[-78, y - 190], [78, y - 190]], [5, 5]), 'boisSombre', { decal: 2, trait: 1.2 });
    S.forme(trace([[-58, y - 186], [58, y - 186], [60, y - 50], [30, y - 22], [0, y - 48], [-30, y - 22], [-60, y - 50]]), m.couleur ?? 'rouge', { decal: 10, trait: 1.8 });
    for (const s of [-1, 1]) S.forme(ruban([[-s * 16, -m.H - m.hr + 26], [s * 40, -m.H - m.hr - 64]], [7, 5]), 'colombage', { decal: 2.4, trait: 1.4 });
  },
  feux: () => [{ x: 0, y: -120, r: 460, f: 0.5, g: 3 }],
});
/** Le donjon de la ville : la tour carrée, sa tourelle d'angle, la grande porte sur son perron. */
const donjon = {
  boite: () => [-360, -996, 640, 70], ombre: () => [520, 46, 150, -6],
  dessin(S, opt = {}) {
    const h = alea(9), l = 520, H = 720, v = fuite(400), o = (decal, loin = 0) => ({ trait: TR, decal, loin });
    S.forme(trace([[l / 2, 0], [l / 2 + v[0], v[1]], [l / 2 + v[0], -H + v[1]], [l / 2, -H]]), 'pierre', o(16, 0.36));
    for (let i = 0; i < 4; i++) { const a = vers([l / 2, -H], v, (i + 0.12) / 4), b = vers([l / 2, -H], v, (i + 0.64) / 4); S.forme(trace([a, b, [b[0], b[1] - 50], [a[0], a[1] - 50]]), 'pierre', o(5, 0.36)); }
    S.forme(rect(-l / 2, -H, l, H), 'pierre', o(18));
    for (let i = 0; i < 5; i++) S.forme(rect(-l / 2 + 10 + i * 104, -H - 50, 64, 56), 'pierre', o(5));
    joints(S, -150, -H + 90, l / 2 - 12, -330, 30, h); joints(S, -150, -290, l / 2 - 60, -60, 22, h);
    S.pli(ligne([-l / 2, -H + 76], [l / 2, -H + 76]), 2.2); S.pli(ligne([-l / 2, -310], [l / 2, -310]), 2.2);
    S.forme(trace([[l / 2 - 44, 0], [l / 2 - 44, -230], [l / 2, -230], [l / 2 + 28, 0]]), 'pierreSombre', o(8));
    // la tourelle d'angle, coiffée d'ardoise
    S.forme(rect(-l / 2 - 64, -H - 104, 156, H + 104), 'pierre', o(26));
    joints(S, -l / 2 - 56, -H - 84, -l / 2 + 84, -20, 24, h);
    S.forme(trace([[-l / 2 - 78, -H - 98], [-l / 2 + 14, -990], [-l / 2 + 106, -H - 98]]), 'ardoise', o(18));
    S.noir(rect(-l / 2 + 6, -600, 16, 70));
    // les fenêtres, la bannière, la grande porte sur son perron
    for (const x of [-60, 150]) { S.forme(arche(x, -398, 76, 124), 'pierreSombre', { trait: 1.4, decal: 3 }); S.noir(arche(x, -404, 56, 104)); S.noir(rect(x - 7, -640, 14, 64)); }
    S.forme(ruban([[-6, -584], [96, -584]], [4, 4]), 'boisSombre', { decal: 2, trait: 1 });
    S.forme(trace([[0, -580], [90, -580], [90, -350], [45, -386], [0, -350]]), opt.couleur ?? 'rouge', { trait: 1.8, decal: 10 });
    porte(S, { x: 45, y: -40, l: 150, h: 256, arc: true, pierre: true, double: true });
    perron(S, 45, 200);
    for (const s of [-1, 1]) torchere(S, 45 + s * 112, -212);
  },
  vif(ctx, o, { flammes: fixes }) {
    ctx.fillStyle = VITRE[0]; for (const x of [-60, 150]) { ctx.fill(arche(x, -404, 56, 104)); ctx.fillRect(x - 7, -640, 14, 64); } ctx.fillRect(-254, -600, 16, 70);
    ctx.fillStyle = VITRE[1]; for (const x of [-60, 150]) ctx.fillRect(x - 16, -470, 32, 56);
    ctx.fillStyle = NOIR; for (const x of [-60, 150]) { ctx.fillRect(x - 2, -500, 4, 96); ctx.fillRect(x - 28, -452, 56, 4); }
    for (const s of [-1, 1]) braise(ctx, 45 + s * 112, -212, fixes);
  },
  feux: () => [{ x: 45, y: -200, r: 520, f: 0.9, g: 0 }, { x: -60, y: -380, r: 300, f: 0.4, g: 2 }, { x: 150, y: -380, r: 300, f: 0.4, g: 1 }],
  flammes: [flammeDe(-67, -212), flammeDe(157, -212)],
};
/** La tente du commandement, au camp : la grande tente, son fanion, sa lampe. */
const CHEF = { fanion: true, allumee: true };
const tenteDuChef = {
  boite: () => OBJETS.tente.boite(CHEF), ombre: () => OBJETS.tente.ombre(CHEF),
  dessin: (S) => OBJETS.tente.dessin(S, CHEF), vif: (ctx) => OBJETS.tente.vif(ctx, CHEF), feux: () => OBJETS.tente.feux(CHEF),
};
/** La maison de la garnison : la tente du commandement, la halle, puis le donjon. */
export const QUARTIERS_GENERAUX = [tenteDuChef, halle, donjon];

// ---------------------------------------------------------------- les états d'une parcelle

/** L'emprise au sol d'une bâtisse : de quoi tracer sa parcelle, son chantier. */
function emprise(objet, o) {
  const [x0, y0, x1] = objet.boite(o);
  return { x0: Math.max(x0, -560) + 30, x1: Math.min(x1, 560) - 30, h: Math.min(-y0 - 130, 620) };
}
/** Une parcelle en friche : quatre piquets, une corde, des herbes. pret : les matériaux sont là, on peut bâtir. */
function parcelle(objet, pret) {
  const o = { n: 1 };
  return {
    boite: () => { const e = emprise(objet, o); return [e.x0 - 30, -200, e.x1 + 110, 60]; },
    ombre: () => null,
    dessin(S) {
      const e = emprise(objet, o), v = fuite(150), h = alea(Math.round(e.x1 - e.x0)), coins = [[e.x0, 30], [e.x1, 30], [e.x1 + v[0], 30 + v[1]], [e.x0 + v[0], 30 + v[1]]];
      S.forme(trace(coins), pret ? 'terreClaire' : 'terre', { trait: 0, ombre: 0, eclat: 0 });
      S.trait(trace(coins), 1.6, CORDE);
      for (let i = 0; i < 9; i++) { const x = e.x0 + 20 + h() * (e.x1 - e.x0 + v[0] - 40), y = 24 - h() * 30; S.forme(trace([[x - 5, y], [x - 8, y - 14], [x - 2, y - 5], [x, y - 20], [x + 2, y - 5], [x + 8, y - 13], [x + 5, y]]), i % 2 ? 'herbeClaire' : 'mousse', { trait: 0, ombre: 0, eclat: 0 }); }
      for (const [x, y] of coins) { S.forme(ruban([[x, y + 6], [x, y - 46]], [3.6, 3]), 'bois', { decal: 1.6, trait: 1 }); }
      if (!pret) return;
      // de quoi bâtir : des poutres, des pierres, un panneau
      const x = (e.x0 + e.x1) / 2;
      for (let k = 0; k < 3; k++) S.forme(ruban([[x - 130, 16 - k * 12], [x + 60, 10 - k * 12]], [6, 6]), k % 2 ? 'bois' : 'sac', { decal: 2.4, trait: 1.2 });
      S.dans(x + 100, 24, 0, () => blocs(S, 0, 3), 0.5);
      S.forme(ruban([[e.x0 + 36, 30], [e.x0 + 36, -110]], [4, 3.6]), 'boisSombre', { decal: 1.6, trait: 1.1 });
      S.forme(rect(e.x0 + 4, -150, 64, 50), 'planche', { trait: 1.5, decal: 5 });
    },
  };
}
/** Un chantier : les fondations, une ossature de poteaux, un échafaudage, une chèvre. */
function chantier(objet) {
  const o = { n: 1 };
  return {
    boite: () => { const e = emprise(objet, o); return [e.x0 - 60, -e.h - 60, e.x1 + 180, 70]; },
    ombre: () => { const e = emprise(objet, o); return [(e.x1 - e.x0) * 0.5, 26]; },
    dessin(S) {
      const e = emprise(objet, o), v = fuite(220), H = e.h * 0.62, n = Math.max(3, Math.round((e.x1 - e.x0) / 150));
      S.forme(trace([[e.x0, 30], [e.x1, 30], [e.x1 + v[0], 30 + v[1]], [e.x0 + v[0], 30 + v[1]]]), 'terreClaire', { trait: 0, ombre: 0, eclat: 0 });
      for (let i = 0; i <= n; i++) { const x = e.x0 + ((e.x1 - e.x0) * i) / n + v[0]; S.forme(ruban([[x, 20 + v[1]], [x, -H + v[1]]], [6, 6]), 'boisSombre', { trait: 1.3, decal: 2.4, loin: 0.3 }); }
      S.forme(ruban([[e.x0 + v[0], -H + v[1]], [e.x1 + v[0], -H + v[1]]], [6, 6]), 'boisSombre', { trait: 1.3, decal: 2.4, loin: 0.3 });
      S.forme(rect(e.x0 - 8, -34, e.x1 - e.x0 + 16, 64), 'pierreSombre', { trait: 1.6, decal: 8 });
      for (let i = 0; i <= n; i++) { const x = e.x0 + ((e.x1 - e.x0) * i) / n; S.forme(ruban([[x, -30], [x, -H]], [7, 7]), 'bois', { trait: 1.4, decal: 2.6 }); }
      S.forme(ruban([[e.x0 - 10, -H], [e.x1 + 10, -H]], [7, 7]), 'bois', { trait: 1.4, decal: 2.6 });
      for (let i = 0; i < n; i += 2) { const a = e.x0 + ((e.x1 - e.x0) * i) / n, b = e.x0 + ((e.x1 - e.x0) * (i + 1)) / n; S.forme(ruban([[a, -40], [b, -H + 6]], [4, 4]), 'boisSombre', { trait: 1.1, decal: 2 }); }
      S.forme(ruban([[e.x0 - 14, -H], [(e.x0 + e.x1) / 2, -H - e.h * 0.3], [e.x1 + 14, -H]], [5, 5, 5]), 'bois', { trait: 1.3, decal: 2.4 });
      echafaudage(S, e.x1 - (e.x1 - e.x0) * 0.42, e.x1 + 20, H * 0.9);
      S.dans(e.x1 + 90, 30, 0, () => bois(S, 0, 2, 3));
    },
  };
}
/** Une bâtisse abîmée : la même, éteinte, noircie, le toit crevé. */
function abimee(objet, o) {
  const p = { ...o, etat: 'abime' };
  return { ...objet, boite: () => objet.boite(p), ombre: () => objet.ombre?.(p), dessin(S) { objet.dessin(S, p); degats(S, objet.boite(p)); }, vif: undefined, feux: () => [], flammes: () => [], fumees: () => [] };
}

/** L'enceinte tient lieu de bâtisse pour la palissade, les murailles et la tour de guet. */
const DESSINS = { ...BATIES, 'tour-de-guet': ENCEINTE.tourDeGuet };

/** Vrai si ce bâtiment du jeu a son dessin (les autres sont montrés par un logis). */
export const aSonDessin = (id) => Boolean(DESSINS[id]);

/**
 * La bâtisse d'un bâtiment du jeu dans un état donné : « ferme » (une friche), « possible » (une parcelle prête),
 * « chantier », « debout », « niveau2 » ou « endommage ». Rend un objet à peindre (boite, dessin, feux...) et les
 * options à lui passer.
 */
export function batisseDe(id, classe = 'debout', niveau = 1) {
  const objet = DESSINS[id] ?? DESSINS.maison, o = { n: classe === 'niveau2' ? 2 : Math.max(1, niveau) };
  if (classe === 'ferme' || classe === 'possible') return { objet: parcelle(objet, classe === 'possible'), o: {} };
  if (classe === 'chantier') return { objet: chantier(objet), o: {} };
  if (classe === 'endommage') return { objet: abimee(objet, o), o: {} };
  return { objet, o };
}
/** Un logis d'habitants, ou la taverne : le décor qui remplit la ville. */
export const LOGIS = { maison: BATIES.maison, taverne: BATIES.taverne };
