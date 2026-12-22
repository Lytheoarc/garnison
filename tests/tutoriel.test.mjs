// Le tutoriel de la première mission (22 décembre) : des conseils bien formés, qui arrivent au bon
// moment d'une vraie partie, et un volet qui se ferme, se replie et se coupe sans rien bloquer.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { donnees } from './outils-combat.mjs';
import { creerPartie, appliquer } from '../src/core/etat.js';
import { jouerUnPas } from '../src/core/autojeu.js';
import { campagneDebutante, conseilDu, situationDe } from '../src/core/tutoriel.js';
import { Tutoriel } from '../src/ui/tutoriel.js';

const { conseils, textes } = donnees.tutoriel;
const LIGNES = new Set(['ecran', 'phase', 'main', 'ennemis', 'coup', 'aBouge', 'cibleDeCharge', 'cibleDeTir', 'capacite', 'etendard', 'tombe', 'mal', 'vue3d', 'roundMin', 'apres']);

test('les conseils sont bien formés : conditions connues, renvois justes, endroits montrés présents dans la page', async () => {
  const page = await readFile(new URL('../index.html', import.meta.url), 'utf8') + await readFile(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  const ids = conseils.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, 'un identifiant par conseil');
  for (const c of conseils) {
    assert.ok(c.titre && c.texte.length >= 1 && c.texte.every((p) => p.length <= 240), `${c.id} : un titre et des paragraphes courts`);
    for (const [ligne, voulu] of Object.entries(c.quand)) {
      assert.ok(LIGNES.has(ligne), `${c.id} : condition inconnue « ${ligne} »`);
      if (ligne === 'apres') for (const id of voulu) assert.ok(ids.indexOf(id) >= 0 && ids.indexOf(id) < ids.indexOf(c.id), `${c.id} : « ${id} » doit venir avant`);
    }
    if (c.montre) assert.ok(page.includes(`id="${c.montre.slice(1)}"`), `${c.id} : ${c.montre} absent de la page`);
    for (const t of c.touches ?? []) assert.equal(t.length, 2, `${c.id} : une touche et son effet`);
  }
  assert.ok(!JSON.stringify(donnees.tutoriel).includes('—'), 'pas de tiret long dans les textes');
  for (const cle of ['titre', 'onglet', 'compris', 'montrer', 'replier', 'couper', 'coupe', 'avant', 'apres', 'menu', 'relire']) assert.ok(textes[cle], `texte « ${cle} »`);
});

test('pendant une première mission jouée jusqu\'au bout, les conseils arrivent au bon moment', () => {
  let etat = creerPartie(donnees, { graine: 'tutoriel', champions: 2 });
  assert.ok(campagneDebutante(etat), 'le camp n\'est pas fondé : le tutoriel commence');
  const vus = [];
  const arrivees = {};
  const regarder = () => {
    const situation = situationDe(etat, 'j1', { vue3d: true });
    for (let c = conseilDu(conseils, situation, vus); c; c = conseilDu(conseils, situation, vus)) {
      vus.push(c.id);
      arrivees[c.id] = situation;
    }
  };
  regarder();
  assert.deepEqual(vus.slice(0, 3), ['tour', 'mouvement', 'camera'], 'd\'abord le tour de jeu, le déplacement, la caméra');
  assert.ok(!vus.includes('pret'), '« Prêt » attend qu\'un personnage ait bougé');
  for (let pas = jouerUnPas(etat); pas; pas = jouerUnPas(etat)) {
    etat = pas.etat;
    regarder();
  }
  assert.ok(etat.issue, 'le combat se termine');
  for (const id of ['pret', 'ennemis', 'fin']) assert.ok(vus.includes(id), `le conseil « ${id} » est arrivé`);
  assert.equal(arrivees.pret.phase, 'mouvement');
  assert.equal(arrivees.ennemis.ennemis, true);
  if (arrivees.tir) assert.equal(arrivees.tir.phase, 'tir');
  if (arrivees.charges) assert.equal(arrivees.charges.phase, 'charges');
  // Le retour : la fondation si la mission est gagnée, puis les onglets des joueurs.
  etat = appliquer(etat, { type: 'apres-mission' }, donnees).etat;
  regarder();
  assert.equal(vus.at(-1), etat.apres.etape);
  assert.equal(new Set(vus).size, vus.length, 'chaque conseil une seule fois');
});

test('le volet : un conseil à la fois, fermé, replié ou coupé, et la mémoire du navigateur par campagne', () => {
  const volet = { hidden: true, innerHTML: '', addEventListener() {} };
  const boite = new Map();
  const stockage = { getItem: (k) => boite.get(k) ?? null, setItem: (k, v) => boite.set(k, v) };
  let heure = 0;
  let cache = false;
  const annonces = [];
  const creer = () => new Tutoriel(volet, {
    donnees, moi: () => 'j1', contexte: () => ({ cache, vue3d: false }), montrer() {}, annoncer: (t) => annonces.push(t), redessiner() {},
  }, { stockage, horloge: () => heure });
  const clic = (t, quoi) => t.clic({ target: { closest: () => ({ dataset: { tuto: quoi } }) } });
  const etat = creerPartie(donnees, { graine: 'volet', champions: 2 });

  let t = creer();
  t.afficher(etat);
  assert.ok(!volet.hidden && volet.innerHTML.includes('À vous de jouer'), 'le premier conseil arrive');
  t.afficher(etat);
  assert.equal(t.courant, 'tour', 'il reste le temps d\'être lu');
  heure += 20000;
  t.afficher(etat);
  assert.equal(t.courant, 'mouvement', 'passé ce temps, le conseil suivant le remplace');
  clic(t, 'compris');
  t.afficher({ ...etat, attente: 'auto' });
  assert.ok(volet.innerHTML.includes('tuto-onglet') && !volet.innerHTML.includes('tuto-carte'), 'fermé sans conseil à venir : il reste l\'onglet');
  // Replié : les conseils s'ajoutent sans rouvrir le volet, l'onglet le signale.
  clic(t, 'replier');
  t.afficher({ ...etat, camp: 'ennemis', attente: 'auto' });
  assert.ok(t.suivi.vus.includes('ennemis') && volet.innerHTML.includes('tuto-onglet nouveau'));
  clic(t, 'onglet');
  t.afficher({ ...etat, camp: 'ennemis', attente: 'auto' });
  assert.ok(volet.innerHTML.includes('Le tour des ennemis'));
  // Un autre écran devant le jeu : le volet s'efface, sans rien oublier.
  cache = true;
  t.afficher(etat);
  assert.ok(volet.hidden);
  cache = false;
  // La mémoire tient par campagne : la page rechargée reprend où on en était ; une campagne déjà
  // fondée ne lance pas le tutoriel, mais le menu permet de relire tous les conseils.
  t = creer();
  t.afficher(etat);
  assert.deepEqual(t.suivi.vus, ['tour', 'mouvement', 'ennemis']);
  const fondee = { ...etat, campagne: { ...etat.campagne, graine: 'ancienne', ville: { ...etat.campagne.ville, fondee: true } } };
  t.afficher(fondee);
  assert.ok(volet.hidden && t.suivi.vus.length === 0, 'une campagne en cours n\'est pas dérangée');
  t.relire();
  t.afficher(fondee);
  assert.ok(volet.innerHTML.includes(`1 sur ${conseils.length}`), 'le menu ouvre tous les conseils');
  // Coupé : plus rien, jusqu'à ce que le menu le rallume.
  t.afficher(etat);
  t.basculer(false);
  t.afficher(etat);
  assert.ok(volet.hidden && !t.actif && annonces.length === 1);
  assert.ok(!creer().actif, 'le réglage reste après un rechargement');
  t.basculer(true);
  t.afficher(etat);
  assert.ok(!volet.hidden);
});
