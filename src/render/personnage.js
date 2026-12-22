// Un personnage entier à l'encre illustrée (direction arrêtée le 22 décembre) : son skin, tel que
// l'équipement l'habille, devient une description (gabarit, habit, tête, manches, arme tenue), puis
// un corps posé qu'on dessine pièce par pièce, de face ou de dos. Aucune règle : seulement du dessin.

import { baseDe, cranDe } from '../core/ameliorations.js';
import { meler } from './encre.js';
import { habiller, couleursDuCran } from './tenues.js';
import { gabaritDe, POSTURES, POSES, squelette, genou, jambe, bras, main, epaule, habit, cape } from './corps.js';
import { tete } from './tetes.js';
import { ARMES, OBJETS, PORTEES } from './attirail.js';
import { dansLeDos, surLHabit } from './accessoires.js';

const PROTECTIONS = new Set(['casque', 'armure-legere', 'armure-lourde', 'bouclier', 'rondache', 'maille-de-fer-roc']);
const SANS_DESSIN = new Set(['morsure', 'mains-nues']);
const TETES_NUES = new Set(['nu', 'bandeau', 'tonsure', 'crane', 'oreilles']);

/** Comment une arme se tient : plantée comme une hampe, dressée comme un arc, pointée comme un tir ; sinon à la main. */
const PRISES = {
  lance: 'hampe', hallebarde: 'hampe', baton: 'hampe', crosse: 'hampe', pelle: 'hampe',
  'arc-court': 'arc', arc: 'arc', 'arc-long': 'arc', 'arc-des-forets': 'arc',
  arbalete: 'tir', 'arbalete-de-poing': 'tir', 'arbalete-a-repetition': 'tir', pistolet: 'tir', arquebuse: 'tir',
  'arme-lourde': 'lourde',
};
/** Par prise et par pose : les angles du bras qui tient (bras, avant-bras) et celui de l'arme (180 : dressée, 90 : pointée devant). */
const GESTES = {
  melee: { repos: { brasP: [-18, 74], arme: 130 }, attaque: { brasP: [58, 104], arme: 134 }, blesse: { brasP: [-36, 8], arme: 196 } },
  lourde: { repos: { brasP: [-12, 78], arme: 146 }, attaque: { brasP: [50, 108], arme: 142 }, blesse: { brasP: [-36, 8], arme: 200 } },
  hampe: { repos: { brasP: [8, 84], arme: 171 }, attaque: { brasP: [24, 88], arme: 140 }, blesse: { brasP: [-24, 30], arme: 192 } },
  arc: { repos: { brasP: [-10, 66], arme: 156 }, attaque: { brasP: [66, 92], arme: 184 }, blesse: { brasP: [-36, 8], arme: 140 } },
  tir: { repos: { brasP: [-8, 62], arme: 64 }, attaque: { brasP: [34, 88], arme: 92 }, blesse: { brasP: [-36, 8], arme: 36 } },
  rien: { repos: {}, attaque: {}, blesse: {} },
};
/** Ce que chaque habit donne aux bras, aux mains et aux jambes. */
const COUPES = {
  cuir: { manches: 'linge', gants: 'gants', epaules: 'bourrelets' },
  armure: { manches: 'maille', gants: 'gants', epaules: 'plates', chausses: 'maille', greves: true },
  tunique: { manches: 'tissu' },
  manteau: { manches: 'tissu' },
  robe: { manches: 'tissu' },
  linge: { manches: 'tissu', piedsNus: true },
  haillons: { manches: 'nu' },
  pagne: { manches: 'nu', chausses: 'peau' },
  gladiateur: { manches: 'nu', chausses: 'peau', greves: true },
};
/** Le visage que donne un gabarit : le nez, les joues. */
const VISAGES = { maigre: { nez: 2.4, creuse: true }, brute: { nez: -1.4 }, ogre: { nez: -1.6 }, nain: { nez: 1.6 }, elfe: { nez: -0.6 } };

/** Les couleurs de toutes les matières d'un personnage, tirées de sa palette. */
export function matieres(c, os) {
  return {
    bois: '#5f4026', linge: '#cfc2a2', corde: '#a8966c', rouille: '#8a5a3c', regard: '#f1e6cb', plume: '#e6dcc0',
    ...c,
    os: os ? c.peau : '#d6cab0',
    lueur: os ? '#8ff0cc' : '#f0b24e',
    maille: meler(c.metal, '#2a2c33', 0.42),
    bottes: meler(c.cuir, '#0d0b09', 0.22),
    revers: meler(c.cuir, '#a8845c', 0.34),
    gants: meler(c.cuir, '#0d0b09', 0.12),
    feutre: meler(c.tissu, '#1a1613', 0.66),
    piece: meler(c.tissu, '#8f8268', 0.5),
    echarpe: meler(c.accent, c.tissu, 0.25),
    cape: meler(c.cape ?? c.accent, '#191325', 0.2),
  };
}

/**
 * La description d'un humanoïde : ce que le skin, la tenue et l'équipement donnent à dessiner.
 * `couleurs` : la palette du personnage (paletteDe).
 */
export function decrire(skins, skinDeBase, couleurs, equipement) {
  const { skin: s, couleurs: c, casque } = habiller(skins, skinDeBase, couleurs, equipement);
  const porte = (id) => equipement.find((k) => baseDe(k) === id);
  const armes = equipement.map((k) => ({ id: baseDe(k), cran: cranDe(k) })).filter(({ id }) => !SANS_DESSIN.has(id) && !PROTECTIONS.has(id))
    .map((a) => ({ ...a, id: s.armes?.[a.id] ?? a.id })).map((a) => (ARMES[a.id] ? a : { ...a, id: 'gourdin' }));
  const [principale, seconde] = armes;
  const deuxDagues = principale?.id === 'dague' && seconde?.id === 'dague';
  const lourde = porte('armure-lourde') || porte('maille-de-fer-roc');
  const habitPorte = lourde ? 'armure' : s.habit;
  const os = Boolean(s.os);
  let coiffe = os && s.tete === 'crane' ? 'nu' : s.tete;
  if (casque != null && TETES_NUES.has(coiffe)) coiffe = 'casque';
  const bouclier = porte('bouclier') ? 'bouclier' : porte('rondache') ? 'rondache' : null;
  const prise = principale ? PRISES[principale.id] ?? 'melee' : 'rien';
  const extras = new Set(s.extras ?? []);
  // Une lanterne se tient quand la main est libre ; sinon elle pend à la ceinture.
  const objet = bouclier ?? (deuxDagues ? 'dague' : extras.has('lanterne') && prise !== 'arc' && prise !== 'tir' && prise !== 'lourde' ? 'lanterne' : null);
  return {
    gabarit: s.gabarit, posture: s.posture, habit: habitPorte, tete: coiffe, extras, os,
    ...COUPES[habitPorte],
    ...(extras.has('epaulieres') ? { epaules: 'plates' } : null),
    ...(s.gabarit === 'lezard' ? { piedsNus: true } : null),
    ...VISAGES[s.gabarit],
    gilet: Boolean(porte('armure-legere')) && !['armure', 'cuir'].includes(habitPorte),
    prise, arme: principale ?? null, objet,
    // L'arme rangée à la ceinture : une arme de tir ou une hampe n'y tient pas, on y voit une dague.
    ceinture: seconde && !deuxDagues ? (PRISES[seconde.id] ? { id: 'dague', cran: 0 } : seconde) : null,
    crans: { bouclier: bouclier ? cranDe(porte(bouclier)) : 0, dague: deuxDagues ? seconde.cran : 0 },
    tenue: skins.tenue,
    couleurs: matieres(c, os),
  };
}

/** Dessine avec les couleurs d'un cran de forge : un fer plus clair, des garnitures dorées. */
function auCran(S, d, cran, fn) {
  if (!cran) return fn();
  const c = S.c;
  S.c = { ...c, ...couleursDuCran(d.tenue, { metal: c.metal, accent: c.accent }, cran) };
  fn();
  S.c = c;
}

function tenirArme(S, g, s, d, po) {
  if (!d.arme) return;
  const { id, cran } = d.arme;
  const k = ECHELLE_ARME * g.arme;
  const miroir = d.prise === 'arc';
  S.dans(s.mainP[0], s.mainP[1], 180 - po.arme, () => {
    // Un arc se tient la flèche vers l'avant.
    if (miroir) { S.ctx.scale(-1, 1); S.L = [-S.L[0], S.L[1]]; S.B = [-S.B[0], S.B[1]]; }
    if (cran === 3) S.lueur(0, -50, 44, d.tenue.lueur, 0.34);
    // Une hampe s'arrête au sol : la distance de la main au sol, dans les unités de l'arme.
    auCran(S, d, cran, () => ARMES[id](S, { cran, rouille: d.os, sol: -s.mainP[1] / k / Math.max(0.3, Math.cos(((180 - po.arme) * Math.PI) / 180)) }));
    if (miroir) { S.L = [-S.L[0], S.L[1]]; S.B = [-S.B[0], S.B[1]]; }
  }, k);
}

function tenirObjet(S, g, s, d, dos) {
  if (!d.objet) return;
  const [x, y] = s.mainL;
  if (d.objet === 'lanterne') { main(S, g, s.mainL, d, !dos, s.coudeL); S.dans(x, y + 4, 0, () => OBJETS.lanterne(S), g.arme); return; }
  if (d.objet === 'dague') { S.dans(x, y, 62, () => auCran(S, d, d.crans.dague, () => ARMES.dague(S)), g.arme); main(S, g, s.mainL, d, !dos, s.coudeL); return; }
  S.ctx.save();
  S.ctx.translate(x + (d.objet === 'bouclier' ? 2 : 3), y - 2);
  S.ctx.scale(0.74, 1);
  S.dans(0, 0, -6, () => auCran(S, d, d.crans.bouclier, () => OBJETS[d.objet](S, dos)), (d.objet === 'bouclier' ? 1.14 : 1.05) * g.arme);
  S.ctx.restore();
}

/** L'arme rangée : glissée dans la ceinture, la pointe vers le bas. */
function ranger(S, g, s, d) {
  if (!d.ceinture) return;
  const { id, cran } = d.ceinture;
  S.dans(s.bassin[0], s.bassin[1], s.penche, () => S.dans(-g.bassin * 0.5, -6, 208, () => auCran(S, d, cran, () => ARMES[id](S, { cran, nue: true })), 0.8 * g.arme));
}

/** Jusqu'où une arme peut aller devant les pieds sans sortir de la toile, en unités du dessin. */
const BORD = 138;
/** Une arme tenue est dessinée un peu plus grande que nature. */
const ECHELLE_ARME = 1.06;

/** Le squelette posé d'une description : ses mesures `g`, ses repères `s`, sa pose `po`. */
function poser(d, pose = 'repos') {
  const g = gabaritDe(d.gabarit, d.os);
  const po = { ...(POSTURES[d.posture] ?? POSTURES.droit), ...POSES[pose], ...GESTES[d.prise][pose] };
  // Au repos, une main vide pend ; une lanterne se porte bas, devant soi.
  if (pose === 'repos' && d.objet === 'lanterne') po.brasL = [18, 34];
  else if (pose === 'repos' && !d.objet && d.prise !== 'tir' && d.prise !== 'lourde') po.brasL = [9, 22];
  const s = squelette(g, po);
  if (pose === 'attaque' && d.arme) {
    // L'arme lancée reste dans la toile : on la redresse, ou on ramène la main d'une arme de tir.
    const portee = (PORTEES[d.arme.id] ?? 90) * ECHELLE_ARME * g.arme;
    const trop = s.mainP[0] + Math.sin(((180 - po.arme) * Math.PI) / 180) * portee - BORD;
    if (trop > 0 && d.prise === 'tir') {
      s.mainP = [s.mainP[0] - trop, s.mainP[1]];
      s.coudeP = genou(s.epP, s.mainP, g.bras * 0.47, g.bras * 0.5, -1);
    } else if (trop > 0) po.arme = 180 - (Math.asin(Math.max(0.2, Math.min(1, (BORD - s.mainP[0]) / portee))) * 180) / Math.PI;
  }
  if (d.prise === 'tir' || d.prise === 'lourde') {
    // Une arme à deux mains : l'autre main vient la soutenir, plus loin sur le fût ou le manche.
    const a = ((180 - po.arme) * Math.PI) / 180;
    const loin = (d.prise === 'tir' ? 24 : 30) * g.arme;
    s.mainL = [s.mainP[0] + Math.sin(a) * loin, s.mainP[1] - Math.cos(a) * loin];
    s.coudeL = genou(s.epL, s.mainL, g.bras * 0.47, g.bras * 0.5, -1);
  }
  return { g, po, s };
}

/** Où se trouve la tête d'un personnage au repos, en unités depuis ses pieds : pour cadrer un portrait. */
export function reperesDe(d) {
  const { g, s } = poser(d);
  return { tete: s.tete, rayon: g.tete };
}

/** Dessine un humanoïde, les pieds à l'origine. vue : « face » ou « dos ». */
export function dessinerHumanoide(S, d, { pose = 'repos', vue = 'face' } = {}) {
  const { g, po, s } = poser(d, pose);
  const dos = vue === 'dos';
  const drape = d.extras.has('cape') ? 'longue' : d.extras.has('cape-courte') ? 'courte' : null;
  if (!dos) {
    dansLeDos(S, g, s, d);
    if (drape) cape(S, g, s, false, drape === 'longue');
    bras(S, g, s.epL, s.coudeL, s.mainL, d, true);
    if (!d.objet) main(S, g, s.mainL, d, true, s.coudeL);
    epaule(S, g, s.epL, d, true);
    jambe(S, g, s.hancheL, s.genouL, s.chevL, true, d);
    jambe(S, g, s.hancheP, s.genouP, s.chevP, false, d);
    habit(S, g, s, d, false);
    surLHabit(S, g, s, d, false);
    ranger(S, g, s, d);
    tete(S, g, s, d, false);
    tenirObjet(S, g, s, d, false);
    tenirArme(S, g, s, d, po);
    bras(S, g, s.epP, s.coudeP, s.mainP, d, false);
    main(S, g, s.mainP, d, false, s.coudeP);
    epaule(S, g, s.epP, d, false);
  } else {
    tenirArme(S, g, s, d, po);
    bras(S, g, s.epP, s.coudeP, s.mainP, d, true);
    main(S, g, s.mainP, d, true, s.coudeP);
    tenirObjet(S, g, s, d, true);
    jambe(S, g, s.hancheP, s.genouP, s.chevP, true, d);
    jambe(S, g, s.hancheL, s.genouL, s.chevL, false, d);
    habit(S, g, s, d, true);
    surLHabit(S, g, s, d, true);
    epaule(S, g, s.epP, d, true);
    tete(S, g, s, d, true);
    bras(S, g, s.epL, s.coudeL, s.mainL, d, false);
    if (d.objet !== 'lanterne' && d.objet !== 'dague') main(S, g, s.mainL, d, false, s.coudeL);
    epaule(S, g, s.epL, d, false);
    if (drape) cape(S, g, s, true, drape === 'longue');
    dansLeDos(S, g, s, d);
  }
}
