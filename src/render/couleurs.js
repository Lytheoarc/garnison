// Couleur de chaque joueur : un champion, ses suivants et ce qu'il appelle (terrier, mannequin)
// partagent la même, pour voir d'un coup d'œil à qui appartient chaque personnage. Dessin
// seulement : aucune règle ne lit ces couleurs.

/** Six couleurs de joueur, lisibles sur le terrain sombre et loin du rouge des ennemis. */
export const PALETTE = ['#5b8fd6', '#62b360', '#d8a23e', '#e086b8', '#3cbcc0', '#d9d2c3'];

const NOIR = [22, 20, 15];

/** Mélange une couleur avec le noir du fond : `part` 0 la garde, 1 la noircit. */
export function assombrir(hex, part = 0.4) {
  const v = hex.match(/[0-9a-f]{2}/gi).map((x) => parseInt(x, 16));
  return `rgb(${v.map((c, i) => Math.round(c * (1 - part) + NOIR[i] * part)).join(', ')})`;
}

/** La même couleur, transparente. */
export function voile(hex, alpha) {
  const v = hex.match(/[0-9a-f]{2}/gi).map((x) => parseInt(x, 16));
  return `rgba(${v.join(', ')}, ${alpha})`;
}

const memoire = new WeakMap();

/**
 * Le joueur de chaque personnage du groupe : Map id → { couleur, nom, numero, champion }.
 * Un champion par joueur : le premier champion est le joueur 1, et ainsi de suite ; quand la
 * partie réunit plusieurs joueurs, leur nom remplace le numéro.
 */
export function joueursDuGroupe(etat) {
  if (memoire.has(etat)) return memoire.get(etat);
  const resultat = new Map();
  const champions = etat.combattants.filter((u) => u.camp === 'joueurs' && u.role === 'champion');
  const plusieurs = new Set(champions.map((c) => c.joueur)).size > 1;
  champions.forEach((c, i) => {
    const joueur = plusieurs ? etat.joueurs?.find((j) => j.id === c.joueur) : null;
    resultat.set(c.id, { couleur: PALETTE[i % PALETTE.length], nom: joueur?.nom ?? `Joueur ${i + 1}`, numero: i + 1, champion: c.id });
  });
  for (const u of etat.combattants) {
    if (u.camp !== 'joueurs' || resultat.has(u.id)) continue;
    resultat.set(u.id, resultat.get(u.champion) ?? { couleur: PALETTE[0], nom: 'Groupe', numero: 0, champion: null });
  }
  memoire.set(etat, resultat);
  return resultat;
}

/** Couleur d'un personnage : celle de son joueur, ou le rouge des ennemis. */
export const couleurDe = (etat, u) => (u.camp === 'joueurs' ? joueursDuGroupe(etat).get(u.id)?.couleur ?? PALETTE[0] : '#c0563f');
