// Les deux écrans de la première mission (data/fondation.json, règles dans src/core/fondation.js) :
// le prologue, avant que quiconque agisse (l'histoire, ce qu'il y a à faire, le groupe, et « Créer »
// pour chacun, puis les cartes du sort), et la fondation, une fois les ruines prises (nom, place et étendard du camp).

import { action, echapper } from './forme.js';
import { estFonde, texteRessources } from '../core/ville.js';
import { nomDuSiege } from '../core/sieges.js';
import { pourquoiPasCreer } from '../core/creation.js';
import { couleurSiege } from '../render/couleurs.js';
import { GLYPHES } from '../render/icones.js';
import { toileEtendard } from './ville-vue.js';
import { clicDuSort, htmlSort, peindreSort } from './sort.js';

// Ce que ce joueur a choisi sans l'avoir encore validé, pour la campagne affichée.
let brouillon = { campagne: null };

function brouillonDe(etat, donnees) {
  const { sites, couleurs, emblemes } = donnees.fondation;
  if (brouillon.campagne !== etat.campagne.graine) {
    brouillon = { campagne: etat.campagne.graine, nom: donnees.carteDuMonde.ville.nom, site: sites[0].id, couleur: couleurs[0].id, embleme: emblemes[0].id };
  }
  return brouillon;
}

/** Les couleurs et l'emblème d'un étendard, prêts à dessiner. */
export function etendardDe(donnees, { couleur, embleme } = {}) {
  const c = donnees.fondation.couleurs.find((k) => k.id === couleur) ?? donnees.fondation.couleurs[0];
  return { fond: c.fond, signe: c.signe, embleme: GLYPHES[embleme] ? embleme : donnees.fondation.emblemes[0].id };
}

/** L'étape « fondation » de l'après-mission : le corps de l'écran, et son bouton. */
export function htmlFondation(etat, donnees) {
  const f = donnees.fondation;
  const b = brouillonDe(etat, donnees);
  const choix = (cle, k, classe, contenu) => `<button type="button" class="${classe}" data-camp="${cle}:${k.id}" aria-pressed="${b[cle] === k.id}" ${contenu}</button>`;
  const places = f.sites.map((k) => choix('site', k, 'place-camp', `><b>${echapper(k.nom)}</b><span>${echapper(k.texte)}</span><small>+${echapper(texteRessources(k.gain))}</small>`)).join('');
  const couleurs = f.couleurs.map((k) => choix('couleur', k, 'pastille', `aria-label="${echapper(k.nom)}" title="${echapper(k.nom)}" style="background: ${k.fond}">`)).join('');
  const emblemes = f.emblemes.map((k) => choix('embleme', k, 'embleme', `aria-label="${echapper(k.nom)}" title="${echapper(k.nom)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${GLYPHES[k.id]}"/></svg>`)).join('');
  const aPlusieurs = new Set(etat.campagne.sieges.map((k) => k.joueur)).size > 1;
  const corps = `<div class="fondation">
      <div class="fondation-etendard">${toileEtendard(etendardDe(donnees, b))}</div>
      <div>
        <label class="fondation-nom">Nom du camp <input id="camp-nom" maxlength="22" autocomplete="off" spellcheck="false" value="${echapper(b.nom)}"></label>
        <h3>Sa place</h3><div class="fondation-places">${places}</div>
        <h3>Son étendard</h3><div class="fondation-couleurs" role="group" aria-label="Couleur">${couleurs}</div><div class="fondation-couleurs" role="group" aria-label="Emblème">${emblemes}</div>
        ${aPlusieurs ? '<p class="discret">Décidez ensemble : le premier qui valide fonde le camp pour tout le groupe.</p>' : ''}
      </div></div>`;
  return { corps, bouton: `<button type="button" ${action({ type: 'fonder', site: b.site, couleur: b.couleur, embleme: b.embleme })} data-avec="camp-nom" data-cle="nom">Fonder le camp</button>` };
}

/** Les choix de la fondation, à l'écran : `redessiner` réécrit l'écran d'après-mission. */
export function brancherFondation(ecran, redessiner) {
  ecran.addEventListener('click', (e) => {
    const bouton = e.target.closest('[data-camp]');
    if (!bouton) return;
    const [cle, valeur] = bouton.dataset.camp.split(':');
    brouillon[cle] = valeur;
    redessiner();
    ecran.querySelector(`[data-camp="${cle}:${valeur}"]`)?.focus({ preventScroll: true });
  });
  ecran.addEventListener('input', (e) => { if (e.target.id === 'camp-nom') brouillon.nom = e.target.value; });
  ecran.addEventListener('keydown', (e) => { if (e.target.id === 'camp-nom') e.stopPropagation(); });
}

/** Le panneau qui ouvre la campagne. `api` : { donnees, moi(), creer(persoId), redessiner(), dessinerPortrait(canvas, p), dessinerFigure(ctx, u, options), son(nom) }. */
export class Prologue {
  /** `vue` : la graine d'une campagne dont le prologue ne se montre pas (une partie d'essai). */
  constructor(panneau, api, vue = null) {
    this.panneau = panneau;
    this.api = api;
    this.vue = vue;
    this.sort = null; // la campagne dont on découvre les qualités et les défauts
    panneau.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (this.sort) clicDuSort(panneau, e.target, () => api.son('carte'));
      if (b?.dataset.prologue === 'commencer') {
        this.sort = this.campagne;
        api.redessiner();
        panneau.scrollTop = 0;
      } else if (b?.dataset.prologue === 'partir') {
        this.vue = this.campagne;
        this.sort = null;
        api.redessiner();
      } else if (b?.dataset.creerPerso) api.creer(b.dataset.creerPerso);
    });
  }

  /** Se montre tant que la première mission n'a pas commencé et qu'on ne l'a pas fermé. */
  afficher(etat) {
    const c = etat.campagne;
    const champions = (c?.personnages ?? []).filter((p) => p.role === 'champion');
    const miens = champions.filter((p) => p.joueur === this.api.moi());
    // Qui regarde sans champion n'a pas de cartes à retourner.
    if (c && this.sort === c.graine && !miens.length) {
      this.vue = c.graine;
      this.sort = null;
    }
    const ouvert = Boolean(c) && !estFonde(c) && this.vue !== c.graine && champions.some((p) => !pourquoiPasCreer(etat, p.id));
    this.ouvert = ouvert;
    this.panneau.hidden = !ouvert;
    if (!ouvert) return;
    this.campagne = c.graine;
    if (this.sort === c.graine) {
      // Une fois les cartes posées, une mise à jour de la partie ne les remet pas face cachée.
      const cles = miens.map((p) => `${p.id}${p.nom}${p.archetype}`).join('|');
      if (this.panneau.firstElementChild?.dataset.cles === cles) return;
      this.panneau.innerHTML = htmlSort(this.api.donnees, miens);
      this.panneau.firstElementChild.dataset.cles = cles;
      peindreSort(this.panneau, this.api.dessinerFigure, miens);
      return;
    }
    const { prologue } = this.api.donnees.fondation;
    // Seul, on vient de créer tout son groupe à l'accueil ; un ami qui arrive, lui, a son champion à faire.
    const geste = c.joueurs.length > 1 ? 'Créer' : 'Modifier';
    const groupe = champions.map((p) => {
      const suivants = c.personnages.filter((k) => k.champion === p.id).map((k) => `${k.nom}, ${k.metier.toLowerCase()}`);
      const mien = p.joueur === this.api.moi() && !pourquoiPasCreer(etat, p.id);
      return `<li style="--joueur-couleur: ${couleurSiege(p.siege)}"><canvas width="96" height="96" data-portrait-perso="${p.id}"></canvas>
        <div><strong>${echapper(p.nom)}</strong> <span class="discret">${echapper(p.metier)} · ${echapper(nomDuSiege(etat, p.siege))}</span>
        ${suivants.length ? `<span class="discret">avec ${echapper(suivants.join(' et '))}</span>` : ''}</div>
        ${mien ? `<button type="button" class="secondaire" data-creer-perso="${p.id}">${geste}</button>` : ''}</li>`;
    }).join('');
    this.panneau.innerHTML = `<div class="prologue">
      <h2>${echapper(prologue.titre)}</h2>
      ${prologue.texte.map((t) => `<p>${echapper(t)}</p>`).join('')}
      <ol>${prologue.etapes.map((t) => `<li>${echapper(t)}</li>`).join('')}</ol>
      <h3>Le groupe</h3>
      <ul class="prologue-groupe">${groupe}</ul>
      <div class="boutons"><button type="button" data-prologue="commencer">${echapper(this.api.donnees.creation.sort.bouton)}</button></div></div>`;
    for (const canvas of this.panneau.querySelectorAll('canvas')) this.api.dessinerPortrait(canvas, c.personnages.find((p) => p.id === canvas.dataset.portraitPerso));
  }
}
