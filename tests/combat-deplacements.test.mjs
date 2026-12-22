// Étape 4 · Combat, déplacements : tours des deux camps, « Prêt », marche, course, charge,
// ligne de vue, hauteur et chutes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer } from '../src/core/etat.js';
import { cle, distance, versDecale } from '../src/core/hex.js';
import * as Q from '../src/core/requetes.js';
import { combatDEssai, unite, cartePlate, pos, aleaPour, jouer, avancerJusqua, trouver } from './outils-combat.mjs';

const refuse = (r, motif) => {
  assert.equal(r.evenements[0].type, 'refus');
  if (motif) assert.match(r.evenements[0].raison, motif);
};
const maxCout = (portee) => Math.max(...[...portee.values()].map((n) => n.cout));

test('le combat s\'ouvre sur le mouvement des joueurs, au round 1 sur 10', () => {
  const etat = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 4)]);
  assert.deepEqual([etat.round, etat.camp, etat.phase, etat.attente], [1, 'joueurs', 'mouvement', 'joueurs']);
});

test('marche jusqu\'à MV, course jusqu\'à une fois et demie MV quand aucun ennemi n\'est à 6 m', () => {
  const loin = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 2)]);
  const portee = Q.casesDeplacement(loin, trouver(loin, 'p1'));
  assert.equal(maxCout(portee), 5);
  for (const n of portee.values()) assert.equal(n.mode, n.cout <= 3 ? 'marche' : 'course');
  const proche = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 15)]);
  assert.equal(maxCout(Q.casesDeplacement(proche, trouver(proche, 'p1'))), 3, 'pas de course à 6 m d\'un ennemi');
});

test('un déplacement se fait une fois, compte ses mètres et marque la course', () => {
  const etat = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 2)]);
  const vers = pos(12, 15);
  const { etat: apres, evenements } = jouer(etat, { type: 'deplacer', joueur: 'j1', id: 'p1', ...vers });
  const p = trouver(apres, 'p1');
  assert.deepEqual([p.q, p.r], [vers.q, vers.r]);
  assert.equal(evenements[0].type, 'deplacement');
  assert.equal(evenements[0].metres, 5);
  assert.equal(evenements[0].mode, 'course');
  assert.ok(p.tour.couru && p.tour.bouge);
  refuse(appliquer(apres, { type: 'deplacer', joueur: 'j1', id: 'p1', ...pos(12, 14) }), /déjà bougé/);
});

test('un déplacement normal ne finit pas au contact d\'un ennemi', () => {
  const etat = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 17)]);
  const e = trouver(etat, 'e1');
  const portee = Q.casesDeplacement(etat, trouver(etat, 'p1'));
  assert.ok(portee.size > 0);
  for (const n of portee.values()) assert.ok(distance(n, e) > 1);
});

test('se désengager : chaque ennemi debout au contact porte un coup d\'opportunité, puis on marche, sans tirer ce tour', () => {
  const etat = combatDEssai([unite('joueurs', 'tireur', 12, 20), unite('ennemis', 'affame', 12, 19)], { alea: aleaPour([1]) });
  const e = trouver(etat, 'e1');
  const portee = Q.casesDeplacement(etat, trouver(etat, 'p1'));
  assert.ok(portee.size > 0);
  for (const n of portee.values()) {
    assert.ok(n.desengagement && n.mode === 'marche' && n.cout <= 4, 'en marchant seulement');
    assert.ok(distance(n, e) > 1, 'on quitte le contact');
  }
  const vers = pos(12, 23);
  const { etat: apres, evenements } = jouer(etat, { type: 'deplacer', joueur: 'j1', id: 'p1', ...vers });
  assert.deepEqual(evenements.map((x) => x.type), ['desengagement', 'coup', 'deplacement']);
  const coup = evenements[1];
  assert.deepEqual([coup.id, coup.cible, coup.gratuit, coup.toucher.auto, coup.blesser.de, coup.blesser.ok], ['e1', 'p1', true, true, 1, false]);
  const p = trouver(apres, 'p1');
  assert.deepEqual([p.q, p.r], [vers.q, vers.r]);
  assert.equal(Q.pourquoiPasDeTir(apres, p), "s'est désengagé");
});

test('désengagement raté : abattu par le coup d\'opportunité, le personnage reste sur place', () => {
  const etat = combatDEssai([
    unite('joueurs', 'spadassin', 12, 20), unite('joueurs', 'spadassin', 4, 20), unite('ennemis', 'affame', 12, 19),
  ], { alea: aleaPour([4, 1]) });
  const depart = trouver(etat, 'p1');
  const { etat: apres, evenements } = jouer(etat, { type: 'deplacer', joueur: 'j1', id: 'p1', ...pos(12, 23) });
  assert.deepEqual(evenements.map((x) => x.type), ['desengagement', 'coup', 'blessure']);
  const p = trouver(apres, 'p1');
  assert.deepEqual([p.q, p.r, p.etat], [depart.q, depart.r, 'a-terre']);
});

test('à côté d\'un ennemi à terre, on part sans coup d\'opportunité', () => {
  const etat = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 19, { etat: 'a-terre' })]);
  const portee = Q.casesDeplacement(etat, trouver(etat, 'p1'));
  assert.ok(portee.size > 0 && [...portee.values()].every((n) => !n.desengagement));
  const { evenements } = jouer(etat, { type: 'deplacer', joueur: 'j1', id: 'p1', ...pos(12, 23) });
  assert.deepEqual(evenements.map((x) => x.type), ['deplacement']);
});

test('charge : jusqu\'à 1,5 × MV, arrondi au-dessus, vers un ennemi visible, elle finit au contact', () => {
  const etat = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 14)], { phase: 'charges' });
  const options = Q.ciblesCharge(etat, trouver(etat, 'p1'));
  assert.deepEqual(options.map((o) => [o.cible, o.cout]), [['e1', 5]]);
  const { etat: apres, evenements } = jouer(etat, { type: 'charger', joueur: 'j1', id: 'p1', cible: 'e1' });
  const p = trouver(apres, 'p1');
  assert.equal(distance(p, trouver(apres, 'e1')), 1);
  assert.ok(p.tour.charge && p.tour.engage && trouver(apres, 'e1').tour.engage);
  assert.equal(evenements[0].type, 'charge');
  assert.deepEqual([evenements[0].metres, evenements[0].portee], [5, 5]);
});

test('charge trop longue : refusée, avec la distance réelle', () => {
  const etat = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 6)], { phase: 'charges' });
  const analyse = Q.analyseCharge(etat, trouver(etat, 'p1'), trouver(etat, 'e1'));
  assert.equal(analyse.possible, false);
  assert.equal(analyse.metres, 13);
  refuse(appliquer(etat, { type: 'charger', joueur: 'j1', id: 'p1', cible: 'e1' }), /trop loin : 13 m pour 5 m/);
});

test('les charges ont leur phase, avant le mouvement, et personne n\'est obligé de charger', () => {
  const unites = () => [unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 14)];
  const charges = combatDEssai(unites(), { phase: 'charges' });
  refuse(appliquer(charges, { type: 'deplacer', joueur: 'j1', id: 'p1', ...pos(12, 19) }), /phase de charges/);
  const sansCharge = jouer(charges, { type: 'pret', joueur: 'j1' });
  assert.equal(sansCharge.etat.phase, 'mouvement');
  refuse(appliquer(combatDEssai(unites()), { type: 'charger', joueur: 'j1', id: 'p1', cible: 'e1' }), /phase de mouvement/);
});

test('sans charge possible, la phase des charges passe d\'office', () => {
  const etat = { ...combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 2)]), camp: 'ennemis', phase: 'corps-a-corps', attente: 'auto', file: [] };
  const { etat: apres, evenements } = avancerJusqua(etat, (e) => e.attente === 'joueurs');
  assert.ok(evenements.some((e) => e.type === 'phase-passee' && e.phase === 'charges'));
  assert.deepEqual([apres.round, apres.phase], [2, 'mouvement']);
});

test('ligne de vue : derrière un mur, ni charge ni tir', () => {
  const speciales = {};
  for (let c = 6; c <= 18; c++) speciales[`${c},17`] = { type: 'mur' };
  const etat = combatDEssai([unite('joueurs', 'tireur', 12, 20), unite('ennemis', 'affame', 12, 14)], { carte: cartePlate(24, 24, speciales) });
  const p = trouver(etat, 'p1');
  const e = trouver(etat, 'e1');
  assert.equal(Q.ciblesCharge(etat, p).length, 0);
  assert.equal(Q.analyseCharge(etat, p, e).raison, 'hors de vue');
  assert.equal(Q.analyseTir(etat, p, e).raison, 'hors de vue');
});

test('échelle de 3 m : les plus lents la montent et la descendent en y passant tout leur mouvement, même près d\'un ennemi', () => {
  // Un ennemi à moins de 6 m : personne ne court. Le nain fait 2 m par tour, le spadassin 3.
  const portee = (qui, depart, hauteur = 3) => {
    const carte = cartePlate(24, 24, { '12,11': { h: hauteur, echelle: true }, '12,10': { h: hauteur } });
    const etat = combatDEssai([unite('joueurs', qui, ...depart), unite('ennemis', 'affame', 16, 12)], { carte });
    const cases = Q.casesDeplacement(etat, trouver(etat, 'p1'));
    return (c, l) => cases.get(`${pos(c, l).q},${pos(c, l).r}`)?.cout ?? null;
  };
  assert.equal(portee('nain-prospecteur', [12, 12])(12, 11), 2, 'du pied de l\'échelle');
  assert.equal(portee('nain-prospecteur', [12, 11])(12, 12), 2, 'et pour redescendre');
  assert.equal(portee('nain-prospecteur', [12, 12])(12, 10), null, 'il ne lui reste rien pour avancer');
  assert.equal(portee('nain-prospecteur', [12, 13])(12, 11), null, 'il faut partir du pied');
  assert.equal(portee('spadassin', [12, 12])(12, 11), 3, 'les autres paient toujours la hauteur');
  assert.equal(portee('nain-prospecteur', [12, 12], 4)(12, 11), null, 'plus d\'un étage reste trop haut');
});

test('escalade : test d\'Initiative ; raté, le personnage reste au pied du mur', () => {
  const speciales = {};
  for (let c = 9; c <= 15; c++) speciales[`${c},10`] = { h: 3 };
  const carte = cartePlate(24, 24, speciales);
  const depart = combatDEssai([unite('joueurs', 'spadassin', 12, 12), unite('ennemis', 'affame', 12, 1)], { carte });
  const haut = pos(12, 10);
  const noeud = Q.casesDeplacement(depart, trouver(depart, 'p1')).get(cle(haut.q, haut.r));
  assert.deepEqual([noeud.cout, noeud.tests], [4, 1]);
  const rate = jouer({ ...depart, alea: aleaPour([6]) }, { type: 'deplacer', joueur: 'j1', id: 'p1', ...haut });
  const p = trouver(rate.etat, 'p1');
  assert.equal(versDecale(p.q, p.r).ligne, 11);
  assert.deepEqual(rate.evenements.filter((e) => e.type === 'test').map((e) => [e.nature, e.des[0], e.reussi]), [['escalade', 6, false]]);
  const reussi = jouer({ ...depart, alea: aleaPour([2]) }, { type: 'deplacer', joueur: 'j1', id: 'p1', ...haut });
  assert.deepEqual([trouver(reussi.etat, 'p1').q, trouver(reussi.etat, 'p1').r], [haut.q, haut.r]);
});

test('saut raté : chute de D3 coups de Force 3, sans sauvegarde, puis jet de blessure', () => {
  const speciales = {};
  for (let c = 9; c <= 15; c++) speciales[`${c},10`] = { h: 3 };
  const carte = cartePlate(24, 24, speciales);
  const etat = combatDEssai([
    unite('joueurs', 'sergent', 12, 10), unite('joueurs', 'spadassin', 4, 20), unite('ennemis', 'affame', 12, 1),
  ], { carte, alea: aleaPour([6, [3, 2], 4, 1, 1]) });
  const bas = pos(12, 9);
  const { etat: apres, evenements } = jouer(etat, { type: 'deplacer', joueur: 'j1', id: 'p1', ...bas });
  const chute = evenements.find((e) => e.type === 'chute');
  assert.deepEqual([chute.hauteur, chute.coups, chute.seuil, chute.des, chute.blessures], [3, 2, 4, [4, 1], 1]);
  const blessure = evenements.find((e) => e.type === 'blessure');
  assert.deepEqual(blessure.jets, [{ de: 1, resultat: 'a-terre' }]);
  const p = trouver(apres, 'p1');
  assert.deepEqual([p.q, p.r, p.etat], [bas.q, bas.r, 'a-terre']);
});

test('tours des deux camps : « Prêt » passe au tir, puis au corps à corps, puis au tour ennemi automatique', () => {
  const etat = combatDEssai([unite('joueurs', 'spadassin', 12, 20), unite('ennemis', 'affame', 12, 9)]);
  const apresPret = jouer(etat, { type: 'pret', joueur: 'j1' });
  assert.deepEqual([apresPret.etat.phase, apresPret.etat.attente], ['tir', 'auto']);
  refuse(appliquer(apresPret.etat, { type: 'deplacer', joueur: 'j1', id: 'p1', ...pos(12, 19) }), /pas aux joueurs/);
  const { etat: round2, evenements } = avancerJusqua(apresPret.etat, (e) => e.attente === 'joueurs');
  // L'affamé s'est approché à 6 m : le groupe a la main dès la phase des charges.
  assert.deepEqual([round2.round, round2.camp, round2.phase], [2, 'joueurs', 'charges']);
  const phases = evenements.filter((e) => e.type === 'phase').map((e) => `${e.camp} ${e.phase}`);
  assert.deepEqual(phases, [
    'joueurs corps-a-corps', 'ennemis recuperation', 'ennemis charges', 'ennemis mouvement', 'ennemis tir',
    'ennemis corps-a-corps', 'joueurs recuperation', 'joueurs charges',
  ]);
  assert.ok(evenements.some((e) => e.type === 'phase-passee' && e.phase === 'tir'), 'le tir sans tireur est passé');
  // L'affamé a couru vers le groupe pendant son tour.
  assert.equal(distance(trouver(round2, 'p1'), trouver(round2, 'e1')), 6);
});

test('« Prêt » à plusieurs : la phase attend tous les joueurs qui ont quelque chose à faire', () => {
  const etat = combatDEssai([
    unite('joueurs', 'spadassin', 10, 20, { joueur: 'j1' }), unite('joueurs', 'spadassin', 14, 20, { joueur: 'j2' }),
    unite('ennemis', 'affame', 12, 4),
  ]);
  const deux = { ...etat, joueurs: [{ id: 'j1', nom: 'A' }, { id: 'j2', nom: 'B' }], prets: { j1: false, j2: false } };
  refuse(appliquer(deux, { type: 'deplacer', joueur: 'j2', id: 'p1', ...pos(10, 19) }), /autre joueur/);
  const un = jouer(deux, { type: 'pret', joueur: 'j1' });
  assert.equal(un.etat.phase, 'mouvement');
  refuse(appliquer(un.etat, { type: 'deplacer', joueur: 'j1', id: 'p1', ...pos(10, 19) }), /déjà prêt/);
  const tous = jouer(un.etat, { type: 'pret', joueur: 'j2' });
  assert.equal(tous.etat.phase, 'tir');
});
