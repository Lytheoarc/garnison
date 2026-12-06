// Simulation des combats de la mission 1 joués par l'IA des deux côtés.
// Usage : node tools/simulation-combat.mjs [combats par effectif] [mission]
// Mesure la victoire, la durée en rounds, les pertes et les actions des joueurs par combat.

import { readFile } from 'node:fs/promises';
import { chargerDonnees } from '../src/core/donnees.js';
import { creerPartie } from '../src/core/etat.js';
import { jouerUnPas } from '../src/core/autojeu.js';

const N = Number(process.argv[2] ?? 300);
const mission = process.argv[3] ?? 'mission-1';
const donnees = await chargerDonnees((nom) => readFile(new URL(`../data/${nom}`, import.meta.url), 'utf8'));

const pct = (x) => `${Math.round(x * 100)} %`;
const moy = (liste) => liste.reduce((a, b) => a + b, 0) / Math.max(1, liste.length);

console.log(`Mission ${mission}, ${N} combats par effectif, IA des deux côtés.\n`);
console.log('Effectif | Victoire | Rounds (moy.) | Rounds max | Hors de combat groupe | Pertes ennemies | Fin par déroute | Décisions du groupe | ms/combat');
for (const personnages of [2, 3, 4, 5, 6]) {
  const resultats = [];
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    let etat = creerPartie(donnees, { graine: `sim-${personnages}-${i}`, personnages, mission });
    let decisions = 0;
    for (let garde = 0; !etat.issue && garde < 5000; garde++) {
      const avant = etat.attente;
      const r = jouerUnPas(etat);
      if (!r) break;
      if (avant === 'joueurs' || avant === 'choix') decisions++;
      etat = r.etat;
    }
    if (!etat.issue) throw new Error(`combat sans fin : graine sim-${personnages}-${i}`);
    resultats.push({ ...etat.issue, decisions });
  }
  const ms = (Date.now() - t0) / N;
  console.log([
    personnages,
    pct(moy(resultats.map((r) => (r.victoire ? 1 : 0)))),
    moy(resultats.map((r) => r.round)).toFixed(1),
    Math.max(...resultats.map((r) => r.round)),
    moy(resultats.map((r) => r.blesses.length)).toFixed(2),
    moy(resultats.map((r) => r.pertes.ennemis)).toFixed(2),
    pct(moy(resultats.map((r) => (r.raison === 'deroute' ? 1 : 0)))),
    moy(resultats.map((r) => r.decisions)).toFixed(0),
    ms.toFixed(0),
  ].join(' | '));
}
