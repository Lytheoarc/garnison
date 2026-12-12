// Saisons et chronique (étape 11 bis). Le seul temps du jeu est le nombre de missions : une saison
// dure 3 missions et un an 4 saisons (economie.json, rythme), en commençant au printemps. Les effets
// de saison et ceux des événements « jusqu'à la fin de la saison » se lisent ici ; la chronique
// garde la trace de chaque saison et se consulte en ville, à côté du cimetière.

/** La saison d'une mission (numérotées à partir de 1) : { index, id, nom, icone, annee, rang, parSaison, def }. */
export function saisonDe(d, numero) {
  const r = d.economie.rythme;
  const n = Math.max(1, numero);
  const index = Math.floor((n - 1) / r.missionsParSaison);
  const def = d.economie.saisons[index % d.economie.saisons.length];
  return {
    index, id: def.id, nom: def.nom, icone: def.icone ?? '', annee: Math.floor(index / r.saisonsParAn) + 1,
    rang: ((n - 1) % r.missionsParSaison) + 1, parSaison: r.missionsParSaison, def,
  };
}

/** Le nom complet d'une saison : « Printemps, an 1 ». */
export const titreSaison = (s) => `${s.nom}, an ${s.annee}`;

/** Les effets d'événements encore actifs pendant cette saison (Foire, Grand froid, Fête des moissons…). */
export const effetsDeSaison = (c, saison) => (c.effetsDeSaison ?? []).filter((e) => e.saison === saison.index);

/** La chronique de la campagne, créée au besoin. */
export function chronique(c) {
  c.chronique ??= { faits: [], suitesVues: [] };
  c.chronique.saisons ??= [];
  c.chronique.bandes ??= {};
  c.chronique.chapitres ??= [];
  return c.chronique;
}

/** Une ligne de chronique, rangée dans la saison de la mission `numero`. */
export function noter(d, c, numero, texte) {
  const s = saisonDe(d, numero);
  const ch = chronique(c);
  let entree = ch.saisons.find((k) => k.index === s.index);
  if (!entree) {
    entree = { index: s.index, titre: titreSaison(s), lignes: [] };
    ch.saisons.push(entree);
  }
  entree.lignes.push(texte);
}

/** Une bande combattue, comptée par saison : les ennemis récurrents nourrissent le grand événement. */
export function compterBande(d, c, numero, bande) {
  // Un monstre n'est pas une bande : il ne revient pas, et n'a pas de compte à régler.
  if (!bande || d.monstres.liste[bande]) return;
  const t = (chronique(c).bandes[saisonDe(d, numero).index] ??= {});
  t[bande] = (t[bande] ?? 0) + 1;
}

/** La bande la plus combattue pendant une saison : { id, fois } ou null. */
export function bandeRecurrente(d, c, saison) {
  const t = chronique(c).bandes[saison.index] ?? {};
  const [id, fois] = Object.entries(t).sort((a, b) => b[1] - a[1])[0] ?? [];
  return id ? { id, fois } : null;
}
