// Fondation du camp (13 décembre) : la première mission chasse les pillards des ruines ; gagnée, le
// groupe donne au camp son nom, sa place et son étendard, avant les onglets des joueurs. Perdue, le
// camp n'existe pas : rien ne se bâtit, et la carte du monde ne propose qu'elle (monde.js). Les
// textes, les places et les couleurs viennent de data/fondation.json.

import { refus, fermer } from './regles.js';
import { ouvrir } from './outils-apres.js';
import { nomPropre } from './noms.js';
import { noter } from './saisons.js';
import { estFonde, texteRessources } from './ville.js';

/** Fonde le camp. `action` : { nom, site, couleur, embleme }. Ce qui n'est pas dit prend le premier de la liste ; sans nom, celui de la carte du monde. */
export function fonder(etat, action, donnees) {
  if (estFonde(etat.campagne)) return refus(etat, 'le camp est déjà fondé');
  if (etat.apres.etape !== 'fondation') return refus(etat, 'les ruines ne sont pas encore prises');
  const { sites, couleurs, emblemes } = donnees.fondation;
  const site = action.site == null ? sites[0] : sites.find((k) => k.id === action.site);
  if (!site) return refus(etat, 'choisissez la place du camp');
  const choisi = (liste, id) => (liste.find((k) => k.id === id) ?? liste[0]).id;
  const x = ouvrir(etat, donnees);
  const { c, a } = x;
  const nom = nomPropre(action.nom) || donnees.carteDuMonde.ville.nom;
  Object.assign(c.ville, { fondee: true, nom, site: site.id, etendard: { couleur: choisi(couleurs, action.couleur), embleme: choisi(emblemes, action.embleme) } });
  for (const [k, n] of Object.entries(site.gain)) c.stock[k] = (c.stock[k] ?? 0) + n;
  a.etape = 'joueurs';
  noter(donnees, c, c.numero, `Fondation de ${nom}, ${site.nom.toLowerCase()}`);
  x.ev.push({ type: 'camp-fonde', nom, site: site.nom, gain: texteRessources(site.gain) }, { type: 'apres-etape', etape: 'joueurs' });
  return fermer(x);
}
