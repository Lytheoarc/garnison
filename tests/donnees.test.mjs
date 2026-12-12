// Cohérence des données de data/ : chaque tableau se lit et se tient avec les autres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chargerDonnees, lireListe, lireQuantites, lireRegles, CARACTERISTIQUES } from '../src/core/donnees.js';

const donnees = await chargerDonnees((f) => readFile(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const idsArmes = new Set(donnees.armes.map((a) => a.id));
const idsArmures = new Set(donnees.armures.map((a) => a.id));
const maximums = new Map(donnees.maximums.map((m) => [m.peuple, m]));

function idsUniques(liste, nom) {
  const vus = new Set();
  for (const e of liste) {
    assert.ok(e.id, `${nom} : une ligne sans id`);
    assert.ok(!vus.has(e.id), `${nom} : id en double « ${e.id} »`);
    vus.add(e.id);
  }
}

test('les ids sont uniques', () => {
  for (const nom of ['archetypes', 'ennemis', 'armes', 'armures', 'batiments']) idsUniques(donnees[nom], nom);
});

test('profils des archétypes : entiers, dans les maximums du peuple, équipement connu', () => {
  for (const a of donnees.archetypes) {
    const max = maximums.get(a.peuple);
    assert.ok(max, `${a.id} : peuple inconnu « ${a.peuple} »`);
    for (const c of CARACTERISTIQUES) {
      assert.ok(Number.isInteger(a[c]) && a[c] >= 0, `${a.id} : ${c} n'est pas un entier`);
      assert.ok(a[c] <= max[c], `${a.id} : ${c} ${a[c]} dépasse le maximum ${max[c]}`);
    }
    for (const objet of lireListe(a.equipement)) {
      assert.ok(idsArmes.has(objet) || idsArmures.has(objet), `${a.id} : équipement inconnu « ${objet} »`);
    }
  }
});

test('ennemis : profils entiers, équipement connu, menace par 5', () => {
  for (const e of donnees.ennemis) {
    for (const c of CARACTERISTIQUES) assert.ok(Number.isInteger(e[c]) && e[c] >= 0, `${e.id} : ${c}`);
    for (const objet of lireListe(e.equipement)) {
      assert.ok(idsArmes.has(objet) || idsArmures.has(objet), `${e.id} : équipement inconnu « ${objet} »`);
    }
    assert.ok(Number.isInteger(e.menace) && e.menace > 0 && e.menace % 5 === 0, `${e.id} : menace ${e.menace}`);
  }
});

test('armes et armures : prix entiers, portée pour les armes de tir', () => {
  for (const a of donnees.armes) {
    assert.ok(Number.isInteger(a.prix) && a.prix >= 0, `${a.id} : prix`);
    assert.ok(a.rarete === 'commune' || Number.isInteger(a.rarete), `${a.id} : rareté`);
    if (a.type === 'tir') assert.ok(Number.isInteger(a.portee) && a.portee > 0, `${a.id} : portée`);
  }
  for (const a of donnees.armures) assert.ok(Number.isInteger(a.prix) && a.prix >= 0, `${a.id} : prix`);
});

test('bâtiments : palier connu, coûts par 50 et au plus 3 000 par ressource (Reliques à l\'unité)', () => {
  const paliers = new Set(donnees.economie.niveaux.map((n) => n.id));
  const codes = new Set(['entretien', 'recrutement', 'rares', 'guilde', 'bonus', 'troc', 'compte', 'garnison', 'hiver', 'anneau', 'pertes', 'ajout', 'lotsChasse', 'vente', 'remedes', 'defense', 'pieux', 'qualite', 'archetype', 'remise', 'benediction', 'benedictionRelance', 'relique', 'relanceEvenement', 'guet', 'annonce', 'recruesProgression', 'missions', 'details', 'relations', 'apres-v1']);
  const ressources = new Set(Object.keys(donnees.economie.ressources));
  for (const b of donnees.batiments) {
    assert.ok(paliers.has(b.palier), `${b.id} : palier inconnu « ${b.palier} »`);
    for (const champ of ['cout1', 'cout2']) {
      const cout = lireQuantites(b[champ]);
      assert.ok(Object.keys(cout).length > 0, `${b.id} : ${champ} vide`);
      for (const [r, n] of Object.entries(cout)) {
        assert.ok(ressources.has(r), `${b.id} : ${champ} ressource inconnue « ${r} »`);
        const valide = r === 'R' ? Number.isInteger(n) && n <= 10 : n % 50 === 0 && n <= 3000;
        assert.ok(valide, `${b.id} : ${champ} ${n} ${r}`);
      }
    }
    for (const champ of ['prod1', 'prod2']) {
      for (const r of Object.keys(lireQuantites(b[champ]))) assert.ok(ressources.has(r), `${b.id} : ${champ} ressource inconnue « ${r} »`);
    }
    for (const champ of ['regles1', 'regles2']) {
      for (const r of lireRegles(b[champ])) assert.ok(codes.has(r.code), `${b.id} : code inconnu « ${r.code} »`);
    }
  }
});

test('niveaux de ville : seuils croissants, bâtiments requis existants', () => {
  const ids = new Set(donnees.batiments.map((b) => b.id));
  let precedent = -1;
  for (const n of donnees.economie.niveaux) {
    assert.ok(n.batiments > precedent, `${n.id} : seuil non croissant`);
    precedent = n.batiments;
    for (const r of n.requis) assert.ok(ids.has(r.split(':')[0]), `${n.id} : requis inconnu « ${r} »`);
  }
});

test('récompenses de mission : une fourchette par anneau, par 100, qui grandit avec la distance', () => {
  const recompenses = donnees.economie.missions.recompenseParAnneau;
  let moyennePrecedente = 0;
  for (const anneau of ['1', '2', '3', '4']) {
    const { min, max } = recompenses[anneau];
    assert.ok(min % 100 === 0 && max % 100 === 0, `anneau ${anneau} : par 100`);
    assert.ok(min > 0 && min < max, `anneau ${anneau} : minimum et maximum`);
    const moyenne = (min + max) / 2;
    assert.ok(moyenne > moyennePrecedente, `anneau ${anneau} : la moyenne doit grandir avec la distance`);
    moyennePrecedente = moyenne;
  }
});

test('classes : chacune ouverte d\'office ou par un bâtiment existant, au bon palier', () => {
  const paliers = donnees.economie.niveaux.map((n) => n.id);
  const batiments = new Map(donnees.batiments.map((b) => [b.id, b]));
  idsUniques(donnees.classes, 'classes');
  let dOffice = 0;
  for (const c of donnees.classes) {
    if (c.ouverte_par === 'd-office') {
      dOffice++;
      assert.equal(c.palier, 'camp', `${c.id} : une classe d'office s'ouvre au camp`);
      continue;
    }
    const [id, niveau] = c.ouverte_par.split(':');
    const b = batiments.get(id);
    assert.ok(b, `${c.id} : bâtiment inconnu « ${id} »`);
    const attendu = paliers[paliers.indexOf(b.palier) + (niveau === '2' ? 1 : 0)];
    assert.equal(c.palier, attendu, `${c.id} : palier ${c.palier}, attendu ${attendu}`);
  }
  assert.equal(dOffice, 3, 'trois classes ouvertes d\'office');
  assert.ok(batiments.get('guilde')?.palier === 'village', 'la Guilde, pour changer de classe, est au village');
});

test('la cité demande l\'Arène, le bourg l\'Hôtel de ville', () => {
  const niveaux = new Map(donnees.economie.niveaux.map((n) => [n.id, n]));
  assert.deepEqual(niveaux.get('cite').requis, ['arene']);
  assert.deepEqual(niveaux.get('bourg').requis, ['hotel-de-ville']);
});

test('carte du monde : routes valides, tous les lieux joignables, anneaux cohérents', () => {
  const carte = donnees.carteDuMonde;
  const lieux = new Map([[carte.ville.id, carte.ville], ...carte.lieux.map((l) => [l.id, l])]);
  const typesConnus = new Set(Object.keys(donnees.generationCartes.lieux));
  for (const l of carte.lieux) assert.ok(typesConnus.has(l.type), `${l.id} : type de lieu inconnu « ${l.type} »`);
  const voisins = new Map();
  for (const [a, b, jours] of carte.routes) {
    assert.ok(lieux.has(a) && lieux.has(b), `route ${a} - ${b} : lieu inconnu`);
    assert.ok(Number.isInteger(jours) && jours > 0, `route ${a} - ${b} : jours`);
    for (const [x, y] of [[a, b], [b, a]]) {
      if (!voisins.has(x)) voisins.set(x, []);
      voisins.get(x).push([y, jours]);
    }
  }
  const distance = new Map([[carte.ville.id, 0]]);
  const file = [carte.ville.id];
  while (file.length) {
    file.sort((x, y) => distance.get(x) - distance.get(y));
    const lieu = file.shift();
    for (const [v, j] of voisins.get(lieu) ?? []) {
      const d = distance.get(lieu) + j;
      if (!distance.has(v) || d < distance.get(v)) { distance.set(v, d); file.push(v); }
    }
  }
  const joursAttendus = { 1: [1, 1], 2: [2, 2], 3: [3, 4], 4: [5, 99] };
  for (const l of carte.lieux) {
    assert.ok(distance.has(l.id), `${l.id} : injoignable`);
    const [min, max] = joursAttendus[l.anneau];
    const d = distance.get(l.id);
    assert.ok(d >= min && d <= max, `${l.id} : ${d} jours pour l'anneau ${l.anneau}`);
  }
});

test('génération des cartes : densités entre 0 et 1, au plus 30 % de cases bloquantes', () => {
  for (const [id, lieu] of Object.entries(donnees.generationCartes.lieux)) {
    for (const champ of ['arbres', 'rochers']) {
      assert.ok(lieu[champ] >= 0 && lieu[champ] <= 1, `${id} : ${champ}`);
    }
    assert.ok(lieu.rochers <= 0.3, `${id} : trop de rochers`);
    assert.ok(lieu.batiments[0] <= lieu.batiments[1], `${id} : bâtiments min > max`);
  }
});

test('codes des armes et armures : tous connus du moteur de combat', () => {
  const connusArmes = new Set(['sauvegarde', 'assommant', 'parade', 'premier', 'deux-mains', 'dernier', 'force-premier-round', 'naturelle', 'tirs', 'sans-malus', 'lente', 'poudre', 'recharge', 'seule']);
  const connusArmures = new Set(['casque', 'lourde', 'bouclier', 'parade', 'rondache']);
  for (const a of donnees.armes) {
    for (const { code } of lireRegles(a.codes)) assert.ok(connusArmes.has(code), `${a.id} : code inconnu « ${code} »`);
    if (a.type === 'tir') assert.ok(Number.isInteger(a.portee) && a.portee > 0, `${a.id} : portée manquante`);
  }
  for (const a of donnees.armures) {
    for (const { code } of lireRegles(a.codes)) assert.ok(connusArmures.has(code), `${a.id} : code inconnu « ${code} »`);
  }
});

test('missions : ennemis connus, récompense et carte complètes', () => {
  const ennemis = new Set(donnees.ennemis.map((e) => e.id));
  for (const [id, m] of Object.entries(donnees.missions)) {
    if (id.startsWith('_')) continue;
    assert.ok(donnees.bandes[m.ennemis.bande], `${id} : bande inconnue « ${m.ennemis.bande} »`);
    assert.ok(Number.isInteger(m.ennemis.budget) && m.ennemis.budget > 0, `${id} : budget de menace manquant`);
    assert.ok(m.ennemis.reference.champions > 0 && m.ennemis.reference.suivants >= 0, `${id} : groupe de référence manquant`);
    assert.ok(m.ennemis.valeurChampion > 0 && m.ennemis.valeurSuivant > 0, `${id} : valeurs du groupe manquantes`);
    assert.ok(Number.isInteger(m.recompense.ecus), `${id} : récompense en écus manquante`);
    for (const champ of ['arbres', 'rochers', 'murets', 'batiments']) assert.ok(m.carte[champ] !== undefined, `${id} : carte.${champ} manque`);
  }
});

test('bandes : chef et types connus, minimums dans les maximums, 15 figurines au plus', () => {
  const ennemis = new Set(donnees.ennemis.map((e) => e.id));
  for (const [id, b] of Object.entries(donnees.bandes)) {
    if (id.startsWith('_')) continue;
    assert.ok(ennemis.has(b.chef), `${id} : chef inconnu « ${b.chef} »`);
    assert.ok(b.maxFigurines > 0 && b.maxFigurines <= 15, `${id} : taille de bande`);
    const minimums = b.types.reduce((s, t) => s + t.min, 1);
    assert.ok(minimums <= b.maxFigurines, `${id} : les minimums dépassent la bande`);
    for (const t of b.types) {
      assert.ok(ennemis.has(t.id), `${id} : ennemi inconnu « ${t.id} »`);
      assert.ok(['heros', 'troupe'].includes(t.role), `${id} : rôle de ${t.id}`);
      assert.ok(Number.isInteger(t.min) && t.min >= 0 && t.max >= t.min && t.poids > 0, `${id} : nombres de ${t.id}`);
    }
  }
});

test('capacités : seize classes de champion, six capacités chacune, deux au départ, phases et cibles connues', () => {
  const phases = ['joueurs', 'charges', 'mouvement', 'tir', 'corps-a-corps', 'passive'];
  const cibles = ['soi', 'allies', 'ennemis', 'allie', 'ennemi', 'unite', 'ennemi-contact', 'tous', 'aucune', 'case', 'charge'];
  const parArchetype = new Map();
  for (const c of donnees.capacites) {
    assert.ok(donnees.archetypes.some((a) => a.id === c.archetype), `${c.id} : archétype inconnu`);
    assert.ok(phases.includes(c.phase), `${c.id} : phase « ${c.phase} »`);
    assert.ok(cibles.includes(c.cible), `${c.id} : cible « ${c.cible} »`);
    assert.ok(['oui', 'non'].includes(c.depart), `${c.id} : départ`);
    if (c.phase === 'passive') assert.equal(c.limite, '', `${c.id} : une passive n'a pas de limite`);
    else assert.ok(/^combat(:\d+)?$/.test(String(c.limite)) || (Number.isInteger(c.limite) && c.limite > 0), `${c.id} : limite`);
    assert.ok(c.icone && c.description, `${c.id} : icône ou description`);
    assert.ok(!c.description.includes('\u2014'), `${c.id} : pas de tiret cadratin`);
    parArchetype.set(c.archetype, [...(parArchetype.get(c.archetype) ?? []), c]);
  }
  assert.equal(parArchetype.size, 16, 'seize classes de champion');
  for (const [a, liste] of parArchetype) {
    assert.equal(liste.length, 6, `${a} : six capacités`);
    assert.equal(liste.filter((c) => c.depart === 'oui').length, 2, `${a} : deux au départ`);
  }
  for (const id of ['terrier', 'leurre']) assert.ok(donnees.creatures.some((c) => c.id === id), `${id} : un profil de créature`);
});

test('noms des recrues : assez de prénoms, des surnoms à gagner, sans doublon', () => {
  const { prenoms, surnomsGagnes } = donnees.noms;
  const surnoms = surnomsGagnes.flatMap((k) => k.surnoms);
  assert.ok(prenoms.length >= 12 && surnoms.length >= 6);
  for (const k of surnomsGagnes) assert.ok(['abattus', 'abattus-total', 'rival', 'oeil', 'blesse', 'missions'].includes(k.fait) && k.seuil > 0 && k.texte, k.fait);
  assert.equal(new Set(prenoms).size, prenoms.length);
  assert.equal(new Set(surnoms).size, surnoms.length);
});
