// Session d'un client (étape 7) : même interface que SessionLocale pour l'interface (etat, envoyer,
// ecouter). Le client n'applique aucune règle : il envoie ses actions à l'hôte et affiche l'état
// reçu. Chaque mise à jour porte sa révision ; un trou (41 après 39) demande l'état complet. Après
// une coupure, le client revient tout seul avec son jeton et retrouve sa place.

import {
  VERSION_PROTOCOLE as v, PING_MS, SILENCE_MAX_MS, verifierMessage, appliquerDifference,
} from './protocole.js';
import { plusTard, regulierement } from './horloge.js';
import { desamorcer } from '../core/assainir.js';

const DELAI_ACCUEIL_MS = 15000;
const DELAI_RECONNEXION_MS = 3000;

export class SessionClient {
  /** `transport` : { rejoindre(code) } ; `version` : { jeu, donnees }, comparées par l'hôte. */
  constructor({ transport, code, pseudo, jeton = null, version = {}, donnees = null, horloge = { plusTard, regulierement } }) {
    this.transport = transport;
    this.code = code;
    this.pseudo = pseudo;
    this.jeton = jeton;
    this.version = version;
    this.donnees = donnees;
    this.horloge = horloge;
    this.role = 'client';
    this.peutAvancer = false;
    this.etat = null;
    this.rev = -1;
    this.joueur = null;
    this.salon = null;
    this.statut = 'deconnecte';
    this.raison = null;
    this.connexion = null;
    this.n = 0;
    this.attendResync = false;
    this.definitif = false;
    this.ecouteurs = new Set();
    this.ecouteursSalon = new Set();
    this.ecouteursStatut = new Set();
    this.ecouteursSignaux = new Set();
  }

  // ---------- Interface commune avec SessionLocale ----------

  /** Envoie une action à l'hôte. Les événements arrivent plus tard, avec la mise à jour. */
  envoyer(action) {
    if (this.statut !== 'connecte' || !this.connexion) {
      this.prevenir([{ type: 'refus', raison: 'pas de liaison avec l\'hôte pour le moment' }]);
      return [];
    }
    this.n += 1;
    this.connexion.envoyer({ t: 'action', v, n: this.n, action });
    return [];
  }

  remplacer() {
    throw new Error('seul l\'hôte change de partie ou charge une sauvegarde');
  }

  ecouter(fonction) {
    this.ecouteurs.add(fonction);
    return () => this.ecouteurs.delete(fonction);
  }

  prevenir(evenements) {
    if (!this.etat) return;
    for (const f of this.ecouteurs) f(this.etat, evenements);
  }

  // ---------- Salon ----------

  ecouterSalon(fonction) {
    this.ecouteursSalon.add(fonction);
    return () => this.ecouteursSalon.delete(fonction);
  }

  ecouterStatut(fonction) {
    this.ecouteursStatut.add(fonction);
    return () => this.ecouteursStatut.delete(fonction);
  }

  changerStatut(statut, raison = null) {
    this.statut = statut;
    this.raison = raison;
    for (const f of this.ecouteursStatut) f(statut, raison);
  }

  /** Signale une case : l'hôte la renvoie à tous, nous compris. */
  signaler(q, r) {
    this.connexion?.envoyer({ t: 'signal', v, q, r });
  }

  ecouterSignaux(fonction) {
    this.ecouteursSignaux.add(fonction);
    return () => this.ecouteursSignaux.delete(fonction);
  }

  prendreSiege(numero) {
    this.connexion?.envoyer({ t: 'prendre-siege', v, siege: Number(numero) });
  }

  rendreSiege(numero) {
    this.connexion?.envoyer({ t: 'rendre-siege', v, siege: Number(numero) });
  }

  /** Se connecte (ou se reconnecte) à l'hôte. Rend une promesse tenue à l'accueil. */
  async connecter() {
    this.changerStatut(this.etat ? 'reconnexion' : 'connexion');
    const connexion = await this.transport.rejoindre(this.code);
    this.connexion = connexion;
    this.nouvelles = Date.now();
    return new Promise((ok, ko) => {
      const annuler = this.horloge.plusTard(() => {
        if (this.connexion !== connexion || this.statut === 'connecte') return;
        connexion.fermer();
        ko(new Error('l\'hôte ne répond pas'));
      }, DELAI_ACCUEIL_MS);
      this.accueil = { ok: () => { annuler(); ok(); }, ko: (e) => { annuler(); ko(e); } };
      connexion.surMessage((m) => this.lire(connexion, m));
      connexion.surFermeture(() => this.perdu(connexion));
      connexion.envoyer({ t: 'bonjour', v, pseudo: this.pseudo, jeton: this.jeton, jeu: this.version.jeu, donnees: this.version.donnees });
    });
  }

  /** Quitte le salon pour de bon. */
  quitter() {
    this.definitif = true;
    this.arreterBattement?.();
    this.annulerReconnexion?.();
    this.connexion?.fermer();
    this.connexion = null;
    this.changerStatut('deconnecte');
  }

  /** Un message de l'hôte, nettoyé (on ne connaît pas forcément l'hôte) ; s'il ne s'applique pas, on redemande tout. */
  lire(connexion, m) {
    try {
      this.recevoir(connexion, desamorcer(m));
    } catch (erreur) {
      console.error('message de l\'hôte ignoré :', erreur);
      if (m?.t !== 'maj' || this.attendResync) return;
      this.attendResync = true;
      connexion.envoyer({ t: 'resync', v, rev: this.rev });
    }
  }

  recevoir(connexion, m) {
    if (connexion !== this.connexion) return;
    this.nouvelles = Date.now();
    if (verifierMessage(m, 'hote')) return;
    switch (m.t) {
      case 'bienvenue': {
        // Un retour après coupure garde le journal ; une première arrivée part de zéro.
        const retour = this.rev >= 0;
        this.joueur = m.joueur;
        this.jeton = m.jeton;
        this.etat = m.etat;
        this.rev = m.rev;
        this.salon = m.salon;
        this.attendResync = false;
        this.changerStatut('connecte');
        this.arreterBattement?.();
        this.arreterBattement = this.horloge.regulierement(() => this.battre(), PING_MS);
        this.accueil?.ok();
        this.accueil = null;
        this.prevenir([{ type: retour ? 'resync' : 'chargement' }]);
        for (const f of this.ecouteursSalon) f(this.salon);
        break;
      }
      case 'refus-connexion':
        this.definitif = true;
        this.changerStatut('refuse', m.raison);
        this.accueil?.ko(new Error(m.raison));
        this.accueil = null;
        connexion.fermer();
        break;
      case 'maj': {
        if (this.statut !== 'connecte' || this.attendResync) break;
        if (m.rev !== this.rev + 1) {
          // Une mise à jour manque : on redemande tout plutôt que de diverger sans le savoir.
          this.attendResync = true;
          connexion.envoyer({ t: 'resync', v, rev: this.rev });
          break;
        }
        // La différence s'applique à l'état connu ; ou l'état entier. La carte et les règles ne viennent
        // que si elles ont changé : sinon on garde celles d'avant, même quand l'état entier est envoyé.
        const { carte, regles } = this.etat;
        const recu = m.patch ? appliquerDifference(this.etat, m.patch) : m.etat;
        this.etat = { ...recu, carte: m.carte ?? recu.carte ?? carte, regles: m.regles ?? recu.regles ?? regles };
        this.rev = m.rev;
        this.prevenir(m.evenements ?? []);
        break;
      }
      case 'etat':
        if (this.statut !== 'connecte') break;
        this.etat = m.etat;
        this.rev = m.rev;
        this.attendResync = false;
        this.prevenir([{ type: m.raison === 'resync' ? 'resync' : (m.raison ?? 'chargement') }]);
        break;
      case 'refus':
        this.prevenir([{ type: 'refus', raison: m.raison }]);
        break;
      case 'sieges':
        this.salon = m;
        for (const f of this.ecouteursSalon) f(this.salon);
        break;
      case 'ping':
        connexion.envoyer({ t: 'pong', v, heure: m.heure ?? null });
        break;
      case 'signal':
        for (const f of this.ecouteursSignaux) f({ joueur: m.joueur, q: m.q, r: m.r });
        break;
      default:
    }
  }

  battre() {
    if (!this.connexion) return;
    if (Date.now() - this.nouvelles > SILENCE_MAX_MS) {
      const c = this.connexion;
      this.perdu(c);
      c.fermer();
      return;
    }
    this.connexion.envoyer({ t: 'ping', v, heure: Date.now() });
  }

  /** Liaison perdue : on réessaie toutes les 3 secondes avec le même jeton, sauf refus ou départ. */
  perdu(connexion) {
    if (connexion !== this.connexion) return;
    this.connexion = null;
    this.arreterBattement?.();
    this.accueil?.ko(new Error('liaison perdue'));
    this.accueil = null;
    // Avant le premier accueil, c'est à celui qui rejoint de voir l'échec ; ensuite on revient seul.
    if (this.definitif || !this.etat) {
      if (!this.definitif) this.changerStatut('deconnecte', 'liaison perdue avec l\'hôte');
      return;
    }
    this.changerStatut('reconnexion', 'liaison perdue avec l\'hôte');
    this.reessayer();
  }

  reessayer() {
    this.annulerReconnexion?.();
    this.annulerReconnexion = this.horloge.plusTard(async () => {
      if (this.definitif || this.connexion) return;
      try {
        await this.connecter();
      } catch {
        if (!this.definitif && !this.connexion) {
          this.changerStatut('reconnexion', 'l\'hôte ne répond pas, nouvel essai dans 3 secondes');
          this.reessayer();
        }
      }
    }, DELAI_RECONNEXION_MS);
  }
}
