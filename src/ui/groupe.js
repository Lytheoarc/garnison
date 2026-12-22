// Panneau de gauche : la carte du personnage choisi (portrait, niveau, caractéristiques, armes
// rangées par corps à corps et tir, protections, sac), puis le groupe, joueur par joueur, et les
// ennemis, une ligne courte chacun. En combat il lit les combattants ; sur la carte du monde et
// après la mission, les personnages de la campagne. Aucune règle ici.

import * as Q from '../core/requetes.js';
import { forceArme } from '../core/regles.js';
import { niveauDe } from '../core/niveaux.js';
import { CARACTERISTIQUES, NOMS_CARAC } from '../core/donnees.js';
import { joueursDuGroupe } from '../render/couleurs.js';
import { echapper, vies } from './forme.js';
import { htmlObjet, rayonDe } from './objets.js';
import { ETATS, RANGS, TITRES_CARAC, texteEffet } from './textes.js';

/** Les rayons de la carte, dans l'ordre : leur titre, et ce qu'on écrit quand il n'y a rien. */
const RAYONS = [['melee', '⚔️', 'Corps à corps', 'à mains nues'], ['tir', '🏹', 'Tir', null], ['protection', '🛡️', 'Protection', null], ['objet', '🎒', 'Sac', null]];

const majuscule = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');

export class PanneauGroupe {
  /**
   * `zones` : { carte, groupe, titreGroupe, ennemis, titreEnnemis } ; `api` : { donnees, ui, moi(),
   * peutAgir(etat, u), choisir(id), ouvrirFiche(id), dessinerPortrait(canvas, u), renommer(id, nom), montrer(id),
   * peutCreer(etat, p), creer(id) }.
   */
  constructor(zones, api) {
    this.zones = zones;
    this.api = api;
    this.montre = null; // le dernier personnage montré : la carte ne se vide pas entre deux choix
    this.saisie = false; // un nom est en train d'être écrit : la carte ne se redessine pas
    zones.carte.addEventListener('click', (e) => { if (e.target.closest('[data-renommer]')) this.ecrireLeNom(); });
    zones.carte.addEventListener('click', (e) => { const b = e.target.closest('[data-creer-perso]'); if (b) api.creer(b.dataset.creerPerso); });
    zones.carte.addEventListener('dblclick', (e) => { if (this.montre && !e.target.closest('input, button')) api.ouvrirFiche(this.montre); });
  }

  /** Les gens du groupe, du plus à jour : la campagne entre deux combats, les combattants sinon. */
  groupe(etat) {
    if ((etat.mode ?? 'combat') !== 'combat' && etat.campagne) {
      const tombes = etat.campagne.voyage?.tombes ?? [];
      // Tant que les dés de la progression roulent, la carte ne dévoile pas leur résultat.
      const avant = (p) => (etat.mode === 'apres' && etat.apres?.etape === 'joueurs' && Q.combattant(etat, p.id)?.base) || p.profil;
      return etat.campagne.personnages
        .filter((p) => p.etat !== 'mort' && (p.role !== 'suivant' || p.champion))
        .map((p) => ({ ...p, profil: avant(p), camp: 'joueurs', etat: tombes.includes(p.id) ? 'hors-de-combat' : 'debout', situation: p.etat === 'captif' ? 'captif' : tombes.includes(p.id) ? 'blessé en route' : '' }));
    }
    return Q.duCamp(etat, 'joueurs');
  }

  afficher(etat) {
    const enCombat = (etat.mode ?? 'combat') === 'combat';
    const gens = this.groupe(etat);
    const ennemis = enCombat ? Q.duCamp(etat, 'ennemis') : [];
    this.couleurs = joueursDuGroupe(enCombat ? etat : { combattants: gens, joueurs: etat.joueurs });
    const { ui } = this.api;
    const voulu = [ui.examine, ui.selection, this.montre].map((id) => [...gens, ...ennemis].find((u) => u.id === id)).find(Boolean)
      ?? gens.find((u) => u.joueur === this.api.moi()) ?? gens[0] ?? null;
    if (!this.saisie || voulu?.id !== this.montre) this.afficherCarte(etat, voulu);
    this.afficherGroupe(etat, gens, enCombat);
    this.zones.ennemis.replaceChildren(...ennemis.map((u) => this.ligne(etat, u)));
    this.zones.titreEnnemis.hidden = !ennemis.length;
    this.zones.titreEnnemis.textContent = `Ennemis · ${Q.presents(etat, 'ennemis').length} sur ${ennemis.length}`;
    this.zones.titreEnnemis.title = etat.mission?.bande?.nom ?? '';
  }

  /** Champions et suivants, joueur par joueur. */
  afficherGroupe(etat, gens, enCombat) {
    const champions = gens.filter((u) => u.role === 'champion');
    const blocs = champions.map((c) => [c, ...gens.filter((u) => u.champion === c.id)]);
    const reste = gens.filter((u) => !blocs.some((b) => b.includes(u)));
    if (reste.length) blocs.push(reste);
    const lignes = blocs.flatMap((bloc) => {
      const j = this.couleurs.get(bloc[0].id);
      const tete = document.createElement('li');
      tete.className = 'groupe-joueur';
      tete.style.setProperty('--joueur-couleur', j?.couleur);
      tete.textContent = j?.nom ?? 'Groupe';
      return [tete, ...bloc.map((u) => this.ligne(etat, u))];
    });
    this.zones.groupe.replaceChildren(...lignes);
    const libres = enCombat && !etat.issue ? gens.filter((u) => this.api.peutAgir(etat, u)).length : 0;
    this.zones.titreGroupe.textContent = libres ? `Groupe · ${libres} à jouer` : etat.mode === 'carte' ? 'Groupe en route' : 'Groupe';
  }

  niveau(u) {
    const p = this.perso(u);
    return p && u.role !== 'invocation' ? niveauDe(this.api.donnees, p) : null;
  }

  /** Le personnage de campagne derrière un combattant : son expérience et son profil y sont à jour. */
  perso(u) {
    return u.camp === 'joueurs' ? this.etat?.campagne?.personnages.find((p) => p.id === u.id) ?? null : null;
  }

  equipement(u, rayon) {
    return (u.equipement ?? []).filter((id) => rayonDe(this.api.donnees, id) === rayon);
  }

  situation(etat, u) {
    if (u.situation != null) return u.situation;
    if (u.fuite) return 'en fuite';
    const mots = u.etat === 'debout' ? [] : [ETATS[u.etat].toLowerCase()];
    if (u.camp === etat.camp && Q.surCarte(u)) {
      if (u.tour.charge) mots.push('a chargé');
      else if (u.tour.desengage) mots.push("s'est désengagé");
      else if (u.tour.couru) mots.push('a couru');
      else if (u.tour.bouge) mots.push('a bougé');
      if (u.tour.tire) mots.push('a tiré');
    }
    return mots.join(', ');
  }

  /** Une ligne courte : le portrait, le nom, ce qu'il est, ses armes. */
  ligne(etat, u) {
    const { api } = this;
    const li = document.createElement('li');
    const joueur = u.camp === 'joueurs';
    const hors = joueur ? u.etat === 'hors-de-combat' || u.etat === 'enfui' : !Q.surCarte(u);
    const aJouer = joueur && u.tour && api.peutAgir(etat, u);
    li.className = ['fiche', u.camp, u.role ?? '', hors ? 'hors' : '', u.id === this.montre ? 'choisie' : '', aJouer ? 'a-agir' : ''].filter(Boolean).join(' ');
    if (joueur) li.style.setProperty('--joueur-couleur', this.couleurs.get(u.id)?.couleur);
    const niveau = this.niveau(u);
    const qui = joueur ? echapper(u.metier) : u.rang && u.rang !== 'troupe' ? majuscule(RANGS[u.rang]) : '';
    const situation = this.situation(etat, u);
    const armes = [['melee', '⚔️'], ['tir', '🏹']].map(([rayon, icone]) => {
      const noms = this.equipement(u, rayon).map((id) => api.donnees.armes.find((a) => a.id === id)?.nom ?? id);
      return noms.length ? `<span>${icone} ${echapper(noms.join(', '))}</span>` : '';
    }).join('');
    li.innerHTML = `<canvas class="portrait" width="96" height="96" aria-hidden="true"></canvas>
      <div class="identite">
        <div class="nom-ligne"><strong>${echapper(u.nom)}</strong>${niveau ? `<span class="niveau ${niveau.palier.id}" title="${niveau.palier.nom}, niveau ${niveau.niveau}">${niveau.niveau}</span>` : ''}${hors ? '' : vies(u)}</div>
        <div class="discret">${[qui, situation ? `<b>${echapper(situation)}</b>` : ''].filter(Boolean).join(' · ')}</div>
        ${armes ? `<div class="armes-courtes">${armes}</div>` : ''}
      </div>`;
    api.dessinerPortrait(li.querySelector('.portrait'), u);
    li.title = joueur ? '' : 'Clic : voir sa carte';
    li.addEventListener('click', () => api.choisir(u.id));
    li.addEventListener('dblclick', () => api.ouvrirFiche(u.id));
    li.addEventListener('mouseenter', () => api.montrer(u.id));
    li.addEventListener('mouseleave', () => api.montrer(null));
    return li;
  }

  /** La carte du personnage choisi, en tête du panneau. */
  afficherCarte(etat, u) {
    const { carte } = this.zones;
    this.etat = etat;
    this.saisie = false;
    this.montre = u?.id ?? null;
    if (!u) { carte.replaceChildren(); return; }
    const { donnees } = this.api;
    const joueur = u.camp === 'joueurs';
    const niveau = this.niveau(u);
    const perso = this.perso(u);
    carte.className = `carte-choisi ${u.camp}`;
    carte.style.setProperty('--joueur-couleur', joueur ? this.couleurs.get(u.id)?.couleur : 'var(--ennemi)');
    const attaques = u.tour ? Q.nombreAttaques(etat, u) : u.profil.ATT;
    const cases = CARACTERISTIQUES.map((c) => {
      const base = u.base?.[c] ?? u.profil[c];
      const plus = c === 'ATT' ? attaques - u.profil.ATT : 0;
      const valeur = c === 'PV' && u.pv != null && u.profil.PV > 1 ? `${u.pv}/${u.profil.PV}` : u.profil[c] + plus;
      const sens = plus > 0 || u.profil[c] > base ? ' hausse' : u.profil[c] < base ? ' baisse' : '';
      return `<div class="carac${sens}" title="${TITRES_CARAC[c]}${plus > 0 ? ' : +1 avec deux armes et une main libre' : ''}"><span>${NOMS_CARAC[c]}</span><b>${valeur}</b></div>`;
    }).join('');
    const rayons = RAYONS.map(([rayon, icone, titre, vide]) => {
      const ids = [...this.equipement(u, rayon), ...(rayon === 'objet' && (perso?.familier ?? u.familier) ? [perso?.familier ?? u.familier] : [])];
      if (!ids.length && !vide) return '';
      const lignes = ids.map((id) => `<li>${htmlObjet(donnees, id)}${this.chiffres(u, id)}</li>`).join('') || `<li class="discret">${vide}</li>`;
      return `<div class="rayon"><h4>${icone} ${titre}</h4><ul>${lignes}</ul></div>`;
    }).join('');
    const effets = (u.effets ?? []).map((e) => texteEffet(etat, e)).filter(Boolean);
    const role = { champion: 'champion', suivant: 'suivant', invocation: 'appelé' }[u.role] ?? (RANGS[u.rang] ?? '');
    const situation = this.situation(etat, u);
    // Avant la première mission, son joueur le crée (nom compris) ; ensuite, il le renomme.
    const bouton = !perso ? '' : this.api.peutCreer(etat, perso)
      ? `<button type="button" class="petit" data-creer-perso="${perso.id}" title="Nom, classe, apparence, point fort, qualité et défaut">Créer</button>`
      : '<button type="button" class="petit secondaire" data-renommer title="Changer son nom">Renommer</button>';
    carte.innerHTML = `
      <div class="carte-tete">
        <canvas class="portrait grand" width="96" height="96" aria-hidden="true"></canvas>
        <div>
          <div class="carte-nom"><strong>${echapper(u.nom)}</strong>${bouton}</div>
          ${u.surnom ? `<div class="carte-surnom">${echapper(u.surnom)}</div>` : ''}
          <div>${echapper(u.metier)}${role ? ` <span class="discret">· ${role}</span>` : ''}</div>
          ${niveau ? `<div class="discret">${niveau.palier.nom} · niveau ${niveau.niveau} · ${perso.xp} XP${niveau.prochain ? ` sur ${niveau.prochain}` : ''}</div>` : ''}
          <div class="carte-vies">${vies(u)}${situation ? `<span class="carte-situation">${majuscule(echapper(situation))}</span>` : ''}</div>
        </div>
      </div>
      <div class="caracs">${cases}</div>
      <div class="rayons">${rayons}</div>
      ${effets.length ? `<ul class="carte-effets">${effets.map((l) => `<li>${l}</li>`).join('')}</ul>` : ''}`;
    this.api.dessinerPortrait(carte.querySelector('.portrait'), u);
  }

  /** Les chiffres utiles d'une arme ou d'une protection, à côté de son nom. */
  chiffres(u, id) {
    const { donnees } = this.api;
    const arme = donnees.armes.find((a) => a.id === id);
    const armure = donnees.armures.find((a) => a.id === id);
    const texte = arme ? `${arme.type === 'tir' ? `${arme.portee} m · ` : ''}Force ${forceArme(arme, u.profil.FOR)}`
      : armure?.sauvegarde ? `${armure.sauvegarde}+` : armure?.bonus ? `+${armure.bonus}` : '';
    return texte ? ` <span class="chiffres">${texte}</span>` : '';
  }

  /** Le nom devient un champ : Entrée l'envoie, Échap ou un clic ailleurs l'abandonne. */
  ecrireLeNom() {
    const p = this.etat?.campagne?.personnages.find((k) => k.id === this.montre);
    const zone = this.zones.carte.querySelector('.carte-nom');
    if (!p || !zone) return;
    this.saisie = true;
    const champ = document.createElement('input');
    champ.value = p.nom;
    champ.maxLength = 22;
    champ.setAttribute('aria-label', `Nouveau nom de ${p.nom}`);
    zone.replaceChildren(champ);
    champ.focus();
    champ.select();
    let fini = false;
    const finir = (nom) => {
      if (fini) return;
      fini = true;
      this.saisie = false;
      if (nom && nom !== p.nom) this.api.renommer(p.id, nom);
      else this.api.choisir(p.id);
    };
    champ.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finir(champ.value.trim());
      if (e.key === 'Escape') finir(null);
    });
    champ.addEventListener('blur', () => finir(champ.value.trim()));
  }
}
