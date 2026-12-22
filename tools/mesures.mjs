// Mesures du jeu dans un vrai navigateur (`npm run mesures`) : ce que pèse le chargement, le temps
// avant de pouvoir jouer, la fluidité, le coût d'une action et la taille d'une partie. À relancer
// avant et après une optimisation, pour comparer des chiffres et non des impressions.
// Le navigateur sans fenêtre dessine la 3D sans carte graphique : les images par seconde sont un
// plancher, à comparer entre deux mesures, pas avec un vrai écran.

import { ouvrirNavigateur } from './navigateur.mjs';
import { servir } from './serveur.mjs';

const serveur = await servir();
const base = `http://127.0.0.1:${serveur.address().port}/`;
const navigateur = await ouvrirNavigateur();
const ligne = (titre, valeurs) => console.log(`${titre.padEnd(22)} ${Object.entries(valeurs).map(([k, v]) => `${k} ${v}`).join(' · ')}`);

/** Le chargement d'une adresse : requêtes et poids par dossier, temps avant la fin de l'écran de chargement. */
async function chargement(titre, adresse) {
  const t0 = Date.now();
  const page = await navigateur.onglet(adresse);
  await page.attendre(`document.querySelector('#chargement') === null || document.querySelector('#chargement').hidden`, 30000);
  const pret = Date.now() - t0;
  const r = JSON.parse(await page.evaluer(`JSON.stringify((() => {
    const dossiers = {};
    const e = performance.getEntriesByType('resource');
    for (const x of e) {
      const d = ['data', 'src', 'vendor', 'polices', 'styles'].find((k) => x.name.includes('/' + k + '/')) ?? 'autres';
      (dossiers[d] ??= { n: 0, ko: 0 });
      dossiers[d].n += 1;
      dossiers[d].ko += (x.decodedBodySize || 0) / 1024;
    }
    return { requetes: e.length, ko: Math.round(e.reduce((s, x) => s + (x.decodedBodySize || 0), 0) / 1024), dossiers, memoireMo: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) };
  })())`));
  ligne(titre, { 'prêt en': `${pret} ms`, requêtes: r.requetes, poids: `${r.ko} ko`, mémoire: `${r.memoireMo} Mo` });
  ligne('  par dossier', Object.fromEntries(Object.entries(r.dossiers).map(([k, v]) => [k, `${v.n} fichiers, ${Math.round(v.ko)} ko`])));
  return page;
}

/** Images par seconde et pire attente entre deux images, sur `ms` millisecondes. */
const fluidite = (page, ms) => page.evaluer(`new Promise((ok) => {
  let n = 0, pire = 0, avant = performance.now();
  const t0 = avant;
  const image = (t) => { n += 1; pire = Math.max(pire, t - avant); avant = t; if (t - t0 < ${ms}) requestAnimationFrame(image); else ok({ 'images par seconde': Math.round(n / ((t - t0) / 1000)), 'pire attente': Math.round(pire) + ' ms' }); };
  requestAnimationFrame(image);
})`);

try {
  await chargement('Accueil', base);
  const page = await chargement('Combat (4 champions)', `${base}?graine=mesures&champions=4`);
  await page.pause(2500);
  ligne('Fluidité au repos', await fluidite(page, 3000));
  ligne('Taille de la partie', JSON.parse(await page.evaluer(`JSON.stringify((() => {
    const s = garnison.session.etat;
    const ko = (v) => Math.round(JSON.stringify(v ?? null).length / 1024);
    const chrono = (f) => { const t = performance.now(); for (let i = 0; i < 20; i++) f(); return ((performance.now() - t) / 20).toFixed(1) + ' ms'; };
    const gros = Object.entries(s).map(([k, v]) => [k, ko(v)]).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + n).join(', ');
    return { 'en tout': ko(s) + ' ko', 'dont': gros, copie: chrono(() => structuredClone(s)), texte: chrono(() => JSON.stringify(s)) };
  })())`)));
  // Le groupe joue seul quarante actions : le moteur seul, puis l'action entière (moteur, sauvegarde, écran).
  ligne('Coût d\'une action', JSON.parse(await page.evaluer(`(async () => {
    const { prochaineActionDuGroupe } = await import('/src/core/autojeu.js');
    const { appliquer } = await import('/src/core/etat.js');
    const s = garnison.session;
    const moteur = [], entiere = [];
    for (let i = 0; i < 40 && !s.etat.issue; i++) {
      const a = prochaineActionDuGroupe(s.etat, garnison.donnees);
      if (!a) break;
      let t = performance.now(); appliquer(s.etat, a, garnison.donnees); moteur.push(performance.now() - t);
      t = performance.now(); s.envoyer(a); entiere.push(performance.now() - t);
      await new Promise((r) => setTimeout(r, 30));
    }
    const moyenne = (l) => (l.reduce((x, y) => x + y, 0) / Math.max(1, l.length)).toFixed(1) + ' ms';
    return JSON.stringify({ actions: entiere.length, 'moteur seul': moyenne(moteur), 'action entière': moyenne(entiere), 'la pire': Math.max(...entiere).toFixed(1) + ' ms' });
  })()`)));
  ligne('Fluidité en jeu', await fluidite(page, 3000));
  ligne('Sauvegarde', JSON.parse(await page.evaluer(`JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((k) => [k, Math.round(localStorage.getItem(k).length / 1024) + ' ko'])))`)));
  if (page.erreurs.length) console.log('Erreurs de la console :', page.erreurs.slice(0, 5));
} finally {
  await navigateur.fermer();
  serveur.close();
}
