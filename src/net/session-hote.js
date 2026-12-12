// Session de l'hôte (étape 7) : même interface que SessionLocale (etat, envoyer, remplacer, ecouter),
// plus le salon. L'hôte tient l'état de référence, applique les actions de tous dans leur ordre
// d'arrivée, et diffuse à chaque client ce qui a changé après chaque action acceptée (la différence
// avec l'état précédent ; la carte et les règles seulement quand elles changent). Le joueur d'une action est celui de la connexion,
// jamais celui écrit dans le message. Seul l'hôte fait avancer le déroulement automatique.

import { appliquer } from '../core/etat.js';
import { deciderCoup } from '../core/ia.js';
import { nettoyerNom } from '../core/sieges.js';
import { refus } from '../core/regles.js';
import { actionDuClient, Debit } from './garde.js';
import {
  VERSION_PROTOCOLE as v, PING_MS, SILENCE_MAX_MS, DELAI_CHOIX_ABSENT_MS,
  verifierMessage, tirerCode, tirerJeton, difference, SIGNAL_MIN_MS,
} from './protocole.js';
import { plusTard, regulierement } from './horloge.js';

export const HOTE = 'j1';
const MAX_JOUEURS = 6;
/** Connexions qui ne se sont pas encore présentées : au-delà, la porte ne s'ouvre plus. */
const MAX_VISITES = 12;

const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Les sièges de la partie : { numéro: id du joueur }. */
const siegesDe = (etat) => Object.fromEntries((etat?.campagne?.sieges ?? []).map((k) => [k.numero, k.joueur]));

export class SessionHote {
  /**
   * `transport` : { ouvrirSalon(code) } (PeerJS ou mémoire) ; `version` : { jeu, donnees } que les
   * clients doivent avoir ; `reprise` : le salon sauvegardé par `sauverSalon` avant un rechargement.
   */
  constructor(etat, donnees, { transport, version = {}, reprise = null, sauverSalon = null, horloge = { plusTard, regulierement } } = {}) {
    this.etat = etat;
    this.donnees = donnees;
    this.transport = transport;
    this.version = version;
    this.sauverSalon = sauverSalon;
    this.horloge = horloge;
    this.joueur = HOTE;
    this.role = 'hote';
    this.peutAvancer = true;
    this.ecouteurs = new Set();
    this.ecouteursSalon = new Set();
    this.ecouteursSignaux = new Set();
    this.rev = 0;
    this.code = null;
    this.salon = null;
    this.visites = new Set();
    this.joueurs = new Map([[HOTE, { id: HOTE, nom: 'Hôte', jeton: null, connexion: null, hote: true }]]);
    // Les sièges que l'hôte garde pour lui ; les autres sièges qu'il mène sont libres pour les arrivants.
    this.siegesDeLHote = new Set();
    // Porte fermée : seuls ceux qui sont déjà venus (leur jeton le prouve) peuvent entrer.
    this.porteFermee = false;
    this.prochain = 2;
    this.envoyes = { carte: null, regles: null };
    // L'état tel que les clients l'ont, sans carte ni règles : la prochaine mise à jour n'envoie que la différence.
    this.reference = null;
    this.attenteChoix = null;
    this.enGestion = false;
    if (reprise) {
      this.joueurs.get(HOTE).nom = nettoyerNom(reprise.hote, 'Hôte');
      for (const j of reprise.joueurs ?? []) {
        if (j.id && j.id !== HOTE && j.jeton) this.joueurs.set(j.id, { id: j.id, nom: nettoyerNom(j.nom), jeton: j.jeton, connexion: null });
      }
      for (const n of reprise.siegesDeLHote ?? []) this.siegesDeLHote.add(Number(n));
      this.prochain = Math.max(this.prochain, Number(reprise.prochain) || 2);
      this.porteFermee = Boolean(reprise.porteFermee);
    } else {
      const premier = Object.entries(siegesDe(etat)).find(([, j]) => j === HOTE);
      if (premier) this.siegesDeLHote.add(Number(premier[0]));
    }
  }

  // ---------- Interface commune avec SessionLocale ----------

  /** Une action de l'interface de l'hôte. Rend les événements produits. */
  envoyer(action) {
    return this.appliquer(this.avecAbsents(action), HOTE);
  }

  /** Nouvelle partie ou sauvegarde chargée : les sièges gardent leur joueur, tout le monde reçoit l'état. */
  remplacer(etat, raison = 'chargement') {
    const avant = siegesDe(this.etat);
    const attribution = {};
    for (const k of etat.campagne?.sieges ?? []) if (avant[k.numero]) attribution[k.numero] = avant[k.numero];
    this.etat = appliquer(etat, { type: 'sieges', attribution, joueurs: this.listeJoueurs() }, this.donnees).etat;
    this.rev += 1;
    this.diffuser(this.messageEtat(raison));
    this.prevenir([{ type: raison }]);
    this.diffuserSalon();
    this.gererAbsents();
  }

  ecouter(fonction) {
    this.ecouteurs.add(fonction);
    return () => this.ecouteurs.delete(fonction);
  }

  prevenir(evenements) {
    for (const f of this.ecouteurs) f(this.etat, evenements);
  }

  // ---------- Salon ----------

  /** Ouvre le salon. Avec un code (reprise après rechargement), on le réessaie un moment avant d'en tirer un autre. */
  async ouvrir({ code = null, pseudo = null } = {}) {
    if (pseudo != null) this.joueurs.get(HOTE).nom = nettoyerNom(pseudo, 'Hôte');
    const essais = code ? [code, code, code, code, null, null, null] : [null, null, null, null, null];
    for (const [i, voulu] of essais.entries()) {
      const c = voulu ?? tirerCode();
      try {
        this.salon = await this.transport.ouvrirSalon(c);
        this.code = c;
        break;
      } catch (erreur) {
        if (erreur.raison !== 'pris' || i === essais.length - 1) throw erreur;
        // Le serveur garde l'ancien identifiant quelques instants après un rechargement.
        if (voulu) await attendre(3000);
      }
    }
    this.salon.surConnexion((connexion) => this.accueillir(connexion));
    this.arreterBattement = this.horloge.regulierement(() => this.battre(), PING_MS);
    this.majNoms();
    this.diffuserSalon();
    this.gererAbsents();
    this.sauver();
    return this.code;
  }

  /** Ferme le salon : les clients sont déconnectés, la partie continue en local chez l'hôte. */
  fermer() {
    this.arreterBattement?.();
    this.attenteChoix?.annuler();
    for (const j of this.joueurs.values()) j.connexion?.fermer();
    for (const visite of this.visites) visite.connexion.fermer();
    this.salon?.fermer();
    this.salon = null;
    this.sauverSalon?.(null);
  }

  ecouterSalon(fonction) {
    this.ecouteursSalon.add(fonction);
    return () => this.ecouteursSalon.delete(fonction);
  }

  // ---------- Signaler une case ----------

  signaler(q, r) {
    this.signal(HOTE, q, r);
  }

  ecouterSignaux(fonction) {
    this.ecouteursSignaux.add(fonction);
    return () => this.ecouteursSignaux.delete(fonction);
  }

  /** Une case signalée par un joueur : tout le monde la voit, l'hôte compris. Pas dans l'état de partie. */
  signal(joueur, q, r) {
    const j = this.joueurs.get(joueur);
    const maintenant = Date.now();
    if (!j || maintenant - (j.dernierSignal ?? 0) < SIGNAL_MIN_MS) return;
    j.dernierSignal = maintenant;
    this.diffuser({ t: 'signal', v, joueur, q, r });
    for (const f of this.ecouteursSignaux) f({ joueur, q, r });
  }

  estPresent(id) {
    return id === HOTE || Boolean(this.joueurs.get(id)?.connexion);
  }

  listeJoueurs() {
    return [...this.joueurs.values()].map((j) => ({ id: j.id, nom: j.nom }));
  }

  /** Les sièges qu'un arrivant peut prendre : menés par l'hôte sans qu'il les garde, ou tenus par un absent. */
  siegesLibres() {
    return Object.entries(siegesDe(this.etat))
      .filter(([n, j]) => (j === HOTE ? !this.siegesDeLHote.has(Number(n)) : !this.estPresent(j)))
      .map(([n]) => Number(n));
  }

  /** Ce que montre l'écran du salon, chez l'hôte comme chez les clients. */
  infosSalon() {
    return {
      code: this.code,
      joueurs: [...this.joueurs.values()].map((j) => ({ id: j.id, nom: j.nom, connecte: this.estPresent(j.id), hote: Boolean(j.hote) })),
      sieges: siegesDe(this.etat),
      libres: this.siegesLibres(),
      porteFermee: this.porteFermee,
    };
  }

  diffuserSalon() {
    const infos = this.infosSalon();
    this.diffuser({ t: 'sieges', v, ...infos });
    for (const f of this.ecouteursSalon) f(infos);
  }

  /**
   * L'hôte change le joueur d'un ou plusieurs sièges : { numéro: id du joueur, ou 'libre' }.
   * Un siège donné à l'hôte lui reste ; un siège « libre » est mené par l'hôte en attendant un arrivant.
   */
  attribuer(choix) {
    const attribution = {};
    for (const [n, qui] of Object.entries(choix)) {
      const numero = Number(n);
      if (!(numero in siegesDe(this.etat))) continue;
      if (qui === 'libre' || qui === HOTE) {
        attribution[numero] = HOTE;
        if (qui === HOTE) this.siegesDeLHote.add(numero);
        else this.siegesDeLHote.delete(numero);
      } else if (this.joueurs.has(qui)) {
        attribution[numero] = qui;
        this.siegesDeLHote.delete(numero);
      }
    }
    this.appliquer({ type: 'sieges', attribution, joueurs: this.listeJoueurs() }, HOTE);
    this.diffuserSalon();
    this.sauver();
  }

  prendreSiege(joueur, numero) {
    const j = this.joueurs.get(joueur);
    if (siegesDe(this.etat)[numero] === joueur) return;
    if (!this.siegesLibres().includes(numero)) {
      j?.connexion?.envoyer({ t: 'refus', v, n: null, raison: 'ce siège est déjà pris' });
      return;
    }
    this.attribuer({ [numero]: joueur });
  }

  rendreSiege(joueur, numero) {
    if (siegesDe(this.etat)[numero] !== joueur) return;
    this.attribuer({ [numero]: 'libre' });
  }

  /** Ferme ou rouvre la porte aux nouveaux venus. Ceux qui sont déjà venus retrouvent toujours leur place. */
  fermerLaPorte(fermee = true) {
    this.porteFermee = Boolean(fermee);
    this.diffuserSalon();
    this.sauver();
  }

  /** L'hôte met un joueur dehors : son jeton ne vaut plus rien, ses sièges se libèrent, la porte se ferme. */
  exclure(id) {
    const j = this.joueurs.get(id);
    if (!j || j.hote) return;
    const { connexion } = j;
    this.joueurs.delete(id);
    this.porteFermee = true;
    if (connexion) this.congedier(connexion, 'l\'hôte t\'a retiré du salon');
    this.attribuer(Object.fromEntries(Object.entries(siegesDe(this.etat)).filter(([, qui]) => qui === id).map(([n]) => [n, 'libre'])));
    this.gererAbsents();
  }

  /** Dit pourquoi on refuse une connexion, puis la ferme, le temps que le message parte. */
  congedier(connexion, raison) {
    connexion.envoyer({ t: 'refus-connexion', v, raison });
    this.horloge.plusTard(() => connexion.fermer(), 500);
  }

  /** Un nom que personne d'autre ne porte : on ne se fait pas passer pour un autre joueur. */
  nomLibre(pseudo, j) {
    const voulu = nettoyerNom(pseudo, `Joueur ${j.id.slice(1)}`);
    const pris = new Set([...this.joueurs.values()].filter((k) => k !== j).map((k) => k.nom?.toLowerCase()));
    if (!pris.has(voulu.toLowerCase())) return voulu;
    for (let n = 2; ; n++) {
      const nom = `${voulu.slice(0, 20).trim()} ${n}`;
      if (!pris.has(nom.toLowerCase())) return nom;
    }
  }

  /** Une place pour un nouveau venu : au besoin, celle d'un absent qui ne tient aucun siège. */
  faireDeLaPlace() {
    if (this.joueurs.size < MAX_JOUEURS) return true;
    const tenus = new Set(Object.values(siegesDe(this.etat)));
    const parti = [...this.joueurs.values()].find((j) => !this.estPresent(j.id) && !tenus.has(j.id));
    return Boolean(parti) && this.joueurs.delete(parti.id);
  }

  /** Reporte les noms des joueurs dans l'état, quand ils ont changé. */
  majNoms() {
    const connus = new Map((this.etat.campagne?.joueurs ?? []).map((j) => [j.id, j.nom]));
    if (this.listeJoueurs().every((j) => connus.get(j.id) === j.nom)) return;
    this.appliquer({ type: 'sieges', attribution: {}, joueurs: this.listeJoueurs() }, HOTE);
  }

  sauver() {
    this.sauverSalon?.({
      code: this.code,
      hote: this.joueurs.get(HOTE).nom,
      joueurs: [...this.joueurs.values()].filter((j) => !j.hote).map((j) => ({ id: j.id, nom: j.nom, jeton: j.jeton })),
      siegesDeLHote: [...this.siegesDeLHote],
      prochain: this.prochain,
      porteFermee: this.porteFermee,
      quand: Date.now(),
    });
  }

  // ---------- Connexions ----------

  accueillir(connexion) {
    if (this.visites.size >= MAX_VISITES) {
      connexion.fermer();
      return;
    }
    const visite = { connexion, joueur: null, arrivee: Date.now(), debit: new Debit() };
    this.visites.add(visite);
    connexion.surMessage((m) => {
      // Un message tordu ne doit jamais arrêter la partie des autres.
      try {
        this.recevoir(visite, m);
      } catch (erreur) {
        console.error('message d\'un joueur ignoré :', erreur);
      }
    });
    connexion.surFermeture(() => this.deconnecte(visite));
  }

  recevoir(visite, m) {
    const passe = visite.debit.passer(m?.t);
    if (passe === 'couper') visite.connexion.fermer();
    if (passe !== 'oui' || verifierMessage(m, 'client')) return;
    const j = visite.joueur ? this.joueurs.get(visite.joueur) : null;
    if (j?.connexion === visite.connexion) j.nouvelles = Date.now();
    if (m.t === 'ping') {
      visite.connexion.envoyer({ t: 'pong', v, heure: m.heure ?? null });
      return;
    }
    if (m.t === 'pong') return;
    if (m.t === 'bonjour') {
      this.bonjour(visite, m);
      return;
    }
    if (!j || j.connexion !== visite.connexion) return;
    switch (m.t) {
      case 'action': this.actionDuClient(j, m); break;
      case 'resync': visite.connexion.envoyer(this.messageEtat('resync')); break;
      case 'prendre-siege': this.prendreSiege(j.id, m.siege); break;
      case 'rendre-siege': this.rendreSiege(j.id, m.siege); break;
      case 'signal': this.signal(j.id, m.q, m.r); break;
      default:
    }
  }

  bonjour(visite, m) {
    if (visite.joueur) return;
    const refuser = (raison) => this.congedier(visite.connexion, raison);
    if (m.jeu !== this.version.jeu || m.donnees !== this.version.donnees) {
      refuser('version différente de celle de l\'hôte : rechargez la page (Ctrl+F5), l\'hôte aussi');
      return;
    }
    let j = m.jeton ? [...this.joueurs.values()].find((k) => k.jeton && k.jeton === m.jeton) : null;
    if (!j) {
      if (this.porteFermee) {
        refuser('la porte du salon est fermée : demande à l\'hôte de l\'ouvrir');
        return;
      }
      if (!this.faireDeLaPlace()) {
        refuser('salon plein : six joueurs au plus');
        return;
      }
      j = { id: `j${this.prochain++}`, jeton: tirerJeton(), connexion: null };
      this.joueurs.set(j.id, j);
    }
    const ancienne = j.connexion;
    j.nom = this.nomLibre(m.pseudo, j);
    // Les noms passent dans l'état avant l'accueil : l'arrivant reçoit un état déjà à jour.
    this.majNoms();
    j.connexion = visite.connexion;
    j.nouvelles = Date.now();
    visite.joueur = j.id;
    this.visites.delete(visite);
    // Un retour avec le même jeton remplace l'ancienne connexion (onglet rechargé, coupure).
    if (ancienne && ancienne !== visite.connexion) ancienne.fermer();
    visite.connexion.envoyer({ t: 'bienvenue', v, joueur: j.id, jeton: j.jeton, rev: this.rev, etat: this.etat, salon: this.infosSalon() });
    this.marquerEnvoye();
    this.diffuserSalon();
    this.gererAbsents();
    this.sauver();
  }

  deconnecte(visite) {
    this.visites.delete(visite);
    const j = visite.joueur ? this.joueurs.get(visite.joueur) : null;
    if (!j || j.connexion !== visite.connexion) return;
    j.connexion = null;
    this.diffuserSalon();
    this.gererAbsents();
  }

  /** Battement : un ping à chacun ; qui se tait trop longtemps est tenu pour déconnecté. */
  battre() {
    const maintenant = Date.now();
    for (const j of this.joueurs.values()) {
      if (!j.connexion) continue;
      if (maintenant - (j.nouvelles ?? maintenant) > SILENCE_MAX_MS) {
        const c = j.connexion;
        this.deconnecte({ connexion: c, joueur: j.id });
        c.fermer();
      } else j.connexion.envoyer({ t: 'ping', v, heure: maintenant });
    }
    for (const visite of [...this.visites]) {
      if (maintenant - visite.arrivee > SILENCE_MAX_MS) {
        this.visites.delete(visite);
        visite.connexion.fermer();
      }
    }
  }

  actionDuClient(j, m) {
    const action = actionDuClient(this.etat, m.action, j.id);
    if (!action) {
      j.connexion.envoyer({ t: 'refus', v, n: m.n, raison: 'réservé à l\'hôte' });
      return;
    }
    const evenements = this.appliquer(this.avecAbsents(action), j.id, m.n);
    if (evenements[0]?.type === 'refus') j.connexion?.envoyer({ t: 'refus', v, n: m.n, raison: evenements[0].raison });
  }

  /** Au vote du repli, les joueurs déconnectés ne comptent pas : l'hôte dit au moteur qui manque. */
  avecAbsents(action) {
    if (action?.type !== 'se-replier') return action;
    return { ...action, absents: (this.etat.joueurs ?? []).filter((j) => !this.estPresent(j.id)).map((j) => j.id) };
  }

  // ---------- Partie ----------

  /** Applique une action ; si elle est acceptée, tout le monde reçoit le nouvel état. Rend les événements. */
  appliquer(action, auteur, n = null) {
    const avant = this.etat;
    let suite;
    try {
      suite = appliquer(avant, action, this.donnees);
    } catch (erreur) {
      // Le moteur ne modifie pas l'état reçu : la partie continue comme si rien n'avait été demandé.
      console.error('action impossible :', action.type, erreur);
      suite = refus(avant, 'action impossible');
    }
    const { etat, evenements } = suite;
    if (etat === avant && evenements[0]?.type === 'refus') {
      if (auteur === HOTE) this.prevenir(evenements);
      return evenements;
    }
    this.etat = etat;
    this.rev += 1;
    this.diffuser({ t: 'maj', v, rev: this.rev, ...this.pourEnvoi(), evenements, auteur, n });
    // Un siège ouvert depuis la garnison : celui que l'hôte prend pour lui n'est pas libre.
    for (const e of evenements) if (e.type === 'garnison' && e.joueur === HOTE) this.siegesDeLHote.add(e.siege);
    if (evenements.some((e) => e.type === 'garnison')) {
      this.diffuserSalon();
      this.sauver();
    }
    this.prevenir(evenements);
    this.gererAbsents();
    return evenements;
  }

  /**
   * Le contenu d'une mise à jour : la différence avec l'état que les clients ont déjà (`patch`), ou
   * l'état entier quand la différence ne serait pas plus courte. La carte et les règles ne partent
   * que quand elles ont changé.
   */
  pourEnvoi() {
    const { carte, regles } = this.etat;
    const corps = this.corps();
    const avant = this.reference;
    this.reference = corps;
    const message = {};
    const patch = avant ? difference(avant, corps) : null;
    if (patch && JSON.stringify(patch).length < JSON.stringify(corps).length / 2) message.patch = patch;
    else message.etat = corps;
    if (carte !== this.envoyes.carte) message.carte = carte;
    if (regles !== this.envoyes.regles) message.regles = regles;
    this.envoyes = { carte, regles };
    return message;
  }

  /** L'état sans carte ni règles, en JSON pur : ce que les clients en gardent. */
  corps() {
    const { carte, regles, ...reste } = this.etat;
    return JSON.parse(JSON.stringify(reste));
  }

  marquerEnvoye() {
    this.envoyes = { carte: this.etat.carte, regles: this.etat.regles };
    this.reference = this.corps();
  }

  messageEtat(raison) {
    this.marquerEnvoye();
    return { t: 'etat', v, rev: this.rev, etat: this.etat, raison };
  }

  diffuser(message) {
    for (const j of this.joueurs.values()) j.connexion?.envoyer(message);
  }

  /**
   * Un joueur déconnecté ne bloque personne : il compte comme prêt, et au corps à corps l'IA choisit
   * sa cible après un délai, le temps qu'il revienne peut-être.
   */
  gererAbsents() {
    if (this.enGestion) return;
    this.enGestion = true;
    try {
      for (let garde = 0; garde < 12; garde++) {
        const s = this.etat;
        if ((s.mode ?? 'combat') !== 'combat' || s.issue || s.attente !== 'joueurs') break;
        const absent = (s.joueurs ?? []).find((j) => !this.estPresent(j.id) && s.prets?.[j.id] === false);
        if (!absent) break;
        this.appliquer({ type: 'pret', joueur: absent.id }, HOTE);
      }
      this.surveillerChoix();
    } finally {
      this.enGestion = false;
    }
  }

  surveillerChoix() {
    const s = this.etat;
    const enAttente = (s.mode ?? 'combat') === 'combat' && !s.issue && s.attente === 'choix' && s.choix && !this.estPresent(s.choix.joueur);
    const cle = enAttente ? JSON.stringify([s.graine, s.round, s.choix.id, s.file?.length ?? 0]) : null;
    if (this.attenteChoix?.cle === cle) return;
    this.attenteChoix?.annuler();
    this.attenteChoix = null;
    if (!cle) return;
    this.attenteChoix = { cle, annuler: this.horloge.plusTard(() => this.choisirPourLAbsent(cle), DELAI_CHOIX_ABSENT_MS) };
  }

  choisirPourLAbsent(cle) {
    this.attenteChoix = null;
    const s = this.etat;
    if (s.attente !== 'choix' || !s.choix || this.estPresent(s.choix.joueur)) return;
    if (JSON.stringify([s.graine, s.round, s.choix.id, s.file?.length ?? 0]) !== cle) return;
    const u = s.combattants.find((k) => k.id === s.choix.id);
    const joueur = s.choix.joueur;
    const evenements = this.appliquer({ type: 'choisir', joueur, ...deciderCoup(s, u, s.choix) }, HOTE);
    if (evenements[0]?.type === 'refus') this.appliquer({ type: 'choisir', joueur, cible: s.choix.cibles[0] }, HOTE);
  }
}
