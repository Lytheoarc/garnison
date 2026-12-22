// Textes de l'interface : états, seuils de dés avec leur chance, issue du combat, terrain.
// Aucun tiret cadratin dans les textes affichés.

import * as R from '../core/regles.js';
import * as Q from '../core/requetes.js';
import * as K from '../core/capacites.js';
import { NOMS_PHASES } from '../core/combat.js';
import { voisins } from '../core/hex.js';
import { typeCase, hauteurCase, aUneEchelle } from '../core/carte.js';
import { texteMods } from '../core/effets.js';

export const ETATS = { debout: 'Debout', 'a-terre': 'À terre', sonne: 'Sonné', 'hors-de-combat': 'Hors de combat', enfui: 'Sorti de la carte' };
export const CAMPS = { joueurs: 'Tour des joueurs', ennemis: 'Tour des ennemis' };
export const RANGS = { chef: 'chef de bande', heros: 'héros', troupe: 'troupe' };
export const TITRES_CARAC = {
  MV: 'Mouvement', MEL: 'Mêlée', TIR: 'Tir', FOR: 'Force', ROB: 'Robustesse', PV: 'Points de vie', INI: 'Initiative', ATT: 'Attaques', SF: 'Sang-froid',
};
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
  'demi-tour': 'le groupe a fait demi-tour',
  'dernier-round': 'fin du dernier round',
  'caisses-rentrees': 'toutes les caisses sont rentrées',
  'camp-pille': 'le camp ennemi est pillé',
  'proie-abattue': 'la bête est abattue',
  'monstre-abattu': 'le monstre est tombé',
  'monstre-parti': 'le monstre s\'en va, blessé mais vivant',
  'proie-enfuie': 'la bête s\'est enfuie',
  'lieu-tenu': 'le lieu a tenu jusqu\'au dernier round',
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
    if (etat.carte.terrasses) lignes.push(`<strong>Terrasse à ${h} m</strong> : on passe d'un palier à l'autre à pied, sans test.`);
    else lignes.push(`<strong>Étage de ${h} m</strong> : on voit par-dessus les obstacles bas ; y monter sans échelle demande un test d'Initiative, en sauter aussi (une chute fait ${etat.regles.combat.chute.coups} coups de Force ${h}, sans armure).`);
    const { contact } = etat.regles.combat;
    if (h > contact.ecart) lignes.push(`<strong>Corps à corps</strong> : on ne frappe pas à plus de ${contact.ecart} m au-dessus ou au-dessous de soi, sauf d'un bout à l'autre d'une échelle.`);
    const { ecart } = etat.regles.combat.surplomb ?? {};
    if (h >= ecart) lignes.push(`<strong>Tir de haut</strong> : d'ici, le couvert de ceux qui sont ${ecart} m plus bas ne compte pas.`);
  }
  if (aUneEchelle(etat.carte, q, r)) {
    // Elle mène au palier le plus proche, comme on la voit dressée sur la carte.
    const ecarts = voisins(q, r).filter((v) => typeCase(etat.carte, v.q, v.r)).map((v) => Math.abs(hauteurCase(etat.carte, v.q, v.r) - h)).filter((e) => e > etat.regles.marche);
    lignes.push(`<strong>Échelle</strong> : on monte et on descend sans test (${ecarts.length ? Math.min(...ecarts) : h || etat.regles.etage} m de mouvement, ou tout le sien pour qui en a moins).`);
  }
  if (vue.brouillard?.has(`${q},${r}`)) lignes.push('<strong>Fumée</strong> : personne ne voit à travers ni ne tire dedans, sauf au contact.');
  const piege = Q.piegeSur(etat, q, r);
  if (piege) lignes.push('<strong>Piège à loup</strong> : caché aux ennemis ; le premier qui y passe s\'arrête et tombe à terre.');
  const chausse = (etat.terrain?.chausse ?? []).find((c) => c.q === q && c.r === r);
  if (chausse) lignes.push(`<strong>Chausse-trappes</strong> : ${chausse.surcout} m de plus pour les ennemis qui la traversent.`);
  if ((etat.terrain?.charges ?? []).some((c) => c.q === q && c.r === r)) lignes.push('<strong>Charge de poudre</strong> : saute au début du prochain tour des joueurs, une touche à chacun à 1 m, amis compris.');
  const finTerrain = [...(etat.terrain?.murs ?? []), ...(etat.terrain?.brouillard ?? [])].find((o) => o.cases.some((c) => c.q === q && c.r === r))?.fin;
  if (finTerrain) lignes.push(`<span class="discret">Disparaît au début du ${finTerrain.camp === 'joueurs' ? 'tour des joueurs' : 'tour des ennemis'} du round ${finTerrain.round}.</span>`);
  return lignes;
}

/** La limite d'une capacité : « recharge 3 rounds », « une fois par combat », « 3 fois par combat (encore 2) ». */
export function texteLimite(def, c = null) {
  if (def.limite === 'combat') {
    const fois = def.fois ?? 1;
    if (fois === 1) return 'une fois par combat';
    return `${fois} fois par combat${c ? ` (encore ${Math.max(0, fois - (c.utilisations ?? 0))})` : ''}`;
  }
  if (def.limite === 0) return 'à volonté';
  return def.limite ? `recharge ${def.limite} rounds` : '';
}

/** Où en est une capacité d'un champion, en quelques mots. */
export function etatCapacite(etat, u, id) {
  const d = K.disponibilite(etat, u, id);
  if (d.ok) return 'prête, utilisable maintenant';
  if (d.verrouillee) return 'verrouillée : se débloque sur une case de capacité (piste d\'expérience)';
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
    marque: 'marqué : +1 pour le toucher, au tir comme au corps à corps',
    provocation: `provoqué par ${qui(e.par)} : ne vise que lui s'il le peut`,
    garde: `gardé par ${qui(e.par)}`,
    entrave: 'entravé : ne bouge ni ne charge',
    'relance-sf': 'relance son prochain test de Sang-froid raté',
    'malus-toucher': `${e.valeur} pour toucher`,
    armure: `armure meilleure de ${e.valeur}`,
    inebranlable: 'ni renversé ni repoussé',
    camoufle: `camouflé : ni visé ni chargé à plus de ${e.valeur ?? 6} m`,
    esquive: `esquive le premier coup ou tir qui le touche sur ${e.valeur ?? 4}+`,
    'sans-charge': 'ne peut pas charger',
    'sans-course': 'ne peut pas courir',
    'sans-tir': 'harcelé : ne peut pas tirer',
    'sans-armure': 'armure arrachée : aucune sauvegarde',
    bulle: 'la prochaine blessure est annulée',
    effroi: `effrayé par ${qui(e.par)} : ne le charge pas, -1 pour le toucher`,
    garrot: 'mis hors de combat, il reste à terre (une fois)',
    courage: 'réussit d\'office ses tests de Sang-froid',
    vision: 'relance son prochain jet pour toucher raté',
    desarme: 'désarmé : se bat à mains nues',
    'frappe-vive': 'une seule frappe, à son Initiative + D6',
    condamne: `condamné : +${e.valeur} pour le blesser`,
    tranchant: `lames enduites : +${e.valeur} pour blesser au corps à corps`,
    bete: 'métamorphosé : ne tire pas, n\'utilise pas ses autres capacités',
  }[e.type] ?? e.type;
  return `${nom} : ${quoi}${fin}`;
}
