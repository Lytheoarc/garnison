// Textes de l'interface : états, seuils de dés avec leur chance, issue du combat, terrain.
// Aucun tiret cadratin dans les textes affichés.

import * as R from '../core/regles.js';
import * as Q from '../core/requetes.js';
import * as K from '../core/capacites.js';
import { NOMS_PHASES } from '../core/combat.js';
import { typeCase, hauteurCase, aUneEchelle } from '../core/carte.js';
import { texteMods } from '../core/effets.js';

export const ETATS = { debout: 'Debout', 'a-terre': 'À terre', sonne: 'Sonné', 'hors-de-combat': 'Hors de combat', enfui: 'Sorti de la carte' };
export const CAMPS = { joueurs: 'Tour des joueurs', ennemis: 'Tour des ennemis' };
export const RANGS = { chef: 'chef de bande', heros: 'héros', troupe: 'troupe' };
export { NOMS_PHASES };

export const pct = (p) => `${Math.round(p * 100)} %`;

/** « 4+ (50 %) », ou « impossible ». */
export function seuil(s) {
  if (s === 'auto') return 'd\'office';
  if (s == null) return 'impossible';
  return `${s}+ (${pct(R.chance(s))})`;
}

/** Armure vue par l'attaquant : la chance de passer. */
export function armure(s) {
  return s == null ? 'aucune' : `${s}+ (passe ${pct(1 - R.chance(s))})`;
}

const RAISONS = {
  'ennemis-elimines': 'tous les ennemis sont hors de combat',
  'groupe-elimine': 'tout le groupe est hors de combat',
  deroute: 'déroute',
  repli: 'le groupe s\'est replié',
  'dernier-round': 'fin du 10e round',
  console: 'console de l\'hôte',
};

export function titreIssue(issue) {
  if (issue.victoire) return 'Victoire';
  return issue.raison === 'repli' ? 'Repli' : 'Défaite';
}

export function resumeIssue(issue) {
  let raison = RAISONS[issue.raison] ?? issue.raison;
  if (issue.raison === 'deroute') raison = issue.camp === 'ennemis' ? 'les ennemis fuient' : 'le groupe fuit';
  return `${titreIssue(issue)} au round ${issue.round} : ${raison}.`;
}

/**
 * Description courte d'une case qui a quelque chose de particulier, tirée des données
 * (data/generation-cartes.json) : couvert, passage, vue, hauteur, échelle. Rend une liste de lignes.
 */
export function descriptionCase(etat, q, r) {
  const lignes = [];
  const vue = Q.carteDe(etat);
  const type = typeCase(vue, q, r);
  if (!type) return lignes;
  const t = etat.regles.cases[type];
  const h = hauteurCase(etat.carte, q, r);
  if (type !== 'sol') {
    const details = [];
    if (t.texteCouvert && t.texteCouvert !== 'aucun') details.push(`couvert ${t.texteCouvert}`);
    if (t.bloqueVue) details.push('cache la vue');
    if (t.textePassage) details.push(t.textePassage === 'libre' ? 'passage libre' : `passage : ${t.textePassage}`);
    lignes.push(`<strong>${t.nom[0].toUpperCase()}${t.nom.slice(1)}</strong> : ${details.join(', ')}`);
  }
  if (h > 0) {
    lignes.push(`<strong>Étage de ${h} m</strong> : on voit par-dessus les obstacles bas ; y monter sans échelle demande un test d'Initiative, en sauter aussi (une chute fait ${etat.regles.combat.chute.coups} coups de Force ${h}, sans armure).`);
  }
  if (aUneEchelle(etat.carte, q, r)) lignes.push(`<strong>Échelle</strong> : on monte et on descend sans test (${h || etat.regles.etage} m de mouvement).`);
  if (vue.brouillard?.has(`${q},${r}`)) lignes.push('<strong>Fumée</strong> : personne ne voit à travers ni ne tire dedans, sauf au contact.');
  const piege = Q.piegeSur(etat, q, r);
  if (piege) lignes.push('<strong>Piège à loup</strong> : caché aux ennemis ; le premier qui y passe s\'arrête et tombe à terre.');
  const finTerrain = [...(etat.terrain?.murs ?? []), ...(etat.terrain?.brouillard ?? [])].find((o) => o.cases.some((c) => c.q === q && c.r === r))?.fin;
  if (finTerrain) lignes.push(`<span class="discret">Disparaît au début du ${finTerrain.camp === 'joueurs' ? 'tour des joueurs' : 'tour des ennemis'} du round ${finTerrain.round}.</span>`);
  return lignes;
}

/** Où en est une capacité d'un champion, en quelques mots. */
export function etatCapacite(etat, u, id) {
  const d = K.disponibilite(etat, u, id);
  if (d.ok) return 'prête, utilisable maintenant';
  if (d.verrouillee) return 'verrouillée : se débloque avec la progression';
  if (d.passive) return 'passive : toujours active';
  return d.raison;
}

/** Une ligne lisible pour un effet en cours : « 📣 Cri de meute : +1 MV, +1 INI, jusqu'au round 3 ». */
export function texteEffet(etat, e) {
  const def = etat.regles.capacites?.[e.source];
  const nom = def ? `${def.icone} ${def.nom}` : e.source;
  const qui = (id) => Q.combattant(etat, id)?.nom ?? id;
  const fin = e.fin ? `, jusqu'au début du ${e.fin.camp === 'joueurs' ? 'tour des joueurs' : 'tour des ennemis'} du round ${e.fin.round}` : '';
  const quoi = {
    stat: texteMods(e.mods),
    riposte: 'une parade de plus, et chaque coup paré en rend un',
    marque: 'marqué : +1 pour le toucher, au tir comme au corps à corps',
    defi: `provoqué par ${qui(e.par)} : ne vise que lui s'il le peut`,
    garde: `gardé par ${qui(e.par)}`,
    entrave: 'entravé : ne bouge ni ne charge',
    saigne: `saigne : une touche de Force ${e.force} au début de ses ${e.restant} prochains tours`,
  }[e.type] ?? e.type;
  return `${nom} : ${quoi}${fin}`;
}
