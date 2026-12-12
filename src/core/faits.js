// Faits marquants (12 décembre) : après chaque mission, un personnage de chaque joueur vit un moment
// lié à ce qui s'est passé au combat, et un dé dit s'il en tire quelque chose. Rien à promettre ni à
// choisir avant : on gagne un peu au hasard, mais jamais sans raison. La table est dans data/faits.json ;
// ici on lit les conditions et on tire. Les gains s'appliquent dans apres-mission.js.

import { carteDe } from './requetes.js';
import { hauteurCase } from './carte.js';

const DEBOUT = (u) => u && u.etat !== 'hors-de-combat' && u.etat !== 'enfui' && u.q != null;

/** Ce qu'un personnage a vécu pendant cette mission : condition → nombre (0 : pas rempli). */
export function vecu(s, p) {
  const groupe = s.combattants.filter((u) => u.camp === 'joueurs' && u.role !== 'invocation');
  const u = s.combattants.find((k) => k.id === p.id);
  const abattus = s.tableau?.[p.id] ?? 0;
  const debout = groupe.filter(DEBOUT);
  const victoire = Boolean(s.issue.victoire);
  const grand = s.combattants.some((k) => k.camp === 'ennemis' && k.atouts?.grande && k.etat === 'hors-de-combat');
  return {
    toujours: 1,
    victoire: Number(victoire),
    defaite: Number(!victoire),
    abattus,
    'premier-sang': Number(abattus > 0 && p.abattus === 0),
    'seul-debout': Number(groupe.length >= 3 && debout.length === 1 && debout[0] === u),
    hauteur: Number(DEBOUT(u) && hauteurCase(carteDe(s), u.q, u.r) >= 2),
    remede: u?.consommes?.length ?? 0,
    capacites: (u?.capacites ?? []).reduce((n, c) => n + (c.utilisations ?? 0), 0),
    tombe: Number(!u || u.etat === 'hors-de-combat'), // tombé ici, ou déjà en route
    indemne: Number(victoire && groupe.every((k) => k.etat !== 'hors-de-combat')),
    suivant: Number(p.role === 'suivant' && abattus > 0),
    'rival-en-face': Number(s.combattants.some((k) => k.rival)),
    monstre: Number(victoire && grand),
  };
}

/** Le nom à sa place, avec l'élision : « de Merten », « d'Ottilie ». */
const nommer = (texte, nom) => texte.replaceAll('de {nom}', /^[AEIOUYÉÈÊÎÔÛH]/i.test(nom) ? `d'${nom}` : `de ${nom}`).replaceAll('{nom}', nom);

/** Les conditions que data/faits.json peut demander. */
export const CONDITIONS = ['toujours', 'victoire', 'defaite', 'abattus', 'premier-sang', 'seul-debout', 'hauteur', 'remede', 'capacites', 'tombe', 'indemne', 'suivant', 'rival-en-face', 'monstre'];

/**
 * Un fait par siège, parmi ses survivants : [{ siege, perso, texte, de, sur, reussi, effets }].
 * `survivants` : les personnages rentrés libres de la mission.
 */
export function tirerFaits(t, d, s, survivants) {
  const { faits, de, sur, bonusVictoire } = d.faits;
  const sieges = [...new Set(survivants.map((p) => p.siege))].sort((a, b) => a - b);
  return sieges.map((siege) => {
    const possibles = survivants.filter((p) => p.siege === siege).flatMap((p) => {
      const v = vecu(s, p);
      return faits.filter((f) => v[f.condition] >= (f.seuil ?? 1)).map((fait) => ({ p, fait }));
    });
    // Tirage pesé : les faits rares passent devant les petites histoires.
    let reste = t.entre(1, possibles.reduce((n, k) => n + k.fait.poids, 0));
    const { p, fait } = possibles.find((k) => (reste -= k.fait.poids) <= 0);
    const jet = t.lancer(de);
    const seuil = sur - (s.issue.victoire ? bonusVictoire : 0);
    return { siege, perso: p.id, texte: nommer(fait.texte, p.nom), de: jet, sur: seuil, reussi: jet >= seuil, effets: jet >= seuil ? t.choisir(fait.gains) : [] };
  });
}
