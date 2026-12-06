// Dés à graine. Le générateur (mulberry32) tient dans un entier 32 bits rangé dans
// l'état de partie : même graine, mêmes dés, partie rejouable à l'identique.
// Fonctions pures : on passe l'état du générateur, on récupère le nouveau.

/** Transforme un texte (ou un nombre) en graine de 32 bits. */
export function graine(valeur) {
  const texte = String(valeur);
  let h = 2166136261;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Tire un nombre dans [0, 1). Rend [nombre, nouvelAlea]. */
export function suivant(alea) {
  const nouvel = (alea + 0x6d2b79f5) >>> 0;
  let t = nouvel;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, nouvel];
}

/**
 * Tirage : enchaîne plusieurs jets à partir d'un état de générateur.
 * À la fin, `tirage.alea` contient l'état à ranger dans la partie.
 */
export class Tirage {
  constructor(alea) {
    this.alea = alea >>> 0;
    this.jets = [];
  }

  nombre() {
    const [r, a] = suivant(this.alea);
    this.alea = a;
    return r;
  }

  /** Un dé à `faces` faces (1 à faces). */
  de(faces = 6) {
    const valeur = 1 + Math.floor(this.nombre() * faces);
    this.jets.push({ faces, valeur });
    return valeur;
  }

  d6() { return this.de(6); }

  /** D66 : un dé pour les dizaines, un pour les unités (11 à 66). */
  d66() { return this.de(6) * 10 + this.de(6); }

  /** Entier entre min et max inclus. */
  entre(min, max) { return min + Math.floor(this.nombre() * (max - min + 1)); }

  /** Élément au hasard dans une liste. */
  choisir(liste) { return liste[Math.floor(this.nombre() * liste.length)]; }

  /** Lance une expression : « D6 », « 2D6 », « D3+1 », « D66 ». */
  lancer(expression) {
    const texte = String(expression).toUpperCase().replace(/\s/g, '');
    if (texte === 'D66') return this.d66();
    const m = texte.match(/^(\d*)D(\d+)([+-]\d+)?$/);
    if (!m) throw new Error(`Expression de dés inconnue : ${expression}`);
    const nombre = m[1] ? Number(m[1]) : 1;
    const faces = Number(m[2]);
    let total = Number(m[3] ?? 0);
    for (let i = 0; i < nombre; i++) total += this.de(faces);
    return total;
  }
}

/** Raccourci pur : lance une expression et rend [total, nouvelAlea, jets]. */
export function lancer(alea, expression) {
  const t = new Tirage(alea);
  const total = t.lancer(expression);
  return [total, t.alea, t.jets];
}
