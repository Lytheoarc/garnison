// Robot de déblocage : il joue des campagnes en ne touchant que ce que l'interface montre.
// Il lit le HTML de la carte du monde et de l'après-mission, clique au hasard sur un bouton actif,
// et signale trois choses : un écran sans bouton, un écran dont on ne sort plus, un bouton actif que
// le moteur refuse. Les combats se jouent seuls, se gagnent d'office ou finissent en hécatombe, pour
// passer par les situations les plus dures (groupe décimé, champions morts, plus un écu).
//
// Lancer : node tools/robot.mjs [campagnes] [missions] [graine]

import { readFile } from 'node:fs/promises';
import { chargerDonnees } from '../src/core/donnees.js';
import { creerPartie, appliquer } from '../src/core/etat.js';
import { jouerJusquALaFin } from '../src/core/autojeu.js';
import { personneDebout } from '../src/core/monde.js';
import { Tirage, graine as graineDe } from '../src/core/des.js';
import { htmlApres } from '../src/ui/apres-mission.js';
import { htmlMonde } from '../src/ui/monde.js';
import { brancherDes } from '../src/ui/des-apres.js';

const [CAMPAGNES = 20, MISSIONS = 10, GRAINE = 'robot'] = process.argv.slice(2);
/** Clics sans que l'écran change d'étape avant de parler de blocage. */
const PATIENCE = 400;
/** Les boutons qui font avancer la partie : le robot y revient souvent. */
const AVANCER = new Set(['fonder', 'terminer', 'etape-suivante', 'mission-suivante', 'choisir-mission', 'choisir-route', 'avancer', 'combattre', 'repondre', 'duel', 'refuser-duel', 'secours', 'demi-tour']);

const donnees = await chargerDonnees((f) => readFile(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const QUARTIERS = [...new Set(donnees.batiments.map((b) => b.quartier))];
const decoder = (t) => t.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

// « Tout lancer » passe par le vrai code des dés : on lui donne un faux écran.
let clicDes;
brancherDes({ addEventListener: (_, f) => { clicDes = f; }, querySelector: () => null }, () => {});
const toutLancer = (cles) => clicDes({ detail: 1, target: { closest: (s) => (s === '[data-tout-lancer]' ? { dataset: { toutLancer: cles } } : null) } });

/** Les valeurs d'une liste déroulante, par son identifiant. */
function valeurs(html, id) {
  const liste = html.match(new RegExp(`<select[^>]*id="${id}"[^>]*>(.*?)</select>`, 's'))?.[1] ?? '';
  return [...liste.matchAll(/<option([^>]*)value="([^"]*)"/g)].filter((m) => !m[1].includes('disabled')).map((m) => decoder(m[2]));
}

/** Tout ce qu'un joueur peut cliquer sur cet écran. */
function gestes(html, t) {
  const liste = [];
  for (const [, attributs] of html.matchAll(/<button([^>]*)>/g)) {
    if (/\sdisabled(\s|$|=)/.test(attributs)) continue;
    const lire = (nom) => attributs.match(new RegExp(`${nom}="([^"]*)"`))?.[1];
    if (lire('data-tout-lancer')) liste.push({ des: decoder(lire('data-tout-lancer')) });
    const a = lire('data-action');
    if (a) {
      const action = JSON.parse(decoder(a));
      for (const [avec, cle] of [['data-avec', 'data-cle'], ['data-avec2', 'data-cle2']]) {
        if (!lire(avec)) continue;
        const choix = valeurs(html, lire(avec));
        if (choix.length) action[lire(cle)] = t.choisir(choix);
      }
      liste.push({ action });
    }
    const achat = lire('data-achat');
    if (achat) {
      const pour = html.match(/<select[^>]*data-pour="marche"[^>]*>(.*?)<\/select>/s)?.[1] ?? '';
      const persos = [...pour.matchAll(/value="([^"]*)"/g)].map((m) => m[1]);
      if (persos.length) liste.push({ action: { ...JSON.parse(decoder(achat)), perso: t.choisir(persos) } });
    }
  }
  return liste;
}

/** Les étapes d'un écran : tant que cette signature ne bouge pas, la partie n'avance pas. */
function etape(etat) {
  const v = etat.campagne.voyage;
  if (etat.mode === 'carte') return `carte ${etat.campagne.numero} ${v ? `${v.route} ${v.position} ${Boolean(v.situation)} ${Boolean(v.combatEnAttente)}` : 'offres'}`;
  return `${etat.mode} ${etat.apres?.numero} ${etat.apres?.etape} ${JSON.stringify(etat.apres?.termines)} ${etat.apres?.choix.filter((k) => k.resolu == null).length}`;
}

/** Un combat : joué pour de vrai, gagné d'office, ou terminé en hécatombe. */
function combat(etat, t) {
  const tirage = t.de(10);
  if (tirage <= 3) return jouerJusquALaFin(etat).etat;
  if (tirage <= 6) return appliquer(etat, { type: 'console', commande: 'victoire' }).etat;
  const s = structuredClone(etat);
  for (const u of s.combattants) if (u.camp === 'joueurs' && (tirage === 10 || t.de(2) === 1)) u.etat = 'hors-de-combat';
  return appliquer(s, { type: 'console', commande: tirage === 7 ? 'victoire' : 'repli' }).etat;
}

const constats = new Map();
const noter = (genre, texte, ou) => {
  const cle = `${genre} · ${texte}`;
  const k = constats.get(cle) ?? { n: 0, ou };
  k.n += 1;
  constats.set(cle, k);
};

function campagne(graine) {
  const t = new Tirage(graineDe(graine));
  let etat = creerPartie(donnees, { graine, champions: t.de(4), suivants: t.de(3) - 1 });
  let signature = null;
  let patience = 0;
  for (let garde = 0; garde < 60000 && etat.campagne.numero <= Number(MISSIONS); garde++) {
    const ou = `${graine}, mission ${etat.campagne.numero}`;
    if ((etat.mode ?? 'combat') === 'combat') {
      let fini;
      try {
        fini = combat(etat, t);
      } catch (e) {
        return noter('combat cassé', e.message, ou);
      }
      if (!fini.issue) return noter('combat sans fin', `${fini.mission.nom}, ${fini.phase}`, ou);
      const enRoute = fini.mission.duel || (fini.mission.petit && fini.issue.victoire && personneDebout(fini));
      const r = appliquer(fini, { type: enRoute ? 'reprendre-trajet' : 'apres-mission' }, donnees);
      if (r.evenements[0]?.type === 'refus') return noter('fin de combat refusée', r.evenements[0].raison, ou);
      etat = r.etat;
      signature = null;
      continue;
    }
    const ici = etape(etat);
    patience = ici === signature ? patience + 1 : 0;
    signature = ici;
    const siege = etat.apres?.sieges?.length ? t.choisir(etat.apres.sieges) : null;
    const quartier = t.choisir([...QUARTIERS, 'Garnison', null]);
    let html;
    try {
      html = etat.mode === 'carte' ? htmlMonde(etat, donnees) : htmlApres(etat, donnees, { onglet: siege, quartier });
    } catch (e) {
      return noter('écran cassé', `${ici.split(' ').slice(0, 3).join(' ')} : ${e.message}`, ou);
    }
    const tous = gestes(html, t);
    let utiles = tous.filter((g) => g.des || AVANCER.has(g.action.type) || g.action.type === 'resoudre');
    // Le demi-tour est toujours là : il ne sert souvent que s'il est seul.
    if (utiles.length > 1 && t.de(12) > 1) utiles = utiles.filter((g) => g.action?.type !== 'demi-tour');
    if (!utiles.length && patience > 40) return noter('écran sans issue', ici, ou);
    if (patience > PATIENCE) return noter('on tourne en rond', `${ici} : ${[...new Set(utiles.map((g) => g.action?.type ?? 'dés'))].join(', ')}`, ou);
    const liste = utiles.length && (t.de(10) > 4 || patience > 60) ? utiles : tous;
    if (!liste.length) continue;
    const geste = t.choisir(liste);
    if (geste.des) { toutLancer(geste.des); continue; }
    let r;
    try {
      r = appliquer(etat, { ...geste.action, joueur: 'j1' }, donnees);
    } catch (e) {
      noter('moteur cassé', `${geste.action.type} : ${e.message} ${e.stack.split('\n')[1].trim().split('/').at(-1)}`, ou);
      continue;
    }
    if (r.evenements[0]?.type === 'refus') noter('bouton actif refusé', `${geste.action.type} : ${r.evenements[0].raison.replace(/\d+/g, 'n').replace(/^[A-ZÉ][\wéèêëïîôç' -]+ (a|est|n)/, 'X $1')}`, ou);
    etat = r.etat;
  }
  return null;
}

for (let i = 0; i < Number(CAMPAGNES); i++) campagne(`${GRAINE}-${i}`);
console.log(`${CAMPAGNES} campagnes de ${MISSIONS} missions`);
for (const [cle, k] of [...constats].sort((a, b) => b[1].n - a[1].n)) console.log(`${k.n} × ${cle}   (${k.ou})`);
if (!constats.size) console.log('Aucun blocage.');
process.exitCode = constats.size ? 1 : 0;
