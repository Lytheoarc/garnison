// Mise en place d'une mission de combat : règles recopiées dans l'état, carte, groupe (un champion
// par siège de joueur et ses suivants), bande ennemie et déploiement. Tout le hasard passe par la
// graine de la partie.

import { graine as graineDe, Tirage } from './des.js';
import { lireListe, lireRegles, CARACTERISTIQUES } from './donnees.js';
import { baseDe } from './ameliorations.js';
import { normaliserTypes, typeCase, hauteurCase, chemins } from './carte.js';
import { genererCarte, positionsDeploiement } from './generation.js';
import { toutesLesCases, versAxial, cle, distance } from './hex.js';
import { VERSION_ETAT, tourVide, demarrer } from './combat.js';
import { preparerCapacites, capacitesDeDepart, capacitesEnCombat } from './capacites.js';
import { recalculerProfil } from './effets.js';
import { creerCampagne, partants, profilDeMission } from './campagne.js';
import { bandeDe, budgetDEscorte, profilDuMonstre, etatDuMonstre, reglesDesMonstres } from './monstres.js';
import { saisonDe } from './saisons.js';
import { atoutsDesCodes, atout, aAtout } from './atouts.js';
import { joueursDesPersonnages } from './sieges.js';
import { rivalDe, ligneDuRival, portrait } from './rivaux.js';
import { bonusPossibles, lireChoix } from './creation.js';

/** « deux-mains ; tirs:2:9 » → { 'deux-mains': [], tirs: ['2', '9'] }. */
function lireCodes(texte) {
  return Object.fromEntries(lireRegles(texte).map(({ code, args }) => [code, args]));
}

/** Les règles utiles au combat, recopiées dans l'état pour que le moteur reste pur. */
export function preparerRegles(donnees) {
  const g = donnees.generationCartes;
  const objets = (lignes, champs) => Object.fromEntries(lignes.map((l) => [
    l.id, { ...Object.fromEntries(champs.map((c) => [c, l[c]])), base: baseDe(l.id), codes: lireCodes(l.codes) },
  ]));
  return {
    combat: donnees.combat,
    cases: normaliserTypes(g.cases),
    etage: g.etage,
    marche: g.marche,
    hauteurDesYeux: donnees.combat.hauteurDesYeux,
    deploiement: g.deploiement,
    armes: objets(donnees.armes, ['id', 'nom', 'type', 'portee', 'force', 'regles']),
    armures: objets(donnees.armures, ['id', 'nom', 'sauvegarde', 'bonus', 'regles']),
    objets: objets(donnees.objets ?? [], ['id', 'nom', 'effet']),
    monstres: reglesDesMonstres(donnees),
    capacites: preparerCapacites([...(donnees.capacites ?? []), ...(donnees.actions ?? [])]),
    creatures: Object.fromEntries((donnees.creatures ?? []).map((c) => [
      c.id, { id: c.id, nom: c.nom, profil: profilDe(c), equipement: lireListe(c.equipement), regles: c.regles },
    ])),
  };
}

/** Côté de la carte selon le nombre de joueurs, c'est-à-dire de champions. */
export function coteDeCarte(generation, nombre) {
  const ligne = generation.taille.find((t) => t.joueurs.includes(nombre));
  if (ligne) return ligne.cote;
  return nombre < generation.taille[0].joueurs[0] ? generation.taille[0].cote : generation.taille.at(-1).cote;
}

/** Valeur d'un groupe pour le budget de menace : un champion, qui a ses capacités, compte plus qu'un suivant. */
function valeurDuGroupe(mission, { champions, suivants }) {
  return champions * mission.ennemis.valeurChampion + suivants * mission.ennemis.valeurSuivant;
}

/**
 * Budget de menace d'une mission pour un groupe { champions, suivants } (suivants : leur nombre
 * total). Le budget des données vaut pour le groupe de référence ; il suit la valeur du groupe.
 */
export function budgetDeMenace(mission, groupe) {
  const reference = valeurDuGroupe(mission, mission.ennemis.reference);
  return Math.round((mission.ennemis.budget * valeurDuGroupe(mission, groupe)) / reference);
}

/** Comportement d'IA sans accent : « bête » → « bete ». */
const sansAccent = (texte) => String(texte ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * Compose une bande ennemie (data/bandes.json) : le chef, les minimums de chaque type, puis des
 * figurines tirées selon leur poids, tant que le budget, le maximum de chaque type et la taille
 * de la bande le permettent. Rend les lignes d'ennemis (avec leur rang) et la menace dépensée.
 * `meneur` : la ligne d'un ennemi juré, qui prend la place du chef.
 */
export function composerBande(t, donnees, bande, budget, meneur = null) {
  const ligne = (id) => {
    const e = donnees.ennemis.find((x) => x.id === id);
    if (!e) throw new Error(`ennemi inconnu : ${id}`);
    return e;
  };
  const liste = [{ ligne: meneur ?? ligne(bande.chef), rang: 'chef', ordre: -1 }];
  let depense = liste[0].ligne.menace;
  const compte = {};
  const ajouter = (type) => {
    const l = ligne(type.id);
    liste.push({ ligne: l, rang: type.role, ordre: bande.types.indexOf(type) });
    depense += l.menace;
    compte[type.id] = (compte[type.id] ?? 0) + 1;
  };
  const auHasard = (possibles) => {
    let tirage = t.entre(1, possibles.reduce((somme, p) => somme + p.poids, 0));
    return possibles.find((p) => (tirage -= p.poids) <= 0);
  };
  for (const type of bande.types) for (let i = 0; i < type.min; i++) ajouter(type);
  while (liste.length < bande.maxFigurines) {
    const possibles = bande.types.filter((type) => (compte[type.id] ?? 0) < type.max && depense + ligne(type.id).menace <= budget);
    if (!possibles.length) break;
    ajouter(auHasard(possibles));
  }
  // Bande pleine : le reste du budget l'améliore. La figurine la moins chère (au-delà des minimums)
  // cède sa place à une plus chère, tant que le budget et les maximums le permettent.
  while (liste.length >= bande.maxFigurines) {
    const typeDe = (x) => bande.types.find((type) => type.id === x.ligne.id);
    const cedables = liste.filter((x) => x.rang !== 'chef' && compte[x.ligne.id] > typeDe(x).min);
    if (!cedables.length) break;
    const moinsChere = cedables.reduce((m, x) => (x.ligne.menace < m.ligne.menace ? x : m));
    const possibles = bande.types.filter((type) => (compte[type.id] ?? 0) < type.max
      && ligne(type.id).menace > moinsChere.ligne.menace
      && depense - moinsChere.ligne.menace + ligne(type.id).menace <= budget);
    if (!possibles.length) break;
    liste.splice(liste.indexOf(moinsChere), 1);
    compte[moinsChere.ligne.id] -= 1;
    depense -= moinsChere.ligne.menace;
    ajouter(auHasard(possibles));
  }
  liste.sort((a, b) => a.ordre - b.ordre);
  return { ennemis: liste.map(({ ligne: l, rang }) => ({ ...l, rang })), depense };
}

export const profilDe = (ligne) => Object.fromEntries(CARACTERISTIQUES.map((c) => [c, ligne[c]]));

/** Le duel : le meneur de la bande, seul face au personnage choisi. */
function duelliste(donnees, bande) {
  const chef = donnees.ennemis.find((x) => x.id === bande.chef);
  return { ennemis: [{ ...chef, rang: 'chef' }], depense: chef.menace };
}

/**
 * Une recrue : un archétype commun, +1 à une caractéristique tirée au hasard (sans dépasser
 * le maximum de son peuple), un nom (le surnom se gagne, voir noms.js), l'équipement de départ.
 * `visage` fixe son apparence : elle ne change pas quand on le renomme. `choix` : ce que le joueur
 * a choisi à la création (creation.js, lireChoix) ; les dés se lancent quand même, pour que la suite
 * de la partie ne dépende pas de ses choix.
 */
export function creerRecrue(t, donnees, archetype, pris = { prenoms: new Set() }, choix = null) {
  const profil = profilDe(archetype);
  const possibles = bonusPossibles(donnees, archetype);
  const tire = possibles.length ? t.choisir(possibles) : null;
  const bonus = possibles.includes(choix?.bonus) ? choix.bonus : tire;
  if (bonus) profil[bonus] += 1;
  const libres = (liste, deja) => {
    const reste = liste.filter((x) => !deja.has(x));
    return reste.length ? reste : liste;
  };
  const prenom = t.choisir(libres(donnees.noms.prenoms, pris.prenoms));
  pris.prenoms.add(prenom);
  return {
    nom: choix?.nom || prenom, surnom: '', visage: `${prenom}|${archetype.id}`, archetype: archetype.id, metier: archetype.nom, profil, bonus, equipement: lireListe(archetype.equipement),
    ...(choix ? { traitsChoisis: choix.traits, ...(choix.apparence ? { apparence: choix.apparence } : {}) } : {}),
  };
}

function combattantDe(base, champs) {
  return {
    ...base, ...champs,
    base: { ...base.profil },
    pv: base.profil.PV, etat: 'debout', fuite: false, parades: 0, effets: [], capaciteCeTour: false, tour: tourVide(),
  };
}

/**
 * Le combattant d'un personnage de campagne, pour une mission : son profil de mission (traits,
 * blessures, saison), des copies de ses listes, et sa place. `campagne` : null hors campagne.
 * Sert au déploiement, et aux renforts qui arrivent en cours de mission.
 */
export function combattantDeCampagne(t, donnees, regles, campagne, p, place, notes = []) {
  const { profil, atouts, notes: siennes } = profilDeMission(t, donnees, p);
  notes.push(...siennes);
  const porte = (code) => p.equipement.some((id) => lireRegles(donnees.armures.find((k) => k.id === id)?.codes).some((r) => r.code === code));
  // Une armure lourde et un bouclier ralentissent, sauf avec Jambes solides.
  if (porte('lourde') && porte('bouclier') && !atouts['jambes-solides']) {
    for (const [k, v] of Object.entries(donnees.combat.armureLourdeEtBouclier)) if (k in profil) profil[k] = Math.max(1, profil[k] + v);
  }
  // L'été, la chaleur pèse sous une armure lourde.
  const ete = campagne ? saisonDe(donnees, campagne.numero).def.armureLourde : null;
  if (ete && porte('lourde')) {
    for (const [k, v] of Object.entries(ete)) profil[k] = Math.max(1, profil[k] + v);
    notes.push(`${p.nom} : chaleur de l'été sous l'armure lourde, ${Object.entries(ete).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  }
  const capacites = capacitesEnCombat(regles, p);
  // Des copies : le combattant ne partage aucun tableau avec son personnage de campagne.
  const c = combattantDe({ nom: p.nom, surnom: p.surnom, visage: p.visage, ...(p.apparence ? { apparence: p.apparence } : {}), archetype: p.archetype, metier: p.metier, profil, bonus: p.bonus, equipement: [...p.equipement] }, {
    id: p.id, camp: 'joueurs', joueur: p.joueur, siege: p.siege, comportement: null, role: p.role,
    ...(p.role === 'suivant' ? { champion: p.champion } : {}),
    ...(capacites ? { capacites } : {}),
    atouts, xp: p.xp, competences: [...p.competences], traits: [...p.traits], sequelles: p.sequelles.map((k) => ({ ...k })), familier: p.familier,
    ...place,
  });
  if (c.capacites) recalculerProfil(c, regles);
  return c;
}

/** Archétypes qui ont des capacités de champion, dans l'ordre du tableau des archétypes. */
export function archetypesDeChampion(donnees, regles) {
  const avec = new Set(Object.values(regles.capacites).map((c) => c.archetype));
  return donnees.archetypes.filter((a) => avec.has(a.id));
}

/** « sergent, chasseur », ['sergent', 'chasseur'] ou des personnages créés → liste de choix ; un nombre → null. */
function listeDeChoix(donnees, regles, demande) {
  if (Array.isArray(demande)) return demande.map((k) => lireChoix(donnees, regles, k));
  if (typeof demande === 'string' && /[a-z]/i.test(demande)) return listeDeChoix(donnees, regles, demande.split(',').map((x) => x.trim()).filter(Boolean));
  return null;
}

/**
 * Crée l'état de combat d'une mission. Options :
 * - graine ;
 * - campagne : les personnages qui durent d'une mission à l'autre ; sans elle, une campagne
 *   neuve est créée avec les options qui suivent ;
 * - champions : leur nombre (1 à 6, un par siège de joueur), la liste de leurs archétypes
 *   (« sergent, chasseur, hasard ») ou les personnages créés par les joueurs (creation.js,
 *   lireChoix) ; `personnages` est l'ancien nom de cette option ;
 * - suivants : suivants par champion (0 à 2, 1 au premier combat) ;
 * - toutes : les champions ont toutes leurs capacités (essais) ;
 * - mission : identifiant dans data/missions.json ;
 * - joueurs : humains qui se partagent les champions.
 */
export function creerMission(donnees, options = {}) {
  // Une mission écrite à la main (missions.json) ou tirée sur la carte du monde (options.definition).
  const idMission = options.definition?.id ?? options.mission ?? options.campagne?.mission ?? 'mission-1';
  const m = options.definition ?? donnees.missions[idMission];
  if (!m) throw new Error(`mission inconnue : ${idMission}`);
  const {
    graine = 'garnison',
    suivants = 1,
    toutes = false,
    joueurs = [{ id: 'j1', nom: 'Joueur 1' }],
  } = options;
  const demande = options.champions ?? options.personnages ?? m.effectifConseille;
  const t = new Tirage(graineDe(graine));
  const regles = preparerRegles(donnees);
  const pool = archetypesDeChampion(donnees, regles);
  const voulus = listeDeChoix(donnees, regles, demande);
  const nombre = options.campagne
    ? new Set(partants(options.campagne).map((p) => p.siege)).size || 1
    : Math.max(1, Math.min(6, voulus ? voulus.length : Number(demande) || m.effectifConseille));
  const parChampion = Math.max(0, Math.min(2, Number(suivants) || 0));

  // La carte : sa taille suit le groupe, le lieu (plus large, plus profond) et un peu de hasard ;
  // une taille donnée (petits combats, duel) passe telle quelle.
  const gen = donnees.generationCartes;
  const mc = m.carte ?? {};
  const base = coteDeCarte(gen, nombre);
  const pourcent = (v) => (Array.isArray(v) ? t.entre(Math.round(v[0] * 100), Math.round(v[1] * 100)) / 100 : 1);
  const fixe = (v) => (Array.isArray(v) ? t.entre(v[0], v[1]) : v);
  const distanceCamps = mc.distance ?? regles.deploiement.distanceEntreCamps;
  const hauteurMin = 2 * regles.deploiement.profondeur + distanceCamps + 1;
  const largeur = mc.largeur != null ? fixe(mc.largeur) : Math.round(base * (mc.echelleLargeur ?? 1) * pourcent(gen.variation?.largeur));
  const hauteur = mc.hauteur != null ? fixe(mc.hauteur) : Math.max(hauteurMin, Math.round(base * (mc.echelleProfondeur ?? 1) * pourcent(gen.variation?.profondeur)));
  const { carte, bandes } = genererCarte(t, { ...mc, largeur, hauteur, distance: distanceCamps }, regles);
  const campagne = options.campagne ? structuredClone(options.campagne) : nouvelleCampagne();
  function nouvelleCampagne() {
  // Archétypes tirés sans doublon tant que possible : les champions d'abord parmi les classes à
  // capacités (un archétype demandé est pris tel quel), puis les suivants parmi tous les archétypes.
  const sacs = { champions: [], suivants: [] };
  const tirer = (nom) => {
    if (!sacs[nom].length) sacs[nom] = nom === 'suivants' ? [...donnees.archetypes] : [...pool];
    return sacs[nom].splice(t.entre(0, sacs[nom].length - 1), 1)[0];
  };
  const archetypes = [];
  for (let i = 0; i < nombre; i++) {
    const voulu = pool.find((a) => a.id === voulus?.[i].archetype);
    if (voulu) sacs.champions = (sacs.champions.length ? sacs.champions : [...pool]).filter((a) => a !== voulu);
    archetypes.push(voulu ?? null);
  }
  for (let i = 0; i < nombre; i++) archetypes[i] ??= tirer('champions');
    const pris = { prenoms: new Set((voulus ?? []).map((k) => k.nom).filter(Boolean)) };
    const groupe = archetypes.map((a, i) => {
      const champion = creerRecrue(t, donnees, a, pris, voulus?.[i]);
      const siens = [];
      for (let k = 0; k < parChampion; k++) siens.push(creerRecrue(t, donnees, tirer('suivants'), pris));
      return { champion, suivants: siens };
    });
    return creerCampagne(t, donnees, regles, groupe, { joueurs, toutes, graine, mission: idMission, fondee: !m.fondation });
  }

  // Le groupe : les personnages libres de la campagne, avec leur profil et leurs atouts de mission.
  const groupe = partants(campagne).filter((p) => !options.seulement || options.seulement.includes(p.id));
  const champions = groupe.filter((p) => p.role === 'champion').length;

  // La bande ennemie, payée sur un budget de menace qui suit la valeur du groupe.
  const bande = bandeDe(donnees, m.ennemis.bande);
  if (!bande) throw new Error(`bande inconnue : ${m.ennemis.bande}`);
  const budget = budgetDeMenace(m, { champions, suivants: groupe.length - champions });
  // Un duel : le meneur de la bande, seul.
  const rival = m.petit ? null : rivalDe(campagne, m.ennemis.rival);
  const { ennemis, depense } = m.duel ? duelliste(donnees, bande) : composerBande(t, donnees, bande, bande.monstre ? budgetDEscorte(donnees, bande.monstre, budget) : budget, rival && ligneDuRival(donnees, rival));

  // Déploiement : face à face, ou en défense le groupe au centre et l'ennemi par deux bords.
  const placesJoueurs = bandes.ennemis2
    ? positionsDeploiement(carte, regles, [bandes.joueurs[0] + 1, bandes.joueurs[0], bandes.joueurs[1]], groupe.length)
    : positionsDeploiement(carte, regles, [bandes.joueurs[0], bandes.joueurs[0] + 1, bandes.joueurs[1]], groupe.length);
  const moitie = bandes.ennemis2 ? Math.ceil(ennemis.length / 2) : ennemis.length;
  const placesEnnemis = [
    ...positionsDeploiement(carte, regles, [bandes.ennemis[1], bandes.ennemis[1] - 1, bandes.ennemis[0]], moitie),
    ...(bandes.ennemis2 ? positionsDeploiement(carte, regles, [bandes.ennemis2[0], bandes.ennemis2[0] + 1, bandes.ennemis2[1]], ennemis.length - moitie) : []),
  ];

  const combattants = [];
  const notes = [];
  groupe.forEach((p, n) => {
    combattants.push(combattantDeCampagne(t, donnees, regles, options.campagne ? campagne : null, p, placesJoueurs[n], notes));
  });
  // Les quêtes plus relevées ont des ennemis plus aguerris (monde.json, paliers, renfort).
  const renfort = atoutsDesCodes(m.ennemis.renfort ?? '').profil;
  const compte = (id) => ennemis.filter((e) => e.id === id).length;
  const numeros = {};
  ennemis.forEach((e, i) => {
    const colosse = bande.monstre === e.id;
    const profil = colosse ? profilDuMonstre(donnees, e, profilDe(e), budget, renfort, m.palier)
      : Object.fromEntries(Object.entries(profilDe(e)).map(([k, v]) => [k, v + (renfort[k] ?? 0)]));
    numeros[e.id] = (numeros[e.id] ?? 0) + 1;
    const nomEnnemi = compte(e.id) > 1 ? `${e.nom} ${numeros[e.id]}` : e.nom;
    combattants.push(combattantDe({
      nom: nomEnnemi, surnom: e.surnom ?? '', archetype: e.id, metier: e.faction,
      profil, bonus: null, equipement: lireListe(e.equipement),
    }, { id: `e${i + 1}`, camp: 'ennemis', joueur: null, comportement: sansAccent(e.comportement), rang: e.rang, atouts: { ...atoutsDesCodes(e.codes).atouts, ...e.atouts }, ...(e.rival ? { rival: e.rival } : {}), ...(colosse ? { monstre: etatDuMonstre(donnees, e.id, profil.PV, m.palier) } : {}), ...placesEnnemis[i] }));
  });

  // Règle spéciale de la mission : la boue ou le gel ralentissent tous les combattants.
  if (m.regle?.mv) {
    for (const u of combattants) {
      u.profil.MV = Math.max(1, u.profil.MV + m.regle.mv);
      if (u.base) u.base.MV = Math.max(1, u.base.MV + m.regle.mv);
    }
  }
  // Peur du noir : la nuit, la main tremble.
  if (m.regle?.id === 'nuit') {
    for (const u of combattants.filter((k) => aAtout(k, 'nuit-mel'))) {
      for (const profil of [u.profil, u.base]) profil.MEL = Math.max(1, profil.MEL + atout(u, 'nuit-mel'));
      notes.push(`${u.nom} : peur du noir, ${atout(u, 'nuit-mel')} MÊL`);
    }
  }
  // Cases libres et praticables pour poser un objectif : du côté de l'ennemi, ou dans son camp.
  const prises = new Set(combattants.map((u) => cle(u.q, u.r)));
  const dans = (r, [a, b]) => r >= a && r <= b;
  const milieu = (b) => (b[0] + b[1]) / 2;
  // Rien ne se pose là où le groupe ne peut pas aller (une ruine sans brèche, un fond de mine).
  const atteintes = placesJoueurs.length ? chemins(carte, regles, placesJoueurs[0], 1e5) : new Map();
  const praticable = (k) => {
    if (!atteintes.has(cle(k.q, k.r))) return false;
    const type = typeCase(carte, k.q, k.r);
    return type && regles.cases[type]?.cout != null && !prises.has(cle(k.q, k.r)) && (carte.terrasses || hauteurCase(carte, k.q, k.r) === 0);
  };
  const cotEnnemi = () => {
    const libres = toutesLesCases(carte).filter((k) => praticable(k) && !dans(k.r, bandes.ennemis) && !dans(k.r, bandes.joueurs));
    const cote = libres.filter((k) => Math.abs(k.r - milieu(bandes.ennemis)) < Math.abs(k.r - milieu(bandes.joueurs)));
    return cote.length ? cote : libres;
  };
  // Les quelques cases libres les plus proches du milieu du champ de bataille.
  const auCentre = () => {
    const c = versAxial(Math.floor(carte.largeur / 2), Math.round((milieu(bandes.joueurs) + milieu(bandes.ennemis)) / 2));
    return toutesLesCases(carte).filter(praticable).sort((a, b) => distance(a, c) - distance(b, c)).slice(0, 4);
  };
  const poserSur = (liste) => {
    if (!liste.length) return null;
    const k = t.choisir(liste);
    prises.add(cle(k.q, k.r));
    return k;
  };
  // Objectif secondaire à atteindre : une case marquée, du côté de l'ennemi sauf si la mission la veut au centre.
  let objectif = null;
  if (m.objectifSecondaire?.condition === 'point') {
    const k = poserSur(m.objectifSecondaire.place === 'centre' ? auCentre() : cotEnnemi());
    if (k) objectif = { id: m.objectifSecondaire.id, nom: m.objectifSecondaire.nom, q: k.q, r: k.r, atteint: false };
  }
  // Objectif principal du type de mission : caisses à ramener, coffres à piller dans le camp ennemi,
  // proie à abattre (le meneur de la bande), lieu à tenir.
  const but = m.but ? { ...m.but } : null;
  const objets = [];
  if (but?.type === 'caisses' || but?.type === 'coffres') {
    const n = fixe(but.nombre ?? 3);
    for (let i = 0; i < n; i++) {
      const pres = but.type === 'coffres'
        ? toutesLesCases(carte).filter((k) => praticable(k) && Math.abs(k.r - milieu(bandes.ennemis)) <= 3 && !objets.some((o) => Math.abs(o.q - k.q) + Math.abs(o.r - k.r) < 4))
        : cotEnnemi().filter((k) => !objets.some((o) => Math.abs(o.q - k.q) + Math.abs(o.r - k.r) < 4));
      const k = poserSur(pres);
      if (k) objets.push({ id: `${but.type}${i + 1}`, genre: but.type === 'caisses' ? 'caisse' : 'coffre', q: k.q, r: k.r, etat: but.type === 'caisses' ? 'au-sol' : 'ferme', porteur: null });
    }
  }
  // Les tas de matériaux à charger en passant, un peu partout entre les deux camps.
  const tas = [];
  const cfgTas = donnees.monde.tas;
  for (let i = m.palier && !m.petit && !m.duel ? fixe(cfgTas.parPalier[m.palier]) : 0; i > 0; i--) {
    const k = poserSur(toutesLesCases(carte).filter((c) => praticable(c) && !dans(c.r, bandes.joueurs) && ![...objets, ...tas].some((o) => distance(o, c) < cfgTas.ecart)));
    if (!k) break;
    const ressource = t.choisir(Object.entries(cfgTas.poids).flatMap(([r, n]) => Array(n).fill(r)));
    tas.push({ id: `tas${tas.length + 1}`, ressource, n: Math.round(t.entre(...cfgTas.quantites[ressource]) / 10) * 10, q: k.q, r: k.r, etat: 'au-sol' });
  }
  if (but?.type === 'proie') {
    const chef = combattants.find((u) => u.camp === 'ennemis' && u.rang === 'chef') ?? combattants.find((u) => u.camp === 'ennemis');
    if (chef) chef.proie = true;
  }

  const etat = {
    version: VERSION_ETAT,
    graine: String(graine),
    mode: 'combat',
    campagne,
    notesDepart: notes,
    alea: t.alea,
    mission: {
      id: idMission, nom: m.nom, lieu: m.lieu, objectif: m.objectif, difficulte: m.difficulte,
      effectifConseille: m.effectifConseille, recompense: m.recompense,
      fondation: Boolean(m.fondation), petit: Boolean(m.petit), roundsMax: m.roundsMax ?? null, lieuId: m.lieuId ?? null, typeId: m.typeId ?? null, palier: m.palier ?? null, xpObjectif: m.xpObjectif ?? 0, partEnDefaite: cfgTas.partEnDefaite,
      bande: { id: m.ennemis.bande, nom: bande.nom, deroute: bande.deroute ?? null, ...(bande.monstre ? { monstre: bande.monstre } : {}) }, menace: { budget, depense },
      regle: m.regle ?? null, objectifSecondaire: m.objectifSecondaire ?? null, duel: Boolean(m.duel),
      // L'ennemi juré qui mène la bande, en une phrase.
      rival: rival ? portrait(donnees, campagne, rival) : null,
      // Palissade niveau 2 en défense de la ville : les assaillants qui chargent perdent leur bonus.
      pieux: Boolean(m.pieux),
    },
    objectif, but, objets, tas, zoneDepart: bandes.joueurs,
    regles,
    carte,
    bandes,
    terrain: { murs: [], brouillard: [], pieges: [] },
    // Les joueurs du combat : ceux qui mènent un des partants (les sièges du salon, étape 7).
    joueurs: joueursDesPersonnages(groupe, campagne, joueurs.map((j) => ({ id: j.id, nom: j.nom }))),
    combattants,
    round: 1,
    camp: 'joueurs',
    phase: 'recuperation',
    attente: 'auto',
    file: [],
    choix: null,
    prets: {},
    replis: {},
    butin: 0,
    issue: null,
  };
  return demarrer(etat);
}
