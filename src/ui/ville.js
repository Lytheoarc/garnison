// Écran de la ville (étape 10), dernier temps de l'après-mission : le niveau de Krähenfurt et ce qui
// manque pour le suivant, les quartiers et leurs bâtiments (construire, améliorer, annuler un
// chantier), la garnison et les recrues proposées comme suivants. L'écran lit l'état et envoie des
// actions ; les règles viennent du moteur (src/core/ville.js).

import { etatBatiment, batimentsV1, niveauSuivant, nomNiveau, placesDeGarnison, suivantsDe, texteRessources } from '../core/ville.js';
import { PALETTE } from '../render/couleurs.js';

const echapper = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const action = (a) => `data-action="${echapper(JSON.stringify(a))}"`;
const couleurSiege = (n) => PALETTE[(Number(n) - 1) % PALETTE.length];

function sectionNiveau(etat, donnees) {
  const c = etat.campagne;
  const v = c.ville;
  const retour = etat.apres.ville;
  const suivant = niveauSuivant(donnees, v);
  const faits = Object.values(v.batiments).filter((n) => n > 0).length;
  const lignes = [];
  if (retour?.finis.length) lignes.push(`Chantiers finis au retour : ${retour.finis.map((k) => `${echapper(donnees.batiments.find((b) => b.id === k.id)?.nom)}${k.niveau === 2 ? ' (niveau 2)' : ''}`).join(', ')}.`);
  if (retour && Object.keys(retour.production).length) lignes.push(`Production des bâtiments : ${texteRessources(retour.production)}.`);
  if (retour && retour.avant !== retour.apres) lignes.push(`<strong>La ville passe ${echapper(nomNiveau(donnees, retour.apres).toLowerCase())}.</strong>`);
  const stock = texteRessources(Object.fromEntries(Object.entries(c.stock).filter(([, n]) => n))) || 'vide';
  return `<section><h3>Krähenfurt · ${echapper(nomNiveau(donnees, v.niveau))}</h3>
    <p>${faits} bâtiment${faits > 1 ? 's' : ''}${suivant ? ` · ${echapper(suivant.nom)} : ${suivant.manque ? `encore ${suivant.manque} bâtiment${suivant.manque > 1 ? 's' : ''}` : 'assez de bâtiments'}${suivant.requis.length ? `, avec ${suivant.requis.map((r) => echapper(donnees.batiments.find((b) => b.id === r)?.nom ?? r)).join(' et ')}` : ''}` : ''}.</p>
    <p>Stock de la ville : ${stock}.</p>
    ${lignes.map((l) => `<p class="detail">${l}</p>`).join('')}
    <p class="discret">Un chantier se paie sur le stock et se termine au retour de la mission suivante.</p></section>`;
}

function sectionQuartiers(etat, donnees) {
  const c = etat.campagne;
  const parQuartier = new Map();
  for (const b of batimentsV1(donnees)) parQuartier.set(b.quartier, [...(parQuartier.get(b.quartier) ?? []), b.id]);
  const blocs = [...parQuartier].map(([quartier, ids]) => {
    const lignes = ids.map((id) => {
      const e = etatBatiment(donnees, c, id);
      const niveau = e.actuel ? `<span class="niveau-bat">niveau ${e.actuel}</span>` : '';
      let geste = '';
      if (e.chantier) geste = e.chantier.lance === c.numero ? `<button type="button" class="secondaire mini-texte" ${action({ type: 'annuler-chantier', batiment: id })}>Annuler le chantier</button>` : '';
      else if (e.prochain) geste = `<button type="button" class="secondaire mini-texte" ${e.possible ? action({ type: 'construire', batiment: id }) : 'disabled'} title="${echapper(e.raison ?? '')}">${e.prochain === 1 ? 'Construire' : 'Améliorer'} · ${echapper(texteRessources(e.cout))}</button>`;
      const etatTexte = e.chantier ? `en chantier (niveau ${e.chantier.niveau})` : e.prochain && !e.possible ? e.raison : '';
      return `<li class="${e.actuel ? 'bati' : ''}"><strong>${echapper(e.nom)}</strong> ${niveau} ${geste}
        ${e.effet ? `<br><span class="discret">${e.prochain === 1 ? '' : 'Niveau 2 : '}${echapper(e.effet)}</span>` : ''}${etatTexte ? `<br><span class="detail">${echapper(etatTexte)}</span>` : ''}</li>`;
    }).join('');
    return `<div class="quartier"><h4>${echapper(quartier)}</h4><ul>${lignes}</ul></div>`;
  }).join('');
  return `<section><h3>Quartiers</h3><div class="quartiers">${blocs}</div></section>`;
}

function sectionGarnison(etat, donnees) {
  const c = etat.campagne;
  const vivants = c.personnages.filter((p) => p.etat === 'actif' || p.etat === 'captif');
  const places = placesDeGarnison(donnees, c.ville);
  const champions = c.personnages.filter((p) => p.role === 'champion' && p.etat === 'actif');
  const max = donnees.economie.garnison.suivantsParChampion;
  const libres = champions.filter((p) => suivantsDe(c, p.id).length < max);
  const recrues = (c.garnison ?? []).map((r) => {
    const choix = libres.length && vivants.length < places
      ? libres.map((p) => `<button type="button" class="secondaire mini-texte" ${action({ type: 'recruter', recrue: r.id, champion: p.id })} style="border-color: ${couleurSiege(p.siege)}">Suivant de ${echapper(p.nom)}</button>`).join(' ')
      : '<span class="discret">aucun champion ne peut le prendre</span>';
    return `<li><strong>${echapper(r.nom)}</strong> ${echapper(r.surnom)} · ${echapper(r.metier)} · ${['MV', 'MEL', 'TIR', 'FOR', 'ROB', 'INI', 'SF'].map((k) => `${k === 'MEL' ? 'MÊL' : k} ${r.profil[k]}`).join(' ')}<br>${choix}</li>`;
  }).join('');
  const parChampion = champions.map((p) => `<li><span class="pastille-siege" style="background: ${couleurSiege(p.siege)}"></span> ${echapper(p.nom)} : ${suivantsDe(c, p.id).length} suivant${suivantsDe(c, p.id).length > 1 ? 's' : ''} sur ${max}</li>`).join('');
  return `<section><h3>Garnison et suivants</h3>
    <p>${vivants.length} personnage${vivants.length > 1 ? 's' : ''} pour ${places} places.</p>
    <ul>${parChampion}</ul>
    <h4>Recrues proposées</h4>${recrues ? `<ul class="recrues">${recrues}</ul>` : '<p class="discret">Personne ne se présente.</p>'}
  </section>`;
}

/** Le corps de l'écran de la ville. */
export function htmlVille(etat, donnees) {
  return `${sectionNiveau(etat, donnees)}${sectionQuartiers(etat, donnees)}${sectionGarnison(etat, donnees)}`;
}
