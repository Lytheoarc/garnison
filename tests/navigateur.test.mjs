// Essai automatique à deux onglets (après la V1, 10 décembre) : un vrai navigateur sans fenêtre
// (Chrome ou Chromium) ouvre le jeu deux fois, relié par le transport entre onglets
// (?transport=onglets, sans réseau). L'onglet A crée un salon ; l'onglet B le rejoint par le lien,
// prend un siège, se dit prêt et signale une case ; l'hôte valide, les deux onglets voient la même
// révision, sans erreur dans la console. Le navigateur est piloté par tools/navigateur.mjs, le jeu servi par tools/serveur.mjs.
// Sans navigateur sur la machine, le test est ignoré ; la variable CHROME donne un autre chemin.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHROME, ouvrirNavigateur } from '../tools/navigateur.mjs';
import { servir } from '../tools/serveur.mjs';

test('deux onglets : salon, siège, « Prêt » et signal validés par l\'hôte, sans erreur (point 8)', { skip: CHROME ? false : 'aucun navigateur Chrome ou Chromium sur cette machine', timeout: 90000 }, async () => {
  const serveur = await servir();
  const navigateur = await ouvrirNavigateur();
  try {
    const base = `http://127.0.0.1:${serveur.address().port}/index.html`;
    const S = 'window.garnison.session';

    // L'onglet A ouvre une partie neuve à deux champions et crée le salon.
    const a = await navigateur.onglet(`${base}?transport=onglets&graine=essai-onglets&champions=2`);
    await a.attendre(`${S}?.etat?.carte`);
    const code = await a.evaluer(`window.garnison.creerSalon('Hôte A').then(() => ${S}.code)`);
    assert.match(code, /^[A-Z0-9]{4,}$/);
    await a.evaluer(`localStorage.setItem('garnison-pseudo', 'Ami B'); window.__signaux = []; ${S}.ecouterSignaux((s) => window.__signaux.push(s)); true`);

    // L'onglet B suit le lien du salon : il n'entre pas tout seul, il clique sur « Rejoindre ».
    const b = await navigateur.onglet(`${base}?salon=${code}&transport=onglets`);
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
    b.erreurs.length = 0; // le navigateur signale ce refus dans sa console
    await a.evaluer(`${S}.exclure(${JSON.stringify(jB)}); true`);
    await b.attendre(`${S}.statut === 'refuse'`);
    assert.equal(await a.evaluer(`${S}.etat.campagne.sieges.find((k) => k.numero === 2).joueur`), 'j1');
    assert.deepEqual(a.erreurs, []);
    assert.deepEqual(b.erreurs, []);
  } finally {
    await navigateur.fermer();
    serveur.close();
  }
});
