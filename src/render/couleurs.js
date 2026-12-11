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

const rgb = (hex) => hex.match(/[0-9a-f]{2}/gi).map((x) => parseInt(x, 16));

/** Mélange deux couleurs #rrggbb : `part` 0 garde la première, 1 donne la seconde. */
export function melanger(a, b, part) {
  const x = rgb(a);
  const y = rgb(b);
  return `#${x.map((c, i) => Math.round(c * (1 - part) + y[i] * part).toString(16).padStart(2, '0')).join('')}`;
}

/** Éclaircit (part > 0) ou assombrit (part < 0) une couleur #rrggbb. */
export const eclaircir = (hex, part) => (part >= 0 ? melanger(hex, '#ffffff', part) : melanger(hex, '#000000', -part));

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
  // Le siège de campagne quand il existe (il ne bouge pas si un champion meurt), sinon l'ordre des champions.
  const siege = (n, u) => {
    const joueur = plusieurs ? etat.joueurs?.find((j) => j.id === u.joueur) : null;
    return { couleur: PALETTE[(n - 1) % PALETTE.length], nom: joueur?.nom ?? `Joueur ${n}`, numero: n, champion: u.role === 'champion' ? u.id : null };
  };
  champions.forEach((c, i) => resultat.set(c.id, siege(c.siege ?? i + 1, c)));
  for (const u of etat.combattants) {
    if (u.camp !== 'joueurs' || resultat.has(u.id)) continue;
    resultat.set(u.id, resultat.get(u.champion) ?? (u.siege ? siege(u.siege, u) : { couleur: PALETTE[0], nom: 'Groupe', numero: 0, champion: null }));
  }
  memoire.set(etat, resultat);
  return resultat;
}

/** Couleur d'un personnage : celle de son joueur, ou le rouge des ennemis. */
export const couleurDe = (etat, u) => (u.camp === 'joueurs' ? joueursDuGroupe(etat).get(u.id)?.couleur ?? PALETTE[0] : '#c0563f');
