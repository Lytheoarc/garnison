// Après-mission (étape 9) : blessures graves, expérience, progression, exploration, récompenses et
// revers, partage du butin et marché, puis la mission suivante. Tout se tire avec les dés de la
// partie ; les choix du groupe passent par des actions, comme en combat. Les tables viennent des
// données : blessures-graves.json, apres-mission.json, exploration.json, competences.tsv,
// traits.tsv, familiers.tsv.
//
// L'état garde le dernier combat (carte, combattants, issue) et ajoute `apres` :
// étapes « joueurs » (un onglet par joueur : ses personnages et ses choix ; chacun le termine),
// « recap » (ce qui est arrivé à chacun, pour tout le monde), « partage » (lots de la ville, écus,
// objets trouvés, choix du groupe), « marche » (un onglet par joueur : achats et ventes pour ses
// personnages, avec sa part), « ville » (chantiers et recrues, étape 10), puis l'action
// « mission-suivante ». Un joueur
// n'agit que dans son onglet ; en essai, tous les sièges sont au même joueur (retour du 7 décembre).

import { Tirage } from './des.js';
import { refus, fermer } from './regles.js';
import { CARACTERISTIQUES, NOMS_CARAC } from './donnees.js';
import * as Q from './requetes.js';
import { tablesAtouts, atoutsDe, meilleurAtout } from './atouts.js';
import { maximumsDe, famillesDe, traitsDuGenre, pisteDe } from './campagne.js';
import { creerMission } from './mission.js';
import { duelDArene } from './arene.js';
import { ouvrirLaCarte, actionParDefautMonde, personneDebout } from './monde.js';
import { NOMS_RESSOURCES, sommeCode, aCode, troquer, benir, prixEnVille, qualiteEnVente, familiersEnVente } from './ville.js';
import { retourEnVille, lancerChantier, annulerChantier, proposerRecrues, engager, promouvoir, catalogue, marchandise, verrouMarchandise, raresEnPlus, reparer, rouvrirAuPrintemps, affecter, liberer, changerALaGuilde } from './ville.js';
import { objectifRempli } from './monde.js';
import { partDeRecompense } from './objectifs.js';
import { deplacerObjet } from './inventaire.js';
import { evenementsDuRetour, effetDeVille, offresExpirees, remplie } from './evenements.js';
import { ambassadeDeFinDeSaison } from './nations.js';
import { gagnerSurnom } from './noms.js';
import { suivreRivaux, oublierLesMorts } from './rivaux.js';
import { saisonDe, titreSaison, effetsDeSaison, noter, compterBande } from './saisons.js';


/** Copie de travail : tout est cloné sauf la carte et les règles. */
function ouvrir(etat, donnees) {
  const { carte, regles, ...reste } = etat;
  const s = structuredClone(reste);
  s.carte = carte;
  s.regles = regles;
  return { s, t: new Tirage(etat.alea), ev: [], d: donnees, c: s.campagne, a: s.apres };
}

const perso = (x, id) => x.c.personnages.find((p) => p.id === id);
const lancer = (x, expr) => (typeof expr === 'number' ? expr : x.t.lancer(String(expr)));
const vivant = (p) => p && (p.etat === 'actif' || p.etat === 'captif');
const libre = (p) => p && p.etat === 'actif';
/** Le siège d'un personnage, vivant ou tombé pendant cette mission. */
/** Le siège du joueur d'un personnage, vivant ou mort. */
export const siegeDe = (etat, id) => (etat.campagne.personnages.find((p) => p.id === id) ?? etat.campagne.cimetiere.find((p) => p.id === id))?.siege ?? null;
/** Vrai si l'action vient d'un autre joueur que celui du siège (une action sans joueur vient de l'hôte). */
function horsDeSonOnglet(etat, action, siege) {
  const s = etat.campagne.sieges.find((k) => k.numero === Number(siege));
  return Boolean(action.joueur && s && s.joueur !== action.joueur);
}

/** Les participants vivants et libres, pour « un personnage teste… » ou « gagne un trait ». */
const participantsLibres = (x) => x.a.participants.map((id) => perso(x, id)).filter(libre);

/** Objets de l'équipement de la V1, pour les trouvailles et le marché. */
function equipementV1(d, genre) {
  const armes = d.armes.filter((a) => a.v1 === 'oui' && (a.type === 'mêlée' || a.type === 'tir')).map((a) => ({ ...a, genre: 'arme' }));
  const armures = d.armures.filter((a) => a.v1 === 'oui').map((a) => ({ ...a, genre: 'armure' }));
  if (genre === 'arme') return armes;
  if (genre === 'armure') return armures;
  return [...armes, ...armures];
}

const objetDe = (d, id) => d.armes.find((a) => a.id === id) ?? d.armures.find((a) => a.id === id) ?? (d.objets ?? []).find((o) => o.id === id) ?? null;
const nomObjet = (d, id) => objetDe(d, id)?.nom ?? d.familiers.find((f) => f.id === id)?.nom ?? id;
const genreObjet = (d, id) => (d.armes.some((a) => a.id === id) ? 'arme' : d.armures.some((a) => a.id === id) ? 'armure' : (d.objets ?? []).some((o) => o.id === id) ? 'objet' : 'familier');

// ---------- Choix ----------

function creerChoix(x, choix) {
  const c = { id: `c${x.a.prochainChoix++}`, resolu: null, ...choix };
  x.a.choix.push(c);
  return c;
}

/** Une ligne de bilan ; `notes` reçoit le détail des tirages. */
const ligne = (notes, texte) => { notes.push(texte); };

// ---------- Effets des tables ----------

/**
 * Applique les effets d'une ligne de table. `ctx` : { perso (personnage visé ou null), notes,
 * origine (pour les objets trouvés), titre (pour les choix) }.
 */
function appliquerEffets(x, effets, ctx) {
  const { d, c, a } = x;
  const p = ctx.perso;
  for (const e of effets ?? []) {
    // Un effet sous condition (« avec un Herboriste… »), ou le même effet pour chacun du groupe.
    if (e.si) {
      if (remplie(d, c, e.si)) appliquerEffets(x, e.effets, ctx);
      continue;
    }
    if (e.qui === 'groupe' && !p) {
      for (const q of participantsLibres(x)) appliquerEffets(x, [{ ...e, qui: null }], { ...ctx, perso: q });
      continue;
    }
    if (e.qui === 'hasard' && !p) {
      const q = participantsLibres(x).length ? x.t.choisir(participantsLibres(x)) : null;
      if (q) appliquerEffets(x, [{ ...e, qui: null }], { ...ctx, perso: q });
      continue;
    }
    if (e.mort) p.etat = 'mort';
    if (e.relances) {
      const n = lancer(x, e.relances);
      ligne(ctx.notes, `${n} blessure${n > 1 ? 's' : ''} de plus`);
      for (let i = 0; i < n; i++) {
        const sous = blessureGrave(x, p, { entre: e.entre, sauf: e.sauf });
        ctx.notes.push(`${sous.d66} : ${sous.nom}${sous.notes.length ? ` (${sous.notes.join(' ; ')})` : ''}`);
      }
    }
    if (e.stat) {
      for (const [k, v] of Object.entries(e.stat)) p.profil[k] = Math.max(k === 'TIR' ? 0 : 1, p.profil[k] + v);
    }
    if (e.temporaire) {
      const missions = lancer(x, e.missions ?? 1);
      const texte = Object.entries(e.temporaire).map(([k, v]) => (CARACTERISTIQUES.includes(k) ? `${v > 0 ? '+' : ''}${v} ${NOMS_CARAC[k]}` : 'ne peut pas courir')).join(', ');
      p.temporaires.push({ effets: e.temporaire, missions, texte: `${texte} (encore ${missions} mission${missions > 1 ? 's' : ''})` });
      ligne(ctx.notes, `${texte} pendant ${missions} mission${missions > 1 ? 's' : ''}`);
    }
    if (e.tirage) {
      const de = lancer(x, e.tirage);
      const r = e.resultats.find((k) => de >= k.de[0] && de <= k.de[1]);
      ligne(ctx.notes, `${e.tirage} : ${de}`);
      if (r) appliquerEffets(x, r.effets, ctx);
    }
    if (e.sequelle) {
      const s = { id: e.sequelle };
      if (e.sequelle === 'haine') s.faction = factionDuTueur(x, p);
      if (!p.sequelles.some((k) => k.id === s.id && k.faction === s.faction)) p.sequelles.push(s);
      const def = d.blessuresGraves.sequelles.find((k) => k.id === e.sequelle);
      ligne(ctx.notes, `${def?.nom ?? e.sequelle}${s.faction ? ` (${s.faction})` : ''}`);
    }
    if (e.oeil) {
      p.yeuxPerdus = (p.yeuxPerdus ?? 0) + 1;
      if (p.yeuxPerdus === 1) p.profil.TIR = Math.max(0, p.profil.TIR - 1);
      else if (!p.sequelles.some((k) => k.id === 'sans-tir')) {
        p.sequelles.push({ id: 'sans-tir' });
        ligne(ctx.notes, 'second œil perdu : il ne tire plus');
      }
    }
    if (e.depouille) {
      if (p.familier) ligne(ctx.notes, `${nomObjet(d, p.familier)} perdu`);
      p.equipement = [];
      p.familier = null;
    }
    if (e.capture) {
      const montant = lancer(x, e.capture.rancon) * e.capture.par;
      p.etat = 'captif';
      p.rancon = montant;
      ligne(ctx.notes, `rançon de ${montant} ressources`);
    }
    if (e.arene) arene(x, p, e.arene, ctx);
    if (e.xp) a.xpBonus[p.id] = (a.xpBonus[p.id] ?? 0) + e.xp;
    if (e.ecus) {
      const n = lancer(x, e.ecus) * (e.fois ?? 1);
      a.butin.ecus += n;
      a.butin.lignes.push({ texte: ctx.origine ?? 'trouvaille', ecus: n });
      ligne(ctx.notes, `${n} écus`);
    }
    if (e.ressource) {
      // Le Puits réduit les pertes des incendies, maladies et crues (code pertes).
      const reduction = e.pertes ? sommeCode(d, c.ville, 'pertes') : 0;
      for (const [k, brut] of Object.entries(e.ressource)) {
        let v = brut < 0 && reduction ? Math.round((brut * (100 + reduction)) / 1000) * 10 : brut;
        if (v !== brut) ligne(ctx.notes, `le Puits limite la perte : ${v} au lieu de ${brut}`);
        // Le chat de grange garde une part des vivres que l'événement aurait emportés.
        const gardes = k === 'V' && v < 0 ? meilleurAtout(d, c.personnages, 'vivres-gardes') : 0;
        if (gardes) {
          v = Math.round((v * (100 - gardes)) / 1000) * 10;
          ligne(ctx.notes, 'le chat de grange a limité les pertes');
        }
        const avant = c.stock[k] ?? 0;
        c.stock[k] = Math.max(0, avant + v);
        ligne(ctx.notes, `${v > 0 ? '+' : ''}${v} ${NOMS_RESSOURCES[k]}${avant + v < 0 ? ` (il n'y en avait que ${avant})` : ''}`);
      }
    }
    if (e.objet) {
      const n = e.nombre ? lancer(x, e.nombre) : 1;
      for (let i = 0; i < n; i++) ajouterObjet(x, e.objet, ctx);
    }
    if (e.lots) {
      a.exploration.lotsEnPlus += e.lots;
      ligne(ctx.notes, `${e.lots} lot${e.lots > 1 ? 's' : ''} de plus`);
    }
    if (e.test) tester(x, e, ctx);
    if (e.trait) {
      const cible = p && libre(p) ? p : x.t.choisir(participantsLibres(x));
      if (cible) gagnerTrait(x, cible, e.trait, ctx.origine ?? 'mission', ctx.notes);
    }
    if (e.recrue) {
      const n = lancer(x, e.recrue);
      c.recrues += n;
      if (e.progressions) c.enAttente.push({ texte: `une recrue aguerrie, avec ${e.progressions} progressions`, mission: c.numero });
      ligne(ctx.notes, `${n} recrue${n > 1 ? 's' : ''} de plus à la garnison`);
    }
    if (e.attente) {
      const texte = e.valeur != null ? `${e.attente} (${lancer(x, e.valeur)})` : e.attente;
      c.enAttente.push({ texte, mission: c.numero });
      ligne(ctx.notes, `${texte} : noté pour la ville et la carte (étapes 10 et 11)`);
    }
    if (e.choix) {
      creerChoix(x, {
        type: 'effets', titre: ctx.titre ?? ctx.origine ?? 'Choix', perso: p?.id ?? null,
        options: e.choix.map((o, i) => ({ valeur: i, libelle: o.libelle })),
        effets: e.choix.map((o) => o.effets), origine: ctx.origine ?? null,
      });
      ligne(ctx.notes, 'un choix à faire');
    }
    if (e.desEnPlus) {
      c.desEnPlus += e.desEnPlus;
      ligne(ctx.notes, `+${e.desEnPlus} dé d'exploration à la prochaine mission`);
    }
    if (e.marchand) {
      const objet = x.t.choisir(objetsRares(d).length ? objetsRares(d) : equipementV1(d));
      a.marche.offres.push({ id: `m${a.prochainObjet++}`, objet: objet.id, prix: Math.max(1, Math.floor(objet.prix * e.prix)), origine: ctx.origine ?? 'marchand' });
      ligne(ctx.notes, `${objet.nom} à ${Math.max(1, Math.floor(objet.prix * e.prix))} écus au marché`);
    }
    if (e.familier) ajouterFamilier(x, e.familier, ctx);
    // Événements de ville (étape 11 bis).
    if (e.xpVille && p) {
      a.xpVille ??= {};
      a.xpVille[p.id] = { xp: (a.xpVille[p.id]?.xp ?? 0) + e.xpVille, raison: (ctx.origine ?? 'en ville').toLowerCase() };
      ligne(ctx.notes, `+${e.xpVille} XP pour ${p.nom}`);
    }
    if (e.retirerTrait) retirerTrait(x, p, e.retirerTrait, ctx);
    if (e.traitPrecis) {
      const cible = p ?? x.t.choisir(participantsLibres(x));
      const trait = d.traits.find((k) => k.id === e.traitPrecis);
      if (cible && trait?.tirage === 'oui' && !cible.traits.includes(trait.id)) gagnerTrait(x, cible, trait.genre, ctx.origine ?? 'mission', ctx.notes, trait);
      else if (cible && trait && !cible.traits.includes(trait.id)) {
        cible.traits.push(trait.id);
        ligne(ctx.notes, `${cible.nom} : ${trait.nom}`);
      }
    }
    if (e.payer) payer(x, e.payer, ctx.notes);
    effetDeVille(x, e, ctx);
  }
}

/** Un personnage oublie un trait du genre donné : celui visé, sinon un actif tiré parmi ceux qui en ont un. */
function retirerTrait(x, p, genre, ctx) {
  const { d, c } = x;
  const siens = (q) => q.traits.filter((id) => d.traits.find((t) => t.id === id)?.genre === genre);
  const candidats = (p ? [p] : c.personnages.filter(libre)).filter((q) => siens(q).length);
  if (!candidats.length) {
    ligne(ctx.notes, 'personne n\'a de trait à oublier');
    return;
  }
  const q = x.t.choisir(candidats);
  const id = x.t.choisir(siens(q));
  q.traits = q.traits.filter((k) => k !== id);
  ligne(ctx.notes, `${q.nom} oublie « ${d.traits.find((t) => t.id === id)?.nom ?? id} »`);
}

/** Les objets rares : ceux qui ont une rareté chiffrée. */
const objetsRares = (d) => equipementV1(d).filter((o) => typeof o.rarete === 'number');

function ajouterObjet(x, sorte, ctx) {
  const { d, a } = x;
  const poser = (id) => {
    a.objets.push({ id: `o${a.prochainObjet++}`, objet: id, genre: genreObjet(d, id), origine: ctx.origine ?? 'trouvaille', attribue: null });
    ligne(ctx.notes, nomObjet(d, id));
  };
  if (sorte === 'arme' || sorte === 'armure') return poser(x.t.choisir(equipementV1(d, sorte)).id);
  if (sorte === 'arme-au-choix' || sorte === 'armure-au-choix' || sorte === 'rare') {
    const liste = sorte === 'rare' ? (objetsRares(d).length ? objetsRares(d) : equipementV1(d)) : equipementV1(d, sorte === 'arme-au-choix' ? 'arme' : 'armure');
    creerChoix(x, {
      type: 'objet', titre: sorte === 'rare' ? `${ctx.origine ?? 'Trouvaille'} : un objet rare au choix` : `${ctx.origine ?? 'Trouvaille'} : ${sorte === 'arme-au-choix' ? 'une arme' : 'une armure'} au choix`,
      options: liste.map((o) => ({ valeur: o.id, libelle: `${o.nom} (${o.prix} écus)` })), origine: ctx.origine ?? null,
    });
    ligne(ctx.notes, 'un objet au choix');
    return undefined;
  }
  return poser(sorte);
}

function ajouterFamilier(x, sorte, ctx) {
  const { d, a } = x;
  let rarete = sorte;
  if (sorte === 'hasard') {
    let tirage = x.t.entre(1, 100);
    rarete = d.apresMission.familiers.rarete.find((r) => (tirage -= r.chance) <= 0)?.id ?? 'commun';
  }
  const actifs = d.familiers.filter((f) => f.v1 === 'oui');
  const candidats = actifs.filter((f) => f.rarete === rarete);
  const f = x.t.choisir(candidats.length ? candidats : actifs);
  a.objets.push({ id: `o${a.prochainObjet++}`, objet: f.id, genre: 'familier', origine: ctx.origine ?? 'trouvaille', attribue: null });
  ligne(ctx.notes, `${f.nom} (familier ${d.apresMission.familiers.rarete.find((r) => r.id === f.rarete)?.nom ?? f.rarete})`);
}

/** « Un personnage teste sa ROB, son INI (D6 inférieur ou égal) ou son SF (2D6) » : un personnage libre au hasard. */
function tester(x, e, ctx) {
  const p = ctx.perso && libre(ctx.perso) ? ctx.perso : x.t.choisir(participantsLibres(x));
  if (!p) return;
  const valeur = p.profil[e.test];
  const total = e.test === 'SF' ? x.t.d6() + x.t.d6() : x.t.d6();
  const reussi = total <= valeur;
  ligne(ctx.notes, `${p.nom} teste ${NOMS_CARAC[e.test]} ${valeur} : ${total}, ${reussi ? 'réussi' : 'raté'}`);
  appliquerEffets(x, reussi ? e.reussi : e.rate, { ...ctx, perso: p });
}

/** Un trait de plus ; au-delà du maximum, il en remplace un du même genre, au hasard. */
function gagnerTrait(x, p, genre, raison, notes = [], precis = null) {
  const { d, a } = x;
  const g = genre === 'hasard' ? (x.t.d6() <= 3 ? 'negatif' : 'positif') : genre;
  const libres = traitsDuGenre(d, g).filter((t) => !p.traits.includes(t.id));
  if (!libres.length) return;
  const trait = precis ?? x.t.choisir(libres);
  const siens = p.traits.filter((id) => d.traits.find((t) => t.id === id)?.genre === g);
  let remplace = null;
  if (siens.length >= d.apresMission.traits.maximum[g]) {
    remplace = x.t.choisir(siens);
    p.traits = p.traits.filter((id) => id !== remplace);
  }
  p.traits.push(trait.id);
  a.traitsGagnes.push({ perso: p.id, trait: trait.id, raison, remplace });
  ligne(notes, `${p.nom} gagne le trait ${trait.nom}${remplace ? ` (à la place de ${d.traits.find((t) => t.id === remplace)?.nom})` : ''}`);
}

/** La faction de celui qui l'a abattu (Rancune), sinon celle de la bande. */
function factionDuTueur(x, p) {
  const tueur = Q.combattant(x.s, x.s.abattus?.[p.id]);
  return tueur?.camp === 'ennemis' ? tueur.metier : Q.duCamp(x.s, 'ennemis')[0]?.metier ?? 'Brigands';
}

// ---------- Blessures graves ----------

const ligneD66 = (d, v) => d.blessuresGraves.table.find((l) => v >= l.de[0] && v <= l.de[1]);

/** Un jet sur la table des blessures graves (entre deux valeurs, en ignorant certains résultats). */
function blessureGrave(x, p, { entre = null, sauf = [] } = {}) {
  let v = x.t.d66();
  for (let essai = 0; essai < 100; essai++) {
    const l = ligneD66(x.d, v);
    if ((!entre || (v >= entre[0] && v <= entre[1])) && !sauf.includes(l.id)) break;
    v = x.t.d66();
  }
  let l = ligneD66(x.d, v);
  const notes = [];
  // Bénédiction du Temple : un second jet, sauf sur la mort, et on garde le meilleur.
  const benie = !entre && (p.temporaires ?? []).find((k) => k.relance);
  if (benie && l.id !== 'mort') {
    const v2 = x.t.d66();
    benie.relance = false;
    notes.push(`bénédiction du Temple : relance ${v2}${v2 > v ? ', gardée' : ', le premier jet reste'}`);
    if (v2 > v) {
      v = v2;
      l = ligneD66(x.d, v);
    }
  }
  const res = { d66: v, id: l.id, nom: l.nom, texte: l.texte, notes };
  appliquerEffets(x, l.effets, { perso: p, notes: res.notes, origine: l.nom, titre: `${p.nom} : ${l.nom}` });
  return res;
}

/** Jeté dans l'arène : un duel joué par le moteur ; perdu, un nouveau jet entre 11 et 35. */
function arene(x, p, cfg, ctx) {
  const { victoire, rounds } = duelDArene(x.t, x.s, x.d, p);
  if (victoire) {
    x.c.bourses[p.siege] = (x.c.bourses[p.siege] ?? 0) + cfg.ecus;
    x.a.xpBonus[p.id] = (x.a.xpBonus[p.id] ?? 0) + cfg.xp;
    ligne(ctx.notes, `il gagne son duel en ${rounds} round${rounds > 1 ? 's' : ''} : ${cfg.ecus} écus pour son joueur et +${cfg.xp} XP`);
    return;
  }
  ligne(ctx.notes, `il perd son duel en ${rounds} round${rounds > 1 ? 's' : ''}`);
  const sous = blessureGrave(x, p, { entre: cfg.defaite });
  ctx.notes.push(`nouveau jet ${sous.d66} : ${sous.nom}${sous.notes.length ? ` (${sous.notes.join(' ; ')})` : ''}`);
}

// ---------- Progression ----------

const sousLeMax = (x, p, stat) => {
  const max = maximumsDe(x.d, p);
  return !max || p.profil[stat] < max[stat];
};

function plusUn(x, p, stat, rec) {
  p.profil[stat] += 1;
  rec.texte += `${rec.texte ? ' ; ' : ''}+1 ${NOMS_CARAC[stat]}`;
}

function statLibre(x, p, rec, raison) {
  const options = CARACTERISTIQUES.filter((c) => sousLeMax(x, p, c));
  if (!options.length) {
    rec.texte += `${rec.texte ? ' ; ' : ''}tout est au maximum`;
    return;
  }
  rec.texte += `${rec.texte ? ' ; ' : ''}${raison} : +1 à une caractéristique au choix`;
  creerChoix(x, { type: 'stat', perso: p.id, titre: `${p.nom} : +1 à une caractéristique au choix`, options: options.map((c) => ({ valeur: c, libelle: `+1 ${NOMS_CARAC[c]} (${p.profil[c]} → ${p.profil[c] + 1})`, court: `+1 ${NOMS_CARAC[c]}` })), progression: rec.numero });
}

function offrirCompetence(x, p, rec) {
  const familles = famillesDe(x.d, p);
  const possibles = x.d.competences.filter((k) => k.v1 === 'oui' && familles.includes(k.famille) && !p.competences.includes(k.id));
  if (!possibles.length) return statLibre(x, p, rec, 'aucune compétence possible');
  rec.texte += `${rec.texte ? ' ; ' : ''}nouvelle compétence (${familles.join(', ')})`;
  creerChoix(x, {
    type: 'competence', perso: p.id, titre: `${p.nom} : une nouvelle compétence`,
    options: possibles.map((k) => ({ valeur: k.id, libelle: `${k.nom} (${k.famille}) : ${k.effet}`, court: k.nom })), progression: rec.numero,
  });
  return undefined;
}

/** Un palier de la piste : le jet de 2D6 de la table de progression ; la classe à la première progression. */
function progresser(x, p, palier) {
  const { d, a } = x;
  const cfg = d.apresMission;
  p.progressions += 1;
  const rec = { perso: p.id, case: 'progression', numero: p.progressions, xp: palier.xp, de: null, texte: '' };
  a.progressions.push(rec);
  if (p.progressions === 1 && !p.classe && x.c.classesOuvertes.length) {
    creerChoix(x, {
      type: 'classe', perso: p.id, titre: `${p.nom} : sa classe (première progression)`,
      options: x.c.classesOuvertes.map((id) => d.classes.find((k) => k.id === id)).filter(Boolean).map((k) => ({ valeur: k.id, libelle: `${k.nom} : ${k.bonus}`, court: `classe ${k.nom}` })),
    });
  }
  const de = [x.t.d6(), x.t.d6()];
  rec.de = de;
  const total = de[0] + de[1];
  const l = cfg.progression.find((k) => total >= k.de[0] && total <= k.de[1]);
  if (l.type === 'competence') offrirCompetence(x, p, rec);
  else if (l.type === 'd6') {
    const d6 = x.t.d6();
    const prefere = l.options.find((o) => d6 >= o.de[0] && d6 <= o.de[1]).stat;
    const autre = l.options.find((o) => o.stat !== prefere).stat;
    rec.texte = `D6 : ${d6}`;
    if (sousLeMax(x, p, prefere)) plusUn(x, p, prefere, rec);
    else if (sousLeMax(x, p, autre)) {
      rec.texte += ` ; ${NOMS_CARAC[prefere]} au maximum`;
      plusUn(x, p, autre, rec);
    } else statLibre(x, p, rec, `${NOMS_CARAC[prefere]} et ${NOMS_CARAC[autre]} au maximum`);
  } else {
    const options = l.options.filter((c) => sousLeMax(x, p, c));
    if (options.length === 2) {
      rec.texte = `+1 ${l.options.map((c) => NOMS_CARAC[c]).join(' ou ')}, au choix`;
      creerChoix(x, { type: 'stat', perso: p.id, titre: `${p.nom} : +1 ${l.options.map((c) => NOMS_CARAC[c]).join(' ou ')}`, options: options.map((c) => ({ valeur: c, libelle: `+1 ${NOMS_CARAC[c]} (${p.profil[c]} → ${p.profil[c] + 1})`, court: `+1 ${NOMS_CARAC[c]}` })) });
    } else if (options.length === 1) plusUn(x, p, options[0], rec);
    else statLibre(x, p, rec, `${l.options.map((c) => NOMS_CARAC[c]).join(' et ')} au maximum`);
  }
}

/** Une case de capacité de la piste d'un champion : une capacité verrouillée de son choix se débloque. */
function debloquer(x, p, kase) {
  const rec = { perso: p.id, case: 'capacite', numero: kase.numero, xp: kase.xp, de: null, texte: '' };
  x.a.progressions.push(rec);
  const verrouillees = p.capacites.filter((c) => !c.debloquee);
  // Deux cases cochées d'un coup ne proposent pas plus de capacités qu'il n'en reste à débloquer.
  const enAttente = x.a.choix.filter((c) => c.resolu == null && c.type === 'capacite' && c.perso === p.id).length;
  if (verrouillees.length <= enAttente) {
    rec.texte = 'toutes ses capacités sont déjà débloquées';
    return;
  }
  rec.texte = 'une capacité de champion se débloque';
  creerChoix(x, {
    type: 'capacite', perso: p.id, titre: `${p.nom} : la capacité à débloquer`,
    options: verrouillees.map((c) => x.d.capacites.find((k) => k.id === c.id)).map((k) => ({ valeur: k.id, libelle: `${k.icone} ${k.nom} : ${k.description}`, court: `${k.icone} ${k.nom}` })),
  });
}

// ---------- Exploration ----------

/** La plus longue série de dés identiques (la plus haute à égalité) : { nombre, valeur } ou null. */
function meilleureSerie(des) {
  const compte = new Map();
  for (const v of des) compte.set(v, (compte.get(v) ?? 0) + 1);
  let best = null;
  for (const [valeur, nombre] of compte) {
    if (nombre < 2) continue;
    if (!best || nombre > best.nombre || (nombre === best.nombre && valeur > best.valeur)) best = { nombre, valeur };
  }
  return best;
}

function explorer(x) {
  const { d, c, a, s } = x;
  const cfg = d.economie.exploration;
  const tables = tablesAtouts(d);
  const debout = a.participants.filter((id) => {
    const u = Q.combattant(s, id);
    return u && Q.surCarte(u) && vivant(perso(x, id));
  }).map((id) => perso(x, id));
  const des = debout.map((p) => {
    const bonus = Number(atoutsDe(p, tables).atouts.exploration) || 0;
    const brut = lancer(x, cfg.deParPersonnageDebout);
    return { perso: p.id, de: Math.min(6, brut + bonus), ...(bonus ? { bonus } : {}) };
  });
  if (a.victoire) des.push({ perso: null, de: lancer(x, cfg.deParPersonnageDebout), victoire: true });
  for (let i = 0; i < c.desEnPlus; i++) des.push({ perso: null, de: lancer(x, cfg.deParPersonnageDebout), plan: true });
  c.desEnPlus = 0;
  a.exploration = { des, relances: [], somme: 0, lots: 0, lotsEnPlus: 0, lieu: null, repartition: {} };
  if (!des.length) return;
  // Corbeau, Chercheur de reliques : relance le plus petit dé qui n'est pas dans la meilleure série.
  for (const p of debout) {
    const n = Number(atoutsDe(p, tables).atouts['relance-exploration']) || 0;
    for (let k = 0; k < n; k++) {
      const serie = meilleureSerie(des.map((e) => e.de));
      const candidats = des.filter((e) => !serie || e.de !== serie.valeur);
      if (!candidats.length) break;
      const vise = candidats.reduce((m, e) => (e.de < m.de ? e : m));
      const avant = vise.de;
      vise.de = lancer(x, cfg.deParPersonnageDebout);
      a.exploration.relances.push({ perso: p.id, avant, apres: vise.de });
    }
  }
  const somme = des.reduce((t, e) => t + e.de, 0);
  const lots = cfg.lotsSelonLaSomme.find(([min, max]) => somme >= min && somme <= max)?.[2] ?? 0;
  a.exploration.somme = somme;
  a.exploration.lots = lots;
  // Automne : un lot de plus en mission de chasse.
  const automne = saisonDe(d, c.numero).def.lotsEnChasse ?? 0;
  if (automne && s.mission.typeId === 'chasse') a.exploration.lotsEnPlus += automne;
  // La Cabane de chasseur : un lot de plus en mission de chasse.
  if (s.mission.typeId === 'chasse') a.exploration.lotsEnPlus += sommeCode(d, c.ville, 'lotsChasse');
  // Mule : un lot de plus après une victoire.
  if (a.victoire) {
    for (const p of debout) {
      const mule = Number(atoutsDe(p, tables).atouts['lots-victoire']) || 0;
      if (mule) a.exploration.lotsEnPlus += mule;
    }
  }
  const serie = meilleureSerie(des.map((e) => e.de));
  if (serie) {
    const l = d.exploration.lieux.find((k) => k.des === Math.min(6, serie.nombre) && k.valeur === serie.valeur);
    if (l) {
      a.exploration.lieu = { id: l.id, nom: l.nom, texte: l.texte, nombre: serie.nombre, valeur: serie.valeur, notes: [] };
      appliquerEffets(x, l.effets, { perso: null, notes: a.exploration.lieu.notes, origine: l.nom, titre: l.nom });
    }
  }
  repartirLots(x);
}

/** Répartition par défaut des lots : Bois, Pierre, Fer, Vivres à tour de rôle. */
function repartirLots(x) {
  const cfg = x.d.economie.exploration;
  const total = x.a.exploration.lots + x.a.exploration.lotsEnPlus;
  const r = Object.fromEntries(cfg.ressourcesAuChoix.map((k) => [k, 0]));
  // Chaque lot tombe au hasard sur une ressource : le groupe ne choisit pas (décision du 7 décembre, 20 h 07).
  for (let i = 0; i < total; i++) r[x.t.choisir(cfg.ressourcesAuChoix)] += 1;
  x.a.exploration.repartition = r;
}

// ---------- Entrée dans l'après-mission ----------

/** Le combat est fini : tout ce qui se tire après la mission, et les choix qui attendent le groupe. */
export function entrerApresMission(etat, donnees) {
  if (!etat.issue) return refus(etat, "le combat n'est pas fini");
  if (etat.mode !== 'combat') return refus(etat, etat.mode === 'apres' ? "l'après-mission est déjà ouverte" : 'pas de combat à clore');
  if (!etat.campagne) return refus(etat, 'pas de campagne en cours');
  if (!donnees) return refus(etat, "les tables de l'après-mission manquent");
  const x = ouvrir(etat, donnees);
  const { s, d, c } = x;
  const victoire = Boolean(s.issue.victoire);
  const participants = s.combattants.filter((u) => u.camp === 'joueurs' && u.role !== 'invocation' && perso(x, u.id)).map((u) => u.id);
  // Remèdes et antidotes utilisés pendant le combat : ils quittent l'équipement.
  for (const u of s.combattants.filter((k) => k.camp === 'joueurs' && k.consommes?.length)) {
    const q = perso(x, u.id);
    for (const id of u.consommes) if (q?.equipement.includes(id)) q.equipement.splice(q.equipement.indexOf(id), 1);
  }
  // Le trajet : ceux qui sont tombés en route tirent aussi leur blessure grave ; ennemis abattus,
  // expérience, écus et objets trouvés en route s'ajoutent à ceux de la mission.
  const voyage = c.voyage ?? null;
  const tombesEnRoute = (voyage?.tombes ?? []).filter((id) => perso(x, id) && !participants.includes(id));
  participants.push(...tombesEnRoute);
  s.tableau ??= {};
  for (const [id, n] of Object.entries(voyage?.tableau ?? {})) s.tableau[id] = (s.tableau[id] ?? 0) + n;
  s.mode = 'apres';
  x.a = s.apres = {
    etape: 'joueurs', numero: c.numero, victoire, participants,
    sieges: [...new Set(c.personnages.map((p) => p.siege).filter((n) => n != null))].sort((p, q) => p - q), termines: {}, echanges: [],
    blessures: [], familiers: [], experience: [], progressions: [], traitsGagnes: [], moments: [],
    exploration: null, recompense: null, choix: [], notes: [],
    butin: { ecus: 0, lignes: [] }, partage: {}, objets: [], marche: { offres: [], marchandage: [] },
    xpBonus: {}, prochainChoix: 1, prochainObjet: 1,
  };
  const { a } = x;
  // Retour en ville : production des bâtiments debout, puis fin des chantiers lancés avant la mission.
  a.ville = retourEnVille(d, c);
  if (a.ville.avant !== a.ville.apres) x.ev.push({ type: 'ville-niveau', niveau: a.ville.apres });
  if (s.issue.butin) a.butin.lignes.push({ texte: 'butin ramassé en route', ecus: s.issue.butin });
  if (s.issue.prime) a.butin.lignes.push({ texte: 'récompense de la mission', ecus: s.issue.prime });
  if (voyage?.butin) a.butin.lignes.push({ texte: 'trouvé pendant le trajet', ecus: voyage.butin });
  a.butin.ecus = (s.issue.butin ?? 0) + (s.issue.prime ?? 0) + (voyage?.butin ?? 0);
  for (const id of voyage?.objets ?? []) a.objets.push({ id: `o${a.prochainObjet++}`, objet: id, genre: genreObjet(d, id), origine: 'trouvé en route', attribue: null });
  a.xpEnRoute = { ...(voyage?.xp ?? {}) };
  for (const { perso: id, genre } of voyage?.traits ?? []) if (perso(x, id)) gagnerTrait(x, perso(x, id), genre, 'une rencontre en route');
  // La récompense en ressources : toute en cas de victoire ; sinon la part des caisses rentrées ou
  // des coffres pillés ; double si le camp a été pillé assez tôt.
  const part = partDeRecompense(s, victoire);
  a.ressourcesMission = Object.fromEntries(Object.entries(s.mission.recompense?.ressources ?? {}).map(([k, n]) => [k, Math.round((n * part) / 10) * 10]).filter(([, n]) => n > 0));
  c.voyage = null;

  // Les blessures temporaires qui ont servi pendant cette mission s'usent d'une mission.
  for (const id of participants) {
    const p = perso(x, id);
    p.temporaires = (p.temporaires ?? []).map((k) => ({ ...k, missions: k.missions - 1 })).filter((k) => k.missions > 0);
  }

  // Les captifs d'une mission passée attendent toujours leur rançon.
  for (const p of c.personnages.filter((k) => k.etat === 'captif' && !participants.includes(k.id))) choixRancon(x, p);

  // 1. Blessures graves, et les familiers des personnages hors de combat.
  const tombes = participants.filter((id) => Q.combattant(s, id)?.etat === 'hors-de-combat' || tombesEnRoute.includes(id));
  for (const id of tombes) {
    const p = perso(x, id);
    if (p.familier) {
      const de = x.t.d6();
      if (de <= d.apresMission.familiers.mortSiMaitreHorsDeCombat) {
        a.familiers.push(`${nomObjet(d, p.familier)}, le familier de ${p.nom}, meurt (${de} au dé)`);
        p.familier = null;
      }
    }
    const res = blessureGrave(x, p);
    p.blessuresGraves = (p.blessuresGraves ?? 0) + 1;
    a.blessures.push({ perso: id, ...res, issue: p.etat });
    if (p.etat === 'captif') choixRancon(x, p);
  }
  const morts = participants.filter((id) => perso(x, id).etat === 'mort');
  for (const id of morts) enterrer(x, perso(x, id), 'blessure grave');

  // Moments de mission : un allié mort, une première victoire.
  const moments = d.apresMission.traits.moments;
  const momentMort = moments.find((m) => m.id === 'allie-mort');
  if (morts.length && momentMort) {
    for (const p of participantsLibres(x)) {
      const de = lancer(x, momentMort.de);
      if (de >= momentMort.sur[0] && de <= momentMort.sur[1]) gagnerTrait(x, p, momentMort.trait, momentMort.texte, a.moments);
    }
  }

  // Retour en ville (étape 11 bis) : la bande comptée pour la chronique, les missions laissées de
  // côté qui expirent (milice, loups), puis l'événement de ville ou le grand événement de fin de
  // saison, et le froid si l'hiver a brûlé le dernier Bois.
  compterBande(d, c, c.numero, s.mission.bande?.id);
  noter(d, c, c.numero, `Mission ${c.numero}, ${s.mission.nom} : ${victoire ? 'victoire' : 'défaite'}`);
  a.nouvelles = [];
  // Ennemis jurés : le chef de la bande survit, revient, se venge ou tombe pour de bon.
  const juges = suivreRivaux(x.t, d, c, s, victoire);
  oublierLesMorts(c);
  if (juges.ecus) {
    a.butin.ecus += juges.ecus;
    a.butin.lignes.push({ texte: `prime sur ${juges.xp.nom}`, ecus: juges.ecus });
  }
  for (const texte of juges.textes) {
    a.nouvelles.push(texte);
    noter(d, c, c.numero, texte);
  }
  for (const o of offresExpirees(c)) {
    const notes = [];
    appliquerEffets(x, o.siExpire, { perso: null, notes, origine: o.nom, titre: o.nom });
    const texte = `${o.nom}, mission laissée de côté : ${notes.join(' ; ')}`;
    a.nouvelles.push(texte);
    noter(d, c, c.numero, texte);
  }
  if (a.ville.brule) a.nouvelles.push(`L'hiver a brûlé ${a.ville.brule} Bois${a.ville.froid ? ' : il n\'en reste plus' : ''}`);
  // Objectif secondaire : rempli ou non d'après la fin du combat ; sa récompense, puis +1 XP chacun.
  const os = s.mission.objectifSecondaire;
  if (os) {
    const reussi = objectifRempli(s, os, victoire);
    a.objectifSecondaire = { nom: os.nom, texte: os.texte, reussi, notes: [] };
    if (reussi) appliquerEffets(x, os.recompense, { perso: null, notes: a.objectifSecondaire.notes, origine: os.nom, titre: os.nom });
    noter(d, c, c.numero, `Objectif secondaire, ${os.nom} : ${reussi ? 'rempli' : 'manqué'}`);
  }
  a.evenements = evenementsDuRetour(x.t, d, c, c.numero, { froid: a.ville.froid });
  // Fin de saison : l'Ambassade rapproche la ville des nations les plus fâchées.
  const saisonFinie = saisonDe(d, c.numero);
  if (saisonFinie.rang === saisonFinie.parSaison) {
    for (const texte of ambassadeDeFinDeSaison(d, c)) {
      a.nouvelles.push(texte);
      noter(d, c, c.numero, texte);
    }
  }
  for (const ev of a.evenements) {
    if (ev.choix) {
      ev.choixId = creerChoix(x, {
        type: 'effets', ville: true, titre: ev.nom, perso: null, origine: ev.nom,
        options: ev.choix.map((o, i) => ({ valeur: i, libelle: o.libelle })), effets: ev.choix.map((o) => o.effets),
      }).id;
    } else appliquerEffets(x, ev.effets, { perso: null, notes: ev.notes, origine: ev.nom, titre: ev.nom });
    noter(d, c, c.numero, `${ev.grand ? 'Grand événement' : ev.retour ? 'Sur le retour' : 'En ville'} : ${ev.nom}. ${ev.texte}${ev.notes.length ? ` (${ev.notes.join(' ; ')})` : ''}`);
    x.ev.push({ type: 'evenement-ville', nom: ev.nom, grand: ev.grand });
  }
  // Changement de saison : les naissances donnent leurs recrues, le printemps rouvre ce que le froid a fermé.
  const ici = saisonDe(d, c.numero);
  const suivante = saisonDe(d, c.numero + 1);
  if (suivante.index !== ici.index) {
    a.saison = { fin: titreSaison(ici), debut: titreSaison(suivante), icone: suivante.icone };
    if (c.recruesSaisonSuivante) {
      c.recrues = (c.recrues ?? 0) + c.recruesSaisonSuivante;
      a.nouvelles.push(`Les enfants nés au printemps ont grandi : ${c.recruesSaisonSuivante} recrue${c.recruesSaisonSuivante > 1 ? 's' : ''} de plus`);
      c.recruesSaisonSuivante = 0;
    }
    const reliques = sommeCode(d, c.ville, 'relique');
    if (reliques) {
      c.stock.R = (c.stock.R ?? 0) + reliques;
      a.nouvelles.push(`Le Temple reçoit ${reliques} Relique${reliques > 1 ? 's' : ''} pour la saison`);
    }
    if (suivante.id === 'printemps') {
      const rouverts = rouvrirAuPrintemps(d, c);
      if (rouverts.length) a.nouvelles.push(`Le printemps rouvre : ${rouverts.join(', ')}`);
    }
    noter(d, c, c.numero + 1, `Début de la saison : ${titreSaison(suivante)}`);
  }

  // 2. Expérience, 3. progression.
  const cfg = d.apresMission.experience;
  const momentVictoire = moments.find((m) => m.id === 'premiere-victoire');
  for (const id of participants) {
    const p = perso(x, id);
    if (!vivant(p)) continue;
    const abattus = s.tableau?.[id] ?? 0;
    const gains = [{ raison: 'a survécu', xp: cfg.survie }];
    if (abattus) gains.push({ raison: `${abattus} ennemi${abattus > 1 ? 's' : ''} hors de combat`, xp: abattus * cfg.parEnnemi });
    if (victoire) gains.push({ raison: 'objectif atteint', xp: cfg.objectif });
    if (a.xpBonus[id]) gains.push({ raison: 'blessure grave', xp: a.xpBonus[id] });
    if (a.xpEnRoute?.[id]) gains.push({ raison: 'en route', xp: a.xpEnRoute[id] });
    if (a.xpVille?.[id]) gains.push({ raison: a.xpVille[id].raison, xp: a.xpVille[id].xp });
    if (a.objectifSecondaire?.reussi) gains.push({ raison: 'objectif secondaire', xp: d.monde.objectifsSecondaires.xp });
    if (juges.xp?.perso === id) gains.push({ raison: `a vaincu ${juges.xp.nom}`, xp: juges.xp.xp });
    const avant = p.xp;
    p.xp += gains.reduce((t, g) => t + g.xp, 0);
    if (victoire && p.victoires === 0 && momentVictoire && libre(p)) {
      const de = lancer(x, momentVictoire.de);
      if (de >= momentVictoire.sur[0] && de <= momentVictoire.sur[1]) gagnerTrait(x, p, momentVictoire.trait, momentVictoire.texte, a.moments);
    }
    p.missions += 1;
    p.abattus += abattus;
    if (victoire) p.victoires += 1;
    a.experience.push({ perso: id, gains, avant, apres: p.xp });
    // Un exploit donne un surnom : le personnage le garde jusqu'à sa mort.
    const surnom = gagnerSurnom(x.t, d, c, p, {
      abattus, rival: juges.xp?.perso === id ? 1 : 0, oeil: p.yeuxPerdus ?? 0, blesse: p.blessuresGraves ?? 0,
    });
    if (surnom) {
      a.moments.push(surnom);
      noter(d, c, c.numero, surnom);
    }
    // Les cases de la piste cochées pendant cette mission, dans l'ordre.
    for (const kase of pisteDe(d, p).filter((k) => k.xp > avant && k.xp <= p.xp)) {
      if (kase.type === 'progression') progresser(x, p, kase);
      else debloquer(x, p, kase);
    }
  }

  // 4. Exploration, puis récompense ou revers.
  explorer(x);
  const table = d.exploration.recompenses;
  const des = [x.t.d6(), x.t.d6()];
  const total = des[0] + des[1];
  const r = table.table.find((k) => total >= k.de[0] && total <= k.de[1]);
  a.recompense = { des, total, id: r.id, nom: r.nom, texte: r.texte, notes: [] };
  appliquerEffets(x, r.effets, { perso: null, notes: a.recompense.notes, origine: r.nom, titre: r.nom });

  // Classe et familier qui rapportent au retour : Artisan, Pie voleuse.
  const tables = tablesAtouts(d);
  const libres = participantsLibres(x);
  const artisan = libres.find((p) => atoutsDe(p, tables).atouts.artisan);
  if (artisan) {
    const n = Number(atoutsDe(artisan, tables).atouts.artisan);
    creerChoix(x, {
      type: 'effets', titre: `${artisan.nom}, artisan : +${n} au retour`, perso: artisan.id,
      options: [{ valeur: 0, libelle: `+${n} Bois` }, { valeur: 1, libelle: `+${n} Pierre` }],
      effets: [[{ ressource: { B: n } }], [{ ressource: { P: n } }]], origine: 'Artisan',
    });
  }
  for (const p of libres) {
    const pie = atoutsDe(p, tables).atouts['ecus-retour'];
    if (!pie) continue;
    const n = lancer(x, pie);
    c.bourses[p.siege] = (c.bourses[p.siege] ?? 0) + n;
    a.notes.push(`La pie voleuse de ${p.nom} rapporte ${n} écus à son joueur`);
  }

  // Le marché du retour.
  remplirMarche(x);
  x.ev.push({ type: 'apres-mission', numero: c.numero, victoire });
  return fermer(x);
}

function choixRancon(x, p) {
  if (x.a.choix.some((k) => k.type === 'rancon' && k.perso === p.id && k.resolu == null)) return;
  const stock = Object.entries(x.c.stock).filter(([k]) => k !== 'R').reduce((t, [, v]) => t + v, 0);
  const options = [];
  if (stock >= p.rancon) options.push({ valeur: 'payer', libelle: `payer ${p.rancon} ressources (le stock en a ${stock})` });
  options.push({ valeur: 'attendre', libelle: 'attendre : il reste captif, la question revient au prochain retour' });
  options.push({ valeur: 'abandonner', libelle: 'l\'abandonner : il est perdu' });
  creerChoix(x, { type: 'rancon', perso: p.id, titre: `${p.nom} est captif : rançon de ${p.rancon} ressources`, options });
}

/** Un mort ou un perdu quitte la campagne pour le cimetière ; son équipement revient au groupe s'il a gagné. */
function enterrer(x, p, cause) {
  const { c, a, d } = x;
  // Mort au retour de cette mission : elle n'est pas encore comptée dans ses états de service.
  const pasEncoreCompte = a.participants.includes(p.id) && !a.experience.some((e) => e.perso === p.id);
  c.cimetiere.push({
    id: p.id, nom: p.nom, surnom: p.surnom, archetype: p.archetype, metier: p.metier, siege: p.siege, role: p.role,
    missions: p.missions + (pasEncoreCompte ? 1 : 0),
    abattus: p.abattus + (pasEncoreCompte ? x.s.tableau?.[p.id] ?? 0 : 0), competences: p.competences, sequelles: p.sequelles, equipement: p.equipement,
    cause, mission: c.numero,
  });
  noter(d, c, c.numero, `${p.nom}${p.surnom ? ` ${p.surnom}` : ''} meurt (${cause})`);
  if (a.victoire && cause === 'blessure grave') {
    for (const id of p.equipement) a.objets.push({ id: `o${a.prochainObjet++}`, objet: id, genre: genreObjet(d, id), origine: `équipement de ${p.nom}`, attribue: null });
    if (p.familier) a.objets.push({ id: `o${a.prochainObjet++}`, objet: p.familier, genre: 'familier', origine: `familier de ${p.nom}`, attribue: null });
  }
  c.personnages = c.personnages.filter((k) => k.id !== p.id);
}

/**
 * Les offres limitées du marché : les objets communs sont toujours en vente une fois débloqués ;
 * les rares n'arrivent qu'ici, sur un test de 2D6 au moins égal à leur rareté (Débrouillard, Intendant).
 */
function remplirMarche(x) {
  const { d, a, c } = x;
  const cfg = d.apresMission.marche;
  const tables = tablesAtouts(d);
  const libres = participantsLibres(x);
  const intendant = libres.some((p) => atoutsDe(p, tables).atouts['offre-marche']) ? cfg.parIntendant : 0;
  // La Foire de l'été rend les objets rares plus faciles à trouver toute la saison.
  const foire = effetsDeSaison(c, saisonDe(d, c.numero)).reduce((t, e) => t + (e.rarete ?? 0), 0);
  const bonus = Math.max(0, ...libres.map((p) => Number(atoutsDe(p, tables).atouts.rarete) || 0)) + foire;
  // Un colporteur peut apporter un objet rare que le Marché n'a pas encore débloqué.
  const pool = catalogue(d).filter((o) => typeof o.rarete === 'number' && String(o.vendu_par).startsWith('marche') && verrouMarchandise(d, c, o) && o.v1 === 'oui');
  const essais = cfg.raresEssayes + intendant + raresEnPlus(d, c.ville);
  for (let i = 0; i < essais && pool.length; i++) {
    const o = pool.splice(x.t.entre(0, pool.length - 1), 1)[0];
    if (x.t.d6() + x.t.d6() + bonus >= o.rarete) a.marche.offres.push({ id: `m${a.prochainObjet++}`, objet: o.id, prix: o.prix, origine: 'objet rare' });
  }
}

// ---------- Actions de l'après-mission ----------

export function appliquerApres(etat, action, donnees) {
  if (!donnees) return refus(etat, "les tables de l'après-mission manquent");
  switch (action.type) {
    case 'resoudre': return resoudre(etat, action, donnees);
    case 'lots': return repartir(etat, action, donnees);
    case 'etape-suivante': return etapeSuivante(etat, donnees);
    case 'terminer': return terminer(etat, action, donnees);
    case 'construire': return enVille(etat, action, donnees, (x) => lancerChantier(donnees, x.c, action.batiment), { type: 'chantier', batiment: action.batiment, nom: donnees.batiments.find((b) => b.id === action.batiment)?.nom });
    case 'reparer': return enVille(etat, action, donnees, (x) => reparer(donnees, x.c, action.batiment), { type: 'reparation', batiment: action.batiment, nom: donnees.batiments.find((b) => b.id === action.batiment)?.nom });
    case 'annuler-chantier': return enVille(etat, action, donnees, (x) => annulerChantier(donnees, x.c, action.batiment), { type: 'chantier-annule', batiment: action.batiment, nom: donnees.batiments.find((b) => b.id === action.batiment)?.nom });
    case 'recruter': {
      const champion = etat.campagne.personnages.find((p) => p.id === action.champion);
      if (champion && horsDeSonOnglet(etat, action, champion.siege)) return refus(etat, "ce n'est pas ton champion");
      return enVille(etat, action, donnees, (x) => engager(donnees, x.c, action.recrue, action.champion ?? null), { type: 'recrue-engagee', perso: action.recrue, champion: action.champion ?? null, nom: etat.campagne.garnison?.find((p) => p.id === action.recrue)?.nom, nomChampion: champion?.nom });
    }
    // Garnison (décision du 8 décembre) : un champion prend un suivant disponible, ou rend le sien.
    case 'affecter': {
      const champion = etat.campagne.personnages.find((p) => p.id === action.champion);
      if (champion && horsDeSonOnglet(etat, action, champion.siege)) return refus(etat, "ce n'est pas ton champion");
      const nom = etat.campagne.personnages.find((p) => p.id === action.suivant)?.nom;
      return enVille(etat, action, donnees, (x) => affecter(donnees, x.c, action.suivant, action.champion), { type: 'suivant-pris', nom, nomChampion: champion?.nom });
    }
    case 'liberer': {
      const p = etat.campagne.personnages.find((k) => k.id === action.suivant);
      if (p && horsDeSonOnglet(etat, action, p.siege)) return refus(etat, "ce n'est pas ton suivant");
      return enVille(etat, action, donnees, (x) => liberer(x.c, action.suivant), { type: 'suivant-rendu', nom: p?.nom });
    }
    // Guilde : changer la classe d'un personnage ou le rôle d'un champion, contre des écus.
    case 'changer-classe':
    case 'changer-role': {
      const p = etat.campagne.personnages.find((k) => k.id === action.perso);
      if (p && horsDeSonOnglet(etat, action, p.siege)) return refus(etat, "ce n'est pas ton personnage");
      const quoi = action.type === 'changer-classe' ? 'classe' : 'role';
      const valeur = action[quoi];
      const nouveau = quoi === 'classe' ? donnees.classes.find((k) => k.id === valeur)?.nom : donnees.archetypes.find((k) => k.id === valeur)?.nom;
      return enVille(etat, action, donnees, (x) => changerALaGuilde(x.t, donnees, x.s.regles, x.c, action.perso, quoi, valeur), { type: 'guilde', quoi, nom: p?.nom, nouveau });
    }
    case 'partager': return partager(etat, action, donnees);
    case 'attribuer': return attribuer(etat, action, donnees);
    case 'acheter': return acheter(etat, action, donnees);
    case 'vendre': return vendre(etat, action, donnees);
    case 'acheter-familier': return acheterFamilier(etat, action, donnees);
    case 'troquer': return enVille(etat, action, donnees, (x) => troquer(donnees, x.c, action.donne, action.recoit, action.fois), { type: 'troc', donne: action.donne, recoit: action.recoit });
    case 'benir': {
      const p = etat.campagne.personnages.find((k) => k.id === action.perso);
      if (p && horsDeSonOnglet(etat, action, p.siege)) return refus(etat, "ce n'est pas ton personnage");
      return enVille(etat, action, donnees, (x) => benir(donnees, x.c, action.perso), { type: 'benediction', nom: p?.nom });
    }
    case 'prendre':
    case 'ranger':
    case 'donner': return inventaire(etat, action, donnees);
    case 'promouvoir': {
      const p = etat.campagne.personnages.find((k) => k.id === action.perso);
      if (!['joueurs', 'ville'].includes(etat.apres.etape)) return refus(etat, 'une promotion se fait dans l\'onglet du joueur ou en ville');
      if (p && horsDeSonOnglet(etat, action, p.siege ?? action.siege)) return refus(etat, "ce n'est pas ton suivant");
      const x = ouvrir(etat, donnees);
      const raison = promouvoir(x.t, donnees, x.s.regles, x.c, action.perso, action.siege ?? null);
      if (raison) return refus(etat, raison);
      const q = perso(x, action.perso);
      x.ev.push({ type: 'promotion', perso: q.id, nom: q.nom, classe: q.metier, capacites: q.capacites.filter((k) => k.debloquee).length });
      return fermer(x);
    }
    case 'mission-suivante': return missionSuivante(etat, donnees);
    default: return refus(etat, "la mission est finie : cette action n'a plus cours");
  }
}

function resoudre(etat, action, donnees) {
  const choix = etat.apres.choix.find((k) => k.id === action.choix);
  if (!choix) return refus(etat, 'choix inconnu');
  if (choix.resolu != null) return refus(etat, 'choix déjà fait');
  const option = choix.options.find((o) => String(o.valeur) === String(action.option));
  if (!option) return refus(etat, 'option inconnue');
  if (choix.perso) {
    const siege = siegeDe(etat, choix.perso);
    if (horsDeSonOnglet(etat, action, siege)) return refus(etat, "ce n'est pas ton onglet");
    if (etat.apres.etape === 'recap' || (etat.apres.etape === 'joueurs' && etat.apres.termines[siege])) return refus(etat, 'cet onglet est terminé');
  } else if (etat.apres.etape !== 'partage') return refus(etat, 'ce choix du groupe se fait au partage');
  const x = ouvrir(etat, donnees);
  const k = x.a.choix.find((c) => c.id === choix.id);
  k.resolu = option.valeur;
  const p = k.perso ? perso(x, k.perso) : null;
  if (k.type === 'competence' && p.competences.includes(option.valeur)) return refus(etat, `${p.nom} a déjà cette compétence`);
  if (k.type === 'capacite' && p.capacites.find((c) => c.id === option.valeur)?.debloquee) return refus(etat, `${p.nom} a déjà cette capacité`);
  const notes = [];
  switch (k.type) {
    case 'capacite': {
      p.capacites.find((c) => c.id === option.valeur).debloquee = true;
      for (const autre of x.a.choix.filter((c) => c.resolu == null && c.type === 'capacite' && c.perso === p.id)) {
        autre.options = autre.options.filter((o) => o.valeur !== option.valeur);
      }
      break;
    }
    case 'competence': {
      p.competences.push(option.valeur);
      // Une autre progression du même personnage ne propose plus cette compétence ; sans plus rien
      // à proposer, elle devient +1 à une caractéristique au choix.
      for (const autre of x.a.choix.filter((c) => c.resolu == null && c.type === 'competence' && c.perso === p.id)) {
        autre.options = autre.options.filter((o) => o.valeur !== option.valeur);
        if (!autre.options.length) {
          autre.type = 'stat';
          autre.titre = `${p.nom} : +1 à une caractéristique au choix`;
          autre.options = CARACTERISTIQUES.filter((c) => sousLeMax(x, p, c)).map((c) => ({ valeur: c, libelle: `+1 ${NOMS_CARAC[c]} (${p.profil[c]} → ${p.profil[c] + 1})`, court: `+1 ${NOMS_CARAC[c]}` }));
        }
      }
      break;
    }
    case 'stat': p.profil[option.valeur] += 1; break;
    case 'classe': p.classe = option.valeur; break;
    case 'objet': x.a.objets.push({ id: `o${x.a.prochainObjet++}`, objet: option.valeur, genre: genreObjet(x.d, option.valeur), origine: k.origine ?? 'trouvaille', attribue: null }); break;
    case 'effets': appliquerEffets(x, k.effets[option.valeur], { perso: p, notes, origine: k.origine ?? k.titre, titre: k.titre }); break;
    case 'rancon': {
      if (option.valeur === 'payer') {
        payer(x, p.rancon, notes);
        p.etat = 'actif';
        delete p.rancon;
      } else if (option.valeur === 'abandonner') {
        p.etat = 'perdu';
        enterrer(x, p, 'perdu, captif abandonné');
      }
      break;
    }
    default: break;
  }
  k.notes = notes;
  if (k.ville) noter(x.d, x.c, x.c.numero, `${k.titre} : ${option.libelle}${notes.length ? ` (${notes.join(' ; ')})` : ''}`);
  x.ev.push({ type: 'choix-fait', choix: k.id, perso: k.perso ?? null, option: option.valeur, libelle: option.court ?? option.libelle, notes });
  return fermer(x);
}

/** Paie une somme avec le stock, par tranches de 50 prises dans les ressources les plus abondantes. */
function payer(x, montant, notes) {
  const stock = x.c.stock;
  let reste = montant;
  const pris = {};
  while (reste > 0) {
    const [k] = Object.entries(stock).filter(([r, v]) => r !== 'R' && v > 0).sort((p, q) => q[1] - p[1])[0] ?? [];
    if (!k) break;
    const n = Math.min(50, reste, stock[k]);
    stock[k] -= n;
    pris[k] = (pris[k] ?? 0) + n;
    reste -= n;
  }
  notes.push(`payé : ${Object.entries(pris).map(([k, v]) => `${v} ${NOMS_RESSOURCES[k]}`).join(', ')}`);
}

function repartir(etat, action, donnees) {
  if (etat.apres.etape !== 'partage') return refus(etat, 'les lots se répartissent au partage');
  const ex = etat.apres.exploration;
  const total = (ex?.lots ?? 0) + (ex?.lotsEnPlus ?? 0);
  const r = action.repartition ?? {};
  const cles = donnees.economie.exploration.ressourcesAuChoix;
  if (Object.keys(r).some((k) => !cles.includes(k)) || Object.values(r).some((v) => !Number.isInteger(v) || v < 0)) return refus(etat, 'répartition illisible');
  if (Object.values(r).reduce((t, v) => t + v, 0) !== total) return refus(etat, `il faut répartir ${total} lot${total > 1 ? 's' : ''}`);
  const x = ouvrir(etat, donnees);
  x.a.exploration.repartition = Object.fromEntries(cles.map((k) => [k, r[k] ?? 0]));
  return fermer(x);
}

/** Sièges qui reçoivent une part : ceux qui ont encore un personnage vivant. */
const siegesVivants = (c) => [...new Set(c.personnages.filter(vivant).map((p) => p.siege).filter((n) => n != null))].sort((p, q) => p - q);

/** Un joueur a fini son onglet ; quand tous ont fini, le récap s'ouvre pour tout le monde. */
function terminer(etat, action, donnees) {
  const a = etat.apres;
  if (a.etape !== 'joueurs' && a.etape !== 'marche') return refus(etat, 'les onglets des joueurs sont fermés');
  const siege = Number(action.siege);
  if (!a.sieges.includes(siege)) return refus(etat, 'joueur inconnu');
  if (horsDeSonOnglet(etat, action, siege)) return refus(etat, "ce n'est pas ton onglet");
  if (a.termines[siege]) return refus(etat, 'onglet déjà terminé');
  const reste = a.choix.filter((k) => k.resolu == null && k.perso && siegeDe(etat, k.perso) === siege).length;
  if (reste) return refus(etat, `encore ${reste} choix à faire`);
  const x = ouvrir(etat, donnees);
  x.a.termines[siege] = true;
  x.ev.push({ type: 'apres-termine', siege });
  if (x.a.etape === 'joueurs' && x.a.sieges.every((n) => x.a.termines[n])) {
    x.a.etape = 'recap';
    x.ev.push({ type: 'apres-etape', etape: 'recap' });
  }
  return fermer(x);
}

function etapeSuivante(etat, donnees) {
  const a = etat.apres;
  if (a.etape === 'joueurs') return refus(etat, 'chaque joueur termine d\'abord son onglet');
  if (a.etape === 'partage') return ouvrirMarche(etat, donnees);
  if (a.etape === 'marche') return allerEnVille(etat, donnees);
  if (a.etape !== 'recap') return refus(etat, 'reste la mission suivante');
  const x = ouvrir(etat, donnees);
  // Partage par défaut : à parts égales entre les joueurs qui ont encore un personnage.
  const sieges = siegesVivants(x.c);
  const ecus = x.a.butin.ecus;
  x.a.partage = Object.fromEntries(sieges.map((n, i) => [n, Math.floor(ecus / sieges.length) + (i < ecus % sieges.length ? 1 : 0)]));
  x.a.etape = 'partage';
  x.ev.push({ type: 'apres-etape', etape: 'partage' });
  return fermer(x);
}

/** Une action de la ville (chantier, recrue) : `faire` change la campagne et rend un refus ou null. */
function enVille(etat, action, donnees, faire, evenement) {
  if (etat.apres.etape !== 'ville') return refus(etat, 'cela se fait en ville, après le marché');
  const x = ouvrir(etat, donnees);
  const avant = x.c.ville?.niveau;
  const raison = faire(x);
  if (raison) return refus(etat, raison);
  x.ev.push(evenement);
  if (x.c.ville?.niveau !== avant) x.ev.push({ type: 'ville-niveau', niveau: x.c.ville.niveau });
  return fermer(x);
}

/** Fin du marché : la ville, avec ses chantiers et les recrues proposées. */
function allerEnVille(etat, donnees) {
  const attente = etat.apres.sieges.filter((n) => !etat.apres.termines[n]);
  if (attente.length) return refus(etat, `en attente du marché : ${attente.map((n) => `Joueur ${n}`).join(', ')}`);
  const x = ouvrir(etat, donnees);
  proposerRecrues(x.t, donnees, x.s.regles, x.c);
  x.a.etape = 'ville';
  x.ev.push({ type: 'apres-etape', etape: 'ville' });
  return fermer(x);
}

/** Fin du partage : lots au stock, parts aux bourses, objets laissés à la réserve ; le marché ouvre. */
function ouvrirMarche(etat, donnees) {
  const reste = etat.apres.choix.filter((k) => k.resolu == null).length;
  if (reste) return refus(etat, `encore ${reste} choix à faire`);
  const x = ouvrir(etat, donnees);
  const { c, a } = x;
  const valeur = donnees.economie.exploration.valeurDuLot;
  for (const [k, n] of Object.entries(a.exploration?.repartition ?? {})) c.stock[k] = (c.stock[k] ?? 0) + n * valeur;
  for (const [k, n] of Object.entries(a.ressourcesMission ?? {})) c.stock[k] = (c.stock[k] ?? 0) + n;
  for (const [n, v] of Object.entries(a.partage)) c.bourses[n] = (c.bourses[n] ?? 0) + v;
  for (const o of a.objets.filter((k) => !k.attribue)) c.reserve.push(o.objet);
  a.etape = 'marche';
  a.termines = {};
  x.ev.push({ type: 'apres-etape', etape: 'marche' });
  return fermer(x);
}

function partager(etat, action, donnees) {
  if (etat.apres.etape !== 'partage') return refus(etat, "le partage se fait à l'étape du partage");
  const { de, vers } = action;
  const ecus = Number(action.ecus);
  if (!Number.isInteger(ecus) || ecus <= 0) return refus(etat, 'somme illisible');
  if (!(de in etat.apres.partage) || !(vers in etat.apres.partage) || String(de) === String(vers)) return refus(etat, 'joueur inconnu');
  if (etat.apres.partage[de] < ecus) return refus(etat, "pas assez d'écus dans cette part");
  const x = ouvrir(etat, donnees);
  x.a.partage[de] -= ecus;
  x.a.partage[vers] += ecus;
  return fermer(x);
}

function attribuer(etat, action, donnees) {
  if (etat.apres.etape !== 'partage') return refus(etat, 'les objets se répartissent au partage');
  const objet = etat.apres.objets.find((o) => o.id === action.objet);
  if (!objet) return refus(etat, 'objet inconnu');
  const p = action.perso ? etat.campagne.personnages.find((k) => k.id === action.perso) : null;
  if (action.perso && !vivant(p)) return refus(etat, 'personnage inconnu');
  if (p && objet.genre === 'familier' && p.familier && objet.attribue !== p.id) return refus(etat, `${p.nom} a déjà un familier`);
  const x = ouvrir(etat, donnees);
  const o = x.a.objets.find((k) => k.id === objet.id);
  // Reprendre l'objet à celui qui l'avait reçu.
  if (o.attribue) {
    const ancien = perso(x, o.attribue);
    if (ancien) {
      if (o.genre === 'familier') ancien.familier = null;
      else {
        const i = ancien.equipement.indexOf(o.objet);
        if (i >= 0) ancien.equipement.splice(i, 1);
      }
    }
  }
  o.attribue = p?.id ?? null;
  if (p) {
    const q = perso(x, p.id);
    if (o.genre === 'familier') q.familier = o.objet;
    else q.equipement.push(o.objet);
  }
  return fermer(x);
}

/** Le marché est dans l'onglet de chaque joueur, pour son champion et ses suivants. */
function marcheOuvert(etat, action, p) {
  if (etat.apres.etape !== 'marche') return 'le marché ouvre après le partage';
  if (horsDeSonOnglet(etat, action, p.siege)) return "ce n'est pas ton personnage";
  if (etat.apres.termines[p.siege]) return 'cet onglet est terminé';
  return null;
}

/** Acheter : un objet commun débloqué (action.objet), ou une offre rare du marché (action.offre). */
function acheter(etat, action, donnees) {
  const p = etat.campagne.personnages.find((k) => k.id === action.perso);
  if (!vivant(p)) return refus(etat, 'personnage inconnu');
  const ferme = marcheOuvert(etat, action, p);
  if (ferme) return refus(etat, ferme);
  let offre = action.offre ? etat.apres.marche.offres.find((o) => o.id === action.offre) : null;
  if (action.offre && !offre) return refus(etat, 'offre inconnue');
  const o = marchandise(donnees, offre?.objet ?? action.objet);
  if (!o) return refus(etat, 'objet inconnu');
  if (!offre) {
    const verrou = verrouMarchandise(donnees, etat.campagne, o);
    if (verrou) return refus(etat, `${o.nom} : ${verrou}`);
  }
  const x = ouvrir(etat, donnees);
  const q = perso(x, p.id);
  const qualite = Boolean(action.qualite) && !offre;
  if (qualite && !qualiteEnVente(donnees, etat.campagne, o)) return refus(etat, 'arme de qualité : il faut la Forge niveau 2');
  let prix = offre?.prix ?? prixEnVille(donnees, etat.campagne, o, { qualite });
  const notes = [];
  // Marchandage : -2D6 écus sur un objet, une fois par après-mission.
  const marchandage = atoutsDe(q, tablesAtouts(donnees)).atouts.marchandage;
  if (marchandage && !x.a.marche.marchandage.includes(q.id)) {
    const remise = lancer(x, marchandage);
    prix = Math.max(1, prix - remise);
    x.a.marche.marchandage.push(q.id);
    notes.push(`marchandage : -${remise} écus`);
  }
  if ((x.c.bourses[q.siege] ?? 0) < prix) return refus(etat, `pas assez d'écus : ${prix} pour ${x.c.bourses[q.siege] ?? 0}`);
  x.c.bourses[q.siege] -= prix;
  q.equipement.push(o.id);
  if (qualite) q.qualite = [...(q.qualite ?? []), o.id];
  if (offre) x.a.marche.offres = x.a.marche.offres.filter((k) => k.id !== offre.id);
  x.a.echanges.push({ type: 'achat', perso: q.id, objet: o.id, prix });
  x.ev.push({ type: 'achat', perso: q.id, objet: o.id, nom: qualite ? `${o.nom} de qualité` : o.nom, prix, notes });
  return fermer(x);
}

/** Acheter un familier vendu en ville (chien de chasse de la Cabane, niveau 2). */
function acheterFamilier(etat, action, donnees) {
  const p = etat.campagne.personnages.find((k) => k.id === action.perso);
  if (!vivant(p)) return refus(etat, 'personnage inconnu');
  const ferme = marcheOuvert(etat, action, p);
  if (ferme) return refus(etat, ferme);
  const vente = familiersEnVente(donnees, etat.campagne).find((k) => k.id === action.familier);
  if (!vente) return refus(etat, "ce familier n'est pas en vente");
  if (p.familier) return refus(etat, `${p.nom} a déjà un familier`);
  if ((etat.campagne.bourses[p.siege] ?? 0) < vente.prix) return refus(etat, `pas assez d'écus : ${vente.prix}`);
  const x = ouvrir(etat, donnees);
  const q = perso(x, p.id);
  x.c.bourses[q.siege] -= vente.prix;
  q.familier = vente.id;
  x.ev.push({ type: 'achat', perso: q.id, objet: vente.id, nom: vente.nom, prix: vente.prix, notes: [] });
  return fermer(x);
}


/**
 * L'inventaire, au marché et en ville : prendre un objet à la réserve (gratuit), l'y ranger, ou le
 * donner à un autre de ses personnages. Les règles du déplacement sont dans src/core/inventaire.js.
 */
function inventaire(etat, action, donnees) {
  if (!['marche', 'ville'].includes(etat.apres.etape)) return refus(etat, "l'inventaire s'ouvre au marché, après le partage");
  const de = action.type === 'prendre' ? null : action.perso;
  const vers = { prendre: action.perso, ranger: null, donner: action.a }[action.type];
  for (const id of [de, vers]) {
    const p = id && etat.campagne.personnages.find((k) => k.id === id);
    if (p && horsDeSonOnglet(etat, action, p.siege)) return refus(etat, "ce n'est pas ton personnage");
  }
  const x = ouvrir(etat, donnees);
  const raison = deplacerObjet(donnees, x.c, { objet: action.objet, de, vers });
  if (raison) return refus(etat, raison);
  const type = { prendre: 'prise', ranger: 'rangement', donner: 'don' }[action.type];
  x.ev.push({ type, perso: de ?? vers, a: action.type === 'donner' ? vers : null, objet: action.objet, nom: nomObjet(donnees, action.objet) });
  return fermer(x);
}

function vendre(etat, action, donnees) {
  const p = etat.campagne.personnages.find((k) => k.id === action.perso);
  if (!vivant(p) || !p.equipement.includes(action.objet)) return refus(etat, "il n'a pas cet objet");
  const ferme = marcheOuvert(etat, action, p);
  if (ferme) return refus(etat, ferme);
  const objet = objetDe(donnees, action.objet);
  if (!objet || objet.type === 'naturelle') return refus(etat, 'cela ne se vend pas');
  const x = ouvrir(etat, donnees);
  const q = perso(x, p.id);
  q.equipement.splice(q.equipement.indexOf(action.objet), 1);
  const prix = Math.floor(objet.prix * donnees.apresMission.marche.venteAuPrixDe);
  x.c.bourses[q.siege] = (x.c.bourses[q.siege] ?? 0) + prix;
  x.a.echanges.push({ type: 'vente', perso: q.id, objet: action.objet, prix });
  x.ev.push({ type: 'vente', perso: q.id, objet: action.objet, prix });
  return fermer(x);
}

/** La mission suivante : la mission 1 rejouée (décision du 7 décembre), avec les mêmes personnages. */
function missionSuivante(etat, donnees) {
  if (etat.apres.etape !== 'ville') return refus(etat, "d'abord les onglets, le récap, le partage, le marché et la ville");
  const x = ouvrir(etat, donnees);
  const { c } = x;
  if (!c.personnages.some(libre)) return refus(etat, 'plus personne ne peut partir en mission');
  // La carte du monde s'ouvre : le groupe choisit sa prochaine mission (étape 11).
  ouvrirLaCarte(x);
  return fermer(x);
}

// ---------- Jeu automatique ----------

/** Le choix que ferait le groupe en jeu automatique. */
function optionParDefaut(etat, choix) {
  if (choix.type === 'rancon') return choix.options.some((o) => o.valeur === 'payer') ? 'payer' : 'attendre';
  if (choix.type === 'classe') return choix.options.find((o) => o.valeur === 'porte-etendard')?.valeur ?? choix.options[0].valeur;
  if (choix.type === 'competence') {
    const p = etat.campagne.personnages.find((k) => k.id === choix.perso);
    return choix.options.find((o) => !p?.competences.includes(o.valeur))?.valeur ?? choix.options[0].valeur;
  }
  if (choix.type === 'capacite') {
    const p = etat.campagne.personnages.find((k) => k.id === choix.perso);
    return choix.options.find((o) => !p?.capacites?.find((c) => c.id === o.valeur)?.debloquee)?.valeur ?? choix.options[0].valeur;
  }
  return choix.options[0].valeur;
}

/** Prochaine action de l'après-mission en jeu automatique, ou null. */
export function actionParDefaut(etat) {
  if (etat.mode === 'carte') return actionParDefautMonde(etat);
  if (etat.mode !== 'apres') {
    if (!etat.issue || !etat.campagne) return null;
    if (etat.mission?.duel) return { type: 'reprendre-trajet' };
    return etat.mission?.petit && etat.issue.victoire && personneDebout(etat) ? { type: 'reprendre-trajet' } : { type: 'apres-mission' };
  }
  const a = etat.apres;
  if (a.etape === 'joueurs') {
    const choix = a.choix.find((k) => k.resolu == null && k.perso && !a.termines[siegeDe(etat, k.perso)]);
    if (choix) return { type: 'resoudre', choix: choix.id, option: optionParDefaut(etat, choix) };
    return { type: 'terminer', siege: a.sieges.find((n) => !a.termines[n]) };
  }
  if (a.etape === 'recap') return { type: 'etape-suivante' };
  if (a.etape === 'partage') {
    const choix = a.choix.find((k) => k.resolu == null);
    if (choix) return { type: 'resoudre', choix: choix.id, option: optionParDefaut(etat, choix) };
    return { type: 'etape-suivante' };
  }
  if (a.etape === 'marche') {
    const siege = a.sieges.find((n) => !a.termines[n]);
    return siege != null ? { type: 'terminer', siege } : { type: 'etape-suivante' };
  }
  return { type: 'mission-suivante' };
}
