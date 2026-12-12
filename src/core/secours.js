// Secours : ce qui remet une partie en route quand plus aucun geste normal ne le peut. Un joueur sans
// champion ni suivant à promouvoir accueille un volontaire ; si plus personne du groupe ne peut
// partir, un captif s'évade ; un trajet se rebrousse à tout moment ; on revient en ville depuis la
// carte. Aucun hasard caché : le volontaire est un débutant, avec l'équipement de sa classe.

import { creerRecrue, archetypesDeChampion } from './mission.js';
import { partants, personnageDe } from './campagne.js';
import { siegesSansChampion, disponibles } from './ville.js';

/** Ceux qu'un siège sans champion peut promouvoir : ses suivants, puis les disponibles de la garnison. */
export const aPromouvoir = (c, siege) => [...c.personnages.filter((p) => p.siege === siege && p.role === 'suivant' && p.etat === 'actif'), ...disponibles(c)];

/**
 * Le secours ouvert à un siège, ou null : « volontaire » (plus de champion, personne à promouvoir),
 * « evasion » (son champion est captif et plus personne du groupe ne peut partir en mission).
 */
function secoursPour(c, siege) {
  if (siegesSansChampion(c).includes(siege)) return aPromouvoir(c, siege).length ? null : 'volontaire';
  return !partants(c).length && c.personnages.some((p) => p.siege === siege && p.role === 'champion' && p.etat === 'captif') ? 'evasion' : null;
}

/** Les sièges qui ont droit à un secours : [{ siege, genre }]. */
export const secoursOuverts = (c) => c.sieges.map((k) => ({ siege: k.numero, genre: secoursPour(c, k.numero) })).filter((k) => k.genre);

/** Porte secours à un siège : change la campagne. Rend { raison } si c'est refusé, sinon { texte, perso }. */
export function secourir(t, d, regles, c, siege) {
  const genre = secoursPour(c, siege);
  if (!genre) return { raison: 'ce joueur n\'a pas besoin de secours' };
  if (genre === 'evasion') {
    const p = c.personnages.find((k) => k.siege === siege && k.role === 'champion' && k.etat === 'captif');
    p.etat = 'actif';
    delete p.rancon;
    return { perso: p.id, texte: `${p.nom} s'évade et rentre à pied` };
  }
  const communs = archetypesDeChampion(d, regles).filter((a) => a.rarete === 'commun');
  const a = t.choisir(communs.length ? communs : archetypesDeChampion(d, regles));
  const pris = { prenoms: new Set(c.personnages.map((p) => p.prenom ?? p.nom)) };
  const joueur = c.sieges.find((k) => k.numero === siege)?.joueur ?? 'j1';
  const p = personnageDe(t, d, regles, creerRecrue(t, d, a, pris), { id: `p${c.prochainId++}`, siege, joueur, role: 'champion' });
  c.personnages.push(p);
  return { perso: p.id, texte: `${p.nom} (${p.metier}) se porte volontaire` };
}
