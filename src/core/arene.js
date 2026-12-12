// Jeté dans l'arène (blessure grave) : un duel joué par le moteur de combat, le personnage mené
// par l'IA du groupe contre le champion de l'arène, sur une carte nue. Le duel suit les dés de la
// partie : même graine, même duel.

import { versAxial } from './hex.js';
import { VERSION_ETAT, tourVide, demarrer } from './combat.js';
import { jouerJusquALaFin } from './autojeu.js';
import { lireListe, CARACTERISTIQUES } from './donnees.js';
import { profilDeMission } from './campagne.js';
import { recalculerProfil } from './effets.js';
import { capacitesEnCombat } from './capacites.js';

const combattant = (base, champs) => ({
  ...base, ...champs, base: { ...base.profil }, pv: base.profil.PV, etat: 'debout', fuite: false, parades: 0, effets: [], capaciteCeTour: false, tour: tourVide(),
});

/**
 * Joue le duel. `t` : le tirage de l'après-mission, qui continue après le duel.
 * Rend { victoire, rounds }.
 */
export function duelDArene(t, etat, donnees, perso) {
  const cfg = donnees.apresMission.arene;
  const adverse = donnees.ennemis.find((e) => e.id === cfg.adversaire);
  const cote = cfg.cote ?? 12;
  const carte = { largeur: cote, hauteur: cote, types: new Array(cote * cote).fill('sol'), h: new Array(cote * cote).fill(0), acces: {} };
  const { profil, atouts } = profilDeMission(t, donnees, perso);
  const capacites = capacitesEnCombat(etat.regles, perso);
  const heros = combattant({ nom: perso.nom, surnom: perso.surnom, visage: perso.visage, archetype: perso.archetype, metier: perso.metier, profil, bonus: null, equipement: [...perso.equipement] }, {
    id: perso.id, camp: 'joueurs', joueur: perso.joueur, siege: perso.siege, comportement: null, role: perso.role,
    ...(capacites ? { capacites } : {}),
    atouts, ...versAxial(Math.floor(cote / 2), cote - 3),
  });
  if (heros.capacites) recalculerProfil(heros, etat.regles);
  const champion = combattant({
    nom: adverse.nom, surnom: '', archetype: adverse.id, metier: adverse.faction,
    profil: Object.fromEntries(CARACTERISTIQUES.map((c) => [c, adverse[c]])), bonus: null, equipement: lireListe(adverse.equipement),
  }, { id: 'e1', camp: 'ennemis', joueur: null, comportement: 'brute', rang: 'chef', ...versAxial(Math.floor(cote / 2), 2) });
  const duel = {
    version: VERSION_ETAT,
    graine: `${etat.graine}#arene-${perso.id}`,
    mode: 'combat',
    alea: t.alea,
    mission: { id: 'arene', nom: "L'arène", lieu: "L'arène", objectif: 'Survivre', difficulte: 1, effectifConseille: 1, recompense: { ecus: 0, butinParEnnemi: 'D6' } },
    regles: etat.regles,
    carte,
    bandes: null,
    terrain: { murs: [], brouillard: [], pieges: [] },
    joueurs: [{ id: perso.joueur, nom: 'Joueur' }],
    combattants: [heros, champion],
    round: 1,
    camp: 'joueurs',
    phase: 'recuperation',
    attente: 'auto',
    file: [],
    choix: null,
    prets: {},
    replis: {},
    butin: 0,
    issue: null,
  };
  const { etat: fin } = jouerJusquALaFin(demarrer(duel));
  t.alea = fin.alea;
  return { victoire: Boolean(fin.issue?.victoire), rounds: fin.issue?.round ?? 0 };
}
