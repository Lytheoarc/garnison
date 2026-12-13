// La vue dessinée de la ville (direction artistique, étape 12) : le bourg de nuit, en vue cavalière,
// à l'encre et en aplats sourds. L'enceinte au centre (Sanctuaire, Conseil et Artisans au fond ;
// Militaire, place de la garnison et Marché devant ; remparts et porte au premier plan), les Fermes
// à l'ouest, le cimetière, les Chantiers et la tour de la chronique à l'est, le gué au sud.
// Ce module ne connaît aucune règle : src/ui/ville.js lui décrit la ville, il la trace.

import { GLYPHES } from '../render/icones.js';
import { echapper } from './forme.js';
import { CHAMPS, villeHaute, pont, rive, solDeSaison, rueVivante, devantVivant, tropheesAuMur, traceDuSite, etendard } from './ville-vie.js';
import { C, r1, forme, boite, trait, plein, rond, ovale, SANS, FIN, MOYEN, glyphe, lueur, ombre, porte, fenetre, lanterne, tente, feuDeCamp, silhouette, sapin, dessinBatisse, largeurBatisse, hauteurBatisse, chaumiere, quartierGeneral } from './ville-batisses.js';

const LARGEUR = 1280;
const HAUTEUR = 720;

/** Où se pose chaque bâtiment : [x, y du pied, échelle]. Plus on est près, plus c'est grand. */
const PLACES = {
  ferme: [112, 412, 1.25], boulangerie: [240, 410, 1.25], puits: [186, 478, 1.2], cantine: [96, 528, 1.25], 'cabane-de-chasseur': [256, 530, 1.25],
  chapelle: [412, 336, 1.25], herboriste: [478, 340, 1.25],
  guilde: [570, 339, 1.25], 'hotel-de-ville': [636, 334, 1.25], ambassade: [700, 339, 1.25],
  forge: [800, 339, 1.25], tannerie: [892, 334, 1.2],
  caserne: [446, 505, 1.3], marche: [838, 505, 1.3],
  bucheron: [1070, 462, 1.2], carriere: [1208, 462, 1.15],
  'tour-de-guet': [344, 652, 1.1], palissade: [706, 654, 1.1], murailles: [768, 654, 1.1], 'relais-des-eclaireurs': [852, 656, 1.15],
};

/**
 * Les zones : l'étiquette (x, y), le terrain cliquable, et les places de réserve pour un bâtiment
 * qui n'a pas encore la sienne (après la V1).
 */
const ZONES = {
  Fermes: { etiquette: [172, 560], terrain: 'M22 324Q24 310 40 310L288 310Q304 312 306 328L332 570Q332 588 316 588L34 588Q20 586 20 572Z', reserve: [[176, 404, 0.8], [300, 470, 0.8], [36, 470, 0.7]] },
  Sanctuaire: { etiquette: [442, 364], terrain: 'M372 312H515Q523 312 523 320V388Q523 396 515 396H344Q334 396 337 386L360 320Q363 312 372 312Z', reserve: [[516, 318, 0.7]] },
  Conseil: { etiquette: [635, 364], terrain: 'M541 312H730Q738 312 738 320V388Q738 396 730 396H541Q533 396 533 388V320Q533 312 541 312Z', reserve: [[540, 316, 0.7], [732, 316, 0.7]] },
  Artisans: { etiquette: [845, 364], terrain: 'M756 312H928Q937 312 940 320L963 386Q966 396 956 396H756Q748 396 748 388V320Q748 312 756 312Z', reserve: [[850, 316, 0.7], [760, 316, 0.6], [940, 330, 0.6], [900, 392, 0.6]] },
  Militaire: { etiquette: [458, 530], terrain: 'M372 474H538Q546 474 546 482V552Q546 560 538 560H384Q375 560 372 552L351 484Q348 474 358 474Z', reserve: [[536, 470, 0.7], [380, 470, 0.6], [540, 556, 0.6]] },
  Garnison: { etiquette: [640, 530], terrain: 'M564 468H717Q725 468 725 476V552Q725 560 717 560H564Q556 560 556 552V476Q556 468 564 468Z', reserve: [] },
  Marché: { etiquette: [838, 530], terrain: 'M743 474H942Q952 474 949 484L928 552Q925 560 916 560H743Q735 560 735 552V482Q735 474 743 474Z', reserve: [[746, 470, 0.6], [930, 470, 0.6]] },
  Remparts: { etiquette: [500, 634], terrain: 'M368 610H932L966 660H334Z', reserve: [[590, 656, 0.6], [392, 656, 0.6], [920, 656, 0.6]] },
  Cimetière: { etiquette: [1136, 338], terrain: '', reserve: [] },
  Chantiers: { etiquette: [1136, 486], terrain: 'M1012 420Q1012 408 1026 408L1250 408Q1264 408 1264 420L1264 504Q1264 516 1250 516L1026 516Q1012 516 1012 504Z', reserve: [[1136, 440, 0.8]] },
  Chronique: { etiquette: [1190, 598], terrain: 'M1034 544Q1034 532 1048 532L1246 532Q1260 532 1260 544L1260 636Q1260 648 1246 648L1048 648Q1034 648 1034 636Z', reserve: [] },
};
const COLLINE = 'M996 318Q1012 254 1070 218Q1132 182 1202 204Q1256 224 1270 304L1270 318Z';

// Le pourtour de l'enceinte : fond gauche, fond droit, flanc droit, devant droit, devant gauche, flanc gauche.
const A = [400, 246];
const Bd = [900, 246];
const Cd = [985, 400];
const D = [915, 604];
const E = [385, 604];
const F = [315, 400];
const PORTE = 640;

/** Un pan d'enceinte du point p au point q : palissade de pieux, mur crénelé, ou simples piquets et corde. */
function pan(p, q, type, ton) {
  const [x1, y1] = p;
  const [x2, y2] = q;
  const long = Math.hypot(x2 - x1, y2 - y1);
  const en = (i, k) => [x1 + (x2 - x1) * i / k, y1 + (y2 - y1) * i / k];
  if (type === 'rien') {
    const k = Math.max(2, Math.round(long / 44));
    let s = '';
    for (let i = 0; i <= k; i++) {
      const [x, y] = en(i, k);
      if (i < k) {
        const [xn, yn] = en(i + 1, k);
        s += trait(`M${r1(x)} ${r1(y - 9)}Q${r1((x + xn) / 2)} ${r1((y + yn) / 2 - 2)} ${r1(xn)} ${r1(yn - 9)}`, ' stroke="#7d7258" stroke-width="1.3"');
      }
      s += boite(x - 1.8, y - 13, 3.6, 13, C.bois[ton], FIN);
    }
    return s;
  }
  const bois = type === 'bois';
  const h = bois ? 30 : 36;
  const k = Math.max(1, Math.round(long / (bois ? 7 : 14)));
  const haut = [];
  let joints = '';
  for (let i = 0; i < k; i++) {
    const [xa, ya] = en(i, k);
    const [xb, yb] = en(i + 1, k);
    const xm = (xa + xb) / 2;
    const ym = (ya + yb) / 2;
    if (bois) {
      haut.push([xa, ya - h], [xm, ym - h - 5]);
      if (i) joints += `M${r1(xa)} ${r1(ya - 1)}V${r1(ya - h)}`;
    } else {
      haut.push([xa, ya - h - 6], [xm, ym - h - 6], [xm, ym - h], [xb, yb - h]);
      joints += `M${r1(xa + 2)} ${r1(ya - (i % 2 ? 10 : 22))}L${r1(xm)} ${r1(ym - (i % 2 ? 10 : 22))}`;
    }
  }
  haut.push([x2, y2 - h]);
  let s = forme([[x1, y1], ...haut, [x2, y2]], (bois ? C.bois : C.pierre)[ton]);
  s += trait(joints, `${FIN} opacity="0.5"`);
  if (bois) s += trait(`M${r1(x1)} ${r1(y1 - h * 0.62)}L${r1(x2)} ${r1(y2 - h * 0.62)}`, `${MOYEN} opacity="0.7"`);
  return s;
}

/** Une tour d'enceinte : crénelée pour un mur de pierre, un gros poteau pour une palissade. */
function tour([x, y], type, allumee = false) {
  if (type === 'rien') return '';
  if (type === 'bois') return boite(x - 4, y - 40, 8, 40, C.bois[0], MOYEN) + forme([[x - 5, y - 39], [x, y - 47], [x + 5, y - 39]], C.bois[1], MOYEN);
  return boite(x - 13, y - 52, 26, 52, C.pierre[0], SANS) + boite(x - 13, y - 52, 9, 52, C.pierre[1], SANS)
    + plein(`M${x - 13} ${y}V${y - 59}h6v6h4v-6h6v6h4v-6h6V${y}Z`, 'none') + plein(`M${x - 13} ${y - 52}V${y - 59}h6v6h4v-6h6v6h4v-6h6v7`, C.pierre[0])
    + trait(`M${x - 8} ${y - 14}h6M${x + 2} ${y - 24}h7M${x - 7} ${y - 36}h5`, `${FIN} opacity="0.5"`)
    + (allumee ? fenetre(x + 2, y - 36, 4, 9) : boite(x, y - 40, 3.5, 9, C.nuit, FIN));
}

/** La porte de la ville, au milieu du pan de devant. Elle reste basse : la place se lit au-dessus. */
function porteDeVille(type) {
  const y = E[1];
  const x = PORTE;
  if (type === 'rien') {
    const torche = (tx) => trait(`M${tx} ${y}V${y - 28}`, ` stroke="${C.bois[0]}" stroke-width="3.2"`) + lueur(tx, y - 32, 28) + glyphe('flamme', tx, y - 35, 14, C.feu[1]) + glyphe('flamme', tx, y - 33, 8, C.feu[0]);
    return torche(x - 26) + torche(x + 26);
  }
  if (type === 'bois') {
    return forme([[x - 22, y - 2], [x - 36, y + 10], [x - 36, y - 22], [x - 22, y - 34]], C.bois[1], MOYEN) + forme([[x + 22, y - 2], [x + 36, y + 10], [x + 36, y - 22], [x + 22, y - 34]], C.bois[0], MOYEN)
      + boite(x - 30, y - 40, 8, 40, C.bois[1]) + boite(x + 22, y - 40, 8, 40, C.bois[0]) + boite(x - 35, y - 45, 70, 7, C.bois[0])
      + forme([[x - 40, y - 44], [x - 27, y - 53], [x + 27, y - 53], [x + 40, y - 44]], C.chaume[0]) + forme([[x - 40, y - 44], [x - 27, y - 53], [x - 9, y - 53], [x - 13, y - 44]], C.chaume[1], SANS) + forme([[x - 40, y - 44], [x - 27, y - 53], [x + 27, y - 53], [x + 40, y - 44]], 'none')
      + lueur(x - 26, y - 27, 24) + boite(x - 29, y - 31, 6, 7, C.feu[0], MOYEN) + lueur(x + 26, y - 27, 24) + boite(x + 23, y - 31, 6, 7, C.feu[0], MOYEN);
  }
  // Le châtelet : deux tours trapues, une arche, la herse relevée.
  const tourelle = (tx, ton) => boite(tx - 14, y - 46, 28, 46, C.pierre[0], SANS) + boite(tx - 14, y - 46, 10, 46, C.pierre[1], SANS) + plein(`M${tx - 14} ${y}V${y - 53}h6v6h5v-6h6v6h5v-6h6V${y}Z`, 'none') + plein(`M${tx - 14} ${y - 46}V${y - 53}h6v6h5v-6h6v6h5v-6h6v7`, C.pierre[ton]) + fenetre(tx, y - 28, 4, 10) + trait(`M${tx - 9} ${y - 12}h6M${tx + 3} ${y - 18}h7`, `${FIN} opacity="0.5"`);
  return boite(x - 22, y - 42, 44, 42, C.pierre[0]) + trait(`M${x - 22} ${y - 36}h44`, FIN)
    + `<g transform="translate(${x} ${y})">${porte(0, 28, 33, '#3a2f22')}</g>`
    + trait(`M${x - 9} ${y - 32}v8M${x - 4.5} ${y - 33}v9M${x} ${y - 33}v9M${x + 4.5} ${y - 33}v9M${x + 9} ${y - 32}v8M${x - 12} ${y - 27}h24`, MOYEN)
    + tourelle(x - 33, 0) + tourelle(x + 33, 0)
    + lueur(x - 17, y - 20, 16) + boite(x - 19.5, y - 23, 5, 6, C.feu[0], MOYEN) + lueur(x + 17, y - 20, 16) + boite(x + 14.5, y - 23, 5, 6, C.feu[0], MOYEN);
}

/** Une parcelle sans bâtiment : terrain vague, fondations à poser (contour clair), ou chantier. */
function parcelle(l, classe) {
  const g = -l / 2;
  let s = ovale(0, -3, l / 2 + 2, 7, '#2a241b', ' class="sol-parcelle" stroke="#4a3f31" stroke-width="1.4" stroke-dasharray="4 4"');
  if (classe === 'possible') {
    // Les fondations tracées au cordeau, l'outil prêt.
    s += trait(`M${r1(g + 5)} -1v-8M${r1(-g - 5)} -1v-8M${r1(g + 11)} -6v-7M${r1(-g - 11)} -6v-7`, ` stroke="${C.bois[0]}" stroke-width="2.4"`);
    s += forme([[g + 5, -6], [-g - 5, -6], [-g - 11, -11], [g + 11, -11]], 'none', ' class="contour" stroke="#dccfb2" stroke-width="1.6"');
    s += boite(g + 9, -3, 9, 4, C.pierre[0], FIN) + boite(g + 19, -3, 8, 4, C.pierre[1], FIN) + boite(-g - 17, -3, 9, 4, C.pierre[0], FIN);
  } else if (classe === 'chantier') {
    s += echafaudage(l);
  } else {
    // Le terrain vague : herbes folles et cailloux.
    s += trait(`M${r1(g + 8)} -1l-2 -6m2 6l1 -7m-1 7l4 -5M${r1(-g - 12)} -3l-2 -6m2 6l1 -7m-1 7l4 -5M-2 -6l-2 -5m2 5l2 -6`, ' stroke="#3d4a2c" stroke-width="1.4"');
    s += ovale(l / 6, -1, 4, 2.5, '#3d3a35', FIN) + ovale(-l / 4, -5, 3, 2, '#35322e', FIN);
  }
  return s;
}
/** Un échafaudage de perches, pour un bâtiment en chantier. */
const echafaudage = (l) => trait(`M${r1(-l / 2 + 6)} 0V-34M${r1(l / 2 - 6)} 0V-34M0 0V-34M${r1(-l / 2 + 2)} -12H${r1(l / 2 - 2)}M${r1(-l / 2 + 2)} -26H${r1(l / 2 - 2)}M${r1(-l / 2 + 6)} -12L0 -26M${r1(l / 2 - 6)} -12L0 -26`, ' class="contour-chantier" stroke="#b8924a" stroke-width="2.2" stroke-dasharray="6 3"')
  + boite(-l / 2 + 8, -4, 10, 4, C.pierre[0], FIN) + boite(-2, -3, 12, 3, C.platre[0], FIN);
/** Les marques posées sur un bâtiment : parcelle prête, bâtiment abîmé, amélioration à portée. */
const marquePret = () => `<g class="signal">${rond(0, -25, 9.5, C.nuit, ' stroke="#dccfb2" stroke-width="1.6"')}${glyphe('marteau', 0, -25, 11, '#dccfb2')}</g>`;
const marqueDegats = (l) => `<g class="signal-degats">${trait(`M${r1(-l / 4)} -3l5 -9l-4 -5l6 -8M${r1(l / 5)} -2l-3 -8l4 -4`, ' stroke="#0a0807" stroke-width="2.2"')}${rond(l / 2 - 4, -30, 9.5, C.nuit, ' stroke="#c0563f" stroke-width="1.8"')}${glyphe('eclat', l / 2 - 4, -30, 12, '#c0563f')}</g>`;
const marqueMieux = (l) => `<g class="signal mieux">${rond(l / 2 - 2, -34, 7.5, C.nuit, ' stroke="#dccfb2" stroke-width="1.5"')}${glyphe('haut', l / 2 - 2, -34, 9, '#dccfb2')}</g>`;

/**
 * Les halos des feux battent doucement : on les sort du tracé passé au filtre d'encre, pour que le
 * filtre ne soit pas recalculé à chaque battement. Rend [le tracé sans ses halos, les halos].
 */
function separer(svg) {
  const feux = [];
  const art = svg.replace(/<circle class="lueur"[^>]*\/>/g, (m) => { feux.push(m); return ''; });
  return [art, feux.join('')];
}
/** Un tracé posé (translation, échelle) : [son dessin, ses halos sous la même pose]. */
function poser(pose, svg) {
  const [art, feux] = separer(svg);
  return [`<g transform="${pose}">${art}</g>`, feux ? `<g transform="${pose}">${feux}</g>` : ''];
}

/**
 * Un bâtiment posé à sa place, dans son état : debout (niveau 1 ou 2), chantier, parcelle. Rend
 * [son dessin, ce qui se pose par-dessus : halos et marques]. `ancre` : où poser les marques, si
 * ce n'est pas au pied du bâtiment (l'enceinte).
 */
function batiment(b, [x, y, e = 1], contenu = null, ancre = null) {
  const l = largeurBatisse(b.id);
  const pose = ([px, py, pe = 1]) => `translate(${px} ${py})${pe === 1 ? '' : ` scale(${pe})`}`;
  const brut = contenu ?? (b.niveau > 0 ? `<g class="corps">${dessinBatisse(b.id, b.niveau)}</g>${b.classe === 'chantier' ? echafaudage(l) : ''}` : parcelle(l, b.classe));
  const [art, feux] = separer(brut);
  const marque = b.classe === 'endommage' ? marqueDegats(l) : b.ameliorable ? marqueMieux(l) : b.classe === 'possible' && !b.niveau ? marquePret() : '';
  const bulle = `<title>${echapper(b.bulle ?? b.nom)}</title>`;
  // Un bâtiment abîmé n'a plus de lumière.
  const dessus = (b.classe === 'endommage' || !feux ? '' : `<g transform="${pose([x, y, e])}">${feux}</g>`) + (marque ? `<g class="marque" transform="${pose(ancre ?? [x, y, e])}">${bulle}${marque}</g>` : '');
  return [`<g class="batiment ${b.classe}" data-batiment="${echapper(b.id)}" transform="${pose([x, y, e])}">${bulle}${art}</g>`, dessus];
}

/** L'étiquette d'une zone : son nom, puis ses lignes d'état, sur un cartouche sombre. */
function etiquette([x, y], titre, lignes) {
  const l = Math.max(titre.length * 9.4, ...lignes.map((t) => t.length * 6.5)) + 22;
  const h = 23 + lignes.length * 14;
  const g = r1(x - l / 2);
  const cadre = `M${g + 3} ${y - 17}h${r1(l - 6)}q3 0 3 3v${h - 6}q0 3 -3 3h${r1(-l + 6)}q-3 0 -3 -3v${-h + 6}q0 -3 3 -3z`;
  return `<g class="etiquette">${plein(cadre, '#0e0c0a', ' class="cartouche" stroke="#3a2f24" stroke-width="1.2" opacity="0.84"')}
    <text class="nom-zone" x="${x}" y="${y}" text-anchor="middle" fill="#dccfb2" stroke="none" font-size="16">${echapper(titre)}</text>
    ${lignes.map((t, i) => `<text class="sous-zone" x="${x}" y="${y + 15 + i * 14}" text-anchor="middle" fill="#9a8d74" stroke="none" font-size="12">${echapper(t)}</text>`).join('')}</g>`;
}

/** Une icône du jeu cernée d'encre (la croix d'une tombe). */
const glypheCerne = (nom, x, y, t, fill) => `<path d="${GLYPHES[nom]}" transform="translate(${r1(x - t / 2)} ${r1(y - t / 2)}) scale(${(t / 24).toFixed(3)})" fill="${fill}" stroke-width="${r1(1.4 * 24 / t)}"/>`;

const corbeauPose = (x, y, e = 1) => plein(`M${r1(x - 5 * e)} ${r1(y)}q${r1(1 * e)} ${r1(-7 * e)} ${r1(7 * e)} ${r1(-7 * e)}l${r1(4 * e)} ${r1(1.5 * e)}l${r1(-3.5 * e)} ${r1(1.5 * e)}q${r1(0.5 * e)} ${r1(4 * e)} ${r1(-4 * e)} ${r1(4.5 * e)}l${r1(-6 * e)} ${r1(3 * e)}z`, C.encre, SANS);
const corbeauVol = (x, y, e = 1) => plein(`M${r1(x)} ${r1(y)}q${r1(5 * e)} ${r1(-6 * e)} ${r1(10 * e)} ${r1(-1 * e)}q${r1(5 * e)} ${r1(-5 * e)} ${r1(11 * e)} 0q${r1(-6 * e)} ${r1(-2 * e)} ${r1(-10 * e)} ${r1(4 * e)}q${r1(-4 * e)} ${r1(-5 * e)} ${r1(-11 * e)} ${r1(-3 * e)}z`, C.encre, SANS);
const touffe = (x, y, c = '#3d4a2c') => trait(`M${x} ${y}l-3 -7m3 7l1 -9m-1 9l5 -6`, ` stroke="${c}" stroke-width="1.5"`);

/** Le ciel de nuit, la lune, les monts, la terre, la rivière et son gué, la route. */
function paysage(rang) {
  let s = `<rect x="0" y="0" width="${LARGEUR}" height="${HAUTEUR}" fill="url(#ville-ciel)" stroke="none"/>`;
  // Les étoiles, la lune et ses nuages d'encre.
  for (let i = 0; i < 44; i++) s += rond((i * 197 + 61) % LARGEUR, 8 + (i * 83) % 150, i % 5 ? 0.9 : 1.5, C.os, `${SANS} opacity="${i % 3 ? 0.35 : 0.6}"`);
  s += rond(1150, 84, 70, '#d8ccac', `${SANS} opacity="0.06"`) + rond(1150, 84, 52, '#d8ccac', `${SANS} opacity="0.07"`) + rond(1150, 84, 38, '#d6cdb0') + plein('M1150 46a38 38 0 0 0 0 76a45 45 0 0 1 0 -76z', '#aaa188', SANS) + rond(1163, 71, 5, '#bdb497', SANS) + rond(1169, 98, 7, '#bdb497', SANS) + rond(1146, 102, 3.5, '#bdb497', SANS);
  s += plein('M1074 114q8 -16 30 -11q15 -16 38 -3q23 -7 30 9q19 0 21 12h-125q-4 -5 6 -7z', '#1f2a2c') + plein('M896 68q10 -13 28 -7q17 -13 36 0q17 -2 19 10h-89q-2 -3 6 -3z', '#182224') + plein('M172 108q8 -14 28 -9q15 -15 36 -2q21 -7 28 8q15 0 17 10h-115q-4 -4 6 -7z', '#182224') + plein('M556 60q8 -11 24 -6q13 -10 28 0q13 -2 15 7h-71q-2 -1 4 -1z', '#151e20');
  s += corbeauVol(300, 152) + corbeauVol(336, 136, 0.7) + corbeauVol(716, 98, 0.8) + corbeauVol(752, 114, 0.6) + corbeauVol(1006, 152, 0.7) + corbeauVol(470, 124, 0.55);
  // Les monts au loin, puis les collines et leurs sapins.
  s += plein('M0 200L60 152L120 176L210 120L290 170L360 142L450 182L540 134L640 180L730 148L800 178L880 128L960 174L1040 152L1120 180L1200 142L1280 172V224H0Z', '#131a1c', MOYEN);
  s += plein('M0 220Q120 188 260 208T560 200T860 204T1280 194V340H0Z', '#182019');
  for (let i = 0; i < 26; i++) {
    const x = (i * 131 + 20) % LARGEUR;
    if (x > 380 && x < 930) continue;
    s += sapin(x, 212 + (i % 4) * 3, 22 + (i * 7) % 12, ['#1a231d', '#141b17']);
  }
  // La terre, ses herbes et ses cailloux.
  s += `<rect x="0" y="222" width="${LARGEUR}" height="${HAUTEUR - 222}" fill="url(#ville-terre)" stroke="none"/>`;
  s += `<rect x="0" y="186" width="${LARGEUR}" height="110" fill="url(#ville-brume)" stroke="none"/>`;
  for (let i = 0; i < 70; i++) {
    const x = (i * 211 + 37) % LARGEUR;
    const y = 300 + (i * 97) % 350;
    if (i % 3 === 0) s += ovale(x, y, 4 + (i % 4), 2.2, '#34312b', FIN);
    else s += touffe(x, y, i % 2 ? '#34412a' : '#2b3524');
  }
  // La rivière, le gué de pierres plates, les roseaux.
  s += plein(`M0 676Q160 660 380 673T800 674T1280 662V${HAUTEUR}H0Z`, '#16242c') + trait('M40 694h60M180 706h44M300 690h50M470 702h70M760 704h56M900 692h70M1060 706h48M1170 688h64M540 688h30M1000 712h40', ' stroke="#2d4853" stroke-width="2"');
  s += trait('M1096 684h50M1104 694h34M1112 703h16', ' stroke="#b9b08f" stroke-width="2.6" opacity="0.45"');
  for (const [x, y] of [[20, 678], [34, 674], [296, 672], [308, 676], [516, 676], [772, 678], [784, 674], [1020, 670], [1250, 664], [1262, 668]]) s += trait(`M${x} ${y}q-2 -11 -5 -18M${x} ${y}q1 -12 4 -20M${x} ${y}q4 -9 9 -13`, ' stroke="#3d4d31" stroke-width="2"') + ovale(x + 4, y - 20, 1.8, 4.5, '#5a4830', SANS);
  // La route : du gué à la porte, de la porte à la place, de la place au Conseil.
  const sol = rang >= 3 ? '#4d463a' : '#40362a';
  s += plein(`M${PORTE - 34} ${HAUTEUR}L${PORTE - 17} 604L${PORTE - 12} 392H${PORTE + 12}L${PORTE + 17} 604L${PORTE + 34} ${HAUTEUR}Z`, sol, ' stroke-width="1.6" stroke-dasharray="11 8"');
  for (const [x, y, rx] of [[620, 686, 14], [652, 692, 13], [632, 703, 15], [660, 710, 12], [626, 716, 13]]) s += ovale(x, y, rx, 4.8, '#77726a', MOYEN) + ovale(x - 2, y - 1, rx * 0.6, 1.6, '#96917f', SANS);
  if (rang >= 3) for (let y = 566; y < 672; y += 10) s += trait(`M${PORTE - 13} ${y}h8m6 2h9M${PORTE - 6} ${y + 5}h9`, `${FIN} opacity="0.45"`);
  return s;
}

/** Un chariot bâché, pour le camp. */
const chariot = (x, y) => trait(`M${x - 30} ${y - 9}h12`, MOYEN) + plein(`M${x - 18} ${y - 6}v-10q0 -12 17 -12t17 12v10z`, C.toile[0]) + plein(`M${x - 18} ${y - 6}v-10q0 -12 12 -12q-5 4 -5 12v10z`, C.toile[1], SANS) + boite(x - 20, y - 8, 40, 5, C.bois[0], MOYEN) + rond(x - 10, y - 3, 5, C.bois[1], MOYEN) + rond(x + 11, y - 3, 5, C.bois[1], MOYEN) + rond(x - 10, y - 3, 1.4, C.bois[0], SANS) + rond(x + 11, y - 3, 1.4, C.bois[0], SANS);
const caisses = (x, y) => boite(x - 9, y - 9, 9, 9, C.boisVieux[0], MOYEN) + boite(x + 1, y - 8, 8, 8, C.boisVieux[1], MOYEN) + boite(x - 4, y - 16, 8, 7, C.boisVieux[0], MOYEN) + trait(`M${x - 9} ${y - 9}l9 9M${x + 1} ${y - 8}l8 8`, FIN);

/** Derrière les quartiers : des tentes au camp, puis des maisons ; la ville se remplit en montant en rang. */
function faubourg(rang) {
  const xs = [436, 500, 760, 580, 846, 692, 890, 540, 806, 634, 466, 728];
  const combien = [0, 3, 5, 7, 10, 12][Math.min(rang, 5)];
  let s = '';
  if (rang <= 0) s += `<g transform="translate(456 276) scale(0.8)">${tente(0, 0, 40, 30)}${tente(40, 2, 28, 20)}</g><g transform="translate(596 278) scale(0.8)">${tente(0, 0, 36, 26)}</g><g transform="translate(790 276) scale(0.8)">${tente(0, 0, 44, 32)}${tente(46, 2, 30, 22)}</g>${feuDeCamp(700, 282, 22)}${silhouette(686, 280)}${silhouette(716, 284)}${chariot(540, 284)}${caisses(882, 284)}${caisses(422, 444)}${chariot(880, 446)}`;
  xs.slice(0, combien).forEach((x, i) => { s += `<g transform="translate(${x} ${272 + (i % 3) * 4}) scale(0.8)">${chaumiere(i + 1)}</g>`; });
  return s;
}

/** La place de la garnison : la maison de la garnison selon le rang, l'étendard, le feu, ceux qui veillent. Rend [dessin, halos]. */
function place(rang, vivants, couleurs) {
  let s = ovale(640, 498, 82, 20, rang >= 2 ? '#4d463a' : '#40362a', ' stroke-width="1.4" stroke-dasharray="9 6"');
  if (rang >= 2) s += trait('M580 494h14m10 4h16m52 -6h14m12 5h12M596 506h18m48 2h20M614 487h12m34 -2h14', `${FIN} opacity="0.4"`);
  const [qg, feuxQg] = poser('translate(624 492) scale(1.15)', quartierGeneral(rang));
  s += qg + (couleurs ? etendard(574, 492, 0.92, couleurs) : '') + feuDeCamp(694, 496, 40);
  const autour = [[676, 490, true], [712, 492, false], [682, 503, false], [706, 504, true], [720, 499, false], [666, 499, false], [694, 508, false], [658, 506, true], [714, 486, false], [674, 510, false]];
  autour.slice(0, Math.min(vivants, autour.length)).sort((a, b) => a[1] - b[1]).forEach(([x, y, lance]) => { s += silhouette(x, y, lance); });
  const [art, feux] = separer(s);
  return [art, feuxQg + feux];
}

/** Une tombe : dalle, croix dessinée, stèle ou piquet de bois ; celle d'un champion est plus haute, marquée d'or. */
function tombe(i, champion) {
  const forme4 = [
    plein('M-4.500 0V-8A4.500 4.500 0 0 1 4.500 -8V0Z', C.pierre[0], MOYEN) + trait('M-2 -7h4M-2 -4.500h4', FIN),
    glypheCerne('croix', 0, -9, 18, C.pierre[0]),
    plein('M-4.500 0V-9L0 -13L4.500 -9V0Z', C.pierre[1], MOYEN) + trait('M-2 -7h4', FIN),
    glypheCerne('croix', 0, -8, 16, C.bois[0]),
  ][i % 4];
  return ovale(1, 1.5, 8, 2.8, '#161a14', SANS) + (champion ? `<g transform="scale(1.4)">${forme4}</g>${rond(0, -22, 2, C.ocre[0], FIN)}` : forme4);
}

/** Le cimetière sur sa colline, hors les murs : une tombe par mort. */
function cimetiere(tombes, saison) {
  let s = plein(COLLINE, saison === 'hiver' ? '#4a5455' : '#20261e', ' class="terrain"');
  s += trait('M1040 266q30 -22 64 -30M1180 216q40 8 62 40', `${FIN} opacity="0.4"`);
  // L'arbre mort et son corbeau.
  s += trait('M1238 250q-3 -24 2 -48M1239 224q-13 -8 -15 -24M1240 213q11 -10 13 -26M1227 209l-10 -5M1251 196l9 -2M1240 204q-4 -13 -2 -24', ' stroke-width="3.6"') + corbeauPose(1225, 199, 0.95);
  // La grille de fer et la lanterne des morts.
  let grille = 'M1004 310H1264';
  for (let x = 1008; x < 1264; x += 9) grille += `M${x} 312v-13`;
  s += trait(grille, FIN) + lanterne(1018, 306, 26);
  // Trois rangs sur la pente, les plus hauts plus petits ; on les trace du fond vers le devant.
  const rangs = [[292, 1046, 31, 7, 1.35], [268, 1064, 29, 6, 1.15], [246, 1088, 27, 5, 0.95]];
  let pierres = '';
  let i = 0;
  for (const [y, x0, pas, n, e] of rangs) for (let k = 0; k < n && i < tombes.length; k++, i++) {
    pierres = `<g class="pierre-tombale" transform="translate(${x0 + k * pas + (i % 2) * 3} ${y + (i % 3) * 2}) scale(${e})">${tombe(i + k, tombes[i].champion)}</g>${pierres}`;
  }
  if (!tombes.length) s += touffe(1092, 272) + touffe(1160, 254) + touffe(1128, 286) + touffe(1200, 280);
  return separer(s + pierres);
}

/** La tour du chroniqueur : une fenêtre qui veille, un corbeau, les saisons écrites en pile. */
function chronique(saisons) {
  let s = ombre(46);
  s += forme([[-15, 0], [-12, -54], [12, -54], [15, 0]], C.pierre[0], SANS) + forme([[-15, 0], [-12, -54], [-4, -54], [-5, 0]], C.pierre[1], SANS) + trait('M-9 -12h6M2 -20h7M-8 -44h5M3 -48h6', `${FIN} opacity="0.5"`) + forme([[-15, 0], [-12, -54], [12, -54], [15, 0]], 'none');
  s += forme([[-18, -53], [0, -84], [18, -53]], C.ardoise[0]) + forme([[-18, -53], [0, -84], [-4, -53]], C.ardoise[1], SANS) + forme([[-18, -53], [0, -84], [18, -53]], 'none') + corbeauPose(3, -83);
  s += porte(-1, 9, 14) + fenetre(2, -33, 7, 11);
  s += trait('M14 -44h16m-8 0v3', MOYEN) + boite(15, -41, 15, 14, C.nuit, MOYEN) + glyphe('parchemin', 22.5, -34, 10);
  // Le pupitre et sa chandelle.
  s += trait('M-27 0v-12', ` stroke="${C.bois[0]}" stroke-width="2.6"`) + forme([[-34, -11], [-20, -15], [-20, -18], [-34, -14]], C.os, FIN) + lueur(-37, -20, 12) + boite(-38, -18, 2, 7, C.os, FIN) + rond(-37, -20, 1.5, C.feu[0], SANS);
  // Un volume par saison écrite.
  const teintes = [C.sang[0], C.ocre[0], '#3f607c', '#51714a'];
  for (let i = 0; i < Math.min(saisons, 12); i++) s += boite(22 + (i % 3) * 13 + (Math.floor(i / 3) % 2) * 2, -4 - Math.floor(i / 3) * 4, 12, 4, teintes[i % 4], FIN);
  return poser('translate(1086 634) scale(1.2)', s);
}

/** Les champs et l'épouvantail des Fermes ; le blé lève quand la Ferme est debout. */
function champs(cultive, saison) {
  const [ble, pousses] = CHAMPS[saison] ?? CHAMPS.automne;
  const sillons = (g, d, hg, hd, n, fill) => {
    let lignes = '';
    for (let i = 1; i < n; i++) lignes += `M${r1(g + (d - g) * i / n)} 301L${r1(hg + (hd - hg) * i / n)} 222`;
    return forme([[g, 301], [d, 301], [hd, 222], [hg, 222]], fill, MOYEN) + trait(lignes, `${FIN} opacity="0.55"`);
  };
  let s = sillons(22, 148, 60, 160, 7, cultive ? ble : '#2e281b') + sillons(158, 306, 170, 286, 8, cultive ? pousses : '#282d1c');
  // L'épouvantail et son corbeau.
  s += trait('M232 282V244M218 253h28', ` stroke="${C.bois[0]}" stroke-width="2.8"`) + forme([[221, 253], [243, 253], [241, 269], [235, 264], [230, 271], [224, 265]], C.toile[1], FIN) + rond(232, 243, 4.5, C.chaume[0], MOYEN) + corbeauPose(245, 252, 0.9);
  // La clôture.
  let cloture = 'M20 305H308M20 310H308';
  for (let x = 24; x < 308; x += 20) cloture += `M${x} 314v-13`;
  s += trait(cloture, ` stroke="${C.bois[1]}" stroke-width="1.8"`);
  return [s, ''];
}

/** La forêt derrière les Chantiers. */
function foret() {
  let s = '';
  for (let i = 0; i < 12; i++) s += sapin(1010 + i * 23 + (i % 2) * 6, 410 - (i % 3) * 6, 44 + (i * 11) % 18);
  return [s, ''];
}

/**
 * La ville dessinée. `v` décrit ce qu'il faut montrer, sans règle :
 * { nom, nomRang, rang, ouvert, murs: 'rien' | 'bois' | 'pierre', pieux, zones: { id: { titre, lignes,
 *   batiments: [{ id, nom, bulle, classe, niveau, ameliorable }] } }, tombes: [{ champion }], vivants, saisons,
 *   saison: 'printemps' | 'ete' | 'automne' | 'hiver', trophees: [{ crane, bulle }] }.
 */
export function dessinVille(v) {
  const bat = (id) => Object.values(v.zones).flatMap((z) => z.batiments).find((b) => b.id === id);
  const debout = (id) => (bat(id)?.niveau ?? 0) > 0;

  /**
   * Une zone cliquable : terrain, dessin, bâtiments, puis halos et marques, puis étiquette. Les
   * accroches du clic restent celles de l'ancien plan (data-quartier sur le groupe de la zone).
   */
  const zone = (id, [dessin, feux] = ['', ''], { avec = [], apres = ['', ''] } = {}) => {
    const z = v.zones[id];
    const def = ZONES[id];
    const libres = [...def.reserve];
    const places = z.batiments.filter((b) => !avec.includes(b.id)).map((b) => [b, PLACES[b.id] ?? libres.shift() ?? [def.etiquette[0], def.etiquette[1] - 30, 0.6]]);
    places.sort((a, b) => a[1][1] - b[1][1]);
    const poses = places.map(([b, p]) => batiment(b, p));
    const aria = `${z.titre} : ${z.lignes.join(', ')}`;
    return `<g class="zone${v.ouvert === id ? ' ouverte' : ''}" data-quartier="${echapper(id)}" tabindex="0" role="button" aria-expanded="${v.ouvert === id}" aria-label="${echapper(aria)}">
      ${def.terrain ? plein(def.terrain, '#2b251c', ' class="terrain" stroke="none" filter="url(#ville-terrain)"') : ''}<g class="art" filter="url(#ville-encre)">${dessin}${poses.map((k) => k[0]).join('')}${apres[0]}</g>
      <g class="dessus">${feux}${poses.map((k) => k[1]).join('')}${apres[1]}</g>
      ${etiquette(def.etiquette, z.titre, z.lignes)}</g>`;
  };

  // L'enceinte : les pans du fond passent derrière la ville, ceux de devant ferment la zone des remparts.
  const m = v.murs;
  const fond = pan(A, Bd, m, 0) + pan(F, A, m, 0) + pan(Bd, Cd, m, 1) + tour(A, m) + tour(Bd, m, true);
  // Les pieux de la Palissade au niveau 2 : plantés en biais au pied du mur.
  const piquets = v.pieux ? [[398, PORTE - 44], [PORTE + 48, 908]].map(([x1, x2]) => { let s = ''; for (let x = x1; x < x2; x += 12) s += forme([[x, 606], [x + 5, 606], [x - 4, 620]], C.bois[0], FIN); return s; }).join('') : '';
  const murDevant = pan(F, E, m, 1) + pan(Cd, D, m, 0) + tour(F, m, true) + tour(Cd, m) + pan(E, [PORTE - 20, E[1]], m, 0) + pan([PORTE + 20, E[1]], D, m, 0) + tour(E, m) + tour(D, m, true) + porteDeVille(m) + piquets;
  // Le mur de devant appartient au bâtiment qui le fait : les Murailles s'il y en a, sinon la Palissade.
  const porteur = m === 'pierre' ? bat('murailles') : m === 'bois' ? bat('palissade') : null;
  const remparts = [porteur ? batiment(porteur, [0, 0, 1], `<g class="corps">${murDevant}</g>`, [PORTE + 64, 600, 1]) : separer(murDevant)];
  const palissade = bat('palissade');
  if (palissade && porteur !== palissade) remparts.push(batiment(palissade, PLACES.palissade, palissade.niveau > 0 ? `<g class="corps">${dessinBatisse('palissade', palissade.niveau)}</g>` : null));
  const murailles = bat('murailles');
  if (murailles && porteur !== murailles) remparts.push(batiment(murailles, PLACES.murailles));
  const enceinte = [remparts.map((k) => k[0]).join(''), remparts.map((k) => k[1]).join('')];

  const rang = v.rang;
  const [bord, roue] = rive(rang);
  const rues = (rang >= 1 ? lanterne(600, 450, 24) : '') + (rang >= 2 ? lanterne(672, 426, 22) + lanterne(404, 448, 24) + lanterne(890, 448, 24) : '') + (rang >= 3 ? lanterne(500, 426, 22) + lanterne(790, 426, 22) + lanterne(612, 590, 26) + lanterne(664, 590, 26) : '');

  return `<svg class="plan-ville dessin rang-${rang}" viewBox="0 0 ${LARGEUR} ${HAUTEUR}" role="group" aria-label="${echapper(`${v.nom}, ${v.nomRang} : vue de la ville. Choisissez un quartier.`)}">
  <defs>
    <linearGradient id="ville-ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#090d10"/><stop offset="0.3" stop-color="#1c282a"/><stop offset="1" stop-color="#1c282a"/></linearGradient>
    <linearGradient id="ville-terre" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#191a14"/><stop offset="0.3" stop-color="#1f1c15"/><stop offset="1" stop-color="#262018"/></linearGradient>
    <linearGradient id="ville-brume" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fa39a" stop-opacity="0"/><stop offset="0.5" stop-color="#8fa39a" stop-opacity="0.1"/><stop offset="1" stop-color="#8fa39a" stop-opacity="0"/></linearGradient>
    <radialGradient id="ville-lueur"><stop offset="0" stop-color="#f7c45e" stop-opacity="0.62"/><stop offset="0.45" stop-color="#e58a30" stop-opacity="0.22"/><stop offset="1" stop-color="#e58a30" stop-opacity="0"/></radialGradient>
    <radialGradient id="ville-ombre" cx="0.5" cy="0.52" r="0.72"><stop offset="0.62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.6"/></radialGradient>
    <filter id="ville-encre" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="11" result="bruit"/><feDisplacementMap in="SourceGraphic" in2="bruit" scale="2.4" xChannelSelector="R" yChannelSelector="G"/></filter>
    <filter id="ville-terrain" x="-5%" y="-10%" width="110%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="4" result="bruit"/><feDisplacementMap in="SourceGraphic" in2="bruit" scale="9" xChannelSelector="R" yChannelSelector="G"/></filter>
  </defs>
  <g class="encre" stroke="${C.encre}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
    <g class="decor" filter="url(#ville-encre)" aria-hidden="true">${paysage(rang)}${solDeSaison(v.saison)}${villeHaute(rang)}${traceDuSite(v.site)}${bord}${pont(rang)}
      ${plein(`M${A}L${Bd}L${Cd}L${D}L${E}L${F}Z`, '#28231b', SANS)}
      ${plein('M334 424H966L972 448H326Z', rang >= 3 ? '#4d463a' : '#40362a', ' stroke-width="1.4" stroke-dasharray="11 8"')}
      ${fond}${faubourg(rang)}${rues}</g>
    ${rueVivante(rang, v.vivants)}
    ${zone('Fermes', champs(debout('ferme'), v.saison))}
    ${zone('Chantiers', foret())}
    ${zone('Cimetière', cimetiere(v.tombes, v.saison))}
    ${zone('Sanctuaire')}${zone('Conseil')}${zone('Artisans')}
    ${zone('Militaire')}${zone('Garnison', place(rang, v.vivants, v.etendard))}${zone('Marché')}
    ${zone('Remparts', ['', ''], { avec: ['palissade', 'murailles'], apres: enceinte })}
    ${zone('Chronique', chronique(v.saisons))}
    ${v.trophees.length ? `<g class="trophees" role="img" aria-label="${echapper(`Trophées : ${v.trophees.map((t) => t.bulle).join(' ; ')}`)}">${tropheesAuMur(v.trophees)}</g>` : ''}
    ${devantVivant(rang, { murs: m, saison: v.saison, roue })}
  </g>
  <text class="nom-ville" x="30" y="58" fill="#b8924a" font-size="40">${echapper(v.nom)}<tspan class="rang-ville" dx="10" font-size="21" fill="#dccfb2">· ${echapper(v.nomRang)}</tspan></text>
  <rect class="vignette" x="0" y="0" width="${LARGEUR}" height="${HAUTEUR}" fill="url(#ville-ombre)" pointer-events="none"/>
</svg>`;
}

/** La vignette d'un bâtiment (niveau 1 ou 2, ou sa parcelle), pour les panneaux sous la ville. */
export function vignetteBatiment(id, niveau, classe = '') {
  const l = largeurBatisse(id) + 68;
  const h = niveau > 0 ? Math.max(hauteurBatisse(id), 64) : 64;
  return `<svg class="vignette-batiment ${classe}" viewBox="${-l / 2} ${-h - 4} ${l} ${h + 18}" aria-hidden="true"><g stroke="${C.encre}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${ovale(0, 1, l / 2 - 8, 9, '#2b251c', SANS)}${niveau > 0 ? dessinBatisse(id, niveau) : parcelle(largeurBatisse(id), classe) + (classe === 'possible' ? marquePret() : '')}</g></svg>`;
}

/** La légende, sous la vue : les mêmes marques que sur le dessin. */
export function legendeVille() {
  const pastille = (nom, teinte) => `<svg class="pastille-legende" viewBox="-12 -12 24 24" aria-hidden="true"><circle r="10" fill="${C.nuit}" stroke="${teinte}" stroke-width="1.8"/>${glyphe(nom, 0, 0, 12, teinte)}</svg>`;
  return `<p class="legende-ville"><span><i class="friche" aria-hidden="true"></i>terrain vague : pas encore possible</span><span>${pastille('marteau', '#dccfb2')}contour clair : à construire maintenant</span><span>${pastille('haut', '#dccfb2')}amélioration possible (niveau 2 : plus grand, plus orné)</span><span>${pastille('eclat', '#c0563f')}endommagé</span></p>`;
}

/** La croix d'une tombe, dessinée (la même icône que sur la colline), pour la liste du cimetière. */
export const croixDessinee = () => `<svg class="croix-tombe" viewBox="0 0 24 24" aria-hidden="true"><path d="${GLYPHES.croix}"/></svg>`;
