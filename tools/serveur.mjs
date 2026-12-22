// Petit serveur local pour jouer et essayer le jeu sans rien installer : `npm start`, puis ouvrir
// l'adresse affichée. Il ne sert que ce dossier, à cet ordinateur seulement (127.0.0.1), et ne garde
// rien en cache : une modification se voit en rechargeant la page.
// Autre port : `npm start -- 8766` (le navigateur range la sauvegarde par adresse, port compris :
// un autre port, c'est une autre partie). Les tests et les outils s'en servent aussi (`servir`).

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RACINE = resolve(fileURLToPath(new URL('..', import.meta.url)));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.tsv': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2',
};

/** Sert le dossier du jeu sur ce port (0 : un port libre, à lire dans `serveur.address().port`). */
export async function servir(port = 0) {
  const serveur = createServer(async (requete, reponse) => {
    let chemin = decodeURIComponent(new URL(requete.url, 'http://local').pathname);
    if (chemin.endsWith('/')) chemin += 'index.html';
    const fichier = join(RACINE, chemin);
    // Rien hors du dossier du jeu.
    if (!fichier.startsWith(RACINE + sep)) {
      reponse.writeHead(403).end('Interdit');
      return;
    }
    try {
      const contenu = await readFile(fichier);
      reponse.writeHead(200, { 'Content-Type': TYPES[extname(fichier)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      reponse.end(contenu);
    } catch {
      reponse.writeHead(404).end('Introuvable');
    }
  });
  await new Promise((ok, ko) => serveur.once('error', ko).listen(port, '127.0.0.1', ok));
  return serveur;
}

// Lancé directement (`npm start`, `node tools/serveur.mjs 8766`) : il sert jusqu'à Ctrl+C.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2] ?? process.env.PORT ?? 8765);
  servir(port).then(
    () => console.log(`Garnison : http://127.0.0.1:${port}  (Ctrl+C pour arrêter)`),
    (e) => console.error(e.code === 'EADDRINUSE' ? `Le port ${port} est déjà pris : essayer « npm start -- ${port + 1} ».` : e.message),
  );
}
