// Entretien du code : une carte du code qui suit le code (CARTE-DU-CODE.md) et un bilan de ce qui
// traîne (code mort, doublons, CSS orphelin, réglages de data/ que le code ne lit pas, gros fichiers).
// Sans dépendance, en une seconde : on le lance aussi souvent qu'on veut, sans rien relire à la main.
// Lancer :
//   node tools/entretien.mjs                     le bilan
//   node tools/entretien.mjs --carte             réécrit la partie générée de CARTE-DU-CODE.md
//   node tools/entretien.mjs src/core/combat.js  le sommaire d'un fichier, avec ses numéros de ligne
// Le test tests/entretien.test.mjs refuse une carte périmée, du code mort et du CSS orphelin.

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const CARTE = 'CARTE-DU-CODE.md';
const MARQUE = '<!-- Tout ce qui suit est écrit par `npm run carte-du-code` : ne pas le retoucher à la main. -->';
const IGNORES = new Set(['.git', 'node_modules', 'vendor', 'polices', '.claude', '.DS_Store']);
/** Au-delà, un fichier se lit par morceaux, et se découpe par sujet quand on y retouche beaucoup. */
const GROS = 700;
const MOT = /[A-Za-zÀ-ÿ_$][\wÀ-ÿ$]*/g;

/** Les dossiers de la carte, dans l'ordre, avec ce qu'on y range. */
const DOSSIERS = [
  ['src/core', 'règles, état, IA, dés : le moteur pur, sans accès à la page'],
  ['src/net', 'sessions et transports : jeu local, hôte, client'],
  ['src/render', 'dessin du combat (three.js et surcouche 2D), personnages, icônes, couleurs, sons'],
  ['src/ui', 'écrans, panneaux et textes de la page'],
  ['styles', 'feuilles de style par écran (style.css, à la racine, garde le commun)'],
  ['tools', 'outils à lancer avec node : simulations, bancs d’essai, entretien'],
  ['tests', 'tests de node --test'],
];

/** Les fichiers de la racine qui n'ont pas de commentaire d'en-tête. */
const ROLES_RACINE = {
  'index.html': 'la page du jeu',
  'planche.html': 'planche de contrôle : tous les personnages dessinés, pour les vérifier d’un coup d’œil',
  'package.json': 'scripts npm (tests, simulation, entretien, carte du code)',
};

const lire = (f) => readFileSync(join(RACINE, f), 'utf8');

/** Tous les fichiers du dépôt, chemins relatifs, sans le code tiers ni les polices. */
function fichiers(dossier = RACINE) {
  const liste = [];
  for (const nom of readdirSync(dossier).sort()) {
    if (IGNORES.has(nom)) continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) liste.push(...fichiers(chemin));
    else liste.push(relative(RACINE, chemin).split('\\').join('/'));
  }
  return liste;
}

const estCode = (f) => /\.(m?js|html)$/.test(f);
/** Le texte sans ses commentaires de ligne ni ses blocs de documentation (les noms qu'on y cite ne comptent pas). */
const sansCommentaires = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** Combien de fois chaque mot apparaît, fichier par fichier. */
function compterMots(textes) {
  const mots = new Map();
  for (const [f, t] of Object.entries(textes)) {
    for (const [m] of sansCommentaires(t).matchAll(MOT)) {
      if (!mots.has(m)) mots.set(m, new Map());
      const parFichier = mots.get(m);
      parFichier.set(f, (parFichier.get(f) ?? 0) + 1);
    }
  }
  return mots;
}

/** Les noms exportés d'un module. */
function exportsDe(texte) {
  const noms = [...texte.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-zÀ-ÿ_$][\wÀ-ÿ$]*)/gm)].map((m) => m[1]);
  for (const m of texte.matchAll(/^export\s*\{([^}]+)\}/gm)) for (const n of m[1].split(',')) noms.push(n.trim().split(/\s+as\s+/).pop());
  return noms.filter(Boolean);
}

/** La première phrase du commentaire d'en-tête, sans les rappels d'étape ni de date. */
function resume(texte) {
  const lignes = [];
  const bloc = /^\s*\/\*([\s\S]*?)\*\//.exec(texte);
  if (bloc) lignes.push(bloc[1]);
  else for (const l of texte.split('\n')) {
    const m = /^\s*(?:\/\/|\/\*+|\*)\s?(.*?)\s*(?:\*\/)?\s*$/.exec(l);
    if (!m || (!l.trim().startsWith('//') && !l.trim().startsWith('/*') && !l.trim().startsWith('*'))) break;
    if (m[1]) lignes.push(m[1]);
    if (l.includes('*/')) break;
  }
  let phrase = lignes.join(' ').replace(/\s*\((?:[^()]*?(?:étape|V1|décembre|décision)[^()]*)\)/g, '').replace(/\s+/g, ' ').trim();
  const fin = phrase.search(/[.;](\s|$)/);
  if (fin > 0) phrase = phrase.slice(0, fin).trim();
  if (phrase.length > 150) phrase = `${phrase.slice(0, 150).replace(/\s+\S*$/, '')}…`;
  return phrase;
}

/** Les sélecteurs de classe et d'identifiant d'une feuille de style. */
function selecteursCss(texte) {
  const propre = texte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*\)/g, '');
  const noms = new Set();
  for (const [, prelude] of propre.matchAll(/([^{}]+)\{/g)) {
    if (prelude.trim().startsWith('@')) continue;
    for (const m of prelude.matchAll(/([.#])(-?[A-Za-z_][\w-]*)/g)) {
      if (m[1] === '#' && /^[0-9a-f]{3,8}$/i.test(m[2])) continue;
      noms.add(m[1] + m[2]);
    }
  }
  return [...noms];
}

/** Le texte de chaque déclaration de premier niveau, pour repérer les copies d'un fichier à l'autre. */
function declarations(texte) {
  const lignes = texte.split('\n');
  const liste = [];
  lignes.forEach((l, i) => {
    const m = /^(?:export\s+)?(?:async\s+)?(?:function\*?\s+([\wÀ-ÿ$]+)|(?:const|let)\s+([\wÀ-ÿ$]+)\s*=)/.exec(l);
    if (!m) return;
    let fin = i;
    if (!/;\s*$/.test(l) || /\{\s*$/.test(l)) while (fin + 1 < lignes.length && !/^[}\]]/.test(lignes[fin])) fin += 1;
    const corps = lignes.slice(i, fin + 1).join('\n').replace(/^export\s+/, '').replace(/\s+/g, ' ');
    liste.push({ nom: m[1] ?? m[2], ligne: i + 1, corps });
  });
  return liste;
}

/** Les réglages de data/ (clés en camelCase) dont le nom n'apparaît nulle part dans le code. */
function reglagesNonLus(mots, codeEtOutils) {
  const lus = (k) => [...(mots.get(k)?.keys() ?? [])].some((f) => codeEtOutils.has(f));
  const restes = [];
  const parcourir = (objet, chemin, fichier) => {
    if (!objet || typeof objet !== 'object') return;
    if (Array.isArray(objet)) return objet.forEach((x) => parcourir(x, chemin, fichier));
    for (const [k, v] of Object.entries(objet)) {
      if (k.startsWith('_')) continue;
      const ici = chemin ? `${chemin}.${k}` : k;
      if (/^[a-z]+[A-Z][A-Za-z0-9]*$/.test(k) && !lus(k)) restes.push(`${fichier} ${ici}`);
      parcourir(v, ici, fichier);
    }
  };
  for (const f of readdirSync(join(RACINE, 'data')).filter((f) => f.endsWith('.json')).sort()) parcourir(JSON.parse(lire(`data/${f}`)), '', f);
  return [...new Set(restes)];
}

/** Tout ce qu'il faut savoir sur le dépôt, calculé en une passe. */
export function analyser() {
  const tous = fichiers();
  const code = tous.filter(estCode);
  const textes = Object.fromEntries(code.map((f) => [f, lire(f)]));
  const mots = compterMots(textes);
  const modules = code.filter((f) => f.startsWith('src/'));

  const exportsMorts = [];
  const exportsInternes = [];
  const exportes = {};
  for (const f of modules) {
    exportes[f] = exportsDe(textes[f]);
    for (const n of exportes[f]) {
      const parFichier = mots.get(n) ?? new Map();
      const ailleurs = [...parFichier.entries()].filter(([g]) => g !== f).reduce((s, [, k]) => s + k, 0);
      if (ailleurs) continue;
      if ((parFichier.get(f) ?? 0) <= 1) exportsMorts.push(`${f} ${n}`);
      else exportsInternes.push(`${f} ${n}`);
    }
  }

  const internesMorts = [];
  for (const f of code.filter((f) => !f.endsWith('.html'))) {
    const vus = new Set();
    for (const m of textes[f].matchAll(/^[ \t]*(?:async\s+)?(?:function\*?\s+([\wÀ-ÿ$]+)|(?:const|let|var)\s+([\wÀ-ÿ$]+)\s*=)/gm)) {
      const n = m[1] ?? m[2];
      if (vus.has(n) || n === '_') continue;
      vus.add(n);
      if ((mots.get(n)?.get(f) ?? 0) <= 1 && !exportsDe(textes[f]).includes(n)) internesMorts.push(`${f} ${n}`);
    }
  }

  const copies = new Map();
  for (const f of modules) for (const d of declarations(textes[f])) {
    const autre = d.corps.replace(/^(?:async\s+)?(?:function\*?\s+[\wÀ-ÿ$]+|(?:const|let)\s+[\wÀ-ÿ$]+\s*=)/, '');
    if (autre.length < 32) continue;
    if (!copies.has(autre)) copies.set(autre, []);
    copies.get(autre).push(`${f}:${d.ligne} ${d.nom}`);
  }
  const doublons = [...copies.values()].filter((l) => new Set(l.map((x) => x.split(':')[0])).size > 1);

  const codePage = Object.entries(textes).filter(([f]) => !f.startsWith('tests/')).map(([, t]) => t).join('\n');
  const donnees = tous.filter((f) => /\.(json|tsv)$/.test(f)).map(lire).join('\n');
  const prefixes = new Set([...codePage.matchAll(/([a-z][\w-]*-)\$\{/g), ...codePage.matchAll(/['"]([a-z][\w-]*-)['"]\s*\+/g)].map((m) => m[1]));
  const cssOrphelin = [];
  for (const f of tous.filter((f) => f.endsWith('.css'))) {
    for (const s of selecteursCss(lire(f))) {
      const nom = s.slice(1);
      const trouve = new RegExp(`(?<![\\w-])${nom.replace(/[-]/g, '\\-')}(?![\\w-])`);
      if (trouve.test(codePage) || trouve.test(donnees) || [...prefixes].some((p) => nom.startsWith(p))) continue;
      cssOrphelin.push(`${f} ${s}`);
    }
  }

  const codeEtOutils = new Set(code.filter((f) => !f.startsWith('tests/')));
  const longueurs = Object.fromEntries(tous.filter((f) => /\.(m?js|css|html)$/.test(f)).map((f) => [f, lire(f).split('\n').length]));
  const gros = Object.entries(longueurs).filter(([, n]) => n > GROS).sort((a, b) => b[1] - a[1]);

  const attendue = carteGeneree(tous, longueurs);
  const actuelle = existsSync(join(RACINE, CARTE)) ? lire(CARTE) : '';
  const cartePerimee = !actuelle.includes(MARQUE) || actuelle.slice(actuelle.indexOf(MARQUE)) !== attendue;

  return { exportsMorts, exportsInternes, internesMorts, doublons, cssOrphelin, reglages: reglagesNonLus(mots, codeEtOutils), gros, cartePerimee, attendue };
}

/** La partie générée de la carte : un paragraphe par dossier, une ligne par fichier (les exports : sommaire du fichier). */
function carteGeneree(tous, longueurs) {
  const lignes = [MARQUE, '', '## Fichiers', ''];
  const racine = tous.filter((f) => !f.includes('/') && /\.(html|css|json)$/.test(f));
  lignes.push('### Racine', '');
  for (const f of racine) {
    const r = ROLES_RACINE[f] ?? resume(lire(f));
    lignes.push(`- \`${f}\`${r ? ` · ${r}` : ''}${longueurs[f] > GROS ? ' · **gros**' : ''}`);
  }
  for (const [dossier, role] of DOSSIERS) {
    const liste = tous.filter((f) => f.startsWith(`${dossier}/`) && /\.(m?js|css)$/.test(f));
    if (!liste.length) continue;
    lignes.push('', `### ${dossier} : ${role}`, '');
    for (const f of liste) {
      const nom = f.slice(dossier.length + 1);
      lignes.push(`- \`${nom}\` · ${resume(lire(f))}${longueurs[f] > GROS ? ' · **gros**' : ''}`);
    }
  }
  const donnees = tous.filter((f) => f.startsWith('data/') && !f.endsWith('.md'));
  lignes.push('', '### data : chiffres, tableaux et textes du jeu (le détail est dans data/README.md)', '', donnees.map((f) => `\`${f.slice(5)}\``).join(', '), '');
  return lignes.join('\n');
}

/** Réécrit la partie générée de la carte en gardant la partie écrite à la main. */
export function ecrireCarte() {
  const { attendue } = analyser();
  const actuelle = existsSync(join(RACINE, CARTE)) ? lire(CARTE) : '# Carte du code\n\n';
  const tete = actuelle.includes(MARQUE) ? actuelle.slice(0, actuelle.indexOf(MARQUE)) : `${actuelle.trimEnd()}\n\n`;
  writeFileSync(join(RACINE, CARTE), tete + attendue);
}

/** Le sommaire d'un fichier : ses intertitres et ses déclarations de premier niveau, avec leur ligne. */
export function sommaire(f) {
  const texte = lire(f);
  const lignes = texte.split('\n');
  const sortie = [`${f} · ${lignes.length} lignes · ${resume(texte)}`];
  lignes.forEach((l, i) => {
    const num = String(i + 1).padStart(5);
    const titre = /^\s*(?:\/\/|\/\*)\s*[-=]{3,}\s*(.*?)\s*[-=]*\s*(?:\*\/)?$/.exec(l);
    if (titre && titre[1]) return sortie.push(`${num}  ── ${titre[1]}`);
    if (f.endsWith('.css')) {
      const c = /^\/\*\s*(.+?)\s*(?:\*\/)?$/.exec(l);
      if (c && !/^[=-]+$/.test(c[1])) sortie.push(`${num}  ${c[1].slice(0, 100)}`);
      else if (/^@media/.test(l)) sortie.push(`${num}  ${l.replace(/\s*\{\s*$/, '')}`);
      return;
    }
    const d = /^(export\s+)?(?:async\s+)?(function\*?|const|let|class)\s+([\wÀ-ÿ$]+)(.*)$/.exec(l);
    if (!d) return;
    let j = i - 1;
    if (/^\s*\*\/\s*$/.test(lignes[j] ?? '')) while (j > 0 && !/^\s*\/\*\*/.test(lignes[j])) j -= 1;
    const avant = lignes[j] ?? '';
    const suite = /^\s*\/\*\*\s*$/.test(avant) ? (lignes[j + 1] ?? '').replace(/^\s*\*\s?/, '') : '';
    const doc = suite || (/^\s*\/\*\*\s*(.*?)\s*(?:\*\/)?$/.exec(avant)?.[1] ?? /^\s*\/\/\s*(.*)$/.exec(avant)?.[1] ?? '');
    const signature = d[2].startsWith('function') ? (/\(([^)]*)\)/.exec(d[4])?.[0] ?? '') : '';
    sortie.push(`${num}  ${d[1] ? 'export ' : ''}${d[3]}${signature}${doc ? `  · ${doc.slice(0, 110)}` : ''}`);
  });
  return sortie.join('\n');
}

function afficherBilan() {
  const b = analyser();
  const liste = (titre, l, conseil = '') => {
    console.log(`${titre} : ${l.length || 'aucun'}${l.length && conseil ? ` (${conseil})` : ''}`);
    for (const x of l.slice(0, 40)) console.log(`  ${Array.isArray(x) ? x.join('  =  ') : x}`);
    if (l.length > 40) console.log(`  … et ${l.length - 40} de plus`);
  };
  console.log(`Carte du code : ${b.cartePerimee ? 'périmée (npm run carte-du-code)' : 'à jour'}`);
  liste('Exports morts', b.exportsMorts, 'à retirer');
  liste('Déclarations jamais relues', b.internesMorts, 'à retirer');
  liste('Sélecteurs CSS sans trace dans le code', b.cssOrphelin, 'à retirer');
  liste('Exports qui ne servent que dans leur fichier', b.exportsInternes, 'retirer le mot export');
  liste('Copies d’un fichier à l’autre', b.doublons, 'en garder une seule et l’importer');
  liste('Réglages de data/ que le code ne lit pas', b.reglages, 'règle pas encore codée, ou réglage à retirer');
  liste(`Gros fichiers (plus de ${GROS} lignes)`, b.gros.map(([f, n]) => `${f} ${n}`), 'les lire par morceaux, les découper quand on y retouche beaucoup');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2];
  if (arg === '--carte') {
    ecrireCarte();
    console.log(`${CARTE} réécrite.`);
  } else if (arg) console.log(sommaire(arg));
  else afficherBilan();
}
