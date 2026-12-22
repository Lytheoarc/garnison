// L'enceinte de la ville, toujours au fond de la vue : des piquets et une corde au camp, la palissade et sa
// porte, puis la muraille, ses tours et son châtelet. Une enceinte se pose par tronçons (aucune forme à plus de
// 999 cm de son origine). Aucune règle : seulement du dessin.

import { trace, ruban, alea } from '../encre.js';
import { VITRE, GRILLE, rect, ligne, arche, braise, flammeDe } from './outils.js';
import { TR, joints, torchere } from './logis.js';

export const ENCEINTE = {
  palissade: {
    brut: true, boite: ({ l = 840 } = {}) => [-l / 2 - 6, -310, l / 2 + 6, 16], ombre: () => null,
    dessin(S, { l = 840 } = {}) {
      const h = alea(l);
      for (let x = -l / 2 + 18, i = 0; x < l / 2; x += 36, i++) { const hh = 248 + h() * 34; S.forme(trace([[x - 18, 0], [x - 18, -hh + 28], [x, -hh], [x + 18, -hh + 28], [x + 18, 0]]), i % 3 ? 'bois' : 'boisSombre', { trait: 1.8, decal: 5, loin: 0.2 }); }
      for (const y of [-70, -190]) S.forme(ruban([[-l / 2, y], [l / 2, y]], [7, 7]), 'boisSombre', { trait: 1.4, decal: 2.4, loin: 0.2 });
      S.ombrer(rect(-l / 2, -60, l, 60), 0.22);
    },
  },
  porteBois: {
    boite: () => [-240, -420, 240, 24], ombre: () => null,
    dessin(S) {
      const o = { trait: 2, decal: 6, loin: 0.14 };
      S.forme(rect(-160, -300, 320, 300), 'sousBois', { trait: 0, ombre: 0, eclat: 0 }); S.ombrer(rect(-160, -300, 320, 300), 0.55);
      for (const s of [-1, 1]) { S.forme(trace([[s * 150, 0], [s * 150, -272], [s * 216, -250], [s * 216, 14]]), 'bois', o); S.pli(ligne([s * 150, -90], [s * 216, -76]), 2); S.pli(ligne([s * 150, -200], [s * 216, -184]), 2); }
      for (const s of [-1, 1]) S.forme(trace([[s * 160 - 26, 0], [s * 160 - 26, -350], [s * 160, -376], [s * 160 + 26, -350], [s * 160 + 26, 0]]), 'boisSombre', o);
      S.forme(ruban([[-196, -318], [196, -318]], [13, 13]), 'bois', o);
      for (const s of [-1, 1]) torchere(S, s * 160, -262);
    },
    vif(ctx, o, { flammes }) { for (const s of [-1, 1]) braise(ctx, s * 160, -262, flammes); },
    feux: () => [{ x: -160, y: -250, r: 330, f: 0.8, g: 0 }, { x: 160, y: -250, r: 330, f: 0.8, g: 3 }],
    flammes: [flammeDe(-160, -262), flammeDe(160, -262)],
  },
  muraille: {
    brut: true, boite: ({ l = 880 } = {}) => [-l / 2 - 4, -470, l / 2 + 4, 20], ombre: () => null,
    dessin(S, { l = 880 } = {}) {
      const h = alea(l + 2), H = 400, o = { trait: TR, decal: 14, loin: 0.22 };
      for (let x = -l / 2 + 10; x < l / 2 - 50; x += 110) S.forme(rect(x, -H - 48, 62, 54), 'pierre', { ...o, decal: 5 });
      S.forme(rect(-l / 2, -H, l, H), 'pierre', o);
      joints(S, -l / 2 + 8, -H + 70, l / 2 - 8, -100, Math.round(l / 14), h);
      S.pli(ligne([-l / 2, -H + 56], [l / 2, -H + 56]), 2);
      for (let x = -l / 2 + 150; x < l / 2 - 60; x += 300) S.noir(rect(x, -H + 110, 12, 62));
      S.ombrer(rect(-l / 2, -90, l, 90), 0.25);
    },
  },
  tour: {
    boite: () => [-150, -620, 150, 24], ombre: () => [150, 26],
    dessin(S) {
      const h = alea(31), H = 540, o = { trait: TR, decal: 30, loin: 0.12 };
      S.forme(rect(-112, -H, 224, H), 'pierre', o);
      joints(S, -100, -H + 40, 100, -30, 26, h);
      for (const x of [-124, -62, 0, 62]) S.forme(rect(x, -H - 78, 44, 50), 'pierre', { ...o, decal: 5 });
      S.forme(trace([[-128, -H + 6], [-128, -H - 40], [128, -H - 40], [128, -H + 6], [112, -H + 30], [-112, -H + 30]]), 'pierre', { ...o, decal: 12 });
      S.noir(rect(-8, -H + 130, 16, 70));
    },
    vif(ctx) { ctx.fillStyle = VITRE[0]; ctx.fillRect(-8, -410, 16, 70); },
    feux: () => [{ x: 0, y: -350, r: 260, f: 0.4, g: 3 }],
  },
  chatelet: {
    boite: () => [-340, -620, 340, 30], ombre: () => [300, 30],
    dessin(S) {
      const h = alea(12), o = { trait: TR, decal: 16, loin: 0.14 };
      S.forme(rect(-200, -470, 400, 470), 'pierre', o);
      for (let x = -190; x < 150; x += 100) S.forme(rect(x, -518, 60, 54), 'pierre', { ...o, decal: 5 });
      joints(S, -160, -450, 160, -310, 16, h);
      S.noir(arche(0, 0, 200, 280));
      for (let x = -80; x <= 80; x += 32) S.trait(ligne([x, -8], [x, -196 - (80 - Math.abs(x)) * 0.6]), 3, GRILLE);
      for (const y of [-70, -140]) S.trait(ligne([-96, y], [96, y]), 3, GRILLE);
      for (const s of [-1, 1]) {
        S.forme(rect(s * 250 - 80, -560, 160, 560), 'pierre', { ...o, decal: 24 });
        for (const x of [-76, -16, 44]) S.forme(rect(s * 250 + x, -608, 34, 52), 'pierre', { ...o, decal: 4 });
        joints(S, s * 250 - 70, -540, s * 250 + 70, -30, 18, h);
        S.noir(rect(s * 250 - 7, -430, 14, 66));
        S.forme(trace([[s * 132 - 34, -450], [s * 132 + 34, -450], [s * 132 + 34, -306], [s * 132, -334], [s * 132 - 34, -306]]), 'rouge', { trait: 1.8, decal: 8 });
        torchere(S, s * 118, -232);
      }
    },
    vif(ctx, o, { flammes }) { for (const s of [-1, 1]) { braise(ctx, s * 118, -232, flammes); ctx.fillStyle = VITRE[0]; ctx.fillRect(s * 250 - 7, -430, 14, 66); } },
    feux: () => [{ x: -118, y: -220, r: 340, f: 0.8, g: 0 }, { x: 118, y: -220, r: 340, f: 0.8, g: 3 }],
    flammes: [flammeDe(-118, -232), flammeDe(118, -232)],
  },
  tourDeGuet: {
    boite: () => [-200, -720, 220, 24], ombre: () => [150, 22],
    dessin(S) {
      const o = { trait: 1.8, decal: 3.4 }, lo = { ...o, loin: 0.3 }, b = (pts, w, m = 'boisSombre', q = o) => S.forme(ruban(pts, pts.map(() => w)), m, q);
      b([[-60, -34], [-30, -440]], 7, 'boisSombre', lo); b([[170, -34], [124, -440]], 7, 'boisSombre', lo);
      b([[-112, -90], [84, -300]], 5, 'bois'); b([[102, -90], [-94, -300]], 5, 'bois');
      b([[-120, 0], [-82, -420]], 8); b([[110, 0], [72, -420]], 8);
      b([[-112, -90], [102, -90]], 5); b([[-93, -300], [83, -300]], 5);
      for (let y = -40; y > -400; y -= 52) S.pli(ligne([-146 + (y / -420) * 50 - 4, y], [-118 + (y / -420) * 50 - 4, y]), 2.4);
      b([[-150, 10], [-100, -420]], 3.4, 'bois'); b([[-122, 10], [-72, -420]], 3.4, 'bois');
      S.forme(trace([[-110, -420], [100, -420], [150, -446], [-60, -446]]), 'planche', o); S.forme(rect(-110, -420, 210, 14), 'planche', o);
      b([[140, -446], [140, -586]], 5, 'boisSombre', lo);
      for (const x of [-104, -4, 96]) b([[x, -420], [x, -488]], 4);
      b([[-108, -488], [100, -488]], 4);
      b([[-100, -488], [-100, -560]], 5); b([[92, -488], [92, -560]], 5);
      S.forme(trace([[112, -548], [166, -578], [18, -668]]), 'chaume', { trait: 2, decal: 8, loin: 0.25 });
      S.forme(trace([[-132, -548], [112, -548], [18, -668]]), 'chaume', { trait: 2, decal: 10 });
      S.pli(ligne([-80, -588], [78, -588]), 1.4); S.pli(ligne([-36, -626], [48, -626]), 1.4);
      torchere(S, 60, -520);
    },
    vif(ctx, o, { flammes }) { braise(ctx, 60, -520, flammes); },
    feux: () => [{ x: 60, y: -500, r: 340, f: 0.8, g: 2 }],
    flammes: [flammeDe(60, -520)],
  },

};
