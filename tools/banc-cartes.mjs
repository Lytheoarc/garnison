// Banc d'essai des cartes de combat : génère des centaines de cartes par lieu avec le générateur
// du jeu (src/core/generation.js, réglages de data/generation-cartes.json), par le même chemin qu'une
// vraie mission (taille selon le groupe, déploiement, objectifs), puis mesure ce qu'elles contiennent
// et signale celles qui posent problème, avec leur graine.
//
// Lancer : node tools/banc-cartes.mjs [nombre] [lieu] [--voir=graine]
//   nombre : cartes par lieu (300 par défaut) ;
//   lieu : un lieu ou un quartier de generation-cartes.json (« pont », « ruelles »…), tous sinon ;
//   --voir=graine : dessine en texte la carte d'une graine donnée par le banc (« pont-137 »).
//
// D'une carte à l'autre changent la graine, le nombre de champions (2 à 6, un suivant chacun) et
// le type de mission (récupération, chasse, défense, pillage) ; la ville se défend nue, avec sa
// palissade et sa tour de guet, puis avec ses murailles.

import { readFile } from 'node:fs/promises';
import { chargerDonnees } from '../src/core/donnees.js';
import { Tirage, graine as graineDe } from '../src/core/des.js';
import { cle, toutesLesCases, versAxial } from '../src/core/hex.js';
import { chemins, typeCase, hauteurCase } from '../src/core/carte.js';
import { relie } from '../src/core/generation.js';
import { creerMission } from '../src/core/mission.js';
import { offreSpeciale } from '../src/core/monde.js';

// Réglages propres au banc (pas des règles du jeu).
const VIDE_SOUS = 0.04; // presque vide : moins de 4 % de cases de décor (tout sauf du sol nu)
const BOUCHEE_SOUS = 0.5; // presque bouchée : moins de la moitié des cases atteintes depuis le départ des joueurs
const ENFERME_SOUS = 20; // enfermé : moins de 20 cases atteignables autour de soi (sinon « non relié »)
const ABSENT_SI_MOYENNE = 0.03; // élément du lieu absent : un type de case qui couvre d'ordinaire 3 % du lieu ou plus, et aucune case ici
const BUDGET = 100000; // mètres de marche : assez pour traverser n'importe quelle carte
const GRAINES_MONTREES = 8;
const LIT = new Set(['eau', 'eau-profonde', 'pont']); // les cases d'une rivière

const options = process.argv.slice(2).filter((a) => a.startsWith('--'));
const arguments_ = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const voir = options.find((o) => o.startsWith('--voir='))?.slice('--voir='.length) ?? null;
const NOMBRE = Math.max(1, Number(arguments_.find((a) => /^\d+$/.test(a)) ?? 300));
const LIEU = arguments_.find((a) => !/^\d+$/.test(a)) ?? null;

const donnees = await chargerDonnees((nom) => readFile(new URL(`../data/${nom}`, import.meta.url), 'utf8'));
const gen = donnees.generationCartes;
// Les lieux de la carte du monde, puis les quartiers en ruine.
const QUARTIERS = new Set(gen.quartiers.liste.map((k) => k.id));
const LIEUX = { ...gen.lieux, ...Object.fromEntries(gen.quartiers.liste.map((k) => [k.id, { nom: k.nom, ...k.carte }])) };
const TYPES = Object.keys(donnees.monde.types).filter((k) => !k.startsWith('_'));
const POINT = donnees.monde.objectifsSecondaires.liste.find((k) => k.condition === 'point') ?? null;
// Une campagne neuve, pour demander au moteur la carte de la ville défendue.
const CAMPAGNE = creerMission(donnees, { graine: 'banc-cartes' }).campagne;
const AUTRES_BATIMENTS = donnees.batiments.map((b) => b.id).filter((id) => !['palissade', 'murailles', 'tour-de-guet'].includes(id));
const VILLES = [
  { nom: 'sans défense', batiments: [] },
  { nom: 'palissade et tour de guet', batiments: ['palissade', 'tour-de-guet', ...AUTRES_BATIMENTS.slice(0, 4)] },
  { nom: 'murailles et tour de guet', batiments: ['murailles', 'tour-de-guet', ...AUTRES_BATIMENTS.slice(0, 10)] },
];

const pct = (x) => `${(x * 100).toFixed(1).replace('.', ',')} %`;
const moy = (liste) => liste.reduce((a, b) => a + b, 0) / Math.max(1, liste.length);
const etendue = (liste) => `${pct(moy(liste))} (de ${pct(Math.min(...liste))} à ${pct(Math.max(...liste))})`;

/**
 * La mission d'un lieu, telle que la carte du monde la proposerait (voir missionGeneree dans
 * src/core/monde.js) : la carte du lieu, le but du type de mission, une case à atteindre en objectif
 * secondaire pour vérifier qu'elle se pose à un endroit accessible.
 */
function definition(lieu, typeId) {
  const type = donnees.monde.types[typeId];
  const diff = donnees.monde.difficulte;
  const { nom, element: _e, ...carte } = LIEUX[lieu];
  return {
    id: `banc-${lieu}`, nom: `${type.nom} · ${nom}`, lieu: nom, objectif: type.objectif, difficulte: 1, effectifConseille: 4,
    ennemis: { bande: type.bande === 'monstre' ? Object.keys(donnees.monstres.liste)[0] : type.bande, budget: diff.budgetDeBase, reference: diff.reference, valeurChampion: diff.valeurChampion, valeurSuivant: diff.valeurSuivant },
    carte: { ...carte, deploiement: type.but?.type === 'tenir' ? 'defense' : carte.deploiement ?? 'face' },
    but: type.but ? { ...type.but, texte: type.objectif } : null,
    objectifSecondaire: POINT && POINT.types.includes(typeId) ? { ...POINT } : null,
    recompense: { ecus: 0, butinParEnnemi: 'D6', ressources: {} },
  };
}

/** La carte numéro `i` d'un lieu : l'état de combat que le jeu créerait, et ce qui a servi à la faire. */
function monter(lieu, i) {
  const graine = `${lieu}-${i}`;
  const champions = 2 + (i % 5);
  let typeId = TYPES[Math.floor(i / 5) % TYPES.length];
  let variante = '';
  let def;
  if (lieu === 'ville') {
    const ville = VILLES[Math.floor(i / 5) % VILLES.length];
    const campagne = structuredClone(CAMPAGNE);
    campagne.ville.batiments = Object.fromEntries(ville.batiments.map((id) => [id, 1]));
    typeId = donnees.monde.defense.type;
    variante = ville.nom;
    def = offreSpeciale(new Tirage(graineDe(graine)), donnees, campagne, { type: typeId, lieu: 'ville' });
  } else def = definition(lieu, typeId);
  const etat = creerMission(donnees, { definition: def, graine, champions, suivants: 1 });
  return { graine, champions, typeId, variante, def, etat };
}

/** Mesure une carte et relève ses problèmes. L'accessibilité vient du moteur : `chemins` et `relie`. */
function examiner({ etat, def }) {
  const { carte, regles, bandes } = etat;
  const cases = toutesLesCases(carte);
  const total = cases.length;
  const types = {};
  const hauteurs = {};
  let marchables = 0;
  let decor = 0;
  for (const k of cases) {
    const type = typeCase(carte, k.q, k.r);
    const h = hauteurCase(carte, k.q, k.r);
    types[type] = (types[type] ?? 0) + 1 / total;
    hauteurs[h] = (hauteurs[h] ?? 0) + 1 / total;
    if (regles.cases[type].cout != null) marchables += 1;
    if (type !== 'sol' || h > 0) decor += 1;
  }

  // Les zones où l'on peut aller à pied, calculées par le moteur depuis un combattant, à la demande.
  const zones = [];
  const zoneDe = (k) => {
    let zone = zones.find((z) => z.has(cle(k.q, k.r)));
    if (!zone) {
      zone = chemins(carte, regles, k, BUDGET);
      zones.push(zone);
    }
    return zone;
  };
  const problemes = new Set();
  const joueurs = etat.combattants.filter((u) => u.camp === 'joueurs');
  const ennemis = etat.combattants.filter((u) => u.camp === 'ennemis');
  const places = (liste) => liste.filter((u) => Number.isInteger(u.q) && Number.isInteger(u.r));
  if (places(joueurs).length < joueurs.length) problemes.add('pas assez de cases de départ pour les joueurs');
  if (places(ennemis).length < ennemis.length) problemes.add('pas assez de cases de départ pour les ennemis');
  // La zone principale : la plus grande de celles où se tient un joueur.
  const principale = places(joueurs).map(zoneDe).reduce((a, b) => (b.size > a.size ? b : a), new Map());
  const juger = (liste, qui) => {
    for (const u of places(liste)) {
      const zone = zoneDe(u);
      if (zone !== principale) problemes.add(`départ des ${qui} ${zone.size < ENFERME_SOUS ? 'enfermé' : 'non relié'}`);
    }
  };
  juger(joueurs, 'joueurs');
  juger(ennemis, 'ennemis');
  // Les objectifs : caisses ou coffres, case de l'objectif secondaire.
  const objectifs = [...etat.objets, ...(etat.objectif ? [etat.objectif] : [])];
  if (objectifs.some((o) => !principale.has(cle(o.q, o.r)))) problemes.add('objectif inaccessible');
  const voulus = Array.isArray(def.but?.nombre) ? def.but.nombre[0] : def.but?.nombre ?? 0;
  if (['caisses', 'coffres'].includes(def.but?.type) && etat.objets.length < voulus) problemes.add('objectif non posé (pas de case libre)');
  if (def.objectifSecondaire?.condition === 'point' && !etat.objectif) problemes.add('objectif non posé (pas de case libre)');
  // La garantie du générateur : un chemin praticable entre le groupe et chaque bord ennemi.
  for (const cible of [bandes.ennemis, bandes.ennemis2].filter(Boolean)) {
    if (!relie(carte, regles, { joueurs: bandes.joueurs, ennemis: cible })) problemes.add('camps non reliés');
  }
  const bloquantes = 1 - marchables / total;
  if (bloquantes > (def.carte.bloquantesMax ?? 0.3) + 1e-9) problemes.add('trop de cases bloquantes');
  if (decor / total < VIDE_SOUS) problemes.add('carte presque vide');
  if (principale.size / total < BOUCHEE_SOUS) problemes.add('carte presque bouchée');
  // La rivière va d'un bord à l'autre (une tour ou une bâtisse peut l'enjamber) et garde son pont.
  const riviere = def.carte.elements?.find((e) => e.riviere)?.riviere;
  if (riviere) {
    const colonnes = Array.from({ length: carte.largeur }, (_, c) => Array.from({ length: carte.hauteur }, (_x, l) => l * carte.largeur + c));
    if (!colonnes.every((k) => k.some((i) => LIT.has(carte.types[i]) || carte.h[i] > 0))) problemes.add('rivière coupée');
    if (riviere.profonde && !carte.types.includes('pont')) problemes.add('rivière profonde sans pont');
  }
  // Une maison laisse toujours des gravats derrière elle.
  if ((def.carte.batiments?.[0] ?? 0) > 0 && !types.ruine) problemes.add('aucune maison');
  return {
    largeur: carte.largeur, hauteur: carte.hauteur, types, hauteurs,
    marchable: marchables / total, atteinte: principale.size / total, decor: decor / total, problemes: [...problemes], principale,
  };
}

// ---------- Dessin d'une carte en texte ----------

const SIGNES = { sol: '.', arbre: 'a', rocher: 'o', muret: 'm', mur: '#', batiment: 'B', ruine: 'r', eau: '~', 'eau-profonde': 'w', glace: 'g', palissade: 'P', pont: '=', chemin: ':', roseaux: 'i', plancher: '_', etal: 'e', fontaine: 'F', terrasse: 't', toit: 'T', escalier: '/', cheminee: 'C', pilier: 'I', banc: 'b', tombe: '+', puits: 'U', statue: 'S', brasero: 'X' };

function dessiner(lieu, i) {
  const essai = monter(lieu, i);
  const mesure = examiner(essai);
  const { etat } = essai;
  const { carte } = etat;
  const marques = new Map();
  for (const o of [...etat.objets, ...(etat.objectif ? [etat.objectif] : [])]) marques.set(cle(o.q, o.r), '*');
  for (const u of etat.combattants) if (Number.isInteger(u.q)) marques.set(cle(u.q, u.r), u.camp === 'joueurs' ? 'J' : 'E');
  console.log(`${essai.graine} : ${LIEUX[lieu].nom}${essai.variante ? ` (${essai.variante})` : ''}, mission de type ${essai.typeId}, ${essai.champions} champions, carte de ${carte.largeur} m sur ${carte.hauteur} m.`);
  for (let l = 0; l < carte.hauteur; l++) {
    let ligne = l % 2 ? ' ' : '';
    for (let c = 0; c < carte.largeur; c++) {
      const k = versAxial(c, l);
      const type = typeCase(carte, k.q, k.r);
      const h = hauteurCase(carte, k.q, k.r);
      let signe = marques.get(cle(k.q, k.r)) ?? (h > 0 ? String(Math.min(9, h)) : SIGNES[type] ?? '?');
      // Une case où l'on pourrait marcher, mais que le groupe ne peut pas atteindre.
      if (!marques.has(cle(k.q, k.r)) && etat.regles.cases[type].cout != null && !mesure.principale.has(cle(k.q, k.r))) signe = '!';
      ligne += `${signe} `;
    }
    console.log(ligne);
  }
  console.log(`Légende : J joueur, E ennemi, * objectif, 1 à 9 hauteur en mètres, ! case où l'on pourrait marcher mais que le groupe ne peut pas atteindre, ${Object.entries(SIGNES).map(([t, s]) => `${s} ${etat.regles.cases[t]?.nom ?? t}`).join(', ')}.`);
  console.log(`Cases où l'on peut marcher : ${pct(mesure.marchable)} ; atteintes depuis le départ des joueurs : ${pct(mesure.atteinte)} ; décor : ${pct(mesure.decor)}.`);
  console.log(mesure.problemes.length ? `Problèmes : ${mesure.problemes.join(' ; ')}.` : 'Aucun problème relevé sur cette carte seule (un élément du lieu absent ne se voit qu\'en comparant toutes les cartes du lieu).');
}

// ---------- Le banc ----------

if (voir) {
  const m = voir.match(/^(.+)-(\d+)$/);
  if (!m || !LIEUX[m[1]]) {
    console.error(`Graine inconnue : « ${voir} ». Une graine du banc s'écrit lieu-numéro, par exemple pont-137.`);
    process.exit(1);
  }
  dessiner(m[1], Number(m[2]));
  process.exit(0);
}

if (LIEU && !LIEUX[LIEU]) {
  console.error(`Lieu inconnu : « ${LIEU} ». Lieux connus : ${Object.keys(LIEUX).join(', ')}.`);
  process.exit(1);
}
const lieux = LIEU ? [LIEU] : Object.keys(LIEUX);
console.log(`Banc d'essai des cartes : ${NOMBRE} cartes par lieu, ${lieux.length} lieu${lieux.length > 1 ? 'x' : ''}, groupes de 2 à 6 champions (un suivant chacun), types de mission : ${TYPES.join(', ')}.`);
console.log(`Seuils du banc : presque vide sous ${pct(VIDE_SOUS)} de décor, presque bouchée sous ${pct(BOUCHEE_SOUS)} de cases atteintes, enfermé sous ${ENFERME_SOUS} cases atteignables, élément du lieu absent quand un type de case qui couvre d'ordinaire ${pct(ABSENT_SI_MOYENNE)} du lieu ou plus manque tout à fait.\n`);

const bilan = [];
const t0 = Date.now();
for (const lieu of lieux) {
  const mesures = [];
  const parProbleme = new Map();
  let fautives = 0;
  for (let i = 0; i < NOMBRE; i++) {
    const essai = monter(lieu, i);
    const mesure = examiner(essai);
    mesures.push({ ...mesure, principale: null });
    if (mesure.problemes.length) fautives += 1;
    for (const p of mesure.problemes) parProbleme.set(p, [...(parProbleme.get(p) ?? []), essai.graine]);
  }
  const serie = (lire) => mesures.map(lire);
  // L'élément du lieu (rivière, falaises…) manque : un type de case courant dans ce lieu, absent d'une carte.
  // Un quartier mêle ses bâtisses au hasard : rien n'y est obligatoire.
  const courants = QUARTIERS.has(lieu) || LIEUX[lieu].elements?.some((e) => e.quartier) ? [] : [...new Set(mesures.flatMap((m) => Object.keys(m.types)))].filter((type) => type !== 'sol' && moy(serie((m) => m.types[type] ?? 0)) >= ABSENT_SI_MOYENNE);
  mesures.forEach((m, i) => {
    const absents = courants.filter((type) => !m.types[type]);
    if (absents.length && !m.problemes.length) fautives += 1;
    for (const type of absents) {
      const p = `élément du lieu absent : ${gen.cases[type]?.nom ?? type}`;
      m.problemes.push(p);
      parProbleme.set(p, [...(parProbleme.get(p) ?? []), `${lieu}-${i}`]);
    }
  });
  const largeurs = serie((m) => m.largeur);
  const profondeurs = serie((m) => m.hauteur);
  console.log(`== ${LIEUX[lieu].nom} (${lieu}) : ${NOMBRE} cartes, de ${Math.min(...largeurs)} à ${Math.max(...largeurs)} m de large, de ${Math.min(...profondeurs)} à ${Math.max(...profondeurs)} m de profondeur ==`);
  console.log('  Types de cases (part moyenne, de la plus petite à la plus grande) :');
  const types = [...new Set(mesures.flatMap((m) => Object.keys(m.types)))].sort((a, b) => moy(serie((m) => m.types[b] ?? 0)) - moy(serie((m) => m.types[a] ?? 0)));
  for (const type of types) console.log(`    ${(gen.cases[type]?.nom ?? type).padEnd(18)} ${etendue(serie((m) => m.types[type] ?? 0))}`);
  const hauteurs = [...new Set(mesures.flatMap((m) => Object.keys(m.hauteurs)))].map(Number).sort((a, b) => a - b);
  console.log(`  Hauteurs : ${hauteurs.map((h) => `${h} m ${etendue(serie((m) => m.hauteurs[h] ?? 0))}`).join(' ; ')}`);
  console.log(`  Cases où l'on peut marcher : ${etendue(serie((m) => m.marchable))}`);
  console.log(`  Cases atteintes depuis le départ des joueurs : ${etendue(serie((m) => m.atteinte))}`);
  console.log(`  Décor (tout sauf du sol nu) : ${etendue(serie((m) => m.decor))}`);
  if (!fautives) console.log('  Cartes à problème : aucune');
  else {
    console.log(`  Cartes à problème : ${fautives} sur ${NOMBRE} (${pct(fautives / NOMBRE)})`);
    for (const [p, graines] of [...parProbleme].sort((a, b) => b[1].length - a[1].length)) {
      console.log(`    ${p} : ${graines.length} (graines ${graines.slice(0, GRAINES_MONTREES).join(', ')}${graines.length > GRAINES_MONTREES ? ', …' : ''})`);
    }
  }
  console.log('');
  bilan.push({ lieu, marchable: moy(serie((m) => m.marchable)), atteinte: moy(serie((m) => m.atteinte)), decor: moy(serie((m) => m.decor)), fautives, parProbleme });
}

console.log('== Bilan ==');
console.log('Lieu | marchable | atteinte | décor | cartes à problème | problèmes');
for (const b of bilan) {
  console.log([b.lieu, pct(b.marchable), pct(b.atteinte), pct(b.decor), `${b.fautives} sur ${NOMBRE}`, [...b.parProbleme].map(([p, g]) => `${p} (${g.length})`).join(', ') || 'aucun'].join(' | '));
}
const totalFautives = bilan.reduce((t, b) => t + b.fautives, 0);
console.log(`\n${totalFautives} carte${totalFautives > 1 ? 's' : ''} à problème sur ${bilan.length * NOMBRE}, en ${((Date.now() - t0) / 1000).toFixed(1)} s. Pour en voir une : node tools/banc-cartes.mjs --voir=graine`);
