// Figures dessinées : chaque archétype, chaque type d'ennemi et chaque créature a son personnage,
// peint sur un canvas 2D à partir de data/skins.json. Ce fichier choisit le skin, ses couleurs et sa
// variation, puis peint la figure en pied ou en portrait. Les humanoïdes sont à l'encre illustrée
// (personnage.js, direction arrêtée le 22 décembre) ; les bêtes et les monstres gardent leur tracé
// et reçoivent le même lavis. L'arme tenue est celle de l'équipement. Rien n'est copié d'un jeu
// existant : tout est tracé ici. Aucune règle : seulement du dessin.

import { nuancer, melanger } from './couleurs.js';
import { OS, BOIS, TAU, eclairer, forme, ell, poly, membre, filet } from './trace.js';
import { quadrupede, araignee } from './betes.js';
import { peindreMonstre } from './figures-monstres.js';
import { toile, Illustre, finir } from './encre.js';
import { ARMES } from './attirail.js';
import { decrire, dessinerHumanoide, reperesDe } from './personnage.js';

/** La toile d'une figure, en unités : un humain debout mesure 100 unités, pieds en (piedsX, piedsY). */
export const TOILE = { largeur: 160, hauteur: 200, piedsX: 80, piedsY: 186, unite: 100 };

/** Un humanoïde est dessiné dans ses propres unités : un humain y mesure 181, la toile en compte 100. */
const K = TOILE.unite / 181;

/** Un nombre entier stable tiré d'un texte. */
export function hacherTexte(texte = '') {
  let h = 2166136261;
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Le rang d'un personnage numéroté parmi ceux de son nom : « Pillard 1 » vaut 0, « Pillard 2 » vaut 1 ; sans numéro, 0. */
const rangDe = (u) => Math.max(0, Number(u.nom?.match(/(\d+)$/)?.[1] ?? 1) - 1);
/** Ceux qui viennent à plusieurs sous le même nom : les ennemis, et ce qu'un champion appelle. */
const enNombre = (u) => u.camp === 'ennemis' || u.role === 'invocation';

/**
 * Le skin d'un personnage : celui de son archétype, sinon celui par défaut de son camp. Les ennemis
 * d'un même type ne se ressemblent pas : le premier garde l'allure du skin, chacun des suivants prend
 * une de ses `variantes` (skins.json), à tour de rôle.
 */
export function skinDe(skins, u) {
  const id = skins.skins[u.archetype] ? u.archetype : u.camp === 'ennemis' ? skins.defauts.ennemi : skins.defauts.joueur;
  let skin = { id, ...skins.skins[id] };
  const autres = skin.variantes ?? [];
  const variante = autres.length && enNombre(u) ? rangDe(u) % (autres.length + 1) : 0;
  if (variante) skin = { ...skin, ...autres[variante - 1], variante };
  return u.apparence ? { ...skin, extras: extrasChoisis(skins, skin, u.apparence) } : skin;
}

/** Les accessoires d'un skin, avec la coupe et la barbe choisies à la création (skins.json, apparence). */
function extrasChoisis(skins, skin, { coupe, barbe }) {
  let extras = skin.extras ?? [];
  for (const [liste, id] of [[skins.apparence.coupes, coupe], [skins.apparence.barbes, barbe]]) {
    const choisi = liste.find((k) => k.id === id);
    if (!choisi) continue;
    const famille = liste.flatMap((k) => k.extras);
    extras = [...extras.filter((x) => !famille.includes(x)), ...choisi.extras];
  }
  return extras;
}

/**
 * Ce qui se choisit vraiment pour une classe (pas de coupe sous un voile, ni de peau pour un
 * homme-lézard) et, dans `defaut`, la coupe et la barbe qu'elle porte quand rien n'est choisi.
 */
export function choixVisibles(skins, archetype) {
  const skin = skins.skins[archetype] ?? {};
  const visage = !['lezard', 'cagoule'].includes(skin.tete);
  const barbe = skins.apparence.barbes.find((k) => k.extras.some((x) => skin.extras?.includes(x)));
  return {
    etoffe: skin.teinture !== false, peau: !skin.peau && visage, cheveux: visage, coupe: visage && skin.tete !== 'voile', barbe: visage,
    defaut: { coupe: skin.tete === 'oreilles' ? 'longue' : 'courte', barbe: barbe?.id ?? 'rase' },
  };
}

/**
 * La variation de couleurs d'un personnage (0 à nombre - 1 ; 0 = les couleurs du skin telles
 * qu'écrites). Les ennemis numérotés d'un même type prennent chacun la suivante (« Pillard 1 » la
 * première, « Pillard 2 » la deuxième) ; un personnage du groupe garde la sienne toute la campagne,
 * tirée de son visage (fixé à sa création, même si on le renomme).
 */
export function variationDe(skins, u) {
  const n = skins.variations.nombre;
  if (Number.isInteger(u.apparence?.etoffe)) return u.apparence.etoffe % n;
  if (Number.isInteger(u.variation)) return ((u.variation % n) + n) % n;
  if (enNombre(u)) return rangDe(u) % n;
  return hacherTexte(u.visage ?? `${u.nom}|${u.surnom ?? ''}`) % n;
}

/** Les couleurs d'un skin pour une variation donnée, avec la peau et les cheveux choisis s'il y en a. */
export function paletteDe(skins, skin, variation = 0, apparence = null) {
  const V = skins.variations;
  const table = V[skin.nuances ?? 'etoffes'];
  const teinte = table.teintes[variation % table.teintes.length];
  const clarte = table.clartes[Math.floor(variation / table.teintes.length) % table.clartes.length];
  const d = skins.defauts.couleurs;
  const de = (nom) => skin[nom] ?? d[nom];
  return {
    tissu: nuancer(de('tissu'), teinte, clarte),
    accent: nuancer(de('accent'), -teinte * 0.5, clarte * 0.5),
    cuir: nuancer(de('cuir'), teinte * 0.2, clarte * 0.4),
    metal: de('metal'),
    jambes: nuancer(de('jambes'), teinte * 0.3, clarte * 0.3),
    pelage: nuancer(de('pelage'), teinte, clarte),
    peau: skin.peau ? nuancer(skin.peau, teinte * 0.25, clarte * 0.5) : V.peaux[apparence?.peau] ?? V.peaux[(variation * 7 + 3) % V.peaux.length],
    cheveux: V.cheveux[apparence?.cheveux] ?? skin.cheveux ?? V.cheveux[(variation * 5 + 1) % V.cheveux.length],
  };
}

/** Ce qui change le dessin d'un personnage : skin, variation, équipement. */
export function cleDeFigure(skins, u) {
  const a = u.apparence;
  const skin = skinDe(skins, u);
  return `${skin.id}.${skin.variante ?? 0}|${variationDe(skins, u)}${a ? `|${[a.peau, a.cheveux, a.coupe, a.barbe].join('.')}` : ''}|${(u.equipement ?? []).join('+')}${u.monstre?.brisees ? `|${u.monstre.brisees}` : ''}`;
}

// ---------- Le mannequin d'entraînement ----------

function mannequin(ctx, c) {
  const toile = melanger(c.tissu, OS, 0.35);
  membre(ctx, [[-11, -1], [11, -1]], 3.6, BOIS);
  membre(ctx, [[0, -1], [0, -66]], 3.6, BOIS);
  membre(ctx, [[-23, -50], [23, -50]], 3.2, BOIS);
  for (const x of [-23, 23]) for (const a of [-0.5, 0, 0.5]) filet(ctx, [[x, -50], [x + Math.sign(x) * 6, -50 + a * 9]], 1.3, '#c9a94a');
  const pts = [[-14, -56], [14, -56], [12, -24]];
  for (let i = 1; i < 6; i++) pts.push([12 - i * 4, -24 + (i % 2 ? 5 : 0)]);
  pts.push([-12, -24]);
  forme(ctx, poly(ctx, pts), c.tissu, { decal: 4 });
  for (const x of [-6, 0, 6]) filet(ctx, [[x, -22], [x - 1, -13]], 1.3, '#c9a94a');
  forme(ctx, ell(ctx, 0, -68, 10, 10.5), toile, { decal: 3 });
  for (const x of [-4, 4]) {
    filet(ctx, [[x - 1.8, -71.8], [x + 1.8, -68.2]], 1.4);
    filet(ctx, [[x + 1.8, -71.8], [x - 1.8, -68.2]], 1.4);
  }
  filet(ctx, [[-4, -63], [4, -63]], 1.4);
  for (const x of [-3, 0, 3]) filet(ctx, [[x, -64.5], [x, -61.5]], 1.1);
  forme(ctx, () => {
    ctx.beginPath();
    ctx.ellipse(0, -73, 10.5, 9.5, 0, Math.PI, TAU);
    ctx.closePath();
  }, c.metal, { decal: 3 });
  forme(ctx, ell(ctx, 0, -73, 15, 2.8), c.metal, { decal: 2 });
  filet(ctx, [[-9, -58], [9, -57]], 3.4, c.accent);
  return { tete: { x: 0, y: -68, r: 11 } };
}

// ---------- Entrées ----------

/** Les armes que le dessin connaît (les autres se dessinent comme un gourdin). */
export const ARMES_DESSINEES = Object.keys(ARMES);

/** Une bête, un monstre ou le mannequin, dans l'ancien tracé. Rend la place de sa tête. */
function peindreBete(ctx, skin, c, brisees = 0) {
  if (skin.genre === 'monstre') return peindreMonstre(ctx, skin, c, brisees);
  if (skin.genre === 'mannequin') return mannequin(ctx, c);
  return skin.espece === 'araignee' ? araignee(ctx, skin, c) : quadrupede(ctx, skin, c);
}

/** Pose sur `ctx` une image peinte hors champ : le lavis, le grain, les liserés, le contour, puis ses lueurs. */
export function poser(ctx, image, lueurs, e) {
  finir(ctx, image, e);
  if (!lueurs) return;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(lueurs, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}

/**
 * Peint un personnage sur une toile de TOILE.largeur × TOILE.hauteur unités (multipliées par
 * `echelle`), posée à l'origine de `ctx`. sens : 1 s'il regarde à droite, -1 à gauche. couche :
 * étendu au sol (à terre, sonné). pose : « repos », « attaque » ou « blesse ». vue : « face » ou « dos ».
 */
export function peindreFigure(ctx, skins, u, { echelle = 1, sens = 1, couche = false, pose = 'repos', vue = 'face' } = {}) {
  const skin = skinDe(skins, u);
  const c = paletteDe(skins, skin, variationDe(skins, u), u.apparence);
  const taille = skin.taille ?? 1;
  const image = toile(Math.round(TOILE.largeur * echelle), Math.round(TOILE.hauteur * echelle));
  const x = image.getContext('2d');
  // Les pieds à l'origine ; un personnage tourné vers la gauche est le même, retourné.
  x.setTransform(echelle * sens, 0, 0, echelle, (sens > 0 ? TOILE.piedsX : TOILE.largeur - TOILE.piedsX) * echelle, TOILE.piedsY * echelle);
  if (skin.genre === 'humanoide') {
    const d = decrire(skins, skin, c, u.equipement ?? []);
    const lueurs = toile(image.width, image.height);
    const S = new Illustre(x, d.couleurs, sens);
    S.halo = lueurs.getContext('2d');
    x.scale(K * taille, K * taille);
    if (couche) S.dans(-48 / K, -13 / K, 90, () => dessinerHumanoide(S, d, { vue }));
    else dessinerHumanoide(S, d, { pose, vue });
    poser(ctx, image, lueurs, echelle * K * taille);
    return;
  }
  eclairer(sens);
  x.scale(taille, taille);
  if (!couche && pose !== 'repos') {
    // Une bête bondit (le corps levé vers l'avant) ou se cabre sous le coup.
    x.translate(pose === 'attaque' ? 7 : -5, pose === 'attaque' ? -3 : 0);
    x.rotate(pose === 'attaque' ? -0.16 : 0.13);
  }
  peindreBete(x, skin, c, u.monstre?.brisees);
  eclairer(1);
  poser(ctx, image, null, echelle * 0.5 * taille);
}

/** Peint le portrait d'un personnage (sa tête et ses épaules) dans un carré de `cote` pixels. */
export function peindrePortrait(ctx, skins, u, cote) {
  const skin = skinDe(skins, u);
  const c = paletteDe(skins, skin, variationDe(skins, u), u.apparence);
  const image = toile(cote, cote);
  const x = image.getContext('2d');
  if (skin.genre === 'humanoide') {
    const d = decrire(skins, skin, c, u.equipement ?? []);
    const { tete, rayon } = reperesDe(d);
    // Le visage emplit le cadre ; un grand chapeau en sort, comme sur un médaillon.
    const cadre = rayon * 3.7;
    const k = cote / cadre;
    x.setTransform(k, 0, 0, k, -(tete[0] + rayon * 0.3 - cadre / 2) * k, -(tete[1] - rayon * 0.2 - cadre / 2) * k);
    const lueurs = toile(cote, cote);
    const S = new Illustre(x, d.couleurs, 1);
    S.halo = lueurs.getContext('2d');
    dessinerHumanoide(S, d);
    poser(ctx, image, lueurs, k);
    return;
  }
  // Un premier passage hors champ donne la place de la tête ; le second la cadre.
  x.save();
  x.beginPath();
  x.rect(0, 0, 0, 0);
  x.clip();
  const { tete: T } = peindreBete(x, skin, c, u.monstre?.brisees);
  x.restore();
  const zoom = cote / (T.r * 4);
  x.translate(cote / 2, cote * 0.5);
  x.scale(zoom, zoom);
  x.translate(-T.x - T.r * 0.15, -T.y);
  eclairer(1);
  peindreBete(x, skin, c, u.monstre?.brisees);
  poser(ctx, image, null, zoom * 0.5);
}
