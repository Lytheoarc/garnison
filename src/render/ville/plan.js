// Le plan de la ville à l'encre : où se tient chaque chose. Un seul repère pour les trois étapes (le camp, le
// village, la ville), en centimètres ; chaque étape n'en montre qu'un cadre, de plus en plus large. Les
// défenses sont au fond : l'enceinte barre la vue, la porte au milieu, la caserne et la maison de la garnison
// à sa droite, le conseil à sa gauche. Devant, la place ; à gauche le sanctuaire et les fermes, à droite les
// chantiers et les artisans, au premier plan le marché. Ce sont des mesures de dessin, pas des règles du jeu :
// elles restent ici, à côté du tracé, et non dans data/.

/** Le feu de la place : le centre de la ville, d'où vient la lumière. */
export const PLACE = [2700, 1914];
/** L'axe de la porte et de la grand-rue. */
export const PORTE = 2700;

/** Les trois étapes : leur cadre (x, y, l, h) dans le repère commun, et la ligne de l'enceinte (mur). */
export const ETAPES = [
  { cle: 'camp', nom: 'Le camp', cadre: { x: 1000, y: 709, l: 3400, h: 1912 }, mur: 1225 },
  { cle: 'village', nom: 'Le village', cadre: { x: 500, y: 355, l: 4400, h: 2475 }, mur: 1023 },
  { cle: 'ville', nom: 'La ville', cadre: { x: 0, y: 0, l: 5400, h: 3038 }, mur: 820 },
];
/** L'étape d'un rang de ville : le camp ; le hameau et le village ; le bourg, la ville et la cité. */
export const etapeDuRang = (rang) => (rang <= 0 ? 0 : rang <= 2 ? 1 : 2);

/**
 * La parcelle de chaque bâtiment du jeu (data/batiments.tsv) : le pied de sa façade, et l'étape à partir de
 * laquelle on la voit (des). Un bâtiment sans parcelle ici en reçoit une près de l'ancre de son quartier.
 */
export const PARCELLES = {
  // les Fermes : à gauche, vers l'avant
  cantine: { x: 2000, y: 2200, des: 0 },
  puits: { x: 2420, y: 2560, des: 0 },
  boulangerie: { x: 1560, y: 2600, des: 0 },
  'cabane-de-chasseur': { x: 1420, y: 2290, des: 0 },
  ferme: { x: 760, y: 2620, des: 1 },
  // les Chantiers : à droite
  bucheron: { x: 3760, y: 1990, des: 0 },
  carriere: { x: 4000, y: 2390, des: 0 },
  // le Marché : au premier plan
  marche: { x: 3100, y: 2590, des: 0 },
  // le Sanctuaire : à gauche, la chapelle au fond contre l'enceinte
  herboriste: { x: 1380, y: 1880, des: 0 },
  chapelle: { x: 1000, y: 1500, des: 1 },
  // les Artisans : à droite, vers l'avant
  forge: { x: 4480, y: 2100, des: 1 },
  tannerie: { x: 4500, y: 2660, des: 1 },
  // le quartier militaire : au fond à droite, contre l'enceinte
  caserne: { x: 4160, y: 1470, des: 1 },
  // le Conseil : au fond à gauche de la porte
  'hotel-de-ville': { x: 2190, y: 1450, des: 1 },
  guilde: { x: 1580, y: 1430, des: 1 },
  ambassade: { x: 430, y: 1480, des: 2 },
  // les Remparts : l'enceinte elle-même (enceinte.js), la tour de guet contre elle, le relais près du mur
  'relais-des-eclaireurs': { x: 4720, y: 1240, des: 2 },
};

/** La maison de la garnison (tente, halle, donjon), l'étendard, le lutrin de la chronique, les tombes par étape. */
export const REPERES = {
  garnison: [3240, 1710],
  etendard: [2960, 1830],
  lutrin: [2440, 1800],
  tombes: [[1560, 1540], [700, 1960], [560, 2040]],
};

/** L'ancre de chaque quartier : où poser son nom quand il n'a encore aucune parcelle à l'étape montrée. */
export const ANCRES = {
  Fermes: [1700, 2380], Chantiers: [3800, 2200], Artisans: [4300, 2350], Militaire: [4000, 1600], Garnison: [3240, 1780], Marché: [3020, 2640],
  Sanctuaire: [1600, 1840], Conseil: [1900, 1520], Remparts: [2700, 1100], Chronique: [2440, 1840], Cimetière: [1500, 1620],
};

/**
 * Les logis des habitants, qui remplissent la ville quand elle grandit sans cacher les bâtiments du jeu : au
 * fond contre l'enceinte, sur les côtés, bas au premier plan. etapes : celles où on les voit. pour : le bâtiment
 * à venir (data/batiments.tsv, hors V1) dont ce logis garde la place, dans son quartier.
 */
export const LOGIS_DU_PLAN = [
  { x: 4700, y: 1620, etapes: [1], sorte: 'longere', graine: 7, pour: 'camp-d-entrainement' },
  { x: 3700, y: 1170, etapes: [2], sorte: 'pierre', graine: 13, pour: 'arene' },
  { x: 5080, y: 1620, etapes: [2], sorte: 'bourgeoise', graine: 9, pour: 'ecuries' },
  { x: 5140, y: 2120, etapes: [2], sorte: 'pierre', graine: 14, pour: 'atelier-d-arcs' },
  { x: 5120, y: 2620, etapes: [2], sorte: 'bourgeoise', graine: 11, pour: 'armurerie' },
  { x: 5020, y: 3010, etapes: [2], sorte: 'longere', graine: 6, pour: 'atelier-de-charrettes' },
  { x: 300, y: 2960, etapes: [2], sorte: 'longere', graine: 2, pour: 'menagerie' },
  { x: 2240, y: 3010, etapes: [2], taverne: true, pour: 'taverne' },
  { x: 3900, y: 3020, etapes: [2], sorte: 'chaumiere', graine: 5, pour: 'comptoir-commercial' },
];

/** Où se tiennent les passants, par étape : sur la place, le long de la grand-rue, aux portes. */
export const PAS_DES_PASSANTS = [
  [[2300, 2060], [3130, 2130], [2760, 2330]],
  [[2330, 2060], [3140, 2140], [2760, 2400], [2620, 1500], [1640, 2010], [3500, 2300], [2180, 2700]],
  [[2330, 2060], [3140, 2140], [2760, 2440], [2620, 1400], [1640, 2030], [3480, 2330], [2180, 2740], [900, 2160], [4700, 2360], [2820, 2860], [3640, 1560], [1240, 2500]],
];
/** Où se tient le groupe, autour du feu. */
export const PAS_DU_GROUPE = [[-250, 30], [260, 40], [-140, 150], [150, 160], [-360, 130], [380, 140], [0, 210], [-460, 40]];
