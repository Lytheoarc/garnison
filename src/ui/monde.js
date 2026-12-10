// Écran de la carte du monde (étape 11) : la carte en hexagones (terrains, lieux, la ville au
// centre), les missions proposées, le choix de la route, puis le trajet case par case avec ses
// rencontres. Graphismes de travail. L'écran lit l'état et envoie des actions ; les règles viennent
// du moteur (src/core/monde.js).

import { carteDuMonde } from '../core/monde.js';
import { partants } from '../core/campagne.js';
import { centre, coins } from '../core/hex.js';
import { htmlObjet, nomObjet } from './objets.js';
import { info, infos, ICONE } from './forme.js';
import { htmlComposition } from './ville.js';
import { aCode } from '../core/ville.js';
import { lieuxFermes } from '../core/nations.js';

const echapper = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const action = (a) => `data-action="${echapper(JSON.stringify(a))}"`;
const RESSOURCES = { B: 'Bois', P: 'Pierre', F: 'Fer', V: 'Vivres', R: 'Reliques' };
const TEINTES = { plaine: '#3d4a2c', foret: '#25402a', colline: '#51472f', marais: '#2c403e', montagne: '#4b4b52', lande: '#4a3d3b' };
const ICONES = { duel: '🤺', vide: '·', exploration: '🔍', decouverte: '🌿', objet: '🎒', evenement: '❗', combat: '⚔️', arrivee: '🏁', depart: '' };
const TAILLE = 9;
const LARGEUR_VUE = 480; // largeur affichée de la carte, à peu près, en pixels

/** La carte en SVG, cadrée sur ce qui compte : la ville et les missions proposées, ou les routes du trajet. */
function plan(etat, donnees) {
  const monde = carteDuMonde(donnees);
  const c = etat.campagne;
  const v = c.voyage;
  const px = (h) => centre(h.q, h.r, TAILLE);
  const offres = new Map((v ? [] : c.offres ?? []).map((o, i) => [o.lieuId, i + 1]));
  const utiles = [monde.ville, ...(v ? v.routes.flatMap((r) => r.cases) : monde.lieux.filter((l) => offres.has(l.id)))].map(px);
  const borne = (valeurs, mini) => {
    let [a, b] = [Math.min(...valeurs) - 4 * TAILLE, Math.max(...valeurs) + 4 * TAILLE];
    if (b - a < mini) [a, b] = [(a + b - mini) / 2, (a + b + mini) / 2];
    return [a, b];
  };
  const [x0, x1] = borne(utiles.map((p) => p.x), 26 * TAILLE);
  const [y0, y1] = borne(utiles.map((p) => p.y), 18 * TAILLE);
  // u : une unité d'écran (à peu près un pixel), pour garder textes et traits lisibles quel que soit le cadre.
  const u = (x1 - x0) / LARGEUR_VUE;
  const dedans = (p) => p.x > x0 - 2 * TAILLE && p.x < x1 + 2 * TAILLE && p.y > y0 - 2 * TAILLE && p.y < y1 + 2 * TAILLE;
  const terrains = donnees.monde.carte.terrains;
  const hexes = [...monde.cases.values()].map((h) => [h, px(h)]).filter(([, p]) => dedans(p)).map(([h, { x, y }]) =>
    `<polygon points="${coins(x, y, TAILLE).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}" fill="${TEINTES[h.terrain] ?? '#333'}"><title>${echapper(terrains[h.terrain] ?? h.terrain)}</title></polygon>`).join('');
  const texte = (x, y, classe, taille, contenu) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="${classe}" style="font-size:${(taille * u).toFixed(2)}px;stroke-width:${(3 * u).toFixed(2)}px">${contenu}</text>`;
  const routes = (v?.routes ?? []).map((route, i) => {
    const choisie = v.route === i;
    const points = route.cases.map((k) => { const p = px(k); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' ');
    const marques = choisie ? route.cases.filter((k) => k.faite && k.genre !== 'depart').map((k) => { const p = px(k); return texte(p.x, p.y + 4 * u, 'marque-case', 12, ICONES[k.genre] ?? ''); }).join('') : '';
    const milieu = px(route.cases[Math.floor(route.cases.length / 2)]);
    const numero = v.route == null ? texte(milieu.x, milieu.y + 4 * u, 'numero-route', 13, i + 1) : '';
    return `<polyline points="${points}" class="route ${choisie ? 'choisie' : v.route == null ? 'possible' : 'ecartee'}" style="stroke-width:${(2.5 * u).toFixed(2)}px"/>${marques}${numero}`;
  }).join('');
  const lieux = monde.lieux.filter((l) => dedans(px(l))).map((l) => {
    const p = px(l);
    const n = offres.get(l.id);
    const but = v?.mission.lieuId === l.id;
    const r = (n || but ? 7 : 3.5) * u;
    return `<g class="lieu ${n ? 'offert' : ''} ${but ? 'but' : ''}"><title>${echapper(l.nom)}</title><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r.toFixed(2)}"/>${n ? texte(p.x, p.y + 3.5 * u, 'numero-offre', 10, n) : ''}${n || but ? texte(p.x + r + 3 * u, p.y + 4 * u, 'nom-lieu', 11, echapper(l.nom)) : ''}</g>`;
  }).join('');
  const vp = px(monde.ville);
  // Une mission de défense se joue sur place : son numéro s'affiche contre la ville.
  const ici = offres.get(monde.ville.id);
  const ville = `<rect x="${vp.x - 7 * u}" y="${vp.y - 7 * u}" width="${14 * u}" height="${14 * u}" class="ville-monde"/>${texte(vp.x + 10 * u, vp.y - 8 * u, 'nom-ville-monde', 12, echapper(monde.ville.nom))}${ici ? `<circle cx="${vp.x - 11 * u}" cy="${vp.y - 11 * u}" r="${7 * u}" class="offre-ville"/>${texte(vp.x - 11 * u, vp.y - 7.5 * u, 'numero-offre', 10, ici)}` : ''}`;
  const lui = v && v.route != null ? px(v.routes[v.route].cases[v.position]) : null;
  const groupe = lui ? `<circle cx="${lui.x}" cy="${lui.y}" r="${6 * u}" class="groupe" style="stroke-width:${1.5 * u}px"/>` : '';
  return `<svg class="plan-monde" viewBox="${x0.toFixed(1)} ${y0.toFixed(1)} ${(x1 - x0).toFixed(1)} ${(y1 - y0).toFixed(1)}" role="img" aria-label="Carte du monde">${hexes}${routes}${lieux}${ville}${groupe}</svg>`;
}

const texteRecompense = (o) => [`${o.recompense.ecus} écus`, ...Object.entries(o.recompense.ressources ?? {}).map(([k, n]) => `${n} ${RESSOURCES[k]}`)].join(', ');

/** Les effets d'une récompense d'objectif secondaire, en clair. */
function texteEffets(donnees, effets) {
  return (effets ?? []).map((e) => {
    if (e.ecus) return `${e.ecus} écus`;
    if (e.ressource) return Object.entries(e.ressource).map(([k, n]) => `${n} ${RESSOURCES[k]}`).join(', ');
    if (e.recrue) return `${e.recrue} recrue${e.recrue > 1 ? 's' : ''}`;
    if (e.objet) return nomObjet(donnees, e.objet);
    return '';
  }).filter(Boolean).join(', ');
}

/** La règle spéciale et l'objectif secondaire d'une mission, une ligne chacun. */
export function lignesSpeciales(mission, donnees) {
  const r = mission.regle;
  const o = mission.objectifSecondaire;
  return `${r ? `<p class="special">${info(r.icone ?? ICONE.regle, `<strong>${echapper(r.nom)}</strong> : ${echapper(r.texte)}`, 'Règle spéciale de la mission')}</p>` : ''}${o ? `<p class="special">${info(ICONE.objectif, `<strong>${echapper(o.nom)}</strong> : ${echapper(o.texte)} · ${echapper(texteEffets(donnees, o.recompense))}, +${donnees.monde.objectifsSecondaires.xp} XP chacun`, 'Objectif secondaire, facultatif')}</p>` : ''}`;
}

/** Relais des éclaireurs niveau 2 : la menace de la bande, en points, pour le groupe de référence. */
function ligneDetails(o, donnees) {
  const ref = o.ennemis.reference ?? donnees.monde.difficulte.reference;
  return infos(info(ICONE.ennemis, `menace ${o.ennemis.budget} points, pour ${ref.champions} champions et ${ref.suivants} suivants`, 'Relais des éclaireurs : la force de la bande ennemie. La mission 1 en compte environ ' + donnees.monde.difficulte.budgetDeBase + '.'));
}

function carteOffre(o, i, donnees, details = false) {
  const type = donnees.monde.types[o.typeId];
  return `<div class="offre-mission">
    <h4><span class="numero">${i + 1}</span> ${type?.icone ?? ''} ${echapper(o.nom.split(' · ')[0])}</h4>
    <p class="but">${echapper(o.objectif)}</p>
    ${infos(info(ICONE.lieu, `${echapper(o.lieu)} · ${echapper(donnees.monde.carte.terrains[o.terrain] ?? o.terrain)}`), info(ICONE.distance, o.distance ? `${o.distance} cases` : 'sans trajet'), info(ICONE.ennemis, `${echapper(donnees.bandes[o.ennemis.bande]?.nom ?? o.ennemis.bande)} · anneau ${o.anneau}`, 'Bande ennemie et anneau de difficulté (1 à 4)'))}
    ${infos(info(ICONE.recompense, echapper(texteRecompense(o)), 'Récompense de la mission, avec le butin'), info(ICONE.delai, `jusqu'à la mission ${o.expire}`, 'Dernière mission pour laquelle on peut la prendre'))}
    ${details ? ligneDetails(o, donnees) : ''}
    ${lignesSpeciales(o, donnees)}
    <button type="button" ${action({ type: 'choisir-mission', offre: o.id })}>Partir pour cette mission</button></div>`;
}

function panneauOffres(etat, donnees) {
  const c = etat.campagne;
  const details = aCode(donnees, c.ville, 'details');
  const cartes = (c.offres ?? []).map((o, i) => carteOffre(o, i, donnees, details)).join('');
  // Les routes qu'une nation hostile ferme, dites par le Relais des éclaireurs niveau 2.
  const fermes = details ? [...lieuxFermes(donnees, c)].map((id) => carteDuMonde(donnees).lieux.find((l) => l.id === id)?.nom ?? id) : [];
  const avis = details && fermes.length ? `<p class="discret">Routes fermées par une nation hostile : ${fermes.map(echapper).join(', ')}.</p>` : '';
  return `<section><h3>Missions proposées</h3>${cartes || '<p class="discret">Aucune mission pour l\'instant.</p>'}${avis}
    <p class="discret">Le trajet se fait case par case : explorations, découvertes, objets, rencontres et petits combats en route. Le retour se fait seul.</p></section>
    ${htmlComposition(etat, donnees)}`;
}

function panneauRoutes(etat) {
  const v = etat.campagne.voyage;
  const cotes = ['à gauche', 'à droite'];
  return `<section><h3>${echapper(v.mission.nom)} : deux routes possibles</h3>
    <div class="options">${v.routes.map((r, i) => `<button type="button" class="secondaire option" ${action({ type: 'choisir-route', route: i })}>Route ${i + 1}, ${cotes[i] ?? ''} · ${r.longueur} cases</button>`).join('')}</div>
    <p class="discret">Ce que cachent les cases se découvre en avançant.</p></section>`;
}

function panneauTrajet(etat, donnees) {
  const c = etat.campagne;
  const v = c.voyage;
  const route = v.routes[v.route];
  const passees = route.cases.slice(1, v.position + 1).map((k, i) => `<li><span class="icone-case">${ICONES[k.genre] ?? ''}</span> Case ${i + 1} · ${echapper(donnees.monde.carte.terrains[k.terrain] ?? k.terrain)} : ${echapper(k.texte ?? '')}</li>`).join('');
  let geste;
  if (v.situation) {
    geste = `<div class="choix-a-faire"><p><strong>${echapper(v.situation.texte)}</strong></p><div class="options">${v.situation.choix.map((k) => `<button type="button" class="secondaire option" ${k.raison ? 'disabled' : action({ type: 'repondre', option: k.i })} title="${echapper(k.raison ?? '')}">${echapper(k.texte)}${k.test ? ` <span class="discret">(test de ${k.test})</span>` : ''}${k.raison ? ` <span class="detail">${echapper(k.raison)}</span>` : ''}</button>`).join('')}</div></div>`;
  } else if (v.duel) {
    const cfg = donnees.monde.duel;
    geste = `<div class="choix-a-faire"><p><strong>🤺 Duel</strong></p>${infos(info('⚔️', 'Qui affronte seul le meneur de la bande ?'), info('🏆', `gagné : ${cfg.ecus} écus et ${cfg.xp} XP`), info('💀', 'perdu : il ne combat plus de ce trajet'))}
      <div class="options">${partants(c).map((p) => `<button type="button" class="secondaire option" ${action({ type: 'duel', perso: p.id })}>${echapper(p.nom)} <span class="discret">${echapper(p.metier)} · MÊL ${p.profil.MEL} · FOR ${p.profil.FOR} · PV ${p.profil.PV}</span></button>`).join('')}
      <button type="button" class="secondaire option" ${action({ type: 'refuser-duel' })}>Refuser <span class="discret">(menace de l'arrivée +${Math.round((cfg.refus - 1) * 100)} %)</span></button></div></div>`;
  } else if (v.combatEnAttente) geste = `<button type="button" ${action({ type: 'combattre' })}>Combattre</button>`;
  else if (v.position >= route.longueur && v.pret) geste = `<button type="button" ${action({ type: 'combattre' })}>Livrer le combat de la mission</button>`;
  else geste = `<button type="button" ${action({ type: 'avancer' })}>Avancer d'une case</button>`;
  const blesses = v.tombes.map((id) => c.personnages.find((p) => p.id === id)?.nom).filter(Boolean);
  const trouve = [v.butin ? `${v.butin} écus` : '', ...v.objets.map((id) => htmlObjet(donnees, id))].filter(Boolean).join(', ');
  return `<section><h3>${echapper(v.mission.nom)}</h3>
    ${infos(info(ICONE.distance, `case ${v.position} sur ${route.longueur}`), info(ICONE.groupe, `${c.personnages.filter((p) => p.etat === 'actif' && (p.role !== 'suivant' || p.champion) && !v.tombes.includes(p.id)).length} en état de combattre`))}
    ${lignesSpeciales(v.mission, donnees)}
    ${passees ? `<ol class="trajet">${passees}</ol>` : `<p class="discret">${route.longueur ? `Le groupe quitte ${echapper(carteDuMonde(donnees).ville.nom)}.` : `Le groupe se poste aux abords de ${echapper(carteDuMonde(donnees).ville.nom)} : pas de trajet.`}</p>`}
    ${geste}
    ${blesses.length ? `<p class="detail">${info(ICONE.blesse, `Blessés en route, hors du combat jusqu'au retour : ${blesses.map(echapper).join(', ')}`)}</p>` : ''}
    ${trouve ? `<p class="discret">${info(ICONE.trouve, `Trouvé en route, à partager au retour : ${trouve}`)}</p>` : ''}</section>`;
}

/** L'écran entier de la carte du monde. */
export function htmlMonde(etat, donnees) {
  const v = etat.campagne.voyage;
  const panneau = !v ? panneauOffres(etat, donnees) : v.route == null ? panneauRoutes(etat) : panneauTrajet(etat, donnees);
  return `<header class="apres-tete"><h2>Carte du monde</h2><p class="etapes">mission ${etat.campagne.numero + (v ? 0 : 1)}</p></header>
    <div class="monde">${plan(etat, donnees)}<div class="panneau-monde">${panneau}</div></div>`;
}
