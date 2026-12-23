// Écran de la carte du monde (étape 11) : une carte à l'encre sur parchemin clair (reliefs dessinés
// case par case, rivières, chemins, lieux, le bourg au centre) que le noir mange là où le groupe ne
// connaît rien, les missions proposées et leurs sceaux de cire, le choix de la route, puis le trajet
// case par case avec ses rencontres. L'écran lit l'état et envoie des
// actions ; les règles viennent du moteur (src/core/monde.js), les tracés de src/ui/monde-dessin.js,
// les couleurs de styles/monde.css.

import { anneauVisible, carteDuMonde } from '../core/monde.js';
import { partants } from '../core/campagne.js';
import { choixDeSituation } from '../core/rencontres.js';
import { NOMS_CARAC } from '../core/donnees.js';
import { centre, cle, coins, depuisPixel, distance } from '../core/hex.js';
import { htmlObjet, nomObjet } from './objets.js';
import { action, echapper, info, infos, ICONE } from './forme.js';
import { htmlComposition } from './ville.js';
import { aCode, sommeCode, nomDeLaVille, NOMS_RESSOURCES } from '../core/ville.js';
import { lieuxFermes } from '../core/nations.js';
import { palierDuGroupe } from '../core/niveaux.js';
import { rivalDe, nomComplet, titreDe, portrait } from '../core/rivaux.js';
import { glypheDe } from '../render/icones.js';
import { bandeDe } from '../core/monstres.js';
import { avisDePrime } from './monstre.js';
import { htmlSecours } from './secours.js';
import { couleurSiege } from '../render/couleurs.js';
import { etapeDuRang } from '../render/ville/plan.js';
import { n as f, alea, bordBrule, cadre, cartouche, dessinBourg, dessinChemins, dessinLieu, dessinPion, dessinRiviere, dessinSceau, dessinTerrain, echelle, encombrementBourg, glyphe, masqueDuConnu, meandres, reserves, roseDesVents, taches } from './monde-dessin.js';

const ICONES = { duel: '🤺', vide: '·', exploration: '🔍', decouverte: '🌿', objet: '🎒', evenement: '❗', combat: '⚔️', arrivee: '🏁', depart: '' };
const COTES = ['à gauche', 'à droite'];
const TAILLE = 9;
const VOLONTAIRES = 3; // personnages montrés d'abord devant un choix de rencontre
const LARGEUR_VUE = 480; // largeur affichée de la carte, à peu près, en pixels
// Le plus petit cadre, en tailles de case (largeur, hauteur) : au camp, il montre toutes les terres
// connues, cernées de noir. Plus petit, la carte se rapproche et le noir sort du cadre.
const CADRE_MINI = [47, 39];

/** La distance du point p au tronçon [a, b]. */
function ecartAuTroncon(p, a, b) {
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1)));
  return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y));
}

/**
 * Jusqu'où le groupe connaît la carte, en cases depuis la ville : les anneaux que le niveau de la
 * ville et la Tour de guet font voir (comme pour les missions proposées), plus les lieux où une
 * mission l'appelle. Rend aussi les lieux connus. Au-delà, le noir mange la carte.
 */
function connaissance(donnees, c, monde, appeles) {
  const dernier = Math.max(...donnees.carteDuMonde.anneaux.map((a) => a.anneau));
  const anneau = anneauVisible(donnees, c);
  const connus = monde.lieux.filter((l) => l.anneau <= anneau || appeles.has(l.id));
  const rayon = anneau >= dernier ? Infinity : Math.max(0, ...connus.map((l) => distance(l, monde.ville))) + 3;
  return { connus: new Set(connus.map((l) => l.id)), rayon };
}

/** La carte en SVG, cadrée sur ce qui compte : la ville et les missions proposées, ou les routes du trajet. */
function plan(etat, donnees) {
  const monde = carteDuMonde(donnees);
  const c = etat.campagne;
  const laVille = nomDeLaVille(donnees, c);
  const v = c.voyage;
  const px = (h) => centre(h.q, h.r, TAILLE);
  const offres = new Map((v ? [] : c.offres ?? []).map((o, i) => [o.lieuId, i + 1]));
  const utiles = [monde.ville, ...(v ? v.routes.flatMap((r) => r.cases) : monde.lieux.filter((l) => offres.has(l.id)))].map(px);
  // Autour de ce qui compte, une marge pour le cadre et le cartouche : elle grandit avec le cadrage.
  const borne = (valeurs, mini, marge) => {
    let [a, b] = [Math.min(...valeurs) - marge, Math.max(...valeurs) + marge];
    if (b - a < mini) [a, b] = [(a + b - mini) / 2, (a + b + mini) / 2];
    return [a, b];
  };
  const xs = utiles.map((p) => p.x);
  const [x0, x1] = borne(xs, CADRE_MINI[0] * TAILLE, Math.max(4.6 * TAILLE, (Math.max(...xs) - Math.min(...xs)) / 10));
  // u : une unité d'écran (à peu près un pixel), pour garder textes et traits lisibles quel que soit le cadre.
  const u = (x1 - x0) / LARGEUR_VUE;
  const [y0, y1] = borne(utiles.map((p) => p.y), CADRE_MINI[1] * TAILLE, Math.max(4.6 * TAILLE, 46 * u));
  const [large, haut] = [x1 - x0, y1 - y0];
  const dedans = (p) => p.x > x0 - 2 * TAILLE && p.x < x1 + 2 * TAILLE && p.y > y0 - 2 * TAILLE && p.y < y1 + 2 * TAILLE;
  const terrains = donnees.monde.carte.terrains;
  const texte = (x, y, classe, taille, contenu, cerne = 3) => `<text x="${f(x)}" y="${f(y)}" class="${classe}" style="font-size:${(taille * u).toFixed(2)}px;stroke-width:${(cerne * u).toFixed(2)}px">${contenu}</text>`;

  // Ce que le groupe connaît : le noir mange le reste de la carte.
  const but = v?.mission.lieuId ?? null;
  const { connus, rayon } = connaissance(donnees, c, monde, new Set([...offres.keys(), ...(but ? [but] : [])]));
  const surRoute = new Set((v?.routes ?? []).flatMap((r) => r.cases.map((k) => cle(k.q, k.r))));
  const connue = (h) => surRoute.has(cle(h.q, h.r)) || distance(h, monde.ville) + (alea(h.q, h.r, 7) - 0.5) * 1.6 <= rayon;

  // Les dessins des lieux : ceux d'une mission en grand, les autres plus petits quand la carte montre loin.
  const largeurCase = Math.sqrt(3) * TAILLE;
  const ePetit = Math.max(0.5 * u, Math.min(0.85 * u, (1.7 * largeurCase) / 24));
  const eGrand = 1.15 * u;
  const eVille = 1.15 * u;
  const vp = px(monde.ville);
  // Le bourg est dessiné à son étape (camp, village, ville close) : sa demi-largeur et sa hauteur, à l'échelle 1.
  const etape = etapeDuRang(Math.max(0, donnees.economie.niveaux.findIndex((k) => k.id === c.ville?.niveau)));
  const [demiBourg, hautBourg] = encombrementBourg(etape);
  // Un lieu sans mission que le bord brûlé ou le titre couperait en deux n'est pas montré.
  const titre = `Environs de ${laVille}`;
  const largeurTitre = (titre.length * 6.4 + 34) * u;
  const entier = (p) => p.x > x0 + 26 * u && p.x < x1 - 26 * u && p.y < y1 - 22 * u && p.y > y0 + (Math.abs(p.x - (x0 + x1) / 2) < largeurTitre / 2 + 14 * u ? 46 : 32) * u;
  const visibles = monde.lieux.filter((l) => connus.has(l.id) && (offres.has(l.id) || but === l.id || entier(px(l)))).map((l) => {
    const n = offres.get(l.id);
    const grand = Boolean(n) || but === l.id;
    return { l, p: px(l), n, ici: but === l.id, grand, e: grand ? eGrand : ePetit };
  }).sort((a, b) => Number(b.grand) - Number(a.grand));
  // La place que prend chaque dessin de lieu, la ville en tête : le terrain n'y est pas dessiné.
  const boite = (x, y, rx, ry) => ({ x0: x - rx, x1: x + rx, y0: y - ry, y1: y + ry });
  const touche = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  const dessus = (p, liste) => liste.some((k) => p.x > k.x0 && p.x < k.x1 && p.y > k.y0 && p.y < k.y1);
  const emprises = [boite(vp.x, vp.y + (4 - hautBourg / 2) * eVille, demiBourg * eVille, (hautBourg / 2 + 2) * eVille), ...visibles.map(({ p, e }) => boite(p.x, p.y - 7 * e, 13.5 * e, 14.5 * e))];

  // L'habillage : la rose des vents et l'échelle vont dans les coins les plus vides.
  const marge = 7 * u;
  const R = 25 * u;
  const occupes = [...utiles, ...visibles.map((k) => k.p)];
  const vide = (cx, cy) => Math.min(...occupes.map((p) => Math.hypot(p.x - cx, p.y - cy)));
  const coinsCarte = [[true, true], [true, false], [false, true], [false, false]].map(([bas, droite]) => {
    const x = droite ? x1 - marge - 9 * u - R : x0 + marge + 9 * u + R;
    const y = bas ? y1 - marge - 8 * u - R : y0 + marge + 6 * u + 1.5 * R;
    return { bas, droite, x, y, vide: vide(x, y) };
  });
  const [pourRose, pourEchelle] = coinsCarte.flatMap((a) => coinsCarte.filter((b) => b.bas && b !== a).map((b) => [a, b]))
    .sort((a, b) => Math.min(b[0].vide, b[1].vide) - Math.min(a[0].vide, a[1].vide) || b[0].vide - a[0].vide)[0];
  const nCases = Math.max(2, Math.round((90 * u) / largeurCase));
  const lieues = String(nCases * donnees.monde.carte.lieuesParCase).replace('.', ',');
  const longueur = nCases * largeurCase;
  const xRegle = pourEchelle.droite ? x1 - marge - 14 * u - longueur : x0 + marge + 14 * u;
  const regle = echelle(xRegle, y1 - marge - 10 * u, largeurCase, nCases, u, `${nCases} cases · ${lieues} lieues`);
  const banderole = cartouche((x0 + x1) / 2, y0 + 13.5 * u, largeurTitre, 17 * u, u, echapper(titre));
  const habillage = [
    boite(pourRose.x, pourRose.y - 0.2 * R, 1.1 * R, 1.3 * R),
    boite(xRegle + longueur / 2, y1 - marge - 12 * u, Math.max(longueur / 2, 45 * u), 12 * u),
    boite((x0 + x1) / 2, y0 + 12.5 * u, largeurTitre / 2 + 12 * u, 12.5 * u),
  ];

  // Les étiquettes : d'abord celles qui comptent (la ville, les missions), puis les lieux connus s'il reste de la place.
  const etiquettes = [];
  const prises = [...habillage, emprises[0], ...visibles.filter((k) => k.grand).map(({ p, e }) => boite(p.x, p.y - 7 * e, 13 * e, 14.5 * e))];
  const bord = 11 * u;
  const poser = (x, y, largeur, hauteur, force) => {
    const cx = Math.max(x0 + bord + largeur / 2, Math.min(x1 - bord - largeur / 2, x));
    const b = { x0: cx - largeur / 2, x1: cx + largeur / 2, y0: y - hauteur, y1: y + 0.3 * hauteur };
    if (!force && (b.y0 < y0 + bord || b.y1 > y1 - bord || [...prises, ...etiquettes].some((k) => touche(b, k)))) return null;
    etiquettes.push(b);
    return cx;
  };
  const largeurTexte = (nom, taille) => nom.length * taille * 0.56 * u;
  const yVille = vp.y + 9.5 * eVille + 11 * u;
  const nomVille = texte(poser(vp.x, yVille, largeurTexte(laVille, 17), 17 * u, true), yVille, 'nom-ville-monde', 17, echapper(laVille), 4);
  // Une mission de défense se joue sur place : son numéro s'affiche contre la ville.
  const ici = offres.get(monde.ville.id);
  // Le numéro d'une mission proposée, sur son sceau de cire.
  const sceau = (x, y, numero) => `${dessinSceau(x, y, 0.5 * u)}${texte(x, y + 4.3 * u, 'numero-offre', 12.5, numero, 0)}`;
  // Sous chaque lieu, une clairière de parchemin nu ; elle reste sous les routes, qu'elle ne doit pas cacher.
  let halos = '';
  const halo = (x, y, r) => {
    halos += `<ellipse class="halo-lieu" cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(0.8 * r)}"/>`;
    return '';
  };
  const ville = `<g class="ville-monde"><title>${echapper(laVille)}</title>${halo(vp.x, vp.y - 4 * eVille, (demiBourg + 6) * eVille)}${dessinBourg(etape, vp.x, vp.y + 3 * eVille, eVille)}${nomVille}${ici ? sceau(vp.x - (demiBourg + 6) * eVille, vp.y - 8 * eVille, ici) : ''}</g>`;
  const auBord = (p) => p.x < x0 + bord || p.x > x1 - bord || p.y < y0 + bord || p.y > y1 - bord;
  const lieux = visibles.map(({ l, p, n, ici: arrivee, grand, e }) => {
    const taille = grand ? 12.5 : 10;
    const largeur = largeurTexte(l.nom, taille);
    const dessous = p.y + 9 * e + (taille + 0.5) * u;
    const auDessus = p.y - 23 * e - 2 * u;
    let y = dessous;
    let x = !grand && auBord(p) ? null : poser(p.x, dessous, largeur, taille * u, false);
    if (x == null && grand) {
      // Sous le dessin la place est prise : l'étiquette passe au-dessus, ou reste dessous faute de mieux.
      x = poser(p.x, auDessus, largeur, taille * u, false);
      if (x == null) x = poser(p.x, dessous, largeur, taille * u, true);
      else y = auDessus;
    }
    const nom = x == null ? '' : texte(x, y, 'nom-lieu', taille, echapper(l.nom), grand ? 3.4 : 2.8);
    const cerne = arrivee ? `<circle class="cerne-but" cx="${f(p.x)}" cy="${f(p.y - 6 * e)}" r="${f(19 * e)}" style="stroke-width:${f(1.3 * u)}px;stroke-dasharray:${f(4 * u)} ${f(3 * u)}"/>` : '';
    return `<g class="lieu connu ${n ? 'offert' : ''} ${arrivee ? 'but' : ''}"><title>${echapper(l.nom)}</title>${halo(p.x, p.y - 5 * e, (grand ? 20 : 16) * e)}${cerne}${dessinLieu(l.type, p.x, p.y + 3 * e, e)}${n ? sceau(p.x - 17 * e, p.y - 13 * e, n) : ''}${nom}</g>`;
  }).reverse().join(''); // les lieux d'une mission en dernier, par-dessus leurs voisins

  // Les rivières (data/carte-du-monde.json, en lieues) et les chemins entre les lieux connus.
  const rivieres = (donnees.carteDuMonde.rivieres ?? []).map((riv) => ({ nom: riv.nom, cours: meandres(riv.cours.map(([x, y]) => px(depuisPixel(x, y, monde.taille))), TAILLE) }));
  const presDeLEau = (p) => rivieres.some(({ cours }) => cours.some((b, i) => i && ecartAuTroncon(p, cours[i - 1], b) < 0.8 * largeurCase));
  const eaux = rivieres.map((riv) => dessinRiviere(riv.cours, TAILLE, echapper(riv.nom))).join('');
  const parId = new Map([monde.ville, ...monde.lieux].map((l) => [l.id, l]));
  const connu = (id) => id === monde.ville.id || connus.has(id);
  const chemins = dessinChemins(donnees.carteDuMonde.routes.filter(([a, b]) => connu(a) && connu(b)).map(([a, b]) => [px(parId.get(a)), px(parId.get(b))]), u);

  // Les cases, rangée par rangée (celles du bas passent devant) : un lavis léger par terrain, puis les
  // reliefs à l'encre, sauf sous un lieu, sous une étiquette ou au bord de l'eau. Passé le voile, le
  // noir est plein : il n'y a rien à dessiner dessous.
  const sansDessin = [...emprises, ...etiquettes.map((k) => ({ x0: k.x0 - 0.3 * TAILLE, x1: k.x1 + 0.3 * TAILLE, y0: k.y0 - 0.5 * TAILLE, y1: k.y1 + 0.6 * TAILLE }))];
  const cases = [...monde.cases.values()].map((h) => ({ h, p: px(h) })).filter(({ p }) => dedans(p)).sort((a, b) => a.h.r - b.h.r || a.h.q - b.h.q);
  const fin = TAILLE / u > 9; // de loin, les petits traits ne se voient plus
  const voile = rayon + 4;
  let lavis = '';
  let mailles = '';
  let encre = '';
  for (const { h, p } of cases) {
    const sue = connue(h);
    if (!sue && distance(h, monde.ville) > voile) continue;
    const points = coins(p.x, p.y, TAILLE).map((k) => `${f(k.x)},${f(k.y)}`);
    lavis += `<polygon class="case t-${h.terrain}" points="${points.join(' ')}"><title>${sue ? echapper(terrains[h.terrain] ?? h.terrain) : 'Terres inconnues'}</title></polygon>`;
    if (sue) mailles += `M${points.join('L')}z`;
    if (!dessus(p, sansDessin) && !presDeLEau(p)) encre += dessinTerrain(h.terrain, h.q, h.r, p.x, p.y, TAILLE, fin);
  }

  // Les routes : un lit clair, des pointillés à l'encre, un point par case ; la route choisie montre le chemin déjà fait.
  const routes = (v?.routes ?? []).map((route, i) => {
    const choisie = v.route === i;
    const aChoisir = v.route == null;
    const pts = route.cases.map(px);
    const ligne = (liste) => liste.map((p) => `${f(p.x)},${f(p.y)}`).join(' ');
    const points = ligne(pts);
    const sort = choisie ? 'choisie' : aChoisir ? 'possible' : 'ecartee';
    const lit = sort === 'ecartee' ? '' : `<polyline points="${points}" class="route-lit" style="stroke-width:${f(7 * u)}px"/>`;
    const trait = `<polyline points="${points}" class="route ${sort}" style="stroke-width:${f((sort === 'ecartee' ? 1.4 : 2.4) * u)}px;stroke-dasharray:${sort === 'ecartee' ? `${f(1.5 * u)} ${f(4 * u)}` : `${f(5.5 * u)} ${f(4.5 * u)}`}"/>`;
    const fait = choisie && v.position > 0 ? `<polyline points="${ligne(pts.slice(0, v.position + 1))}" class="route-faite" style="stroke-width:${f(2.8 * u)}px"/>` : '';
    const etapes = sort === 'ecartee' ? '' : `<path class="route-etapes" d="${pts.slice(1, -1).map((p) => `M${f(p.x)} ${f(p.y)}h0`).join('')}" style="stroke-width:${f(4.6 * u)}px"/>`;
    // Ce que le groupe a trouvé sur chaque case franchie.
    const marques = choisie ? route.cases.map((k, j) => {
      if (!k.faite || k.genre === 'depart' || k.genre === 'arrivee') return '';
      const nom = glypheDe(ICONES[k.genre] ?? '');
      const p = pts[j];
      return `<g class="marque-case"><circle class="marque-fond${nom ? '' : ' vide'}" cx="${f(p.x)}" cy="${f(p.y)}" r="${f((nom ? 6.2 : 3) * u)}" style="stroke-width:${f(0.9 * u)}px"/>${nom ? glyphe(nom, p.x, p.y, 8.4 * u, 'marque-glyphe') : ''}</g>`;
    }).join('') : '';
    const titreRoute = `<title>Route ${i + 1}${COTES[i] ? `, ${COTES[i]}` : ''} · ${route.longueur} cases</title>`;
    if (!aChoisir) return `<g class="trace-route ${sort}">${titreRoute}${lit}${trait}${fait}${etapes}${marques}</g>`;
    // Le numéro de la route, vers son milieu, à l'écart des dessins de lieux.
    const rangs = pts.map((_, j) => j).slice(1, -1).sort((a, b) => Math.abs(a - pts.length / 2) - Math.abs(b - pts.length / 2));
    const milieu = pts[rangs.find((j) => !dessus(pts[j], emprises)) ?? Math.floor(pts.length / 2)];
    const numero = `<circle class="pastille-route" cx="${f(milieu.x)}" cy="${f(milieu.y)}" r="${f(7.5 * u)}" style="stroke-width:${f(1.1 * u)}px"/>${texte(milieu.x, milieu.y + 4.2 * u, 'numero-route', 12, i + 1, 0)}`;
    // Tant que la route est à choisir, son tracé se clique comme son bouton.
    return `<g class="trace-route ${sort}" ${action({ type: 'choisir-route', route: i })}>${titreRoute}${lit}${trait}${etapes}${numero}<polyline points="${points}" class="route-prise" style="stroke-width:${f(16 * u)}px"/></g>`;
  });
  // La route choisie passe par-dessus celle qu'on a écartée.
  const ordreRoutes = routes.map((r, i) => [r, v.route === i ? 1 : 0]).sort((a, b) => a[1] - b[1]).map(([r]) => r).join('');

  // Le pion du groupe, sur sa case.
  const lui = v && v.route != null ? px(v.routes[v.route].cases[v.position]) : null;
  const groupe = lui ? `<g class="groupe"><title>Le groupe, case ${v.position} sur ${v.routes[v.route].longueur}</title><circle class="groupe-onde" cx="${f(lui.x)}" cy="${f(lui.y)}" r="${f(9 * u)}" style="stroke-width:${f(1.2 * u)}px"/>${dessinPion(lui.x, lui.y + 1.5 * u, 1.05 * u)}</g>` : '';

  // Ce que montre la carte, dit en clair pour qui ne la voit pas.
  const resume = v && !v.routes.some((r) => r.longueur)
    ? `${laVille} : la mission se joue sur place, sans trajet.`
    : v
    ? `${laVille}, puis ${v.routes.length > 1 ? `${v.routes.length} routes` : 'une route'} vers ${monde.lieux.find((l) => l.id === but)?.nom ?? laVille}${v.route != null ? ` ; le groupe est à la case ${v.position} sur ${v.routes[v.route].longueur}` : ''}.`
    : `${laVille} au centre. Missions proposées : ${(c.offres ?? []).map((o, i) => `${i + 1}, ${o.lieu}`).join(' ; ') || 'aucune'}.`;

  // Le noir de l'inconnu, qui s'écarte le long des routes du trajet.
  const fond = `x="${f(x0)}" y="${f(y0)}" width="${f(large)}" height="${f(haut)}"`;
  const ouvertures = (v?.routes ?? []).filter((_, i) => v.route == null || v.route === i)
    .map((route) => `<polyline points="${route.cases.map(px).map((p) => `${f(p.x)},${f(p.y)}`).join(' ')}" fill="none" stroke="#000" stroke-width="${f(2.6 * largeurCase)}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  const masque = Number.isFinite(rayon) ? masqueDuConnu(fond, vp.x, vp.y, rayon, TAILLE, ouvertures) : '';
  const noir = masque ? `<rect class="noir" ${fond} mask="url(#carte-connu)"/>` : '';

  return `<svg class="plan-monde${v ? ' en-route' : ''}" viewBox="${f(x0)} ${f(y0)} ${f(large)} ${f(haut)}" role="img" aria-label="Carte du monde" aria-describedby="carte-resume" style="--u:${u.toFixed(3)}px;--trait:${Math.max(0.16 * TAILLE, 0.9 * u).toFixed(3)}px">
    <desc id="carte-resume">${echapper(resume)}</desc>${reserves(x0, y0, large, haut, TAILLE, u, masque)}
    <rect class="parchemin" ${fond} fill="url(#carte-parchemin)"><title>Terres inconnues</title></rect>
    <g class="taches" filter="url(#carte-flou)">${taches(x0, y0, large, haut)}</g>
    <g class="lavis" filter="url(#carte-lavis)">${lavis}</g><rect class="grain" ${fond} filter="url(#carte-grain)"/>
    <path class="mailles" d="${mailles}"/><g class="eaux">${eaux}${chemins}</g>
    <g class="encre" filter="url(#carte-plume)">${encre}</g>${halos}${noir}<g class="bords" filter="url(#carte-plume)">${bordBrule(x0, y0, large, haut, u)}</g><rect class="fibres" ${fond} filter="url(#carte-fibres)"/>
    <g class="routes">${ordreRoutes}</g>${lieux}${ville}${groupe}
    <rect class="ombre-bords" ${fond} fill="url(#carte-ombre)"/>
    <g class="habillage">${roseDesVents(pourRose.x, pourRose.y, R)}${regle}${cadre(x0, y0, large, haut, u)}${banderole}</g></svg>`;
}

const texteRecompense = (o) => [`${o.recompense.ecus} écus`, ...Object.entries(o.recompense.ressources ?? {}).map(([k, n]) => `${n} ${NOMS_RESSOURCES[k]}`)].join(', ');

/** Les effets d'une récompense d'objectif secondaire, en clair. */
function texteEffets(donnees, effets) {
  return (effets ?? []).map((e) => {
    if (e.ecus) return `${e.ecus} écus`;
    if (e.ressource) return Object.entries(e.ressource).map(([k, n]) => `${n} ${NOMS_RESSOURCES[k]}`).join(', ');
    if (e.recrue) return `${e.recrue} recrue${e.recrue > 1 ? 's' : ''}`;
    if (e.objet) return nomObjet(donnees, e.objet);
    return '';
  }).filter(Boolean).join(', ');
}

/** La règle spéciale et l'objectif secondaire d'une mission, une ligne chacun. */
function lignesSpeciales(mission, donnees) {
  const r = mission.regle;
  const o = mission.objectifSecondaire;
  return `${r ? `<p class="special">${info(echapper(r.icone ?? ICONE.regle), `<strong>${echapper(r.nom)}</strong> : ${echapper(r.texte)}`, 'Règle spéciale de la mission')}</p>` : ''}${o ? `<p class="special">${info(ICONE.objectif, `<strong>${echapper(o.nom)}</strong> : ${echapper(o.texte)} · ${echapper(texteEffets(donnees, o.recompense))}, +${donnees.monde.objectifsSecondaires.xp} XP chacun`, 'Objectif secondaire, facultatif')}</p>` : ''}`;
}

/** Relais des éclaireurs niveau 2 : la menace de la bande, en points, pour le groupe de référence. */
function ligneDetails(o, donnees) {
  const ref = o.ennemis.reference ?? donnees.monde.difficulte.reference;
  return infos(info(ICONE.ennemis, `menace ${o.ennemis.budget} points, pour ${ref.champions} champions et ${ref.suivants} suivants`, 'Relais des éclaireurs : la force de la bande ennemie. La mission 1 en compte environ ' + donnees.monde.difficulte.budgetDeBase + '.'));
}

/** L'ennemi juré qui mène la bande : son nom, son titre et celui qu'il cherche. */
function ligneRival(c, mission, donnees) {
  const r = rivalDe(c, mission.ennemis.rival);
  if (!r) return '';
  const cible = c.personnages.find((p) => p.id === r.cible);
  return `<p class="special rival">${info(ICONE.rival, `<strong>${echapper(nomComplet(r))}</strong>, ${echapper(titreDe(donnees, r))}${cible ? ` · il en veut à ${echapper(cible.nom)}` : ''}`, portrait(donnees, c, r))}</p>`;
}

/** Le palier d'une quête : { id, nom, niveaux, avis }, du moteur et des données. */
function palierDe(donnees, id) {
  const quete = donnees.monde.paliers.liste.find((k) => k.id === id) ?? donnees.monde.paliers.liste[0];
  return { ...donnees.apresMission.niveaux.paliers.find((k) => k.id === quete.id), avis: quete.avis, xp: quete.xp };
}

function carteOffre(o, i, etat, donnees, details, groupe, personne) {
  const type = donnees.monde.types[o.typeId];
  const p = palierDe(donnees, o.palier);
  const ecart = donnees.apresMission.niveaux.paliers.findIndex((k) => k.id === p.id) - donnees.apresMission.niveaux.paliers.findIndex((k) => k.id === groupe.id);
  const avis = ecart > 0 ? `<p class="avis-quete">${ecart > 1 ? 'Bien au-dessus' : 'Au-dessus'} du niveau du groupe. ${echapper(p.avis)}</p>` : '';
  return `<div class="offre-mission palier-${p.id}">
    <div class="palier-quete"><span>${echapper(p.nom)}</span> niveaux ${p.niveaux[0]} à ${p.niveaux[1]}</div>
    <h4><span class="numero">${i + 1}</span> ${type?.icone ?? ''} ${echapper(o.nom.split(' · ')[0])}</h4>
    <p class="but">${echapper(o.objectif)}</p>
    ${infos(info(ICONE.lieu, `${echapper(o.lieu)} · ${echapper(o.quartier ?? donnees.monde.carte.terrains[o.terrain] ?? o.terrain)}`, 'Où l\'on se bat'), info(ICONE.distance, o.distance ? `${o.distance} cases` : 'sans trajet'), info(ICONE.ennemis, echapper(bandeDe(donnees, o.ennemis.bande)?.nom ?? o.ennemis.bande), 'Qui on affronte'))}
    ${infos(info(ICONE.recompense, echapper(texteRecompense(o)), 'Récompense de la mission, avec le butin'), p.xp ? info(ICONE.xp, `+${p.xp} XP pour l'objectif`) : '', o.fondation ? '' : info(ICONE.delai, `jusqu'à la mission ${o.expire}`, 'Dernière mission pour laquelle on peut la prendre'))}
    ${avisDePrime(donnees, o.ennemis.bande)}${avis}${details ? ligneDetails(o, donnees) : ''}
    ${ligneRival(etat.campagne, o, donnees)}${lignesSpeciales(o, donnees)}
    <button type="button" ${personne ? 'disabled title="Personne ne peut partir"' : action({ type: 'choisir-mission', offre: o.id })}>Partir pour cette mission</button></div>`;
}

function panneauOffres(etat, donnees) {
  const c = etat.campagne;
  const details = aCode(donnees, c.ville, 'details');
  const groupe = palierDuGroupe(donnees, partants(c));
  const personne = !partants(c).length;
  const cartes = (c.offres ?? []).map((o, i) => carteOffre(o, i, etat, donnees, details, groupe, personne)).join('');
  // Les routes qu'une nation hostile ferme, dites par le Relais des éclaireurs niveau 2.
  const fermes = details ? [...lieuxFermes(donnees, c)].map((id) => carteDuMonde(donnees).lieux.find((l) => l.id === id)?.nom ?? id) : [];
  const avis = details && fermes.length ? `<p class="discret">Routes fermées par une nation hostile : ${fermes.map(echapper).join(', ')}.</p>` : '';
  const retour = etat.apres?.etape === 'ville' ? `<button type="button" class="secondaire retour-ville" ${action({ type: 'retour-ville' })}>Revenir en ville</button>` : '';
  return `${htmlSecours(etat)}<section><h3>Missions proposées</h3>
    ${retour}${personne ? '<p class="avis-quete">Personne ne peut partir : un suivant promu en ville ou un volontaire débloque la situation.</p>' : ''}
    <p class="discret">Le groupe est au niveau ${groupe.moyenne.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} en moyenne : ${echapper(groupe.nom.toLowerCase())}. Il peut tenter n'importe quelle quête.</p>
    ${cartes || '<p class="discret">Aucune mission pour l\'instant.</p>'}${avis}
    <p class="discret">Le trajet se fait case par case : explorations, découvertes, objets, rencontres et petits combats en route. Le retour se fait seul.</p></section>
    ${htmlComposition(etat, donnees)}`;
}

function panneauRoutes(etat) {
  const v = etat.campagne.voyage;
  return `<section><h3>${echapper(v.mission.nom)} : deux routes possibles</h3>
    <div class="options">${v.routes.map((r, i) => `<button type="button" class="secondaire option" ${action({ type: 'choisir-route', route: i })}>Route ${i + 1}, ${COTES[i] ?? ''} · ${r.longueur} cases</button>`).join('')}</div>
    <p class="discret">Ce que cachent les cases se découvre en avançant.</p></section>`;
}

/** Quelqu'un qui peut s'avancer : son portrait, son nom, ses chances. */
function boutonActeur(c, choix, a, detail) {
  const p = c.personnages.find((k) => k.id === a.id);
  return `<button type="button" class="acteur" ${action({ type: 'repondre', option: choix.i, perso: a.id })} style="--joueur-couleur: ${couleurSiege(p.siege)}"><canvas width="96" height="96" aria-hidden="true" data-portrait-perso="${p.id}"></canvas><span><b>${echapper(p.nom)}</b><small>${detail}</small></span></button>`;
}

/** Les volontaires d'un choix : les mieux placés, et les autres repliés. */
function listeActeurs(c, choix, detail) {
  const boutons = choix.acteurs.map((a) => boutonActeur(c, choix, a, detail(a)));
  const reste = boutons.slice(VOLONTAIRES);
  return `<div class="acteurs">${boutons.slice(0, VOLONTAIRES).join('')}</div>${reste.length ? `<details class="autres-acteurs"><summary>Quelqu'un d'autre (${reste.length})</summary><div class="acteurs">${reste.join('')}</div></details>` : ''}`;
}

/**
 * Une rencontre. Trois sortes de choix : ceux que la classe, la capacité ou l'objet de quelqu'un
 * ouvre (il s'en charge, sans jet) ; les tests, où le groupe désigne qui s'avance ; les autres.
 */
function htmlSituation(c, { id }, donnees) {
  const s = donnees.rencontres.situations.find((k) => k.id === id);
  const choix = choixDeSituation(donnees, c, id);
  const ouverts = choix.filter((k) => !k.raison);
  const rang = (k) => (k.role ? 0 : k.test ? 1 : 2);
  const lignes = ouverts.toSorted((a, b) => rang(a) - rang(b) || a.i - b.i).map((k) => {
    if (k.role) {
      const p = c.personnages.find((q) => q.id === k.acteurs[0].id);
      const texte = echapper(k.texte).replaceAll('{acteur}', k.acteurs.length > 1 ? "L'un des vôtres" : echapper(p.nom));
      return `<div class="choix-role"><p>${texte}</p>${listeActeurs(c, k, (a) => `${echapper(c.personnages.find((q) => q.id === a.id).metier)} · sans jet`)}</div>`;
    }
    if (k.test) {
      const detail = (a) => `${NOMS_CARAC[k.test]} ${a.test.valeur}${a.test.metier ? ' (du métier)' : ''} · <em class="${a.test.chance >= 0.65 ? 'bon' : a.test.chance >= 0.4 ? 'moyen' : 'mauvais'}">${Math.round(a.test.chance * 100)} %</em>`;
      return `<div class="choix-test"><p>${echapper(k.texte)}. <span class="discret">Qui s'avance ?</span></p>${listeActeurs(c, k, detail)}</div>`;
    }
    return `<button type="button" class="secondaire option" ${action({ type: 'repondre', option: k.i })}>${echapper(k.texte)}</button>`;
  }).join('');
  const fermes = [...new Set(choix.filter((k) => k.raison).map((k) => k.role))];
  return `<div class="choix-a-faire situation"><p class="situation-texte">${echapper(s.texte)}</p><div class="options">${lignes}</div>
    ${fermes.length ? `<p class="discret">🔒 D'autres voies existent, avec : ${fermes.map(echapper).join(' ; ')}.</p>` : ''}</div>`;
}

function panneauTrajet(etat, donnees) {
  const c = etat.campagne;
  const v = c.voyage;
  const route = v.routes[v.route];
  // La dernière case se lit en grand, au-dessus de ce qu'il y a à faire ; les autres dessous, la plus récente d'abord.
  const passees = route.cases.slice(1, v.position + 1).map((k, i) => ({ titre: `<span class="icone-case">${ICONES[k.genre] ?? ''}</span> Case ${i + 1} · ${echapper(donnees.monde.carte.terrains[k.terrain] ?? k.terrain)}`, texte: echapper(k.texte ?? '') })).reverse();
  let geste;
  if (!partants(c).length) geste = `<div class="choix-a-faire"><p><strong>Plus personne ne tient debout.</strong> Il faut rentrer en ville soigner les blessés.</p><button type="button" ${action({ type: 'demi-tour' })}>Rentrer en ville</button></div>`;
  else if (v.situation) {
    geste = htmlSituation(c, v.situation, donnees);
  } else if (v.duel) {
    const cfg = donnees.monde.duel;
    geste = `<div class="choix-a-faire"><p><strong>🤺 Duel</strong></p>${infos(info('⚔️', 'Qui affronte seul le meneur de la bande ?'), info('🏆', `gagné : ${cfg.ecus} écus et ${cfg.xp} XP`), info('💀', 'perdu : il ne combat plus de ce trajet'))}
      <div class="options">${partants(c).map((p) => `<button type="button" class="secondaire option" ${action({ type: 'duel', perso: p.id })}>${echapper(p.nom)} <span class="discret">${echapper(p.metier)} · MÊL ${p.profil.MEL} · FOR ${p.profil.FOR} · PV ${p.profil.PV}</span></button>`).join('')}
      <button type="button" class="secondaire option" ${action({ type: 'refuser-duel' })}>Refuser <span class="discret">(menace de l'arrivée +${Math.round((cfg.refus - 1) * 100)} %)</span></button></div></div>`;
  } else if (v.combatEnAttente) geste = `<button type="button" ${action({ type: 'combattre' })}>Combattre</button>`;
  else if (v.position >= route.longueur && v.pret) geste = `<button type="button" ${action({ type: 'combattre' })}>Livrer le combat de la mission</button>`;
  else geste = `<button type="button" ${action({ type: 'avancer' })}>Avancer d'une case</button>`;
  const blesses = v.tombes.map((id) => c.personnages.find((p) => p.id === id)?.nom).filter(Boolean);
  const trouve = [v.butin ? `${v.butin} écus` : '', ...v.objets.map((id) => htmlObjet(donnees, id))].filter(Boolean).join(', ');
  return `<section><h3>${echapper(v.mission.nom)}</h3>
    ${infos(info(ICONE.distance, `case ${v.position} sur ${route.longueur}`), info(ICONE.groupe, `${c.personnages.filter((p) => p.etat === 'actif' && (p.role !== 'suivant' || p.champion) && !v.tombes.includes(p.id)).length} en état de combattre`))}
    ${ligneRival(c, v.mission, donnees)}${lignesSpeciales(v.mission, donnees)}
    ${passees.length ? `<div class="derniere-case"><p class="discret">${passees[0].titre}</p>${passees[0].texte ? `<p>${passees[0].texte}</p>` : ''}</div>` : `<p class="discret">${route.longueur ? `Le groupe quitte ${echapper(carteDuMonde(donnees).ville.nom)}.` : `Le groupe se poste aux abords de ${echapper(carteDuMonde(donnees).ville.nom)} : pas de trajet.`}</p>`}
    ${geste}
    <details class="demi-tour"><summary>Faire demi-tour</summary><p class="discret">La mission est abandonnée et compte comme perdue. Le groupe rentre en ville avec ce qu'il a trouvé ; les blessés sont soignés.</p>
      <button type="button" class="secondaire option" ${action({ type: 'demi-tour' })}>Rentrer en ville sans combattre</button></details>
    ${blesses.length ? `<p class="detail">${info(ICONE.blesse, `Blessés en route, hors du combat jusqu'au retour : ${blesses.map(echapper).join(', ')}`)}</p>` : ''}
    ${trouve ? `<p class="discret">${info(ICONE.trouve, `Trouvé en route, à partager au retour : ${trouve}`)}</p>` : ''}
    ${passees.length > 1 ? `<h4 class="titre-trajet">Plus tôt sur la route</h4><ol class="trajet">${passees.slice(1).map((k) => `<li>${k.titre} : ${k.texte}</li>`).join('')}</ol>` : ''}</section>`;
}

/** L'écran entier de la carte du monde. */
export function htmlMonde(etat, donnees) {
  const v = etat.campagne.voyage;
  const panneau = !v ? panneauOffres(etat, donnees) : v.route == null ? panneauRoutes(etat) : panneauTrajet(etat, donnees);
  return `<header class="apres-tete"><h2>Carte du monde</h2><p class="etapes">mission ${etat.campagne.numero + (v ? 0 : 1)}</p></header>
    <div class="monde">${plan(etat, donnees)}<div class="panneau-monde">${panneau}</div></div>`;
}
