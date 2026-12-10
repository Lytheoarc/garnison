// Nations voisines (après la V1, 10 décembre) : ce qu'apporte une nation amie (relation +2 ou plus)
// et ce qu'envoie une nation hostile (-2 ou moins). Les effets et les seuils sont dans
// data/monde.json (relations) ; ce module ne fait que les lire pour la ville, le marché, les
// missions proposées et le trajet. L'Ambassade fait monter les relations à chaque fin de saison.

import { sommeCode } from './ville.js';

/** La relation d'une nation : de -3 (guerre) à +3 (alliance). */
export const relationDe = (c, id) => c?.relations?.[id] ?? 0;

/** Amie, hostile ou neutre, d'après les seuils des données. */
export function humeur(d, c, id) {
  const cfg = d.monde.relations;
  const v = relationDe(c, id);
  if (v >= cfg.amie) return 'amie';
  if (v <= cfg.hostile) return 'hostile';
  return null;
}

/** Les effets en cours : [{ nation, nom, humeur, texte, ...codes }]. */
export function effetsDesNations(d, c) {
  if (!c) return [];
  const cfg = d.monde.relations;
  const liste = [];
  for (const n of d.monde.nations) {
    const h = humeur(d, c, n.id);
    const e = h ? cfg.nations?.[n.id]?.[h] : null;
    if (e) liste.push({ nation: n.id, nom: n.nom, humeur: h, ...e });
  }
  return liste;
}

/** La somme d'un effet chiffré sur toutes les nations (recrues, combats en route…). */
export const sommeNations = (d, c, cle) => effetsDesNations(d, c).reduce((s, e) => s + (Number(e[cle]) || 0), 0);

/** Un effet vrai pour au moins une nation (recruesProgression…). */
export const effetNations = (d, c, cle) => effetsDesNations(d, c).some((e) => e[cle]);

/** Les archétypes que les nations amies envoient parmi les recrues. */
export const archetypesDesNations = (d, c) => effetsDesNations(d, c).flatMap((e) => (e.archetype ? [e.archetype] : []));

/** Les lieux dont une nation hostile ferme les routes. */
export const lieuxFermes = (d, c) => new Set(effetsDesNations(d, c).flatMap((e) => e.lieuxFermes ?? []));

/** La menace d'une mission en un lieu : plus forte sur les chemins piégés d'une nation hostile. */
export function menaceDuLieu(d, c, lieuId) {
  let f = 1;
  for (const e of effetsDesNations(d, c)) if (e.menace && e.menace.lieux.includes(lieuId)) f *= e.menace.fois;
  return f;
}

/** Ce que les nations amies envoient à chaque retour : { F: 100 }. */
export function productionDesNations(d, c) {
  const total = {};
  for (const e of effetsDesNations(d, c)) for (const [k, v] of Object.entries(e.production ?? {})) total[k] = (total[k] ?? 0) + v;
  return total;
}

/** Le prix d'un objet au marché, revu par les nations : armes et armures plus chères, remèdes moins chers. */
export function prixDesNations(d, c, o, prix) {
  let p = prix;
  for (const e of effetsDesNations(d, c)) {
    if (e.prixArmes && (o.genre === 'arme' || o.genre === 'armure')) p = Math.round((p * (100 + e.prixArmes)) / 100);
    if (e.remedes && String(o.vendu_par ?? '').startsWith('herboriste')) p = Math.round((p * (100 - e.remedes)) / 100);
  }
  return p;
}

/**
 * Fin de saison : l'Ambassade (code relations:N) fait monter de 1 la relation des N nations les
 * plus fâchées. Change la campagne en place ; rend les notes à afficher.
 */
export function ambassadeDeFinDeSaison(d, c) {
  const n = sommeCode(d, c.ville, 'relations');
  if (!n) return [];
  const triees = [...d.monde.nations].sort((a, b) => relationDe(c, a.id) - relationDe(c, b.id)).filter((k) => relationDe(c, k.id) < 3);
  c.relations ??= {};
  return triees.slice(0, n).map((k) => {
    c.relations[k.id] = Math.min(3, relationDe(c, k.id) + 1);
    return `L'Ambassade : relation avec ${k.nom} ${c.relations[k.id] > 0 ? '+' : ''}${c.relations[k.id]}`;
  });
}
