// Point d'entrée de la page : charge les données, relie la session, le plateau, les panneaux,
// la barre de capacités des champions, le journal de combat, la fiche des personnages et la
// console. Aucune règle ici : tout passe par la session et les lectures de requetes.js et capacites.js.

import { chargerDonnees, CARACTERISTIQUES, NOMS_CARAC } from '../core/donnees.js';
import { Sons } from '../render/sons.js';
import { creerPartie, appliquer, VERSION_ETAT } from '../core/etat.js';
import { joueurPeutAgir } from '../core/combat.js';
import * as Q from '../core/requetes.js';
import * as K from '../core/capacites.js';
import { cle } from '../core/hex.js';
import { prochaineActionDuGroupe } from '../core/autojeu.js';
import { deciderCoup } from '../core/ia.js';
import { archetypesDeChampion, preparerRegles } from '../core/mission.js';
import { SessionLocale } from '../net/session-locale.js';
import { SessionHote } from '../net/session-hote.js';
import { SessionClient } from '../net/session-client.js';
import { transportPeerJS } from '../net/transport-peerjs.js';
import { transportOnglets } from '../net/transport-onglets.js';
import { empreinte, normaliserCode } from '../net/protocole.js';
import { plusTard } from '../net/horloge.js';
import { nomDuJoueur, nomDuSiege } from '../core/sieges.js';
import { EcranSalon } from './salon.js';
import { EcranAccueil } from './accueil.js';
import { brancherInventaire } from './inventaire.js';
import { Sauvegardes, fichierTexte, lireFichier, telecharger } from './sauvegardes.js';
import { Plateau, etiquettes } from '../render/plateau.js';
import { chargerThree } from '../render/trois.js';
import { Scene3D } from '../render/scene3d.js';
import { observerIcones } from '../render/icones.js';
import { peindreFigure, peindrePortrait, cleDeFigure, TOILE } from '../render/figures.js';
import { joueursDuGroupe, couleurSiege } from '../render/couleurs.js';
import { htmlApres } from './apres-mission.js';
import { brancherDes } from './des-apres.js';
import { echapper } from './forme.js';
import { htmlMonde } from './monde.js';
import { personneDebout } from '../core/monde.js';
import { htmlObjet } from './objets.js';
import { productionParBatiment, chantiersEnCours, boisBrule } from '../core/ville.js';
import { saisonDe, titreSaison, effetsDeSaison } from '../core/saisons.js';
import { actionParDefaut } from '../core/apres-mission.js';
import { ConsoleDeDeveloppement } from './console.js';
import { Journal } from './journal.js';
import { ficheHtml } from './fiche.js';
import { ETATS, CAMPS, NOMS_PHASES, RANGS, pct, seuil, armure, titreIssue, resumeIssue, descriptionCase, etatCapacite, texteLimite } from './textes.js';

const CLE_SALON = 'garnison-salon'; // le salon de l'hôte, pour le rouvrir après un rechargement
const CLE_PSEUDO = 'garnison-pseudo';
// Le joueur de cet onglet : « j1 » en local et pour l'hôte, celui que donne l'hôte pour un client.
let MOI = 'j1';
const DELAI_DOUBLE_CLIC = 260;
const $ = (id) => document.getElementById(id);

// ---------- Écran de chargement : données, scène 3D, polices ----------
function etapeDeChargement(texte) {
  const p = $('chargement-etape');
  if (p) p.textContent = texte;
}
function finirChargement() {
  const ecran = $('chargement');
  if (!ecran || ecran.classList.contains('fini')) return;
  ecran.classList.add('fini');
  setTimeout(() => ecran.remove(), 600);
}
// Quoi qu'il arrive, l'écran s'efface au bout de quelques secondes.
setTimeout(finirChargement, 8000);

// ---------- Données ----------
let donnees;
try {
  donnees = await chargerDonnees(async (nom) => {
    const reponse = await fetch(`data/${nom}`, { cache: 'no-cache' });
    if (!reponse.ok) throw new Error(`${nom} : ${reponse.status}`);
    return reponse.text();
  });
} catch (erreur) {
  $('journal').innerHTML = `<li class="erreur">Données illisibles : ${erreur.message}</li>`;
  etapeDeChargement(`Données illisibles : ${erreur.message}`);
  throw erreur;
}

// Icônes dessinées (étape 12) : tout emoji écrit dans la page est remplacé par son icône.
observerIcones(document.body);

// ---------- Sons ----------
// Le navigateur n'ouvre le son qu'après un geste : le premier clic ou la première touche le débloque.
const sons = new Sons(donnees.sons ?? { sons: {}, evenements: {} });
function afficherBoutonSon() {
  const b = $('bouton-son');
  b.textContent = sons.coupe ? '🔇' : '🔊';
  b.title = sons.coupe ? 'Rendre le son' : 'Couper le son';
  b.setAttribute('aria-pressed', String(!sons.coupe));
}
afficherBoutonSon();
$('bouton-son').addEventListener('click', () => {
  sons.basculer();
  afficherBoutonSon();
});
for (const geste of ['pointerdown', 'keydown']) document.addEventListener(geste, () => sons.debloquer(), { capture: true });

// Un joueur qui arrive dans le salon : un petit air.
let connectes = null;
function sonDArrivee(infos) {
  const ids = new Set((infos?.joueurs ?? []).filter((j) => j.connecte).map((j) => j.id));
  if (connectes && [...ids].some((id) => !connectes.has(id))) sons.jouer('arrivee');
  connectes = ids;
}

// ---------- Sauvegarde automatique dans le navigateur : deux emplacements (src/ui/sauvegardes.js) ----------
const sauvegardes = new Sauvegardes();

/** Tous les sièges à ce joueur : en local, un seul joueur mène tout le groupe. */
function aMoiSeul(etat) {
  const sieges = etat.campagne?.sieges ?? [];
  if (sieges.every((k) => k.joueur === 'j1')) return etat;
  return appliquer(etat, { type: 'sieges', attribution: Object.fromEntries(sieges.map((k) => [k.numero, 'j1'])) }).etat;
}

/** Le salon que l'hôte avait ouvert avant de recharger la page (moins de 24 heures). */
function lireSalonSauve() {
  try {
    const s = JSON.parse(localStorage.getItem(CLE_SALON));
    return s?.code && Date.now() - s.quand < 24 * 3600 * 1000 ? s : null;
  } catch {
    return null;
  }
}

function ecrireSalonSauve(infos) {
  try {
    if (infos) localStorage.setItem(CLE_SALON, JSON.stringify(infos));
    else localStorage.removeItem(CLE_SALON);
  } catch {
    // Stockage indisponible : le salon ne se rouvrira pas seul.
  }
}

/**
 * Nouvelle mission. `champions` : leur nombre ou la liste de leurs archétypes ; `suivants` par
 * champion (1 au premier combat) ; `toutes` : les six capacités de chaque champion, pour les essais.
 */
function nouvellePartie({ graine, champions, suivants = 1, toutes = false } = {}) {
  return creerPartie(donnees, { graine: graine || `partie-${Date.now().toString(36)}`, champions: champions || 4, suivants, toutes });
}

// ---------- Démarrage ----------
const parametres = new URLSearchParams(location.search);
const optionsDeLAdresse = () => ({
  graine: parametres.get('graine'),
  champions: parametres.get('champions') ?? parametres.get('personnages'),
  suivants: parametres.has('suivants') ? Number(parametres.get('suivants')) : 1,
  toutes: ['1', 'oui', 'toutes'].includes(parametres.get('toutes')),
});
const etatInitial = (!parametres.has('graine') && !parametres.has('champions') && sauvegardes.lire()) || nouvellePartie(optionsDeLAdresse());
const ARCHETYPES = archetypesDeChampion(donnees, preparerRegles(donnees));
// Version du jeu et des données : un client doit avoir les mêmes que l'hôte.
const VERSION = { jeu: VERSION_ETAT, donnees: empreinte(JSON.stringify(donnees)) };
const codeDeLAdresse = normaliserCode(parametres.get('salon'));
// Jeu à plusieurs entre onglets du même navigateur, sans réseau (?transport=onglets) : essais et tests de bout en bout.
const ENTRE_ONGLETS = parametres.get('transport') === 'onglets';
const transport = ENTRE_ONGLETS ? transportOnglets : transportPeerJS;
/** L'adresse de la page, avec le code du salon et le transport entre onglets s'il le faut. */
function adresse(code = null) {
  const p = new URLSearchParams();
  if (code) p.set('salon', code);
  if (ENTRE_ONGLETS) p.set('transport', 'onglets');
  const q = p.toString();
  return `${location.pathname}${q ? `?${q}` : ''}`;
}
const salonSauve = codeDeLAdresse ? null : lireSalonSauve();

// La session : locale au départ ; elle devient celle de l'hôte ou d'un client quand on joue à plusieurs.
let session = new SessionLocale(salonSauve ? etatInitial : aMoiSeul(etatInitial), donnees);
const enLigne = () => session.role === 'hote' || session.role === 'client';
// L'écran d'accueil (src/ui/accueil.js), créé avec les autres panneaux plus bas.
let accueil = null;
const plateau = new Plateau($('plateau'), donnees.apparence, donnees.skins);
// Les coups, tirs et chutes sonnent au rythme de leur animation.
plateau.surSon = (nom) => sons.jouer(nom);
// Vue du combat (étape 12) : la scène 3D par défaut, la vue de dessus reste à un clic ; le choix est
// gardé. ?vue=dessus ou ?vue=3d force une vue (essais). Tant que three.js n'est pas chargé, ou s'il
// ne peut pas l'être, la vue 3D se dessine en 2D de biais.
const CLE_VUE = 'garnison-vue';
plateau.vue = (() => {
  const voulue = parametres.get('vue') ?? (() => { try { return localStorage.getItem(CLE_VUE); } catch { return null; } })() ?? donnees.apparence?.vueParDefaut ?? 'dessus';
  return voulue === 'dessus' ? 'dessus' : '3d';
})();
function afficherBoutonVue() {
  const b = $('bouton-vue');
  const relief = plateau.vue !== 'dessus';
  b.textContent = 'Vue';
  b.title = relief ? 'Voir le combat de dessus' : 'Voir le combat en relief';
  b.setAttribute('aria-pressed', String(relief));
  $('scene3d').hidden = !plateau.trois;
  $('plateau').classList.toggle('sur-scene', plateau.trois);
}
const journal = new Journal($('journal'));
const ui = {
  selection: null, survol: null, souris: null, auto: false, ordre: [], repliArme: null, fiche: null, finVue: null, analyse: null,
  capacite: null, // capacité en cours de ciblage : { id, champion }
  coupCapacite: null, // capacité choisie pour le coup en cours au corps à corps
  bulleBarre: null, // capacité survolée dans la barre
};
let precedent = etatInitial;
const cacheVide = () => ({ portee: new Map(), ciblesOk: new Set(), ciblesTir: new Set(), capacite: null });
let cache = cacheVide();
let annulerMinuterie = null;
let clicDiffere = null;

const consoleDev = new ConsoleDeDeveloppement({
  panneau: $('console'), sortie: $('console-sortie'), formulaire: $('console-formulaire'), saisie: $('console-saisie'),
}, session, {
  nouvelle: (options) => session.remplacer(nouvellePartie(options), 'nouvelle-partie'),
  basculerAuto: () => { ui.auto = !ui.auto; planifier(0); return ui.auto; },
});

// ---------- Lectures pour l'affichage ----------
const combattantSur = (etat, c) => etat.combattants.find((u) => Q.surCarte(u) && u.q === c.q && u.r === c.r);
const selectionne = (etat) => (ui.selection ? Q.combattant(etat, ui.selection) : null);
const definition = (etat, id) => K.definition(etat, id);

/**
 * Le champion dont la barre de capacités s'affiche : celui qui frappe au corps à corps, le
 * personnage choisi s'il est champion, sinon le champion de ce suivant ou de ce chien, sinon le
 * premier champion du joueur.
 */
function championActif(etat) {
  if (etat.attente === 'choix') {
    const u = Q.combattant(etat, etat.choix.id);
    if (u?.capacites) return u;
  }
  // Décision du 8 décembre : les capacités ne s'affichent que quand on clique sur un champion.
  const u = selectionne(etat);
  return u?.capacites ? u : null;
}

/** Ce personnage a-t-il encore quelque chose à faire dans la phase ? Se désengager ne compte pas. */
function peutAgir(etat, u) {
  if (!u || u.camp !== 'joueurs' || u.joueur !== MOI || etat.attente !== 'joueurs' || etat.prets[u.joueur]) return false;
  if (u.capacites && K.utilisablesEnPhase(etat, u, etat.phase).length) return true;
  if (etat.phase === 'charges') return Q.ciblesCharge(etat, u).length > 0;
  if (etat.phase === 'mouvement') return Q.peutBouger(etat, u) && !Q.retenu(etat, u);
  if (etat.phase === 'tir') return Q.ciblesTir(etat, u).length > 0;
  return false;
}

/** Quand la main revient aux joueurs ou qu'un personnage a fini, on sélectionne le suivant qui peut agir. */
function ajusterSelection(etat) {
  if (etat.attente === 'choix') {
    ui.selection = etat.choix.id;
    return;
  }
  if (etat.attente !== 'joueurs') {
    ui.selection = null;
    return;
  }
  if (peutAgir(etat, selectionne(etat))) return;
  ui.selection = Q.presents(etat, 'joueurs').find((u) => u.joueur === MOI && peutAgir(etat, u))?.id ?? null;
}

/** Une capacité en ciblage reste valable tant qu'elle est disponible ; sinon on l'oublie. */
function capaciteEnCiblage(etat) {
  if (!ui.capacite) return null;
  const u = Q.combattant(etat, ui.capacite.champion);
  if (!u || !K.disponibilite(etat, u, ui.capacite.id).ok) {
    ui.capacite = null;
    return null;
  }
  return { u, def: definition(etat, ui.capacite.id) };
}

function recalculer() {
  const etat = session.etat;
  cache = cacheVide();
  const ciblage = capaciteEnCiblage(etat);
  if (ciblage) {
    const allie = ui.capacite.allie ?? null;
    const c = allie != null ? { type: 'cases', cases: K.casesDeReplacement(etat) } : K.cibles(etat, ciblage.u, ciblage.def.id);
    cache.capacite = {
      ...ciblage, allie, cibles: c,
      unites: new Set(c.type === 'unites' ? c.ids : []),
      cases: new Map(c.type === 'cases' ? c.cases.map((x) => [cle(x.q, x.r), x]) : []),
      touches: new Set(c.type === 'aucune' ? c.touches : []),
    };
    return;
  }
  const u = selectionne(etat);
  if (!u || u.camp !== 'joueurs' || u.joueur !== MOI || etat.attente !== 'joueurs') return;
  if (etat.phase === 'charges') for (const o of Q.ciblesCharge(etat, u)) cache.ciblesOk.add(o.cible);
  else if (etat.phase === 'mouvement') cache.portee = Q.casesDeplacement(etat, u);
  else if (etat.phase === 'tir') for (const t of Q.ciblesTir(etat, u)) cache.ciblesTir.add(t.cible);
}

/** Ce que montre une flèche de charge ou de tir vers l'ennemi survolé. */
function analyseSurvol(etat) {
  if (cache.capacite) return null;
  const u = selectionne(etat);
  const cible = ui.survol && combattantSur(etat, ui.survol);
  if (!u || !cible || cible.camp === u.camp || etat.attente !== 'joueurs') return null;
  if (etat.phase === 'charges') return { type: 'charge', u, cible, a: Q.analyseCharge(etat, u, cible) };
  if (etat.phase === 'tir' && Q.armeDeTir(etat, u)) return { type: 'tir', u, cible, a: Q.analyseTir(etat, u, cible) };
  return null;
}

/** Ce que la capacité en ciblage montre sur la carte : cibles permises, et la zone sous la souris. */
function vueCapacite(etat) {
  const c = cache.capacite;
  if (!c) {
    // Survol d'une capacité dans la barre : qui elle toucherait, sans rien choisir encore.
    const b = ui.bulleBarre && Q.combattant(etat, ui.bulleBarre.champion);
    if (!b || !K.disponibilite(etat, b, ui.bulleBarre.id).ok) return null;
    const cibles = K.cibles(etat, b, ui.bulleBarre.id);
    return {
      unites: new Set(cibles.type === 'unites' ? cibles.ids : []),
      cases: cibles.type === 'cases' ? cibles.cases : [],
      touches: new Set(cibles.type === 'aucune' ? cibles.touches : []),
    };
  }
  const vue = { unites: c.unites, cases: [...c.cases.values()], touches: c.touches, zone: [] };
  if (ui.survol && c.cases.has(cle(ui.survol.q, ui.survol.r))) {
    vue.zone = K.zone(etat, c.u, c.def, ui.survol);
    const touches = touchesDeZone(etat, c.u, c.def, ui.survol);
    if (touches) vue.touches = new Set(touches.map((e) => e.id));
  }
  return vue;
}

/** Ceux qu'une capacité de zone toucherait autour de la case visée (amis compris pour les fioles et la poudre). */
function touchesDeZone(etat, u, def, c) {
  if (['fiole-de-miasmes', 'charge-de-poudre'].includes(def.id)) return K.presentsDansZone(etat, def, c);
  if (['volee', 'gaz-soporifique', 'sac-de-rats'].includes(def.id)) return K.ennemisDansZone(etat, u, def, c);
  return null;
}

function construireVue() {
  const etat = session.etat;
  const vue = { selection: ui.selection, portee: cache.portee, ciblesOk: cache.ciblesOk, ciblesTir: cache.ciblesTir, survol: null, fleche: null, choix: null };
  if (etat.attente === 'choix') vue.choix = new Set(etat.choix.cibles);
  vue.capacite = vueCapacite(etat);
  if (cache.capacite) vue.selection = cache.capacite.u.id;
  if (ui.survol && (cache.portee.has(cle(ui.survol.q, ui.survol.r)) || cache.capacite?.cases.has(cle(ui.survol.q, ui.survol.r)))) vue.survol = ui.survol;
  const s = ui.analyse;
  if (s?.type === 'charge') {
    vue.fleche = { de: s.u, vers: s.cible, possible: s.a.possible, texte: s.a.possible ? `Charge ${s.a.metres} m sur ${s.a.portee}` : s.a.raison };
  } else if (s?.type === 'tir') {
    const d = s.a.details;
    const texte = d && !d.impossible ? `${d.distance} m sur ${d.portee} · ${d.longue ? 'longue portée' : 'courte portée'}${d.couvert ? ' · couvert' : ''}` : s.a.raison;
    vue.fleche = { de: s.u, vers: s.cible, possible: s.a.possible, couleur: s.a.possible ? '#e3c06d' : undefined, texte };
  }
  return vue;
}

let vue = construireVue();
plateau.source = () => ({ etat: session.etat, vue });

// ---------- Infobulle : chances avant d'agir, cases particulières ----------
function lignesCorps(etat, u, cible, premierRound, options = {}, attaquesEnPlus = 0) {
  const arme = Q.armesMelee(etat, u)[0];
  const d = Q.detailsCorps(etat, u, cible, arme, premierRound, options);
  if (d.toucher === 'hors-de-combat') return [`${cible.nom} est sonné : hors de combat d'office au premier coup.`];
  const p = Q.parade(etat, cible);
  const n = options.uneSeule ? 1 : Q.nombreAttaques(etat, u) + attaquesEnPlus;
  return [
    `Toucher ${seuil(d.toucher)}${p.peut && d.toucher !== 'auto' && p.restantes > 0 && !options.imparable ? ', la cible peut parer' : ''}`,
    `Blesser ${seuil(d.blesser)}`,
    `Armure : ${armure(d.sauvegarde)}`,
    `<strong>Chance de blesser : ${pct(d.chance)}</strong> par attaque (${n} attaque${n > 1 ? 's' : ''}, ${arme.nom.toLowerCase()})${cible.etat === 'a-terre' ? ', une blessure le met hors de combat' : ''}`,
  ];
}

/** Infobulle pendant le ciblage d'une capacité : son nom, et ce qu'elle ferait sur ce qu'on survole. */
function infobulleCapacite(etat) {
  const c = cache.capacite;
  const lignes = [`<strong>${c.def.icone} ${c.def.nom}</strong>`];
  const cible = ui.survol && combattantSur(etat, ui.survol);
  const k = ui.survol && cle(ui.survol.q, ui.survol.r);
  if (c.cibles.type === 'unites') {
    if (!cible || !c.unites.has(cible.id)) return [...lignes, 'Cliquez une cible entourée de violet. Clic droit ou Échap : annuler.'];
    lignes.push(`Sur ${cible.nom}`);
    if (K.a(c.def, 'tir') || K.a(c.def, 'jet')) {
      const d = Q.detailsTir(etat, c.u, cible, K.optionsDeTir(c.def));
      const mods = d.modificateurs?.length ? ` (${d.modificateurs.map((m) => `${m.raison} ${m.valeur > 0 ? '+' : ''}${m.valeur}`).join(', ')})` : '';
      if (d.impossible) lignes.push(`Impossible : ${d.impossible}`);
      else {
        lignes.push(`${d.distance} m · toucher ${seuil(d.seuil)}${mods}${d.tirs > 1 ? ` · ${d.tirs} tirs` : ''}`);
        if (K.a(c.def, 'sans-degats')) lignes.push('Sans dégâts : touchée, la cible subit l\'effet.');
        else lignes.push(`Blesser ${seuil(d.blesser)} · armure : ${armure(d.sauvegarde)}`, `<strong>Chance de blesser : ${pct(d.chance)}</strong>`);
      }
    } else if (c.def.cible === 'charge') {
      const a = Q.analyseCharge(etat, c.u, cible, { bonus: K.nb(c.def, 'bonus'), sauteur: K.a(c.def, 'sauteur') });
      if (a.possible) lignes.push(`${a.metres} m sur ${a.portee} possibles`, ...lignesCorps(etat, c.u, cible, true));
    }
  } else if (c.cibles.type === 'cases') {
    if (!k || !c.cases.has(k)) return [...lignes, 'Cliquez une case violette. Clic droit ou Échap : annuler.'];
    const touches = touchesDeZone(etat, c.u, c.def, ui.survol);
    if (touches) {
      const amis = touches.filter((x) => x.camp === c.u.camp).length;
      lignes.push(`${touches.length} personnage${touches.length > 1 ? 's' : ''} dans la zone : ${touches.map((x) => x.nom).join(', ') || 'aucun'}`);
      if (amis) lignes.push(`<strong>Attention : ${amis} allié${amis > 1 ? 's' : ''} dedans.</strong>`);
    } else if (c.allie != null) lignes.push(`Placer ${Q.combattant(etat, c.allie)?.nom} ici`);
    else if (K.a(c.def, 'anneau')) lignes.push(`${c.def.id === 'mur-de-boucliers' ? 'Palissade' : 'Chausse-trappes'} sur ${K.zone(etat, c.u, c.def, ui.survol).length} cases`);
    lignes.push('Cliquez pour confirmer.');
  } else {
    const n = c.cibles.touches.length;
    lignes.push(`${n} personnage${n > 1 ? 's' : ''} touché${n > 1 ? 's' : ''} (entourés de violet).`, `Cliquez ${c.u.nom} ou la capacité pour confirmer.`);
  }
  return [...lignes, `<span class="discret">${c.def.description}</span>`];
}

function contenuInfobulle(etat) {
  if (cache.capacite) return infobulleCapacite(etat);
  const s = ui.analyse;
  if (s?.type === 'charge') {
    const titre = `<strong>Charge sur ${s.cible.nom}</strong>`;
    if (!s.a.possible) return [titre, `Impossible : ${s.a.raison}.`];
    const tests = s.a.option.tests ? [`${s.a.option.tests} test${s.a.option.tests > 1 ? 's' : ''} d'Initiative en chemin (réussi sur 1 à ${s.u.profil.INI})`] : [];
    return [titre, `${s.a.metres} m sur ${s.a.portee} possibles`, ...tests, 'Au premier coup, en frappant d\'abord :', ...lignesCorps(etat, s.u, s.cible, true)];
  }
  if (s?.type === 'tir') {
    const titre = `<strong>Tir sur ${s.cible.nom}</strong>`;
    if (!s.a.possible) return [titre, `Impossible : ${s.a.raison}.`];
    const d = s.a.details;
    const mods = d.modificateurs.length ? ` (${d.modificateurs.map((m) => `${m.raison} ${m.valeur > 0 ? '+' : ''}${m.valeur}`).join(', ')})` : '';
    return [
      titre,
      `${etat.regles.armes[d.arme].nom} · ${d.distance} m sur ${d.portee}${d.tirs > 1 ? ` · ${d.tirs} tirs` : ''}`,
      `Toucher ${seuil(d.seuil)}${mods}`,
      `Blesser ${seuil(d.blesser)}`,
      `Armure : ${armure(d.sauvegarde)}`,
      `<strong>Chance de blesser : ${pct(d.chance)}</strong>`,
    ];
  }
  if (!ui.survol) return null;
  const lignes = [];
  const n = cache.portee.get(cle(ui.survol.q, ui.survol.r));
  if (n) {
    const u = selectionne(etat);
    if (n.desengagement) {
      const contact = Q.ennemisAuContact(etat, u).filter(Q.actif).length;
      lignes.push(`<strong>Se désengager · ${n.cout} m</strong>`);
      lignes.push(`${contact} ennemi${contact > 1 ? 's' : ''} au contact ${contact > 1 ? 'portent' : 'porte'} d'abord un coup d'opportunité, touché d'office.`);
      lignes.push('Pas de tir ce tour-ci.');
    } else {
      lignes.push(`<strong>${n.mode === 'course' ? 'Course' : 'Marche'} · ${n.cout} m</strong>`);
      if (n.mode === 'course') lignes.push('Pas de tir après une course.');
    }
    if (n.tests) lignes.push(`${n.tests} test${n.tests > 1 ? 's' : ''} d'Initiative : réussi sur 1 à ${u.profil.INI} (${pct(Math.min(6, u.profil.INI) / 6)}).`);
  }
  const u = combattantSur(etat, ui.survol);
  if (u) {
    const etatTexte = u.fuite ? 'En fuite' : ETATS[u.etat];
    const role = u.rang && u.rang !== 'troupe' ? `${RANGS[u.rang][0].toUpperCase()}${RANGS[u.rang].slice(1)} · ` : '';
    lignes.push(`<strong>${u.nom}${u.surnom ? ` ${u.surnom}` : ''}</strong>`);
    if (u.camp === 'joueurs') lignes.push(appartenance(etat, u));
    lignes.push(`${role}${u.metier} · ${etatTexte} · PV ${u.pv}/${u.profil.PV}`);
    for (const e of u.effets ?? []) {
      const def = definition(etat, e.source);
      if (def) lignes.push(`<span class="discret">${def.icone} ${def.nom}</span>`);
    }
    lignes.push('<span class="discret">Double clic : fiche complète</span>');
  }
  lignes.push(...descriptionCase(etat, ui.survol.q, ui.survol.r));
  return lignes.length ? lignes : null;
}

function afficherInfobulle() {
  const bulle = $('infobulle');
  const lignes = ui.souris ? contenuInfobulle(session.etat) : null;
  if (!lignes) {
    bulle.hidden = true;
    return;
  }
  bulle.innerHTML = lignes.map((l) => `<div>${l}</div>`).join('');
  bulle.hidden = false;
  const zone = $('plateau').getBoundingClientRect();
  const x = Math.min(ui.souris.x + 22, zone.width - bulle.offsetWidth - 8);
  const y = Math.min(ui.souris.y + 22, zone.height - bulle.offsetHeight - 8);
  bulle.style.left = `${Math.max(8, x)}px`;
  bulle.style.top = `${Math.max(8, y)}px`;
}

// ---------- Panneaux ----------
/** Le joueur est-il relié ? L'hôte le sait ; un client le lit dans le salon ; en local, toujours. */
function present(id) {
  if (session.role === 'hote') return session.estPresent(id);
  if (session.role === 'client') return session.salon?.joueurs?.find((j) => j.id === id)?.connecte ?? true;
  return true;
}

/**
 * À plusieurs, une pastille par joueur dans le bandeau : qui est prêt pendant le tour des joueurs,
 * qui a fini son onglet à l'après-mission. Un absent compte comme prêt ; sa pastille est pâle.
 */
function afficherPrets(etat) {
  const zone = $('bandeau-prets');
  const sieges = etat.campagne?.sieges ?? [];
  const couleur = (id) => couleurSiege(sieges.find((k) => k.joueur === id)?.numero ?? 1);
  let liste = [];
  if ((etat.mode ?? 'combat') === 'combat' && !etat.issue && etat.attente === 'joueurs' && (etat.joueurs ?? []).length > 1) {
    liste = etat.joueurs.map((j) => ({ nom: j.nom, fait: Boolean(etat.prets?.[j.id]), absent: !present(j.id), couleur: couleur(j.id) }));
  } else if (etat.mode === 'apres' && etat.apres.etape === 'joueurs' && new Set(sieges.map((k) => k.joueur)).size > 1) {
    liste = etat.apres.sieges.map((n) => {
      const id = sieges.find((k) => k.numero === n)?.joueur;
      return { nom: nomDuSiege(etat, n), fait: Boolean(etat.apres.termines[n]), absent: !present(id), couleur: couleurSiege(n) };
    });
  }
  zone.hidden = !liste.length;
  zone.innerHTML = liste.map((k) => {
    const etatTexte = k.absent ? 'absent, compte comme prêt' : k.fait ? 'prêt' : 'pas encore prêt';
    return `<span class="pastille-pret${k.fait ? ' fait' : ''}${k.absent ? ' absent' : ''}" style="--couleur: ${k.couleur}" title="${echapper(k.nom)} : ${etatTexte}">${echapper(k.nom.slice(0, 1).toUpperCase())}</span>`;
  }).join('');
}

function afficherBandeau(etat) {
  if (etat.mode === 'carte') {
    const v = etat.campagne.voyage;
    $('bandeau-camp').textContent = 'Carte du monde';
    $('bandeau-phase').textContent = !v ? 'Choisir une mission' : v.route == null ? 'Choisir la route' : 'En route';
  } else if (etat.mode === 'apres') {
    $('bandeau-camp').textContent = 'Après la mission';
    $('bandeau-phase').textContent = { joueurs: 'Onglets des joueurs', recap: 'Récap', partage: 'Partage des ressources', marche: 'Marché', ville: 'Ville' }[etat.apres.etape];
  } else if (etat.issue) {
    $('bandeau-camp').textContent = 'Combat terminé';
    $('bandeau-phase').textContent = titreIssue(etat.issue);
  } else {
    $('bandeau-camp').textContent = CAMPS[etat.camp];
    $('bandeau-phase').textContent = etat.attente === 'choix'
      ? `Corps à corps : ${etat.choix.capacites?.length ? 'cible et capacité' : 'choisissez la cible'}`
      : NOMS_PHASES[etat.phase];
  }
  $('bandeau-round').textContent = etat.mode === 'carte' ? `Mission ${etat.campagne.numero + (etat.campagne.voyage ? 0 : 1)}` : etat.mode === 'apres' ? `Mission ${etat.apres.numero}` : `Round ${etat.round} sur ${etat.mission.roundsMax ?? etat.regles.combat.roundsMax}`;
  $('bandeau').dataset.camp = etat.issue ? 'fin' : etat.camp;
  afficherPrets(etat);
  $('mission').textContent = etat.mode === 'carte'
    ? (etat.campagne.voyage ? `${etat.campagne.voyage.mission.nom} · en route · mission ${etat.campagne.numero}` : 'Carte du monde')
    : `${etat.mission.nom} · ${etat.mission.lieu}${etat.campagne ? ` · mission ${etat.campagne.numero}` : ''}${etat.mission.regle ? ` · ${etat.mission.regle.icone ?? ''} ${etat.mission.regle.nom}` : ''}${etat.mission.objectifSecondaire ? ` · 🎯 ${etat.mission.objectifSecondaire.nom}${etat.objectif?.atteint ? ' ✓' : ''}` : ''}`;
  // L'objectif principal en tête : il reste visible quand la ligne est coupée.
  if (etat.mode !== 'carte' && etat.but) $('mission').textContent = `${texteBut(etat)} · ${$('mission').textContent}`;
  $('mission').title = [etat.mode !== 'carte' && etat.but ? `Objectif : ${etat.but.texte}` : '', etat.mode !== 'carte' && etat.mission.regle ? `Règle spéciale : ${etat.mission.regle.nom}, ${etat.mission.regle.texte}` : '', etat.mode !== 'carte' && etat.mission.objectifSecondaire ? `Objectif secondaire (facultatif) : ${etat.mission.objectifSecondaire.texte}` : ''].filter(Boolean).join('\n');
  // Hors d'un combat en cours (après-mission, carte du monde), il n'y a pas de phase à passer.
  const aMoi = (etat.mode ?? 'combat') === 'combat' && !etat.issue && etat.attente === 'joueurs' && MOI in etat.prets && !etat.prets[MOI];
  const pret = $('pret');
  pret.disabled = !aMoi;
  // Plus aucune action normale possible : le bouton change de couleur pour inviter à passer.
  const fini = aMoi && !Q.presents(etat, 'joueurs').some((u) => u.joueur === MOI && peutAgir(etat, u));
  pret.classList.toggle('pret-final', fini);
  pret.title = !aMoi ? '' : fini ? 'Plus rien à faire dans cette phase : passer à la suivante' : `Fin de la phase ${NOMS_PHASES[etat.phase].toLowerCase()}`;
  $('repli').disabled = Boolean(etat.issue) || !(etat.joueurs ?? []).some((j) => j.id === MOI);
  // Chez un client, seul l'hôte lance une nouvelle mission.
}


/** Petite rangée des capacités d'un champion dans sa fiche du groupe. */
/** « Joueur 2 · suivant de Bertold », dans la couleur du joueur. */
function appartenance(etat, u) {
  const j = joueursDuGroupe(etat).get(u.id);
  const champion = u.champion ? Q.combattant(etat, u.champion) : null;
  const role = { champion: 'champion', suivant: `suivant de ${champion?.nom ?? '?'}`, invocation: `appelé par ${champion?.nom ?? '?'}` }[u.role] ?? '';
  return `<span class="joueur-de" style="--joueur-couleur: ${j?.couleur}">● ${j?.nom ?? 'Groupe'}</span>${role ? ` · ${role}` : ''}`;
}

function rangeeCapacites(etat, u) {
  return u.capacites.map((c) => {
    const def = definition(etat, c.id);
    const d = K.disponibilite(etat, u, c.id, { moment: false });
    const classe = d.verrouillee ? 'verrou' : d.passive ? 'passive' : d.epuisee ? 'epuisee' : d.recharge ? 'recharge' : d.ok ? 'prete' : 'attente';
    const marque = d.recharge ? `<sub>${d.recharge}</sub>` : '';
    return `<span class="mini-capacite ${classe}" title="${def.nom} : ${etatCapacite(etat, u, c.id)}">${def.icone}${marque}</span>`;
  }).join('');
}

/** Les cinq actions d'un allié : 🦶 mouvement, ⚡ charge, ⚔️ corps à corps, 🏹 tir, ✨ capacité. */
const ACTIONS = [['mouvement', '🦶', 'Mouvement'], ['charge', '⚡', 'Charge'], ['corps', '⚔️', 'Corps à corps (se joue seul en fin de tour)'], ['tir', '🏹', 'Tir'], ['capacite', '✨', 'Capacité']];
const ETATS_ACTION = { maintenant: 'possible maintenant', 'plus-tard': 'possible plus tard dans le tour', fait: 'faite', non: 'pas possible ce tour-ci' };
function rangeeActions(etat, u) {
  const r = K.actionsRestantes(etat, u);
  return `<div class="rangee-actions">${ACTIONS.map(([k, icone, nom]) => `<span class="action-pastille ${r[k]}" title="${nom} : ${ETATS_ACTION[r[k]]}">${icone}</span>`).join('')}</div>`;
}

// Les portraits sont peints une fois par skin, variation et équipement, puis recopiés.
const portraits = new Map();
function dessinerPortrait(canvas, u) {
  if (!canvas || !donnees.skins) return;
  const cle = cleDeFigure(donnees.skins, u);
  let image = portraits.get(cle);
  if (!image) {
    image = document.createElement('canvas');
    image.width = image.height = 96;
    peindrePortrait(image.getContext('2d'), donnees.skins, u, 96);
    portraits.set(cle, image);
  }
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
}

/** Le portrait d'un personnage de la campagne (hors combat : debout, dans le camp des joueurs). */
const portraitDePerso = (canvas, p) => dessinerPortrait(canvas, { ...p, camp: 'joueurs', etat: 'debout' });

/** Barre de vie : points de vie restants sur le maximum, en crans. */
function barreDeVie(u) {
  const max = Math.max(1, u.profil?.PV ?? 1);
  const pv = Math.max(0, Math.min(max, u.pv ?? max));
  const niveau = u.etat === 'hors-de-combat' || pv === 0 ? 'vide' : pv / max <= 0.5 ? 'basse' : 'pleine';
  return `<div class="vie ${niveau}" title="${pv} PV sur ${max}">${Array.from({ length: max }, (_, i) => `<span${i < pv ? ' class="reste"' : ''}></span>`).join('')}</div>`;
}

function fiche(etat, u, etiquette) {
  const li = document.createElement('li');
  li.className = `fiche ${u.camp}${u.role ? ` ${u.role}` : ''}`;
  if (u.camp === 'joueurs') li.style.setProperty('--joueur-couleur', joueursDuGroupe(etat).get(u.id)?.couleur);
  if (!Q.surCarte(u)) li.classList.add('hors');
  if (u.id === ui.selection) li.classList.add('choisie');
  if (u.camp === 'joueurs' && peutAgir(etat, u)) li.classList.add('a-agir');
  const etatTexte = u.fuite ? 'En fuite' : ETATS[u.etat];
  const marques = [];
  if (u.camp === etat.camp && Q.surCarte(u)) {
    if (u.tour.charge) marques.push('a chargé');
    else if (u.tour.desengage) marques.push("s'est désengagé");
    else if (u.tour.couru) marques.push('a couru');
    else if (u.tour.bouge) marques.push('a bougé');
    if (u.tour.tire) marques.push('a tiré');
  }
  const attaques = Q.nombreAttaques(etat, u);
  const profil = CARACTERISTIQUES.map((c) => {
    if (c === 'ATT' && attaques > u.profil.ATT) {
      return `<span class="bonus" title="Deux armes et une main libre : +1 attaque">ATT ${u.profil.ATT}+${attaques - u.profil.ATT}</span>`;
    }
    return `<span${u.bonus === c ? ' class="bonus" title="+1 de recrue"' : ''}>${NOMS_CARAC[c] ?? c} ${u.profil[c]}</span>`;
  }).join(' ');
  const equipement = u.equipement.map((id) => htmlObjet(donnees, id)).join(', ');
  const rang = u.rang && u.rang !== 'troupe' ? `<span class="rang">${RANGS[u.rang]}</span> · ` : '';
  const role = u.camp === 'joueurs' && u.role ? `${appartenance(etat, u)} · ` : '';
  // Fiche compacte : portrait, nom, vie et état ; le détail s'ouvre au survol ou à la sélection.
  li.innerHTML = `
    <div class="fiche-tete"><canvas class="portrait" width="96" height="96" aria-hidden="true"></canvas><div class="identite"><div><span class="pastille ${u.camp}">${etiquette}</span> <strong>${u.nom}</strong>${u.surnom ? ` <span class="discret">${u.surnom}</span>` : ''}</div>${barreDeVie(u)}<div class="discret etat-court"><span class="etat-${u.etat}">${etatTexte}</span>${marques.length ? ` · ${marques.join(', ')}` : ''}</div></div></div>
    ${u.camp === 'joueurs' && u.camp === etat.camp && Q.surCarte(u) && !etat.issue ? rangeeActions(etat, u) : ''}
    <div class="fiche-detail">
      <div class="discret">${role}${rang}${u.metier}</div>
      <div class="profil">${profil}</div>
      ${u.capacites ? `<div class="rangee-capacites">${rangeeCapacites(etat, u)}</div>` : ''}
      <div class="discret">${equipement}</div>
    </div>`;
  dessinerPortrait(li.querySelector('.portrait'), u);
  li.title = 'Double clic : fiche complète';
  li.addEventListener('click', () => {
    if (u.camp !== 'joueurs' || !Q.surCarte(u)) return;
    ui.selection = u.id;
    rafraichir();
  });
  li.addEventListener('dblclick', () => ouvrirFiche(u.id));
  return li;
}

/** Le groupe rangé par champion : le champion, puis ses suivants et son chien. */
function groupeRange(etat) {
  const groupe = Q.duCamp(etat, 'joueurs');
  const champions = groupe.filter((u) => u.role === 'champion');
  if (!champions.length) return groupe;
  const range = champions.flatMap((c) => [c, ...groupe.filter((u) => u.champion === c.id)]);
  return [...range, ...groupe.filter((u) => !range.includes(u))];
}

/** Sur la carte du monde, le groupe vient de la campagne : qui est en route, qui est tombé en route. */
function fichesDuVoyage(etat) {
  const c = etat.campagne;
  const tombes = c.voyage?.tombes ?? [];
  const gens = c.personnages.filter((p) => p.etat === 'actif' && (p.role !== 'suivant' || p.champion)).map((p) => ({ ...p, camp: 'joueurs', etat: tombes.includes(p.id) ? 'hors-de-combat' : 'debout' }));
  const couleurs = joueursDuGroupe({ combattants: gens, joueurs: etat.joueurs });
  const champions = gens.filter((u) => u.role === 'champion');
  const ranges = champions.flatMap((ch) => [ch, ...gens.filter((u) => u.champion === ch.id)]);
  return [...ranges, ...gens.filter((u) => !ranges.includes(u))].map((u) => {
    const j = couleurs.get(u.id);
    const chef = gens.find((k) => k.id === u.champion);
    const li = document.createElement('li');
    li.className = `fiche joueurs ${u.role ?? ''}${u.etat === 'hors-de-combat' ? ' hors' : ''}`;
    li.style.setProperty('--joueur-couleur', j?.couleur);
    li.innerHTML = `
      <div class="fiche-tete"><canvas class="portrait" width="96" height="96" aria-hidden="true"></canvas><div class="identite"><strong>${u.nom}</strong>${u.surnom ? ` <span class="discret">${u.surnom}</span>` : ''}</div></div>
      <div class="discret"><span class="joueur-de" style="--joueur-couleur: ${j?.couleur}">● ${j?.nom ?? 'Groupe'}</span> · ${u.role === 'champion' ? 'champion' : `suivant de ${chef?.nom ?? '?'}`} · ${u.metier} · ${u.etat === 'hors-de-combat' ? 'Blessé en route' : 'En route'}</div>
      <div class="profil">${CARACTERISTIQUES.map((k) => `<span>${NOMS_CARAC[k] ?? k} ${u.profil[k]}</span>`).join(' ')}</div>
      <div class="discret">${u.equipement.map((id) => htmlObjet(donnees, id)).join(', ')}</div>`;
    dessinerPortrait(li.querySelector('.portrait'), u);
    return li;
  });
}

function afficherFiches(etat) {
  if (etat.mode === 'carte') {
    $('groupe').replaceChildren(...fichesDuVoyage(etat));
    const titre = document.querySelector('#groupe')?.previousElementSibling;
    if (titre && titre.tagName === 'H2') titre.textContent = 'Groupe en route';
    $('ennemis').replaceChildren();
    $('titre-ennemis').textContent = 'Ennemis';
    return;
  }
  const noms = etiquettes(etat);
  $('groupe').replaceChildren(...groupeRange(etat).map((u) => fiche(etat, u, noms.get(u.id))));
  const titre = document.querySelector('#groupe')?.previousElementSibling;
  if (titre && titre.tagName === 'H2') {
    const libres = etat.camp === 'joueurs' && !etat.issue ? Q.presents(etat, 'joueurs').filter((u) => Object.values(K.actionsRestantes(etat, u)).includes('maintenant') && peutAgir(etat, u)).length : 0;
    titre.textContent = libres ? `Groupe · ${libres} peu${libres > 1 ? 'vent' : 't'} encore agir` : 'Groupe';
  }
  $('ennemis').replaceChildren(...Q.duCamp(etat, 'ennemis').map((u) => fiche(etat, u, noms.get(u.id))));
  const presents = Q.presents(etat, 'ennemis').length;
  $('titre-ennemis').textContent = `Ennemis · ${presents} sur ${Q.duCamp(etat, 'ennemis').length}${etat.mission.bande ? ` · ${etat.mission.bande.nom}` : ''}`;
}

// ---------- Barre de capacités, à la manière d'un jeu de rôle tactique ----------
const COURT = { joueurs: 'Main', charges: 'Charge', mouvement: 'Mouv.', tir: 'Tir', 'corps-a-corps': 'Corps à corps', passive: 'Passive' };

function afficherBarre(etat) {
  const barre = $('barre-capacites');
  const u = championActif(etat);
  if (etat.issue || (etat.mode ?? 'combat') !== 'combat') {
    barre.hidden = true;
    return;
  }
  if (!u) {
    // La barre garde sa place, pour que la carte ne change pas de taille à chaque clic.
    const s = selectionne(etat);
    const vide = document.createElement('div');
    vide.className = 'barre-vide';
    vide.textContent = s?.camp === 'joueurs' ? `${s.nom} : un suivant n'a pas de capacités. Cliquez sur un champion pour voir les siennes.` : 'Cliquez sur un champion pour voir ses capacités.';
    barre.hidden = false;
    barre.replaceChildren(vide);
    return;
  }
  barre.hidden = false;
  const noms = etiquettes(etat);
  const tete = document.createElement('div');
  tete.className = 'barre-tete';
  tete.style.setProperty('--joueur-couleur', joueursDuGroupe(etat).get(u.id)?.couleur);
  tete.innerHTML = `<span class="pastille joueurs">${noms.get(u.id)}</span><div><strong>${u.nom}</strong><br><span class="discret">${joueursDuGroupe(etat).get(u.id)?.nom} · ${u.metier}${Q.surCarte(u) ? '' : ' · hors de combat'}</span></div>`;
  tete.title = 'Double clic : fiche complète';
  tete.addEventListener('click', () => { if (Q.surCarte(u)) { ui.selection = u.id; rafraichir(); } });
  tete.addEventListener('dblclick', () => ouvrirFiche(u.id));
  const cases = u.capacites.map((c, i) => {
    const def = definition(etat, c.id);
    const d = K.disponibilite(etat, u, c.id);
    const b = document.createElement('button');
    b.type = 'button';
    const enCiblage = ui.capacite?.id === c.id && ui.capacite?.champion === u.id;
    const auCoup = etat.attente === 'choix' && ui.coupCapacite === c.id;
    b.className = ['capacite', d.ok ? 'prete' : '', d.verrouillee ? 'verrou' : '', d.passive ? 'passive' : '', d.epuisee ? 'epuisee' : '', d.recharge ? 'recharge' : '', enCiblage || auCoup ? 'choisie' : ''].filter(Boolean).join(' ');
    b.innerHTML = `<span class="touche">${i + 1}</span><span class="icone">${def.icone}</span><span class="nom">${def.nom}</span><span class="moment">${COURT[def.phase]}</span>${d.recharge ? `<span class="compte">${d.recharge}</span>` : ''}${d.verrouillee ? '<span class="cadenas">🔒</span>' : ''}`;
    b.addEventListener('click', () => choisirCapacite(u, c.id));
    b.addEventListener('mouseenter', () => { ui.bulleBarre = { champion: u.id, id: c.id }; afficherBulleBarre(b); redessiner(); });
    b.addEventListener('mouseleave', () => { ui.bulleBarre = null; $('bulle-capacite').hidden = true; redessiner(); });
    return b;
  });
  barre.replaceChildren(tete, ...cases);
}

/** Bulle d'une capacité survolée dans la barre : moment, limite, effet, et pourquoi elle attend. */
function afficherBulleBarre(bouton) {
  const etat = session.etat;
  const u = Q.combattant(etat, ui.bulleBarre.champion);
  const def = definition(etat, ui.bulleBarre.id);
  const limite = texteLimite(def, u.capacites.find((c) => c.id === def.id)) || 'toujours active';
  const bulle = $('bulle-capacite');
  bulle.innerHTML = `<strong>${def.icone} ${def.nom}</strong> <span class="discret">· ${K.PHASES_CAPACITE[def.phase]} · ${limite}</span><div>${def.description}</div><div class="discret">${etatCapacite(etat, u, def.id)}</div>`;
  bulle.hidden = false;
  const zone = $('centre').getBoundingClientRect();
  const r = bouton.getBoundingClientRect();
  bulle.style.left = `${Math.max(8, Math.min(r.left - zone.left, zone.width - bulle.offsetWidth - 8))}px`;
  bulle.style.top = `${r.top - zone.top - bulle.offsetHeight - 8}px`;
}

/** Clic sur une capacité : la préparer (ciblage), la confirmer, ou la choisir pour le coup en cours. */
function choisirCapacite(u, id) {
  const etat = session.etat;
  const def = definition(etat, id);
  if (etat.attente === 'choix' && etat.choix.id === u.id && def.phase === 'corps-a-corps') {
    if (!(etat.choix.capacites ?? []).includes(id)) return;
    ui.coupCapacite = ui.coupCapacite === id ? null : id;
    rafraichir();
    return;
  }
  if (u.joueur !== MOI) {
    consoleDev.ecrire(`${u.nom} est mené par ${nomDuJoueur(etat, u.joueur)}.`);
    return;
  }
  const d = K.disponibilite(etat, u, id);
  if (!d.ok) {
    consoleDev.ecrire(`${def.nom} : ${d.raison}.`);
    return;
  }
  const cibles = K.cibles(etat, u, id);
  if (ui.capacite?.id === id && ui.capacite.champion === u.id && cibles.type === 'aucune') {
    utiliserCapacite({});
    return;
  }
  ui.capacite = { id, champion: u.id };
  ui.selection = u.id;
  rafraichir();
}

function utiliserCapacite(cible) {
  const c = cache.capacite;
  if (!c) return;
  // Tacticien, Grand-duc : l'allié d'abord, sa nouvelle case ensuite.
  if (K.a(c.def, 'replace') && cible.q == null) {
    ui.capacite = { ...ui.capacite, allie: cible.cible };
    rafraichir();
    return;
  }
  if (c.allie != null) cible = { cible: c.allie, ...cible };
  ui.capacite = null;
  session.envoyer({ type: 'capacite', joueur: MOI, id: c.u.id, capacite: c.def.id, ...cible });
}

function redessiner() {
  vue = construireVue();
  plateau.dessiner(session.etat, vue);
}

function afficherFrise(etat) {
  const bloc = $('frise-bloc');
  if (etat.phase !== 'corps-a-corps' || !ui.ordre.length || etat.issue) {
    bloc.hidden = true;
    return;
  }
  bloc.hidden = false;
  const restants = etat.file.filter((e) => e.type === 'coup').map((e) => e.id);
  const enCours = restants[0];
  $('frise').replaceChildren(...ui.ordre.map((id) => {
    const u = Q.combattant(etat, id);
    const li = document.createElement('li');
    li.className = `${u.camp}${id === enCours ? ' en-cours' : ''}${!restants.includes(id) ? ' fait' : ''}${!Q.surCarte(u) || !Q.actif(u) ? ' tombe' : ''}`;
    if (u.camp === 'joueurs') li.style.setProperty('--joueur-couleur', joueursDuGroupe(etat).get(u.id)?.couleur);
    const raisons = [];
    if (u.tour.charge && u.tour.engage) raisons.push('charge');
    if (u.tour.releve) raisons.push('vient de se relever');
    if (Q.armesMelee(etat, u)[0].codes.dernier) raisons.push('arme lourde');
    const n = Q.nombreAttaques(etat, u);
    if (n > 1) raisons.push(`${n} attaques`);
    li.innerHTML = `<canvas class="portrait mini" width="48" height="48" aria-hidden="true"></canvas><span>${u.nom} · INI ${u.profil.INI}${raisons.length ? ` · ${raisons.join(', ')}` : ''}</span>`;
    dessinerPortrait(li.querySelector('canvas'), u);
    return li;
  }));
}

/** Options de l'attaque montrée dans le panneau, selon la capacité choisie pour ce coup. */
function optionsDuCoup(def) {
  if (!def) return { options: {}, enPlus: 0 };
  if (def.id === 'chatiment') return { options: { forceEnPlus: def.valeur }, enPlus: 0 };
  if (def.id === 'griffe') return { options: { imparable: true }, enPlus: 0 };
  if (def.id === 'coup-de-grace' || def.id === 'sonneur') return { options: { forceEnPlus: def.valeur, bonusToucher: K.nb(def, 'toucher'), uneSeule: true }, enPlus: 0 };
  if (def.id === 'pic-perce-armure' || def.id === 'matraque') return { options: { sansArmure: def.id === 'pic-perce-armure', uneSeule: true }, enPlus: 0 };
  if (def.id === 'machoire') return { options: {}, enPlus: 1 };
  return { options: {}, enPlus: 0 };
}

/** Coups spéciaux qui ne frappent pas : on montre leur effet plutôt que les chances de blesser. */
const SANS_FRAPPE = new Set(['desarmement', 'coup-de-bouclier', 'poivre', 'menottes', 'penitence-partagee']);

function afficherChoix(etat) {
  const panneau = $('choix');
  if (etat.attente !== 'choix' || ui.auto) {
    panneau.hidden = true;
    ui.coupCapacite = null;
    return;
  }
  const u = Q.combattant(etat, etat.choix.id);
  if (etat.choix.joueur !== MOI) {
    // Le coup d'un autre joueur : on montre qui choisit, sans boutons.
    panneau.hidden = false;
    panneau.innerHTML = `<p><strong>${echapper(u.nom)} frappe.</strong> ${echapper(nomDuJoueur(etat, etat.choix.joueur))} choisit sa cible…</p>`;
    ui.coupCapacite = null;
    return;
  }
  const capacites = etat.choix.capacites ?? [];
  if (!capacites.includes(ui.coupCapacite)) ui.coupCapacite = null;
  const def = ui.coupCapacite ? definition(etat, ui.coupCapacite) : null;
  panneau.hidden = false;
  const elements = [];
  const titre = document.createElement('p');
  titre.innerHTML = `<strong>${u.nom} frappe.</strong> ${capacites.length ? 'Coup normal ou capacité, puis la cible :' : 'Choisissez sa cible :'}`;
  elements.push(titre);
  if (capacites.length) {
    const ligne = document.createElement('div');
    ligne.className = 'boutons choix-capacites';
    const normal = document.createElement('button');
    normal.type = 'button';
    normal.className = `secondaire${def ? '' : ' choisi'}`;
    normal.textContent = '⚔️ Coup normal';
    normal.addEventListener('click', () => { ui.coupCapacite = null; rafraichir(); });
    ligne.append(normal);
    for (const id of capacites) {
      const d = definition(etat, id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `secondaire${ui.coupCapacite === id ? ' choisi' : ''}`;
      b.textContent = `${d.icone} ${d.nom}`;
      b.title = d.description;
      b.addEventListener('click', () => { ui.coupCapacite = ui.coupCapacite === id ? null : id; rafraichir(); });
      ligne.append(b);
    }
    elements.push(ligne);
    if (def) {
      const aide = document.createElement('p');
      aide.className = 'discret';
      aide.textContent = def.description;
      elements.push(aide);
    }
  }
  if (def?.cible === 'tous') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cible';
    b.innerHTML = `<strong>${def.icone} ${def.nom}</strong><br>contre chacun : ${etat.choix.cibles.map((id) => Q.combattant(etat, id).nom).join(', ')}`;
    b.addEventListener('click', () => session.envoyer({ type: 'choisir', joueur: MOI, capacite: def.id }));
    elements.push(b);
  } else {
    const permises = def?.cible === 'ennemi-contact' ? new Set(K.cibles(etat, u, def.id).ids) : null;
    const { options, enPlus } = optionsDuCoup(def);
    for (const id of etat.choix.cibles) {
      const cible = Q.combattant(etat, id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cible';
      b.disabled = Boolean(permises && !permises.has(id));
      const lignes = def && SANS_FRAPPE.has(def.id)
        ? [def.id === 'coup-de-bouclier' ? `Repoussé de ${K.nb(def, 'recul', 1)} m, puis à terre sur ${seuil(def.valeur)}` : def.description]
        : lignesCorps(etat, u, cible, u.tour.engage, options, enPlus);
      b.innerHTML = `<strong>${cible.nom}</strong> · ${ETATS[cible.etat]}<br>${lignes.join('<br>')}`;
      b.addEventListener('click', () => envoyerCoup(id));
      elements.push(b);
    }
  }
  panneau.replaceChildren(...elements);
}

function envoyerCoup(cible) {
  const capacite = ui.coupCapacite;
  ui.coupCapacite = null;
  session.envoyer({ type: 'choisir', joueur: MOI, cible, ...(capacite ? { capacite } : {}) });
}

/** La carte du monde, par-dessus la carte de combat. */
function afficherMonde(etat) {
  const ecran = $('monde');
  if (etat.mode !== 'carte') {
    ecran.hidden = true;
    return;
  }
  const haut = ecran.scrollTop;
  ecran.innerHTML = htmlMonde(etat, donnees);
  // « Le groupe choisit à l'oral, l'hôte valide dans le jeu. »
  if (session.role === 'client') {
    for (const b of ecran.querySelectorAll('[data-action*="choisir-mission"]')) {
      b.disabled = true;
      b.title = 'L\'hôte valide le choix de la mission';
    }
  }
  ecran.hidden = false;
  ecran.scrollTop = haut;
}

/** L'objectif principal de la mission et où il en est. */
function texteBut(etat) {
  const b = etat.but;
  const objets = etat.objets ?? [];
  if (b.type === 'caisses') return `📦 caisses rentrées ${objets.filter((k) => k.etat === 'rentre').length}/${objets.length}`;
  if (b.type === 'coffres') return `💰 coffres pillés ${objets.filter((k) => k.etat === 'pille').length}/${objets.length}`;
  if (b.type === 'proie') return '🏹 abattre la bête cerclée de rouge';
  if (b.type === 'tenir') return `🛡️ tenir jusqu'au round ${etat.mission.roundsMax ?? etat.regles.combat.roundsMax}`;
  return '';
}

/** Le bouton de fin de combat : reprendre la route après un combat en route gagné, sinon l'après-mission. */
function boutonFin(etat) {
  const i = etat.issue;
  if (!etat.campagne) return '<button type="button" id="rejouer">Nouvelle mission</button>';
  if (etat.mission.duel || (etat.mission.petit && i.victoire && personneDebout(etat))) return '<button type="button" id="reprendre-trajet">Reprendre la route</button>';
  const texte = !etat.mission.petit ? 'Après la mission : blessures, expérience, butin' : `${i.victoire ? 'Plus personne debout' : 'Combat perdu'} : rentrer en ville (blessures, expérience, butin)`;
  return `<button type="button" id="vers-apres">${texte}</button>`;
}

function afficherFin(etat) {
  const ecran = $('fin');
  if (!etat.issue || etat.mode === 'apres' || etat.mode === 'carte') {
    ecran.hidden = true;
    if (!etat.issue) ui.finVue = null;
    return;
  }
  // Montré une seule fois par combat : le joueur peut le fermer pour relire la carte.
  if (ui.finVue === etat.graine) return;
  ui.finVue = etat.graine;
  const i = etat.issue;
  const groupe = Q.duCamp(etat, 'joueurs').map((u) => {
    const sort = u.etat === 'hors-de-combat' ? 'hors de combat : blessure grave à tirer après la mission' : u.etat === 'enfui' ? 'a quitté le combat, sain et sauf' : `${ETATS[u.etat].toLowerCase()}, sain et sauf`;
    return `<li><strong>${u.nom}</strong> ${u.surnom} (${u.metier}) : ${sort}</li>`;
  }).join('');
  ecran.className = `ecran-fin ${i.victoire ? 'victoire' : 'defaite'}`;
  ecran.innerHTML = `
    <h2>${titreIssue(i)}</h2>
    <p>${resumeIssue(i)}</p>
    ${i.victoire && etat.campagne?.numero === 1 ? '<p>Le camp de l\'avant-poste est fondé.</p>' : ''}
    <p>Pertes : ${i.pertes.joueurs} dans le groupe, ${i.pertes.ennemis} chez l'ennemi.</p>
    <p><strong>${i.ecus} écus</strong> à répartir : ${i.prime} de récompense, ${i.butin} de butin ramassé en route.</p>
    <ul>${groupe}</ul>
    <div class="boutons">
      ${boutonFin(etat)}
      <button type="button" id="fermer-fin" class="secondaire">Revoir la carte et le journal</button>
      ${session.role === 'client' ? '' : '<button type="button" id="exporter-fin" class="secondaire">Exporter la campagne</button>'}
    </div>`;
  ecran.hidden = false;
  $('vers-apres')?.addEventListener('click', () => session.envoyer({ type: 'apres-mission' }));
  $('reprendre-trajet')?.addEventListener('click', () => session.envoyer({ type: 'reprendre-trajet' }));
  $('rejouer')?.addEventListener('click', () => accueil.ouvrir('nouvelle'));
  $('fermer-fin').addEventListener('click', () => { ecran.hidden = true; });
  $('exporter-fin')?.addEventListener('click', exporterCampagne);
}

// ---------- Fiche d'un personnage (double clic) ----------
function ouvrirFiche(id) {
  ui.fiche = id;
  afficherFicheOuverte();
}

function fermerFiche() {
  ui.fiche = null;
  $('fiche-perso').hidden = true;
}

function afficherFicheOuverte() {
  const panneau = $('fiche-perso');
  const u = ui.fiche && Q.combattant(session.etat, ui.fiche);
  if (!u) {
    panneau.hidden = true;
    return;
  }
  panneau.innerHTML = ficheHtml(session.etat, donnees, u, etiquettes(session.etat).get(u.id));
  panneau.hidden = false;
  panneau.querySelector('.fermer-fiche').addEventListener('click', fermerFiche);
  // Le personnage en pied, en tête de sa fiche.
  if (donnees.skins) {
    const figure = document.createElement('canvas');
    figure.className = 'figure-fiche';
    figure.width = TOILE.largeur * 3;
    figure.height = TOILE.hauteur * 3;
    peindreFigure(figure.getContext('2d'), donnees.skins, u, { echelle: 3 });
    const skin = donnees.skins.skins[u.archetype];
    if (skin?.caractere) figure.title = skin.caractere;
    panneau.querySelector('.fermer-fiche').after(figure);
    if (skin?.caractere) {
      const mot = document.createElement('p');
      mot.className = 'discret caractere';
      mot.textContent = skin.caractere;
      figure.after(mot);
    }
  }
}

// ---------- Rafraîchissement ----------
/** La barre des ressources de la ville, en haut à droite : au survol, ce que produisent les bâtiments (+) et ce qu'ont coûté les chantiers en cours (-). */
const RESSOURCES = [['B', 'Bois', '🪵'], ['P', 'Pierre', '🪨'], ['F', 'Fer', '⛓️'], ['V', 'Vivres', '🌾'], ['R', 'Reliques', '✨']];

function afficherRessources(etat) {
  const barre = $('ressources');
  const c = etat.campagne;
  if (!c) {
    barre.hidden = true;
    return;
  }
  // La saison montrée est celle de la mission en cours, ou de la prochaine entre deux missions.
  const numero = etat.mode === 'combat' || c.voyage ? c.numero : c.numero + 1;
  const saison = saisonDe(donnees, numero);
  const production = productionParBatiment(donnees, c, numero);
  const chantiers = chantiersEnCours(donnees, c.ville);
  const brule = boisBrule(donnees, c, numero);
  const cases = RESSOURCES.map(([k, nom, icone]) => {
    const plus = production.filter((b) => b.production[k]).map((b) => `+${b.production[k]} ${b.nom}${b.niveau === 2 ? ' (niveau 2)' : ''}`);
    const moins = chantiers.filter((b) => b.cout[k]).map((b) => `-${b.cout[k]} chantier ${b.nom}${b.niveau === 2 ? ' (niveau 2)' : ''}, déjà payé`);
    if (k === 'B' && brule) moins.push(`-${brule} brûlés pour se chauffer (${saison.nom.toLowerCase()})`);
    const total = plus.reduce((t, l) => t + Number(l.split(' ')[0]), 0);
    const lignes = [`${nom} : ${c.stock[k] ?? 0}`, k === 'V' ? 'Les vivres servent à recruter.' : '', plus.length ? `À chaque retour de mission : +${total}` : 'Aucun bâtiment n\'en produit.', ...plus, ...moins].filter(Boolean);
    return `<span class="ressource" title="${lignes.join('\n')}">${icone} <strong>${c.stock[k] ?? 0}</strong>${total ? ` <span class="gain">+${total}</span>` : ''}</span>`;
  }).join('');
  const effets = effetsDeSaison(c, saison).map((e) => e.texte).filter(Boolean);
  const bulle = [`${saison.nom} : ${saison.def.bonus} ; malus : ${saison.def.malus}`, ...effets, `Une saison dure ${saison.parSaison} missions.`].join('\n');
  barre.innerHTML = `${cases}<span class="saison" title="${echapper(bulle)}">${saison.icone} ${echapper(titreSaison(saison))} · mission ${saison.rang} sur ${saison.parSaison}</span>`;
  barre.hidden = false;
}

function rafraichir() {
  const etat = session.etat;
  // Ambiance sonore et musique selon l'écran (accueil, combat, ville, carte du monde) : voir data/sons.json.
  sons.pourEcran(accueil?.ouvert ? 'accueil' : etat.mode ?? 'combat');
  afficherRessources(etat);
  recalculer();
  ui.analyse = analyseSurvol(etat);
  vue = construireVue();
  afficherBandeau(etat);
  afficherFiches(etat);
  afficherBarre(etat);
  afficherFrise(etat);
  afficherChoix(etat);
  afficherFin(etat);
  afficherApres(etat);
  afficherMonde(etat);
  if (ui.fiche) afficherFicheOuverte();
  afficherInfobulle();
  // Le décor du combat suit la saison de la campagne et la règle spéciale de la mission
  // (?saison= et ?meteo= dans l'adresse les forcent, pour voir un décor).
  plateau.ambiance = {
    saison: parametres.get('saison') ?? (etat.campagne ? saisonDe(donnees, etat.campagne.numero).id : null),
    regle: parametres.get('meteo') ?? etat.mission?.regle?.id ?? null,
  };
  plateau.dessiner(etat, vue);
}

/** L'écran d'après-mission, par-dessus la carte. L'onglet ouvert est un choix d'affichage, pas d'état. */
let ongletApres = null;
let quartierVille = null;
function afficherApres(etat) {
  const ecran = $('apres');
  if (etat.mode !== 'apres') {
    ecran.hidden = true;
    return;
  }
  const haut = ecran.scrollTop;
  // En ligne, chacun n'ouvre que les onglets de ses sièges.
  const sieges = etat.campagne?.sieges ?? [];
  const moi = enLigne() ? sieges.filter((k) => k.joueur === MOI).map((k) => k.numero) : null;
  ecran.innerHTML = htmlApres(etat, donnees, { onglet: ongletApres, quartier: quartierVille, moi });
  // Les portraits de l'inventaire.
  for (const canvas of ecran.querySelectorAll('canvas[data-portrait-perso]')) {
    const p = etat.campagne.personnages.find((k) => k.id === canvas.dataset.portraitPerso);
    if (p) portraitDePerso(canvas, p);
  }
  ecran.hidden = false;
  ecran.scrollTop = haut;
}

$('apres').addEventListener('click', (evenement) => {
  const onglet = evenement.target.closest('[data-onglet]');
  if (onglet) {
    ongletApres = Number(onglet.dataset.onglet);
    afficherApres(session.etat);
    return;
  }
  const quartier = evenement.target.closest('[data-quartier]');
  if (quartier) {
    quartierVille = quartier.dataset.quartier === quartierVille ? null : quartier.dataset.quartier;
    afficherApres(session.etat);
    // La vue de la ville est haute : le panneau du quartier ouvert vient à l'écran.
    $('apres').querySelector('section.ville + section')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  const achat = evenement.target.closest('[data-achat]');
  if (achat) {
    if (achat.disabled) return;
    const pour = $('apres').querySelector('select[data-pour="marche"]');
    session.envoyer({ ...JSON.parse(achat.dataset.achat), perso: pour?.value, joueur: MOI });
    return;
  }
  const bouton = evenement.target.closest('[data-action]');
  if (!bouton || bouton.disabled) return;
  const a = JSON.parse(bouton.dataset.action);
  // Un bouton lié à une liste (Guilde) : la valeur choisie part avec l'action.
  if (bouton.dataset.avec) a[bouton.dataset.cle] = document.getElementById(bouton.dataset.avec)?.value ?? null;
  if (bouton.dataset.avec2) a[bouton.dataset.cle2] = document.getElementById(bouton.dataset.avec2)?.value ?? null;
  if (a.type === 'terminer') ongletApres = null; // on passe au joueur suivant
  session.envoyer({ ...a, joueur: MOI });
});
// Au clavier, Entrée ou Espace sur un quartier de la ville l'ouvre comme un clic.
$('apres').addEventListener('keydown', (evenement) => {
  if ((evenement.key === 'Enter' || evenement.key === ' ') && evenement.target.matches?.('[data-quartier]')) {
    evenement.preventDefault();
    evenement.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
});

// L'inventaire (marché et ville) : clic ou glisser-déposer, le moteur valide (src/core/inventaire.js).
brancherInventaire($('apres'), { envoyer: (a) => session.envoyer({ ...a, joueur: MOI }), redessiner: () => afficherApres(session.etat) });

// Les dés de l'après-mission : un clic les lance, l'écran se redessine quand ils tombent.
brancherDes($('apres'), () => afficherApres(session.etat), { son: () => sons.jouer('des') });

$('monde').addEventListener('click', (evenement) => {
  const bouton = evenement.target.closest('[data-action]');
  if (bouton && !bouton.disabled) session.envoyer({ ...JSON.parse(bouton.dataset.action), joueur: MOI });
});

// Le plateau se recalcule dès que sa place change (barre des capacités, barre du stock, panneaux,
// nouvelle mission), pas seulement quand la fenêtre change de taille : sinon la souris vise à côté.
new ResizeObserver(() => {
  plateau.ajuster(session.etat.carte);
  rafraichir();
}).observe($('plateau'));
$('apres').addEventListener('change', (evenement) => {
  const choix = evenement.target.closest('select[data-modele]');
  if (choix) session.envoyer({ ...JSON.parse(choix.dataset.modele), [choix.dataset.champ]: choix.value || null, joueur: MOI });
});

/** Déroulement automatique : tour ennemi et coups, au rythme des animations ; en jeu automatique, l'après-mission aussi. */
function planifier(duree) {
  annulerMinuterie?.();
  annulerMinuterie = null;
  // Chez un client, c'est l'hôte qui fait avancer la partie. Seul, l'accueil ouvert met la partie en pause.
  if (session.peutAvancer === false || (accueil?.ouvert && !enLigne())) return;
  const etat = session.etat;
  // La minuterie tourne dans un Web Worker : le tour ennemi ne se traîne pas si l'onglet de l'hôte est caché.
  if (etat.issue) {
    const action = ui.auto ? actionParDefaut(etat) : null;
    if (action) annulerMinuterie = plusTard(() => session.envoyer(action), Math.max(duree, 150) + 700);
    return;
  }
  const attente = Math.max(duree, 150) + 150;
  if (etat.attente === 'auto') annulerMinuterie = plusTard(() => session.envoyer({ type: 'avancer' }), attente);
  else if (ui.auto && (etat.attente === 'joueurs' || etat.attente === 'choix')) annulerMinuterie = plusTard(jouerPourLeGroupe, attente + 250);
}

function jouerPourLeGroupe() {
  const etat = session.etat;
  if (etat.attente === 'choix') {
    const u = Q.combattant(etat, etat.choix.id);
    const evenements = session.envoyer({ type: 'choisir', joueur: etat.choix.joueur, ...deciderCoup(etat, u, etat.choix) });
    if (evenements[0]?.type === 'refus') session.envoyer({ type: 'choisir', joueur: etat.choix.joueur, cible: etat.choix.cibles[0] });
  } else if (etat.attente === 'joueurs') {
    const action = prochaineActionDuGroupe(etat);
    if (action.type !== 'pret') ui.selection = action.id;
    const evenements = session.envoyer(action);
    if (evenements[0]?.type === 'refus') session.envoyer({ type: 'pret', joueur: action.joueur ?? MOI });
  }
}

function surMiseAJour(etat, evenements) {
  if (session.joueur) MOI = session.joueur;
  // Un client ne sauvegarde pas : la partie est chez l'hôte (et la sienne, en local, reste intacte).
  if (session.role !== 'client') sauvegardes.ecrire(etat);
  const nouvelle = evenements.some((e) => ['nouvelle-partie', 'chargement', 'nouvelle-mission', 'resync'].includes(e.type));
  if (nouvelle) {
    plateau.animations = [];
    ui.selection = null;
    ui.capacite = null;
    ui.coupCapacite = null;
    ui.ordre = [];
    ui.finVue = null;
    fermerFiche();
    if (!evenements.some((e) => e.type === 'nouvelle-mission' || e.type === 'resync')) journal.vider();
    quartierVille = null;
    $('fin').hidden = true;
    plateau.ajuster(etat.carte);
  }
  for (const e of evenements) if (e.type === 'ordre') ui.ordre = e.ids;
  journal.ajouter(evenements, etat);
  if (!nouvelle) sons.pourEvenements(evenements);
  for (const e of evenements) {
    if (e.type === 'refus') consoleDev.ecrire(`Refusé : ${e.raison}`, 'erreur');
    if (e.type === 'jet') consoleDev.ecrire(`${e.expression} = ${e.total} (${e.des.join(', ')})`);
  }
  const duree = nouvelle ? 0 : plateau.animer(evenements, etat, precedent);
  precedent = etat;
  ajusterSelection(etat);
  rafraichir();
  planifier(duree);
  if (enLigne()) ecranSalon.afficher();
}
let desabonner = session.ecouter(surMiseAJour);

/** Une case signalée : un anneau à la couleur du joueur sur le plateau, avec son nom. */
function surSignal({ joueur, q, r }) {
  const etat = session.etat;
  if (!etat?.carte || (etat.mode ?? 'combat') !== 'combat') return;
  const siege = etat.campagne?.sieges?.find((k) => k.joueur === joueur)?.numero ?? 1;
  plateau.signaler(q, r, couleurSiege(siege), nomDuJoueur(etat, joueur));
  sons.jouer('signal');
}
let desabonnerSignaux = session.ecouterSignaux?.(surSignal) ?? (() => {});

// ---------- Commandes à la souris ----------
function caseSouris(evenement) {
  const zone = $('plateau').getBoundingClientRect();
  ui.souris = { x: evenement.clientX - zone.left, y: evenement.clientY - zone.top };
  return plateau.caseSous(ui.souris.x, ui.souris.y, session.etat.carte);
}

/** Un clic qui agit sur un ennemi attend un instant : un double clic ouvre la fiche à la place. */
function differer(action) {
  clearTimeout(clicDiffere);
  clicDiffere = setTimeout(() => {
    clicDiffere = null;
    action();
  }, DELAI_DOUBLE_CLIC);
}

/** Clic sur la carte pendant le ciblage d'une capacité. Rend vrai si le clic est consommé. */
function cliquerEnCiblage(c, u) {
  const k = cache.capacite;
  if (!k) return false;
  if (k.cibles.type === 'unites' && u && k.unites.has(u.id)) differer(() => utiliserCapacite({ cible: u.id }));
  else if (k.cibles.type === 'cases' && k.cases.has(cle(c.q, c.r))) utiliserCapacite({ q: c.q, r: c.r });
  else if (k.cibles.type === 'aucune' && u?.id === k.u.id) utiliserCapacite({});
  else {
    ui.capacite = null;
    rafraichir();
  }
  return true;
}

$('plateau').addEventListener('click', (evenement) => {
  if (evenement.detail > 1) return; // second clic d'un double clic
  if (ui.clicAvale && performance.now() - ui.clicAvale < 250) return; // fin d'un tour de caméra
  const c = caseSouris(evenement);
  // Alt + clic : signaler la case aux autres joueurs.
  if (evenement.altKey) {
    if (c) session.signaler?.(c.q, c.r);
    return;
  }
  const etat = session.etat;
  if (!c || etat.issue) return;
  const u = combattantSur(etat, c);
  if (etat.attente === 'choix') {
    if (u && etat.choix.joueur === MOI && etat.choix.cibles.includes(u.id)) differer(() => envoyerCoup(u.id));
    return;
  }
  if (cliquerEnCiblage(c, u)) return;
  if (etat.attente !== 'joueurs') return;
  const choisi = selectionne(etat);
  if (u?.camp === 'joueurs') {
    ui.selection = u.id;
    rafraichir();
    return;
  }
  if (u && choisi) {
    if (etat.phase === 'charges') differer(() => session.envoyer({ type: 'charger', joueur: MOI, id: choisi.id, cible: u.id }));
    else if (etat.phase === 'tir') differer(() => session.envoyer({ type: 'tirer', joueur: MOI, id: choisi.id, cible: u.id }));
    return;
  }
  if (choisi && cache.portee.has(cle(c.q, c.r))) {
    session.envoyer({ type: 'deplacer', joueur: MOI, id: choisi.id, q: c.q, r: c.r });
    return;
  }
  ui.selection = null;
  rafraichir();
});

$('plateau').addEventListener('dblclick', (evenement) => {
  clearTimeout(clicDiffere);
  clicDiffere = null;
  const c = caseSouris(evenement);
  const u = c && combattantSur(session.etat, c);
  if (u) ouvrirFiche(u.id);
});

$('plateau').addEventListener('mousemove', (evenement) => {
  const c = caseSouris(evenement);
  const avant = ui.survol ? cle(ui.survol.q, ui.survol.r) : null;
  if ((c ? cle(c.q, c.r) : null) !== avant) {
    ui.survol = c;
    ui.analyse = analyseSurvol(session.etat);
    vue = construireVue();
    plateau.dessiner(session.etat, vue);
  }
  afficherInfobulle();
});

$('plateau').addEventListener('mouseleave', () => {
  ui.survol = null;
  ui.souris = null;
  ui.analyse = null;
  vue = construireVue();
  plateau.dessiner(session.etat, vue);
  afficherInfobulle();
});

function annulerChoix() {
  if (ui.capacite) ui.capacite = null;
  else ui.selection = null;
  rafraichir();
}

$('plateau').addEventListener('contextmenu', (evenement) => {
  evenement.preventDefault();
  if (ui.clicAvale && performance.now() - ui.clicAvale < 250) return; // fin d'un glissement de la carte
  // En 3D, le bouton droit sert aussi à glisser la carte : selon le système, ce menu arrive dès
  // l'appui. On attend alors le relâchement pour savoir si c'était un simple clic.
  if (plateau.trois && gesteDeCamera) {
    gesteDeCamera.annule = true;
    return;
  }
  annulerChoix();
});

// ---------- Boutons ----------
$('pret').addEventListener('click', () => session.envoyer({ type: 'pret', joueur: MOI }));

$('repli').addEventListener('click', () => {
  const bouton = $('repli');
  if (!ui.repliArme) {
    bouton.textContent = 'Confirmer le repli';
    bouton.classList.add('danger');
    ui.repliArme = setTimeout(() => {
      ui.repliArme = null;
      bouton.textContent = 'Se replier';
      bouton.classList.remove('danger');
    }, 4000);
    return;
  }
  clearTimeout(ui.repliArme);
  ui.repliArme = null;
  bouton.textContent = 'Se replier';
  bouton.classList.remove('danger');
  session.envoyer({ type: 'se-replier', joueur: MOI });
});

$('bouton-menu').addEventListener('click', () => {
  ecranSalon.basculer(false);
  accueil.ouvrir();
});

$('bouton-console').addEventListener('click', () => consoleDev.basculer());

// Un clic hors de la fiche la ferme.
$('fiche-perso').addEventListener('click', (e) => e.stopPropagation());
document.addEventListener('click', (e) => {
  if (ui.fiche && !e.target.closest('#fiche-perso') && e.detail === 1 && !e.target.closest('.fiche')) fermerFiche();
});

document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === 'Backquote' || e.code === 'IntlBackslash' || e.key === '²') {
    e.preventDefault();
    consoleDev.basculer();
  } else if (accueil.ouvert) {
    // L'accueil couvre la partie : ses touches ne vont pas au plateau.
    if (e.key === 'Escape') accueil.retour();
  } else if (e.key === 'Escape') {
    if (ui.fiche) {
      fermerFiche();
      return;
    }
    if (ui.capacite) ui.capacite = null;
    else ui.selection = null;
    ecranSalon.basculer(false);
    rafraichir();
  } else if ((e.key === 's' || e.key === 'S') && !e.ctrlKey && !e.metaKey && ui.souris) {
    // S : signaler la case sous la souris.
    const c = plateau.caseSous(ui.souris.x, ui.souris.y, session.etat.carte);
    if (c) session.signaler?.(c.q, c.r);
  } else if (/^[1-6]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    // Touches 1 à 6 : les capacités du champion affiché dans la barre.
    const u = championActif(session.etat);
    const c = u?.capacites?.[Number(e.key) - 1];
    if (c) choisirCapacite(u, c.id);
  }
});

window.addEventListener('resize', () => {
  plateau.ajuster(session.etat.carte);
  rafraichir();
});

afficherBoutonVue();
function basculerVue() {
  plateau.vue = plateau.vue === 'dessus' ? '3d' : 'dessus';
  try { localStorage.setItem(CLE_VUE, plateau.vue); } catch { /* stockage indisponible */ }
  afficherBoutonVue();
  plateau.ajuster(session.etat.carte);
  rafraichir();
}
$('bouton-vue').addEventListener('click', basculerVue);

// Les polices arrivent après le premier dessin : le plateau se retrace quand elles sont là.
document.fonts?.ready.then(() => {
  const source = plateau.source?.();
  if (source) plateau.dessiner(source.etat, source.vue);
});

// La scène 3D : three.js se charge à part ; le combat se joue en 2D en attendant, ou s'il manque.
etapeDeChargement('Préparation de la scène');
chargerThree().then((three) => {
  plateau.scene = new Scene3D(three, $('scene3d'), donnees.apparence, donnees.skins, { capture: parametres.has('capture') });
  afficherBoutonVue();
  plateau.ajuster(session.etat.carte);
  rafraichir();
}).catch(() => { /* pas de WebGL : la vue de biais en 2D reste en place */ })
  .then(() => Promise.race([document.fonts?.ready, new Promise((fin) => setTimeout(fin, 1500))]))
  .then(finirChargement);

// Caméra de la scène : la molette approche vers le point visé, glisser déplace la carte, Maj +
// glisser (ou Q et E) fait tourner, les flèches déplacent, la touche 0 revient près du groupe.
$('plateau').addEventListener('wheel', (evenement) => {
  if (!plateau.trois) return;
  evenement.preventDefault();
  const rect = $('plateau').getBoundingClientRect();
  plateau.scene.zoomer(evenement.deltaY < 0 ? 1.12 : 1 / 1.12, evenement.clientX - rect.left, evenement.clientY - rect.top);
}, { passive: false });
let gesteDeCamera = null;
$('plateau').addEventListener('pointerdown', (evenement) => {
  if (!plateau.trois) return;
  // Glisser : déplacer la carte ; avec Maj : tourner autour. Un simple clic reste un ordre.
  if (evenement.button === 1) evenement.preventDefault();
  gesteDeCamera = { genre: evenement.shiftKey ? 'tour' : 'glisse', x: evenement.clientX, y: evenement.clientY, bouge: 0 };
  $('plateau').setPointerCapture(evenement.pointerId);
});
$('plateau').addEventListener('pointermove', (evenement) => {
  if (!gesteDeCamera) return;
  const dx = evenement.clientX - gesteDeCamera.x;
  const dy = evenement.clientY - gesteDeCamera.y;
  if (gesteDeCamera.bouge < 6 && Math.abs(dx) + Math.abs(dy) < 6) return;
  gesteDeCamera.bouge += Math.abs(dx) + Math.abs(dy);
  if (gesteDeCamera.genre === 'tour') plateau.scene.tourner(-dx * 0.006);
  else plateau.scene.glisser(dx, dy);
  gesteDeCamera.x = evenement.clientX;
  gesteDeCamera.y = evenement.clientY;
});
$('plateau').addEventListener('pointerup', () => {
  // Le clic qui termine un geste de caméra ne compte pas comme un ordre.
  if (gesteDeCamera && gesteDeCamera.bouge >= 6) ui.clicAvale = performance.now();
  else if (gesteDeCamera?.annule) annulerChoix(); // un simple clic droit, sans glisser
  gesteDeCamera = null;
});
document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || !plateau.trois) return;
  const pas = 60;
  if (e.key === '0') plateau.scene.recentrer();
  else if (e.key === 'q' || e.key === 'Q') plateau.scene.tourner(-Math.PI / 6);
  else if (e.key === 'e' || e.key === 'E') plateau.scene.tourner(Math.PI / 6);
  else if (e.key === 'ArrowLeft') plateau.scene.glisser(pas, 0);
  else if (e.key === 'ArrowRight') plateau.scene.glisser(-pas, 0);
  else if (e.key === 'ArrowUp') plateau.scene.glisser(0, pas);
  else if (e.key === 'ArrowDown') plateau.scene.glisser(0, -pas);
  else return;
  e.preventDefault();
});

// ---------- Jouer à plusieurs (étape 7) ----------
const lireStockage = (stockage, cle) => { try { return stockage.getItem(cle); } catch { return null; } };
const ecrireStockage = (stockage, cle, valeur) => { try { stockage.setItem(cle, valeur); } catch { /* stockage indisponible */ } };
const cleJeton = (code) => `garnison-jeton-${code}`;
const lienDuSalon = (code) => `${location.origin}${adresse(code)}`;
let desabonnerReseau = [];

/** Remplace la session de la page (locale, hôte ou client) sans rien changer d'autre à l'interface. */
function brancher(nouvelle, raison = 'resync') {
  desabonner();
  desabonnerSignaux();
  for (const f of desabonnerReseau) f();
  desabonnerReseau = [];
  session = nouvelle;
  MOI = nouvelle.joueur ?? 'j1';
  consoleDev.session = nouvelle;
  ui.auto = false;
  desabonner = session.ecouter(surMiseAJour);
  desabonnerSignaux = session.ecouterSignaux?.(surSignal) ?? (() => {});
  connectes = null;
  if (session.ecouterSalon) desabonnerReseau.push(session.ecouterSalon((infos) => { ecranSalon.afficher(); afficherPrets(session.etat); sonDArrivee(infos); }));
  if (session.ecouterStatut) desabonnerReseau.push(session.ecouterStatut(() => ecranSalon.afficher()));
  precedent = session.etat;
  surMiseAJour(session.etat, [{ type: raison }]);
  ecranSalon.afficher(true);
}

/** Héberge la partie en cours : elle devient celle du salon. */
async function creerSalon(pseudo, reprise = null) {
  ecrireStockage(localStorage, CLE_PSEUDO, pseudo);
  const hote = new SessionHote(session.etat, donnees, { transport, version: VERSION, reprise, sauverSalon: ecrireSalonSauve });
  await hote.ouvrir({ code: reprise?.code ?? null, pseudo });
  brancher(hote);
  history.replaceState(null, '', adresse());
}

/** Rejoint le salon d'un ami. La partie locale reste sauvegardée, intacte, pour plus tard. */
async function rejoindreSalon(code, pseudo) {
  ecrireStockage(localStorage, CLE_PSEUDO, pseudo);
  if (session.role === 'hote') session.fermer();
  const client = new SessionClient({
    transport, code, pseudo, jeton: lireStockage(sessionStorage, cleJeton(code)), version: VERSION, donnees,
  });
  try {
    await client.connecter();
  } catch (erreur) {
    client.quitter();
    throw erreur;
  }
  // Le jeton reste dans cet onglet : un rechargement retrouve la même place.
  ecrireStockage(sessionStorage, cleJeton(code), client.jeton);
  history.replaceState(null, '', adresse(code));
  brancher(client, 'chargement');
}

/** Ferme le salon (hôte) ou le quitte (client) : retour à une partie locale. */
function quitterSalon() {
  if (session.role === 'hote') {
    session.fermer();
    brancher(new SessionLocale(aMoiSeul(session.etat), donnees));
  } else if (session.role === 'client') {
    session.quitter();
    try { sessionStorage.removeItem(cleJeton(session.code)); } catch { /* rien */ }
    history.replaceState(null, '', adresse());
    brancher(new SessionLocale(aMoiSeul(sauvegardes.lire() ?? nouvellePartie()), donnees), 'chargement');
  }
}

/** La campagne en fichier texte, à garder ou à donner au prochain hôte. */
function exporterCampagne() {
  telecharger(fichierTexte(session.etat), `garnison-${new Date().toISOString().slice(0, 10)}.txt`);
}

/** Une campagne remplace la partie en cours (et s'enregistre dans l'emplacement en cours). */
function remplacerCampagne(etat) {
  if (session.role === 'client') throw new Error('Seul l\'hôte charge une campagne.');
  session.remplacer(session.role === 'hote' ? etat : aMoiSeul(etat), 'chargement');
}

const importerCampagne = (texte) => remplacerCampagne(lireFichier(texte));

const ecranSalon = new EcranSalon({ panneau: $('salon'), bouton: $('bouton-salon') }, {
  session: () => session,
  creer: (pseudo) => creerSalon(pseudo),
  rejoindre: (code, pseudo) => rejoindreSalon(code, pseudo),
  quitter: quitterSalon,
  exporter: exporterCampagne,
  importer: importerCampagne,
  lienDuSalon,
  pseudo: () => lireStockage(localStorage, CLE_PSEUDO) ?? '',
  codePropose: () => codeDeLAdresse,
  siegesMax: () => donnees.economie.garnison.siegesMax ?? 6,
});

accueil = new EcranAccueil($('accueil'), {
  session: () => session,
  sauvegardes,
  donnees,
  archetypes: ARCHETYPES,
  lancer: (options) => session.remplacer(nouvellePartie(options), 'nouvelle-partie'),
  remplacer: remplacerCampagne,
  creer: (pseudo) => creerSalon(pseudo),
  rejoindre: (code, pseudo) => rejoindreSalon(code, pseudo),
  ouvrirSalon: () => ecranSalon.basculer(true),
  quitterSalon,
  pseudo: () => lireStockage(localStorage, CLE_PSEUDO) ?? '',
  reglages: () => ({ son: !sons.coupe, vue: plateau.vue }),
  basculerSon: () => { sons.basculer(); afficherBoutonSon(); },
  basculerVue,
  dessinerPortrait: portraitDePerso,
  // L'accueil ouvert : musique d'accueil, et la partie seule attend qu'on revienne.
  surBascule: () => { sons.pourEcran(accueil.ouvert ? 'accueil' : session.etat.mode ?? 'combat'); planifier(0); },
});

// ---------- Lancement ----------
plateau.ajuster(session.etat.carte);
ajusterSelection(session.etat);
rafraichir();
journal.ajouter([{ type: 'chargement' }], session.etat);
consoleDev.ecrire('Console de développement. Tape « aide ».');
// L'accueil s'ouvre au lancement, sauf pour un lien d'essai (?graine=, ?champions=, ?capture=, ?accueil=non),
// le lien d'un salon, ou un hôte qui recharge sa page.
if (!['graine', 'champions', 'personnages', 'salon', 'capture'].some((p) => parametres.has(p)) && parametres.get('accueil') !== 'non' && !salonSauve) accueil.ouvrir();
planifier(0);
ecranSalon.afficher();

// Le lien d'un ami (?salon=CODE) : on rejoint tout de suite si le pseudo est connu, sinon le panneau s'ouvre.
// Un hôte qui recharge sa page rouvre son salon sous le même code ; ses amis reviennent seuls.
if (codeDeLAdresse) {
  const pseudo = lireStockage(localStorage, CLE_PSEUDO);
  if (pseudo) {
    ecranSalon.occupe = `Connexion au salon ${codeDeLAdresse}…`;
    ecranSalon.basculer(true);
    rejoindreSalon(codeDeLAdresse, pseudo)
      .catch((erreur) => { ecranSalon.erreur = erreur.message; })
      .finally(() => { ecranSalon.occupe = null; ecranSalon.afficher(true); });
  } else {
    ecranSalon.basculer(true);
  }
} else if (salonSauve) {
  creerSalon(salonSauve.hote ?? 'Hôte', salonSauve).catch((erreur) => {
    ecrireSalonSauve(null);
    consoleDev.ecrire(`Salon ${salonSauve.code} non rouvert : ${erreur.message}`, 'erreur');
    session.remplacer(aMoiSeul(session.etat), 'resync');
  });
}

// Accès pour les tests de bout en bout et le débogage.
window.garnison = {
  get session() { return session; }, donnees, nouvellePartie, plateau, joueurPeutAgir, ui, brancher, creerSalon, rejoindreSalon, quitterSalon,
  accueil, sauvegardes,
};
