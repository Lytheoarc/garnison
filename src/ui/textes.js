// Textes de l'interface : états, seuils de dés avec leur chance, lignes du journal de combat.
// Aucun tiret cadratin dans les textes affichés.

import * as R from '../core/regles.js';
import { NOMS_PHASES } from '../core/combat.js';

export const ETATS = { debout: 'Debout', 'a-terre': 'À terre', sonne: 'Sonné', 'hors-de-combat': 'Hors de combat', enfui: 'Sorti de la carte' };
export const CAMPS = { joueurs: 'Tour des joueurs', ennemis: 'Tour des ennemis' };
export { NOMS_PHASES };

export const pct = (p) => `${Math.round(p * 100)} %`;

/** « 4+ (50 %) », ou « impossible ». */
export function seuil(s) {
  if (s === 'auto') return 'd\'office';
  if (s == null) return 'impossible';
  return `${s}+ (${pct(R.chance(s))})`;
}

/** Armure vue par l'attaquant : la chance de passer. */
export function armure(s) {
  return s == null ? 'aucune' : `${s}+ (passe ${pct(1 - R.chance(s))})`;
}

const nomDe = (etat, id) => etat.combattants.find((c) => c.id === id)?.nom ?? id;
/** « de Lenz », « d'Affamé 3 ». */
const deNom = (nom) => (/^[aeiouyàâéèêëîïôûùh]/i.test(nom) ? `d'${nom}` : `de ${nom}`);
const nomArme = (etat, id) => (etat.regles.armes[id]?.nom ?? id).toLowerCase();
const des = (liste) => `[${liste.join(', ')}]`;

function jetsAttaque(e) {
  const morceaux = [];
  if (e.toucher?.auto) morceaux.push('touché d\'office');
  else if (e.toucher) morceaux.push(`toucher ${e.toucher.seuil}+ ${des([e.toucher.de])} ${e.toucher.ok ? 'touché' : 'raté'}`);
  if (e.parade) morceaux.push(`parade ${des(e.parade.des)} contre ${e.parade.contre} : ${e.parade.ok ? 'paré' : 'ratée'}`);
  if (e.blesser?.impossible) morceaux.push('impossible à blesser');
  else if (e.blesser) morceaux.push(`blesser ${e.blesser.seuil}+ ${des([e.blesser.de])} ${e.blesser.ok ? (e.blesser.critique ? 'critique, armure ignorée' : 'blessé') : 'sans effet'}`);
  if (e.sauvegarde) morceaux.push(`armure ${e.sauvegarde.seuil}+ ${des([e.sauvegarde.de])} ${e.sauvegarde.ok ? 'sauvé' : 'percée'}`);
  return morceaux.join(', ');
}

const NATURES = { escalade: 'Escalade', saut: 'Saut', ralliement: 'Ralliement', seul: 'Seul contre plusieurs' };

/** Une ligne de journal pour un événement, ou null s'il ne s'affiche pas. Rend { texte, classe }. */
export function decrire(e, etat) {
  const n = (id) => nomDe(etat, id);
  switch (e.type) {
    case 'phase':
      if (e.phase === 'recuperation') return { texte: `Round ${e.round} sur ${etat.regles.combat.roundsMax} · ${CAMPS[e.camp].toLowerCase()}`, classe: 'titre' };
      return { texte: NOMS_PHASES[e.phase], classe: 'phase' };
    case 'phase-passee': return { texte: e.phase === 'tir' ? 'Personne ne peut tirer.' : 'Personne ne peut bouger.', classe: 'discret' };
    case 'main': return { texte: e.phase === 'mouvement' ? 'À vous : charges, puis déplacements.' : 'À vous : tirs.', classe: 'discret' };
    case 'deplacement':
      if (e.mode === 'charge' || e.mode === 'fuite') return null;
      return { texte: `${n(e.id)} ${e.mode === 'course' ? 'court' : 'marche'} ${e.metres} m.` };
    case 'charge': return { texte: `${n(e.id)} charge ${n(e.cible)} (${e.metres} m sur ${e.portee}).`, classe: 'fort' };
    case 'charge-ratee': return { texte: `La charge ${deNom(n(e.id))} échoue.` };
    case 'test': {
      const quoi = NATURES[e.nature] ?? e.nature;
      if (e.des.length === 1) return { texte: `${quoi}, ${n(e.id)} : Initiative ${e.seuil}, dé ${des(e.des)}, ${e.reussi ? 'réussi' : 'raté'}.` };
      return { texte: `${quoi}, ${n(e.id)} : 2D6 ${des(e.des)} = ${e.total} pour un Sang-froid de ${e.seuil}, ${e.reussi ? 'réussi' : 'raté'}.` };
    }
    case 'chute': return { texte: `${n(e.id)} tombe de ${e.hauteur} m : ${e.coups} coup${e.coups > 1 ? 's' : ''} de Force ${e.hauteur}, blesse sur ${e.seuil ?? '-'}+ ${des(e.des)}, ${e.blessures} blessure${e.blessures > 1 ? 's' : ''}.` };
    case 'tir': return { texte: `${n(e.id)} tire sur ${n(e.cible)} à ${e.distance} m (${nomArme(etat, e.arme)}) : ${jetsAttaque(e)}.` };
    case 'coup': return { texte: `${n(e.id)} ${e.gratuit ? 'frappe au passage' : 'frappe'} ${n(e.cible)} (${nomArme(etat, e.arme)}) : ${e.dOffice ? 'sonné au contact, hors de combat d\'office' : jetsAttaque(e)}.` };
    case 'blessure': {
      if (!e.jets.length) return { texte: `${n(e.id)} perd des PV (reste ${e.pv}).` };
      const jets = e.jets.map((j) => `${j.de}${j.casque ? `, casque ${j.casque}` : ''} : ${ETATS[j.resultat]}`).join(' ; ');
      return { texte: `${n(e.id)}, jet de blessure : ${jets}.`, classe: e.etat === 'hors-de-combat' ? 'fort' : '' };
    }
    case 'hors-de-combat': return { texte: `${n(e.id)} est hors de combat.`, classe: 'fort' };
    case 'butin': return { texte: `Butin : ${e.ecus} écus (${e.total} en tout).`, classe: 'discret' };
    case 'etat': return { texte: e.apres === 'debout' ? `${n(e.id)} se relève (demi-mouvement, frappe en dernier).` : `${n(e.id)} reprend ses esprits et reste à terre.` };
    case 'fuite': return { texte: `${n(e.id)} fuit de ${e.metres} m ${des(e.des)}.`, classe: 'fort' };
    case 'enfui': return { texte: `${n(e.id)} quitte le champ de bataille.` };
    case 'deroute': {
      const camp = e.camp === 'ennemis' ? 'des ennemis' : 'du groupe';
      return {
        texte: `Déroute ${camp} (${e.pertes} perte${e.pertes > 1 ? 's' : ''} sur ${e.effectif}) : 2D6 ${des(e.des)} = ${e.total} pour le Sang-froid ${e.seuil} ${deNom(n(e.meneur))}, ${e.reussi ? 'ils tiennent' : 'ils fuient'}.`,
        classe: 'fort',
      };
    }
    case 'ordre': {
      const texte = `Ordre des coups : ${e.ids.map(n).join(', ')}.`;
      const egalites = e.departages.map((d) => d.ids.map((id, i) => `${n(id)} ${d.des[i].join(' puis ')}`).join(', ')).join(' ; ');
      return { texte: egalites ? `${texte} Égalités d'Initiative départagées au dé : ${egalites}.` : texte, classe: 'discret' };
    }
    case 'choix': return { texte: `${n(e.id)} frappe : choisissez sa cible.`, classe: 'fort' };
    case 'repli': return { texte: e.replier ? 'Le groupe décide de se replier.' : 'Le groupe renonce au repli.' };
    case 'console': return { texte: `Console de l'hôte : ${e.commande === 'victoire' ? 'victoire déclarée' : 'repli déclaré'}.`, classe: 'erreur' };
    case 'fin': return { texte: resumeIssue(e.issue), classe: 'titre' };
    case 'refus': return { texte: `Refusé : ${e.raison}.`, classe: 'erreur' };
    case 'jet': return { texte: `Jet ${e.expression} : ${e.total} ${des(e.des)}.` };
    case 'nouvelle-partie': return { texte: 'Nouvelle mission.', classe: 'titre' };
    case 'chargement': return { texte: 'Partie chargée.', classe: 'discret' };
    default: return null;
  }
}

const RAISONS = {
  'ennemis-elimines': 'tous les ennemis sont hors de combat',
  'groupe-elimine': 'tout le groupe est hors de combat',
  deroute: 'déroute',
  repli: 'le groupe s\'est replié',
  'dernier-round': 'fin du 10e round',
  console: 'console de l\'hôte',
};

export function titreIssue(issue) {
  if (issue.victoire) return 'Victoire';
  return issue.raison === 'repli' ? 'Repli' : 'Défaite';
}

export function resumeIssue(issue) {
  let raison = RAISONS[issue.raison] ?? issue.raison;
  if (issue.raison === 'deroute') raison = issue.camp === 'ennemis' ? 'les ennemis fuient' : 'le groupe fuit';
  return `${titreIssue(issue)} au round ${issue.round} : ${raison}.`;
}
