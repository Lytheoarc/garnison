// Garde-fous du dépôt : règle de propriété et structure minimale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
// vendor/ contient du code tiers recopié tel quel (three.js) : ses noms de variables ne sont pas
// les nôtres, et l'un d'eux contient un terme protégé par pur hasard.
const IGNORES = new Set(['.git', 'node_modules', 'vendor']);
const TEXTES = new Set(['.js', '.mjs', '.html', '.css', '.md', '.json', '.tsv', '.yml', '.yaml', '.svg', '.txt']);

// Liste encodée, pour que le dépôt ne contienne pas les termes protégés eux-mêmes.
const TERMES_PROTEGES = JSON.parse(Buffer.from(
  'WyJtb3JkaGVpbSIsIndhcmhhbW1lciIsInNrYXZlbiIsInd5cmRzdG9uZSIsIndhcnBzdG9uZSIsInNpZ21hciIsIm1pZGRlbmhlaW0iLCJtYXJpZW5idXJnIiwicmVpa2xhbmQiLCJvc3RsYW5kIiwiYXZlcmxhbmQiLCJ0YWxhYmhlaW0iLCJhbHRkb3JmIiwibnVsbiIsImdhbWVzIHdvcmtzaG9wIl0=',
  'base64').toString('utf8'));

function fichiers(dossier) {
  const liste = [];
  for (const nom of readdirSync(dossier)) {
    if (IGNORES.has(nom)) continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) liste.push(...fichiers(chemin));
    else liste.push(chemin);
  }
  return liste;
}

test('aucun PDF ni livre de règles dans le dépôt', () => {
  const pdf = fichiers(RACINE).filter((f) => extname(f).toLowerCase() === '.pdf');
  assert.deepEqual(pdf, []);
});

test('aucun terme protégé dans les fichiers texte', () => {
  const trouves = [];
  for (const f of fichiers(RACINE)) {
    if (!TEXTES.has(extname(f).toLowerCase())) continue;
    const texte = readFileSync(f, 'utf8').toLowerCase();
    for (const terme of TERMES_PROTEGES) {
      if (texte.includes(terme)) trouves.push(`${f.slice(RACINE.length)} : « ${terme} »`);
    }
  }
  assert.deepEqual(trouves, [], 'Termes protégés trouvés :\n' + trouves.join('\n'));
});

test('la page du jeu existe', () => {
  assert.ok(existsSync(join(RACINE, 'index.html')));
});

test('les guides disent vrai : les commandes et les fichiers qu\'ils citent existent', () => {
  const scripts = JSON.parse(readFileSync(join(RACINE, 'package.json'), 'utf8')).scripts;
  for (const guide of ['GUIDE.md', 'README.md', 'CLAUDE.md']) {
    const texte = readFileSync(join(RACINE, guide), 'utf8');
    for (const [, nom] of texte.matchAll(/npm run ([a-z-]+)/g)) assert.ok(scripts[nom], `${guide} : « npm run ${nom} » n'existe pas dans package.json`);
    for (const nom of ['start', 'test']) if (texte.includes(`npm ${nom}`)) assert.ok(scripts[nom], `${guide} : « npm ${nom} »`);
    // Les chemins écrits entre accents graves : `src/ui/app.js`, `data/armes.tsv`, `tools/photo.mjs`…
    for (const [, chemin] of texte.matchAll(/`((?:src|data|tools|tests|styles|vendor|polices|\.claude|\.github)\/[\w./-]+?)\/?`/g)) {
      assert.ok(existsSync(join(RACINE, chemin)), `${guide} : ${chemin} n'existe pas`);
    }
  }
});
