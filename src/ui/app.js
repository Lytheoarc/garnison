// Point d'entrée de la page : relie la session, le plateau, le journal et la console.

import { creerPartie, casesAccessibles, exporter, importer } from '../core/etat.js';
import { cle } from '../core/hex.js';
import { SessionLocale } from '../net/session-locale.js';
import { Plateau } from '../render/plateau.js';
import { ConsoleDeDeveloppement } from './console.js';

const CLE_SAUVEGARDE = 'garnison-socle';
const PION = 'p1';
const $ = (id) => document.getElementById(id);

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

// ---------- Démarrage ----------
const graineDansLAdresse = new URLSearchParams(location.search).get('graine');
const etatInitial = (!graineDansLAdresse && chargerSauvegarde())
  || creerPartie({ graine: graineDansLAdresse || `partie-${Date.now().toString(36)}` });

const session = new SessionLocale(etatInitial);
const plateau = new Plateau($('plateau'));
const consoleDev = new ConsoleDeDeveloppement({
  panneau: $('console'),
  sortie: $('console-sortie'),
  formulaire: $('console-formulaire'),
  saisie: $('console-saisie'),
}, session);

let survol = null;

// ---------- Journal ----------
function decrire(e) {
  switch (e.type) {
    case 'deplacement': return `${e.nom} avance de ${e.metres} m.`;
    case 'tour': return `Tour ${e.tour}.`;
    case 'jet': return `Jet ${e.expression} : ${e.total} (${e.des.join(', ')}).`;
    case 'refus': return `Refusé : ${e.raison}.`;
    case 'nouvelle-partie': return 'Nouvelle partie.';
    case 'chargement': return 'Partie chargée.';
    default: return null;
  }
}

function journaliser(evenements) {
  const liste = $('journal');
  for (const e of evenements) {
    const texte = decrire(e);
    if (!texte) continue;
    const item = document.createElement('li');
    item.textContent = texte;
    if (e.type === 'refus') item.className = 'erreur';
    liste.prepend(item);
    if (e.type === 'jet' || e.type === 'refus') consoleDev.ecrire(texte, e.type === 'refus' ? 'erreur' : '');
  }
  while (liste.children.length > 12) liste.lastChild.remove();
}

// ---------- Affichage ----------
function afficher() {
  const etat = session.etat;
  $('tour').textContent = `Tour ${etat.tour}`;
  $('graine').textContent = `graine ${etat.graine}`;
  plateau.dessiner(etat, { portee: casesAccessibles(etat, PION), survol });
}

session.ecouter((etat, evenements) => {
  sauvegarder(etat);
  journaliser(evenements);
  if (evenements.some((e) => e.type === 'nouvelle-partie' || e.type === 'chargement')) plateau.ajuster(etat.carte);
  afficher();
});

// ---------- Commandes ----------
function pointDuCanvas(evenement) {
  const rect = $('plateau').getBoundingClientRect();
  return plateau.caseSous(evenement.clientX - rect.left, evenement.clientY - rect.top, session.etat.carte);
}

$('plateau').addEventListener('click', (e) => {
  const c = pointDuCanvas(e);
  if (!c) return;
  if (casesAccessibles(session.etat, PION).has(cle(c.q, c.r))) {
    session.envoyer({ type: 'deplacer', pion: PION, q: c.q, r: c.r });
  }
});

$('plateau').addEventListener('mousemove', (e) => {
  const c = pointDuCanvas(e);
  const avant = survol ? cle(survol.q, survol.r) : null;
  survol = c;
  if ((c ? cle(c.q, c.r) : null) !== avant) afficher();
});

$('fin-du-tour').addEventListener('click', () => session.envoyer({ type: 'finir-tour' }));
$('bouton-console').addEventListener('click', () => consoleDev.basculer());

document.addEventListener('keydown', (e) => {
  if (e.code === 'Backquote' || e.code === 'IntlBackslash' || e.key === '²') {
    e.preventDefault();
    consoleDev.basculer();
  }
});

window.addEventListener('resize', () => {
  plateau.ajuster(session.etat.carte);
  afficher();
});

plateau.ajuster(session.etat.carte);
afficher();
journaliser([{ type: 'chargement' }]);
consoleDev.ecrire('Console de développement. Tape « aide ».');

// Accès pour les tests de bout en bout et le débogage.
window.garnison = { session };
