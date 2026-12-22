// La scène de la ville : de la description de l'écran (src/ui/ville.js) à la liste de ce qu'il faut peindre.
// Ici rien ne se dessine : on décide où va chaque chose (plan.js), dans quel état, et où l'on peut cliquer.
// Les mesures sont en centimètres, dans le repère commun aux trois étapes. Aucune règle : les états des
// bâtiments viennent du moteur, par la description.

import { ETAPES, etapeDuRang, PLACE, PORTE, PARCELLES, REPERES, ANCRES, LOGIS_DU_PLAN, PAS_DES_PASSANTS, PAS_DU_GROUPE } from './plan.js';
import { batisseDe, QUARTIERS_GENERAUX, LOGIS } from './batisses.js';
import { OBJETS } from './objets.js';
import { ENCEINTE } from './enceinte.js';
import { GENS_DES_BATISSES, PASSANTS } from './habitants.js';

const DEBOUT = new Set(['debout', 'niveau2']);

/** Découpe une longueur d'enceinte en tronçons d'au plus `max` centimètres. */
function troncons(x0, x1, max = 860) {
  const n = Math.max(1, Math.ceil((x1 - x0) / max)), pas = (x1 - x0) / n;
  return Array.from({ length: n }, (_, i) => ({ x: Math.round(x0 + pas * (i + 0.5)), l: Math.round(pas + 4) }));
}

/**
 * Écarte les noms des quartiers qui se recouvriraient à l'écran : chacun garde sa colonne et descend sous
 * celui qu'il gêne. La taille d'une étiquette est estimée d'après la largeur de la vue (styles/ville.css).
 */
function ecarter(noms, cadre) {
  const corps = cadre.l * 0.0155, haut = corps * 2.2, bas = cadre.y + cadre.h - haut - corps * 0.4, poses = [];
  for (const n of Object.values(noms).sort((a, b) => a.y - b.y)) {
    n.d = ((n.titre.length * 0.68 + 1.6) * corps) / 2;
    n.x = Math.round(Math.min(cadre.x + cadre.l - n.d - corps, Math.max(cadre.x + n.d + corps, n.x)));
    const gene = () => poses.find((p) => Math.abs(p.x - n.x) < p.d + n.d + corps * 0.5 && Math.abs(p.y - n.y) < haut);
    for (let p = gene(), tours = 0; p && tours < 40; p = gene(), tours++) n.y = p.y + haut;
    // Plus de place en bas : l'étiquette remonte au-dessus de celles qui la gênent.
    if (n.y > bas) { n.y = bas; for (let p = gene(), tours = 0; p && tours < 40; p = gene(), tours++) n.y = p.y - haut; }
    n.y = Math.round(n.y);
    poses.push(n);
  }
  for (const n of poses) { delete n.d; delete n.titre; }
}

/**
 * Compose la scène. v : la description de la ville (rang, murs, zones et leurs bâtiments, tombes, site, saison,
 * étendard, groupe, trophées). Rend { etape, cadre, feu, terrain, choses, reperes, cle } : `choses` est ce qui
 * se peint, `reperes` ce qui se montre par-dessus (les parcelles à cliquer, le nom des quartiers, les trophées).
 */
export function composerVille(v) {
  const etape = etapeDuRang(v.rang), { cadre, mur } = ETAPES[etape], [fx, fy] = PLACE, x1 = cadre.x + cadre.l;
  const choses = [], parcelles = [], trophees = [];
  const poser = (objet, cle, x, y, o = {}, plus = {}) => { const c = { objet, cle: `${cle}${JSON.stringify(o)}`, x, y, o, miroir: x < fx, ...plus }; choses.push(c); return c; };
  const objet = (nom, x, y, o, plus) => poser(OBJETS[nom], nom, x, y, o, plus);
  const enceinte = (nom, x, y, o) => poser(ENCEINTE[nom], `enceinte-${nom}`, x, y, o, { miroir: false });
  /** Le rectangle d'une chose dans le repère : sa boîte, retournée si la chose l'est. */
  const rectDe = (c) => { const [a, b, d, e] = c.objet.boite(c.o); return c.miroir ? [c.x - d, c.y + b, c.x - a, c.y + e] : [c.x + a, c.y + b, c.x + d, c.y + e]; };
  // ce qui se clique : le corps de la chose, sans ses abords ni le haut de son toit
  const cliquable = (zone, c, plus = {}) => { const [a, b, d, e] = rectDe(c), bord = (d - a) * 0.1; parcelles.push({ zone, x0: a + bord, y0: Math.max(b + 60, c.y - 520), x1: d - bord, y1: Math.min(e, c.y + 30), ...plus }); };
  const personne = (qui, x, y, miroir = x > fx) => choses.push({ personnage: qui, cle: `p${JSON.stringify(qui)}`, x, y, miroir });
  const zone = (id) => v.zones?.[id]?.batiments ?? [];

  // ---- la forêt, derrière l'enceinte
  const n = Math.round(cadre.l / 150);
  for (let i = 0; i < n; i++) objet('sapin', Math.round(cadre.x + ((i + 0.5) * cadre.l) / n + ((i * 37) % 60) - 30), mur - 150 + ((i * 53) % 50) - 25, { h: [640, 680, 720][i % 3], l: [280, 300][i % 2] }, { miroir: false });

  // ---- l'enceinte, au fond : des piquets, la palissade, puis la muraille
  const remparts = Object.fromEntries(zone('Remparts').map((b) => [b.id, b]));
  const breche = (v.murs === 'pierre' ? remparts.murailles : remparts.palissade)?.classe === 'endommage';
  const enChantier = v.murs === 'rien' && remparts.palissade?.classe === 'chantier';
  if (v.murs === 'pierre') {
    const cotes = [...troncons(cadre.x - 30, PORTE - 330), ...troncons(PORTE + 330, x1 + 30)];
    cotes.forEach((t, i) => { if (!(breche && i === cotes.length - 2)) enceinte('muraille', t.x, mur, { l: t.l }); else { objet('rocher', t.x - 120, mur + 30, { r: 110 }); objet('rocher', t.x + 150, mur + 10, { r: 80 }); } });
    enceinte('chatelet', PORTE, mur + 6);
    for (const k of [0.17, 0.83]) poser(ENCEINTE.tour, 'enceinte-tour', Math.round(cadre.x + cadre.l * k), mur + 8);
  } else if (v.murs === 'bois' || enChantier) {
    const cotes = [...troncons(cadre.x - 30, PORTE - 160), ...troncons(PORTE + 160, x1 + 30)], moitie = cotes.length / 2;
    cotes.forEach((t, i) => {
      if (enChantier && i >= moitie) objet('piquets', t.x, mur + 4, { n: 4, pas: 190 }, { miroir: false });
      else if (breche && i === cotes.length - 2) { objet('tasDeBois', t.x - 100, mur + 20); objet('piquets', t.x + 120, mur + 4, { n: 2, pas: 170 }, { miroir: false }); }
      else enceinte('palissade', t.x, mur, { l: t.l });
    });
    if (!enChantier) enceinte('porteBois', PORTE, mur + 4);
    if (v.pieux) for (const t of troncons(cadre.x + 200, x1 - 200, 900)) if (Math.abs(t.x - PORTE) > 300) objet('torche', t.x, mur + 60);
  } else {
    for (const t of troncons(cadre.x + 60, x1 - 60, 700)) if (Math.abs(t.x - PORTE) > 300) objet('piquets', t.x, mur + 4, { n: 3, pas: 170 }, { miroir: false });
  }
  parcelles.push({ zone: 'Remparts', x0: cadre.x, y0: mur - 330, x1, y1: mur + 20, fond: true });
  // les têtes rapportées des traques, pendues de part et d'autre de la porte
  const haut = v.murs === 'pierre' ? 250 : v.murs === 'bois' ? 200 : 70, large = v.murs === 'pierre' ? 420 : 250;
  (v.trophees ?? []).slice(-8).forEach((t, i) => trophees.push({ ...t, x: PORTE + (i % 2 ? 1 : -1) * (large + Math.floor(i / 2) * 150), y: mur - haut }));

  // ---- les bâtiments du jeu, chacun sur sa parcelle
  const vus = [];
  for (const [id, z] of Object.entries(v.zones ?? {})) {
    z.batiments.forEach((b, rang) => {
      if (b.id === 'palissade' || b.id === 'murailles') return;
      const ancre = ANCRES[id] ?? PLACE, guet = b.id === 'tour-de-guet';
      const p = guet ? { x: Math.round(cadre.x + cadre.l * 0.11), y: mur + 190, des: 0 } : PARCELLES[b.id] ?? { x: ancre[0] + (rang % 3 - 1) * 520, y: ancre[1] + Math.floor(rang / 3) * 380, des: 0 };
      if (p.des > etape && !DEBOUT.has(b.classe) && b.classe !== 'chantier') return;
      const { objet: dessin, o } = batisseDe(b.id, b.classe, b.niveau);
      const c = poser(dessin, `${b.id}-${b.classe}-${b.niveau}`, p.x, p.y, o);
      cliquable(id, c, { id: b.id, nom: b.nom, classe: b.classe, bulle: b.bulle, ameliorable: Boolean(b.ameliorable) });
      vus.push({ b, p });
    });
  }

  // ---- la place de la garnison : la maison, l'étendard, le feu, la chronique
  const [gx, gy] = REPERES.garnison;
  cliquable('Garnison', poser(QUARTIERS_GENERAUX[etape], `qg${etape}`, gx, gy, v.etendard ? { couleur: v.etendard.fond } : {}, { miroir: false }), { fond: true });
  if (v.etendard) objet('etendard', ...REPERES.etendard, { fond: v.etendard.fond, signe: v.etendard.signe, glyphe: v.etendard.glyphe ?? null }, { miroir: false });
  cliquable('Chronique', objet('lutrin', ...REPERES.lutrin), { fond: true });
  if (etape < 2) { objet('feu', fx, fy); objet('rondin', fx - 120, fy + 104); objet('rondin', fx + 124, fy + 108, {}, { miroir: true }); }
  else { objet('brasero', fx, fy); objet('banc', fx - 220, fy + 96); objet('banc', fx + 220, fy + 104); }
  objet('ratelier', gx + 330, gy + 96); objet('caisses', gx + 150, gy + 120);
  if (etape === 0) {
    objet('tente', 2330, 1620, { l: 196, h: 172, cote: 190 }); objet('tente', 3740, 1660, { l: 196, h: 172, cote: 190, toile: 'bure' });
    objet('tente', 2960, 1500, { l: 196, h: 172, cote: 190 }); objet('charrette', 2980, 2300);
  } else objet('charrette', 2960, 2330);

  // ---- le cimetière : autant de tombes que de morts
  const [tx, ty] = REPERES.tombes[etape], morts = (v.tombes ?? []).length;
  if (morts) cliquable('Cimetière', objet('tombes', tx, ty, { n: Math.min(morts, 18), champions: Math.min(18, v.tombes.filter((t) => t.champion).length) }, { miroir: false }), { fond: true });
  else cliquable('Cimetière', objet('arbreMort', tx, ty), { fond: true });

  // ---- les logis des habitants, qui remplissent la ville
  for (const l of LOGIS_DU_PLAN) {
    if (!l.etapes.includes(etape)) continue;
    if (l.taverne) poser(LOGIS.taverne, 'taverne', l.x, l.y, { n: 1 });
    else poser(LOGIS.maison, 'maison', l.x, l.y, { sorte: l.sorte, graine: l.graine });
  }

  // ---- les lumières des rues, le décor du site
  const feux = etape === 2
    ? [[2440, 1560], [2960, 1560], [2060, 2140], [3340, 2160], [2460, 2600], [3560, 2560], [1460, 2280], [4040, 2280], [960, 2100], [4560, 2420], [1900, 1250], [3500, 1250]]
    : etape === 1 ? [[2440, 1420], [2960, 1420], [2060, 2060], [3360, 2100], [1300, 2100], [4200, 2420], [2440, 2760]] : [[2440, 1420], [2960, 1420], [2080, 2060], [3340, 2120]];
  for (const [x, y] of feux) objet(etape === 2 ? 'lanterne' : 'torche', x, y);
  const ruines = [];
  if (v.site === 'ruines') { objet('ruine', cadre.x + 260, mur + 330); objet('ruine', x1 - 280, mur + 300, {}, { miroir: true }); ruines.push([cadre.x + 80, mur + 380], [x1 - 520, mur + 350]); }
  if (v.site === 'gue') objet('barque', x1 - 300, cadre.y + cadre.h - 150, {}, { miroir: false });
  if (v.site === 'lisiere') {
    for (const [dx, dy, h] of [[100, 520, 600], [-90, 640, 660], [150, 980, 560]]) objet('sapin', dx > 0 ? cadre.x + dx : x1 + dx, mur + dy, { h, l: 260, loin: 0.2 });
    for (const [dx, dy] of [[330, 600], [-300, 760], [420, 1040]]) objet('souche', dx > 0 ? cadre.x + dx : x1 + dx, mur + dy);
  }
  objet('rocher', cadre.x + 50, cadre.y + cadre.h + 30, { r: 110 }); objet('buisson', x1 - 60, cadre.y + cadre.h + 40, { r: 120 });

  // ---- les gens : le groupe autour du feu, les gens de métier devant leur bâtisse, les passants
  (v.groupe ?? []).slice(0, PAS_DU_GROUPE.length).forEach((u, i) => { const [dx, dy] = PAS_DU_GROUPE[i]; personne(u, fx + dx, fy + dy); });
  for (const { b, p } of vus) {
    const metier = GENS_DES_BATISSES[b.id];
    if (metier && DEBOUT.has(b.classe)) personne({ habitant: metier, variation: (p.x + p.y) % 30 }, p.x + (p.x < fx ? 150 : -150), p.y + 70, p.x > fx);
  }
  PAS_DES_PASSANTS[etape].forEach(([x, y], i) => personne({ habitant: PASSANTS[i % PASSANTS.length], variation: (i * 7 + 3) % 30 }, x, y, i % 2 === 1));

  // ---- le nom de chaque quartier : sous ses parcelles, sinon à son ancre
  const noms = {};
  for (const id of Object.keys(v.zones ?? {})) {
    const ici = parcelles.filter((p) => p.zone === id && !(id === 'Remparts' && p.fond));
    const [ax, ay] = ANCRES[id] ?? PLACE;
    const x = ici.length ? ici.reduce((s, p) => s + (p.x0 + p.x1) / 2, 0) / ici.length : ax, y = ici.length ? Math.max(...ici.map((p) => p.y1)) + 10 : ay;
    noms[id] = { x, y: Math.max(mur - 300, y), titre: v.zones[id].titre ?? id };
  }
  if (noms.Remparts) Object.assign(noms.Remparts, { x: PORTE, y: mur - 420 });
  ecarter(noms, cadre);

  const lisiere = mur - 120 - cadre.y, lx = (x) => x - cadre.x, ly = (y) => y - cadre.y, k = [0.36, 0.4, 0.45][etape];
  const terrain = {
    lisiere, feu: [lx(fx), ly(fy)], terre: [lx(fx), ly(fy) + 60, cadre.l * k, cadre.h * (k - 0.1)], saison: v.saison ?? 'ete', site: v.site ?? null, graine: 5 + etape * 2,
    ruines: ruines.map(([x, y]) => [lx(x), ly(y)]),
    sentes: [[[[lx(fx), ly(fy)], [lx(PORTE), ly(mur) + 30]], 80], [[[lx(fx), ly(fy) + 250], [lx(fx) + 50, cadre.h + 30]], 90], [[[lx(fx) - 500, ly(fy) + 150], [-30, ly(fy) + 420]], 60], [[[lx(fx) + 500, ly(fy) + 150], [cadre.l + 30, ly(fy) + 380]], 60]],
    ...(etape === 2 ? {
      pave: { x: lx(fx), y: ly(fy) + 70, rx: 860, ry: 360 },
      rues: [[[[lx(fx), ly(fy) - 100], [lx(PORTE), ly(mur) + 30]], 110], [[[lx(fx), ly(fy) + 300], [lx(fx) + 50, cadre.h + 30]], 120], [[[lx(fx) - 640, ly(fy) + 130], [1500, 2330], [-30, 2480]], 80], [[[lx(fx) + 640, ly(fy) + 130], [3900, 2300], [cadre.l + 30, 2440]], 80]],
    } : {}),
  };
  const cle = JSON.stringify([etape, terrain.saison, terrain.site, choses.map((c) => [c.cle, c.x, c.y, c.miroir ? 1 : 0])]);
  return { etape, cadre, feu: PLACE, terrain, choses, reperes: { parcelles, noms, trophees }, cle };
}
