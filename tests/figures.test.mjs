// Direction artistique (étape 12) : chaque personnage, chaque ennemi et chaque créature a son
// skin et se dessine avec son équipement ; un skin a trente variations de couleurs ; chaque emoji
// des données et de l'interface a son icône dessinée, comme chaque objet (V2).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { donnees } from './outils-combat.mjs';
import { peindreFigure, peindrePortrait, paletteDe, variationDe, skinDe, ARMES_DESSINEES } from '../src/render/figures.js';
import { baseDe } from '../src/core/ameliorations.js';
import { GLYPHES, SIGNES, signesDe, glypheDe } from '../src/render/icones.js';

/** Un contexte de dessin factice : toutes les méthodes existent et ne font rien. */
const contexte = () => new Proxy({}, { get: (o, c) => (c in o ? o[c] : () => {}), set: (o, c, v) => { o[c] = v; return true; } });
const equipementDe = (ligne) => String(ligne.equipement ?? '').split(',').map((x) => x.trim()).filter(Boolean);

test('chaque archétype, ennemi et créature a son skin, ses trente couleurs et se dessine armé', () => {
  const { skins } = donnees;
  const tous = [...donnees.archetypes, ...donnees.ennemis, ...donnees.creatures];
  const armes = new Set(donnees.armes.map((a) => baseDe(a.id)));
  for (const ligne of tous) {
    const skin = skins.skins[ligne.id];
    assert.ok(skin, `${ligne.id} n'a pas de skin dans data/skins.json`);
    assert.ok(skin.caractere, `${ligne.id} n'a pas de caractère`);
    const u = { archetype: ligne.id, camp: 'ennemis', nom: `${ligne.nom} 1`, equipement: equipementDe(ligne) };
    assert.equal(skinDe(skins, u).id, ligne.id);
    peindreFigure(contexte(), skins, u, { echelle: 2 });
    peindreFigure(contexte(), skins, u, { echelle: 2, sens: -1, couche: true });
    peindrePortrait(contexte(), skins, u, 96);
    // Trente variations, toutes différentes ; « Pillard 1 » garde les couleurs du skin, « Pillard 2 » prend la suivante.
    const palettes = new Set();
    for (let v = 0; v < skins.variations.nombre; v++) palettes.add(JSON.stringify(paletteDe(skins, { id: ligne.id, ...skin }, v)));
    assert.equal(palettes.size, 30, `${ligne.id} : ${palettes.size} variations distinctes`);
    assert.equal(variationDe(skins, u), 0);
    assert.equal(variationDe(skins, { ...u, nom: `${ligne.nom} 2` }), 1);
  }
  // Toute arme du jeu a son dessin (la morsure et les mains nues ne se tiennent pas).
  for (const id of armes) if (!['morsure', 'mains-nues'].includes(id)) assert.ok(ARMES_DESSINEES.includes(id), `l'arme ${id} n'a pas de dessin`);
  // Une arme remplacée pour un skin (le bâton du sorcier) a aussi son dessin.
  for (const [id, skin] of Object.entries(skins.skins)) for (const arme of Object.values(skin.armes ?? {})) assert.ok(ARMES_DESSINEES.includes(arme), `${id} : ${arme}`);
});

test('chaque emoji des données et du code a son icône dessinée', () => {
  const racine = fileURLToPath(new URL('..', import.meta.url));
  const fichiers = ['index.html', ...readdirSync(`${racine}data`).map((f) => `data/${f}`),
    ...['ui', 'core', 'render', 'net'].flatMap((d) => readdirSync(`${racine}src/${d}`, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => `src/${d}/${f}`))].filter((f) => f !== 'src/render/icones.js');
  const sans = new Set();
  for (const f of fichiers) for (const s of signesDe(readFileSync(racine + f, 'utf8'))) if (!glypheDe(s)) sans.add(`${s} (${f})`);
  assert.deepEqual([...sans], []);
  for (const nom of SIGNES.values()) assert.ok(GLYPHES[nom], `le glyphe ${nom} manque`);
  for (const [nom, trace] of Object.entries(GLYPHES)) assert.match(trace, /^M[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+z$/, `tracé de ${nom}`);
  // Chaque arme, armure, objet et familier nomme son icône dessinée (colonne icone, V2).
  for (const ligne of [...donnees.armes, ...donnees.armures, ...donnees.objets, ...donnees.familiers]) {
    assert.ok(GLYPHES[ligne.icone], `${ligne.id} : icône « ${ligne.icone} » inconnue`);
  }
});
