// Simulation des combats d'une mission joués par l'IA des deux côtés.
// Usage : node tools/simulation-combat.mjs [combats par effectif] [mission] [suivants par champion] [toutes]
// « toutes » : les champions ont leurs six capacités (sinon les deux du départ).
// Mesure la victoire, la durée en rounds, les pertes, les capacités utilisées et les décisions du groupe.

import { readFile } from 'node:fs/promises';
import { chargerDonnees } from '../src/core/donnees.js';
import { creerPartie } from '../src/core/etat.js';
import { jouerUnPas } from '../src/core/autojeu.js';

const N = Number(process.argv[2] ?? 200);
const mission = process.argv[3] ?? 'mission-1';
const suivants = Number(process.argv[4] ?? 1);
const toutes = process.argv[5] === 'toutes';
const donnees = await chargerDonnees((nom) => readFile(new URL(`../data/${nom}`, import.meta.url), 'utf8'));

const pct = (x) => `${Math.round(x * 100)} %`;
const moy = (liste) => liste.reduce((a, b) => a + b, 0) / Math.max(1, liste.length);

console.log(`Mission ${mission}, ${N} combats par effectif, ${suivants} suivant(s) par champion, capacités : ${toutes ? 'toutes' : 'départ'}.\n`);
console.log('Champions | Groupe | Ennemis | Victoire | Rounds (moy.) | Rounds max | Hors de combat groupe | Pertes ennemies | Fin par déroute | Capacités | Décisions du groupe | ms/combat');
const tailles = (process.env.TAILLES ?? '2,3,4,5,6').split(',').map(Number);
for (const champions of tailles) {
  const resultats = [];
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    let etat = creerPartie(donnees, { graine: `sim-${champions}-${i}`, champions, suivants, toutes, mission });
    const groupe = etat.combattants.filter((u) => u.camp === 'joueurs').length;
    const ennemis = etat.combattants.filter((u) => u.camp === 'ennemis').length;
    let decisions = 0;
    let capacites = 0;
    for (let garde = 0; !etat.issue && garde < 8000; garde++) {
      const avant = etat.attente;
      const r = jouerUnPas(etat);
      if (!r) break;
      if (avant === 'joueurs' || avant === 'choix') decisions++;
      capacites += r.evenements.filter((e) => e.type === 'capacite').length;
      etat = r.etat;
    }
    if (!etat.issue) throw new Error(`combat sans fin : graine sim-${champions}-${i}`);
    resultats.push({ ...etat.issue, decisions, capacites, groupe, ennemis });
  }
  const ms = (Date.now() - t0) / N;
  console.log([
    champions,
    moy(resultats.map((r) => r.groupe)).toFixed(0),
    moy(resultats.map((r) => r.ennemis)).toFixed(1),
    pct(moy(resultats.map((r) => (r.victoire ? 1 : 0)))),
    moy(resultats.map((r) => r.round)).toFixed(1),
    Math.max(...resultats.map((r) => r.round)),
    moy(resultats.map((r) => r.blesses.length)).toFixed(2),
    moy(resultats.map((r) => r.pertes.ennemis)).toFixed(2),
    pct(moy(resultats.map((r) => (r.raison === 'deroute' ? 1 : 0)))),
    moy(resultats.map((r) => r.capacites)).toFixed(1),
    moy(resultats.map((r) => r.decisions)).toFixed(0),
    ms.toFixed(0),
  ].join(' | '));
}
