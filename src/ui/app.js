// Point d'entrée de la page : charge les données, relie la session, le plateau, les panneaux,
// le journal de combat, la fiche des personnages et la console. Aucune règle ici : tout passe
// par la session et les lectures de requetes.js.

import { chargerDonnees } from '../core/donnees.js';
import { creerPartie, exporter, importer } from '../core/etat.js';
import { joueurPeutAgir } from '../core/combat.js';
import * as Q from '../core/requetes.js';
import { cle } from '../core/hex.js';
import { prochaineActionDuGroupe } from '../core/autojeu.js';
import { choisirCibleMelee } from '../core/ia.js';
import { SessionLocale } from '../net/session-locale.js';
import { Plateau, etiquettes } from '../render/plateau.js';
import { ConsoleDeDeveloppement } from './console.js';
import { Journal } from './journal.js';
import { ficheHtml } from './fiche.js';
import { ETATS, CAMPS, NOMS_PHASES, pct, seuil, armure, titreIssue, resumeIssue, descriptionCase } from './textes.js';

const CLE_SAUVEGARDE = 'garnison-combat';
const MOI = 'j1'; // en local, un seul joueur mène tout le groupe ; le réseau arrive à l'étape 7
const DELAI_DOUBLE_CLIC = 260;
const $ = (id) => document.getElementById(id);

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
  throw erreur;
}

// ---------- Sauvegarde automatique dans le navigateur ----------
function chargerSauvegarde() {
  try {
    const texte = localStorage.getItem(CLE_SAUVEGARDE);
    return texte ? importer(texte) : null;
  } catch {
    return null;
  }
}

function sauvegarder(etat) {
  try {
    localStorage.setItem(CLE_SAUVEGARDE, exporter(etat));
  } catch {
    // Navigation privée ou stockage plein : la partie continue sans sauvegarde.
  }
}

function nouvellePartie({ graine, personnages } = {}) {
  return creerPartie(donnees, { graine: graine || `partie-${Date.now().toString(36)}`, personnages: personnages || 4 });
}

// ---------- Démarrage ----------
const parametres = new URLSearchParams(location.search);
const etatInitial = (!parametres.has('graine') && chargerSauvegarde())
  || nouvellePartie({ graine: parametres.get('graine'), personnages: Number(parametres.get('personnages')) });

const session = new SessionLocale(etatInitial);
const plateau = new Plateau($('plateau'));
const journal = new Journal($('journal'));
const ui = { selection: null, survol: null, souris: null, auto: false, ordre: [], repliArme: null, fiche: null, finVue: null, analyse: null };
let precedent = etatInitial;
let cache = { portee: new Map(), ciblesOk: new Set(), ciblesTir: new Set() };
let minuterie = null;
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

/** Ce personnage a-t-il une action normale à faire dans la phase ? Se désengager ne compte pas. */
function peutAgir(etat, u) {
  if (!u || u.camp !== 'joueurs' || etat.attente !== 'joueurs' || etat.prets[u.joueur]) return false;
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

function recalculer() {
  const etat = session.etat;
  const u = selectionne(etat);
  cache = { portee: new Map(), ciblesOk: new Set(), ciblesTir: new Set() };
  if (!u || u.camp !== 'joueurs' || etat.attente !== 'joueurs') return;
  if (etat.phase === 'charges') for (const o of Q.ciblesCharge(etat, u)) cache.ciblesOk.add(o.cible);
  else if (etat.phase === 'mouvement') cache.portee = Q.casesDeplacement(etat, u);
  else if (etat.phase === 'tir') for (const t of Q.ciblesTir(etat, u)) cache.ciblesTir.add(t.cible);
}

/** Ce que montre une flèche de charge ou de tir vers l'ennemi survolé. */
function analyseSurvol(etat) {
  const u = selectionne(etat);
  const cible = ui.survol && combattantSur(etat, ui.survol);
  if (!u || !cible || cible.camp === u.camp || etat.attente !== 'joueurs') return null;
  if (etat.phase === 'charges') return { type: 'charge', u, cible, a: Q.analyseCharge(etat, u, cible) };
  if (etat.phase === 'tir' && Q.armeDeTir(etat, u)) return { type: 'tir', u, cible, a: Q.analyseTir(etat, u, cible) };
  return null;
}

function construireVue() {
  const etat = session.etat;
  const vue = { selection: ui.selection, portee: cache.portee, ciblesOk: cache.ciblesOk, ciblesTir: cache.ciblesTir, survol: null, fleche: null, choix: null };
  if (etat.attente === 'choix') vue.choix = new Set(etat.choix.cibles);
  if (ui.survol && cache.portee.has(cle(ui.survol.q, ui.survol.r))) vue.survol = ui.survol;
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
function lignesCorps(etat, u, cible, premierRound) {
  const arme = Q.armesMelee(etat, u)[0];
  const d = Q.detailsCorps(etat, u, cible, arme, premierRound);
  if (d.toucher === 'hors-de-combat') return [`${cible.nom} est sonné : hors de combat d'office au premier coup.`];
  const p = Q.parade(etat, cible);
  const n = Q.nombreAttaques(etat, u);
  return [
    `Toucher ${seuil(d.toucher)}${p.peut && d.toucher !== 'auto' && !cible.paradeUtilisee ? ', la cible peut parer' : ''}`,
    `Blesser ${seuil(d.blesser)}`,
    `Armure : ${armure(d.sauvegarde)}`,
    `<strong>Chance de blesser : ${pct(d.chance)}</strong> par attaque (${n} attaque${n > 1 ? 's' : ''}, ${arme.nom.toLowerCase()})${cible.etat === 'a-terre' ? ', une blessure le met hors de combat' : ''}`,
  ];
}

function contenuInfobulle(etat) {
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
    lignes.push(`<strong>${u.nom}${u.surnom ? ` ${u.surnom}` : ''}</strong>`, `${u.metier} · ${etatTexte} · PV ${u.pv}/${u.profil.PV}`, '<span class="discret">Double clic : fiche complète</span>');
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
function afficherBandeau(etat) {
  if (etat.issue) {
    $('bandeau-camp').textContent = 'Combat terminé';
    $('bandeau-phase').textContent = titreIssue(etat.issue);
  } else {
    $('bandeau-camp').textContent = CAMPS[etat.camp];
    $('bandeau-phase').textContent = etat.attente === 'choix' ? 'Corps à corps : choisissez la cible' : NOMS_PHASES[etat.phase];
  }
  $('bandeau-round').textContent = `Round ${etat.round} sur ${etat.regles.combat.roundsMax}`;
  $('bandeau').dataset.camp = etat.issue ? 'fin' : etat.camp;
  $('mission').textContent = `${etat.mission.nom} · ${etat.mission.lieu}`;
  const aMoi = etat.attente === 'joueurs' && !etat.prets[MOI];
  const pret = $('pret');
  pret.disabled = !aMoi;
  // Plus aucune action normale possible : le bouton change de couleur pour inviter à passer.
  const fini = aMoi && !Q.presents(etat, 'joueurs').some((u) => u.joueur === MOI && peutAgir(etat, u));
  pret.classList.toggle('pret-final', fini);
  pret.title = !aMoi ? '' : fini ? 'Plus rien à faire dans cette phase : passer à la suivante' : `Fin de la phase ${NOMS_PHASES[etat.phase].toLowerCase()}`;
  $('repli').disabled = Boolean(etat.issue);
}

const LETTRES = ['MV', 'MEL', 'TIR', 'FOR', 'ROB', 'PV', 'INI', 'ATT', 'SF'];
const NOMS_CARAC = { MEL: 'MÊL' };

function fiche(etat, u, etiquette) {
  const li = document.createElement('li');
  li.className = `fiche ${u.camp}`;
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
  const profil = LETTRES.map((c) => {
    if (c === 'ATT' && attaques > u.profil.ATT) {
      return `<span class="bonus" title="Deux armes et une main libre : +1 attaque">ATT ${u.profil.ATT}+${attaques - u.profil.ATT}</span>`;
    }
    return `<span${u.bonus === c ? ' class="bonus" title="+1 de recrue"' : ''}>${NOMS_CARAC[c] ?? c} ${u.profil[c]}</span>`;
  }).join(' ');
  const equipement = u.equipement.map((id) => etat.regles.armes[id]?.nom ?? etat.regles.armures[id]?.nom ?? id).join(', ');
  li.innerHTML = `
    <div class="fiche-tete"><span class="pastille ${u.camp}">${etiquette}</span> <strong>${u.nom}</strong>${u.surnom ? ` <span class="discret">${u.surnom}</span>` : ''}</div>
    <div class="discret">${u.metier} · <span class="etat-${u.etat}">${etatTexte}</span>${marques.length ? ` · ${marques.join(', ')}` : ''}</div>
    <div class="profil">${profil}</div>
    <div class="discret">${equipement}</div>`;
  li.title = 'Double clic : fiche complète';
  li.addEventListener('click', () => {
    if (u.camp !== 'joueurs' || !Q.surCarte(u)) return;
    ui.selection = u.id;
    rafraichir();
  });
  li.addEventListener('dblclick', () => ouvrirFiche(u.id));
  return li;
}

function afficherFiches(etat) {
  const noms = etiquettes(etat);
  for (const camp of ['joueurs', 'ennemis']) {
    const liste = $(camp === 'joueurs' ? 'groupe' : 'ennemis');
    liste.replaceChildren(...Q.duCamp(etat, camp).map((u) => fiche(etat, u, noms.get(u.id))));
  }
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
    const raisons = [];
    if (u.tour.charge && u.tour.engage) raisons.push('charge');
    if (u.tour.releve) raisons.push('vient de se relever');
    if (Q.armesMelee(etat, u)[0].codes.dernier) raisons.push('arme lourde');
    const n = Q.nombreAttaques(etat, u);
    if (n > 1) raisons.push(`${n} attaques`);
    li.textContent = `${u.nom} · INI ${u.profil.INI}${raisons.length ? ` · ${raisons.join(', ')}` : ''}`;
    return li;
  }));
}

function afficherChoix(etat) {
  const panneau = $('choix');
  if (etat.attente !== 'choix' || ui.auto) {
    panneau.hidden = true;
    return;
  }
  const u = Q.combattant(etat, etat.choix.id);
  panneau.hidden = false;
  const titre = document.createElement('p');
  titre.innerHTML = `<strong>${u.nom} frappe.</strong> Choisissez sa cible :`;
  const boutons = etat.choix.cibles.map((id) => {
    const cible = Q.combattant(etat, id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cible';
    b.innerHTML = `<strong>${cible.nom}</strong> · ${ETATS[cible.etat]}<br>${lignesCorps(etat, u, cible, u.tour.engage).join('<br>')}`;
    b.addEventListener('click', () => session.envoyer({ type: 'choisir', joueur: MOI, cible: id }));
    return b;
  });
  panneau.replaceChildren(titre, ...boutons);
}

function afficherFin(etat) {
  const ecran = $('fin');
  if (!etat.issue) {
    ecran.hidden = true;
    ui.finVue = null;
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
    ${i.victoire ? '<p>Le camp de l\'avant-poste est fondé.</p>' : ''}
    <p>Pertes : ${i.pertes.joueurs} dans le groupe, ${i.pertes.ennemis} chez l'ennemi.</p>
    <p><strong>${i.ecus} écus</strong> à répartir : ${i.prime} de récompense, ${i.butin} de butin ramassé en route.</p>
    <ul>${groupe}</ul>
    <div class="boutons">
      <button type="button" id="rejouer">Nouvelle mission</button>
      <button type="button" id="fermer-fin" class="secondaire">Revoir la carte et le journal</button>
    </div>`;
  ecran.hidden = false;
  $('rejouer').addEventListener('click', () => ouvrirMenuNouvelle());
  $('fermer-fin').addEventListener('click', () => { ecran.hidden = true; });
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
}

// ---------- Rafraîchissement ----------
function rafraichir() {
  const etat = session.etat;
  recalculer();
  ui.analyse = analyseSurvol(etat);
  vue = construireVue();
  afficherBandeau(etat);
  afficherFiches(etat);
  afficherFrise(etat);
  afficherChoix(etat);
  afficherFin(etat);
  if (ui.fiche) afficherFicheOuverte();
  afficherInfobulle();
  plateau.dessiner(etat, vue);
}

/** Déroulement automatique : tour ennemi et coups, au rythme des animations. */
function planifier(duree) {
  clearTimeout(minuterie);
  const etat = session.etat;
  if (etat.issue) return;
  const attente = Math.max(duree, 150) + 150;
  if (etat.attente === 'auto') minuterie = setTimeout(() => session.envoyer({ type: 'avancer' }), attente);
  else if (ui.auto && (etat.attente === 'joueurs' || etat.attente === 'choix')) minuterie = setTimeout(jouerPourLeGroupe, attente + 250);
}

function jouerPourLeGroupe() {
  const etat = session.etat;
  if (etat.attente === 'choix') {
    const u = Q.combattant(etat, etat.choix.id);
    const cible = choisirCibleMelee(etat, u, etat.choix.cibles.map((id) => Q.combattant(etat, id)));
    session.envoyer({ type: 'choisir', joueur: etat.choix.joueur, cible: cible.id });
  } else if (etat.attente === 'joueurs') {
    const action = prochaineActionDuGroupe(etat);
    if (action.type !== 'pret') ui.selection = action.id;
    const evenements = session.envoyer(action);
    if (evenements[0]?.type === 'refus') session.envoyer({ type: 'pret', joueur: action.joueur ?? MOI });
  }
}

session.ecouter((etat, evenements) => {
  sauvegarder(etat);
  const nouvelle = evenements.some((e) => e.type === 'nouvelle-partie' || e.type === 'chargement');
  if (nouvelle) {
    plateau.animations = [];
    ui.selection = null;
    ui.ordre = [];
    ui.finVue = null;
    fermerFiche();
    journal.vider();
    $('fin').hidden = true;
    plateau.ajuster(etat.carte);
  }
  for (const e of evenements) if (e.type === 'ordre') ui.ordre = e.ids;
  journal.ajouter(evenements, etat);
  for (const e of evenements) {
    if (e.type === 'refus') consoleDev.ecrire(`Refusé : ${e.raison}`, 'erreur');
    if (e.type === 'jet') consoleDev.ecrire(`${e.expression} = ${e.total} (${e.des.join(', ')})`);
  }
  const duree = nouvelle ? 0 : plateau.animer(evenements, etat, precedent);
  precedent = etat;
  ajusterSelection(etat);
  rafraichir();
  planifier(duree);
});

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

$('plateau').addEventListener('click', (evenement) => {
  if (evenement.detail > 1) return; // second clic d'un double clic
  const c = caseSouris(evenement);
  const etat = session.etat;
  if (!c || etat.issue) return;
  const u = combattantSur(etat, c);
  if (etat.attente === 'choix') {
    if (u && etat.choix.cibles.includes(u.id)) differer(() => session.envoyer({ type: 'choisir', joueur: MOI, cible: u.id }));
    return;
  }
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

$('plateau').addEventListener('contextmenu', (evenement) => {
  evenement.preventDefault();
  ui.selection = null;
  rafraichir();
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

function ouvrirMenuNouvelle() {
  $('menu-nouvelle').hidden = false;
}

$('nouvelle').addEventListener('click', () => {
  $('menu-nouvelle').hidden = !$('menu-nouvelle').hidden;
});

for (const bouton of document.querySelectorAll('#menu-nouvelle [data-personnages]')) {
  bouton.addEventListener('click', () => {
    $('menu-nouvelle').hidden = true;
    session.remplacer(nouvellePartie({ personnages: Number(bouton.dataset.personnages), graine: $('graine-nouvelle').value.trim() }), 'nouvelle-partie');
    $('graine-nouvelle').value = '';
  });
}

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
  } else if (e.key === 'Escape') {
    if (ui.fiche) {
      fermerFiche();
      return;
    }
    ui.selection = null;
    $('menu-nouvelle').hidden = true;
    rafraichir();
  }
});

window.addEventListener('resize', () => {
  plateau.ajuster(session.etat.carte);
  rafraichir();
});

// ---------- Lancement ----------
plateau.ajuster(session.etat.carte);
ajusterSelection(session.etat);
rafraichir();
journal.ajouter([{ type: 'chargement' }], session.etat);
consoleDev.ecrire('Console de développement. Tape « aide ».');
planifier(0);

// Accès pour les tests de bout en bout et le débogage.
window.garnison = { session, donnees, nouvellePartie, plateau, joueurPeutAgir };
