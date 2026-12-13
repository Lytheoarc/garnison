// Ce qui fait vivre la vue de la ville (12 décembre) : la ville haute, qui pousse sur sa colline avec
// le rang (une ruine au départ, une citadelle à la fin), la rive (pont, ponton, moulin à eau), la
// saison (neige, feuilles, lucioles, pétales), les habitants qui circulent, et les trophées des
// monstres abattus, pendus au rempart. Aucune règle : src/ui/ville-dessin.js pose ces couches, et
// styles/ville.css les anime (rien ne bouge si le joueur a demandé moins d'animations).

import { C, r1, forme, boite, trait, plein, rond, ovale, SANS, FIN, MOYEN, glyphe, lueur, porte, fenetre, lanterne, silhouette, sapin, chaumiere } from './ville-batisses.js';
import { echapper } from './forme.js';

const pose = (x, y, e, svg) => `<g transform="translate(${r1(x)} ${r1(y)}) scale(${e})">${svg}</g>`;

// ---------- La ville haute ----------

/** Les maisons de la colline, du sommet vers le bas : [x, y du pied, échelle, rang où elle est bâtie]. */
const MAISONS_HAUTES = [
  [590, 138, 0.5, 4], [704, 139, 0.5, 4], [566, 146, 0.55, 5], [728, 147, 0.55, 5],
  [540, 163, 0.6, 3], [578, 165, 0.58, 3], [616, 166, 0.6, 4], [664, 166, 0.6, 3], [704, 165, 0.58, 4], [744, 164, 0.6, 3], [778, 170, 0.6, 5],
  [486, 190, 0.7, 2], [524, 193, 0.68, 3], [562, 194, 0.7, 2], [602, 196, 0.68, 4], [690, 196, 0.7, 2], [730, 194, 0.68, 3], [772, 193, 0.7, 2], [812, 191, 0.68, 4],
];

/** Un mur de soutènement qui porte une terrasse, avec son parapet. */
function terrasse(x1, x2, y, fleche) {
  const m = (x1 + x2) / 2;
  let joints = '';
  for (let x = x1 + 14; x < x2 - 8; x += 22) joints += `M${r1(x)} ${r1(y + 5 - fleche * (1 - ((x - m) / (x2 - m)) ** 2))}v4`;
  return plein(`M${x1} ${y}Q${m} ${y - fleche * 2} ${x2} ${y}v7Q${m} ${y + 9 - fleche * 2} ${x1} ${y + 7}z`, C.pierre[1], FIN) + trait(joints, `${FIN} opacity="0.5"`);
}

/** Ce qui couronne la colline : une ruine noire, un donjon relevé, puis la citadelle et ses flèches. */
function couronne(rang) {
  const creneaux = (x, y, l, n) => {
    const p = l / (2 * n - 1);
    let d = `M${r1(x)} ${r1(y)}v-5`;
    for (let i = 0; i < 2 * n - 1; i++) d += `h${r1(p)}${i === 2 * n - 2 ? 'v5' : i % 2 ? 'v-3.5' : 'v3.5'}`;
    return plein(`${d}z`, C.pierre[0], FIN);
  };
  const tour = (x, y, l, h, toit, allumee) => boite(x - l / 2, y - h, l, h, C.pierre[0], FIN) + boite(x - l / 2, y - h, l * 0.36, h, C.pierre[1], SANS)
    + (toit ? forme([[x - l * 0.68, y - h], [x, y - h - l * 1.5], [x + l * 0.68, y - h]], C.ardoise[0], MOYEN) + forme([[x - l * 0.68, y - h], [x, y - h - l * 1.5], [x - l * 0.15, y - h]], C.ardoise[1], SANS) : creneaux(x - l / 2, y - h, l, 3))
    + fenetre(x + l * 0.1, y - h * 0.62, 3, 5, allumee);
  if (rang <= 2) {
    // La ruine de l'ancienne citadelle : personne n'y veille, les corbeaux y nichent.
    return plein('M606 128V96l6 5 3 -9 5 12h4V128zM652 128V112l5 -4 4 8 6 -2V128zM624 128v-9q16 -6 28 2v7z', '#20262a', MOYEN) + plein('M612 107a3 4 0 0 1 6 0v6h-6z', C.nuit, SANS);
  }
  let s = tour(612, 128, 15, 26, rang >= 5, true) + tour(668, 128, 15, 24, rang >= 5, true);
  s += boite(618, 108, 44, 20, C.pierre[0], FIN) + creneaux(618, 108, 44, 5) + `<g transform="translate(640 128)">${porte(0, 9, 12, '#3a2f22')}</g>`;
  s += tour(640, 112, 18, rang >= 4 ? 40 : 26, rang >= 4, true);
  if (rang >= 4) s += trait('M640 45v-14', FIN) + plein('M640 31l14 3 -5 3 5 3 -14 1z', C.sang[0], FIN);
  if (rang >= 5) s += tour(584, 132, 11, 18, true, true) + tour(696, 132, 11, 18, true, true);
  return s;
}

/** La colline derrière l'enceinte et ce qui s'y bâtit. */
export function villeHaute(rang) {
  let s = plein('M392 262Q430 206 492 186Q548 150 604 130Q640 120 676 130Q732 150 806 184Q872 206 908 262Z', '#1d251e', MOYEN);
  s += trait('M470 206q30 -20 60 -26M820 206q-30 -20 -56 -26M566 152q16 -10 30 -14M714 152q-14 -10 -28 -14', `${FIN} opacity="0.4"`);
  if (rang >= 2) s += terrasse(468, 832, 197, 3);
  if (rang >= 3) s += terrasse(522, 796, 171, 3);
  if (rang >= 4) s += terrasse(562, 738, 146, 3);
  // Le chemin en lacets, de la muraille au sommet.
  s += trait('M640 232Q676 214 650 200Q606 186 636 173Q672 160 642 146Q632 138 640 128', ` stroke="${rang >= 3 ? '#6b6353' : '#3c3527'}" stroke-width="3.4" opacity="0.9"`);
  for (const [x, y, t] of [[448, 216, 20], [462, 208, 17], [846, 212, 20], [832, 206, 17], [862, 222, 22], [424, 232, 22], [880, 236, 22]]) s += sapin(x, y, t, ['#1f2b22', '#151d17']);
  s += couronne(rang);
  MAISONS_HAUTES.forEach(([x, y, e, des], i) => { if (rang >= des) s += pose(x, y, e, chaumiere(i + 3)); });
  if (rang >= 3) s += lanterne(655, 203, 12) + lanterne(630, 176, 11);
  return s;
}

// ---------- La rive ----------

/** Une barque, sa voile roulée et son fanal. */
const barque = (x, y, e = 1, fanal = false) => pose(x, y, e, plein('M-24 -6Q-20 5 -8 5H9Q20 5 25 -7Q0 0 -24 -6z', C.bois[0], MOYEN) + plein('M-24 -6Q0 0 25 -7Q0 -4 -24 -6z', C.bois[1], FIN) + trait('M-2 -2V-30', MOYEN) + plein('M-12 -27h20l-2 4h-16z', C.toile[1], FIN) + (fanal ? lueur(22, -13, 12) + boite(20, -16, 4, 5, C.feu[0], FIN) + trait('M22 -7v-4', FIN) : ''));

/** Le passage de la rivière selon le rang : le gué (rien ici), un pont de planches, un pont de pierre. */
export function pont(rang) {
  if (rang < 2) return '';
  const pierre = rang >= 3;
  let s = forme([[606, 722], [619, 662], [661, 662], [674, 722]], pierre ? '#5d574b' : C.bois[1], MOYEN);
  if (pierre) for (let i = 0; i < 6; i++) s += trait(`M${618 - i * 2} ${668 + i * 9}h${44 + i * 4}M${630 + (i % 2) * 14} ${668 + i * 9}v9`, `${FIN} opacity="0.45"`);
  else for (let y = 666; y < 720; y += 7) s += trait(`M${r1(619 - (y - 662) * 0.22)} ${y}L${r1(661 + (y - 662) * 0.22)} ${y}`, `${FIN} opacity="0.7"`);
  const teinte = pierre ? C.pierre : C.bois;
  for (const c of [-1, 1]) {
    const [haut, bas] = [640 + c * 23, 640 + c * 37];
    s += forme([[haut, 664], [haut, 654], [bas, 706], [bas, 722]], teinte[c < 0 ? 1 : 0], MOYEN);
    s += boite(haut - 5, 646, 10, 20, teinte[0], MOYEN);
    if (pierre) s += lueur(haut, 641, 17) + boite(haut - 3, 637, 6, 8, C.feu[0], MOYEN);
  }
  return s;
}

/** La rive gauche : ponton et cabanes de pêcheurs ; la rive droite : le moulin à eau. Rend [dessin, roue]. */
export function rive(rang) {
  if (rang < 1) return ['', ''];
  let s = '';
  if (rang >= 2) s += pose(62, 646, 1, chaumiere(2)) + (rang >= 4 ? pose(112, 642, 0.95, chaumiere(7)) + pose(26, 640, 0.85, chaumiere(5)) : '');
  // Le ponton, ses pieux, les filets qui sèchent.
  for (const x of [150, 178, 206, 234]) s += boite(x, 668, 4, 26, C.bois[1], FIN);
  s += forme([[140, 660], [246, 662], [250, 671], [136, 669]], C.bois[0], MOYEN) + trait('M158 661l-1 8M176 661v8M194 662v8M212 662l1 8M230 662l1 8', FIN);
  s += trait('M262 656v-22M296 657v-22M262 636q17 10 34 0M262 642q17 11 34 1M268 639l4 12M278 642l1 12M289 641l-4 12', `${FIN} opacity="0.8"`);
  s += barque(204, 692, 1, rang >= 2) + (rang >= 3 ? barque(330, 700, 0.9) : '') + (rang >= 4 ? barque(96, 702, 0.95, true) : '');
  if (rang < 3) return [s, ''];
  s += pose(994, 656, 1.2, `${boite(-20, -30, 40, 30, C.pierre[0], MOYEN)}${boite(-20, -30, 13, 30, C.pierre[1], SANS)}${forme([[-25, -29], [0, -50], [25, -29]], C.tuile[0], MOYEN)}${forme([[-25, -29], [0, -50], [-6, -29]], C.tuile[1], SANS)}${fenetre(7, -17, 7, 8)}${porte(-6, 9, 14)}`);
  let roue = rond(0, 0, 19, 'none', ` stroke="${C.bois[0]}" stroke-width="3.4"`) + rond(0, 0, 3, C.bois[1], FIN);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4;
    const [cx, cy] = [Math.cos(a) * 22, Math.sin(a) * 22];
    roue += trait(`M${r1(-cx)} ${r1(-cy)}L${r1(cx)} ${r1(cy)}`, ` stroke="${C.bois[0]}" stroke-width="2.4"`);
  }
  return [s, `<g transform="translate(962 660)"><g class="roue-moulin">${roue}</g></g>`];
}

// ---------- La fondation ----------

/** L'étendard du camp, planté en (x, y). `e` : { fond, signe, embleme } (fondation.js). */
export const etendard = (x, y, echelle, e) => pose(x, y, echelle, boite(-2, -98, 4, 100, C.bois[0], MOYEN) + forme([[-4, -97], [0, -106], [4, -97]], C.fer[0], MOYEN)
  + boite(-24, -90, 48, 4, C.bois[1], MOYEN) + plein('M-21 -86h42v56l-10 -8l-11 12l-11 -12l-10 8z', e.fond, ` stroke="${C.encre}" stroke-width="2"`)
  + plein('M-21 -86h9v51l-9 5z', C.encre, `${SANS} opacity="0.22"`) + trait('M-17 -80h34', ` stroke="${e.signe}" stroke-width="1.4" opacity="0.7"`) + glyphe(e.embleme, 0, -60, 28, e.signe));

/** Un pan de mur en ruine, large de 46. */
const murEnRuine = pose(0, 0, 1, forme([[0, 0], [0, -32], [7, -39], [13, -27], [21, -31], [29, -13], [38, -15], [46, 0]], C.pierre[0], MOYEN) + forme([[0, 0], [0, -32], [7, -39], [8, 0]], C.pierre[1], SANS) + trait('M9 -8h14M18 -17h9M10 -24h7M29 -7h9', FIN));

/** Ce que la place choisie à la fondation laisse devant la ville, côté rivière : barques et nasses, murs ouverts, ou lisière. */
export function traceDuSite(site) {
  if (site === 'gue') {
    let s = barque(470, 698, 1.1, true) + barque(398, 706, 0.9);
    for (const [x, y] of [[310, 654], [326, 658], [342, 653]]) s += ovale(x, y, 7, 5, C.ocre[1], MOYEN) + trait(`M${x - 6} ${y}h12M${x} ${y - 5}v10`, FIN);
    return s + trait('M60 650v-30M112 650v-30M56 622h60', MOYEN) + [68, 78, 88, 98, 106].map((x) => ovale(x, 631, 2.2, 7, C.os, FIN)).join('');
  }
  if (site === 'ruines') {
    return pose(40, 640, 1.2, murEnRuine) + pose(276, 640, 1.1, murEnRuine)
      + pose(182, 642, 1.1, plein('M-26 0V-34A26 26 0 0 1 8 -59L4 -49A16 16 0 0 0 -14 -34V0Z', C.pierre[0], MOYEN) + forme([[14, 0], [14, -24], [20, -30], [27, -22], [27, 0]], C.pierre[1], MOYEN) + trait('M-26 -12h12M-26 -24h12M14 -11h13', FIN))
      + [[118, 650], [236, 652], [252, 647]].map(([x, y]) => ovale(x, y, 8, 4.5, C.pierre[1], MOYEN)).join('');
  }
  if (site === 'lisiere') {
    let s = '';
    for (const [x, y, h] of [[34, 640, 60], [70, 630, 48], [98, 648, 66], [138, 636, 52], [296, 642, 60], [326, 632, 50]]) s += sapin(x, y, h);
    for (const [x, y] of [[178, 646], [212, 650], [246, 644]]) s += boite(x - 6, y - 8, 12, 8, C.bois[1], MOYEN) + ovale(x, y - 8, 6, 2.6, C.bois[0], MOYEN);
    return s;
  }
  return '';
}

// ---------- La saison ----------

/** Les deux champs des Fermes, selon la saison : labours et pousses, blés, chaumes, neige. */
export const CHAMPS = { printemps: ['#5f6a35', '#5a7a3a'], ete: ['#a08a42', '#56622f'], automne: ['#75663a', '#6a5a2e'], hiver: ['#8f999c', '#838e92'] };

const SAISONS = {
  printemps: { voile: '#5f8a48', force: 0.1, grains: 16, grain: 'petale' },
  ete: { voile: '#8a7a34', force: 0.1, grains: 18, grain: 'luciole' },
  automne: { voile: '#a3561f', force: 0.17, grains: 18, grain: 'feuille' },
  hiver: { voile: '#c4d2da', force: 0.2, grains: 44, grain: 'flocon' },
};

/** Ce que la saison pose au sol : une teinte ; en hiver, la neige et les glaces de la rivière. */
export function solDeSaison(saison) {
  const S = SAISONS[saison];
  if (!S) return '';
  let s = `<path d="M0 222H1280V672Q900 664 640 674T0 676Z" fill="${S.voile}" opacity="${S.force}" stroke="none"/>`;
  if (saison !== 'hiver') return s;
  const neige = '#aebbc1';
  for (let i = 0; i < 34; i++) {
    const x = (i * 173 + 40) % 1280;
    s += ovale(x, 300 + (i * 89) % 350, 16 + (i * 7) % 26, 3 + (i % 3), neige, `${SANS} opacity="0.34"`);
  }
  for (let i = 0; i < 13; i++) s += ovale((i * 101 + 30) % 1280, 684 + (i * 13) % 30, 26 + (i * 9) % 22, 5, '#8fa6b0', `${FIN} opacity="0.55"`);
  return s + plein('M0 200L60 152L84 162L60 168L40 178ZM210 120L250 144L222 142L206 136L176 150ZM540 134L580 152L548 150L520 152ZM960 174L880 128L846 150L872 144L890 152ZM1200 142L1240 160L1206 156L1176 164ZM730 148L764 164L736 160L704 166Z', neige, `${SANS} opacity="0.4"`);
}

/** Ce que la saison fait voler au-dessus de la ville. */
function grainsDeSaison(saison) {
  const S = SAISONS[saison];
  if (!S) return '';
  let s = '';
  for (let i = 0; i < S.grains; i++) {
    const x = (i * 227 + 31) % 1280;
    const y = S.grain === 'luciole' ? 420 + (i * 61) % 240 : (i * 137) % 640;
    const delai = `style="animation-delay:-${((i * 1.37) % 14).toFixed(1)}s"`;
    const corps = {
      flocon: rond(0, 0, 1.4 + (i % 3) * 0.6, '#dfe7ea', SANS),
      feuille: plein('M-4 0Q0 -4 5 0Q0 3 -4 0z', ['#b5652a', '#8f3d22', '#b08a35'][i % 3], SANS),
      petale: plein('M-2.5 0Q0 -3 3 0Q0 2 -2.5 0z', ['#d9b8b4', '#e3d6cc'][i % 2], SANS),
      luciole: rond(0, 0, 1.7, '#e6dc7a', SANS) + rond(0, 0, 5, '#e6dc7a', `${SANS} opacity="0.16"`),
    }[S.grain];
    s += `<g transform="translate(${x} ${y})"><g class="grain ${S.grain}" ${delai}>${corps}</g></g>`;
  }
  return s;
}

// ---------- Les habitants ----------

const MANTEAUX = ['#3a2c22', '#4a3524', '#33383c', '#4c2a24', '#3b3f2c', '#51462f'];

/** Quelqu'un qui va et vient. Ce qu'il porte : panier, torche, lance, ou un enfant à la main. */
function passant(x, y, dx, dy, duree, i, e = 1) {
  const m = MANTEAUX[i % MANTEAUX.length];
  const [corps, porte1] = [
    plein('M-3.5 0L-4 -9Q-4 -16 0 -16Q4 -16 4 -9L3.5 0Z', m, MOYEN),
    [boite(3, -8, 6, 4, C.chaume[0], FIN), trait('M5 0V-21', FIN) + lueur(5, -22, 13) + rond(5, -22, 1.8, C.feu[0], SANS), trait('M5 0V-22', MOYEN), plein('M6 0L5.5 -6Q5.5 -10 8 -10Q10.5 -10 10.5 -6L10 0Z', MANTEAUX[(i + 2) % 6], FIN), boite(-9, -15, 6, 7, C.boisVieux[0], FIN), ''][i % 6],
  ];
  return `<g transform="translate(${x} ${y}) scale(${e})"><g class="passant" style="--dx:${r1(dx / e)}px;--dy:${r1(dy / e)}px;animation-duration:${duree}s;animation-delay:-${(i * 5.3) % duree}s"><g class="pas" style="animation-delay:-${(i * 0.17).toFixed(2)}s">${corps}${porte1}</g></g></g>`;
}

const mouton = (x, y, i) => `<g transform="translate(${x} ${y})"><g class="broute" style="animation-delay:-${i * 1.9}s">${trait('M-4 0v-4M4 0v-4', FIN)}${ovale(0, -7, 7, 4.5, '#a59c86', FIN)}${ovale(i % 2 ? 7.5 : -7.5, -6, 2.6, 2.2, '#2a2119', SANS)}</g></g>`;

/** La rue du milieu, derrière les quartiers de devant : d'autant plus de monde que la ville est grande. */
export function rueVivante(rang, vivants) {
  const n = Math.min(2 + rang * 2, Math.max(2, vivants + rang));
  let s = '';
  for (let i = 0; i < n; i++) s += passant(350 + (i * 131) % 520, 432 + (i % 3) * 6, (i % 2 ? -1 : 1) * (70 + (i * 37) % 90), 0, 18 + (i * 5) % 17, i);
  return `<g class="vie" aria-hidden="true">${s}</g>`;
}

/** Devant la ville : la route du gué, la rive, les moutons, les gardes du rempart, la roue, la saison. */
export function devantVivant(rang, { murs, saison, roue }) {
  let s = '';
  for (let i = 0; i <= Math.min(rang, 4); i++) s += passant(632 + (i % 2) * 14, 622 + i * 3, (i % 2 ? 1 : -1) * 4, 60 - i * 4, 15 + i * 4, i + 1, 1.05);
  if (rang >= 1) s += passant(150, 662, 88, 1, 22, 4) + mouton(232, 606, 0) + mouton(268, 612, 1) + mouton(250, 622, 2);
  if (murs === 'pierre') {
    for (const [x, dx, i] of [[430, 150, 2], [700, 180, 8]]) s += passant(x, 571, dx, 0, 26, i, 0.9);
    s += silhouette(400, 548, true) + silhouette(900, 548, true);
  }
  return `<g class="vie" aria-hidden="true" pointer-events="none">${s}${roue}${grainsDeSaison(saison)}</g>`;
}

// ---------- Les trophées ----------

/** Un crâne selon la bête : cornes, crocs, bec, ou plusieurs têtes. */
const CRANES = {
  cornes: '<path d="M-7 -6Q-15 -8 -14 -18Q-9 -12 -5 -11zM7 -6Q15 -8 14 -18Q9 -12 5 -11z"/>',
  crocs: '<path d="M-5 4l1.5 8 2 -7zM5 4l-1.5 8 -2 -7z"/>',
  bec: '<path d="M-4 1L0 14L4 1z"/>',
  tetes: '<path d="M-17 -2a4.5 5 0 0 1 9 0l-2 7h-5zM8 -2a4.5 5 0 0 1 9 0l-2 7h-5z"/>',
  ronces: '<path d="M-8 -8l-6 -6 2 9zM8 -8l6 -6 -2 9zM0 -12l-2 -9 5 8z"/>',
};

/** Les têtes rapportées des traques, pendues au rempart de part et d'autre de la porte. */
export function tropheesAuMur(trophees) {
  const places = [[548, 574], [732, 574], [506, 574], [774, 574], [464, 574], [816, 574], [424, 574], [856, 574]];
  return trophees.slice(-places.length).map((t, i) => {
    const [x, y] = places[i];
    const os = '#cfc4a6';
    return `<g class="trophee" transform="translate(${x} ${y})"><title>${echapper(t.bulle)}</title>${trait('M0 -24v10', MOYEN)}${plein('M-15 -17H15V4Q12 17 0 21Q-12 17 -15 4Z', C.bois[1], MOYEN)}${plein('M-12 -14H12V3Q10 13 0 17Q-10 13 -12 3Z', C.sang[1], FIN)}
      <g fill="${os}" stroke-width="1.1" transform="scale(0.8)">${CRANES[t.crane] ?? CRANES.crocs}<path d="M-8 -3Q-8 -12 0 -12Q8 -12 8 -3Q8 2 5 4V8H-5V4Q-8 2 -8 -3Z"/></g>${rond(-2.6, -2.6, 1.9, C.nuit, SANS)}${rond(2.6, -2.6, 1.9, C.nuit, SANS)}${trait('M-2 5.5v-2M0 5.5v-2M2 5.5v-2', FIN)}</g>`;
  }).join('');
}
