// Ce que le sort réserve à chacun : une fois les personnages créés, leurs qualités et leurs défauts,
// tirés par le moteur (campagne.js, personnageDe), se découvrent sur des cartes qu'on retourne. Les
// cartes sont mêlées : on ne sait pas d'avance si l'on va tomber sur une qualité ou un défaut. Le
// panneau est celui du prologue (fondation.js) ; textes dans data/creation.json, bloc « sort ».

import { echapper } from './forme.js';
import { TOILE, hacherTexte } from '../render/figures.js';
import { peindreFigurine } from '../render/figurine.js';
import { couleurSiege } from '../render/couleurs.js';

const ECART = 140; // millisecondes entre deux cartes quand on les retourne toutes

/** Les traits d'un personnage, dans un ordre qui ne dit rien de leur genre, toujours le même. */
const melees = (donnees, p) => p.traits.map((id) => donnees.traits.find((t) => t.id === id)).filter(Boolean)
  .sort((a, b) => hacherTexte(`${p.id}${p.nom}${a.id}`) - hacherTexte(`${p.id}${p.nom}${b.id}`));

const htmlCarte = (t) => `<button type="button" class="carte-sort" data-trait="${t.id}" aria-label="Carte face cachée">
  <span class="carte-dos" aria-hidden="true"></span>
  <span class="carte-face ${t.genre}" aria-hidden="true"><small>${t.genre === 'positif' ? 'Qualité' : 'Défaut'}</small><b>${echapper(t.nom)}</b><span>${echapper(t.effet)}</span></span></button>`;

/** Le contenu du panneau : une figurine et ses cartes par personnage. */
export function htmlSort(donnees, champions) {
  const { titre, texte } = donnees.creation.sort;
  return `<div class="prologue sort">
    <h2>${echapper(titre)}</h2>
    <p>${echapper(texte)}</p>
    <ul class="sort-groupe">${champions.map((p) => `<li style="--joueur-couleur: ${couleurSiege(p.siege)}">
      <canvas width="260" height="330" data-figurine="${p.id}" role="img" aria-label="${echapper(`${p.nom}, ${p.metier}`)}"></canvas>
      <div><p><strong>${echapper(p.nom)}</strong> <span class="discret">${echapper(p.metier)}</span></p>
      <div class="sort-cartes">${melees(donnees, p).map(htmlCarte).join('')}</div></div></li>`).join('')}</ul>
    <div class="boutons"><button type="button" class="secondaire" data-prologue="retourner">Tout retourner</button>
    <button type="button" data-prologue="partir" disabled>Entrer dans les ruines</button></div></div>`;
}

/** Peint les figurines du panneau. `dessinerFigure(ctx, u, options)` : celle de la page. */
export function peindreSort(panneau, dessinerFigure, champions) {
  for (const canvas of panneau.querySelectorAll('canvas[data-figurine]')) {
    const p = champions.find((k) => k.id === canvas.dataset.figurine);
    peindreFigurine(canvas, dessinerFigure, TOILE, { ...p, camp: 'joueurs', etat: 'debout' }, couleurSiege(p.siege));
  }
}

/** Retourne une carte, puis ouvre la suite quand il n'en reste plus de cachée. */
function retourner(panneau, carte, son) {
  if (!carte || carte.classList.contains('vue')) return;
  carte.classList.add('vue');
  const face = carte.querySelector('.carte-face');
  carte.setAttribute('aria-label', [...face.children].map((x) => x.textContent).join(', '));
  son?.();
  if (panneau.querySelector('.carte-sort:not(.vue)')) return;
  panneau.querySelector('[data-prologue="retourner"]').disabled = true;
  const suite = panneau.querySelector('[data-prologue="partir"]');
  suite.disabled = false;
  suite.focus({ preventScroll: true });
}

/** Un clic dans le panneau : une carte, ou toutes, l'une après l'autre. */
export function clicDuSort(panneau, cible, son) {
  const carte = cible.closest('.carte-sort');
  if (carte) retourner(panneau, carte, son);
  if (cible.closest('[data-prologue="retourner"]')) {
    [...panneau.querySelectorAll('.carte-sort:not(.vue)')].forEach((c, i) => setTimeout(() => { if (c.isConnected) retourner(panneau, c, son); }, i * ECART));
  }
}
