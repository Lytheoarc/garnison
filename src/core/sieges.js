// Sièges de joueurs (étape 7) : chaque siège est un champion et ses suivants. Le salon dit quel
// joueur tient quel siège ; cette action de l'hôte le reporte partout dans l'état : campagne,
// personnages, combattants, liste des joueurs du combat, « Prêt », replis et choix en attente.
// Aucune règle de combat ne change : le moteur refusait déjà qu'un joueur mène le personnage d'un autre.

const NOM_MAX = 24;

/** Nom de joueur affichable : texte court, sans balise. */
export function nettoyerNom(nom, defaut = 'Joueur') {
  const n = String(nom ?? '').replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, NOM_MAX);
  return n || defaut;
}

/** Le nom d'un joueur d'après la campagne (ou la liste du combat), sinon « Joueur n ». */
export function nomDuJoueur(etat, id) {
  const j = etat.campagne?.joueurs?.find((k) => k.id === id) ?? etat.joueurs?.find((k) => k.id === id);
  return j?.nom ?? (/^j(\d+)$/.test(String(id)) ? `Joueur ${String(id).slice(1)}` : 'Joueur');
}

/**
 * Le nom à afficher pour un siège : celui de son joueur quand plusieurs joueurs se partagent les
 * sièges (partie en ligne), sinon « Joueur n » (en local, une personne mène tout le groupe).
 */
export function nomDuSiege(etat, n) {
  const sieges = etat?.campagne?.sieges ?? [];
  const joueur = sieges.find((k) => k.numero === Number(n))?.joueur;
  const plusieurs = new Set(sieges.map((k) => k.joueur)).size > 1;
  return plusieurs && joueur ? nomDuJoueur(etat, joueur) : `Joueur ${n}`;
}

/**
 * Les joueurs qui mènent au moins un des personnages donnés, dans l'ordre des sièges, avec leur nom.
 * Sert à composer `etat.joueurs` d'un combat : un joueur sans personnage n'y figure pas, pour ne
 * bloquer ni le « Prêt » ni le repli.
 */
export function joueursDesPersonnages(personnages, campagne = null, defaut = [{ id: 'j1', nom: 'Joueur 1' }]) {
  const vus = new Map();
  const tries = [...personnages].sort((a, b) => (a.siege ?? 99) - (b.siege ?? 99));
  for (const p of tries) {
    if (!p.joueur || vus.has(p.joueur)) continue;
    const connu = campagne?.joueurs?.find((k) => k.id === p.joueur) ?? defaut.find((k) => k.id === p.joueur);
    vus.set(p.joueur, { id: p.joueur, nom: connu?.nom ?? `Joueur ${p.siege ?? vus.size + 1}` });
  }
  return vus.size ? [...vus.values()] : defaut.map((j) => ({ ...j }));
}

function refus(etat, raison) {
  return { etat, evenements: [{ type: 'refus', raison }] };
}

/**
 * Action de l'hôte : { type: 'sieges', attribution: { numéro de siège: id du joueur }, joueurs: [{ id, nom }] }.
 * Les sièges absents de l'attribution gardent leur joueur. Rend { etat, evenements }.
 */
export function attribuerSieges(etat, action) {
  const attribution = action.attribution ?? {};
  if (typeof attribution !== 'object' || Array.isArray(attribution)) return refus(etat, 'attribution illisible');
  for (const [numero, joueur] of Object.entries(attribution)) {
    if (!/^\d+$/.test(numero) || typeof joueur !== 'string' || !joueur) return refus(etat, 'attribution illisible');
  }
  const { carte, regles, ...reste } = etat;
  const s = structuredClone(reste);
  s.carte = carte;
  s.regles = regles;
  const pour = (siege, ancien) => (siege != null && attribution[siege] ? attribution[siege] : ancien);

  // Les noms : ceux qu'envoie l'hôte complètent ceux que la campagne connaît déjà.
  const noms = new Map();
  for (const j of [...(s.campagne?.joueurs ?? []), ...(s.joueurs ?? []), ...(action.joueurs ?? [])]) {
    if (j?.id) noms.set(String(j.id), nettoyerNom(j.nom, noms.get(String(j.id)) ?? `Joueur ${String(j.id).replace(/^j/, '')}`));
  }

  const c = s.campagne;
  if (c) {
    for (const k of c.sieges ?? []) k.joueur = pour(k.numero, k.joueur);
    for (const p of [...(c.personnages ?? []), ...(c.cimetiere ?? [])]) p.joueur = pour(p.siege, p.joueur);
    c.joueurs = [...noms].map(([id, nom]) => ({ id, nom }));
  }

  // Le combat en cours : chaque personnage du groupe suit son siège ; une créature appelée suit son champion.
  const groupe = (s.combattants ?? []).filter((u) => u.camp === 'joueurs');
  for (const u of groupe) if (u.siege != null) u.joueur = pour(u.siege, u.joueur);
  for (const u of groupe) {
    if (u.siege == null && u.champion) u.joueur = groupe.find((v) => v.id === u.champion)?.joueur ?? u.joueur;
  }
  if (groupe.length) {
    const anciens = s.prets ?? {};
    s.joueurs = joueursDesPersonnages(groupe, { joueurs: [...noms].map(([id, nom]) => ({ id, nom })) }, s.joueurs ?? []);
    // Un nouveau venu n'est pas prêt d'office : il peut toujours cliquer « Prêt », personne n'est bloqué.
    s.prets = Object.fromEntries(s.joueurs.map((j) => [j.id, anciens[j.id] ?? false]));
    s.replis = Object.fromEntries(s.joueurs.filter((j) => s.replis?.[j.id]).map((j) => [j.id, true]));
    if (s.attente === 'choix' && s.choix) s.choix.joueur = groupe.find((u) => u.id === s.choix.id)?.joueur ?? s.choix.joueur;
  } else if (s.joueurs) {
    s.joueurs = s.joueurs.map((j) => ({ ...j, nom: noms.get(j.id) ?? j.nom }));
  }

  const sieges = Object.fromEntries((c?.sieges ?? []).map((k) => [k.numero, k.joueur]));
  return { etat: s, evenements: [{ type: 'sieges', sieges, joueurs: [...noms].map(([id, nom]) => ({ id, nom })) }] };
}
