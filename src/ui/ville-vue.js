// La vue de la ville à l'écran : une toile peinte à l'encre (src/render/ville/), et par-dessus ce qui se
// lit et se clique : le nom de la ville, le nom de chaque quartier, une zone par bâtiment, les trophées, le
// bouton de l'heure. Chaque zone garde l'accroche `data-quartier` : un clic ouvre le panneau du quartier
// (src/ui/app.js). Ici aucune règle : la description vient de src/ui/ville.js.

import { GLYPHES, svgIcone } from '../render/icones.js';
import { composerVille } from '../render/ville/scene.js';
import { preparerVille, peindreVignette, HEURES } from '../render/ville/peinture.js';
import { batisseDe } from '../render/ville/batisses.js';
import { OBJETS } from '../render/ville/objets.js';
import { toile } from '../render/encre.js';
import { echapper } from './forme.js';

// Les scènes composées par le dernier écran, retrouvées par la toile au moment de peindre.
const SCENES = new Map();
// Les scènes déjà peintes (les dernières), pour ne pas repeindre à chaque geste du joueur.
const PEINTES = new Map();
const garder = (table, cle, valeur, max) => { table.delete(cle); table.set(cle, valeur); while (table.size > max) table.delete(table.keys().next().value); return valeur; };
/** L'heure voulue par le joueur pour la session, sinon celle du retour de mission. */
let heureChoisie = null;
const heureDe = (vue) => heureChoisie ?? vue.dataset.heure ?? 'nuit';
const SAISONS = { printemps: 'printemps', ete: 'été', automne: 'automne', hiver: 'hiver' };

/** Un crâne selon la bête : cornes, crocs, bec, plusieurs têtes ou ronces. */
const CRANES = {
  cornes: '<path d="M-7 -6Q-15 -8 -14 -18Q-9 -12 -5 -11zM7 -6Q15 -8 14 -18Q9 -12 5 -11z"/>',
  crocs: '<path d="M-5 4l1.5 8 2 -7zM5 4l-1.5 8 -2 -7z"/>',
  bec: '<path d="M-4 1L0 14L4 1z"/>',
  tetes: '<path d="M-17 -2a4.5 5 0 0 1 9 0l-2 7h-5zM8 -2a4.5 5 0 0 1 9 0l-2 7h-5z"/>',
  ronces: '<path d="M-8 -8l-6 -6 2 9zM8 -8l6 -6 -2 9zM0 -12l-2 -9 5 8z"/>',
};
/** Une tête rapportée d'une traque, sur son écu. */
const trophee = (t, style) => `<span class="trophee" style="${style}" title="${echapper(t.bulle)}"><svg viewBox="-20 -26 40 50" aria-hidden="true"><path d="M-15 -17H15V4Q12 17 0 21Q-12 17 -15 4Z" fill="#3a2a1c" stroke="#0a0807" stroke-width="1.7"/><path d="M-12 -14H12V3Q10 13 0 17Q-10 13 -12 3Z" fill="#6e241e" stroke="#0a0807" stroke-width="1.1"/><g fill="#cfc4a6" stroke="#0a0807" stroke-width="1.1" transform="scale(0.8)">${CRANES[t.crane] ?? CRANES.crocs}<path d="M-8 -3Q-8 -12 0 -12Q8 -12 8 -3Q8 2 5 4V8H-5V4Q-8 2 -8 -3Z"/></g><circle cx="-2.6" cy="-2.6" r="1.9" fill="#0a0807"/><circle cx="2.6" cy="-2.6" r="1.9" fill="#0a0807"/></svg></span>`;

/**
 * La vue de la ville. `v` décrit ce qu'il faut montrer, sans règle : { nom, nomRang, rang, ouvert, numero, murs :
 * « rien », « bois » ou « pierre », pieux, site, saison, etendard { fond, signe, glyphe } ou rien, groupe (les
 * personnages à montrer autour du feu), zones : { id : { titre, lignes, batiments : [{ id, nom, bulle, classe,
 * niveau, ameliorable }] } }, tombes : [{ champion }], trophees : [{ crane, bulle }] }.
 */
export function vueVille(v) {
  const scene = composerVille(v), { cadre, reperes } = scene, id = String(SCENES.size ? [...SCENES.keys()].at(-1) * 1 + 1 : 1);
  garder(SCENES, id, scene, 4);
  const pc = (n) => `${Math.round(n * 100) / 100}%`, px = (x) => pc(((x - cadre.x) / cadre.l) * 100), py = (y) => pc(((y - cadre.y) / cadre.h) * 100);
  const zones = Object.entries(v.zones).map(([nom, z]) => {
    const ouverte = v.ouvert === nom, etat = z.lignes.join(' · ');
    const ici = reperes.parcelles.filter((p) => p.zone === nom).map((p) => {
      const marque = p.classe === 'possible' ? svgIcone('marteau', 'marque') : p.classe === 'endommage' ? svgIcone('eclat', 'marque degats') : p.ameliorable ? svgIcone('haut', 'marque') : '';
      return `<span class="parcelle ${p.classe ?? 'fond'}${p.ameliorable ? ' ameliorable' : ''}" data-quartier="${echapper(nom)}"${p.id ? ` data-batiment="${echapper(p.id)}"` : ''} title="${echapper(p.bulle ?? `${z.titre} : ${etat}`)}" style="left:${px(Math.max(p.x0, cadre.x))};top:${py(p.y0)};width:${pc(((Math.min(p.x1, cadre.x + cadre.l) - Math.max(p.x0, cadre.x)) / cadre.l) * 100)};height:${pc(((p.y1 - p.y0) / cadre.h) * 100)};z-index:${Math.round(p.y1 / 10)}">${marque}</span>`;
    }).join('');
    const n = reperes.noms[nom];
    return `<div class="zone${ouverte ? ' ouverte' : ''}">${ici}<button type="button" class="etiquette" data-quartier="${echapper(nom)}" aria-pressed="${ouverte}" title="${echapper(etat)}" style="left:${px(n.x)};top:${py(n.y)}"><b>${echapper(z.titre)}</b><small>${echapper(etat)}</small></button></div>`;
  }).join('');
  const trophees = reperes.trophees.map((t) => trophee(t, `left:${px(t.x)};top:${py(t.y)}`)).join('');
  const heure = v.numero % 2 ? 'nuit' : 'cendre';
  return `<div class="vue-ville etape-${scene.etape}" data-scene="${id}" data-heure="${heure}" style="aspect-ratio:${cadre.l} / ${cadre.h}">
    <canvas class="toile-ville" aria-hidden="true"></canvas><canvas class="vie-ville" aria-hidden="true"></canvas>
    ${zones}${trophees}
    <div class="cartouche-ville"><b>${echapper(v.nom)}</b><small>${echapper(v.nomRang)} · ${SAISONS[v.saison] ?? ''}</small></div>
    <button type="button" class="heure-ville" data-heure-ville aria-label="Changer l'heure de la vue" title="Voir la ville à l'autre heure"></button>
  </div>`;
}

/** La légende, sous la vue : les mêmes marques que sur le dessin. */
export function legendeVille() {
  const pastille = (nom, classe = '') => `<i class="pastille-legende ${classe}" aria-hidden="true">${svgIcone(nom, 'marque')}</i>`;
  return `<p class="legende-ville"><span><i class="friche" aria-hidden="true"></i>piquets et corde : pas encore possible</span><span>${pastille('marteau')}à construire maintenant</span><span>${pastille('haut')}amélioration possible (niveau 2 : plus grand, en dur)</span><span>${pastille('eclat', 'degats')}endommagé</span></p>`;
}

/** La vignette d'un bâtiment dans son état, pour les panneaux sous la ville : une toile, peinte ensuite. */
export const vignetteBatiment = (id, niveau, classe = '') => `<canvas class="vignette-batiment ${classe}" data-batisse="${echapper(id)}" data-niveau="${niveau || 0}" data-classe="${classe}" width="264" height="200" aria-hidden="true"></canvas>`;

/** L'étendard du camp, à l'encre : une toile, peinte ensuite. e : { fond, signe, embleme }. */
export const toileEtendard = (e) => `<canvas class="etendard-encre" data-fond="${e.fond}" data-signe="${e.signe}" data-glyphe="${echapper(e.embleme)}" width="320" height="640" role="img" aria-label="L'étendard du camp"></canvas>`;

/** La croix d'une tombe, dessinée, pour la liste du cimetière. */
export const croixDessinee = () => `<svg class="croix-tombe" viewBox="0 0 24 24" aria-hidden="true"><path d="${GLYPHES.croix}"/></svg>`;

// ---------- Peindre ce que l'écran vient de poser ----------

const reduit = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let anime = null;
let boucle = 0;
let dernier = 0;
function pas(t) {
  boucle = 0;
  if (!anime?.vie.isConnected) { anime = null; return; }
  if (t - dernier >= 70 && anime.vie.offsetParent) { dernier = t; anime.prete.vie(anime.vie.getContext('2d'), t / 1000, heureDe(anime.vue)); }
  boucle = requestAnimationFrame(pas);
}

/** La largeur de la toile d'une vue, en points : celle de la vue à l'écran, deux fois plus fine sur un écran dense. */
const pointsDe = (vue) => Math.min(1920, Math.round((vue.getBoundingClientRect().width || 1280) * Math.min(2, globalThis.devicePixelRatio ?? 1)));

// La fenêtre change de taille : la vue se repeint à sa nouvelle largeur, sans s'étirer.
let skinsVus = null;
const guetteur = globalThis.ResizeObserver ? new ResizeObserver((vues) => {
  for (const { target } of vues) {
    const toile = target.querySelector('.toile-ville');
    if (target.isConnected && toile && Math.abs(pointsDe(target) - toile.width) > toile.width * 0.04) peindreVue(target, skinsVus);
  }
}) : null;

/** Peint une vue : la scène à son heure, puis ce qui bouge par-dessus. */
function peindreVue(vue, skins) {
  const scene = SCENES.get(vue.dataset.scene);
  if (!scene) return;
  const points = pointsDe(vue), g = points / scene.cadre.l, cle = `${g}|${scene.cle}`;
  const prete = PEINTES.get(cle) ?? preparerVille(scene, skins, g);
  garder(PEINTES, cle, prete, 3);
  const fond = vue.querySelector('.toile-ville'), vie = vue.querySelector('.vie-ville'), heure = heureDe(vue);
  fond.width = vie.width = prete.l; fond.height = vie.height = prete.h;
  prete.eclairer(fond.getContext('2d'), heure);
  prete.vie(vie.getContext('2d'), 12, heure);
  const bouton = vue.querySelector('.heure-ville');
  if (bouton) bouton.textContent = HEURES[heure].nom;
  skinsVus = skins;
  guetteur?.disconnect();
  guetteur?.observe(vue);
  if (reduit()) return;
  anime = { vue, vie, prete };
  if (!boucle) boucle = requestAnimationFrame(pas);
}

// Les vignettes déjà peintes, par bâtiment et par état.
const VIGNETTES = new Map();
function peindreBatisse(cv) {
  const cle = `${cv.dataset.batisse}|${cv.dataset.classe}|${cv.dataset.niveau}`;
  let image = VIGNETTES.get(cle);
  if (!image) {
    // Pas encore construit : la fiche montre le bâtiment qu'on aura, estompé (styles/ville.css).
    const classe = cv.dataset.classe, bati = classe === 'chantier' || classe === 'endommage' || Number(cv.dataset.niveau) > 0;
    const { objet, o } = batisseDe(cv.dataset.batisse, bati ? classe || 'debout' : 'debout', Math.max(1, Number(cv.dataset.niveau)));
    image = toile(cv.width, cv.height);
    peindreVignette(image, objet, o);
    VIGNETTES.set(cle, image);
  }
  cv.getContext('2d').drawImage(image, 0, 0);
}
function peindreEtendard(cv) {
  const o = { fond: cv.dataset.fond, signe: cv.dataset.signe, glyphe: GLYPHES[cv.dataset.glyphe] ?? null };
  cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
  peindreVignette(cv, { ...OBJETS.etendard, boite: () => [-90, -500, 90, 20] }, o);
}

/** Peint les toiles de la ville posées dans `racine` : la vue, les vignettes des bâtiments, l'étendard. */
export function peindreVille(racine, donnees) {
  for (const vue of racine.querySelectorAll('.vue-ville[data-scene]')) peindreVue(vue, donnees.skins);
  for (const cv of racine.querySelectorAll('canvas[data-batisse]')) peindreBatisse(cv);
  for (const cv of racine.querySelectorAll('canvas.etendard-encre')) peindreEtendard(cv);
}

// Le bouton de l'heure : la nuit de veille ou le jour de cendre, pour toute la session.
globalThis.document?.addEventListener('click', (e) => {
  const bouton = e.target.closest?.('[data-heure-ville]'), vue = bouton?.closest('.vue-ville');
  if (!vue) return;
  heureChoisie = heureDe(vue) === 'nuit' ? 'cendre' : 'nuit';
  const scene = SCENES.get(vue.dataset.scene), prete = scene && [...PEINTES.entries()].find(([k]) => k.endsWith(`|${scene.cle}`))?.[1];
  if (!prete) return;
  prete.eclairer(vue.querySelector('.toile-ville').getContext('2d'), heureChoisie);
  prete.vie(vue.querySelector('.vie-ville').getContext('2d'), 12, heureChoisie);
  bouton.textContent = HEURES[heureChoisie].nom;
});
