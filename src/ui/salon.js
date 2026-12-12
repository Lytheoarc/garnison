// Écran du salon (étape 7) : créer un salon ou en rejoindre un, voir qui est là, prendre un siège
// (un champion et ses suivants), et sauvegarder la campagne en texte. Le panneau s'ouvre depuis le
// menu, en haut à droite. Aucune règle ici : l'hôte valide tout.

import { couleurSiege } from '../render/couleurs.js';
import { echapper } from './forme.js';
import { normaliserCode } from '../net/protocole.js';
import { personnagesAPrendre } from '../core/renforts.js';


/** Les sièges de la partie, pour l'affichage : champion, suivants, joueur qui le tient. */
function lignesDeSieges(etat) {
  const c = etat?.campagne;
  if (!c) return [];
  return (c.sieges ?? []).map((k) => {
    const siens = c.personnages.filter((p) => p.siege === k.numero && p.etat === 'actif');
    const champion = siens.find((p) => p.role === 'champion');
    return { numero: k.numero, joueur: k.joueur, champion, suivants: siens.filter((p) => p.role === 'suivant').length };
  });
}

/** Ce que le jeu envoie, à qui, et ce qui reste dans le navigateur (salon et Réglages). */
export const htmlViePrivee = () => `<details class="vie-privee"><summary>Vie privée</summary>
  <p class="discret"><strong>Seul</strong> : rien ne quitte ton navigateur. Pas de compte, pas de cookie, pas de mesure d'audience ; tes parties et ton pseudo y restent enregistrés.</p>
  <p class="discret"><strong>À plusieurs</strong> : les navigateurs se parlent directement, sans serveur de jeu. Les joueurs du salon voient ton pseudo, et un curieux peut y lire ton adresse IP, comme dans tout appel direct. Deux services extérieurs servent à se trouver : le serveur public de PeerJS et jsDelivr. N'entre que dans les salons de gens que tu connais.</p>
</details>`;

export class EcranSalon {
  /**
   * `api` : { session() ; creer(pseudo) ; rejoindre(code, pseudo) ; quitter() ; exporter() ;
   * importer(texte) ; lienDuSalon(code) }. Les fonctions qui touchent au réseau sont asynchrones.
   */
  constructor({ panneau, bouton, temoin }, api) {
    this.panneau = panneau;
    this.bouton = bouton;
    this.temoin = temoin; // le bouton du menu, qui montre la liaison quand le menu est fermé
    this.api = api;
    this.occupe = null;
    this.erreur = null;
    this.message = null;
    this.arme = null; // le joueur qu'un second clic exclut
    bouton.addEventListener('click', () => this.basculer());
    panneau.addEventListener('click', (e) => this.clic(e));
    panneau.addEventListener('change', (e) => this.changement(e));
    panneau.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.id === 'salon-code') this.lancer('rejoindre');
      if (e.key === 'Enter' && e.target.id === 'salon-pseudo' && this.panneau.querySelector('#salon-code')?.value) this.lancer('rejoindre');
      e.stopPropagation();
    });
  }

  get ouvert() {
    return !this.panneau.hidden;
  }

  basculer(ouvrir = !this.ouvert) {
    this.panneau.hidden = !ouvrir;
    if (ouvrir) this.afficher(true);
  }

  /** Le bouton du haut : « Jouer à plusieurs », ou le code du salon et l'état de la liaison. */
  majBouton() {
    const s = this.api.session();
    if (s.role === 'hote') {
      const n = s.infosSalon().joueurs.filter((j) => j.connecte).length;
      this.bouton.textContent = `Salon ${s.code} · ${n} joueur${n > 1 ? 's' : ''}`;
      this.bouton.dataset.liaison = 'ok';
    } else if (s.role === 'client') {
      const texte = { connecte: '', reconnexion: ' · reconnexion…', connexion: ' · connexion…', refuse: ' · refusé', deconnecte: ' · déconnecté' }[s.statut] ?? '';
      this.bouton.textContent = `Salon ${s.code}${texte}`;
      this.bouton.dataset.liaison = s.statut === 'connecte' ? 'ok' : 'perdue';
    } else {
      this.bouton.textContent = 'Jouer à plusieurs';
      delete this.bouton.dataset.liaison;
    }
    if (this.bouton.dataset.liaison) this.temoin.dataset.liaison = this.bouton.dataset.liaison;
    else delete this.temoin.dataset.liaison;
  }

  /** Redessine le panneau. Sans `force`, on ne touche pas au formulaire pendant qu'on y tape. */
  afficher(force = false) {
    this.majBouton();
    if (!this.ouvert) return;
    if (!force && this.panneau.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    const s = this.api.session();
    const pseudo = this.panneau.querySelector('#salon-pseudo')?.value;
    const code = this.panneau.querySelector('#salon-code')?.value;
    this.panneau.innerHTML = s.role === 'hote' ? this.htmlHote(s) : s.role === 'client' ? this.htmlClient(s) : this.htmlLocal();
    if (pseudo != null && this.panneau.querySelector('#salon-pseudo')) this.panneau.querySelector('#salon-pseudo').value = pseudo;
    if (code != null && this.panneau.querySelector('#salon-code')) this.panneau.querySelector('#salon-code').value = code;
  }

  etat() {
    const notes = [
      this.occupe ? `<p class="salon-occupe">${echapper(this.occupe)}</p>` : '',
      this.erreur ? `<p class="salon-erreur">${echapper(this.erreur)}</p>` : '',
      this.message ? `<p class="salon-message">${echapper(this.message)}</p>` : '',
    ];
    return notes.join('');
  }

  htmlLocal() {
    const pseudo = this.api.pseudo();
    const code = this.api.codePropose() ?? '';
    return `<h3>Jouer à plusieurs</h3>
      <p class="discret">L'hôte calcule la partie dans son navigateur ; ses amis rejoignent avec un code de 5 lettres, chacun chez soi. On se parle sur Discord.</p>
      <label>Ton pseudo <input id="salon-pseudo" maxlength="24" autocomplete="nickname" value="${echapper(pseudo)}" placeholder="Pseudo"></label>
      <div class="salon-colonnes">
        <div>
          <p><strong>Héberger</strong></p>
          <p class="discret">La partie en cours devient celle du salon.</p>
          <button type="button" data-salon="creer" ${this.occupe ? 'disabled' : ''}>Créer un salon</button>
        </div>
        <div>
          <p><strong>Rejoindre</strong></p>
          <input id="salon-code" maxlength="80" autocomplete="off" spellcheck="false" placeholder="Code, ex. K7XQ2" value="${echapper(code)}">
          <button type="button" class="secondaire" data-salon="rejoindre" ${this.occupe ? 'disabled' : ''}>Rejoindre</button>
        </div>
      </div>
      ${this.etat()}
      ${htmlViePrivee()}
      ${this.htmlSauvegarde(true)}`;
  }

  htmlJoueurs(infos, moi, parJoueur = () => '') {
    return `<ul class="salon-joueurs">${(infos?.joueurs ?? []).map((j) => `<li class="${j.connecte ? 'present' : 'absent'}"><span class="point-liaison"></span>${echapper(j.nom)}${j.hote ? ' <span class="discret">(hôte)</span>' : ''}${j.id === moi ? ' <span class="discret">(toi)</span>' : ''}${j.connecte ? '' : ' <span class="discret">absent</span>'}${parJoueur(j)}</li>`).join('')}</ul>`;
  }

  /** Une ligne par siège : couleur, champion, suivants, et le joueur qui le tient (ou le choix de l'hôte). */
  htmlSieges(s, infos, commande) {
    const lignes = lignesDeSieges(s.etat);
    if (!lignes.length) return '<p class="discret">Pas encore de sièges.</p>';
    const noms = new Map((infos?.joueurs ?? []).map((j) => [j.id, j]));
    const libres = new Set(infos?.libres ?? []);
    return `<table class="salon-sieges"><tbody>${lignes.map((l) => {
      const qui = noms.get(l.joueur);
      const champion = l.champion ? `<strong>${echapper(l.champion.nom)}</strong> <span class="discret">${echapper(l.champion.metier)}</span>` : '<span class="discret">champion mort</span>';
      return `<tr><td><span class="pastille-siege" style="background: ${couleurSiege(l.numero)}"></span></td>
        <td>${champion}<br><span class="discret">${l.suivants} suivant${l.suivants > 1 ? 's' : ''}</span></td>
        <td>${commande(l, qui, libres.has(l.numero))}</td></tr>`;
    }).join('')}</tbody></table>`;
  }

  htmlHote(s) {
    const infos = s.infosSalon();
    const lien = this.api.lienDuSalon(s.code);
    const choix = (l, qui, libre) => {
      const options = [['libre', 'Libre (tu le mènes)'], ['j1', 'Toi'], ...infos.joueurs.filter((j) => !j.hote).map((j) => [j.id, `${j.nom}${j.connecte ? '' : ' (absent)'}`])];
      const valeur = l.joueur === 'j1' ? (libre ? 'libre' : 'j1') : l.joueur;
      return `<select data-siege="${l.numero}" aria-label="Joueur du siège ${l.numero}">${options.map(([id, nom]) => `<option value="${id}" ${id === valeur ? 'selected' : ''}>${echapper(nom)}</option>`).join('')}</select>${qui && !qui.connecte && !qui.hote ? ' <span class="discret">absent : il compte comme prêt</span>' : ''}`;
    };
    const exclure = (j) => (j.hote ? '' : `<button type="button" class="petit ${this.arme === j.id ? 'danger' : 'secondaire'}" data-salon="exclure" data-joueur="${echapper(j.id)}">${this.arme === j.id ? 'Confirmer' : 'Exclure'}</button>`);
    return `<h3>Salon <span class="code-salon">${echapper(s.code)}</span></h3>
      <p class="discret">Donne ce code à tes amis, ou le lien : <span class="lien-salon">${echapper(lien)}</span></p>
      <div class="boutons"><button type="button" class="secondaire" data-salon="copier">Copier le lien</button></div>
      <h4>Joueurs</h4>${this.htmlJoueurs(infos, 'j1', exclure)}
      <label class="menu-case"><input type="checkbox" id="salon-porte" ${infos.porteFermee ? 'checked' : ''}> Porte fermée : personne de nouveau n'entre</label>
      <p class="discret">Ferme la porte quand tout le monde est là. Un ami coupé retrouve sa place quand même.</p>
      <h4>Sièges</h4>
      <p class="discret">Un siège est un champion et ses suivants. Chacun prend le sien ; les sièges libres restent à toi. Un absent compte comme prêt, et au corps à corps l'IA choisit sa cible après 10 secondes.</p>
      ${this.htmlSieges(s, infos, choix)}
      ${this.htmlGarnison(s)}
      ${this.etat()}
      ${this.htmlSauvegarde(true)}
      <div class="boutons salon-fin"><button type="button" class="danger" data-salon="quitter">Fermer le salon</button></div>`;
  }

  htmlClient(s) {
    const infos = s.salon;
    const statut = {
      connecte: 'Relié à l\'hôte.',
      reconnexion: `Liaison perdue : nouvel essai toutes les 3 secondes${s.raison ? ` (${s.raison})` : ''}.`,
      connexion: 'Connexion…',
      refuse: `Refusé : ${s.raison ?? ''}`,
      deconnecte: 'Déconnecté.',
    }[s.statut] ?? '';
    const miens = lignesDeSieges(s.etat).filter((l) => l.joueur === s.joueur).length;
    const geste = (l, qui, libre) => {
      if (l.joueur === s.joueur) return `<span class="a-toi">À toi</span> <button type="button" class="secondaire petit" data-salon="rendre" data-numero="${l.numero}">Rendre</button>`;
      if (libre) return `${qui?.hote ? '<span class="discret">libre</span>' : `<span class="discret">${echapper(qui?.nom ?? '?')} absent</span>`} <button type="button" class="petit" data-salon="prendre" data-numero="${l.numero}">Prendre</button>`;
      return echapper(qui?.nom ?? '?');
    };
    return `<h3>Salon <span class="code-salon">${echapper(s.code)}</span></h3>
      <p class="${s.statut === 'connecte' ? 'discret' : 'salon-erreur'}">${echapper(statut)}</p>
      <h4>Joueurs</h4>${this.htmlJoueurs(infos, s.joueur)}
      <h4>Sièges</h4>
      ${miens ? '' : '<p class="salon-message">Prends un siège pour jouer : un champion et ses suivants.</p>'}
      ${s.etat ? this.htmlSieges(s, infos, geste) : ''}
      ${miens ? '' : this.htmlGarnison(s)}
      ${this.etat()}
      <div class="boutons salon-fin"><button type="button" class="danger" data-salon="quitter">Quitter le salon</button></div>`;
  }

  /**
   * La garnison : les suivants disponibles qu'un joueur sans siège peut prendre comme champion, sur
   * un nouveau siège. En pleine mission, il entre par la zone de départ au prochain tour des joueurs.
   */
  htmlGarnison(s) {
    const etat = s.etat;
    if (!etat?.campagne) return '';
    const attendus = (etat.renforts ?? []).filter((u) => u.joueur === s.joueur);
    const arrivee = attendus.length ? `<p class="salon-message">${attendus.map((u) => echapper(u.nom)).join(', ')} entre par la zone de départ au prochain tour des joueurs.</p>` : '';
    const liste = personnagesAPrendre(etat);
    if (!liste.length) return arrivee;
    const plein = etat.campagne.sieges.length >= this.api.siegesMax();
    const enMission = (etat.mode ?? 'combat') === 'combat';
    return `<h4>Garnison</h4>
      <p class="discret">Pas de siège libre ? Prends un suivant qui attend à la garnison : il devient ton champion, sur un nouveau siège.${enMission ? ' En pleine mission, il entre par la zone de départ au prochain tour des joueurs.' : ''}</p>
      ${arrivee}
      <ul class="salon-garnison">${liste.map((p) => `<li><span><strong>${echapper(p.nom)}</strong> <span class="discret">${echapper(p.metier)}</span></span> <button type="button" class="petit" data-salon="garnison" data-perso="${echapper(p.id)}" ${plein ? `disabled title="${this.api.siegesMax()} sièges au plus"` : ''}>Prendre comme champion</button></li>`).join('')}</ul>`;
  }

  htmlSauvegarde(hote) {
    if (!hote) return '';
    return `<h4>Sauvegarde de la campagne</h4>
      <p class="discret">Un fichier texte à garder : n'importe qui peut héberger la prochaine fois en le chargeant.</p>
      <div class="boutons">
        <button type="button" class="secondaire" data-salon="exporter">Exporter en fichier</button>
        <label class="bouton-fichier secondaire">Charger un fichier<input id="salon-fichier" type="file" accept=".txt,.json,text/plain" hidden></label>
      </div>`;
  }

  async lancer(quoi) {
    const pseudo = (this.panneau.querySelector('#salon-pseudo')?.value ?? '').trim();
    this.erreur = null;
    this.message = null;
    if (quoi === 'rejoindre') {
      const brut = this.panneau.querySelector('#salon-code')?.value;
      const code = normaliserCode(brut);
      if (!code) {
        this.erreur = 'Code à 5 caractères, sans 0, O, 1, I ni L.';
        this.afficher(true);
        return;
      }
      if (!pseudo) {
        this.erreur = 'Choisis un pseudo.';
        this.afficher(true);
        return;
      }
      this.occupe = `Connexion au salon ${code}…`;
      this.afficher(true);
      try {
        await this.api.rejoindre(code, pseudo);
      } catch (e) {
        this.erreur = e.message;
      }
    } else {
      this.occupe = 'Ouverture du salon…';
      this.afficher(true);
      try {
        await this.api.creer(pseudo || 'Hôte');
      } catch (e) {
        this.erreur = e.message;
      }
    }
    this.occupe = null;
    this.afficher(true);
  }

  clic(e) {
    const b = e.target.closest('[data-salon]');
    if (!b || b.disabled) return;
    const s = this.api.session();
    switch (b.dataset.salon) {
      case 'creer': this.lancer('creer'); break;
      case 'rejoindre': this.lancer('rejoindre'); break;
      case 'quitter': this.api.quitter(); this.afficher(true); break;
      case 'prendre': s.prendreSiege?.(Number(b.dataset.numero)); break;
      case 'rendre': s.rendreSiege?.(Number(b.dataset.numero)); break;
      case 'exclure':
        if (this.arme === b.dataset.joueur) {
          this.arme = null;
          this.message = 'Joueur exclu. La porte est fermée, pour qu\'il ne revienne pas.';
          s.exclure(b.dataset.joueur);
        } else this.arme = b.dataset.joueur;
        this.afficher(true);
        break;
      case 'garnison': s.envoyer({ type: 'garnison', joueur: s.joueur ?? 'j1', perso: b.dataset.perso }); break;
      case 'exporter': this.api.exporter(); break;
      case 'copier':
        navigator.clipboard?.writeText(this.api.lienDuSalon(s.code)).then(
          () => { this.message = 'Lien copié.'; this.afficher(true); },
          () => { this.message = 'Copie impossible : sélectionne le lien à la main.'; this.afficher(true); },
        );
        break;
      default:
    }
  }

  changement(e) {
    const s = this.api.session();
    if (e.target.matches('select[data-siege]') && s.role === 'hote') {
      s.attribuer({ [e.target.dataset.siege]: e.target.value });
      return;
    }
    if (e.target.id === 'salon-porte' && s.role === 'hote') {
      s.fermerLaPorte(e.target.checked);
      return;
    }
    if (e.target.id === 'salon-fichier' && e.target.files?.[0]) {
      e.target.files[0].text().then((texte) => {
        try {
          this.api.importer(texte);
          this.message = 'Campagne chargée.';
          this.erreur = null;
        } catch (erreur) {
          this.erreur = erreur.message;
        }
        this.afficher(true);
      });
    }
  }
}
