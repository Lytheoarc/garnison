// Les habitants de la ville : des gens de métier et des passants, dessinés avec l'outil des personnages
// (src/render/figures.js) pour qu'ils aient la même main que le groupe. Chacun a sa silhouette (gabarit,
// posture, habit, coiffe, outil) ; une variation change en plus ses étoffes, sa peau et ses cheveux. Ces
// tenues ne sont pas des classes du jeu : elles restent ici, hors de data/skins.json. Aucune règle.

import { peindreFigure, TOILE } from '../figures.js';
import { toile } from '../encre.js';

const h = (gabarit, posture, habit, tete, extras, tissu, accent, plus = {}) => ({ genre: 'humanoide', gabarit, posture, habit, tete, extras, tissu, accent, ...plus });

/** Les tenues des habitants, par métier. « tenu » : ce qu'ils ont en main (une arme ou un outil du jeu). */
const HABITANTS = {
  paysan: h('humain', 'droit', 'tunique', 'chapeau-mou', ['sacoche'], '#6b5a3a', '#8a7a4a'),
  paysanne: h('maigre', 'droit', 'robe', 'foulard', ['tablier'], '#4f6274', '#b8a888'),
  faucheur: h('humain', 'penche', 'linge', 'chapeau-mou', ['moustache', 'pelle'], '#7c6f55', '#5a4a30'),
  boulanger: h('humain', 'campe', 'tunique', 'bandeau', ['tablier', 'moustache'], '#b9ad92', '#d8cfb8'),
  cantiniere: h('humain', 'campe', 'robe', 'foulard', ['tablier', 'cheveux-longs'], '#7a3f34', '#c9b48a'),
  chasseur: h('maigre', 'droit', 'cuir', 'capuche', ['carquois', 'fourrure'], '#44543a', '#7a6a4a', { tenu: ['arc-court'] }),
  bucheron: h('humain', 'campe', 'cuir', 'nu', ['barbe', 'cheveux-courts', 'fourrure'], '#5a4030', '#8a6a3a', { tenu: ['hache'] }),
  carrier: h('humain', 'penche', 'linge', 'bandeau', ['pioche', 'barbe'], '#8a8478', '#5e5a52'),
  forgeron: h('humain', 'campe', 'cuir', 'nu', ['tablier', 'chauve', 'barbe'], '#3a3432', '#6a4a34', { tenu: ['masse'] }),
  tanneur: h('maigre', 'penche', 'linge', 'bandeau', ['tablier', 'cheveux-courts'], '#6a5238', '#4a3a2a'),
  herboriste: h('maigre', 'voute', 'robe', 'capuche', ['sacoche', 'meches'], '#4a5a3a', '#9aa070'),
  moine: h('maigre', 'voute', 'robe', 'tonsure', ['chapelet', 'livre'], '#5a4a3a', '#2e2620'),
  soeur: h('humain', 'droit', 'robe', 'voile', ['chapelet'], '#55585e', '#c9c2b0'),
  marchand: h('humain', 'droit', 'manteau', 'chapeau-plume', ['sacoche', 'chaine-office', 'moustache'], '#7a2e34', '#c9a04a'),
  marchande: h('maigre', 'droit', 'robe', 'chapeau-mou', ['echarpe', 'sacoche'], '#2f5446', '#b8924a'),
  notable: h('humain', 'droit', 'manteau', 'tricorne', ['chaine-office', 'barbe'], '#2c2a34', '#b8924a'),
  scribe: h('maigre', 'voute', 'manteau', 'nu', ['livre', 'cheveux-longs'], '#3c4658', '#8a7a5a'),
  garde: h('humain', 'campe', 'armure', 'casque', ['cape-courte'], '#3f4a5a', '#8e2f27', { tenu: ['hallebarde'] }),
  milicien: h('humain', 'droit', 'cuir', 'cagoule', ['bandouliere'], '#5a4a3a', '#8e2f27', { tenu: ['lance', 'rondache'] }),
  eclaireur: h('maigre', 'droit', 'cuir', 'capuche', ['cape', 'carquois'], '#3a4a3a', '#6a6a4a', { tenu: ['arc-long'] }),
  voyageur: h('nain', 'campe', 'manteau', 'chapeau-mou', ['barbe-longue', 'sacoche'], '#5a4638', '#a07a3a', { tenu: ['baton'] }),
  mendiant: h('decharne', 'voute', 'haillons', 'capuche', ['rapieces'], '#4a443c', '#6a5a4a', { tenu: ['baton'] }),
  veilleur: h('humain', 'voute', 'manteau', 'chapeau-mou', ['lanterne', 'echarpe'], '#34363c', '#8a7a4a'),
  gamin: h('maigre', 'droit', 'tunique', 'nu', ['cheveux-courts'], '#7a6a4a', '#8e2f27', { taille: 0.68 }),
  gamine: h('maigre', 'droit', 'robe', 'nu', ['cheveux-longs'], '#6a4a5a', '#c9b48a', { taille: 0.66 }),
};

/** Les métiers qui se tiennent près d'une bâtisse du jeu, quand elle est debout. */
export const GENS_DES_BATISSES = {
  cantine: 'cantiniere', boulangerie: 'boulanger', 'cabane-de-chasseur': 'chasseur', ferme: 'faucheur', bucheron: 'bucheron', carriere: 'carrier',
  marche: 'marchande', herboriste: 'herboriste', chapelle: 'moine', forge: 'forgeron', tannerie: 'tanneur', caserne: 'milicien',
  'hotel-de-ville': 'notable', guilde: 'marchand', ambassade: 'scribe', 'relais-des-eclaireurs': 'eclaireur', 'tour-de-guet': 'garde',
};
/** Les passants de la place et des rues, dans l'ordre où ils arrivent quand la ville grandit. */
export const PASSANTS = ['paysanne', 'gamin', 'paysan', 'veilleur', 'soeur', 'voyageur', 'gamine', 'mendiant', 'marchand', 'garde', 'paysan', 'marchande', 'notable', 'paysanne', 'milicien', 'moine'];

/** Les skins du jeu, plus ceux des habitants (sous le nom « habitant-métier »). */
export function skinsAvecHabitants(skins) {
  const ajout = {};
  for (const [nom, skin] of Object.entries(HABITANTS)) ajout[`habitant-${nom}`] = skin;
  return { ...skins, skins: { ...skins.skins, ...ajout } };
}

/**
 * Peint un personnage à g points par centimètre (un homme fait 180 cm) : un habitant ({ habitant, variation })
 * ou un membre du groupe ({ archetype, apparence, equipement... }). Rend { c : la toile, ax, ay : ses pieds }.
 */
export function peindrePersonnage(skinsEtendus, qui, g) {
  const echelle = (g * 180) / TOILE.unite;
  const u = qui.habitant ? { archetype: `habitant-${qui.habitant}`, variation: qui.variation ?? 0, equipement: HABITANTS[qui.habitant]?.tenu ?? [], camp: 'ville' } : qui;
  const c = toile(Math.round(TOILE.largeur * echelle), Math.round(TOILE.hauteur * echelle));
  peindreFigure(c.getContext('2d'), skinsEtendus, u, { echelle });
  return { c, ax: Math.round(TOILE.piedsX * echelle), ay: Math.round(TOILE.piedsY * echelle) };
}
