// Essai automatique à deux onglets (après la V1, 10 décembre) : un vrai navigateur sans fenêtre
// (Chrome ou Chromium) ouvre le jeu deux fois, relié par le transport entre onglets
// (?transport=onglets, sans réseau). L'onglet A crée un salon ; l'onglet B le rejoint par le lien,
// prend un siège, se dit prêt et signale une case ; l'hôte valide, les deux onglets voient la même
// révision, sans erreur dans la console. Aucune dépendance : le protocole DevTools passe par le
// WebSocket de Node (22 et plus). Sans navigateur sur la machine, le test est ignoré ; la variable
// CHROME donne un autre chemin.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const CANDIDATS = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];
const CHROME = CANDIDATS.find((c) => c && existsSync(c)) ?? null;
const RACINE = fileURLToPath(new URL('..', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.tsv': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
};

/** Un petit serveur de fichiers pour le dossier du jeu, sur un port libre. */
async function servir() {
  const serveur = createServer(async (req, res) => {
    const chemin = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    const fichier = normalize(join(RACINE, chemin === '/' ? 'index.html' : chemin));
    if (!fichier.startsWith(RACINE)) return res.writeHead(403).end();
    try {
      const corps = await readFile(fichier);
      res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream' }).end(corps);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  return serveur;
}

/** Lance le navigateur sans fenêtre ; rend le processus et l'adresse de son protocole DevTools. */
async function lancerNavigateur(profil) {
  const options = [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    // Les machines d'intégration Linux refusent souvent le bac à sable du navigateur ; les pages sont les nôtres.
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    'about:blank',
  ];
  const processus = spawn(CHROME, options, { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((ok, ko) => {
    let texte = '';
    const minuterie = setTimeout(() => ko(new Error('le navigateur ne répond pas')), 20000);
    processus.stderr.on('data', (morceau) => {
      texte += morceau;
      const m = texte.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(minuterie);
        ok(m[1]);
      }
    });
    processus.on('exit', () => ko(new Error(`le navigateur s'est arrêté : ${texte.slice(-300)}`)));
  });
  return { processus, url };
}

/** Le protocole DevTools, réduit à ce qu'il faut ici. */
class DevTools {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.n = 0;
    this.attentes = new Map();
    this.ecouteurs = [];
  }

  async ouvrir() {
    await new Promise((ok, ko) => {
      this.ws.onopen = ok;
      this.ws.onerror = () => ko(new Error('protocole DevTools injoignable'));
    });
    this.ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      const attente = m.id ? this.attentes.get(m.id) : null;
      if (attente) {
        this.attentes.delete(m.id);
        if (m.error) attente.ko(new Error(m.error.message));
        else attente.ok(m.result);
      } else this.ecouteurs.forEach((f) => f(m));
    };
  }

  envoyer(method, params = {}, sessionId = undefined) {
    const id = ++this.n;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((ok, ko) => this.attentes.set(id, { ok, ko }));
  }
}

/** Un onglet : évaluer du code dans la page, attendre une condition ; ses erreurs vont dans `erreurs`. */
async function ouvrirOnglet(dt, url, erreurs) {
  const { targetId } = await dt.envoyer('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await dt.envoyer('Target.attachToTarget', { targetId, flatten: true });
  dt.ecouteurs.push((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') erreurs.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') erreurs.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  await dt.envoyer('Runtime.enable', {}, sessionId);
  await dt.envoyer('Page.navigate', { url }, sessionId);
  const evaluer = async (expression) => {
    const r = await dt.envoyer('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const attendre = async (expression, delai = 15000) => {
    const fin = Date.now() + delai;
    let derniere = null;
    while (Date.now() < fin) {
      try {
        if (await evaluer(expression)) return;
      } catch (e) {
        derniere = e;
      }
      await new Promise((ok) => setTimeout(ok, 100));
    }
    throw new Error(`attente trop longue : ${expression}${derniere ? ` (${derniere.message})` : ''}`);
  };
  return { evaluer, attendre };
}

test('deux onglets : salon, siège, « Prêt » et signal validés par l\'hôte, sans erreur (point 8)', { skip: CHROME ? false : 'aucun navigateur Chrome ou Chromium sur cette machine', timeout: 90000 }, async () => {
  const serveur = await servir();
  const profil = await mkdtemp(join(tmpdir(), 'garnison-navigateur-'));
  const { processus, url } = await lancerNavigateur(profil);
  const dt = new DevTools(url);
  try {
    await dt.ouvrir();
    const base = `http://127.0.0.1:${serveur.address().port}/index.html`;
    const erreursA = [];
    const erreursB = [];
    const S = 'window.garnison.session';

    // L'onglet A ouvre une partie neuve à deux champions et crée le salon.
    const a = await ouvrirOnglet(dt, `${base}?transport=onglets&graine=essai-onglets&champions=2`, erreursA);
    await a.attendre(`${S}?.etat?.carte`);
    const code = await a.evaluer(`window.garnison.creerSalon('Hôte A').then(() => ${S}.code)`);
    assert.match(code, /^[A-Z0-9]{4,}$/);
    await a.evaluer(`localStorage.setItem('garnison-pseudo', 'Ami B'); window.__signaux = []; ${S}.ecouterSignaux((s) => window.__signaux.push(s)); true`);

    // L'onglet B suit le lien du salon : il n'entre pas tout seul, il clique sur « Rejoindre ».
    const b = await ouvrirOnglet(dt, `${base}?salon=${code}&transport=onglets`, erreursB);
    await b.attendre(`document.querySelector('[data-salon="rejoindre"]') && ${S}.role !== 'client'`);
    await b.evaluer(`document.querySelector('[data-salon="rejoindre"]').click(); true`);
    await b.attendre(`${S}?.role === 'client' && ${S}.statut === 'connecte' && ${S}.etat?.carte`);
    const jB = await b.evaluer(`${S}.joueur`);
    assert.ok(jB && jB !== 'j1');

    // B prend le siège 2 ; l'hôte le lui donne.
    await b.evaluer(`${S}.prendreSiege(2); true`);
    await a.attendre(`${S}.etat.campagne.sieges.find((k) => k.numero === 2)?.joueur === ${JSON.stringify(jB)}`);

    // Quand les joueurs ont la main, B se dit prêt ; l'hôte l'enregistre.
    await a.attendre(`${S}.etat.attente === 'joueurs' && ${JSON.stringify(jB)} in ${S}.etat.prets`);
    await b.attendre(`${S}.etat.attente === 'joueurs' && ${JSON.stringify(jB)} in ${S}.etat.prets`);
    await b.evaluer(`${S}.envoyer({ type: 'pret', joueur: ${JSON.stringify(jB)} }); true`);
    await a.attendre(`${S}.etat.prets[${JSON.stringify(jB)}] === true`);

    // B signale une case : l'hôte la reçoit, avec le nom du joueur.
    await b.evaluer(`${S}.signaler(3, 4); true`);
    await a.attendre(`window.__signaux.some((s) => s.q === 3 && s.r === 4 && s.joueur === ${JSON.stringify(jB)})`);

    // Les deux onglets voient la même révision de la partie.
    await b.attendre(`${S}.rev === ${await a.evaluer(`${S}.rev`)}`);

    // Le verrou de la page : une balise piégée ne s'exécute pas. Puis l'hôte met B dehors, qui le voit.
    const piege = `(async () => { const d = document.createElement('div'); d.innerHTML = '<img src="data:," onerror="window.__piege = 1">'; document.body.append(d); await new Promise((ok) => setTimeout(ok, 300)); d.remove(); return window.__piege ?? null; })()`;
    assert.equal(await b.evaluer(piege), null);
    erreursB.length = 0; // le navigateur signale ce refus dans sa console
    await a.evaluer(`${S}.exclure(${JSON.stringify(jB)}); true`);
    await b.attendre(`${S}.statut === 'refuse'`);
    assert.equal(await a.evaluer(`${S}.etat.campagne.sieges.find((k) => k.numero === 2).joueur`), 'j1');
    assert.deepEqual(erreursA, []);
    assert.deepEqual(erreursB, []);
  } finally {
    // Le navigateur écrit encore dans son profil en se fermant : on attend sa fin avant d'effacer.
    const fini = new Promise((ok) => (processus.exitCode !== null ? ok() : processus.once('exit', ok)));
    await dt.envoyer('Browser.close').catch(() => {});
    await Promise.race([fini, new Promise((ok) => setTimeout(ok, 5000))]);
    processus.kill();
    serveur.close();
    await rm(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
});
