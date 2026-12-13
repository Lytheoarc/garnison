// Création d'un personnage (13 décembre) : sa figure en pied, son nom, sa classe, ses
// caractéristiques avec leur +1, une qualité, un défaut et son apparence. Le même éditeur sert à la
// nouvelle campagne (accueil.js) et, à plusieurs, au premier tour de la première mission. Les règles
// sont dans src/core/creation.js : ici, on ne fait que montrer et rendre des choix.

import { echapper } from './forme.js';
import { htmlObjet } from './objets.js';
import { CARACTERISTIQUES, NOMS_CARAC, lireListe } from '../core/donnees.js';
import { graine as graineDe, Tirage } from '../core/des.js';
import { traitsDuGenre } from '../core/campagne.js';
import { profilDe } from '../core/mission.js';
import { bonusPossibles, choixAuSort, choixDe, pourquoiPasCreer } from '../core/creation.js';
import { choixVisibles, paletteDe, skinDe, TOILE } from '../render/figures.js';

const ECHELLE = 3;

/** Un personnage au hasard, différent de ceux déjà dans le groupe. */
export function personnageAuSort(donnees, regles, groupe = []) {
  const t = new Tirage(graineDe(`${Date.now()}|${Math.random()}`));
  return choixAuSort(t, donnees, regles, { classes: groupe.map((k) => k.archetype), noms: groupe.map((k) => k.nom) });
}

/** Le personnage à dessiner pour des choix : en linge, ou tel qu'une armure l'habillera. */
export function figureDe(donnees, choix, armure = false) {
  const a = donnees.archetypes.find((k) => k.id === choix.archetype);
  const { etoffe, peau, cheveux, coupe, barbe } = choix;
  return {
    archetype: a.id, camp: 'joueurs', role: 'champion', etat: 'debout', nom: choix.nom, visage: `${choix.nom}|${a.id}`,
    equipement: [...lireListe(a.equipement), ...(armure ? ['armure-legere'] : [])],
    ...([etoffe, peau, cheveux, coupe, barbe].some((k) => k != null) ? { apparence: { etoffe, peau, cheveux, coupe, barbe } } : {}),
  };
}

export class EditeurDePersonnage {
  /**
   * `api` : { donnees, regles, archetypes, dessinerFigure(ctx, u, options), dessinerPortrait(canvas, u),
   * groupe() (les choix des autres, pour le tirage au sort), surChangement(choix) }.
   */
  constructor(api) {
    this.api = api;
    this.armure = false;
    this.choix = null;
    this.element = document.createElement('div');
    this.element.className = 'creation';
    this.element.addEventListener('click', (e) => this.clic(e));
    // Les touches de la carte de combat ne doivent pas agir pendant qu'on crée.
    this.element.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    this.element.addEventListener('input', (e) => {
      if (e.target.name !== 'nom-du-personnage') return;
      this.choix.nom = e.target.value;
      this.api.surChangement(this.choix);
    });
  }

  montrer(choix) {
    this.choix = choix;
    this.dessiner();
  }

  clic(e) {
    const b = e.target.closest('[data-creer]');
    if (!b) return;
    const [cle, valeur] = b.dataset.creer.split(':');
    if (cle === 'sort') {
      const groupe = this.api.groupe();
      Object.assign(this.choix, personnageAuSort(this.api.donnees, this.api.regles, groupe));
    } else if (cle === 'armure') this.armure = !this.armure;
    else {
      this.choix[cle] = /^\d+$/.test(valeur) ? Number(valeur) : valeur;
      // Une autre classe n'a pas les mêmes maximums : le +1 repart au hasard s'il ne tient plus.
      const classe = this.api.donnees.archetypes.find((a) => a.id === this.choix.archetype);
      const possibles = bonusPossibles(this.api.donnees, classe);
      if (!possibles.includes(this.choix.bonus)) [this.choix.bonus] = possibles;
    }
    const geste = b.dataset.creer;
    this.dessiner();
    this.element.querySelector(`[data-creer="${CSS.escape(geste)}"]`)?.focus({ preventScroll: true });
    this.api.surChangement(this.choix);
  }

  dessiner() {
    const { donnees } = this.api;
    const k = this.choix;
    const { textes } = donnees.creation;
    const classe = donnees.archetypes.find((a) => a.id === k.archetype);
    const skin = donnees.skins.skins[classe.id];
    this.element.innerHTML = `
      <div class="creation-figure">
        <canvas width="${TOILE.largeur * ECHELLE}" height="${TOILE.hauteur * ECHELLE}" role="img" aria-label="${echapper(`${k.nom}, ${classe.nom}`)}"></canvas>
        <p class="creation-mot">${echapper(skin.caractere)}</p>
        ${lireListe(classe.equipement).includes('armure-legere') ? '' : `<button type="button" class="secondaire" data-creer="armure" aria-pressed="${this.armure}" title="${echapper(textes.armure)}">${this.armure ? 'Voir au départ' : 'Voir en armure'}</button>`}
      </div>
      <div class="creation-choix">
        <div class="creation-nom">
          <label>Nom <input name="nom-du-personnage" maxlength="22" autocomplete="off" spellcheck="false" value="${echapper(k.nom)}"></label>
          <button type="button" class="secondaire" data-creer="sort">🎲 Au hasard</button>
        </div>
        <h3>Classe</h3>
        <div class="creation-classes">${this.htmlClasses()}</div>
        <p class="creation-classe"><strong>${echapper(classe.nom)}</strong> <span class="discret">${echapper(classe.peuple)} · ${echapper(classe.point_fort)}</span></p>
        <p class="creation-armes">${lireListe(classe.equipement).map((id) => htmlObjet(donnees, id)).join(' ')}</p>
        <ul class="creation-capacites">${this.htmlCapacites(classe)}</ul>
        <h3>Point fort <small>${echapper(textes.bonus)}</small></h3>
        <div class="creation-profil">${this.htmlProfil(classe)}</div>
        <div class="creation-traits">
          <div><h3>Qualité <small>${echapper(textes.qualite)}</small></h3>${this.htmlTraits('positif', 'qualite')}</div>
          <div><h3>Défaut <small>${echapper(textes.defaut)}</small></h3>${this.htmlTraits('negatif', 'defaut')}</div>
        </div>
        <h3>Apparence</h3>
        <div class="creation-apparence">${this.htmlApparence(classe)}</div>
      </div>`;
    this.dessinerEnPied(this.element.querySelector('.creation-figure canvas'), figureDe(donnees, k, this.armure));
    for (const canvas of this.element.querySelectorAll('canvas[data-classe]')) {
      this.api.dessinerPortrait(canvas, { ...figureDe(donnees, { ...k, archetype: canvas.dataset.classe }, true) });
    }
  }

  /** La figure en pied, agrandie jusqu'à remplir son cadre : un nain y tient autant de place qu'un ogre. */
  dessinerEnPied(canvas, u) {
    const brouillon = document.createElement('canvas');
    brouillon.width = TOILE.largeur * ECHELLE;
    brouillon.height = TOILE.hauteur * ECHELLE;
    const ctx = brouillon.getContext('2d', { willReadFrequently: true });
    this.api.dessinerFigure(ctx, u, { echelle: ECHELLE });
    const { data, width, height } = ctx.getImageData(0, 0, brouillon.width, brouillon.height);
    const cadre = { g: width, d: 0, h: height, b: 0 };
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        if (data[(y * width + x) * 4 + 3] < 40) continue;
        cadre.g = Math.min(cadre.g, x);
        cadre.d = Math.max(cadre.d, x);
        cadre.h = Math.min(cadre.h, y);
        cadre.b = Math.max(cadre.b, y);
      }
    }
    if (cadre.d <= cadre.g) return;
    const [l, h] = [cadre.d - cadre.g, cadre.b - cadre.h];
    const zoom = Math.min((canvas.width * 0.86) / l, (canvas.height * 0.84) / h);
    canvas.getContext('2d').drawImage(brouillon, cadre.g, cadre.h, l, h, (canvas.width - l * zoom) / 2, canvas.height * 0.93 - h * zoom, l * zoom, h * zoom);
  }

  htmlClasses() {
    return this.api.archetypes.map((a) => `<button type="button" data-creer="archetype:${a.id}" aria-pressed="${a.id === this.choix.archetype}" title="${echapper(a.point_fort)}">
      <canvas data-classe="${a.id}" width="96" height="96" aria-hidden="true"></canvas><span>${echapper(a.nom)}</span></button>`).join('');
  }

  /** Les six capacités de la classe : celles du départ, puis celles qu'il débloquera. */
  htmlCapacites(classe) {
    const siennes = Object.values(this.api.regles.capacites).filter((c) => c.archetype === classe.id);
    return siennes.map((c) => `<li class="${c.depart ? '' : 'plus-tard'}" title="${echapper(`${c.description}${c.depart ? '' : ' À débloquer avec l\'expérience.'}`)}"><span aria-hidden="true">${c.icone}</span> ${echapper(c.nom)}</li>`).join('');
  }

  htmlProfil(classe) {
    const profil = profilDe(classe);
    const possibles = bonusPossibles(this.api.donnees, classe);
    return CARACTERISTIQUES.map((c) => {
      const choisi = this.choix.bonus === c;
      return `<button type="button" data-creer="bonus:${c}" aria-pressed="${choisi}" ${possibles.includes(c) ? '' : 'disabled'} title="${possibles.includes(c) ? '+1 ici' : 'ne peut pas recevoir le +1'}">
        <small>${NOMS_CARAC[c] ?? c}</small><b>${profil[c] + (choisi ? 1 : 0)}</b></button>`;
    }).join('');
  }

  htmlTraits(genre, cle) {
    return `<div class="creation-liste">${traitsDuGenre(this.api.donnees, genre).map((t) => `<button type="button" class="${genre}" data-creer="${cle}:${t.id}" aria-pressed="${this.choix[cle] === t.id}"><b>${echapper(t.nom)}</b><small>${echapper(t.effet)}</small></button>`).join('')}</div>`;
  }

  /** Les pastilles montrent la couleur qu'elles donnent, calculée comme le dessin. */
  htmlApparence(classe) {
    const { skins } = this.api.donnees;
    const A = skins.apparence;
    const V = skins.variations;
    const voit = choixVisibles(skins, classe.id);
    const skin = skinDe(skins, { archetype: classe.id });
    const pastille = (cle, i, nom, couleurs) => `<button type="button" class="pastille" data-creer="${cle}:${i}" aria-pressed="${this.choix[cle] === i}" aria-label="${echapper(nom)}" title="${echapper(nom)}" style="background: ${couleurs}"></button>`;
    const mot = (cle, o) => `<button type="button" class="secondaire" data-creer="${cle}:${o.id}" aria-pressed="${(this.choix[cle] ?? voit.defaut[cle]) === o.id}">${echapper(o.nom)}</button>`;
    const rangs = [
      ['etoffe', 'Étoffe', A.etoffes.map((nom, i) => { const c = paletteDe(skins, skin, i); return pastille('etoffe', i, nom, `linear-gradient(135deg, ${c.tissu} 55%, ${c.accent} 55%)`); })],
      ['peau', 'Peau', A.peaux.map((nom, i) => pastille('peau', i, nom, V.peaux[i]))],
      ['cheveux', 'Cheveux', A.cheveux.map((nom, i) => pastille('cheveux', i, nom, V.cheveux[i]))],
      ['coupe', 'Coupe', A.coupes.map((o) => mot('coupe', o))],
      ['barbe', 'Barbe', A.barbes.map((o) => mot('barbe', o))],
    ];
    return rangs.filter(([cle]) => voit[cle]).map(([, nom, boutons]) => `<div role="group" aria-label="${nom}"><span class="discret">${nom}</span><div>${boutons.join('')}</div></div>`).join('');
  }
}

/**
 * Un joueur crée son champion au début de la première mission (à plusieurs, l'hôte a lancé la
 * campagne avant que ses amis arrivent). `api` : celle de l'éditeur, plus etat() et creer(perso, choix).
 */
export class CreationEnJeu {
  constructor(panneau, api) {
    this.panneau = panneau;
    this.api = api;
    this.perso = null;
    const autres = () => api.etat().campagne.personnages.filter((p) => p.id !== this.perso);
    this.editeur = new EditeurDePersonnage({ ...api, groupe: autres, surChangement: () => {} });
    panneau.addEventListener('click', (e) => {
      const faire = e.target.closest('[data-creation]')?.dataset.creation;
      if (faire === 'valider') api.creer(this.perso, this.editeur.choix);
      if (faire) this.fermer();
    });
    panneau.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.fermer(); });
  }

  ouvrir(persoId) {
    const p = this.api.etat().campagne.personnages.find((k) => k.id === persoId);
    if (!p || pourquoiPasCreer(this.api.etat(), persoId)) return;
    this.perso = persoId;
    this.panneau.innerHTML = `<div class="cadre"><h2>${echapper(this.api.donnees.creation.textes.titre)}</h2><div class="creation-pied">
      <button type="button" class="secondaire" data-creation="fermer">Garder ${echapper(p.nom)} tel quel</button>
      <button type="button" data-creation="valider">Prendre ce personnage</button></div></div>`;
    this.editeur.montrer(choixDe(this.api.donnees, p));
    this.panneau.querySelector('h2').after(this.editeur.element);
    this.panneau.hidden = false;
    this.editeur.element.querySelector('input').focus({ preventScroll: true });
  }

  fermer() {
    this.panneau.hidden = true;
    this.perso = null;
  }

  /** La mission a commencé pendant qu'on hésitait : la création se referme. */
  verifier(etat) {
    if (this.perso && pourquoiPasCreer(etat, this.perso)) this.fermer();
  }
}
