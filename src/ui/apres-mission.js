// Écran d'après-mission : un onglet par joueur (blessures graves, expérience et piste, choix,
// marché pour ses personnages), le récap pour tout le monde, le partage des ressources, puis la
// mission suivante. L'écran lit l'état et envoie des actions ; aucune règle ici. Les boutons portent leur
// action en JSON (data-action) ; app.js les écoute une seule fois sur le conteneur.
// Les jets déjà tirés par le moteur se montrent comme des dés à lancer, un à un (des-apres.js) :
// ce qui dépend d'un jet (résultat, choix) ne s'affiche qu'une fois ce jet lancé.

import { joueursDuGroupe, couleurSiege } from '../render/couleurs.js';
import { nomDuSiege } from '../core/sieges.js';
import { siegeDe } from '../core/outils-apres.js';
import { htmlPiste, textePiste } from './piste.js';
import { htmlVille } from './ville.js';
import { htmlFondation } from './fondation.js';
import { sectionInventaire } from './inventaire.js';
import { action, echapper, info, ICONE } from './forme.js';
import { htmlObjet, caseObjet, nomObjet, CHIFFRES_DE_CRAN } from './objets.js';
import { cranSuivant } from '../core/ameliorations.js';
import { verrouDeForge } from '../core/marche.js';
import { creerFile, htmlJet, htmlToutLancer, classeResultat, ouvrirMissionDesDes, signatureApres, retenirRendu } from './des-apres.js';
import { htmlSecours } from './secours.js';
import { partants } from '../core/campagne.js';
import { NOMS_RESSOURCES, catalogue, verrouMarchandise, siegesSansChampion, prixEnVille, familiersEnVente } from '../core/ville.js';

const ETAPES = [['fondation', 'Fondation'], ['joueurs', 'Onglets des joueurs'], ['recap', 'Récap'], ['partage', 'Partage des ressources'], ['marche', 'Marché'], ['ville', 'Ville']];

function nomPerso(etat, id) {
  const p = etat.campagne.personnages.find((k) => k.id === id) ?? etat.campagne.cimetiere.find((k) => k.id === id);
  if (!p) return echapper(id);
  return `<b class="nom-perso" style="--joueur-couleur: ${couleurSiege(p.siege)}">${echapper(p.nom)}</b>`;
}

/** Le nom nu d'un personnage, pour les libellés lus par un lecteur d'écran. */
const nomSimple = (etat, id) => (etat.campagne.personnages.find((k) => k.id === id) ?? etat.campagne.cimetiere.find((k) => k.id === id))?.nom ?? id;

/** Ce qui ne se dévoile qu'après le jet en cours. */
const suiteCachee = (n) => (n ? `<p class="discret jet-suite">Encore ${n} à dévoiler, après le jet en cours.</p>` : '');

/** Un bouton qui ne valide rien : il mène à ce qui reste à faire sur l'écran (app.js, data-voir). */
const boutonVoir = (selecteur, texte) => `<button type="button" class="a-voir" data-voir="${echapper(selecteur)}" title="Montrer où">${texte}</button>`;
/** Le bouton d'en-tête tant qu'il reste des dés à lancer. */
const boutonJets = (n) => boutonVoir('button.jet-des:not(:disabled)', `Encore ${n} jet${n > 1 ? 's' : ''} à lancer`);

/** Le siège d'un personnage, vivant ou mort pendant la mission. */
/** Filtre : tout le groupe (siege null) ou un seul joueur. */
const duSiege = (etat, siege) => (id) => siege == null || siegeDe(etat, id) === Number(siege);

const prixObjet = (donnees, id) => donnees.armes.find((a) => a.id === id)?.prix ?? donnees.armures.find((a) => a.id === id)?.prix ?? (donnees.objets ?? []).find((o) => o.id === id)?.prix ?? 0;

/** Les choix d'un type ou d'un personnage, faits ou à faire. */
function blocChoix(etat, choix) {
  if (!choix.length) return '';
  return choix.map((c) => {
    if (c.resolu != null) {
      const o = c.options.find((k) => String(k.valeur) === String(c.resolu));
      return `<div class="choix-fait">✔ ${echapper(c.titre)} : <strong>${echapper(o?.libelle ?? c.resolu)}</strong>${c.notes?.length ? ` <span class="discret">(${echapper(c.notes.join(' ; '))})</span>` : ''}</div>`;
    }
    const boutons = c.options.map((o) => `<button type="button" class="secondaire option${o.acteur ? ' option-role' : ''}" ${action({ type: 'resoudre', choix: c.id, option: o.valeur })}>${echapper(o.libelle)}</button>`).join('');
    return `<div class="choix-a-faire"><p><strong>${echapper(c.titre)}</strong></p><div class="options">${boutons}</div></div>`;
  }).join('');
}

/**
 * Les blessures graves. Avec une `file` (onglet d'un joueur), chaque D66 est un jet à lancer et les
 * blessés se dévoilent un à un ; sans file (récap), tout est montré.
 */
function sectionBlessures(etat, donnees, siege = null, balise = 'h3', file = null) {
  const a = etat.apres;
  const garde = duSiege(etat, siege);
  const lignes = [];
  const vus = new Set();
  let cachees = 0;
  a.blessures.forEach((b, i) => {
    if (!garde(b.perso)) return;
    const cle = `blessure:${i}`;
    const etatJet = file ? file.jet(cle) : 'revele';
    if (etatJet === 'attente') {
      cachees += 1;
      return;
    }
    const jet = htmlJet({ cle, etat: etatJet, faces: [Math.floor(b.d66 / 10), b.d66 % 10], total: b.d66, type: 'D66', pour: `blessure grave de ${nomSimple(etat, b.perso)}` });
    if (etatJet !== 'revele') {
      lignes.push(`<li class="ligne-jet">${nomPerso(etat, b.perso)} : ${jet}</li>`);
      return;
    }
    vus.add(b.perso);
    lignes.push(`<li class="ligne-jet">${nomPerso(etat, b.perso)} : ${jet} <span class="${classeResultat(cle)}"><strong>${echapper(b.nom)}</strong> <span class="discret">(${echapper(b.texte)})</span>${b.notes.length ? `<br><span class="detail">${echapper(b.notes.join(' ; '))}</span>` : ''}${b.issue === 'mort' ? ' <span class="mort">mort</span>' : b.issue === 'captif' ? ' <span class="captif">captif</span>' : ''}</span></li>`);
  });
  if (siege == null) {
    for (const f of a.familiers) lignes.push(`<li>${echapper(f)}</li>`);
    for (const m of a.moments) lignes.push(`<li>${echapper(m)}</li>`);
  }
  // La rançon d'un captif de cette mission attend que sa blessure soit dévoilée.
  const blesses = new Set(a.blessures.map((b) => b.perso));
  const rancons = a.choix.filter((c) => c.type === 'rancon' && garde(c.perso) && (!file || !blesses.has(c.perso) || vus.has(c.perso)));
  return `<section><${balise}>Blessures graves</${balise}>${lignes.length ? `<ul>${lignes.join('')}</ul>` : cachees ? '' : '<p class="discret">Personne n\'a été mis hors de combat.</p>'}${suiteCachee(cachees)}${blocChoix(etat, rancons)}</section>`;
}

/** Le D6 qui suit certains jets de progression : le moteur l'écrit en tête du texte du résultat. */
const D6_DE_PROGRESSION = /^D6 : ([1-6])(?: ; )?/;

/** Un palier de la piste : son jet de 2D6, le D6 qui le suit parfois, puis ce qu'il donne. */
function lignePalier(etat, r, file) {
  const titre = `Palier ${r.numero} (${r.xp} XP)`;
  if (!r.de) return !file || file.ouverte ? `<li>${titre} : ${echapper(r.texte)}</li>` : '';
  const pour = `progression de ${nomSimple(etat, r.perso)}, palier ${r.numero}`;
  const cle = `progression:${r.perso}:${r.numero}`;
  const etatJet = file ? file.jet(cle) : 'revele';
  const second = D6_DE_PROGRESSION.exec(r.texte ?? '');
  const cle2 = `${cle}:d6`;
  const etat2 = second ? (file ? file.jet(cle2) : 'revele') : null;
  if (etatJet === 'attente') return '';
  const jet = htmlJet({ cle, etat: etatJet, faces: r.de, type: '2D6', pour });
  if (etatJet !== 'revele') return `<li class="ligne-jet">${titre} · ${jet}</li>`;
  if (!second) return `<li class="ligne-jet">${titre} · ${jet} <span class="${classeResultat(cle)}">: ${echapper(r.texte)}</span></li>`;
  const jet2 = htmlJet({ cle: cle2, etat: etat2, faces: [Number(second[1])], type: 'D6', pour });
  const reste = r.texte.slice(second[0].length);
  return `<li class="ligne-jet">${titre} · ${jet} <span class="${classeResultat(cle)}">puis</span> ${jet2}${etat2 === 'revele' ? ` <span class="${classeResultat(cle2)}">: ${echapper(reste)}</span>` : ''}</li>`;
}

function sectionExperience(etat, donnees, siege = null, balise = 'h3', file = null) {
  const a = etat.apres;
  const garde = duSiege(etat, siege);
  const lignes = [];
  let cachees = 0;
  for (const e of a.experience.filter((k) => garde(k.perso))) {
    // Un personnage ne se dévoile qu'une fois tous les jets précédents lancés.
    const visible = !file || file.ouverte;
    const p = etat.campagne.personnages.find((k) => k.id === e.perso);
    const progressions = a.progressions.filter((r) => r.perso === e.perso).map((r) => (r.case === 'capacite'
      ? (!file || file.ouverte ? `<li><span class="marque-capacite">Case de capacité ${r.numero}</span> (${r.xp} XP) : ${echapper(r.texte)}</li>` : '')
      : lignePalier(etat, r, file))).join('');
    // Traits et choix du personnage : après ses jets.
    const finis = !file || file.ouverte;
    if (!visible) {
      cachees += 1;
      continue;
    }
    const choix = finis ? a.choix.filter((c) => c.perso === e.perso && c.type !== 'rancon') : [];
    const traits = finis ? a.traitsGagnes.filter((t) => t.perso === e.perso).map((t) => `<li>Trait ${echapper(donnees.traits.find((k) => k.id === t.trait)?.nom)} (${echapper(t.raison)})${t.remplace ? `, à la place de ${echapper(donnees.traits.find((k) => k.id === t.remplace)?.nom)}` : ''}</li>`).join('') : '';
    lignes.push(`<div class="perso-xp">
      <p>${nomPerso(etat, e.perso)} <span class="discret">${echapper(p?.metier ?? '')}</span> · XP ${e.avant} → <strong>${e.apres}</strong> <span class="discret">(${e.gains.map((g) => `${echapper(g.raison)} +${g.xp}`).join(', ')})</span></p>
      ${p ? htmlPiste(donnees, p, e.apres, e.avant) : ''}
      ${progressions || traits ? `<ul>${progressions}${traits}</ul>` : ''}
      ${blocChoix(etat, choix)}
    </div>`);
  }
  return `<section><${balise}>Expérience et progression</${balise}>${lignes.join('') || (cachees ? '' : '<p class="discret">Personne ne revient.</p>')}${suiteCachee(cachees)}${balise === 'h3' ? `<p class="discret">Piste d'expérience : un jet de progression à chaque palier (bord épais). Suivants : ${textePiste(donnees, {})} Un champion a en plus ses cases de capacité (dorées) : ${textePiste(donnees, { capacites: [] }, 9)}</p>` : ''}</section>`;
}

/** Le fait marquant d'un joueur : un moment vécu par un des siens, et un dé pour savoir s'il en tire quelque chose. */
function sectionFait(etat, siege, balise = 'h3', file = null) {
  const f = (etat.apres.faits ?? []).find((k) => k.siege === Number(siege));
  if (!f) return '';
  const cle = `fait:${f.siege}`;
  const etatJet = file ? file.jet(cle) : 'revele';
  if (etatJet === 'attente') return '';
  const jet = htmlJet({ cle, etat: etatJet, faces: [f.de], type: 'D6', pour: 'fait marquant' });
  const suite = f.reussi ? `<strong>${echapper(f.notes.join(' ; ') || 'un bon souvenir')}</strong>` : 'il n\'en reste qu\'une histoire à raconter.';
  return `<section class="fait-marquant"><${balise}>Fait marquant</${balise}><p>${echapper(f.texte)}</p>
    <p class="ligne-jet">${jet} ${etatJet === 'revele' ? `<span class="${classeResultat(cle)}">: ${suite}</span>` : `<span class="discret">à partir de ${f.sur}, ce moment rapporte quelque chose</span>`}</p></section>`;
}

function sectionExploration(etat, donnees, file) {
  const a = etat.apres;
  const ex = a.exploration;
  if (!ex || !ex.des.length) return '<section><h3>Exploration</h3><p class="discret">Personne n\'est resté debout pour fouiller les lieux.</p></section>';
  // Les lots tombent au hasard sur les ressources : le groupe ne choisit pas (décision du 7 décembre,
  // 20 h 07). Depuis le 11 décembre, le groupe lance lui-même les dés de la fouille : un dé par
  // personnage debout (et les dés en plus), leur somme donne les lots, une série le lieu découvert.
  const cle = 'exploration';
  const etatJet = file.jet(cle);
  if (etatJet === 'attente') return `<section><h3>Exploration</h3>${suiteCachee(1)}</section>`;
  const jet = htmlJet({ cle, etat: etatJet, faces: ex.des.map((e) => e.de), type: 'Fouille', pour: 'fouille des lieux' });
  if (etatJet !== 'revele') return `<section><h3>Exploration</h3><p class="ligne-jet">${jet}</p></section>`;
  const valeur = donnees.economie.exploration.valeurDuLot;
  const gains = Object.entries(ex.repartition ?? {}).filter(([, n]) => n).map(([k, n]) => `${n * valeur} ${NOMS_RESSOURCES[k]}`).join(', ');
  const lieu = ex.lieu ? `<p class="${classeResultat(cle)}">Le groupe découvre : <strong>${echapper(ex.lieu.nom)}</strong> <span class="discret">(${echapper(ex.lieu.texte)})</span>${ex.lieu.notes.length ? `<br><span class="detail">${echapper(ex.lieu.notes.join(' ; '))}</span>` : ''}</p>` : '';
  const choix = a.etape === 'partage' ? a.choix.filter((c) => !c.perso && (c.type === 'objet' || (c.type === 'effets' && c.origine === ex.lieu?.nom))) : [];
  return `<section><h3>Exploration</h3>
    <p class="ligne-jet">${jet} <span class="${classeResultat(cle)}">${gains ? `Vous avez gagné ${gains}, versés au stock de la ville.` : 'Rien de plus à rapporter.'}</span></p>
    ${lieu}${blocChoix(etat, choix)}</section>`;
}

function sectionRecompense(etat, file) {
  const r = etat.apres.recompense;
  const notes = etat.apres.notes.map((n) => `<p class="detail">${echapper(n)}</p>`).join('');
  const cle = 'recompense';
  const etatJet = file.jet(cle);
  if (etatJet === 'attente') return `<section><h3>Récompense ou revers</h3>${suiteCachee(1)}${notes}</section>`;
  const jet = htmlJet({ cle, etat: etatJet, faces: r.des, type: '2D6', pour: 'récompense ou revers' });
  if (etatJet !== 'revele') return `<section><h3>Récompense ou revers</h3><p class="ligne-jet">${jet}</p>${notes}</section>`;
  const choix = etat.apres.etape === 'partage' ? etat.apres.choix.filter((c) => !c.perso && c.type === 'effets' && c.origine === r.nom) : [];
  return `<section><h3>Récompense ou revers</h3><p class="ligne-jet">${jet} <span class="${classeResultat(cle)}">: <strong>${echapper(r.nom)}</strong> <span class="discret">(${echapper(r.texte)})</span>${r.notes.length ? `<br><span class="detail">${echapper(r.notes.join(' ; '))}</span>` : ''}</span></p>${blocChoix(etat, choix)}${notes}</section>`;
}

function sectionPartage(etat, donnees, moi) {
  const a = etat.apres;
  const noms = joueursDuGroupe(etat);
  const nomSiege = (n) => [...noms.values()].find((j) => j.numero === Number(n))?.nom ?? `Joueur ${n}`;
  const sieges = Object.keys(a.partage);
  const lignesButin = a.butin.lignes.map((l) => `<li>${echapper(l.texte)} : ${l.ecus} écus</li>`).join('');
  const parts = sieges.map((n) => {
    const autres = sieges.filter((o) => o !== n);
    // À plusieurs, chacun ne donne que de sa part.
    const aMoi = (o) => !moi || moi.includes(Number(o));
    const donneur = autres.filter((o) => a.partage[o] > 0 && aMoi(o)).sort((p, q) => a.partage[q] - a.partage[p])[0];
    const receveur = autres.sort((p, q) => a.partage[p] - a.partage[q])[0];
    const boutons = a.etape === 'partage' && autres.length ? `
      <button type="button" class="mini" ${a.partage[n] > 0 && receveur && aMoi(n) ? action({ type: 'partager', de: n, vers: receveur, ecus: 1 }) : 'disabled'} title="Donner un écu">−</button>
      <button type="button" class="mini" ${donneur ? action({ type: 'partager', de: donneur, vers: n, ecus: 1 }) : 'disabled'} title="Lui donner un écu d'une autre part">+</button>` : '';
    return `<li><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> ${echapper(nomSiege(n))} : <strong>${a.partage[n]}</strong> écus ${boutons}</li>`;
  }).join('');
  const vivants = etat.campagne.personnages.filter((p) => p.etat === 'actif' || p.etat === 'captif');
  const objets = a.objets.map((o) => {
    const choixPerso = vivants.filter((p) => o.genre !== 'familier' || !p.familier || o.attribue === p.id)
      .map((p) => `<option value="${echapper(p.id)}" ${o.attribue === p.id ? 'selected' : ''}>${echapper(p.nom)}</option>`).join('');
    return `<li>${htmlObjet(donnees, o.objet)} <span class="discret">(${echapper(o.origine)})</span>
      <select data-modele="${echapper(JSON.stringify({ type: 'attribuer', objet: o.id }))}" data-champ="perso"><option value="">à la réserve</option>${choixPerso}</select></li>`;
  }).join('');
  const ressources = (q) => Object.entries(q ?? {}).filter(([, n]) => n).map(([k, n]) => `<strong>${n}</strong> ${NOMS_RESSOURCES[k]}`).join(', ');
  const pourLaVille = [['Récompense de la mission', ressources(a.ressourcesMission)], ['Chargé pendant le combat', ressources(a.materiaux)]].filter(([, q]) => q)
    .map(([quoi, q]) => `<li>${quoi} : ${q}</li>`).join('');
  return `<section><h3>Butin et partage</h3>
    ${pourLaVille ? `<p>Pour la ville :</p><ul class="pour-la-ville">${pourLaVille}</ul>` : ''}
    <p><strong>${a.butin.ecus} écus</strong> à partager entre les joueurs.</p>${lignesButin ? `<ul>${lignesButin}</ul>` : ''}
    ${sieges.length ? `<ul class="parts">${parts}</ul>` : ''}
    ${a.objets.length ? `<h4>Objets trouvés</h4><ul class="objets">${objets}</ul><p class="discret">Un objet laissé à la réserve attend à l'inventaire, au marché et en ville.</p>` : '<p class="discret">Aucun objet trouvé.</p>'}
  </section>`;
}

const RAYONS = [
  ['Armes de corps à corps', (o) => o.genre === 'arme' && o.type === 'mêlée'],
  ['Armes de tir', (o) => o.genre === 'arme' && o.type === 'tir'],
  ['Armures et boucliers', (o) => o.genre === 'armure'],
  ['Objets', (o) => o.genre === 'objet'],
];

/** La Forge : chaque arme et chaque protection portée, son cran, et ce que donne le suivant. */
function sectionForge(etat, donnees, vivants, ferme) {
  const c = etat.campagne;
  const lignes = vivants.map((p) => {
    const objets = p.equipement.map((id) => [id, cranSuivant(donnees, id)]).filter(([, cran]) => cran);
    if (!objets.length) return '';
    const boutons = objets.map(([id, cran]) => {
      const verrou = verrouDeForge(donnees, c, p.siege, cran);
      const prix = [`${cran.ecus} écus`, cran.F ? `${cran.F} Fer` : '', cran.R ? `${cran.R} Relique` : ''].filter(Boolean).join(', ');
      return `<li>${htmlObjet(donnees, id)} <button type="button" class="secondaire mini-texte" ${ferme || verrou ? 'disabled' : action({ type: 'ameliorer', perso: p.id, objet: id })} title="${echapper(verrou ?? cran.suite)}">Cran ${CHIFFRES_DE_CRAN[cran.cran]} · ${prix}</button> <span class="detail">${echapper(cran.texte)}</span></li>`;
    }).join('');
    return `<div class="rayon"><h4>${nomPerso(etat, p.id)}</h4><ul>${boutons}</ul></div>`;
  }).join('');
  if (!lignes) return '';
  const forge = c.ville?.batiments?.forge ? '' : ' <span class="rarete">il vous manque la Forge</span>';
  return `<h4>Forge <span class="discret">(l'objet gagne un cran, et cela se voit sur le personnage)</span>${forge}</h4><div class="rayons rayons-forge">${lignes}</div>`;
}

/** Le marché d'un joueur : tout le catalogue, grisé là où il manque un bâtiment, les offres rares du retour, la vente. */
function sectionMarche(etat, donnees, siege) {
  const a = etat.apres;
  const c = etat.campagne;
  const ferme = Boolean(a.termines[siege]);
  const vivants = c.personnages.filter((p) => p.etat === 'actif' && p.siege === Number(siege));
  const bourse = c.bourses[siege] ?? 0;
  const pour = vivants.length
    ? `<label>Acheter pour <select data-pour="marche" ${ferme ? 'disabled' : ''}>${vivants.map((p) => `<option value="${echapper(p.id)}">${echapper(p.nom)}</option>`).join('')}</select></label>`
    : '<span class="discret">aucun personnage pour acheter</span>';
  const bouton = (modele, prix) => `<button type="button" class="secondaire mini-texte" data-achat="${echapper(JSON.stringify(modele))}" ${ferme || !vivants.length || prix > bourse ? 'disabled' : ''} title="${prix > bourse ? `Il manque ${prix - bourse} écus` : 'Acheter'}">${prix} écus</button>`;
  // Une marchandise sur l'étal : son image dans sa case, son nom, puis son prix sur le bouton qui l'achète.
  const article = (id, suite, classe = '') => `<li class="etal-article${classe}">${caseObjet(donnees, id, 52)}<span class="etal-nom">${echapper(nomObjet(donnees, id))}</span><span class="etal-prix">${suite}</span></li>`;
  const offres = a.marche.offres.map((o) => article(o.objet, `${bouton({ type: 'acheter', offre: o.id }, o.prix)} <span class="discret">${echapper(o.origine)}</span>`)).join('');
  const ligne = (o) => {
    const prix = prixEnVille(donnees, c, o);
    const verrou = verrouMarchandise(donnees, c, o);
    if (verrou) return article(o.id, `${prix} écus <span class="detail">${echapper(verrou)}</span>`, ' verrou');
    const rarete = typeof o.rarete === 'number' ? ` <span class="rarete">${String(o.vendu_par).endsWith(':2') ? 'très rare' : 'rare'}</span>` : '';
    return article(o.id, `${bouton({ type: 'acheter', objet: o.id }, prix)}${rarete}${prix < o.prix ? ' <span class="rarete">remise</span>' : ''}`);
  };
  const familiers = familiersEnVente(donnees, c).map((f) => `<li>${htmlObjet(donnees, f.id)} <span class="discret">(familier)</span> ${bouton({ type: 'acheter-familier', familier: f.id }, f.prix)}</li>`).join('');
  const tout = catalogue(donnees);
  const rayons = RAYONS.map(([titre, garde]) => `<h4 class="rubrique">${titre}</h4><ul class="etal">${tout.filter(garde).map(ligne).join('')}</ul>`).join('');
  const ventes = vivants.map((p) => {
    const objets = p.equipement.filter((id) => donnees.armes.find((k) => k.id === id)?.type !== 'naturelle');
    if (!objets.length) return '';
    return `<li>${nomPerso(etat, p.id)} : ${objets.map((id) => `<button type="button" class="secondaire mini-texte" ${ferme ? 'disabled' : action({ type: 'vendre', perso: p.id, objet: id })} title="${echapper(nomObjet(donnees, id))}">${echapper(nomObjet(donnees, id))} (${Math.floor(prixObjet(donnees, id) * donnees.apresMission.marche.venteAuPrixDe)})</button>`).join(' ')}</li>`;
  }).join('');
  return `<section><h3>Marché</h3>
    <p class="discret">Pour ses personnages, avec sa bourse. Survolez un objet pour voir ce qu'il fait.</p>
    <p><span class="bourse"><span class="pastille-siege" style="background: ${couleurSiege(siege)}"></span> ${echapper(nomDuSiege(etat, siege))} : <strong>${bourse}</strong> écus</span> · ${pour}</p>
    ${offres ? `<h4 class="rubrique">Offres du retour</h4><ul class="etal">${offres}</ul>` : ''}
    ${rayons}
    ${familiers ? `<h4>Familiers en vente</h4><ul>${familiers}</ul>` : ''}
    ${sectionForge(etat, donnees, vivants, ferme)}
    <h4>Vendre (moitié prix)</h4><ul class="ventes">${ventes}</ul>
  </section>`;
}

/** Ce qu'un joueur a acheté et vendu, pour le récap. */
function lignesEchanges(etat, donnees, siege) {
  const lignes = (etat.apres.echanges ?? []).filter((k) => siegeDe(etat, k.perso) === Number(siege))
    .map((k) => `<li>${nomPerso(etat, k.perso)} ${{ achat: 'achète', vente: 'vend', forge: 'fait forger' }[k.type]} ${htmlObjet(donnees, k.objet)} (${k.prix} écus)</li>`).join('');
  return lignes ? `<section><h4>Marché</h4><ul>${lignes}</ul></section>` : '';
}

/** Les choix d'un joueur qui ne tiennent ni aux blessures ni à l'expérience. */
function autresChoix(etat, siege) {
  const a = etat.apres;
  const avecXp = new Set(a.experience.map((e) => e.perso));
  return blocChoix(etat, a.choix.filter((c) => c.perso && c.type !== 'rancon' && !avecXp.has(c.perso) && siegeDe(etat, c.perso) === Number(siege)));
}

/** Un joueur dont le champion est mort promeut un de ses suivants (aussi possible en ville). */
function blocPromotion(etat, siege) {
  const c = etat.campagne;
  if (!siegesSansChampion(c).includes(Number(siege))) return '';
  const suivants = c.personnages.filter((p) => p.siege === Number(siege) && p.role === 'suivant' && p.etat === 'actif');
  if (!suivants.length) return htmlSecours(etat, Number(siege));
  return `<section class="promotion"><h3>Le champion du joueur ${siege} est mort</h3>
    <p>Un de ses suivants peut devenir le nouveau champion : il garde sa classe, en gagne les capacités, et les autres suivants le suivent. En ville, un suivant disponible de la garnison peut aussi être promu.</p>
    <div class="options">${suivants.map((p) => `<button type="button" class="secondaire option" ${action({ type: 'promouvoir', perso: p.id, siege: Number(siege) })}>Promouvoir ${echapper(p.nom)} (${echapper(p.metier)}, ${p.xp} XP)</button>`).join('')}</div></section>`;
}

/**
 * Au retour de la mission : objectif secondaire, événement du chemin du retour, saison qui change,
 * nouvelles de la ville, événement de ville ou grand événement, chacun sous son icône.
 */
function sectionRetour(etat) {
  const a = etat.apres;
  const lignes = [];
  if (a.trophee) lignes.push(`<div class="avis-de-prime"><canvas data-portrait-ennemi="${a.trophee.monstre}" width="96" height="96" aria-hidden="true"></canvas><p><strong>Trophée : ${echapper(a.trophee.nom)}</strong>. Sa dépouille est pendue en ville.${a.trophee.notes.length ? ` En prime : ${echapper(a.trophee.notes.join(' ; '))}.` : ''}</p></div>`);
  const o = a.objectifSecondaire;
  if (o) lignes.push(`<p>${info(ICONE.objectif, `<strong>Objectif secondaire, ${echapper(o.nom)}</strong> : ${o.reussi ? 'rempli' : 'manqué'}${o.reussi && o.notes.length ? ` · ${echapper(o.notes.join(' ; '))}, +1 XP chacun` : ''}`)}</p>`);
  if (a.saison) lignes.push(`<p>${info(echapper(a.saison.icone || ICONE.nouvelle), `<strong>Changement de saison</strong> : ${echapper(a.saison.fin)} › ${echapper(a.saison.debut)}`)}</p>`);
  for (const n of a.nouvelles ?? []) lignes.push(`<p class="detail">${info(ICONE.nouvelle, echapper(n))}</p>`);
  for (const ev of a.evenements ?? []) {
    const k = ev.choixId ? a.choix.find((c) => c.id === ev.choixId) : null;
    let choix = '';
    if (k && (a.etape === 'partage' || k.resolu != null)) choix = blocChoix(etat, [k]);
    else if (k) choix = `<p class="discret">Choix du groupe, au partage des ressources : ${k.options.map((x) => echapper(x.libelle)).join(' ; ')}.</p>`;
    const [icone, genre] = ev.grand ? [ICONE.grand, 'Grand événement de fin de saison'] : ev.retour ? [ICONE.retour, 'Sur le chemin du retour'] : [ICONE.ville, 'En ville'];
    lignes.push(`<div class="evenement${ev.grand ? ' grand' : ''}"><p>${info(icone, `<span class="discret">${genre} ·</span> <strong>${echapper(ev.nom)}</strong>`)}</p><p>${echapper(ev.texte)}</p>${ev.notes.length ? `<p class="detail">${echapper(ev.notes.join(' ; '))}</p>` : ''}${choix}</div>`);
  }
  if (!lignes.length) lignes.push('<p class="discret">Rien de notable au retour.</p>');
  return `<section><h3>Au retour de la mission</h3>${lignes.join('')}</section>`;
}

/**
 * L'écran entier. `onglet` : le siège dont on montre l'onglet. `moi` : en partie à plusieurs, les
 * sièges du joueur, seuls à s'ouvrir (en local, null : tous sont ouverts). `noms` : siège → nom du joueur.
 */
export function htmlApres(etat, donnees, options = {}) {
  const { onglet = null, quartier = null, moi = null, noms = null } = options;
  const a = etat.apres;
  // Les dés déjà lancés sont retenus par mission : une autre mission repart de zéro.
  ouvrirMissionDesDes(signatureApres(a));
  // Si app.js n'a pas branché les dés, ils savent réécrire l'écran eux-mêmes.
  retenirRendu(() => htmlApres(etat, donnees, options));
  const sieges = a.sieges ?? [];
  const nom = (n) => echapper(noms?.[n] ?? nomDuSiege(etat, n));
  const etapes = ETAPES.filter(([id]) => id !== 'fondation' || a.fondation).map(([id, nom]) => `<span class="etape ${a.etape === id ? 'active' : ''}">${nom}</span>`).join(' › ');
  let bouton;
  let corps;
  // Les jets qui restent à lancer sur cet écran : « Tout lancer » les révèle d'un coup.
  let jets = [];
  /**
   * Barre d'onglets et bouton « Terminer » de l'onglet ouvert (onglets des joueurs et marché).
   * `contenu(siege)` écrit l'onglet et rend ses jets à lancer : on ne termine qu'une fois les dés lancés.
   */
  const ongletsDe = (contenu = null) => {
    // En partie à plusieurs, chacun n'ouvre que ses onglets ; les autres montrent seulement où ils en sont.
    const ouverts = sieges.filter((n) => !moi || moi.includes(n));
    const courant = ouverts.includes(onglet) ? onglet : ouverts.find((n) => !a.termines[n]) ?? ouverts[0] ?? null;
    const reste = a.choix.filter((c) => c.resolu == null && c.perso && siegeDe(etat, c.perso) === courant).length;
    const page = courant != null && contenu ? contenu(courant) : { html: '', jets: [] };
    const tete = courant == null
      ? '<button type="button" disabled>Pas de siège : prends-en un dans le salon</button>'
      : a.termines[courant]
        ? `<button type="button" disabled>${nom(courant)} a terminé</button>`
        : page.jets.length
          ? boutonJets(page.jets.length)
          : reste ? boutonVoir('.choix-a-faire', `Encore ${reste} choix à faire`)
            : `<button type="button" ${action({ type: 'terminer', siege: courant })}>Terminer l'onglet de ${nom(courant)}</button>`;
    const attente = sieges.filter((n) => !a.termines[n]);
    const ferme = (n) => !ouverts.includes(n);
    const barre = `<nav class="onglets" aria-label="Onglets des joueurs">${sieges.map((n) => `<button type="button" class="onglet ${n === courant ? 'actif' : ''}" data-onglet="${n}" ${ferme(n) ? `disabled title="Onglet de ${nom(n)}"` : ''} style="--joueur-couleur: ${couleurSiege(n)}"><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> ${nom(n)}${a.termines[n] ? ' ✔' : ''}</button>`).join('')}</nav>
      <p class="discret">${moi ? 'Chacun termine son onglet.' : 'Partie locale : tous les onglets sont ouverts.'} En attente : ${attente.map(nom).join(', ') || 'personne'}.</p>`;
    return { courant, tete, barre, finis: !attente.length, page };
  };
  if (a.etape === 'fondation') ({ corps, bouton } = htmlFondation(etat, donnees));
  else if (a.etape === 'joueurs') {
    const { courant, tete, barre, page } = ongletsDe((siege) => {
      // Un onglet terminé n'a plus rien à lancer : tout y est montré.
      const file = a.termines[siege] ? null : creerFile();
      const blessures = sectionBlessures(etat, donnees, siege, 'h3', file);
      const fait = sectionFait(etat, siege, 'h3', file);
      const experience = sectionExperience(etat, donnees, siege, 'h3', file);
      // La mort du champion et les autres choix ne se montrent qu'une fois tous les dés lancés.
      const finis = !file || file.ouverte;
      return { html: `${finis ? blocPromotion(etat, siege) : ''}${blessures}${fait}${experience}${finis ? autresChoix(etat, siege) : ''}`, jets: file ? file.restants() : [] };
    });
    bouton = tete;
    jets = page.jets;
    corps = courant == null ? barre : `${barre}${page.html}`;
  } else if (a.etape === 'marche') {
    const { courant, tete, barre, finis } = ongletsDe();
    bouton = finis ? `<button type="button" ${action({ type: 'etape-suivante' })}>Aller en ville</button>` : tete;
    corps = courant == null ? barre : `${barre}${sectionMarche(etat, donnees, courant)}${sectionInventaire(etat, donnees, [courant])}`;
  } else if (a.etape === 'ville') {
    bouton = partants(etat.campagne).length ? `<button type="button" ${action({ type: 'mission-suivante' })}>Partir en mission</button>` : boutonVoir('.promotion button, .cartes-perso button:not(:disabled)', 'Personne ne peut partir : voir la garnison');
    corps = `${htmlVille(etat, donnees, quartier ?? (siegesSansChampion(etat.campagne).length ? 'Garnison' : null))}${sectionInventaire(etat, donnees, moi ?? sieges)}`;
  } else if (a.etape === 'recap') {
    // Le groupe lance la fouille puis la récompense ; les onglets des joueurs sont repris tels quels.
    const file = creerFile();
    const groupe = `${sectionExploration(etat, donnees, file)}${sectionRecompense(etat, file)}`;
    jets = file.restants();
    bouton = jets.length ? boutonJets(jets.length) : `<button type="button" ${action({ type: 'etape-suivante' })}>Passer au partage des ressources</button>`;
    const parJoueur = sieges.map((n) => `<section class="recap-siege" style="--joueur-couleur: ${couleurSiege(n)}"><h3><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> ${nom(n)}</h3>
      ${sectionBlessures(etat, donnees, n, 'h4')}${sectionFait(etat, n, 'h4')}${sectionExperience(etat, donnees, n, 'h4')}${lignesEchanges(etat, donnees, n)}</section>`).join('');
    const ensemble = [...a.familiers, ...a.moments, ...etat.campagne.enAttente.filter((e) => e.mission === a.numero).map((e) => `noté pour la suite : ${e.texte}`)].map((l) => `<li>${echapper(l)}</li>`).join('');
    corps = `${parJoueur}${ensemble ? `<section><h3>Pour tout le groupe</h3><ul>${ensemble}</ul></section>` : ''}${sectionRetour(etat)}${groupe}`;
  } else {
    const reste = a.choix.filter((c) => c.resolu == null).length;
    // Mêmes clés qu'au récap : ce qui y a été lancé reste lancé.
    const file = creerFile();
    const groupe = `${sectionExploration(etat, donnees, file)}${sectionRecompense(etat, file)}`;
    jets = file.restants();
    bouton = jets.length ? boutonJets(jets.length) : reste ? boutonVoir('.choix-a-faire', `Encore ${reste} choix à faire`)
      : `<button type="button" ${action({ type: 'etape-suivante' })}>Valider le partage et ouvrir le marché</button>`;
    const autres = a.choix.filter((c) => !c.perso && !c.ville && c.type === 'effets' && ![a.recompense?.nom, a.exploration?.lieu?.nom].includes(c.origine));
    corps = `${sectionRetour(etat)}${groupe}${blocChoix(etat, autres)}${sectionPartage(etat, donnees, moi)}`;
  }
  return `<header class="apres-tete">
      <h2>Après la mission ${a.numero} : ${a.victoire ? 'victoire' : 'défaite'}</h2>
      <p class="etapes">${etapes}</p>
      <div class="boutons">${bouton}${htmlToutLancer(jets)}</div>
    </header>
    ${corps}`;
}
