// Écran de la ville (étape 10), dernier temps de l'après-mission. Un plan de Krähenfurt en formes
// simples : les quartiers dans l'enceinte, la place de la garnison au centre, le cimetière hors les
// murs. Un clic sur une zone ouvre son panneau : construire et améliorer ses bâtiments, engager des
// recrues et promouvoir un suivant (garnison), ou lire les tombes (cimetière). L'écran lit l'état et
// envoie des actions ; les règles viennent du moteur (src/core/ville.js).

import { etatBatiment, batimentsV1, niveauSuivant, nomNiveau, placesDeGarnison, suivantsDe, texteRessources, coutRecrue, pourquoiPasDEngager, siegesSansChampion } from '../core/ville.js';
import { PALETTE } from '../render/couleurs.js';
import { htmlObjet } from './objets.js';

const echapper = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const action = (a) => `data-action="${echapper(JSON.stringify(a))}"`;
const couleurSiege = (n) => PALETTE[(Number(n) - 1) % PALETTE.length];

// Le plan : position de chaque zone (x, y, largeur, hauteur) et sa teinte. Graphismes de travail.
const PLAN = [
  { id: 'Fermes', x: 30, y: 40, l: 236, h: 82, teinte: '#3d4a2a' },
  { id: 'Chantiers', x: 278, y: 40, l: 236, h: 82, teinte: '#4a3d2a' },
  { id: 'Artisans', x: 526, y: 40, l: 236, h: 82, teinte: '#4a2f2a' },
  { id: 'Militaire', x: 30, y: 134, l: 236, h: 82, teinte: '#3a2f3f' },
  { id: 'Garnison', x: 278, y: 134, l: 236, h: 82, teinte: '#2c3a46', titre: 'Place de la garnison' },
  { id: 'Marché', x: 526, y: 134, l: 236, h: 82, teinte: '#46402a' },
  { id: 'Sanctuaire', x: 30, y: 228, l: 236, h: 82, teinte: '#2f3a3f' },
  { id: 'Conseil', x: 278, y: 228, l: 236, h: 82, teinte: '#3f3a2f' },
  { id: 'Remparts', x: 526, y: 228, l: 236, h: 82, teinte: '#363636', titre: 'Remparts et portes' },
  { id: 'Chronique', x: 808, y: 30, l: 140, h: 76, teinte: '#2d2a33', titre: 'Chronique' },
  { id: 'Cimetière', x: 808, y: 120, l: 140, h: 150, teinte: '#25282b', titre: 'Cimetière' },
];

/** Le plan de la ville, en SVG : chaque zone montre ses bâtiments (plein : debout, pointillé : en chantier). */
function plan(etat, donnees, ouvert) {
  const c = etat.campagne;
  const batiments = batimentsV1(donnees);
  const palissade = (c.ville.batiments.palissade ?? 0) > 0;
  const zones = PLAN.map((z) => {
    const ici = batiments.filter((b) => b.quartier === z.id);
    let sous = '';
    let pastilles = '';
    if (z.id === 'Garnison') {
      const vivants = c.personnages.filter((p) => p.etat === 'actif' || p.etat === 'captif').length;
      sous = `${vivants} sur ${placesDeGarnison(donnees, c.ville)} places · ${(c.garnison ?? []).length} recrue${(c.garnison ?? []).length > 1 ? 's' : ''}`;
      if (siegesSansChampion(c).length) sous += ' · promotion possible';
    } else if (z.id === 'Chronique') {
      const n = c.chronique?.saisons?.length ?? 0;
      sous = `${n} saison${n > 1 ? 's' : ''} écrite${n > 1 ? 's' : ''}`;
    } else if (z.id === 'Cimetière') {
      sous = `${c.cimetiere.length} tombe${c.cimetiere.length > 1 ? 's' : ''}`;
      pastilles = c.cimetiere.slice(0, 12).map((_, i) => `<text x="${z.x + 18 + (i % 6) * 20}" y="${z.y + 92 + Math.floor(i / 6) * 22}" class="tombe">✝</text>`).join('');
    } else {
      const debout = ici.filter((b) => (c.ville.batiments[b.id] ?? 0) > 0).length;
      const chantiers = ici.filter((b) => c.ville.chantiers.some((k) => k.id === b.id)).length;
      const abimes = ici.filter((b) => c.ville.endommages?.[b.id]).length;
      sous = `${debout} sur ${ici.length} debout${chantiers ? ` · ${chantiers} en chantier` : ''}${abimes ? ` · ${abimes} endommagé${abimes > 1 ? 's' : ''}` : ''}`;
      pastilles = ici.map((b, i) => {
        const e = etatBatiment(donnees, c, b.id);
        const classe = e.endommage ? 'endommage' : e.chantier ? 'chantier' : e.actuel === 2 ? 'niveau2' : e.actuel ? 'debout' : e.possible ? 'possible' : 'ferme';
        return `<rect x="${z.x + 14 + i * 18}" y="${z.y + z.h - 24}" width="13" height="13" rx="2" class="bat ${classe}"><title>${echapper(b.nom)}</title></rect>`;
      }).join('');
    }
    return `<g class="zone ${ouvert === z.id ? 'ouverte' : ''}" data-quartier="${echapper(z.id)}" tabindex="0" role="button" aria-label="${echapper(z.titre ?? z.id)}">
      <rect x="${z.x}" y="${z.y}" width="${z.l}" height="${z.h}" rx="8" fill="${z.teinte}"/>
      <text x="${z.x + 12}" y="${z.y + 22}" class="nom-zone">${echapper(z.titre ?? z.id)}</text>
      <text x="${z.x + 12}" y="${z.y + 40}" class="sous-zone">${echapper(sous)}</text>
      ${pastilles}</g>`;
  }).join('');
  return `<svg class="plan-ville" viewBox="0 0 960 330" role="img" aria-label="Plan de Krähenfurt">
    <rect x="14" y="24" width="764" height="302" rx="14" class="enceinte ${palissade ? 'palissade' : ''}"/>
    <text x="22" y="18" class="nom-ville">Krähenfurt · ${echapper(nomNiveau(donnees, c.ville.niveau))}</text>
    ${zones}</svg>`;
}

function enTete(etat, donnees) {
  const c = etat.campagne;
  const v = c.ville;
  const retour = etat.apres.ville;
  const suivant = niveauSuivant(donnees, v);
  const lignes = [];
  if (suivant) lignes.push(`Pour devenir ${suivant.nom.toLowerCase()} : ${suivant.manque ? `encore ${suivant.manque} bâtiment${suivant.manque > 1 ? 's' : ''}` : 'assez de bâtiments'}${suivant.requis.length ? `, avec ${suivant.requis.map((r) => echapper(donnees.batiments.find((b) => b.id === r)?.nom ?? r)).join(' et ')}` : ''}.`);
  if (retour?.finis.length) lignes.push(`Chantiers finis au retour : ${retour.finis.map((k) => `${echapper(donnees.batiments.find((b) => b.id === k.id)?.nom)}${k.niveau === 2 ? ' (niveau 2)' : ''}`).join(', ')}.`);
  if (retour && retour.avant !== retour.apres) lignes.push(`<strong>La ville passe ${echapper(nomNiveau(donnees, retour.apres).toLowerCase())}.</strong>`);
  return `<p class="detail">${lignes.join(' ')} Cliquez sur une zone pour construire, recruter ou lire les tombes. Un bâtiment acheté est construit tout de suite et produit dès le retour de la prochaine mission.</p>`;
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
    const actuel = e.actuel ? `<br><span class="discret">Aujourd'hui : ${echapper(b[`effet${e.actuel}`])}</span>` : '';
    return `<li class="${e.actuel ? 'bati' : ''}"><strong>${echapper(e.nom)}</strong> ${niveau} ${geste}${actuel}
      ${e.effet ? `<br><span class="discret">${e.prochain === 1 ? 'Construit' : 'Au niveau 2'} : ${echapper(e.effet)}</span>` : ''}${etatTexte ? `<br><span class="detail">${echapper(etatTexte)}</span>` : ''}</li>`;
  }).join('');
  return `<section><h3>${echapper(quartier)}</h3><ul class="batiments">${lignes || '<li class="discret">Aucun bâtiment de la V1 ici.</li>'}</ul></section>`;
}

function panneauGarnison(etat, donnees) {
  const c = etat.campagne;
  const vivants = c.personnages.filter((p) => p.etat === 'actif' || p.etat === 'captif');
  const places = placesDeGarnison(donnees, c.ville);
  const champions = c.personnages.filter((p) => p.role === 'champion' && p.etat === 'actif');
  const max = donnees.economie.garnison.suivantsParChampion;
  const recrues = (c.garnison ?? []).map((r) => {
    const cout = coutRecrue(donnees, c, r);
    const gestes = champions.map((p) => {
      const raison = pourquoiPasDEngager(donnees, c, r, p);
      return `<button type="button" class="secondaire mini-texte" ${raison ? 'disabled' : action({ type: 'recruter', recrue: r.id, champion: p.id })} title="${echapper(raison ?? '')}" style="border-color: ${couleurSiege(p.siege)}">Suivant de ${echapper(p.nom)}</button>${raison ? ` <span class="detail">${echapper(raison)}</span>` : ''}`;
    }).join('<br>');
    return `<li><strong>${echapper(r.nom)}</strong> ${echapper(r.surnom)} · ${echapper(r.metier)} · <strong>${cout} Vivres</strong><br>
      <span class="discret">${['MV', 'MEL', 'TIR', 'FOR', 'ROB', 'INI', 'ATT', 'SF'].map((k) => `${k === 'MEL' ? 'MÊL' : k} ${r.profil[k]}`).join(' ')} · ${r.equipement.map((id) => htmlObjet(donnees, id)).join(', ')}</span><br>
      ${gestes || '<span class="detail">Aucun champion vivant : promouvez d\'abord un suivant.</span>'}</li>`;
  }).join('');
  const parChampion = champions.map((p) => `<li><span class="pastille-siege" style="background: ${couleurSiege(p.siege)}"></span> ${echapper(p.nom)} (${echapper(p.metier)}) : ${suivantsDe(c, p.id).length} suivant${suivantsDe(c, p.id).length > 1 ? 's' : ''} sur ${max}</li>`).join('');
  const promotions = siegesSansChampion(c).map((n) => {
    const suivants = c.personnages.filter((p) => p.siege === n && p.role === 'suivant' && p.etat === 'actif');
    return `<li><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> Joueur ${n} n'a plus de champion : ${suivants.map((p) => `<button type="button" class="secondaire mini-texte" ${action({ type: 'promouvoir', perso: p.id })}>Promouvoir ${echapper(p.nom)}</button>`).join(' ')} <span class="discret">(classe de champion tirée au hasard)</span></li>`;
  }).join('');
  return `<section><h3>Place de la garnison</h3>
    <p>${vivants.length} personnage${vivants.length > 1 ? 's' : ''} pour ${places} places. Une recrue se paie en Vivres : plus elle est forte, plus elle en demande. Un champion a ${max} suivants au plus.</p>
    ${promotions ? `<ul>${promotions}</ul>` : ''}
    <ul>${parChampion}</ul>
    <h4>Recrues proposées</h4>${recrues ? `<ul class="recrues">${recrues}</ul>` : '<p class="discret">Personne ne se présente.</p>'}
  </section>`;
}

function panneauCimetiere(etat, donnees) {
  const tombes = etat.campagne.cimetiere.map((m) => `<li><span class="pastille-siege" style="background: ${couleurSiege(m.siege)}"></span> <strong>${echapper(m.nom)}</strong> ${echapper(m.surnom ?? '')} · ${echapper(m.metier ?? '')}${m.role === 'champion' ? ', champion' : ''}<br>
    <span class="discret">${echapper(m.cause)}, mission ${m.mission} · ${m.missions ?? 0} mission${(m.missions ?? 0) > 1 ? 's' : ''}, ${m.abattus ?? 0} ennemi${(m.abattus ?? 0) > 1 ? 's' : ''} abattu${(m.abattus ?? 0) > 1 ? 's' : ''}${m.equipement?.length ? ` · équipement : ${m.equipement.map((id) => htmlObjet(donnees, id)).join(', ')}` : ''}</span></li>`).join('');
  return `<section><h3>Cimetière</h3>${tombes ? `<ul class="tombes">${tombes}</ul>` : '<p class="discret">Personne n\'y repose encore.</p>'}</section>`;
}

/** La chronique : relations avec les nations voisines, puis chaque saison, la plus récente en tête. */
function panneauChronique(etat, donnees) {
  const c = etat.campagne;
  const relations = donnees.monde.nations.map((n) => {
    const v = c.relations?.[n.id] ?? 0;
    return `${echapper(n.nom)} ${v > 0 ? '+' : ''}${v}`;
  }).join(' · ');
  const saisons = [...(c.chronique?.saisons ?? [])].reverse().map((k) => `<li><strong>${echapper(k.titre)}</strong><ul>${k.lignes.map((l) => `<li>${echapper(l)}</li>`).join('')}</ul></li>`).join('');
  return `<section><h3>Chronique</h3><p class="discret">Relations (de -3, guerre, à +3, alliance) : ${relations}</p>
    ${saisons ? `<ul class="chronique">${saisons}</ul>` : '<p class="discret">Rien d\'écrit pour l\'instant.</p>'}</section>`;
}

/** Le corps de l'écran de la ville. `quartier` : la zone ouverte (choix d'affichage). */
export function htmlVille(etat, donnees, quartier = null) {
  const panneaux = { Garnison: panneauGarnison, Cimetière: panneauCimetiere, Chronique: panneauChronique };
  const panneau = !quartier ? '' : (panneaux[quartier] ?? ((e, d) => panneauQuartier(e, d, quartier)))(etat, donnees);
  return `<section class="ville">${plan(etat, donnees, quartier)}${enTete(etat, donnees)}</section>${panneau}`;
}
