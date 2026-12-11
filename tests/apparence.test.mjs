// Direction artistique (étape 12) : la vue inclinée du combat vise juste, et ses réglages couvrent
// tous les types de cases.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Plateau } from '../src/render/plateau.js';
import { toutesLesCases, versAxial } from '../src/core/hex.js';
import { donnees } from './outils-combat.mjs';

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
  assert.ok(['3d', 'inclinee', 'dessus'].includes(A.vueParDefaut));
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
