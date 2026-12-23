// Écran d'accueil (V2, 11 décembre) : le titre sur la scène du combat assombrie, puis Continuer,
// Nouvelle campagne, Jouer à plusieurs, Sauvegardes (deux emplacements, fichiers texte) et
// Réglages. Aucune règle ici : tout passe par l'`api` que donne app.js.

import { echapper } from './forme.js';
import { brancherPotards, htmlPotards } from './potards.js';
import { htmlViePrivee } from './salon.js';
import { EMPLACEMENTS, fichierTexte, lireFichier, telecharger } from './sauvegardes.js';
import { saisonDe, titreSaison } from '../core/saisons.js';
import { normaliserCode } from '../net/protocole.js';
import { EditeurDePersonnage, figureDe, personnageAuSort } from './creation.js';

const MENU = [
  ['continuer', 'Continuer'],
  ['nouvelle', 'Nouvelle campagne', 'Créer ses champions et fonder le camp'],
  ['plusieurs', 'Jouer à plusieurs', 'Héberger un salon ou rejoindre des amis'],
  ['sauvegardes', 'Sauvegardes', 'Deux emplacements, fichiers texte'],
  ['reglages', 'Réglages', 'Musique, ambiance et bruitages'],
];

/** Combien de champions au départ : un par joueur. */
const CHAMPIONS = { min: 2, depart: 4, max: 6 };

/** Ce qu'on montre d'une partie : la mission, la saison, où en est le groupe, ses portraits. */
function resumePartie(etat, donnees) {
  const c = etat?.campagne;
  if (!c) return { titre: etat?.mission?.nom ?? 'Partie', lignes: [], groupe: [] };
  const ou = etat.mode === 'carte' ? 'sur la carte du monde' : etat.mode === 'apres' ? 'au retour de mission' : etat.issue ? 'combat terminé' : `en combat, ${etat.mission?.nom ?? ''}`;
  const vivants = c.personnages.filter((p) => p.etat === 'actif' || p.etat === 'captif');
  const groupe = [...vivants.filter((p) => p.role === 'champion'), ...vivants.filter((p) => p.role !== 'champion')];
  const tombes = c.cimetiere?.length ?? 0;
  return {
    titre: `Mission ${c.numero}`,
    lignes: [titreSaison(saisonDe(donnees, c.numero)), ou, `${groupe.length} au groupe${tombes ? ` · ${tombes} tombe${tombes > 1 ? 's' : ''}` : ''}`],
    groupe,
  };
}

const dateLisible = (t) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export class EcranAccueil {
  /**
   * `api` : { session() ; sauvegardes ; donnees ; regles ; archetypes ; dessinerFigure(ctx, u, options) ; lancer(options) ; charger(n) ;
   * remplacer(etat) ; creer(pseudo) ; rejoindre(code, pseudo) ; ouvrirSalon() ; quitterSalon() ;
   * pseudo() ; sons ; dessinerPortrait(canvas, p) ;
   * surBascule(ouvert) }. Les fonctions qui touchent au réseau sont asynchrones.
   */
  constructor(panneau, api) {
    this.panneau = panneau;
    this.api = api;
    this.vue = 'menu';
    this.message = null;
    this.erreur = null;
    this.occupe = null;
    this.arme = null; // l'emplacement dont l'effacement attend sa confirmation
    this.nouvelle = { groupe: [], choisi: 0, suivants: 1, toutes: false, graine: '', emplacement: null, options: false };
    this.editeur = new EditeurDePersonnage({ ...api, groupe: () => this.nouvelle.groupe, surChangement: () => this.afficherGroupe() });
    this.saisi = { pseudo: null, code: '' }; // gardés quand le panneau se redessine
    panneau.addEventListener('click', (e) => this.clic(e));
    brancherPotards(panneau, api.sons, () => this.afficher());
    panneau.addEventListener('change', (e) => this.changement(e));
    panneau.addEventListener('input', (e) => this.saisie(e));
    panneau.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.id === 'accueil-code') this.lancer('rejoindre');
      if (e.key === 'Escape') this.retour();
      e.stopPropagation();
    });
    panneau.addEventListener('dragover', (e) => { if (e.target.closest('[data-emplacement]')) e.preventDefault(); });
    panneau.addEventListener('drop', (e) => {
      const carte = e.target.closest('[data-emplacement]');
      const fichier = e.dataTransfer?.files?.[0];
      if (!carte || !fichier) return;
      e.preventDefault();
      this.importer(fichier, Number(carte.dataset.emplacement));
    });
  }

  get ouvert() {
    return !this.panneau.hidden;
  }

  ouvrir(vue = 'menu') {
    clearTimeout(this.sortie);
    this.vue = vue;
    this.message = this.erreur = null;
    this.panneau.hidden = false;
    this.panneau.classList.remove('sortie');
    this.afficher();
    this.api.surBascule(true);
  }

  fermer() {
    if (!this.ouvert) return;
    this.panneau.classList.add('sortie');
    this.sortie = setTimeout(() => { this.panneau.hidden = true; }, 350);
    this.api.surBascule(false);
  }

  /** Échap : un sous-écran revient au menu ; le menu reste (Continuer y est). */
  retour() {
    if (this.vue === 'menu') return;
    this.vue = 'menu';
    this.message = this.erreur = null;
    this.afficher();
  }

  get session() {
    return this.api.session();
  }

  get enLigne() {
    return this.session.role === 'hote' || this.session.role === 'client';
  }

  afficher() {
    if (!this.ouvert) return;
    const vues = { nouvelle: () => this.htmlNouvelle(), plusieurs: () => this.htmlPlusieurs(), sauvegardes: () => this.htmlSauvegardes(), reglages: () => this.htmlReglages() };
    this.panneau.innerHTML = `
      <div class="accueil-brume" aria-hidden="true"></div>
      <div class="accueil-colonne">
        <h1 class="accueil-titre">Garnison</h1>
        <p class="accueil-devise">Une garnison à tenir, des héros à enterrer.</p>
        <nav class="accueil-menu" aria-label="Menu">${this.htmlMenu()}</nav>
        <p class="accueil-credits">Polices Grenze Gotisch et Alegreya (licence SIL OFL) · rendu 3D three.js (licence MIT)</p>
      </div>
      ${vues[this.vue] ? `<div class="accueil-vue">${vues[this.vue]()}</div>` : ''}`;
    this.panneau.classList.toggle('large', this.vue === 'nouvelle');
    if (this.vue === 'nouvelle') {
      this.editeur.montrer(this.nouvelle.groupe[this.nouvelle.choisi], this.nouvelle.choisi + 1);
      this.panneau.querySelector('#creation-ici').append(this.editeur.element);
      this.afficherGroupe();
    }
    for (const canvas of this.panneau.querySelectorAll('canvas[data-portrait]')) {
      const [n, i] = canvas.dataset.portrait.split(':').map(Number);
      const etat = n ? this.api.sauvegardes.lire(n) : this.session.etat;
      const p = resumePartie(etat, this.api.donnees).groupe[i];
      if (p) this.api.dessinerPortrait(canvas, p);
    }
  }

  htmlMenu() {
    const s = this.session;
    const sauve = this.api.sauvegardes;
    const peutContinuer = this.enLigne || sauve.occupe(sauve.actif);
    return MENU.map(([id, nom, aide]) => {
      if (id === 'continuer') {
        if (!peutContinuer) return '';
        const r = resumePartie(s.etat, this.api.donnees);
        const salon = s.role === 'hote' ? `salon ${s.code} ouvert` : s.role === 'client' ? `salon ${s.code}` : '';
        aide = [r.titre, r.lignes[0], salon].filter(Boolean).join(' · ');
      }
      const refuse = id === 'nouvelle' && s.role === 'client';
      return `<button type="button" class="accueil-entree${id === 'continuer' ? ' principale' : ''}${this.vue === id ? ' choisi' : ''}" data-accueil="${id}" ${refuse ? 'disabled title="Seul l\'hôte lance une campagne"' : ''}>
        <span class="accueil-entree-nom">${nom}</span><span class="accueil-entree-aide">${echapper(aide)}</span></button>`;
    }).join('');
  }

  notes() {
    return [
      this.occupe ? `<p class="salon-occupe">${echapper(this.occupe)}</p>` : '',
      this.erreur ? `<p class="salon-erreur">${echapper(this.erreur)}</p>` : '',
      this.message ? `<p class="salon-message">${echapper(this.message)}</p>` : '',
    ].join('');
  }

  // ---------- Nouvelle campagne ----------
  htmlNouvelle() {
    const n = this.nouvelle;
    while (n.groupe.length < CHAMPIONS.depart) n.groupe.push(personnageAuSort(this.api.donnees, this.api.regles, n.groupe));
    const sauve = this.api.sauvegardes;
    const ici = n.emplacement ?? sauve.actif;
    const nombres = (cle, valeurs) => valeurs.map((v) => `<button type="button" class="secondaire${n[cle] === v ? ' choisi' : ''}" data-nouvelle="${cle}" data-valeur="${v}">${v}</button>`).join('');
    const emplacements = EMPLACEMENTS.map((k) => `<button type="button" class="secondaire${k === ici ? ' choisi' : ''}" data-nouvelle="emplacement" data-valeur="${k}">${k}${sauve.occupe(k) ? ' (occupé)' : ' (vide)'}</button>`).join('');
    return `<h2>Ceux qui vont fonder la garnison</h2>
      <p class="discret">Un champion par joueur, de ${CHAMPIONS.min} à ${CHAMPIONS.max}. Ses suivants se présenteront au départ.</p>
      <div class="groupe-creation">${this.htmlGroupe()}</div>
      <div id="creation-ici"></div>
      <details class="options-campagne" ${n.options ? 'open' : ''}><summary>Réglages de la campagne</summary>
        <p>Suivants par champion :</p><div class="boutons">${nombres('suivants', [0, 1, 2])}</div>
        <p>Emplacement de sauvegarde :</p><div class="boutons">${emplacements}</div>
        <label class="case-a-cocher"><input id="accueil-toutes" type="checkbox" ${n.toutes ? 'checked' : ''}> Les six capacités dès le départ (essais)</label>
        <label>Graine (facultative) <input id="accueil-graine" autocomplete="off" spellcheck="false" placeholder="au hasard" value="${echapper(n.graine)}"></label>
      </details>
      <div class="creation-pied">
        ${sauve.occupe(ici) ? `<span class="accueil-alerte">La campagne de l'emplacement ${ici} sera remplacée. Télécharge-la d'abord si tu veux la garder.</span>` : '<span></span>'}
        <button type="button" id="lancer-mission" data-accueil-faire="lancer">Partir fonder le camp</button>
      </div>`;
  }

  /** Les champions du groupe, en médaillons : on clique pour créer, on en ajoute ou on en retire. */
  htmlGroupe() {
    const { groupe, choisi } = this.nouvelle;
    const classe = (id) => this.api.archetypes.find((a) => a.id === id)?.nom ?? '';
    return `${groupe.map((k, i) => `<button type="button" data-champion="${i}" aria-pressed="${i === choisi}"><canvas width="96" height="96" aria-hidden="true"></canvas><b>${echapper(k.nom || 'Sans nom')}</b><small>${echapper(classe(k.archetype))}</small></button>`).join('')}
      ${groupe.length < CHAMPIONS.max ? '<button type="button" class="ajouter" data-champion="ajouter">Ajouter</button>' : ''}
      ${groupe.length > CHAMPIONS.min ? `<button type="button" class="ajouter" data-champion="retirer">Retirer ${echapper(groupe[choisi].nom || 'ce champion')}</button>` : ''}`;
  }

  afficherGroupe() {
    const zone = this.panneau.querySelector('.groupe-creation');
    if (!zone) return;
    zone.innerHTML = this.htmlGroupe();
    for (const b of zone.querySelectorAll('[data-champion] canvas')) this.api.dessinerPortrait(b, figureDe(this.api.donnees, this.nouvelle.groupe[Number(b.parentElement.dataset.champion)]));
  }

  /** Un clic sur un médaillon : choisir, ajouter ou retirer un champion. */
  choisirChampion(quoi) {
    const n = this.nouvelle;
    if (quoi === 'ajouter') {
      n.groupe.push(personnageAuSort(this.api.donnees, this.api.regles, n.groupe));
      n.choisi = n.groupe.length - 1;
    } else if (quoi === 'retirer') {
      n.groupe.splice(n.choisi, 1);
      n.choisi = Math.min(n.choisi, n.groupe.length - 1);
    } else n.choisi = Number(quoi);
    this.editeur.montrer(n.groupe[n.choisi], n.choisi + 1);
    this.afficherGroupe();
  }

  // ---------- Jouer à plusieurs ----------
  htmlPlusieurs() {
    const s = this.session;
    if (this.enLigne) {
      return `<h2>Jouer à plusieurs</h2>
        <p>${s.role === 'hote' ? `Ton salon <strong>${echapper(s.code)}</strong> est ouvert.` : `Tu joues dans le salon <strong>${echapper(s.code)}</strong>.`}</p>
        <div class="boutons"><button type="button" data-accueil-faire="ouvrir-salon">Voir le salon</button>
        <button type="button" class="secondaire" data-accueil-faire="quitter-salon">${s.role === 'hote' ? 'Fermer le salon' : 'Quitter le salon'}</button></div>`;
    }
    const sauve = this.api.sauvegardes;
    const r = resumePartie(s.etat, this.api.donnees);
    return `<h2>Jouer à plusieurs</h2>
      <p class="discret">L'hôte calcule la partie dans son navigateur ; ses amis rejoignent avec un code de 5 lettres, chacun chez soi. On se parle sur Discord.</p>
      <label>Ton pseudo <input id="accueil-pseudo" maxlength="24" autocomplete="nickname" value="${echapper(this.saisi.pseudo ?? this.api.pseudo())}" placeholder="Pseudo"></label>
      <div class="salon-colonnes">
        <div>
          <p><strong>Héberger</strong></p>
          <p class="discret">La campagne de l'emplacement ${sauve.actif} (${echapper(r.titre)}) devient celle du salon.</p>
          <button type="button" data-accueil-faire="creer" ${this.occupe ? 'disabled' : ''}>Créer un salon</button>
        </div>
        <div>
          <p><strong>Rejoindre</strong></p>
          <input id="accueil-code" maxlength="80" autocomplete="off" spellcheck="false" placeholder="Code, ex. K7XQ2" value="${echapper(this.saisi.code)}">
          <button type="button" class="secondaire" data-accueil-faire="rejoindre" ${this.occupe ? 'disabled' : ''}>Rejoindre</button>
        </div>
      </div>
      ${this.notes()}`;
  }

  // ---------- Sauvegardes ----------
  htmlSauvegardes() {
    const sauve = this.api.sauvegardes;
    const client = this.session.role === 'client';
    const cartes = EMPLACEMENTS.map((n) => {
      const etat = sauve.lire(n);
      const actif = n === sauve.actif;
      const tete = `<h3>Emplacement ${n}${actif ? ' <span class="discret">· en cours</span>' : ''}</h3>`;
      const importer = `<label class="bouton-fichier secondaire">Importer un fichier<input type="file" accept=".txt,text/plain" data-importer="${n}" hidden></label>`;
      if (!etat) {
        return `<article class="emplacement vide" data-emplacement="${n}">${tete}
          <p class="discret">${sauve.occupe(n) ? 'Sauvegarde illisible (version trop ancienne).' : 'Vide. Dépose ici un fichier de sauvegarde, ou importe-le.'}</p>
          <div class="boutons">${client ? '' : importer}${sauve.occupe(n) && !actif ? `<button type="button" class="secondaire${this.arme === n ? ' danger' : ''}" data-accueil-faire="effacer" data-n="${n}">${this.arme === n ? 'Confirmer l\'effacement' : 'Effacer'}</button>` : ''}</div></article>`;
      }
      const r = resumePartie(etat, this.api.donnees);
      const quand = sauve.quand(n);
      return `<article class="emplacement${actif ? ' actif' : ''}" data-emplacement="${n}">${tete}
        <p><strong>${echapper(r.titre)}</strong> · ${r.lignes.map(echapper).join(' · ')}</p>
        <div class="emplacement-portraits">${r.groupe.slice(0, 8).map((p, i) => `<canvas width="56" height="56" data-portrait="${n}:${i}" title="${echapper(p.nom)}, ${echapper(p.metier ?? '')}"></canvas>`).join('')}</div>
        ${quand ? `<p class="discret">Enregistrée le ${dateLisible(quand)}</p>` : ''}
        <div class="boutons">
          ${client ? '' : `<button type="button" data-accueil-faire="charger" data-n="${n}">${actif ? 'Recharger' : 'Charger'}</button>`}
          <button type="button" class="secondaire" data-accueil-faire="telecharger" data-n="${n}">Télécharger (.txt)</button>
          ${client ? '' : importer}
          ${actif ? '' : `<button type="button" class="secondaire${this.arme === n ? ' danger' : ''}" data-accueil-faire="effacer" data-n="${n}">${this.arme === n ? 'Confirmer l\'effacement' : 'Effacer'}</button>`}
        </div></article>`;
    }).join('');
    return `<h2>Sauvegardes</h2>
      <p class="discret">${client ? 'Tu joues chez l\'hôte : la campagne s\'enregistre chez lui. Tes emplacements restent intacts.' : 'La partie s\'enregistre seule dans l\'emplacement en cours. Pour jouer avec les amis, l\'hôte charge la campagne puis ouvre le salon.'}</p>
      <div class="emplacements">${cartes}</div>
      ${this.notes()}`;
  }

  // ---------- Réglages ----------
  htmlReglages() {
    return `<h2>Réglages</h2>${htmlPotards(this.api.sons)}${htmlViePrivee()}`;
  }

  // ---------- Commandes ----------
  clic(e) {
    const entree = e.target.closest('[data-accueil]');
    if (entree) {
      const id = entree.dataset.accueil;
      if (id === 'continuer') return this.fermer();
      this.vue = this.vue === id ? 'menu' : id;
      this.message = this.erreur = null;
      this.arme = null;
      return this.afficher();
    }
    const champion = e.target.closest('[data-champion]');
    if (champion) return this.choisirChampion(champion.dataset.champion);
    const nombre = e.target.closest('[data-nouvelle]');
    if (nombre) {
      this.nouvelle.options = true;
      this.nouvelle[nombre.dataset.nouvelle] = Number(nombre.dataset.valeur);
      return this.afficher();
    }
    const faire = e.target.closest('[data-accueil-faire]');
    if (faire) this.lancer(faire.dataset.accueilFaire, Number(faire.dataset.n));
  }

  changement(e) {
    const t = e.target;
    if (t.id === 'accueil-toutes') this.nouvelle.toutes = t.checked;
    if (t.dataset.importer && t.files?.[0]) this.importer(t.files[0], Number(t.dataset.importer));
  }

  saisie(e) {
    if (e.target.id === 'accueil-graine') this.nouvelle.graine = e.target.value;
    if (e.target.id === 'accueil-pseudo') this.saisi.pseudo = e.target.value;
    if (e.target.id === 'accueil-code') this.saisi.code = e.target.value;
  }

  async importer(fichier, n) {
    try {
      const etat = lireFichier(await fichier.text(), this.api.donnees);
      this.api.sauvegardes.choisir(n);
      this.api.remplacer(etat);
      this.message = `Campagne importée dans l'emplacement ${n} : elle est en cours.`;
      this.erreur = null;
    } catch (erreur) {
      this.erreur = `Fichier refusé : ${erreur.message}.`;
      this.message = null;
    }
    this.afficher();
  }

  async lancer(quoi, n) {
    const sauve = this.api.sauvegardes;
    if (quoi === 'lancer') {
      const o = this.nouvelle;
      sauve.choisir(o.emplacement ?? sauve.actif);
      this.api.lancer({ champions: o.groupe, suivants: o.suivants, toutes: o.toutes, graine: o.graine.trim() });
      Object.assign(o, { groupe: [], choisi: 0, options: false });
      o.graine = '';
      o.emplacement = null;
      this.vue = 'menu';
      return this.fermer();
    }
    if (quoi === 'charger') {
      const etat = sauve.lire(n);
      if (!etat) return;
      sauve.choisir(n);
      this.api.remplacer(etat);
      this.vue = 'menu';
      return this.fermer();
    }
    if (quoi === 'telecharger') {
      const etat = sauve.lire(n);
      if (etat) telecharger(fichierTexte(etat, resumePartie(etat, this.api.donnees).titre), `garnison-emplacement-${n}-${new Date().toISOString().slice(0, 10)}.txt`);
      return;
    }
    if (quoi === 'effacer') {
      clearTimeout(this.minuterieArme);
      if (this.arme !== n) {
        this.arme = n;
        this.minuterieArme = setTimeout(() => { this.arme = null; this.afficher(); }, 4000);
      } else {
        this.arme = null;
        sauve.effacer(n);
        this.message = `Emplacement ${n} effacé.`;
      }
      return this.afficher();
    }
    if (quoi === 'ouvrir-salon') { this.fermer(); return this.api.ouvrirSalon(); }
    if (quoi === 'quitter-salon') { this.api.quitterSalon(); return this.afficher(); }
    if (quoi === 'creer' || quoi === 'rejoindre') {
      const pseudo = (this.panneau.querySelector('#accueil-pseudo')?.value ?? '').trim();
      const code = normaliserCode(this.panneau.querySelector('#accueil-code')?.value);
      if (!pseudo) { this.erreur = 'Choisis d\'abord un pseudo.'; return this.afficher(); }
      if (quoi === 'rejoindre' && !code) { this.erreur = 'Code à 5 caractères, sans 0, O, 1, I ni L.'; return this.afficher(); }
      this.occupe = quoi === 'creer' ? 'Ouverture du salon…' : `Connexion au salon ${code}…`;
      this.erreur = null;
      this.afficher();
      try {
        await (quoi === 'creer' ? this.api.creer(pseudo) : this.api.rejoindre(code, pseudo));
        this.occupe = null;
        this.vue = 'menu';
        this.fermer();
        this.api.ouvrirSalon();
      } catch (erreur) {
        this.occupe = null;
        this.erreur = erreur.message;
        this.afficher();
      }
    }
  }
}
