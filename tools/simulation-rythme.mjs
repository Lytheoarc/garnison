// Simulation du rythme de la ville (étape 2 du GDD).
// Joue des campagnes « sur le papier », sans combat détaillé, avec les chiffres de data/,
// et mesure la mission à laquelle la ville atteint chaque niveau.
// Objectif du GDD : la cité vers la 12e mission (4 sessions de 2 heures).
//
// Règles prises en compte : chantiers sans limite de nombre, récompenses tirées entre un
// minimum et un maximum, Bois brûlé à chaque mission d'hiver, anneaux de mission ouverts
// par le niveau de la ville (et un de plus avec la charrette).
//
// Lancer : node tools/simulation-rythme.mjs [campagnes] [missions] [--niveau2-compte]

import { readFile } from 'node:fs/promises';
import { chargerDonnees, lireQuantites, lireRegles } from '../src/core/donnees.js';
import { Tirage, graine } from '../src/core/des.js';

const options = process.argv.slice(2).filter((a) => a.startsWith('--'));
const nombres = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const CAMPAGNES = Number(nombres[0] ?? 2000);
const MISSIONS = Number(nombres[1] ?? 18);
// --niveau2-compte : une amélioration compte comme un bâtiment de plus dans les seuils.
const NIVEAU2_COMPTE = options.includes('--niveau2-compte');

// Réglages propres à la simulation (pas des règles du jeu).
const HORS_SIMULATION = new Set(['poudrerie', 'batterie-de-canons']); // après la V1
const MEULE_DES_LA_MISSION = 4; // la meule du Moulin se rapporte en mission

const donnees = await chargerDonnees((f) => readFile(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const eco = donnees.economie;
const NIVEAUX = eco.niveaux;
const INDEX_NIVEAU = Object.fromEntries(NIVEAUX.map((n, i) => [n.id, i]));
const RESSOURCES = Object.keys(eco.missions.partDesRessources);
const STOCK_VIDE = Object.fromEntries(Object.keys(eco.ressources).map((r) => [r, 0]));
const LOT = eco.exploration.valeurDuLot;
const BOIS_HIVER = eco.hiver.boisBruleParMission;

const BATIMENTS = donnees.batiments
  .filter((b) => !HORS_SIMULATION.has(b.id))
  .map((b) => ({
    id: b.id,
    nom: b.nom,
    palier: INDEX_NIVEAU[b.palier],
    cout: [null, lireQuantites(b.cout1), lireQuantites(b.cout2)],
    prod: [null, lireQuantites(b.prod1), lireQuantites(b.prod2)],
    regles: [null, lireRegles(b.regles1), lireRegles(b.regles2)],
  }));
const PAR_ID = new Map(BATIMENTS.map((b) => [b.id, b]));

const somme = (q) => Object.values(q).reduce((a, b) => a + b, 0);
const arrondi50 = (x) => Math.round(x / 50) * 50;
const saisonDe = (mission) => eco.saisons[Math.floor((mission - 1) / eco.rythme.missionsParSaison) % eco.saisons.length];

function reglesActives(bati) {
  const liste = [];
  for (const [id, niv] of bati) for (const r of PAR_ID.get(id).regles[niv]) liste.push({ ...r, source: id });
  return liste;
}

function totalRegle(bati, code) {
  let v = 0;
  for (const r of reglesActives(bati)) if (r.code === code) v += Number(r.args[0]);
  return v;
}

function tirerRessource(t) {
  let n = t.entre(1, 100);
  for (const r of RESSOURCES) {
    n -= eco.missions.partDesRessources[r];
    if (n <= 0) return r;
  }
  return RESSOURCES[0];
}

// Bois à garder pour les missions d'hiver des trois prochaines missions.
function boisPourLHiver(mission) {
  let n = 0;
  for (let m = mission + 1; m <= mission + eco.rythme.missionsParSaison; m++) if (saisonDe(m).id === 'hiver') n += BOIS_HIVER;
  return n;
}

// Ressource la plus utile au groupe : celle qui manque le plus pour ses prochains chantiers.
function ressourceUtile(etat) {
  const besoins = { B: boisPourLHiver(etat.mission ?? 1), P: 0, F: 0, V: entretienParSaison(etat.bati) };
  for (const c of cibles(etat)) for (const [r, n] of Object.entries(c.b.cout[c.niveau])) besoins[r] = (besoins[r] ?? 0) + n;
  let meilleure = 'P';
  let manque = 0;
  for (const r of Object.keys(eco.exploration.poidsDesLots)) {
    const m = (besoins[r] ?? 0) - etat.stock[r];
    if (m > manque) { manque = m; meilleure = r; }
  }
  return meilleure;
}

// Lots de 100 : les lots d'exploration sont au choix du groupe ; pour les récompenses,
// le groupe choisit parmi 3 missions, donc une fois sur deux la ressource utile.
function ajouterLots(etat, lots, t, bilan, poste, auChoix) {
  for (let i = 0; i < lots; i++) {
    const r = auChoix || t.entre(1, 2) === 1 ? ressourceUtile(etat) : tirerRessource(t);
    etat.stock[r] += LOT;
    bilan[poste] += LOT;
  }
}

function lotsExploration(t, personnages) {
  let total = 0;
  for (let i = 0; i < personnages; i++) total += t.lancer(eco.exploration.deParPersonnageDebout);
  const ligne = eco.exploration.lotsSelonLaSomme.find(([min, max]) => total >= min && total <= max);
  return ligne ? ligne[2] : 0;
}

// Anneau des missions jouées : ouvert par le niveau de la ville, un de plus avec la charrette.
function anneauPour(etat) {
  const base = etat.niveau <= 1 ? 1 : etat.niveau <= 3 ? 2 : 3;
  return Math.min(4, base + totalRegle(etat.bati, 'anneau'));
}

// Récompense d'une mission réussie : tirée dans la fourchette de son palier de quête, avec la prime
// de son anneau. Le groupe est novice jusqu'à la 8e mission, puis intermédiaire, puis avancé.
function recompense(t, anneau, mission) {
  const { liste, primeParAnneau } = donnees.monde.paliers;
  const palier = liste[mission <= 8 ? 0 : mission <= 18 ? 1 : 2];
  return Math.round((t.entre(...palier.ressources) * (1 + primeParAnneau * (anneau - 1))) / LOT) * LOT;
}

function produire(stock, bati, saison, bilan) {
  const regles = reglesActives(bati);
  for (const [id, niv] of bati) {
    const batiment = PAR_ID.get(id);
    for (const [r, base] of Object.entries(batiment.prod[niv])) {
      let quantite = base;
      for (const regle of regles) {
        if (regle.code === 'bonus' && regle.args[0].split('+').includes(id)) quantite *= 1 + Number(regle.args[1]) / 100;
      }
      if (saison.id === 'hiver') {
        for (const regle of batiment.regles[niv]) if (regle.code === 'hiver') quantite *= 1 + Number(regle.args[0]) / 100;
      }
      quantite *= 1 + (saison.production[r] ?? 0) / 100;
      const gain = arrondi50(quantite);
      stock[r] += gain;
      bilan.production += gain;
    }
  }
}

// Au Marché, le groupe échange ses vivres en trop (au-delà de deux saisons d'entretien)
// contre la ressource qui lui manque, au taux du Marché (2 pour 1, puis 3 pour 2).
function troquer(etat) {
  const troc = reglesActives(etat.bati).filter((r) => r.code === 'troc').map((r) => [Number(r.args[0]), Number(r.args[1])]);
  if (!troc.length) return;
  const [donne, recoit] = troc.reduce((a, b) => (b[0] / b[1] < a[0] / a[1] ? b : a));
  const prix = (LOT * donne) / recoit;
  const garde = 2 * entretienParSaison(etat.bati);
  while (etat.stock.V - prix >= garde) {
    const r = ressourceUtile(etat);
    if (r === 'V') break;
    etat.stock.V -= prix;
    etat.stock[r] += LOT;
  }
}

function compterBatiments(bati) {
  let n = 0;
  for (const [id, niv] of bati) {
    const compte = PAR_ID.get(id).regles[niv].find((r) => r.code === 'compte');
    n += compte ? Number(compte.args[0]) : 1;
    if (NIVEAU2_COMPTE && niv === 2 && !compte) n += 1;
  }
  return n;
}

function requisAtteint(bati, requis) {
  const [id, niv] = requis.split(':');
  return (bati.get(id) ?? 0) >= Number(niv ?? 1);
}

function calculerNiveau(bati) {
  const n = compterBatiments(bati);
  let niveau = 0;
  for (let i = 1; i < NIVEAUX.length; i++) {
    if (n >= NIVEAUX[i].batiments && NIVEAUX[i].requis.every((r) => requisAtteint(bati, r))) niveau = i;
    else break;
  }
  return niveau;
}

function entretienParSaison(bati) {
  const base = eco.garnison.placesAuCamp * eco.garnison.entretienParPersonnageEtParSaison.V;
  let reduction = 0;
  for (const r of reglesActives(bati)) if (r.code === 'entretien') reduction = Math.min(reduction, Number(r.args[0]));
  return arrondi50(base * (1 + reduction / 100));
}

function vivresParMission(bati) {
  let v = 0;
  for (const [id, niv] of bati) v += PAR_ID.get(id).prod[niv].V ?? 0;
  return v;
}

function candidats(etat, mission) {
  const { bati, niveau } = etat;
  const liste = [];
  for (const b of BATIMENTS) {
    const niv = bati.get(b.id) ?? 0;
    if (niv === 0 && b.palier <= niveau && (b.id !== 'moulin' || mission >= MEULE_DES_LA_MISSION)) {
      liste.push({ b, niveau: 1 });
    } else if (niv === 1 && b.palier + 1 <= niveau && somme(b.cout[2]) > 0) {
      liste.push({ b, niveau: 2 });
    }
  }
  const suivant = NIVEAUX[niveau + 1];
  const requis = new Set(suivant ? suivant.requis : []);
  const manqueDeVivres = vivresParMission(bati) * eco.rythme.missionsParSaison < entretienParSaison(bati);
  // Ordre d'un groupe raisonnable : bâtiments requis, puis bois et pierre, puis vivres
  // s'il en manque, le Marché (pour troquer), puis les autres bâtiments neufs, puis les améliorations.
  const priorite = ({ b, niveau: n }) => {
    if (requis.has(n === 2 ? `${b.id}:2` : b.id)) return 0;
    if (b.id === 'bucheron' || b.id === 'carriere') return 1;
    if (n === 1 && manqueDeVivres && (b.prod[1].V ?? 0) > 0) return 2;
    if (n === 1 && b.id === 'marche') return 3;
    if (n === 1) return 5;
    if (somme(b.prod[2]) > somme(b.prod[1])) return 6;
    return 7;
  };
  for (const c of liste) c.priorite = priorite(c);
  liste.sort((x, y) => x.priorite - y.priorite || somme(x.b.cout[x.niveau]) - somme(y.b.cout[y.niveau]));
  return liste;
}

// Ce que le groupe vise : les bâtiments requis pour le niveau suivant, sinon les deux moins chers.
function cibles(etat) {
  const liste = candidats(etat, etat.mission ?? 1);
  const requis = liste.filter((c) => c.priorite === 0);
  return requis.length ? requis : liste.slice(0, 2);
}

// Pas de limite au nombre de chantiers : le groupe lance tout ce qu'il peut payer,
// en gardant de quoi nourrir la garnison, chauffer l'hiver et payer les bâtiments requis.
function choisirChantiers(etat, mission) {
  const { stock, bati } = etat;
  const liste = candidats(etat, mission);
  const chantiers = [];
  const reserve = { ...STOCK_VIDE, V: entretienParSaison(bati), B: boisPourLHiver(mission - 1) };
  const payable = (cout, avecReserve) => Object.entries(cout).every(([r, n]) => stock[r] - (avecReserve ? reserve[r] : 0) >= n);
  for (const c of liste) {
    const cout = c.b.cout[c.niveau];
    if (c.priorite === 0) {
      if (payable(cout, false)) {
        for (const [r, n] of Object.entries(cout)) stock[r] -= n;
        chantiers.push({ id: c.b.id, niveau: c.niveau });
      } else {
        for (const [r, n] of Object.entries(cout)) reserve[r] += n;
      }
      continue;
    }
    if (!payable(cout, true)) continue;
    for (const [r, n] of Object.entries(cout)) stock[r] -= n;
    chantiers.push({ id: c.b.id, niveau: c.niveau });
  }
  return chantiers;
}

function campagne(numero) {
  const t = new Tirage(graine(`campagne-${numero}`));
  const etat = { stock: { ...STOCK_VIDE }, bati: new Map(), niveau: 0 };
  const atteint = { camp: 1 };
  const manques = { vivres: 0, froid: 0 };
  const bilan = { recompenses: 0, exploration: 0, production: 0 };
  let chantiers = [];
  for (let m = 1; m <= MISSIONS; m++) {
    const saison = saisonDe(m);
    etat.mission = m;
    // Mission : la première fonde le camp ; les suivantes rapportent une récompense si elles réussissent.
    if (m === 1) {
      for (const [r, n] of Object.entries(eco.depart)) etat.stock[r] += n;
    } else if (t.entre(1, 100) <= eco.missions.chanceDeReussite) {
      ajouterLots(etat, recompense(t, anneauPour(etat), m) / LOT, t, bilan, 'recompenses', false);
    }
    // Exploration : un dé par personnage resté debout (4 joueurs, 85 % debout), lots au choix du groupe.
    let debout = 0;
    for (let i = 0; i < 4; i++) if (t.entre(1, 100) <= 85) debout++;
    ajouterLots(etat, lotsExploration(t, debout), t, bilan, 'exploration', true);
    // Retour en ville : production, puis fin des chantiers.
    produire(etat.stock, etat.bati, saison, bilan);
    for (const c of chantiers) etat.bati.set(c.id, c.niveau);
    troquer(etat);
    // Hiver : le Bois sert au chauffage ; à 0, l'événement « Le froid » coûte une perte au groupe.
    if (saison.id === 'hiver') {
      if (etat.stock.B >= BOIS_HIVER) etat.stock.B -= BOIS_HIVER;
      else { manques.froid++; etat.stock.B = 0; }
    }
    // Fin de saison : entretien de la garnison.
    if (m % eco.rythme.missionsParSaison === 0) {
      const besoin = entretienParSaison(etat.bati);
      if (etat.stock.V >= besoin) etat.stock.V -= besoin;
      else { manques.vivres++; etat.stock.V = 0; }
    }
    etat.niveau = calculerNiveau(etat.bati);
    for (let i = 0; i <= etat.niveau; i++) atteint[NIVEAUX[i].id] ??= m;
    chantiers = choisirChantiers(etat, m + 1);
  }
  return { atteint, manques, bilan, batis: etat.bati.size };
}

// ---------- Résultats ----------
const resultats = Array.from({ length: CAMPAGNES }, (_, i) => campagne(i + 1));
const centile = (liste, p) => liste[Math.min(liste.length - 1, Math.floor(p * liste.length))];

console.log(`Simulation du rythme : ${CAMPAGNES} campagnes de ${MISSIONS} missions${NIVEAU2_COMPTE ? ', améliorations comptées dans les seuils' : ''}\n`);
console.log('Niveau    | atteint | médiane | 10 % | 90 %');
console.log('----------|---------|---------|------|-----');
for (const n of NIVEAUX) {
  const missions = resultats.map((r) => r.atteint[n.id]).filter(Boolean).sort((a, b) => a - b);
  const part = Math.round((100 * missions.length) / CAMPAGNES);
  const ligne = missions.length
    ? `${String(centile(missions, 0.5)).padStart(7)} | ${String(centile(missions, 0.1)).padStart(4)} | ${String(centile(missions, 0.9)).padStart(4)}`
    : '      - |    - |    -';
  console.log(`${n.nom.padEnd(9)} | ${String(part).padStart(5)} % | ${ligne}`);
}
const citeA12 = resultats.filter((r) => r.atteint.cite && r.atteint.cite <= eco.rythme.missionsPourLaCite).length;
const moyenne = (f) => Math.round(resultats.reduce((a, r) => a + f(r), 0) / CAMPAGNES);
console.log(`\nCité atteinte en ${eco.rythme.missionsPourLaCite} missions ou moins : ${Math.round((100 * citeA12) / CAMPAGNES)} % des campagnes`);
console.log(`Revenu moyen par mission : récompenses ${moyenne((r) => r.bilan.recompenses / MISSIONS)}, exploration ${moyenne((r) => r.bilan.exploration / MISSIONS)}, production ${moyenne((r) => r.bilan.production / MISSIONS)}`);
console.log(`Bâtiments construits en fin de campagne : ${moyenne((r) => r.batis)} en moyenne`);
console.log(`Manques par campagne : vivres ${moyenne((r) => r.manques.vivres * 100) / 100} saison(s), froid ${moyenne((r) => r.manques.froid * 100) / 100} mission(s)`);
