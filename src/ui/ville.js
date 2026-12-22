// Écran de la ville (étape 10), dernier temps de l'après-mission. Une vue de la ville peinte à l'encre,
// de nuit ou par un jour de cendre : l'enceinte au fond, la place de la garnison et son feu au centre,
// les quartiers autour. Un clic sur une zone ouvre son panneau : construire et améliorer ses
// bâtiments, engager des recrues et promouvoir un suivant (garnison), ou lire les tombes
// (cimetière). L'écran lit l'état et envoie des actions ; les règles viennent du moteur
// (src/core/ville.js), la vue de src/ui/ville-vue.js et la peinture de src/render/ville/.

import { archetypesDeChampion } from '../core/mission.js';
import { etatBatiment, batimentsV1, niveauSuivant, nomNiveau, placesDeGarnison, suivantsDe, texteRessources, coutRecrue, pourquoiPasDEngager, siegesSansChampion, disponibles, prixGuilde, tauxDeTroc, sommeCode, aCode, estFonde, nomDeLaVille } from '../core/ville.js';
import { couleurSiege } from '../render/couleurs.js';
import { nomDuSiege } from '../core/sieges.js';
import { saisonDe } from '../core/saisons.js';
import { effetsDesNations } from '../core/nations.js';
import { portrait } from '../core/rivaux.js';
import { aPromouvoir } from '../core/secours.js';
import { htmlSecours } from './secours.js';
import { htmlObjet } from './objets.js';
import { action, echapper, info, infos, ICONE } from './forme.js';
import { etendardDe } from './fondation.js';
import { vueVille, legendeVille, vignetteBatiment, croixDessinee } from './ville-vue.js';
import { GLYPHES } from '../render/icones.js';


// Les zones de la ville, dans l'ordre du plan : les quartiers, la place, la chronique, le cimetière.
const PLAN = [
  { id: 'Fermes' }, { id: 'Chantiers' }, { id: 'Artisans' }, { id: 'Militaire' },
  { id: 'Garnison', titre: 'Place de la garnison' }, { id: 'Marché' }, { id: 'Sanctuaire' }, { id: 'Conseil' },
  { id: 'Remparts', titre: 'Remparts et portes' }, { id: 'Chronique' }, { id: 'Cimetière' },
];

/** L'état d'un bâtiment pour le dessin : sa classe (comme sur l'ancien plan), son niveau, sa bulle. */
function pourLeDessin(donnees, c, b) {
  const e = etatBatiment(donnees, c, b.id);
  const classe = e.endommage ? 'endommage' : e.chantier ? 'chantier' : e.actuel === 2 ? 'niveau2' : e.actuel ? 'debout' : e.possible ? 'possible' : 'ferme';
  const ameliorable = e.actuel === 1 && e.possible;
  let detail;
  if (e.endommage) detail = e.raison;
  else if (e.chantier) detail = `en chantier (niveau ${e.chantier.niveau})`;
  else if (e.actuel) detail = `niveau ${e.actuel}${ameliorable ? `, amélioration possible (${texteRessources(e.cout)})` : ''}`;
  else if (e.possible) detail = `à construire (${texteRessources(e.cout)})`;
  else detail = e.raison;
  return { id: b.id, nom: b.nom, classe, niveau: e.actuel, ameliorable, bulle: `${b.nom} : ${detail}` };
}

/**
 * La vue de la ville : chaque quartier a son coin, ses bâtiments debout y sont peints (niveau 1, puis
 * plus grands et en dur au niveau 2), les autres laissent une parcelle. Ici on ne fait que décrire la
 * ville ; la vue vient de src/ui/ville-vue.js.
 */
function plan(etat, donnees, ouvert) {
  const c = etat.campagne;
  const batiments = batimentsV1(donnees);
  const vivants = c.personnages.filter((p) => p.etat === 'actif' || p.etat === 'captif').length;
  const saisons = c.chronique?.saisons?.length ?? 0;
  const zones = {};
  for (const z of PLAN) {
    const ici = batiments.filter((b) => b.quartier === z.id);
    const lignes = [];
    if (z.id === 'Garnison') {
      const recrues = (c.garnison ?? []).length;
      lignes.push(`${vivants} sur ${placesDeGarnison(donnees, c.ville)} places · ${recrues} recrue${recrues > 1 ? 's' : ''}`);
      if (siegesSansChampion(c).length) lignes.push('promotion possible');
    } else if (z.id === 'Chronique') {
      lignes.push(`${saisons} saison${saisons > 1 ? 's' : ''} écrite${saisons > 1 ? 's' : ''}`);
    } else if (z.id === 'Cimetière') {
      lignes.push(`${c.cimetiere.length} tombe${c.cimetiere.length > 1 ? 's' : ''}`);
    } else {
      const debout = ici.filter((b) => (c.ville.batiments[b.id] ?? 0) > 0).length;
      const chantiers = ici.filter((b) => c.ville.chantiers.some((k) => k.id === b.id)).length;
      const abimes = ici.filter((b) => c.ville.endommages?.[b.id]).length;
      lignes.push(`${debout} sur ${ici.length} debout`);
      const suite = [chantiers ? `${chantiers} en chantier` : '', abimes ? `${abimes} endommagé${abimes > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
      if (suite) lignes.push(suite);
    }
    const propres = z.id === 'Garnison' || z.id === 'Chronique' || z.id === 'Cimetière';
    zones[z.id] = { titre: z.titre ?? z.id, lignes, batiments: propres ? [] : ici.map((b) => pourLeDessin(donnees, c, b)) };
  }
  const niveau = (id) => (c.ville.batiments[id] ?? 0);
  const etendard = estFonde(c) ? etendardDe(donnees, c.ville.etendard) : null;
  return vueVille({
    nom: nomDeLaVille(donnees, c),
    numero: c.numero,
    site: c.ville.site,
    etendard: etendard && { fond: etendard.fond, signe: etendard.signe, glyphe: GLYPHES[etendard.embleme] },
    // Le groupe se tient autour du feu : de quoi peindre chacun (src/render/figures.js).
    groupe: c.personnages.filter((p) => p.etat === 'actif').map((p) => ({ archetype: p.archetype, nom: p.nom, surnom: p.surnom, visage: p.visage, apparence: p.apparence, equipement: p.equipement, camp: 'joueurs' })),
    nomRang: nomNiveau(donnees, c.ville.niveau),
    rang: Math.max(0, donnees.economie.niveaux.findIndex((n) => n.id === c.ville.niveau)),
    ouvert,
    // L'enceinte se voit : rien au camp, des pieux avec la Palissade, de la pierre avec les Murailles.
    murs: niveau('murailles') > 0 ? 'pierre' : niveau('palissade') > 0 ? 'bois' : 'rien',
    pieux: niveau('palissade') > 1,
    zones,
    tombes: c.cimetiere.map((m) => ({ champion: m.role === 'champion' })),
    vivants,
    saisons,
    saison: saisonDe(donnees, c.numero).id,
    trophees: (c.trophees ?? []).map((t) => ({
      crane: donnees.monstres.liste[t.monstre]?.trophee,
      bulle: `Tête de ${donnees.monstres.liste[t.monstre]?.titre ?? t.monstre}, abattu par ${t.nom} (mission ${t.mission}, ${t.lieu})`,
    })),
  });
}

function enTete(etat, donnees) {
  const c = etat.campagne;
  const v = c.ville;
  const retour = etat.apres.ville;
  const suivant = niveauSuivant(donnees, v);
  const lignes = [];
  const { attente, premierChantier } = donnees.fondation;
  if (!estFonde(c)) return `${legendeVille()}<p class="avis-quete">${echapper(attente)}</p>`;
  if (!Object.keys(v.batiments).length) lignes.push(`<strong>${echapper(premierChantier)}</strong>`);
  if (suivant) lignes.push(`Pour devenir ${suivant.nom.toLowerCase()} : ${suivant.manque ? `encore ${suivant.manque} bâtiment${suivant.manque > 1 ? 's' : ''}` : 'assez de bâtiments'}${suivant.requis.length ? `, avec ${suivant.requis.map((r) => echapper(donnees.batiments.find((b) => b.id === r)?.nom ?? r)).join(' et ')}` : ''}.`);
  if (retour?.finis.length) lignes.push(`Chantiers finis au retour : ${retour.finis.map((k) => `${echapper(donnees.batiments.find((b) => b.id === k.id)?.nom)}${k.niveau === 2 ? ' (niveau 2)' : ''}`).join(', ')}.`);
  if (retour && retour.avant !== retour.apres) lignes.push(`<strong>La ville passe ${echapper(nomNiveau(donnees, retour.apres).toLowerCase())}.</strong>`);
  return `${legendeVille()}<p class="detail">${lignes.join(' ')} Cliquez sur une zone pour construire, recruter ou lire les tombes. Un bâtiment acheté est construit tout de suite et produit dès le retour de la prochaine mission.</p>`;
}

function panneauQuartier(etat, donnees, quartier) {
  const c = etat.campagne;
  const lignes = batimentsV1(donnees).filter((b) => b.quartier === quartier).map((b) => {
    const e = etatBatiment(donnees, c, b.id);
    const niveau = e.actuel ? `<span class="niveau-bat">niveau ${e.actuel}</span>` : '';
    let geste = '';
    const recent = (c.ville.recents ?? []).some((k) => k.id === b.id && k.lance === c.numero && k.niveau === e.actuel);
    if (recent) geste = `<button type="button" class="secondaire mini-texte" ${action({ type: 'annuler-chantier', batiment: b.id })}>Annuler</button> `;
    if (e.reparation) {
      const assez = Object.entries(e.reparation).every(([k, v]) => (c.stock[k] ?? 0) >= v);
      geste += `<button type="button" class="secondaire mini-texte" ${assez ? action({ type: 'reparer', batiment: b.id }) : 'disabled'}>Réparer · ${echapper(texteRessources(e.reparation))}</button>`;
    } else if (e.prochain && !e.chantier && !e.endommage) geste += `<button type="button" class="secondaire mini-texte" ${e.possible ? action({ type: 'construire', batiment: b.id }) : 'disabled'}>${e.prochain === 1 ? 'Construire' : 'Améliorer'} · ${echapper(texteRessources(e.cout))}</button>`;
    const etatTexte = e.endommage ? `${e.raison} ; il ne produit plus et ne compte plus pour le niveau` : e.chantier ? `en chantier (niveau ${e.chantier.niveau}), fini au retour de la mission` : e.prochain && !e.possible ? e.raison : '';
    const classe = e.endommage ? 'endommage' : e.chantier ? 'chantier' : e.actuel ? 'debout' : e.possible ? 'possible' : 'ferme';
    return `<li class="${e.actuel ? 'bati' : ''}">${vignetteBatiment(b.id, e.actuel, classe)}<div class="fiche-batiment"><div class="ligne-titre"><strong>${echapper(e.nom)}</strong> ${niveau}</div>
      ${infos(e.actuel && info(ICONE.effet, echapper(b[`effet${e.actuel}`]), "Ce qu'il fait aujourd'hui"), e.effet && info(e.prochain === 1 ? '🔨' : ICONE.suite, `${e.prochain === 1 ? 'construit' : 'au niveau 2'} : ${echapper(e.effet)}`))}
      ${etatTexte ? `<p class="detail">${echapper(etatTexte)}</p>` : ''}${geste ? `<div class="gestes">${geste}</div>` : ''}</div></li>`;
  }).join('');
  return `<section><h3>${echapper(quartier)}</h3><ul class="batiments">${lignes || '<li class="discret">Aucun bâtiment de la V1 ici.</li>'}</ul></section>${quartier === 'Conseil' ? panneauGuilde(etat, donnees) : ''}${batimentsV1(donnees).some((b) => b.quartier === quartier && b.id === 'marche') ? panneauTroc(etat, donnees) : ''}${batimentsV1(donnees).some((b) => b.quartier === quartier && b.id === 'chapelle') ? panneauBenediction(etat, donnees) : ''}`;
}

const STATS = ['MV', 'MEL', 'TIR', 'FOR', 'ROB', 'INI', 'ATT', 'SF'];
const profilCourt = (p) => STATS.map((k) => `${k === 'MEL' ? 'MÊL' : k} ${p.profil[k]}`).join(' ');
const bouton = (a, texte, { raison = null, classe = 'secondaire mini-texte' } = {}) => `<button type="button" class="${classe}" ${raison ? 'disabled' : action(a)} title="${echapper(raison ?? '')}">${texte}</button>`;

/** Une carte de personnage, compacte : nom, classe, XP, profil, équipement, puis ses boutons. */
function cartePerso(donnees, p, gestes = '') {
  return `<li class="carte-perso"><div class="ligne-titre"><strong>${echapper(p.nom)}</strong> <span class="discret">${echapper(p.surnom ?? '')}</span></div>
    ${infos(info(ICONE.classe, echapper(p.metier)), info(ICONE.xp, `${p.xp ?? 0} XP`))}
    <div class="profil-court">${profilCourt(p)}</div>
    ${p.equipement?.length ? `<div class="discret">${p.equipement.map((id) => htmlObjet(donnees, id)).join(', ')}</div>` : ''}
    ${gestes ? `<div class="gestes">${gestes}</div>` : ''}</li>`;
}

/**
 * Les groupes avant le départ (décision du 8 décembre) : chaque champion, ses suivants, et les
 * disponibles qu'il peut prendre ; un suivant rendu à la garnison peut partir avec un autre joueur.
 * Sert en ville et sur la carte du monde, avant de choisir la mission.
 */
export function htmlComposition(etat, donnees) {
  const c = etat.campagne;
  const max = donnees.economie.garnison.suivantsParChampion;
  const champions = c.personnages.filter((p) => p.role === 'champion' && p.etat === 'actif');
  // Les suivants d'un champion mort se reprennent comme des disponibles ; ceux d'un captif l'attendent.
  const menes = new Set(c.personnages.filter((p) => p.role === 'champion' && (p.etat === 'actif' || p.etat === 'captif')).map((p) => p.id));
  const orphelins = c.personnages.filter((p) => p.role === 'suivant' && p.etat === 'actif' && p.champion && !menes.has(p.champion));
  const libres = [...disponibles(c), ...orphelins];
  const groupes = champions.map((ch) => {
    const siens = suivantsDe(c, ch.id).filter((p) => p.etat === 'actif');
    const prendre = suivantsDe(c, ch.id).length < max && libres.length
      ? `<div class="gestes"><span class="discret">Prendre :</span> ${libres.map((p) => bouton({ type: 'affecter', suivant: p.id, champion: ch.id }, `${echapper(p.nom)} <span class="discret">${echapper(p.metier)}</span>`)).join(' ')}</div>`
      : '';
    return `<div class="groupe-champion" style="--joueur-couleur: ${couleurSiege(ch.siege)}">
      <div class="ligne-titre"><span class="pastille-siege" style="background: ${couleurSiege(ch.siege)}"></span> <strong>${echapper(ch.nom)}</strong> <span class="discret">${echapper(ch.metier)} · ${siens.length} suivant${siens.length > 1 ? 's' : ''} sur ${max}</span></div>
      ${siens.length ? `<ul class="cartes-perso">${siens.map((p) => cartePerso(donnees, p, bouton({ type: 'liberer', suivant: p.id }, 'Rendre à la garnison'))).join('')}</ul>` : '<p class="discret">Aucun suivant.</p>'}
      ${prendre}</div>`;
  }).join('');
  return `<section><h3>${ICONE.groupe} Composer les groupes</h3>
    <p class="discret">Chaque champion emmène ${max} suivants au plus, pris parmi les disponibles. Composez selon la mission ; un suivant rendu à la garnison peut partir avec un autre joueur.</p>
    ${groupes}
    <h4>Disponibles · ${libres.length}</h4>
    ${libres.length ? `<ul class="cartes-perso">${libres.map((p) => cartePerso(donnees, p)).join('')}</ul>` : '<p class="discret">Aucun suivant disponible : recrutez-en en ville.</p>'}</section>`;
}

function panneauGarnison(etat, donnees) {
  const c = etat.campagne;
  const vivants = c.personnages.filter((p) => p.etat === 'actif' || p.etat === 'captif');
  const places = placesDeGarnison(donnees, c.ville);
  const recrues = (c.garnison ?? []).map((r) => {
    const raison = pourquoiPasDEngager(donnees, c, r, null);
    return cartePerso(donnees, r, `${bouton({ type: 'recruter', recrue: r.id }, `Recruter · ${coutRecrue(donnees, c, r)} Vivres`, { raison })}${raison ? ` <span class="detail">${echapper(raison)}</span>` : ''}`);
  }).join('');
  const promotions = siegesSansChampion(c).map((n) => {
    const candidats = aPromouvoir(c, n);
    const gestes = candidats.map((p) => bouton({ type: 'promouvoir', perso: p.id, siege: n }, `Promouvoir ${echapper(p.nom)}`)).join(' ');
    if (!candidats.length) return '';
    return `<li><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> ${echapper(nomDuSiege(etat, n))} n'a plus de champion : ${gestes} <span class="discret">(classe de champion tirée au hasard)</span></li>`;
  }).join('');
  return `<section><h3>Garnison</h3>
    ${infos(info(ICONE.places, `${vivants.length} personnages pour ${places} places`, 'La Caserne ajoute des places'), info(ICONE.vivres, 'recruter coûte des Vivres, plus pour une recrue forte'))}
    ${promotions ? `<ul>${promotions}</ul>` : ''}</section>${htmlSecours(etat)}
    ${htmlComposition(etat, donnees)}
    <section><h3>À recruter · ${(c.garnison ?? []).length}</h3>
    <p class="discret">Une recrue engagée rejoint les disponibles ; un champion la prend ensuite dans son groupe.</p>
    ${recrues ? `<ul class="cartes-perso">${recrues}</ul>` : '<p class="discret">Personne ne se présente.</p>'}</section>`;
}

/** Le troc du Marché : une ressource contre une autre, au taux du Marché. */
function panneauTroc(etat, donnees) {
  const c = etat.campagne;
  const taux = tauxDeTroc(donnees, c.ville);
  if (!taux) return '';
  const lot = donnees.economie.lotDeTroc ?? 100;
  const options = (choisie) => Object.entries(donnees.economie.ressources).filter(([k]) => 'BPFV'.includes(k)).map(([k, n]) => `<option value="${k}"${k === choisie ? ' selected' : ''}>${n}</option>`).join('');
  return `<section><h3>⚖️ Troc</h3>
    <p class="discret">Le Marché échange ${taux[0] * lot} d'une ressource contre ${taux[1] * lot} d'une autre, autant de fois qu'il faut.</p>
    <div class="gestes"><label>Donner <select id="troc-donne">${options('B')}</select></label> <label>contre <select id="troc-recoit">${options('V')}</select></label>
      <button type="button" class="secondaire mini-texte" ${action({ type: 'troquer', fois: 1 })} data-avec="troc-donne" data-cle="donne" data-avec2="troc-recoit" data-cle2="recoit">Échanger ${taux[0] * lot} contre ${taux[1] * lot}</button></div></section>`;
}

/** La bénédiction de la Chapelle : +1 SF pour la prochaine mission ; au Temple, une relance de blessure grave. */
function panneauBenediction(etat, donnees) {
  const c = etat.campagne;
  const prix = sommeCode(donnees, c.ville, 'benediction');
  if (!prix) return '';
  const temple = aCode(donnees, c.ville, 'benedictionRelance');
  const gens = c.personnages.filter((p) => p.etat === 'actif' && p.siege != null).sort((a, b) => a.siege - b.siege);
  const lignes = gens.map((p) => {
    const deja = (p.temporaires ?? []).some((k) => k.benediction);
    const bourse = c.bourses[p.siege] ?? 0;
    return `<li><span class="pastille-siege" style="background: ${couleurSiege(p.siege)}"></span> <strong>${echapper(p.nom)}</strong> <span class="discret">${echapper(p.metier)}</span> ${deja ? '<span class="discret">béni pour la prochaine mission</span>' : bouton({ type: 'benir', perso: p.id }, `Bénir · ${prix} écus`, { raison: bourse < prix ? `il manque ${prix - bourse} écus` : null })}</li>`;
  }).join('');
  return `<section><h3>🕯️ Bénédiction</h3>
    <p class="discret">${Object.entries(donnees.economie.benediction.effets).map(([k, n]) => `${n > 0 ? '+' : ''}${n} ${k}`).join(', ')} pour la prochaine mission${temple ? ', et une relance de blessure grave (sauf la mort), le meilleur jet compte' : ''} ; son joueur paie en écus.</p>
    <ul>${lignes}</ul></section>`;
}

/** La Guilde (Conseil) : un champion change de classe, en écus. */
function panneauGuilde(etat, donnees) {
  const c = etat.campagne;
  if (!(c.ville.batiments.guilde > 0) || c.ville.endommages?.guilde) return '';
  const classes = archetypesDeChampion(donnees, etat.regles);
  const prix = prixGuilde(donnees, c);
  const lignes = c.personnages.filter((p) => p.etat === 'actif' && p.siege != null && p.role === 'champion').sort((a, b) => a.siege - b.siege).map((p) => {
    const bourse = c.bourses[p.siege] ?? 0;
    const id = `guilde-${p.id}`;
    return `<li class="carte-perso"><div class="ligne-titre"><span class="pastille-siege" style="background: ${couleurSiege(p.siege)}"></span> <strong>${echapper(p.nom)}</strong></div>
      ${infos(info(ICONE.classe, echapper(p.metier)), info(ICONE.ecus, `${bourse} écus`, 'Bourse de son joueur'))}
      <div class="gestes"><select id="${id}">${classes.filter((k) => k.id !== (p.classeChampion ?? p.archetype)).map((k) => `<option value="${k.id}">${echapper(k.nom)}</option>`).join('')}</select>
        <button type="button" class="secondaire mini-texte" ${bourse < prix ? 'disabled' : action({ type: 'changer-classe', perso: p.id })} data-avec="${id}" data-cle="classe">Changer de classe · ${prix} écus</button></div></li>`;
  }).join('');
  return `<section><h3>${ICONE.classe} Guilde</h3>
    <p class="discret">Un champion change de classe et de capacités, avec autant de capacités débloquées qu'avant, tirées au hasard. Son joueur paie en écus.</p>
    <ul class="cartes-perso">${lignes}</ul></section>`;
}

function panneauCimetiere(etat, donnees) {
  const tombes = etat.campagne.cimetiere.map((m) => `<li>${croixDessinee()}<span class="pastille-siege" style="background: ${couleurSiege(m.siege)}"></span> <strong>${echapper(m.nom)}</strong> ${echapper(m.surnom ?? '')} · ${echapper(m.metier ?? '')}${m.role === 'champion' ? ', champion' : ''}<br>
    <span class="discret">${echapper(m.cause)}, mission ${m.mission} · ${m.missions ?? 0} mission${(m.missions ?? 0) > 1 ? 's' : ''}, ${m.abattus ?? 0} ennemi${(m.abattus ?? 0) > 1 ? 's' : ''} abattu${(m.abattus ?? 0) > 1 ? 's' : ''}${m.equipement?.length ? ` · équipement : ${m.equipement.map((id) => htmlObjet(donnees, id)).join(', ')}` : ''}</span></li>`).join('');
  return `<section><h3>Cimetière</h3>${tombes ? `<ul class="tombes">${tombes}</ul>` : '<p class="discret">Personne n\'y repose encore.</p>'}</section>`;
}

/** Les ennemis jurés encore en vie, puis les chapitres écrits à leur défaite. */
function ennemisJures(donnees, c) {
  const histoire = (faits) => `<ul>${faits.map((f) => `<li>${echapper(f)}</li>`).join('')}</ul>`;
  const actifs = (c.rivaux?.actifs ?? []).map((r) => `<li>${ICONE.rival} ${echapper(portrait(donnees, c, r))}${histoire(r.faits)}</li>`).join('');
  const chapitres = [...(c.chronique?.chapitres ?? [])].reverse().map((k) => `<li>${ICONE.chapitre} <strong>${echapper(k.titre)}</strong> : ${echapper(k.texte)}${histoire(k.faits)}</li>`).join('');
  return `${actifs ? `<h4>Ennemis jurés</h4><ul class="chronique">${actifs}</ul>` : ''}${chapitres ? `<h4>Chapitres</h4><ul class="chronique">${chapitres}</ul>` : ''}`;
}

/** La chronique : relations avec les nations voisines, ennemis jurés, puis chaque saison, la plus récente en tête. */
function panneauChronique(etat, donnees) {
  const c = etat.campagne;
  const relations = donnees.monde.nations.map((n) => {
    const v = c.relations?.[n.id] ?? 0;
    return `${echapper(n.nom)} ${v > 0 ? '+' : ''}${v}`;
  }).join(' · ');
  // Les nations amies (+2) ou hostiles (-2) : ce qu'elles apportent ou envoient.
  const effets = effetsDesNations(donnees, c).map((e) => `<li>${e.humeur === 'amie' ? '🤝' : '⚔️'} <strong>${echapper(e.nom)}</strong>, ${e.humeur === 'amie' ? 'amie' : 'hostile'} : ${echapper(e.texte)}</li>`).join('');
  const saisons = [...(c.chronique?.saisons ?? [])].reverse().map((k) => `<li><strong>${echapper(k.titre)}</strong><ul>${k.lignes.map((l) => `<li>${echapper(l)}</li>`).join('')}</ul></li>`).join('');
  return `<section><h3>Chronique</h3><p class="discret">Relations (de -3, guerre, à +3, alliance ; amie à +${donnees.monde.relations.amie}, hostile à ${donnees.monde.relations.hostile}) : ${relations}</p>
    ${effets ? `<ul class="effets-nations">${effets}</ul>` : ''}
    ${ennemisJures(donnees, c)}
    ${saisons ? `<ul class="chronique">${saisons}</ul>` : '<p class="discret">Rien d\'écrit pour l\'instant.</p>'}</section>`;
}

/** Le corps de l'écran de la ville. `quartier` : la zone ouverte (choix d'affichage). */
export function htmlVille(etat, donnees, quartier = null) {
  const panneaux = { Garnison: panneauGarnison, Cimetière: panneauCimetiere, Chronique: panneauChronique };
  const panneau = !quartier ? '' : (panneaux[quartier] ?? ((e, d) => panneauQuartier(e, d, quartier)))(etat, donnees);
  return `<section class="ville">${plan(etat, donnees, quartier)}${enTete(etat, donnees)}</section>${panneau}`;
}
