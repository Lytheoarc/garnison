// Rien ne doit bloquer un joueur : ici, tout ce qui l'aide à repartir. Une annonce quand le jeu refuse
// un geste (et pourquoi) ; le panneau « Je suis bloqué », qui dit ce que la partie attend, montre où
// c'est, et propose des sorties ; un veilleur qui relance un tour ennemi arrêté. Aucune règle : les
// sorties sont des actions ordinaires (prêt, repli, demi-tour, secours) ou des gestes d'affichage.

import { echapper } from './forme.js';
import { nomDuJoueur, nomDuSiege } from '../core/sieges.js';
import { partants } from '../core/campagne.js';
import { secoursOuverts } from '../core/secours.js';

const DUREE_ANNONCE = 4200;
const DUREE_REPERE = 2600;
/** Un tour automatique sans nouvelle depuis ce temps est relancé. */
const SILENCE_MAX = 9000;

const CONSEILS = {
  charges: 'Phase des charges. Choisir un de vos personnages, puis un ennemi marqué pour le charger. Sinon, « Prêt ».',
  mouvement: 'Phase de mouvement. Choisir un de vos personnages, puis une case éclairée. Quand tout le monde est en place, « Prêt ».',
  tir: 'Phase de tir. Choisir un tireur, puis un ennemi en vue. Sans cible, « Prêt ».',
};

const ETAPES_APRES = {
  fondation: 'Les ruines sont prises : choisir le nom, la place et l\'étendard du camp, puis « Fonder le camp ».',
  joueurs: 'Chaque joueur lance ses dés, fait ses choix, puis termine son onglet.',
  recap: 'Le récap : lancer les dés du groupe, puis passer au partage.',
  partage: 'Le partage : régler les choix du groupe, donner les objets, puis valider.',
  marche: 'Le marché : acheter ou vendre, puis chacun termine son onglet.',
  ville: 'La ville : bâtir, recruter, puis « Partir en mission ».',
};

/** Ce que la partie attend, en clair, et l'endroit de l'écran où ça se passe (sélecteurs, du plus précis au plus large). */
function attenteDe(etat, { moi, presents }) {
  const c = etat.campagne;
  if (etat.mode === 'carte') {
    const v = c.voyage;
    if (!v) {
      return partants(c).length
        ? { texte: 'Choisir une des missions proposées, ou revenir en ville.', ou: ['#monde .offre-mission button:not(:disabled)'] }
        : { texte: 'Personne ne peut partir en mission : promouvoir un suivant en ville, ou appeler un volontaire.', ou: ['#monde .secours button', '#monde .retour-ville'] };
    }
    if (v.route == null) return { texte: 'Choisir une des deux routes.', ou: ['#monde .options button'] };
    if (v.situation) return { texte: 'Une rencontre attend la réponse du groupe.', ou: ['#monde .situation'] };
    if (v.duel) return { texte: 'Un duel est proposé : choisir qui y va, ou refuser.', ou: ['#monde .choix-a-faire'] };
    return { texte: 'Le groupe est en route : avancer, combattre, ou faire demi-tour.', ou: ['#monde .choix-a-faire', '#monde .panneau-monde button'] };
  }
  if (etat.mode === 'apres') {
    const a = etat.apres;
    const restent = ['joueurs', 'marche'].includes(a.etape) ? a.sieges.filter((n) => !a.termines[n]).map((n) => nomDuSiege(etat, n)) : [];
    return { texte: `${ETAPES_APRES[a.etape]}${restent.length ? ` On attend : ${restent.join(', ')}.` : ''}`, ou: ['#apres .choix-a-faire', '#apres button.jet-des:not(:disabled)', '#apres .secours button', '#apres .apres-tete button:not(:disabled)'] };
  }
  if (etat.issue) return { texte: 'Le combat est fini : « Continuer ».', ou: ['#suite', '#pret'] };
  if (etat.attente === 'choix') {
    return etat.choix.joueur === moi
      ? { texte: 'Au corps à corps, choisir la cible du coup dans le panneau.', ou: ['#choix'] }
      : { texte: `${nomDuJoueur(etat, etat.choix.joueur)} choisit sa cible.`, ou: ['#choix'] };
  }
  if (etat.attente === 'joueurs') {
    if (moi in etat.prets && !etat.prets[moi]) return { texte: CONSEILS[etat.phase] ?? 'À vous de jouer, puis « Prêt ».', ou: ['#pret'] };
    const lents = etat.joueurs.filter((j) => !etat.prets[j.id]);
    return { texte: `Vous êtes prêt. On attend : ${lents.map((j) => `${j.nom}${presents(j.id) ? '' : ' (déconnecté)'}`).join(', ')}.`, ou: ['#bandeau-prets'] };
  }
  return { texte: 'Le tour se joue tout seul. S\'il ne bouge plus, remettre l\'écran d\'aplomb.', ou: ['#bandeau'] };
}

/** Les sorties de secours de cet instant : { texte, aide, action | geste, confirmer }. */
function sorties(etat, ctx) {
  const liste = [{ texte: 'Remettre l\'écran d\'aplomb', aide: 'Ferme les panneaux, recentre la caméra et relance le tour en cours.', geste: 'aplomb' }];
  if (etat.mode === 'carte' && etat.campagne.voyage) liste.push({ texte: 'Faire demi-tour', aide: 'La mission est abandonnée ; le groupe rentre avec ce qu\'il a trouvé.', action: { type: 'demi-tour' }, confirmer: true });
  if (etat.mode === 'carte' && !etat.campagne.voyage && etat.apres?.etape === 'ville') liste.push({ texte: 'Revenir en ville', aide: 'Pour recruter, promouvoir ou acheter.', action: { type: 'retour-ville' } });
  if (etat.mode !== 'combat' && !etat.campagne?.voyage && (etat.mode === 'carte' || ['joueurs', 'ville'].includes(etat.apres?.etape))) {
    for (const k of secoursOuverts(etat.campagne)) liste.push({ texte: `Secours pour ${nomDuSiege(etat, k.siege)}`, aide: k.genre === 'evasion' ? 'Son champion captif s\'évade.' : 'Un volontaire débutant devient son champion.', action: { type: 'secours', siege: k.siege } });
  }
  if ((etat.mode ?? 'combat') === 'combat' && !etat.issue) {
    if (etat.attente === 'choix' && etat.choix.joueur === ctx.moi) liste.push({ texte: 'Laisser le hasard choisir ce coup', aide: 'Le jeu frappe la cible la plus exposée.', geste: 'coup' });
    if (etat.attente === 'joueurs' && etat.prets[ctx.moi] === false) liste.push({ texte: 'Passer la phase', aide: 'La même chose que « Prêt ».', action: { type: 'pret' } });
    liste.push({ texte: ctx.seul ? 'Se replier' : 'Voter le repli', aide: 'La mission est perdue, ceux qui tiennent debout sont saufs.', action: { type: 'se-replier' }, confirmer: true });
  }
  for (const j of ctx.remplacables) liste.push({ texte: `Jouer à la place de ${j.nom}`, aide: 'Ses personnages passent à l\'hôte ; il pourra reprendre sa place depuis le salon.', geste: 'remplacer', valeur: j.id, confirmer: true });
  if (ctx.reprise) liste.push({ texte: 'Reprendre au début de l\'étape', aide: `Revient à : ${ctx.reprise}. Ce qui a été fait depuis est perdu.`, geste: 'reprendre', confirmer: true });
  liste.push({ texte: 'Recharger la page', aide: 'La partie est enregistrée à chaque geste : rien n\'est perdu.', geste: 'recharger' });
  return liste;
}

/** Le nom d'une étape, pour savoir où l'on reviendrait ; sa clé change quand la partie passe à autre chose. */
export function etapeDe(etat) {
  const n = etat.campagne?.numero ?? 1;
  const v = etat.campagne?.voyage;
  if (etat.mode === 'carte') return { cle: `carte ${n} ${v ? 'route' : 'offres'}`, nom: v ? `mission ${n}, en route` : `le choix de la mission ${n + 1}` };
  if (etat.mode === 'apres') return { cle: `apres ${etat.apres.numero}`, nom: `le retour de la mission ${etat.apres.numero}` };
  return { cle: `combat ${n} ${etat.mission?.id ?? ''}`, nom: `le début du combat, ${etat.mission?.nom ?? 'mission'}` };
}

export class Deblocage {
  /**
   * `contexte()` rend { etat, moi, presents, seul, remplacables, reprise, automatique } ; `envoyer(action)`
   * part à la session ; `gestes` : aplomb, coup, remplacer(id), reprendre, recharger, relancer.
   */
  constructor({ annonce, panneau, bouton }, { contexte, envoyer, gestes }) {
    Object.assign(this, { annonce, panneau, contexte, envoyer, gestes, arme: null, dernier: Date.now() });
    bouton.addEventListener('click', () => this.ouvrir());
    panneau.addEventListener('click', (e) => this.clic(e));
    setInterval(() => this.veiller(), 3000);
  }

  /** Un message bref, en bas de l'écran : pourquoi le jeu a refusé, ou ce qui vient de se passer. */
  annoncer(texte, genre = 'refus') {
    this.annonce.textContent = texte.slice(0, 1).toUpperCase() + texte.slice(1);
    this.annonce.dataset.genre = genre;
    this.annonce.hidden = false;
    clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => { this.annonce.hidden = true; }, DUREE_ANNONCE);
  }

  /** Montre le premier endroit visible de la liste : l'écran défile jusqu'à lui, il s'éclaire un instant. */
  montrer(selecteurs) {
    for (const s of selecteurs) {
      const e = document.querySelector(s);
      if (!e || !e.getClientRects().length) continue;
      const replie = e.closest('details:not([open])');
      if (replie) replie.open = true;
      e.scrollIntoView({ block: 'center', behavior: 'smooth' });
      e.classList.add('repere');
      setTimeout(() => e.classList.remove('repere'), DUREE_REPERE);
      if (e.matches('button')) e.focus({ preventScroll: true });
      return true;
    }
    return false;
  }

  /** La partie a bougé : le veilleur repart de zéro, le panneau ouvert se remet à jour. */
  bouge() {
    this.dernier = Date.now();
    if (!this.panneau.hidden) this.ouvrir();
  }

  veiller() {
    if (document.hidden || !this.contexte().automatique || Date.now() - this.dernier < SILENCE_MAX) return;
    this.dernier = Date.now();
    this.gestes.relancer();
  }

  ouvrir() {
    const ctx = this.contexte();
    const attente = attenteDe(ctx.etat, ctx);
    this.liste = sorties(ctx.etat, ctx);
    this.ou = attente.ou;
    this.panneau.innerHTML = `<h2>Que faire ?</h2><p class="attente">${echapper(attente.texte)}</p>
      <button type="button" data-sortie="ou">Me montrer où</button>
      <h3>Si rien ne répond</h3>
      <ul>${this.liste.map((s, i) => `<li><button type="button" class="secondaire" data-sortie="${i}">${echapper(this.arme === i ? 'Confirmer' : s.texte)}</button><span class="discret">${echapper(s.aide)}</span></li>`).join('')}</ul>
      <button type="button" class="secondaire fermer" data-sortie="fermer">Fermer</button>`;
    this.panneau.hidden = false;
  }

  fermer() {
    this.panneau.hidden = true;
    this.arme = null;
  }

  clic(e) {
    const quoi = e.target.closest('[data-sortie]')?.dataset.sortie;
    if (quoi == null) return;
    if (quoi === 'fermer') return this.fermer();
    if (quoi === 'ou') {
      this.fermer();
      if (!this.montrer(this.ou)) this.gestes.aplomb();
      return;
    }
    const i = Number(quoi);
    const s = this.liste[i];
    // Ce qui fait perdre quelque chose demande un second clic.
    if (s.confirmer && this.arme !== i) {
      this.arme = i;
      this.ouvrir();
      return;
    }
    this.fermer();
    if (s.action) this.envoyer(s.action);
    else this.gestes[s.geste](s.valeur);
  }
}
