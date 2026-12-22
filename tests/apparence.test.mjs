// Direction artistique (étape 12) : la vue inclinée du combat vise juste, et ses réglages couvrent
// tous les types de cases.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Plateau } from '../src/render/plateau.js';
import { toutesLesCases, versAxial } from '../src/core/hex.js';
import { plateaux, couleurDeHauteur } from '../src/render/hauteurs.js';
import { garnirCase } from '../src/render/decors3d.js';
import { orner, planDesBatisses } from '../src/render/batisses3d.js';
import { tirage } from '../src/render/variantes.js';
import { genererCarte } from '../src/core/generation.js';
import { Tirage, graine } from '../src/core/des.js';
import { preparerRegles } from '../src/core/mission.js';
import { donnees } from './outils-combat.mjs';

const { apparence } = donnees;
const regles = preparerRegles(donnees);

globalThis.window ??= { devicePixelRatio: 1 };

/** Un canvas factice : le plateau n'en lit que la taille pour viser. */
const canvas = () => ({ width: 0, height: 0, getBoundingClientRect: () => ({ width: 900, height: 600 }), getContext: () => ({ setTransform() {} }) });

/** Une petite carte : du sol, un étage (3 m) au milieu, un mur et une maison au fond. */
function carteDEssai() {
  const L = 9;
  const H = 7;
  const carte = { largeur: L, hauteur: H, types: new Array(L * H).fill('sol'), h: new Array(L * H).fill(0), acces: {} };
  carte.types[1 * L + 2] = 'mur';
  carte.types[1 * L + 6] = 'batiment';
  carte.h[4 * L + 4] = 3;
  return carte;
}

test('vue inclinée : un clic au centre d\'une case la désigne, étages et murs compris ; la vue de dessus vise comme avant', () => {
  const carte = carteDEssai();
  for (const vue of ['inclinee', 'dessus']) {
    const plateau = new Plateau(canvas(), donnees.apparence);
    plateau.vue = vue;
    plateau.ajuster(carte);
    const indice = (c) => c.r * carte.largeur + c.q + (c.r - (c.r & 1)) / 2;
    for (const c of toutesLesCases(carte)) {
      const p = plateau.pixel(c.q, c.r);
      const vise = plateau.caseSous(p.x, p.y, carte);
      if (vue === 'inclinee' && vise && (vise.q !== c.q || vise.r !== c.r)) {
        // En vue inclinée, seul un volume plus proche (étage, mur, maison) peut couvrir le centre d'une case.
        const devant = vise.r > c.r;
        const volume = carte.h[indice(vise)] > 0 || ['mur', 'batiment'].includes(carte.types[indice(vise)]);
        assert.ok(devant && volume, `${vue} : ${c.q},${c.r} couverte par ${vise.q},${vise.r}`);
        continue;
      }
      assert.deepEqual(vise, { q: c.q, r: c.r }, `${vue} : case ${c.q},${c.r}`);
    }
    // Hors de la carte : rien.
    assert.equal(plateau.caseSous(-50, -50, carte), null);
  }
  // L'étage se vise sur son dessus, plus haut que le sol : la vue inclinée le soulève.
  const plateau = new Plateau(canvas(), donnees.apparence);
  plateau.vue = 'inclinee';
  plateau.ajuster(carte);
  const etage = versAxial(4, 4);
  const sol = versAxial(5, 4);
  assert.ok(plateau.pixel(etage.q, etage.r).y < plateau.pixel(sol.q, sol.r).y - plateau.taille * 0.5);
  // Le mur se vise aussi sur sa hauteur, au-dessus de sa case.
  const mur = versAxial(2, 1);
  const p = plateau.pixel(mur.q, mur.r);
  assert.deepEqual(plateau.caseSous(p.x, p.y - plateau.taille * 0.9, carte), { q: mur.q, r: mur.r });
});

test('apparence : une couleur pour chaque type de case, des réglages complets', () => {
  const A = donnees.apparence;
  for (const type of Object.keys(donnees.generationCartes.cases)) assert.match(A.dessus[type] ?? '', /^#[0-9a-f]{6}$/i, `apparence.json : pas de couleur de dessus pour « ${type} »`);
  assert.match(A.dessus.etage, /^#[0-9a-f]{6}$/i);
  for (const [nom, couleur] of Object.entries(A.palette)) assert.match(couleur, /^#[0-9a-f]{6}$/i, `palette.${nom}`);
  assert.ok(A.inclinaison > 0.2 && A.inclinaison <= 1, 'inclinaison entre 0,2 et 1');
  for (const cle of ['hauteur', 'champion', 'suivant', 'invocation', 'ennemi', 'chef']) assert.ok(A.figures[cle] > 0, `figures.${cle}`);
  // Scène 3D : un décor pour chaque saison du calendrier et chaque règle spéciale de mission.
  const T = A.trois;
  for (const s of donnees.economie.saisons) {
    const d = T.saisons[s.id];
    assert.ok(d, `trois.saisons : pas de décor pour « ${s.id} »`);
    for (const cle of ['sol', 'sapin', 'herbe']) assert.ok(d[cle], `trois.saisons.${s.id}.${cle}`);
  }
  for (const r of donnees.monde.reglesSpeciales.liste) assert.ok(T.meteo[r.id], `trois.meteo : pas d'entrée pour « ${r.id} »`);
  for (const cle of ['secousse', 'grosPlan', 'duree', 'eclats']) assert.ok(T.miseEnScene[cle] > 0, `trois.miseEnScene.${cle}`);
  assert.ok(T.cache.opacite > 0 && T.cache.opacite <= 1, 'trois.cache.opacite entre 0 et 1');
});

test('three.js rangé dans le dépôt : le fichier est celui dont trois.js attend l\'empreinte', async () => {
  const { readFileSync } = await import('node:fs');
  const { createHash } = await import('node:crypto');
  const source = readFileSync(new URL('../src/render/trois.js', import.meta.url), 'utf8');
  const attendue = source.match(/sha384-[A-Za-z0-9+/=]+/)[0];
  const fichier = readFileSync(new URL('../vendor/three/three.module.min.js', import.meta.url));
  assert.equal(`sha384-${createHash('sha384').update(fichier).digest('base64')}`, attendue);
});

test('hauteurs : une étiquette par plateau, au milieu, et une couleur de plus en plus claire', () => {
  const carte = carteDEssai();
  for (const c of [3, 4, 5]) carte.h[2 * 9 + c] = 2;
  const liste = plateaux(carte).sort((a, b) => a.h - b.h);
  const milieu = versAxial(4, 2);
  assert.deepEqual(liste, [{ h: 2, q: milieu.q, r: milieu.r, cases: 3 }, { h: 3, ...versAxial(4, 4), cases: 1 }]);
  const R = apparence.trois;
  assert.equal(new Set([1, 2, 4, 6].map((h) => couleurDeHauteur(R, h))).size, 4);
});

test('décors en 3D : chaque type de case se dessine, par tous les temps, et chaque bâtisse a son ornement', () => {
  const R = apparence.trois;
  let poses = 0;
  const lot = { ajouter: (matrice, couleur) => { assert.match(couleur ?? '#ffffff', /^#[0-9a-f]{6}$/i); poses++; } };
  const lots = new Proxy({}, { get: () => lot });
  const matrice = (...n) => { for (const v of n) assert.ok(Number.isFinite(v), `matrice : ${n.join(', ')}`); return n; };
  const scene = { matrice, planterPieux: () => { poses++; }, encre: apparence.palette.encre, R, mat: {}, geo: {} };
  const ton = {
    A: apparence, V: R.volumes, D: R.decors, R, hm: R.hauteurParMetre, pierre: apparence.palette.pierre,
    nuance: (c) => c, blanchir: (c) => c, couleurSapin: '#2c3823', couleurHerbe: '#4a5230', lanterne: () => { poses++; }, cheminees: [],
  };
  const noms = ['murs', 'maisons', 'briques', 'bardages', 'toits', 'pignons', 'blocs', 'boites', 'ailes', 'pieux', 'pointes', 'troncs', 'sapins', 'feuillages', 'lames', 'roches', 'tonneaux', 'buches', 'rebords'];
  const tousLesLots = Object.fromEntries(noms.map((n) => [n, lots[n]]));
  const autour = [{ type: 'chemin', h: 0, dx: 0.9, dz: 1.5 }, { type: 'plancher', h: 2, dx: -1.7, dz: 0 }, { type: 'mur', h: 0, dx: 1.7, dz: 0 }];
  for (const type of Object.keys(regles.cases)) for (let v = 0; v < 12; v++) {
    const neige = v % 3 === 0;
    const bati = v % 2 ? { murs: 'briques', teinte: '#a8644c', toit: '#50505e' } : undefined;
    garnirCase(scene, {
      ...tousLesLots, ...ton, neige, glace: neige, gelee: neige, couleurFeuillu: v % 4 ? '#5a6a2c' : null,
      type, h: v % 3, haut: 0, x: 0, z: 0, v, al: tirage(v + 1), de: v * 8, autour, c: { q: v, r: 1 }, toitures: new Map(), bati,
    });
  }
  assert.ok(poses > 200, `${poses} objets posés`);
  for (const quartier of donnees.generationCartes.quartiers.liste) for (let i = 0; i < 6; i++) {
    const { carte } = genererCarte(new Tirage(graine(`${quartier.id}-${i}`)), { cote: 32, ...quartier.carte }, regles);
    for (const b of new Set(planDesBatisses(carte).values())) orner(scene, { ...tousLesLots, ...ton, b, carte });
  }
});

test('vues de la caméra : derrière, trois quarts gauche et droite, dessus ; les vies en losanges', async () => {
  const { vies } = await import('../src/ui/forme.js');
  const { vues, plongee } = apparence.trois;
  assert.deepEqual(vues.liste.map((v) => v.id), ['derriere', 'gauche', 'droite', 'dessus']);
  for (const v of vues.liste) {
    assert.ok(v.nom && Math.abs(v.lacet) <= 180 && v.plongee >= plongee && v.plongee < 90, `vue ${v.id} mal réglée`);
  }
  // Les deux trois quarts se répondent, et seule la vue du dessus plonge plus que la caméra de départ.
  assert.equal(vues.liste[1].lacet, -vues.liste[2].lacet);
  assert.deepEqual(vues.liste.filter((v) => v.plongee > plongee).map((v) => v.id), ['dessus']);
  assert.ok(vues.profil > 0 && vues.profil < 1 && vues.cran > 0 && vues.duree > 0);
  // Un losange par point de vie, vide une fois perdu ; hors de combat, tous sont vides.
  const losanges = (u) => [...vies(u).matchAll(/<i( class="vide")?>/g)].map((m) => (m[1] ? 0 : 1)).join('');
  assert.equal(losanges({ profil: { PV: 3 }, pv: 2, etat: 'debout' }), '110');
  assert.equal(losanges({ profil: { PV: 1 }, etat: 'debout' }), '1');
  assert.equal(losanges({ profil: { PV: 2 }, pv: 2, etat: 'hors-de-combat' }), '00');
});
