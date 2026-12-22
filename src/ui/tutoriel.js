// Le tutoriel de la première mission : un conseil à la fois, dans un volet qui glisse depuis le bord
// droit de l'écran. Il ne bloque jamais la partie. Le joueur peut fermer un conseil (« Compris »),
// le laisser ouvert, replier le volet dans son onglet (les conseils suivants y attendent), relire
// les conseils déjà vus, ou tout couper : le menu de la partie rallume les conseils.
// Quel conseil et quand : src/core/tutoriel.js. Les textes : data/tutoriel.json.
// Ce qu'un joueur a vu reste dans son navigateur (clé garnison-tutoriel), pas dans la partie :
// à plusieurs, chacun a son tutoriel.

import { echapper } from './forme.js';
import { campagneDebutante, conseilDu, convient, situationDe } from '../core/tutoriel.js';

const CLE = 'garnison-tutoriel';
/** Le texte d'un conseil : la ponctuation double ne passe pas seule à la ligne. */
const texte = (t) => echapper(t).replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
/** Le navigateur se souvient des conseils vus pour ce nombre de campagnes. */
const CAMPAGNES_GARDEES = 6;
/** Temps laissé pour lire un conseil avant qu'un autre, attendu par la partie, puisse le remplacer. */
const TEMPS_DE_LECTURE = 15000;

export class Tutoriel {
  /**
   * `volet` : l'élément de la page. `api` : donnees ; moi() ; contexte() rend { cache, vue3d }
   * (`cache` : un autre écran couvre le jeu, ou le groupe joue seul) ; montrer(selecteur) éclaire un
   * endroit de l'écran ; annoncer(texte) ; redessiner(). `force` : true ou false pour une partie
   * d'essai (rien ne s'enregistre alors) ; null pour une vraie campagne.
   */
  constructor(volet, api, { stockage = globalThis.localStorage, force = null, horloge = () => performance.now() } = {}) {
    Object.assign(this, { volet, api, stockage, force, horloge });
    this.textes = api.donnees.tutoriel.textes;
    this.conseils = api.donnees.tutoriel.conseils;
    this.memoire = this.lire();
    // La campagne suivie, et ce qui ne vaut que pour cette visite de la page.
    this.campagne = null;
    this.suivi = { suit: false, vus: [] };
    this.courant = null; // le conseil affiché
    this.depuis = 0; // l'heure de son arrivée
    this.ferme = false; // conseil fermé par « Compris » : le suivant rouvrira le volet
    this.nouveau = false; // un conseil attend dans l'onglet replié
    this.relecture = false; // le joueur feuillette tous les conseils, depuis le menu
    this.dessin = null;
    volet.addEventListener('click', (e) => this.clic(e));
    volet.addEventListener('change', (e) => {
      if (e.target.dataset.tuto === 'couper') this.basculer(false);
    });
  }

  lire() {
    try {
      const m = JSON.parse(this.stockage?.getItem(CLE));
      if (m && typeof m === 'object') return { coupe: Boolean(m.coupe), replie: Boolean(m.replie), campagnes: m.campagnes ?? {} };
    } catch { /* stockage indisponible ou illisible : on repart de rien */ }
    return { coupe: false, replie: false, campagnes: {} };
  }

  ecrire() {
    if (this.force !== null) return;
    if (this.campagne) {
      // La campagne en cours passe en dernier ; les plus anciennes s'effacent.
      const { [this.campagne]: _, ...autres } = this.memoire.campagnes;
      const gardees = Object.entries(autres).slice(-(CAMPAGNES_GARDEES - 1));
      this.memoire.campagnes = { ...Object.fromEntries(gardees), [this.campagne]: this.suivi };
    }
    try { this.stockage?.setItem(CLE, JSON.stringify(this.memoire)); } catch { /* sans stockage, le tutoriel marche quand même */ }
  }

  /** Les conseils se montrent-ils d'eux-mêmes ? (Le menu de la partie lit et change ce réglage.) */
  get actif() {
    return !this.memoire.coupe;
  }

  basculer(actif) {
    this.memoire.coupe = !actif;
    this.relecture = false;
    this.ecrire();
    if (!actif) this.api.annoncer(this.textes.coupe);
    this.api.redessiner();
  }

  /** Depuis le menu : feuilleter tous les conseils, à tout moment de la campagne. */
  relire() {
    this.relecture = true;
    this.ferme = false;
    this.courant ??= this.conseils[0].id;
    this.api.redessiner();
  }

  /** Une autre campagne : on retrouve ce que le joueur y a vu, ou le tutoriel commence si elle débute. */
  suivre(etat) {
    const graine = etat.campagne?.graine ?? null;
    if (graine === this.campagne) return;
    this.campagne = graine;
    const connue = this.force === null ? this.memoire.campagnes[graine] : null;
    this.suivi = connue ? { suit: Boolean(connue.suit), vus: [...(connue.vus ?? [])] } : { suit: this.force ?? campagneDebutante(etat), vus: [] };
    Object.assign(this, { courant: null, ferme: false, nouveau: false, relecture: false });
    if (!connue && graine) this.ecrire();
  }

  conseil(id) {
    return this.conseils.find((c) => c.id === id) ?? null;
  }

  /** À chaque rafraîchissement de l'écran : le conseil du moment arrive, le volet se met à jour. */
  afficher(etat) {
    this.suivre(etat);
    const ctx = this.api.contexte();
    const montre = !ctx.cache && (this.relecture || (this.actif && this.suivi.suit));
    if (montre && !this.relecture) {
      const situation = situationDe(etat, this.api.moi(), ctx);
      const affiche = this.conseil(this.courant);
      // Un conseil ouvert reste le temps d'être lu, tant que sa situation dure et qu'on ne l'a pas
      // fermé ; ensuite vient le suivant. Volet replié, les conseils s'ajoutent dans l'onglet.
      const enLecture = affiche && !this.ferme && !this.memoire.replie
        && convient(affiche.quand, situation, this.suivi.vus) && this.horloge() - this.depuis < TEMPS_DE_LECTURE;
      const suivant = enLecture ? null : conseilDu(this.conseils, situation, this.suivi.vus);
      if (suivant) {
        this.suivi.vus.push(suivant.id);
        Object.assign(this, { courant: suivant.id, depuis: this.horloge(), ferme: false, nouveau: this.memoire.replie });
        this.ecrire();
      }
    }
    this.dessiner(montre);
  }

  dessiner(montre) {
    const c = this.conseil(this.courant);
    const ouvert = montre && c && !this.ferme && (this.relecture || !this.memoire.replie);
    // Sans rien à relire, pas d'onglet : le volet n'apparaît qu'avec le premier conseil.
    const onglet = montre && !ouvert && this.suivi.vus.length > 0;
    const dessin = !montre || (!ouvert && !onglet) ? 'rien' : ouvert ? `carte ${c.id} ${this.relecture}` : `onglet ${this.nouveau}`;
    if (dessin === this.dessin) return;
    this.dessin = dessin;
    this.volet.hidden = dessin === 'rien';
    if (dessin === 'rien') this.volet.innerHTML = '';
    else this.volet.innerHTML = ouvert ? this.htmlCarte(c) : this.htmlOnglet();
  }

  /** Les conseils qu'on peut feuilleter : tous depuis le menu, sinon ceux déjà vus, dans l'ordre. */
  feuillets() {
    return this.relecture ? this.conseils.map((c) => c.id) : this.suivi.vus;
  }

  htmlCarte(c) {
    const t = this.textes;
    const feuillets = this.feuillets();
    const rang = feuillets.indexOf(c.id);
    const touches = (c.touches ?? []).map(([touche, effet]) => `<dt>${echapper(touche)}</dt><dd>${echapper(effet)}</dd>`).join('');
    return `<article class="tuto-carte" role="status" aria-live="polite">
      <header>
        <span class="tuto-rang">${echapper(t.titre)}${feuillets.length > 1 ? ` ${rang + 1} sur ${feuillets.length}` : ''}</span>
        <button type="button" class="tuto-replier" data-tuto="replier" title="${echapper(t.replier)}" aria-label="${echapper(t.replier)}">&#x276F;</button>
      </header>
      <h2>${echapper(c.titre)}</h2>
      ${c.texte.map((p) => `<p>${texte(p)}</p>`).join('')}
      ${touches ? `<dl class="tuto-touches">${touches}</dl>` : ''}
      <div class="tuto-boutons">
        <button type="button" class="secondaire" data-tuto="avant" title="${echapper(t.avant)}" aria-label="${echapper(t.avant)}"${rang > 0 ? '' : ' disabled'}>&#x2039;</button>
        <button type="button" class="secondaire" data-tuto="apres" title="${echapper(t.apres)}" aria-label="${echapper(t.apres)}"${rang < feuillets.length - 1 ? '' : ' disabled'}>&#x203A;</button>
        ${c.montre ? `<button type="button" class="secondaire" data-tuto="montrer">${echapper(t.montrer)}</button>` : ''}
        <button type="button" data-tuto="compris">${echapper(t.compris)}</button>
      </div>
      ${this.relecture ? '' : `<label class="tuto-couper"><input type="checkbox" data-tuto="couper"> ${echapper(t.couper)}</label>`}
    </article>`;
  }

  htmlOnglet() {
    return `<button type="button" class="tuto-onglet${this.nouveau ? ' nouveau' : ''}" data-tuto="onglet">${echapper(this.textes.onglet)}</button>`;
  }

  clic(e) {
    const quoi = e.target.closest('[data-tuto]')?.dataset.tuto;
    if (!quoi || quoi === 'couper') return;
    if (quoi === 'montrer') {
      this.api.montrer(this.conseil(this.courant).montre);
      return;
    }
    if (quoi === 'compris') {
      this.ferme = true;
      this.relecture = false;
    } else if (quoi === 'replier' || quoi === 'onglet') {
      this.memoire.replie = quoi === 'replier';
      Object.assign(this, { ferme: false, nouveau: false, relecture: false });
      this.ecrire();
    } else {
      // Feuilleter : le conseil d'avant ou d'après, sans rien changer à ce qui a été vu.
      const feuillets = this.feuillets();
      this.courant = feuillets[feuillets.indexOf(this.courant) + (quoi === 'avant' ? -1 : 1)] ?? this.courant;
      this.dessin = null;
      this.dessiner(true);
      return;
    }
    this.api.redessiner();
  }
}
