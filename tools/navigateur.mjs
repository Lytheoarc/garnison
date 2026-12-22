// Un vrai navigateur sans fenêtre (Chrome ou Chromium), piloté depuis Node par le protocole DevTools,
// sans aucune dépendance (le WebSocket est celui de Node 22). Sert au test à deux onglets
// (tests/navigateur.test.mjs) et aux photos d'écran (tools/photo.mjs) : regarder un écran, cliquer,
// lire l'état du jeu, relever les erreurs de la console.
//
//   const nav = await ouvrirNavigateur();
//   const page = await nav.onglet('http://127.0.0.1:8766/?graine=demo&champions=4');
//   await page.attendre('window.garnison?.session?.etat?.carte');
//   await page.photo('combat.png');
//   await nav.fermer();
//
// Sans navigateur sur la machine, CHROME vaut null ; la variable d'environnement CHROME donne un autre chemin.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATS = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];
export const CHROME = CANDIDATS.find((c) => c && existsSync(c)) ?? null;

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Lance le navigateur ; rend le processus et l'adresse de son protocole DevTools. */
async function lancer(profil, largeur, hauteur) {
  const options = [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`, `--window-size=${largeur},${hauteur}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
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

/**
 * Ouvre le navigateur. Rend { onglet(url), fermer() }. Les onglets partagent le même profil, donc la
 * même sauvegarde et le transport « onglets » du jeu. `avant` : du code lancé au début de chaque page
 * (par défaut, il coupe le son du jeu).
 */
export async function ouvrirNavigateur({ largeur = 1440, hauteur = 900, avant = "try { localStorage.setItem('garnison-son', 'non'); } catch {}" } = {}) {
  if (!CHROME) throw new Error('aucun navigateur Chrome ou Chromium sur cette machine (variable CHROME pour donner son chemin)');
  const profil = await mkdtemp(join(tmpdir(), 'garnison-navigateur-'));
  const { processus, url } = await lancer(profil, largeur, hauteur);
  const dt = new DevTools(url);
  await dt.ouvrir();

  /** Un onglet : évaluer du code dans la page, attendre une condition, cliquer, photographier ; ses erreurs vont dans `erreurs`. */
  async function onglet(adresse) {
    const erreurs = [];
    const { targetId } = await dt.envoyer('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await dt.envoyer('Target.attachToTarget', { targetId, flatten: true });
    const commande = (method, params = {}) => dt.envoyer(method, params, sessionId);
    dt.ecouteurs.push((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') erreurs.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') erreurs.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
      // Une boîte « confirmer » du jeu ne doit pas bloquer un essai : on dit oui.
      if (m.method === 'Page.javascriptDialogOpening') commande('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
    });
    await commande('Runtime.enable');
    await commande('Page.enable');
    await commande('Emulation.setDeviceMetricsOverride', { width: largeur, height: hauteur, deviceScaleFactor: 1, mobile: false });
    if (avant) await commande('Page.addScriptToEvaluateOnNewDocument', { source: avant });
    const aller = (vers) => commande('Page.navigate', { url: vers });
    const evaluer = async (expression) => {
      const r = await commande('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const attendre = async (expression, delai = 15000) => {
      const fin = Date.now() + delai;
      let derniere = null;
      while (Date.now() < fin) {
        try {
          if (await evaluer(`Boolean(${expression})`)) return;
        } catch (e) {
          derniere = e;
        }
        await pause(100);
      }
      throw new Error(`attente trop longue : ${expression}${derniere ? ` (${derniere.message})` : ''}`);
    };
    /** Photo de la page (PNG) ; `zone` : { x, y, width, height } pour n'en garder qu'un morceau. */
    const photo = async (fichier, zone = null) => {
      await commande('Page.bringToFront');
      const { data } = await commande('Page.captureScreenshot', { format: 'png', ...(zone ? { clip: { ...zone, scale: 1 } } : {}) });
      if (fichier) await writeFile(fichier, Buffer.from(data, 'base64'));
      return data;
    };
    /** Un vrai clic de souris au point (x, y) de la page. */
    const cliquer = async (x, y) => {
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await commande('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
      }
    };
    await aller(adresse);
    return { evaluer, attendre, aller, photo, cliquer, commande, pause, erreurs };
  }

  async function fermer() {
    // Le navigateur écrit encore dans son profil en se fermant : on attend sa fin avant d'effacer.
    const fini = new Promise((ok) => (processus.exitCode !== null ? ok() : processus.once('exit', ok)));
    await dt.envoyer('Browser.close').catch(() => {});
    await Promise.race([fini, pause(5000)]);
    processus.kill();
    await rm(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }

  return { onglet, fermer };
}
