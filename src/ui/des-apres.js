// Dés de l'après-mission (après la V1, 11 décembre) : les jets sont déjà tirés par le moteur ; ici
// on ne fait que les montrer. Chaque jet s'affiche d'abord face cachée ; le joueur clique pour le
// lancer, les dés roulent un instant, puis montrent leurs faces, leur total et le résultat. Les
// jets d'un onglet se dévoilent un à un. Ce qui est déjà lancé est retenu ici (un ensemble de clés
// par mission), hors de l'état de partie : c'est un choix d'affichage, propre à chaque écran.
// Le style est dans styles/des.css.

/** Durée du roulement, et temps entre deux faces qui défilent (millisecondes). */
const DUREE_ROULEMENT = 520;
const PAS_ROULEMENT = 70;
/** Temps pendant lequel un jet tout juste tombé garde son animation d'arrivée. */
const DUREE_FRAIS = 900;

const memoire = {
  mission: null, // signature de la mission dont on retient les jets
  reveles: new Set(), // clés des jets déjà lancés
  enCours: new Set(), // clés des jets qui roulent
  frais: new Map(), // clé → instant où le jet est tombé
};
const branches = new WeakSet();
// De quoi réécrire l'écran si personne n'a branché les dés (voir retenirRendu).
let dernierRendu = null;
let secours = false;

const echapper = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** À chaque affichage : une autre mission (ou une autre partie) repart de zéro. */
export function ouvrirMissionDesDes(signature) {
  if (signature === memoire.mission) return;
  memoire.mission = signature;
  memoire.reveles.clear();
  memoire.enCours.clear();
  memoire.frais.clear();
}

/** La signature d'une après-mission : son numéro, ses participants et ses dés, fixés à l'entrée. */
export function signatureApres(apres) {
  return [apres.numero, (apres.participants ?? []).join(','), (apres.blessures ?? []).map((b) => b.d66).join(','), (apres.recompense?.des ?? []).join('')].join('|');
}

export const estRevele = (cle) => memoire.reveles.has(cle);

function reveler(cles) {
  const instant = Date.now();
  for (const cle of cles) {
    if (memoire.reveles.has(cle)) continue;
    memoire.reveles.add(cle);
    memoire.frais.set(cle, instant);
  }
}

const estFrais = (cle) => Date.now() - (memoire.frais.get(cle) ?? -Infinity) < DUREE_FRAIS;

/** La classe du texte de résultat d'un jet : il arrive en fondu juste après les dés. */
export const classeResultat = (cle) => `jet-resultat${estFrais(cle) ? ' frais' : ''}`;

/**
 * Une file de jets : ils se dévoilent un à un, dans l'ordre où on les demande. `jet(cle)` rend
 * « revele », « a-lancer » (le seul jet à lancer maintenant) ou « attente » (pas encore dévoilé).
 * `ouverte` : vrai tant que tout ce qui précède est lancé (la suite peut s'afficher).
 */
export function creerFile() {
  const cles = [];
  let ouverte = true;
  return {
    jet(cle) {
      cles.push(cle);
      if (!ouverte) return 'attente';
      if (memoire.reveles.has(cle)) return 'revele';
      ouverte = false;
      return 'a-lancer';
    },
    get ouverte() { return ouverte; },
    /** Les jets de la file qui restent à lancer. */
    restants: () => cles.filter((cle) => !memoire.reveles.has(cle)),
  };
}

// ---------- Dessin des dés ----------

/** Place des points d'une face, sur un dé de 40 de côté. */
const G = 12;
const M = 20;
const D = 28;
const POINTS = {
  1: [[M, M]],
  2: [[G, G], [D, D]],
  3: [[G, G], [M, M], [D, D]],
  4: [[G, G], [D, G], [G, D], [D, D]],
  5: [[G, G], [D, G], [M, M], [G, D], [D, D]],
  6: [[G, G], [D, G], [G, M], [D, M], [G, D], [D, D]],
};

/** Les points d'une face (1 à 6), ou la marque du dos du dé (face cachée). */
function marques(face) {
  const points = POINTS[face];
  if (!points) return '<path class="de-dos" d="M20 10 L30 20 L20 30 L10 20 Z" fill="none" stroke="#3a2c1c" stroke-width="2"/><circle class="de-point" cx="20" cy="20" r="2.2" fill="#3a2c1c"/>';
  return points.map(([x, y]) => `<circle class="de-point" cx="${x}" cy="${y}" r="3.4" fill="#2a2018"/>`).join('');
}

/** Un dé d'os dessiné : `face` de 1 à 6, ou 0 pour un dé face cachée. */
export function svgDe(face = 0) {
  return `<svg class="de-os${POINTS[face] ? '' : ' cache'}" viewBox="0 0 40 40" width="30" height="30" aria-hidden="true" focusable="false"><rect class="de-corps" x="2.5" y="2.5" width="35" height="35" rx="7" fill="#e3d6b4" stroke="#8d7a55" stroke-width="1.5"/><g class="de-marques">${marques(face)}</g></svg>`;
}

/**
 * Un jet en HTML. `etat` vient de la file (« revele », « a-lancer ») ; `faces` : les dés du moteur ;
 * `total` : ce qu'on lit une fois les dés tombés (leur somme par défaut ; pour un D66, dizaine puis
 * unité) ; `type` : le nom du jet (« 2D6 », « D66 ») ; `pour` : de quoi il s'agit, pour les lecteurs d'écran.
 */
export function htmlJet({ cle, etat, faces, total = null, type = '', pour = '' }) {
  const lu = total ?? faces.reduce((t, v) => t + v, 0);
  const nom = type ? `<span class="jet-type">${echapper(type)}</span>` : '';
  if (etat === 'revele') {
    // Un dé seul se lit sur sa face ; plusieurs dés montrent leur somme (ou le nombre lu, pour un D66).
    const lecture = faces.length > 1 ? `<span class="jet-total">${total == null ? '= ' : ''}${echapper(lu)}</span>` : '';
    return `<span class="jet-des revele${estFrais(cle) ? ' frais' : ''}" role="img" aria-label="${echapper(`${type || 'Dés'} : ${faces.join(' et ')}, résultat ${lu}`)}">${nom}<span class="jet-faces">${faces.map(svgDe).join('')}</span>${lecture}</span>`;
  }
  const roule = memoire.enCours.has(cle);
  return `<button type="button" class="jet-des a-lancer${roule ? ' roule' : ''}" data-jet="${echapper(cle)}" aria-label="${echapper(`Lancer ${faces.length > 1 ? `les ${faces.length} dés` : 'le dé'}${pour ? ` : ${pour}` : ''}`)}" title="Cliquer pour lancer">${nom}<span class="jet-faces">${faces.map(() => svgDe(0)).join('')}</span><span class="jet-invite">Lancer</span></button>`;
}

/** Le bouton « Tout lancer » des jets qui restent (vide s'il n'en reste pas). */
export function htmlToutLancer(cles) {
  if (!cles.length) return '';
  return `<button type="button" class="secondaire tout-lancer" data-tout-lancer="${echapper(JSON.stringify(cles))}" title="Révéler d'un coup tous les jets qui restent">Tout lancer</button>`;
}

// ---------- Clics ----------

const sansAnimation = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** Après un jet : le clavier passe au prochain dé à lancer, sinon à « Tout lancer » ou au bouton d'en-tête. */
function viserLaSuite(conteneur, auClavier) {
  if (!auClavier) return;
  const suite = conteneur.querySelector('button.jet-des:not(:disabled)') ?? conteneur.querySelector('.apres-tete button:not(:disabled)');
  if (!suite) return;
  suite.focus({ preventScroll: true });
  suite.scrollIntoView?.({ block: 'nearest' });
}

function lancer(conteneur, cle, redessiner, options, auClavier) {
  if (memoire.reveles.has(cle) || memoire.enCours.has(cle)) return;
  options.son?.();
  const mission = memoire.mission;
  const tomber = () => {
    memoire.enCours.delete(cle);
    // Entre-temps, la mission a pu changer : ce jet n'existe plus.
    if (memoire.mission !== mission) return;
    reveler([cle]);
    redessiner();
    viserLaSuite(conteneur, auClavier);
  };
  if (sansAnimation()) {
    tomber();
    return;
  }
  memoire.enCours.add(cle);
  // L'écran peut être réécrit pendant le roulement : on retrouve le jet par sa clé à chaque face.
  const viser = () => [...conteneur.querySelectorAll('button.jet-des[data-jet]')].find((b) => b.dataset.jet === cle);
  const defiler = () => {
    const bouton = viser();
    if (!bouton) return;
    bouton.classList.add('roule');
    for (const de of bouton.querySelectorAll('.de-os')) {
      de.classList.remove('cache');
      de.querySelector('.de-marques').innerHTML = marques(1 + Math.floor(Math.random() * 6));
    }
  };
  defiler();
  const minuterie = setInterval(defiler, PAS_ROULEMENT);
  setTimeout(() => {
    clearInterval(minuterie);
    tomber();
  }, DUREE_ROULEMENT);
}

/** Un clic dans l'écran : « Tout lancer » révèle tout sans animation, un dé se lance. */
function surClic(conteneur, evenement, redessiner, options) {
  // Un clic venu du clavier n'a pas de coordonnées de souris (detail à 0).
  const auClavier = evenement.detail === 0;
  const tout = evenement.target.closest?.('[data-tout-lancer]');
  if (tout) {
    let cles = [];
    try {
      cles = JSON.parse(tout.dataset.toutLancer);
    } catch {
      cles = [];
    }
    for (const cle of cles) memoire.enCours.delete(cle);
    reveler(cles);
    options.son?.();
    redessiner();
    viserLaSuite(conteneur, auClavier);
    return;
  }
  const de = evenement.target.closest?.('button.jet-des[data-jet]');
  if (de) lancer(conteneur, de.dataset.jet, redessiner, options, auClavier);
}

/**
 * À appeler une fois sur le conteneur de l'après-mission : un clic (ou Entrée, Espace : ce sont de
 * vrais boutons) sur un dé le lance ; « Tout lancer » révèle tout sans animation. `redessiner`
 * réécrit l'écran (les dés tombés y apparaissent) ; `son` joue le bruit des dés.
 */
export function brancherDes(conteneur, redessiner, options = {}) {
  if (!conteneur || branches.has(conteneur)) return;
  branches.add(conteneur);
  conteneur.addEventListener('click', (evenement) => surClic(conteneur, evenement, redessiner, options));
}

/**
 * Filet de sécurité, appelé à chaque affichage de l'après-mission avec de quoi le réécrire : tant
 * que `brancherDes` n'a pas été appelé sur l'écran, les dés se lancent quand même (sans leur son),
 * pour que rien ne bloque jamais la partie.
 */
export function retenirRendu(rendre) {
  dernierRendu = rendre;
  if (secours || !globalThis.document?.addEventListener) return;
  secours = true;
  document.addEventListener('click', (evenement) => {
    const conteneur = evenement.target.closest?.('.ecran-apres');
    if (!conteneur || branches.has(conteneur) || !dernierRendu) return;
    surClic(conteneur, evenement, () => {
      const haut = conteneur.scrollTop;
      conteneur.innerHTML = dernierRendu();
      conteneur.scrollTop = haut;
    }, {});
  });
}
