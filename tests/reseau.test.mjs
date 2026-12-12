// Étape 7 · Réseau : quatre essais automatiques, sans réseau (transport en mémoire).
// L'hôte et trois clients jouent une mission entière ; chaque client doit finir avec l'état de
// l'hôte, malgré un message perdu, une déconnexion et un retour en cours de partie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerPartie, appliquer } from '../src/core/etat.js';
import { creerMission } from '../src/core/mission.js';
import { prochaineActionDuGroupe } from '../src/core/autojeu.js';
import { deciderCoup } from '../src/core/ia.js';
import { tourVide } from '../src/core/combat.js';
import { voisins } from '../src/core/hex.js';
import { offreSpeciale } from '../src/core/monde.js';
import { Tirage } from '../src/core/des.js';
import { ReseauMemoire } from '../src/net/transport-memoire.js';
import { SessionHote } from '../src/net/session-hote.js';
import { SessionClient } from '../src/net/session-client.js';
import {
  tirerCode, normaliserCode, decouper, Recolleur, ALPHABET, TAILLE_MORCEAU, difference, appliquerDifference, verifierMessage,
} from '../src/net/protocole.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { actionParDefaut } from '../src/core/apres-mission.js';
import { actionDuClient } from '../src/net/garde.js';
import { lireFichier } from '../src/ui/sauvegardes.js';
import { exporter } from '../src/core/etat.js';
import { donnees, unite, combatDEssai, trouver } from './outils-combat.mjs';

const version = { jeu: 4, donnees: 'essai' };

/** Horloge qu'on avance à la main : pas de battement, délais déclenchés quand on le décide. */
function horlogeManuelle() {
  let maintenant = 0;
  let file = [];
  return {
    plusTard(f, ms) {
      const r = { f, quand: maintenant + ms };
      file.push(r);
      return () => { file = file.filter((k) => k !== r); };
    },
    regulierement: () => () => {},
    avancer(ms) {
      maintenant += ms;
      const dus = file.filter((k) => k.quand <= maintenant).sort((a, b) => a.quand - b.quand);
      file = file.filter((k) => k.quand > maintenant);
      for (const k of dus) k.f();
    },
  };
}

const json = (x) => JSON.parse(JSON.stringify(x));

async function salonAQuatre(graine) {
  const reseau = new ReseauMemoire();
  const horloge = horlogeManuelle();
  const hote = new SessionHote(creerPartie(donnees, { graine, champions: 4, suivants: 1 }), donnees, { transport: reseau, version, horloge });
  const code = await hote.ouvrir({ pseudo: 'Ana' });
  const clients = ['Bea', 'Cid', 'Dan'].map((pseudo) => new SessionClient({ transport: reseau, code, pseudo, version, horloge }));
  for (const c of clients) await c.connecter();
  clients.forEach((c, i) => c.prendreSiege(i + 2));
  await reseau.calme();
  return { reseau, horloge, hote, clients, code };
}

test('protocole : codes de salon lisibles, longs messages en morceaux recollés', () => {
  const codes = Array.from({ length: 200 }, () => tirerCode());
  assert.ok(codes.every((c) => c.length === 5 && [...c].every((k) => ALPHABET.includes(k))));
  assert.ok(!/[0O1IL]/.test(ALPHABET), 'ni 0, O, 1, I ni L');
  assert.equal(normaliserCode(' ab-cd e'), 'ABCDE');
  assert.equal(normaliserCode('https://lytheoarc.github.io/garnison/?salon=K7XQ2'), 'K7XQ2');
  assert.equal(normaliserCode('AB0DE'), null);
  const gros = { t: 'maj', v: 1, etat: { texte: 'é'.repeat(TAILLE_MORCEAU * 3 + 17) } };
  const morceaux = decouper(gros, 1);
  assert.equal(morceaux.length, 4);
  const r = new Recolleur();
  const recus = morceaux.map((m) => r.recevoir(m));
  assert.deepEqual(recus.at(-1), gros);
  assert.ok(recus.slice(0, -1).every((m) => m === null));
  assert.equal(r.recevoir('{pas du json'), null);
  // Différence d'états : l'aller-retour redonne l'état exact, sans toucher à l'ancien.
  const a = { n: 1, l: [1, 2, 3, { x: 1 }], o: { garde: 1, part: 2 }, liste: [1, 2, 3] };
  const b = { n: 2, l: [1, 5, 3, { x: 1, y: [2] }, 'nouveau'], o: { garde: 1 }, liste: [1], neuf: null };
  const gele = JSON.stringify(a);
  const patch = difference(a, b);
  assert.deepEqual(appliquerDifference(a, patch), b);
  assert.equal(JSON.stringify(a), gele, 'l\'état reçu reste intact');
  assert.equal(appliquerDifference(a, patch).o.garde, 1);
  assert.ok(verifierMessage({ t: 'maj', v: 1, rev: 3, patch: [{ c: ['__proto__', 'x'], v: 1 }] }, 'hote'), 'chemin piégé refusé');
});

test('une mission entière à quatre : message perdu, déconnexion et retour, tous finissent avec l\'état de l\'hôte', async () => {
  const { reseau, horloge, hote, clients } = await salonAQuatre('reseau-quatre');
  assert.deepEqual(hote.infosSalon().sieges, { 1: 'j1', 2: 'j2', 3: 'j3', 4: 'j4' });
  assert.deepEqual(hote.etat.joueurs.map((j) => j.nom), ['Ana', 'Bea', 'Cid', 'Dan']);
  const session = (j) => (j === 'j1' ? hote : clients.find((c) => c.joueur === j));
  const [bea, cid] = clients;
  let resyncs = 0;
  const avant = bea.connexion.envoyer.bind(bea.connexion);
  bea.connexion.envoyer = (m) => { if (m.t === 'resync') resyncs++; avant(m); };
  let coupe = false;
  let revenu = false;
  // Taille des mises à jour envoyées : la différence plutôt que l'état entier.
  const tailles = [];
  const diffuser = hote.diffuser.bind(hote);
  hote.diffuser = (m) => { if (m.t === 'maj') tailles.push({ patch: Boolean(m.patch), taille: JSON.stringify(m).length }); diffuser(m); };

  for (let i = 0; i < 4000 && !hote.etat.issue; i++) {
    const s = hote.etat;
    // Incident 1 : une mise à jour vers Bea se perd en route.
    if (i === 15) {
      let perdue = false;
      hote.joueurs.get('j2').connexion.perte = (m) => !perdue && m.t === 'maj' && (perdue = true);
    }
    // Incident 2 : Cid perd la liaison, puis revient avec son jeton quelques tours plus tard.
    if (i === 30 && !coupe) {
      cid.connexion.fermer();
      coupe = true;
      await reseau.calme();
      assert.equal(hote.estPresent('j3'), false);
      assert.ok(hote.infosSalon().libres.includes(3), 'le siège d\'un absent peut être repris');
    }
    if (coupe && !revenu && i === 90) {
      horloge.avancer(3000);
      await reseau.calme();
      assert.equal(cid.statut, 'connecte');
      assert.equal(cid.joueur, 'j3', 'même joueur grâce au jeton');
      assert.equal(hote.etat.campagne.sieges.find((k) => k.numero === 3).joueur, 'j3', 'il retrouve son siège');
      revenu = true;
    }
    if (s.attente === 'auto') hote.envoyer({ type: 'avancer' });
    else if (s.attente === 'choix') {
      const qui = session(s.choix.joueur);
      if (!hote.estPresent(s.choix.joueur)) horloge.avancer(10000);
      else qui.envoyer({ type: 'choisir', ...deciderCoup(s, s.combattants.find((u) => u.id === s.choix.id), s.choix) });
    } else if (s.attente === 'joueurs') {
      const action = prochaineActionDuGroupe(s);
      // Un absent compte comme prêt : il ne doit jamais bloquer la phase.
      assert.ok(hote.estPresent(action.joueur), `un absent bloque la phase : ${action.joueur}`);
      const rev = hote.rev;
      session(action.joueur).envoyer(action);
      await reseau.calme();
      if (hote.rev === rev) session(action.joueur).envoyer({ type: 'pret' });
    }
    await reseau.calme();
  }
  await reseau.calme();
  assert.ok(hote.etat.issue, 'le combat va au bout');
  assert.ok(coupe && revenu, 'déconnexion et retour joués');
  assert.ok(resyncs >= 1, 'le client qui a raté une mise à jour a redemandé l\'état');
  for (const c of clients) assert.deepEqual(c.etat, json(hote.etat), `${c.pseudo} a l'état de l'hôte`);
  const moyenne = tailles.reduce((t, k) => t + k.taille, 0) / tailles.length;
  const entier = JSON.stringify(hote.corps()).length;
  assert.ok(tailles.filter((k) => k.patch).length > tailles.length * 0.8, 'presque toutes les mises à jour sont des différences');
  assert.ok(moyenne < entier / 4, `mise à jour moyenne ${Math.round(moyenne)} caractères pour un état de ${entier}`);
  hote.fermer();
});

test('un état entier envoyé sans carte ni règles : le client garde celles qu\'il a', async () => {
  const { reseau, hote, clients } = await salonAQuatre('etat-entier');
  const envois = [];
  const diffuser = hote.diffuser.bind(hote);
  hote.diffuser = (m) => { if (m.t === 'maj') envois.push(m); diffuser(m); };
  // Sans référence, il n'y a pas de différence à calculer : l'hôte envoie l'état entier, comme après un gros changement.
  hote.reference = null;
  hote.envoyer({ type: 'pret', joueur: 'j1' });
  await reseau.calme();
  assert.ok(envois[0].etat && !envois[0].patch && !envois[0].carte && !envois[0].regles, 'la mise à jour doit être un état entier, sans carte ni règles');
  for (const c of clients) assert.deepEqual(json(c.etat), json(hote.etat));
});

test('l\'hôte décide : pas d\'action pour un autre, pas de déroulement ni de console chez un client, versions comparées', async () => {
  const { reseau, hote, clients, code } = await salonAQuatre('reseau-securite');
  const [bea, cid] = clients;
  const refus = [];
  bea.ecouter((_, ev) => refus.push(...ev.filter((e) => e.type === 'refus').map((e) => e.raison)));
  const rev = hote.rev;
  // Bea se fait passer pour l'hôte et déplace son champion : le joueur vient de la connexion.
  const duSiege1 = hote.etat.combattants.find((u) => u.siege === 1);
  const type = { charges: 'charger', mouvement: 'deplacer', tir: 'tirer' }[hote.etat.phase];
  bea.envoyer({ type, joueur: 'j1', id: duSiege1.id, cible: 'e1', q: duSiege1.q, r: duSiege1.r - 1 });
  bea.envoyer({ type: 'avancer' });
  bea.envoyer({ type: 'console', commande: 'victoire' });
  bea.envoyer({ type: 'sieges', attribution: { 1: 'j2' } });
  cid.prendreSiege(2);
  await reseau.calme();
  assert.equal(hote.rev, rev, 'rien n\'a changé');
  assert.equal(refus.length, 4);
  assert.match(refus[0], /mené par un autre joueur/);
  assert.equal(hote.etat.campagne.sieges.find((k) => k.numero === 2).joueur, 'j2', 'un siège tenu ne se prend pas');
  // Un client d'une autre version est refusé à l'entrée.
  const vieux = new SessionClient({ transport: reseau, code, pseudo: 'Eve', version: { jeu: 3, donnees: 'essai' } });
  await assert.rejects(vieux.connecter(), /version différente/);
  // L'hôte peut donner un siège à qui il veut ; le moteur suit.
  hote.attribuer({ 2: 'j3' });
  await reseau.calme();
  assert.equal(cid.etat.combattants.find((u) => u.siege === 2).joueur, 'j3');
  hote.fermer();
});

test('sièges dans le moteur : la campagne garde les joueurs d\'une mission à l\'autre ; pieux de la Palissade', () => {
  let etat = creerPartie(donnees, { graine: 'sieges-moteur', champions: 3, suivants: 1 });
  const r = appliquer(etat, { type: 'sieges', attribution: { 2: 'j2', 3: 'j3' }, joueurs: [{ id: 'j1', nom: 'Ana' }, { id: 'j2', nom: 'Bea' }, { id: 'j3', nom: 'Cid<b>' }] });
  etat = r.etat;
  assert.deepEqual(etat.joueurs, [{ id: 'j1', nom: 'Ana' }, { id: 'j2', nom: 'Bea' }, { id: 'j3', nom: 'Cidb' }]);
  assert.ok(etat.combattants.filter((u) => u.siege === 2).every((u) => u.joueur === 'j2'), 'champion et suivant du siège 2');
  assert.ok(etat.campagne.personnages.filter((p) => p.siege === 3).every((p) => p.joueur === 'j3'));
  assert.deepEqual(Object.keys(etat.prets).sort(), ['j1', 'j2', 'j3']);
  // La mission suivante reprend les joueurs de la campagne.
  const suite = creerMission(donnees, { campagne: etat.campagne, graine: 'suite' });
  assert.deepEqual(suite.joueurs.map((j) => j.id), ['j1', 'j2', 'j3']);
  assert.equal(suite.joueurs[1].nom, 'Bea');

  // Pieux : une défense de la ville avec la Palissade au niveau 2.
  const c = structuredClone(etat.campagne);
  c.ville.batiments.palissade = 2;
  const offre = offreSpeciale(new Tirage(7), donnees, c, { type: 'defense', lieu: 'ville' });
  assert.equal(offre.pieux, true);
  assert.equal(creerMission(donnees, { campagne: c, graine: 'defense', definition: offre }).mission.pieux, true);
  // L'assaillant qui charge ne frappe plus d'abord.
  const p = unite('joueurs', donnees.archetypes[0].id, 6, 6, { profil: { INI: 5 } });
  const voisin = voisins(p.q, p.r)[0];
  const e = unite('ennemis', donnees.ennemis[0].id, 0, 0, { q: voisin.q, r: voisin.r, profil: { INI: 2 }, tour: { ...tourVide(), charge: true, engage: true, cibleCharge: 'p1' } });
  const ordre = (pieux) => {
    const base = combatDEssai([p, e], { phase: 'tir' });
    const s = { ...base, mission: { ...base.mission, pieux } };
    return appliquer(s, { type: 'pret', joueur: 'j1' }).evenements.find((k) => k.type === 'ordre');
  };
  assert.deepEqual(ordre(false).ids, ['e1', 'p1'], 'sans pieux, le chargeur frappe d\'abord');
  assert.deepEqual(ordre(true).ids, ['p1', 'e1'], 'avec les pieux, l\'Initiative décide');
  assert.ok(trouver(combatDEssai([p, e]), 'e1'));
});

test('un client malhonnête : ni triche, ni panne chez l\'hôte, ni action réservée', () => {
  // Une partie arrivée au partage, à deux joueurs, avec des écus à voler.
  let etat = creerPartie(donnees, { graine: 'garde', champions: 2, suivants: 1 });
  etat = appliquer(etat, { type: 'sieges', attribution: { 1: 'j1', 2: 'j2' }, joueurs: [] }).etat;
  etat = appliquer(jouerJusquALaFin(etat).etat, { type: 'apres-mission' }, donnees).etat;
  while (etat.apres.etape !== 'partage') etat = appliquer(etat, actionParDefaut(etat), donnees).etat;
  etat.apres.partage = { 1: 20, 2: 5 };
  const agir = (action, joueur = 'j2') => {
    const propre = actionDuClient(etat, action, joueur);
    return propre && appliquer(etat, propre, donnees);
  };
  for (const type of ['console', 'sieges', 'lancer', 'choisir-mission', 'avancer', 'constructor']) assert.equal(agir({ type, commande: 'ecus' }), null, type);
  for (const mauvais of [{}, [1], Infinity, 'x'.repeat(500)]) assert.equal(agir({ type: 'partager', de: 2, vers: 1, ecus: mauvais }), null);
  assert.equal(agir({ type: 'partager', de: 2, vers: 1, ecus: 1, joueur: 'j1', absents: ['j1'] }).etat.apres.partage[1], 21);
  // Fausse monnaie, part d'un autre, affaires d'un suivant sans maître : refusés.
  for (const de of ['constructor', '__proto__', 'toString', 1]) assert.equal(agir({ type: 'partager', de, vers: 2, ecus: 5 }).evenements[0].type, 'refus', String(de));
  const marche = structuredClone(etat);
  marche.apres.etape = 'marche';
  const seul = { ...structuredClone(marche.campagne.personnages[0]), id: 'sans-maitre', siege: null, joueur: null, champion: null };
  marche.campagne.personnages.push(seul);
  assert.equal(appliquer(marche, { type: 'vendre', perso: seul.id, objet: seul.equipement[0], joueur: 'j2' }, donnees).evenements[0].type, 'refus');
});

test('la garde du salon : porte fermée, exclusion, faux nom, avalanche de messages, morceaux piégés', async () => {
  const { reseau, horloge, hote, clients, code } = await salonAQuatre('garde-salon');
  const venir = async (pseudo, jeton = null) => {
    const c = new SessionClient({ transport: reseau, code, pseudo, jeton, version, horloge });
    await Promise.allSettled([c.connecter(), reseau.calme()]);
    return c;
  };
  // Personne ne prend le nom d'un autre ; porte fermée, un inconnu reste dehors, un ancien revient.
  const faux = await venir('ana');
  assert.equal(hote.infosSalon().joueurs.find((j) => j.id === faux.joueur).nom, 'ana 2');
  hote.fermerLaPorte();
  assert.equal((await venir('Inconnu')).statut, 'refuse');
  assert.equal((await venir('Bea', clients[0].jeton)).joueur, clients[0].joueur);
  // Exclu : ses sièges se libèrent, son jeton ne vaut plus rien.
  const exclu = clients[1];
  hote.fermerLaPorte(false);
  hote.exclure(exclu.joueur);
  await reseau.calme();
  assert.equal(exclu.statut, 'refuse');
  assert.ok(hote.porteFermee && hote.siegesLibres().includes(3));
  assert.equal((await venir('Cid', exclu.jeton)).statut, 'refuse');
  // Une avalanche : l'hôte en laisse passer une part, puis coupe ; les autres jouent toujours.
  const avant = hote.rev;
  for (let i = 0; i < 600; i++) clients[2].connexion?.envoyer({ t: 'action', v: 1, n: i, action: { type: 'pret', pret: i % 2 === 0 } });
  await reseau.calme();
  assert.ok(hote.rev - avant <= 80, `${hote.rev - avant} actions acceptées`);
  assert.equal(hote.estPresent(clients[2].joueur), false);
  // Des morceaux hors cadre ou sans fin ne remplissent pas la mémoire.
  const r = new Recolleur();
  for (const m of [{ id: 1, i: -1, n: 2, d: 'x' }, { id: 1, i: 5, n: 2, d: 'x' }, { id: 1, i: 0, n: 2, d: 'x'.repeat(TAILLE_MORCEAU + 1) }, { id: {}, i: 0, n: 2, d: 'x' }]) r.recevoir(JSON.stringify({ t: 'morceau', ...m }));
  assert.equal(r.enCours.size, 0);
  for (let id = 0; id < 500; id++) r.recevoir(JSON.stringify({ t: 'morceau', id, i: 0, n: 2, d: 'x' }));
  assert.ok(r.enCours.size <= 4);
});

test('une sauvegarde piégée est nettoyée, une sauvegarde abîmée est refusée', () => {
  const etat = creerPartie(donnees, { graine: 'piege', champions: 2, suivants: 1 });
  assert.deepEqual(lireFichier(exporter(etat), donnees), etat, 'une vraie partie ne change pas');
  const piege = structuredClone(etat);
  piege.campagne.personnages[0].metier = '<img src=x onerror="alert(1)">';
  Object.values(piege.regles.capacites)[0].nom = '"><script>alert(1)</script>';
  assert.ok(!/[<>]/.test(exporter(lireFichier(exporter(piege), donnees))));
  for (const casser of [(e) => { e.campagne.personnages = 'x'; }, (e) => { e.campagne.bourses[1] = 'beaucoup'; }, (e) => { e.combattants = [null]; }]) {
    const abime = structuredClone(etat);
    casser(abime);
    assert.throws(() => lireFichier(exporter(abime), donnees), /sauvegarde|campagne/);
  }
});
