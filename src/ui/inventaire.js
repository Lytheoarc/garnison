// Écran d'inventaire (V2, 11 décembre) : chaque personnage d'un joueur, son portrait et son
// équipement rangé par emplacement, comme une feuille de bande ; à côté, la réserve commune de la
// garnison. On glisse un objet d'une fiche à l'autre, ou on le clique puis on choisit où il va.
// Les règles du déplacement sont dans src/core/inventaire.js : ici, l'affichage et l'action envoyée.

import { echapper } from './forme.js';
import { htmlObjet, nomObjet } from './objets.js';
import { couleurSiege } from '../render/couleurs.js';
import { naturelle } from '../core/inventaire.js';

/** Les emplacements montrés sur une fiche ; sans limite de nombre pour l'instant. */
const GROUPES = [
  ['melee', '⚔ Corps à corps'],
  ['tir', '🏹 Tir'],
  ['protection', '🛡 Armure, casque, bouclier'],
  ['objet', '🎒 Objets'],
];

function groupeDe(donnees, id) {
  const arme = donnees.armes.find((a) => a.id === id);
  if (arme) return arme.type === 'tir' ? 'tir' : 'melee';
  return donnees.armures.some((a) => a.id === id) ? 'protection' : 'objet';
}

// L'objet choisi d'un clic (ou en train d'être glissé) : { objet, de } ; `de` vide pour la réserve.
let selection = null;
const estChoisi = (objet, de) => selection?.objet === objet && selection?.de === de;

/** L'action du moteur pour un déplacement : prendre à la réserve, y ranger, ou donner. */
function actionDe(de, vers, objet) {
  if (!de) return { type: 'prendre', perso: vers, objet };
  if (!vers) return { type: 'ranger', perso: de, objet };
  return { type: 'donner', perso: de, a: vers, objet };
}

function tuile(donnees, id, de) {
  if (de && naturelle(donnees, id)) return `<span class="tuile-objet fixe">${htmlObjet(donnees, id)}</span>`;
  return `<button type="button" class="tuile-objet${estChoisi(id, de) ? ' choisi' : ''}" draggable="true" data-inv-objet="${echapper(id)}" data-inv-de="${de ?? ''}" aria-pressed="${estChoisi(id, de)}">${htmlObjet(donnees, id)}</button>`;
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
    const ici = p.equipement.filter((id) => groupeDe(donnees, id) === g);
    return `<div class="inv-emplacement"><span class="inv-etiquette">${titre}</span><div class="inv-tuiles">${ici.map((id) => tuile(donnees, id, p.id)).join('') || '<span class="inv-vide">rien</span>'}</div></div>`;
  }).join('');
  const familier = `<div class="inv-emplacement"><span class="inv-etiquette">🐾 Familier</span><div class="inv-tuiles">${p.familier ? tuile(donnees, p.familier, p.id) : '<span class="inv-vide">aucun</span>'}</div></div>`;
  return `<article class="inv-perso${p.role === 'champion' ? ' champion' : ''}" data-inv-vers="${p.id}" style="--joueur-couleur: ${couleurSiege(p.siege)}">
    <header><canvas class="portrait" width="96" height="96" aria-hidden="true" data-portrait-perso="${p.id}"></canvas>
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
  const reserve = `<section class="inv-reserve" data-inv-vers="">
    <h4>Réserve de la garnison <span class="discret">(commune et gratuite)</span></h4>
    <div class="inv-tuiles">${c.reserve.map((id) => tuile(donnees, id, null)).join('') || '<span class="inv-vide">vide</span>'}</div>
    ${boutonPoser(donnees, null, '')}
  </section>`;
  return `<section class="inventaire"><h3>Inventaire <span class="discret">(glisse un objet d'une fiche à l'autre, ou clique-le puis choisis où il va ; aucune limite pour l'instant)</span></h3>
    <div class="inv-grille">${ranges.map((p) => fichePerso(donnees, p)).join('')}${reserve}</div></section>`;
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
