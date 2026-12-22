// Écran d'inventaire (V2, 11 décembre) : chaque personnage d'un joueur, son portrait et son
// équipement rangé par emplacement, sur une feuille de vélin noirci ; à côté, la réserve commune de
// la garnison. Chaque objet est une case à son image. On glisse un objet d'une feuille à l'autre, ou
// on le clique : son détail s'ouvre en tête, puis on choisit où il va.
// Les règles du déplacement sont dans src/core/inventaire.js : ici, l'affichage et l'action envoyée.

import { echapper } from './forme.js';
import { caseObjet, descriptionObjet, nomObjet, rayonDe, CHIFFRES_DE_CRAN } from './objets.js';
import { baseDe, cranDe } from '../core/ameliorations.js';
import { couleurSiege } from '../render/couleurs.js';
import { naturelle } from '../core/inventaire.js';

/** Les emplacements montrés sur une fiche ; sans limite de nombre pour l'instant. */
const GROUPES = [
  ['melee', 'Corps à corps'],
  ['tir', 'Tir'],
  ['protection', 'Armure, casque, bouclier'],
  ['objet', 'Objets'],
];
/** Ce qu'est l'objet choisi, en tête de son détail. */
const RAYONS = { melee: 'Arme de corps à corps', tir: 'Arme de tir', protection: 'Protection', objet: 'Objet' };

// L'objet choisi d'un clic (ou en train d'être glissé) : { objet, de } ; `de` vide pour la réserve.
let selection = null;
const estChoisi = (objet, de) => selection?.objet === objet && selection?.de === de;

/** L'action du moteur pour un déplacement : prendre à la réserve, y ranger, ou donner. */
function actionDe(de, vers, objet) {
  if (!de) return { type: 'prendre', perso: vers, objet };
  if (!vers) return { type: 'ranger', perso: de, objet };
  return { type: 'donner', perso: de, a: vers, objet };
}

/** Le nom d'un objet, avec son cran de forge en chiffres romains. */
const nomComplet = (donnees, id) => `${nomObjet(donnees, baseDe(id))}${cranDe(id) ? ` ${CHIFFRES_DE_CRAN[cranDe(id)]}` : ''}`;

/** Un objet de l'inventaire : sa case à son image, son nom dessous. */
function tuile(donnees, id, de) {
  const dedans = `${caseObjet(donnees, id, 52)}<span class="inv-nom">${echapper(nomComplet(donnees, id))}</span>`;
  if (de && naturelle(donnees, id)) return `<span class="tuile-objet fixe">${dedans}</span>`;
  return `<button type="button" class="tuile-objet${estChoisi(id, de) ? ' choisi' : ''}" draggable="true" data-inv-objet="${echapper(id)}" data-inv-de="${de ?? ''}" aria-pressed="${estChoisi(id, de)}">${dedans}</button>`;
}

/** L'objet choisi, en grand : son rayon, son nom, ce qu'il fait, et ce qu'il reste à faire. */
function detail(donnees) {
  if (!selection) return '';
  const { objet } = selection;
  return `<aside class="inv-detail velin">${caseObjet(donnees, objet, 96)}
    <div><p class="rubrique">${RAYONS[rayonDe(donnees, objet)]}</p><strong>${echapper(nomComplet(donnees, objet))}</strong>
    <p>${echapper(descriptionObjet(donnees, objet))}</p><p class="discret">Choisis où il va : le bouton de braise d'une feuille, ou glisse-le dessus.</p></div></aside>`;
}

/** Le bouton qui pose l'objet choisi ici, quand il vient d'ailleurs. */
function boutonPoser(donnees, vers, nom) {
  if (!selection || selection.de === vers || (!selection.de && !vers)) return '';
  const objet = echapper(nomObjet(donnees, selection.objet));
  const texte = !vers ? `Ranger ${objet} à la réserve` : selection.de ? `Donner ${objet} à ${echapper(nom)}` : `${echapper(nom)} prend ${objet}`;
  return `<button type="button" class="inv-poser" data-inv-poser="${vers ?? ''}">${texte}</button>`;
}

function fichePerso(donnees, p) {
  const emplacements = GROUPES.map(([g, titre]) => {
    const ici = p.equipement.filter((id) => rayonDe(donnees, id) === g);
    return `<div class="inv-emplacement"><span class="inv-etiquette">${titre}</span><div class="inv-tuiles">${ici.map((id) => tuile(donnees, id, p.id)).join('') || '<span class="inv-vide">rien</span>'}</div></div>`;
  }).join('');
  const familier = `<div class="inv-emplacement"><span class="inv-etiquette">Familier</span><div class="inv-tuiles">${p.familier ? tuile(donnees, p.familier, p.id) : '<span class="inv-vide">aucun</span>'}</div></div>`;
  return `<article class="inv-perso velin${p.role === 'champion' ? ' champion' : ''}" data-inv-vers="${echapper(p.id)}" style="--joueur-couleur: ${couleurSiege(p.siege)}">
    <header><canvas class="portrait" width="96" height="96" aria-hidden="true" data-portrait-perso="${echapper(p.id)}"></canvas>
      <div><strong>${echapper(p.nom)}</strong>${p.surnom ? ` <span class="discret">${echapper(p.surnom)}</span>` : ''}<br><span class="discret">${p.role === 'champion' ? 'champion' : 'suivant'} · ${echapper(p.metier ?? '')}</span></div></header>
    <div class="inv-emplacements">${emplacements}${familier}</div>
    ${boutonPoser(donnees, p.id, p.nom)}
  </article>`;
}

/**
 * L'inventaire des personnages des sièges donnés (champion d'abord, puis ses suivants), et la
 * réserve commune. Au marché et en ville seulement : le moteur refuse ailleurs.
 */
export function sectionInventaire(etat, donnees, sieges) {
  const c = etat.campagne;
  const gens = c.personnages.filter((p) => p.etat === 'actif' && sieges.includes(p.siege));
  if (!gens.length) return '';
  const ranges = sieges.flatMap((n) => {
    const ici = gens.filter((p) => p.siege === n);
    return [...ici.filter((p) => p.role === 'champion'), ...ici.filter((p) => p.role !== 'champion')];
  });
  // Un objet choisi qui n'est plus à sa place (déplacé, ou par un autre joueur) est oublié.
  const encoreLa = ({ objet, de }) => {
    if (!de) return c.reserve.includes(objet);
    const p = c.personnages.find((k) => k.id === de);
    return Boolean(p && (p.equipement.includes(objet) || p.familier === objet));
  };
  if (selection && !encoreLa(selection)) selection = null;
  const reserve = `<section class="inv-reserve velin" data-inv-vers="">
    <h4>Réserve de la garnison <span class="discret">(commune et gratuite)</span></h4>
    <div class="inv-tuiles">${c.reserve.map((id) => tuile(donnees, id, null)).join('') || '<span class="inv-vide">vide</span>'}</div>
    ${boutonPoser(donnees, null, '')}
  </section>`;
  return `<section class="inventaire"><h3>Inventaire <span class="discret">(glisse un objet d'une feuille à l'autre, ou clique-le puis choisis où il va ; aucune limite pour l'instant)</span></h3>
    ${detail(donnees)}<div class="inv-grille">${ranges.map((p) => fichePerso(donnees, p)).join('')}${reserve}</div></section>`;
}

/**
 * Branche l'inventaire sur l'écran qui le contient : clic pour choisir puis poser, ou glisser-déposer.
 * `envoyer(action)` part à la session ; `redessiner()` réécrit l'écran.
 */
export function brancherInventaire(conteneur, { envoyer, redessiner }) {
  const poser = (vers) => {
    if (!selection) return;
    const a = actionDe(selection.de, vers, selection.objet);
    selection = null;
    if (a.type !== 'prendre' || vers) envoyer(a);
    else redessiner();
  };
  conteneur.addEventListener('click', (e) => {
    const t = e.target.closest('[data-inv-objet]');
    if (t) {
      const choix = { objet: t.dataset.invObjet, de: t.dataset.invDe || null };
      selection = estChoisi(choix.objet, choix.de) ? null : choix;
      redessiner();
      return;
    }
    const b = e.target.closest('[data-inv-poser]');
    if (b) poser(b.dataset.invPoser || null);
  });
  conteneur.addEventListener('dragstart', (e) => {
    const t = e.target.closest?.('[data-inv-objet]');
    if (!t) return;
    selection = { objet: t.dataset.invObjet, de: t.dataset.invDe || null };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', selection.objet);
  });
  conteneur.addEventListener('dragover', (e) => {
    const zone = e.target.closest?.('[data-inv-vers]');
    if (!zone || !selection) return;
    e.preventDefault();
    for (const z of conteneur.querySelectorAll('.inv-survol')) if (z !== zone) z.classList.remove('inv-survol');
    zone.classList.add('inv-survol');
  });
  conteneur.addEventListener('drop', (e) => {
    const zone = e.target.closest?.('[data-inv-vers]');
    if (!zone || !selection) return;
    e.preventDefault();
    const vers = zone.dataset.invVers || null;
    if (vers === selection.de) { selection = null; redessiner(); return; }
    poser(vers);
  });
  conteneur.addEventListener('dragend', () => {
    for (const z of conteneur.querySelectorAll('.inv-survol')) z.classList.remove('inv-survol');
  });
}
