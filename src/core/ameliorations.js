// Équipement évolutif (12 décembre) : chaque arme et chaque protection a trois crans de plus. Un
// objet amélioré est un objet à part entière, « hache+2 » : il se donne, se range et se vend comme
// les autres. Ses lignes sont fabriquées ici, au chargement, à partir de l'objet de base et de
// data/ameliorations.json ; personne d'autre n'a à connaître la règle.

import { lireRegles } from './donnees.js';

/** L'objet de base d'un identifiant : « hache+2 » → « hache ». */
export const baseDe = (id) => String(id).split('+')[0];
/** Le cran d'un identifiant : « hache+2 » → 2, « hache » → 0. */
export const cranDe = (id) => Number(String(id).split('+')[1] ?? 0);
/** Le même objet, à un autre cran. */
const auCran = (id, cran) => (cran ? `${baseDe(id)}+${cran}` : baseDe(id));

const CHIFFRES = ['', 'I', 'II', 'III'];

/** La famille d'amélioration d'un objet : celle de ses effets dans ameliorations.json, ou null. */
function familleDe(objet, estArme) {
  if (estArme) return objet.type === 'mêlée' ? 'melee' : objet.type === 'tir' ? 'tir' : null;
  return ['bouclier', 'rondache', 'casque'].find((c) => lireRegles(objet.codes).some((r) => r.code === c)) ?? 'armure';
}

/** Les codes de l'objet, ceux du cran par-dessus ; « sauvegarde » s'additionne. */
function reunirCodes(objet, cran) {
  const codes = new Map(lireRegles(objet.codes).map((r) => [r.code, r.args]));
  for (const { code, args } of lireRegles(cran.codes)) {
    const deja = code === 'sauvegarde' ? Number(codes.get(code)?.[0] ?? 0) : 0;
    const somme = code === 'sauvegarde' ? [String(deja + Number(args[0]))] : args;
    if (code === 'sauvegarde' && somme[0] === '0') codes.delete(code);
    else codes.set(code, somme);
  }
  return [...codes].map(([code, args]) => [code, ...args].join(':')).join(' ; ');
}

/** Ajoute aux données les crans de chaque arme et de chaque protection. */
export function deplierAmeliorations(donnees) {
  const { crans, effets } = donnees.ameliorations;
  const deplier = (estArme) => (objet) => {
    const famille = familleDe(objet, estArme);
    let prix = objet.prix;
    return [objet, ...(famille ? crans.map((c, i) => {
      const e = effets[famille][i];
      prix += c.ecus;
      return {
        ...objet, id: auCran(objet.id, i + 1), nom: `${objet.nom} ${CHIFFRES[i + 1]}`, prix, cran: i + 1, rarete: 'forgé', vendu_par: '', v1: 'forge',
        codes: reunirCodes(objet, e), regles: [objet.regles, `${c.suite} : ${e.texte}`].filter(Boolean).join(' ; '),
        ...(estArme ? { portee: objet.portee === '' ? '' : objet.portee + (e.portee ?? 0) } : { sauvegarde: objet.sauvegarde === '' ? '' : objet.sauvegarde - (e.sauvegarde ?? 0) }),
      };
    }) : [])];
  };
  donnees.armes = donnees.armes.flatMap(deplier(true));
  donnees.armures = donnees.armures.flatMap(deplier(false));
}

/** Le cran suivant d'un objet : { id, cran, forge, ecus, F, R, suite, texte }, ou null s'il n'en a pas. */
export function cranSuivant(donnees, id) {
  const cran = cranDe(id) + 1;
  const suivant = auCran(id, cran);
  const estArme = donnees.armes.some((a) => a.id === suivant);
  const ligne = donnees.armes.find((a) => a.id === suivant) ?? donnees.armures.find((a) => a.id === suivant);
  if (!ligne) return null;
  const { crans, effets } = donnees.ameliorations;
  return { id: suivant, cran, ...crans[cran - 1], texte: effets[familleDe(ligne, estArme)][cran - 1].texte };
}

/** Une trouvaille de mission : l'objet, parfois déjà forgé selon le palier de la quête. */
export function forgeeParfois(t, donnees, id, palier) {
  if (!cranSuivant(donnees, id)) return id;
  const chances = donnees.ameliorations.butin[palier] ?? donnees.ameliorations.butin.novice;
  let de = t.entre(1, 100);
  for (let cran = chances.length; cran > 0; cran--) {
    de -= chances[cran - 1];
    if (de <= 0) return auCran(id, cran);
  }
  return id;
}
