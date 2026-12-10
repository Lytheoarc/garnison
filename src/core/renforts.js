// Choix à la connexion et arrivée en cours de mission (après la V1, 10 décembre). Un joueur sans
// personnage voit la garnison et prend un suivant disponible : il devient le champion d'un nouveau
// siège, avec une classe de champion tirée au hasard, comme une promotion. Entre deux missions, il
// part avec le groupe à la mission suivante ; en pleine mission, il entre par la zone de départ au
// début du tour suivant des joueurs (combat.js, entrerRenforts).

import { Tirage } from './des.js';
import { combattantDeCampagne } from './mission.js';
import { disponibles, promouvoir } from './ville.js';
import { nomDuJoueur } from './sieges.js';

function refus(etat, raison) {
  return { etat, evenements: [{ type: 'refus', raison }] };
}

/** Les personnages qu'un joueur peut prendre dans la garnison : les suivants disponibles. */
export const personnagesAPrendre = (etat) => (etat?.campagne ? disponibles(etat.campagne) : []);

/** Le nombre de sièges au plus (economie.json, garnison.siegesMax). */
export const siegesMax = (donnees) => donnees.economie.garnison.siegesMax ?? 6;

/** Action « garnison » : { joueur, perso }. Rend { etat, evenements }. */
export function prendreDansLaGarnison(etat, action, donnees) {
  const c0 = etat.campagne;
  if (!c0 || !donnees) return refus(etat, 'pas de campagne en cours');
  if ((etat.mode ?? 'combat') === 'combat' && etat.issue) return refus(etat, 'le combat est fini : on se retrouve à l\'après-mission');
  if (c0.sieges.length >= siegesMax(donnees)) return refus(etat, `${siegesMax(donnees)} sièges au plus`);
  if (!personnagesAPrendre(etat).some((p) => p.id === action.perso)) return refus(etat, 'ce personnage n\'attend pas à la garnison');
  const joueur = typeof action.joueur === 'string' ? action.joueur : 'j1';

  const { carte, regles, ...reste } = etat;
  const s = structuredClone(reste);
  s.carte = carte;
  s.regles = regles;
  const t = new Tirage(etat.alea);
  const c = s.campagne;
  const numero = Math.max(0, ...c.sieges.map((k) => k.numero)) + 1;
  c.sieges.push({ numero, joueur });
  const raison = promouvoir(t, donnees, regles, c, action.perso, numero);
  if (raison) return refus(etat, raison);
  const p = c.personnages.find((k) => k.id === action.perso);
  // Sa bourse de départ, comme à la création de la campagne.
  c.bourses[numero] = t.lancer(donnees.archetypes.find((a) => a.id === p.archetype)?.bourse || 'D6');
  if (!c.joueurs?.some((j) => j.id === joueur)) (c.joueurs ??= []).push({ id: joueur, nom: nomDuJoueur(s, joueur) });

  const evenements = [{ type: 'garnison', perso: p.id, nom: p.nom, metier: p.metier, siege: numero, joueur }];
  if (s.mode === 'apres') {
    // Il a son onglet comme les autres ; il n'a rien à régler de la mission passée.
    s.apres.sieges = [...s.apres.sieges, numero].sort((a, b) => a - b);
  } else if ((s.mode ?? 'combat') === 'combat') {
    // Il entrera par la zone de départ au début du tour suivant des joueurs.
    const notes = [];
    const u = combattantDeCampagne(t, donnees, regles, c, p, { q: null, r: null }, notes);
    s.renforts = [...(s.renforts ?? []), u];
    evenements.push({ type: 'renfort-annonce', id: u.id, nom: u.nom, notes });
  }
  s.alea = t.alea;
  return { etat: s, evenements };
}
