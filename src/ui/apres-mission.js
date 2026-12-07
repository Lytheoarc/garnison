// Écran d'après-mission : le bilan (blessures graves, expérience et progression, exploration,
// récompense ou revers, avec les choix à faire), le partage du butin, le marché, puis la mission
// suivante. L'écran lit l'état et envoie des actions ; aucune règle ici. Les boutons portent leur
// action en JSON (data-action) ; app.js les écoute une seule fois sur le conteneur.

import { joueursDuGroupe, PALETTE } from '../render/couleurs.js';
import { htmlPiste, textePiste } from './piste.js';

const echapper = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const action = (a) => `data-action="${echapper(JSON.stringify(a))}"`;
const NOMS_STATS = { MV: 'MV', MEL: 'MÊL', TIR: 'TIR', FOR: 'FOR', ROB: 'ROB', PV: 'PV', INI: 'INI', ATT: 'ATT', SF: 'SF' };
const RESSOURCES = { B: 'Bois', P: 'Pierre', F: 'Fer', V: 'Vivres', R: 'Reliques' };
const ETAPES = [['bilan', 'Bilan'], ['partage', 'Partage'], ['marche', 'Marché']];

/** Couleur d'un siège de joueur. */
const couleurSiege = (n) => PALETTE[(Number(n) - 1) % PALETTE.length];

function nomPerso(etat, id) {
  const p = etat.campagne.personnages.find((k) => k.id === id) ?? etat.campagne.cimetiere.find((k) => k.id === id);
  if (!p) return echapper(id);
  return `<b class="nom-perso" style="--joueur-couleur: ${couleurSiege(p.siege)}">${echapper(p.nom)}</b>`;
}

const nomObjet = (donnees, id) => donnees.armes.find((a) => a.id === id)?.nom ?? donnees.armures.find((a) => a.id === id)?.nom ?? donnees.familiers.find((f) => f.id === id)?.nom ?? id;
const prixObjet = (donnees, id) => donnees.armes.find((a) => a.id === id)?.prix ?? donnees.armures.find((a) => a.id === id)?.prix ?? 0;

/** Les choix d'un type ou d'un personnage, faits ou à faire. */
function blocChoix(etat, choix) {
  if (!choix.length) return '';
  return choix.map((c) => {
    if (c.resolu != null) {
      const o = c.options.find((k) => String(k.valeur) === String(c.resolu));
      return `<div class="choix-fait">✔ ${echapper(c.titre)} : <strong>${echapper(o?.libelle ?? c.resolu)}</strong>${c.notes?.length ? ` <span class="discret">(${echapper(c.notes.join(' ; '))})</span>` : ''}</div>`;
    }
    const boutons = c.options.map((o) => `<button type="button" class="secondaire option" ${action({ type: 'resoudre', choix: c.id, option: o.valeur })}>${echapper(o.libelle)}</button>`).join('');
    return `<div class="choix-a-faire"><p><strong>${echapper(c.titre)}</strong></p><div class="options">${boutons}</div></div>`;
  }).join('');
}

function sectionBlessures(etat, donnees) {
  const a = etat.apres;
  const lignes = a.blessures.map((b) => `<li>${nomPerso(etat, b.perso)} : D66 ${b.d66}, <strong>${echapper(b.nom)}</strong> <span class="discret">(${echapper(b.texte)})</span>${b.notes.length ? `<br><span class="detail">${echapper(b.notes.join(' ; '))}</span>` : ''}${b.issue === 'mort' ? ' <span class="mort">mort</span>' : b.issue === 'captif' ? ' <span class="captif">captif</span>' : ''}</li>`);
  for (const f of a.familiers) lignes.push(`<li>${echapper(f)}</li>`);
  for (const m of a.moments) lignes.push(`<li>${echapper(m)}</li>`);
  const rancons = a.choix.filter((c) => c.type === 'rancon');
  return `<section><h3>Blessures graves</h3>${lignes.length ? `<ul>${lignes.join('')}</ul>` : '<p class="discret">Personne n\'a été mis hors de combat.</p>'}${blocChoix(etat, rancons)}</section>`;
}

function sectionExperience(etat, donnees) {
  const a = etat.apres;
  const lignes = a.experience.map((e) => {
    const p = etat.campagne.personnages.find((k) => k.id === e.perso);
    const progressions = a.progressions.filter((r) => r.perso === e.perso).map((r) => (r.case === 'capacite'
      ? `<li><span class="marque-capacite">Case de capacité ${r.numero}</span> (${r.xp} XP) : ${echapper(r.texte)}</li>`
      : `<li>Palier ${r.numero} (${r.xp} XP)${r.de ? ` · 2D6 ${r.de.join('+')} = ${r.de[0] + r.de[1]}` : ''} : ${echapper(r.texte)}</li>`)).join('');
    const choix = a.choix.filter((c) => c.perso === e.perso && ['capacite', 'competence', 'stat', 'classe'].includes(c.type));
    const traits = a.traitsGagnes.filter((t) => t.perso === e.perso).map((t) => `<li>Trait ${echapper(donnees.traits.find((k) => k.id === t.trait)?.nom)} (${echapper(t.raison)})${t.remplace ? `, à la place de ${echapper(donnees.traits.find((k) => k.id === t.remplace)?.nom)}` : ''}</li>`).join('');
    return `<div class="perso-xp">
      <p>${nomPerso(etat, e.perso)} <span class="discret">${echapper(p?.metier ?? '')}</span> · XP ${e.avant} → <strong>${e.apres}</strong> <span class="discret">(${e.gains.map((g) => `${echapper(g.raison)} +${g.xp}`).join(', ')})</span></p>
      ${p ? htmlPiste(donnees, p, e.apres, e.avant) : ''}
      ${progressions || traits ? `<ul>${progressions}${traits}</ul>` : ''}
      ${blocChoix(etat, choix)}
    </div>`;
  });
  return `<section><h3>Expérience et progression</h3>${lignes.join('') || '<p class="discret">Personne ne revient.</p>'}<p class="discret">Piste d'expérience : un jet de progression à chaque palier (bord épais). Suivants : ${textePiste(donnees, {})} Un champion a en plus ses cases de capacité (dorées) : ${textePiste(donnees, { capacites: [] }, 9)}</p></section>`;
}

function sectionExploration(etat, donnees) {
  const a = etat.apres;
  const ex = a.exploration;
  if (!ex || !ex.des.length) return '<section><h3>Exploration</h3><p class="discret">Personne n\'est resté debout pour fouiller les lieux.</p></section>';
  const des = ex.des.map((d) => `<span class="de-explo" title="${d.perso ? echapper(etat.campagne.personnages.find((p) => p.id === d.perso)?.nom ?? '') : d.victoire ? 'dé de la victoire' : 'dé du plan'}">${d.de}</span>`).join('');
  const relances = ex.relances.map((r) => `${nomPerso(etat, r.perso)} relance un ${r.avant} : ${r.apres}`).join(' ; ');
  const total = ex.lots + ex.lotsEnPlus;
  const cles = donnees.economie.exploration.ressourcesAuChoix;
  const r = ex.repartition ?? {};
  const deplacer = (vers, de) => {
    const n = { ...r };
    n[vers] += 1;
    n[de] -= 1;
    return { type: 'lots', repartition: n };
  };
  const controles = a.etape === 'bilan' && total ? cles.map((k) => {
    const autres = cles.filter((o) => o !== k);
    const plusGros = autres.filter((o) => r[o] > 0).sort((p, q) => r[q] - r[p])[0];
    const plusPetit = autres.sort((p, q) => r[p] - r[q])[0];
    return `<span class="lot">${RESSOURCES[k]} <strong>${r[k] ?? 0}</strong>
      <button type="button" class="mini" ${r[k] > 0 ? action(deplacer(plusPetit, k)) : 'disabled'} title="Un lot de moins">−</button>
      <button type="button" class="mini" ${plusGros ? action(deplacer(k, plusGros)) : 'disabled'} title="Un lot de plus">+</button></span>`;
  }).join('') : cles.filter((k) => r[k]).map((k) => `${RESSOURCES[k]} ${r[k]}`).join(', ');
  const lieu = ex.lieu ? `<p>${ex.lieu.nombre} dés de ${ex.lieu.valeur} : <strong>${echapper(ex.lieu.nom)}</strong> <span class="discret">(${echapper(ex.lieu.texte)})</span>${ex.lieu.notes.length ? `<br><span class="detail">${echapper(ex.lieu.notes.join(' ; '))}</span>` : ''}</p>` : '<p class="discret">Aucun dé identique : pas de lieu particulier.</p>';
  const choix = a.choix.filter((c) => c.type === 'objet' || (c.type === 'effets' && c.origine === ex.lieu?.nom));
  return `<section><h3>Exploration</h3>
    <p>Dés : ${des} · somme ${ex.somme}${relances ? ` <span class="discret">(${relances})</span>` : ''}</p>
    <p>${total} lot${total > 1 ? 's' : ''} de ${donnees.economie.exploration.valeurDuLot}${ex.lotsEnPlus ? ` (dont ${ex.lotsEnPlus} en plus)` : ''} : ${controles || 'rien'}</p>
    ${lieu}${blocChoix(etat, choix)}</section>`;
}

function sectionRecompense(etat) {
  const r = etat.apres.recompense;
  const choix = etat.apres.choix.filter((c) => c.type === 'effets' && (c.origine === r.nom || c.origine === 'Artisan'));
  return `<section><h3>Récompense ou revers</h3><p>2D6 ${r.des.join('+')} = ${r.total} : <strong>${echapper(r.nom)}</strong> <span class="discret">(${echapper(r.texte)})</span>${r.notes.length ? `<br><span class="detail">${echapper(r.notes.join(' ; '))}</span>` : ''}</p>${blocChoix(etat, choix)}${etat.apres.notes.map((n) => `<p class="detail">${echapper(n)}</p>`).join('')}</section>`;
}

function sectionPartage(etat, donnees) {
  const a = etat.apres;
  const noms = joueursDuGroupe(etat);
  const nomSiege = (n) => [...noms.values()].find((j) => j.numero === Number(n))?.nom ?? `Joueur ${n}`;
  const sieges = Object.keys(a.partage);
  const lignesButin = a.butin.lignes.map((l) => `<li>${echapper(l.texte)} : ${l.ecus} écus</li>`).join('');
  const parts = sieges.map((n) => {
    const autres = sieges.filter((o) => o !== n);
    const donneur = autres.filter((o) => a.partage[o] > 0).sort((p, q) => a.partage[q] - a.partage[p])[0];
    const receveur = autres.sort((p, q) => a.partage[p] - a.partage[q])[0];
    const boutons = a.etape === 'partage' && autres.length ? `
      <button type="button" class="mini" ${a.partage[n] > 0 && receveur ? action({ type: 'partager', de: n, vers: receveur, ecus: 1 }) : 'disabled'} title="Donner un écu">−</button>
      <button type="button" class="mini" ${donneur ? action({ type: 'partager', de: donneur, vers: n, ecus: 1 }) : 'disabled'} title="Prendre un écu">+</button>` : '';
    return `<li><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> ${echapper(nomSiege(n))} : <strong>${a.partage[n]}</strong> écus ${boutons}</li>`;
  }).join('');
  const vivants = etat.campagne.personnages.filter((p) => p.etat === 'actif' || p.etat === 'captif');
  const objets = a.objets.map((o) => {
    const choixPerso = vivants.filter((p) => o.genre !== 'familier' || !p.familier || o.attribue === p.id)
      .map((p) => `<option value="${p.id}" ${o.attribue === p.id ? 'selected' : ''}>${echapper(p.nom)}</option>`).join('');
    return `<li>${echapper(nomObjet(donnees, o.objet))} <span class="discret">(${echapper(o.origine)})</span>
      <select data-modele="${echapper(JSON.stringify({ type: 'attribuer', objet: o.id }))}" data-champ="perso"><option value="">à la réserve</option>${choixPerso}</select></li>`;
  }).join('');
  return `<section><h3>Butin et partage</h3>
    <p><strong>${a.butin.ecus} écus</strong> à partager entre les joueurs.</p>${lignesButin ? `<ul>${lignesButin}</ul>` : ''}
    ${sieges.length ? `<ul class="parts">${parts}</ul>` : ''}
    ${a.objets.length ? `<h4>Objets trouvés</h4><ul class="objets">${objets}</ul><p class="discret">Un objet laissé à la réserve attend en ville (étape 10).</p>` : '<p class="discret">Aucun objet trouvé.</p>'}
  </section>`;
}

function sectionMarche(etat, donnees) {
  const a = etat.apres;
  const c = etat.campagne;
  const vivants = c.personnages.filter((p) => p.etat === 'actif');
  const bourses = Object.entries(c.bourses).map(([n, v]) => `<span class="bourse"><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> Joueur ${n} : <strong>${v}</strong> écus</span>`).join(' ');
  const choixPerso = (id) => `<select data-pour="${id}">${vivants.map((p) => `<option value="${p.id}">${echapper(p.nom)} (J${p.siege})</option>`).join('')}</select>`;
  const offres = a.marche.offres.map((o) => `<li>${echapper(nomObjet(donnees, o.objet))} · <strong>${o.prix}</strong> écus <span class="discret">(${echapper(o.origine)})</span> pour ${choixPerso(o.id)} <button type="button" class="secondaire mini-texte" data-achat="${o.id}">Acheter</button></li>`).join('');
  const ventes = vivants.map((p) => {
    const objets = p.equipement.filter((id) => donnees.armes.find((k) => k.id === id)?.type !== 'naturelle');
    if (!objets.length) return '';
    return `<li>${nomPerso(etat, p.id)} : ${objets.map((id) => `<button type="button" class="secondaire mini-texte" ${action({ type: 'vendre', perso: p.id, objet: id })}>${echapper(nomObjet(donnees, id))} (${Math.floor(prixObjet(donnees, id) * donnees.apresMission.marche.venteAuPrixDe)})</button>`).join(' ')}</li>`;
  }).join('');
  return `<section><h3>Marché</h3>
    <p>${bourses}</p>
    ${offres ? `<ul class="offres">${offres}</ul>` : '<p class="discret">Le marché n\'a plus rien à vendre.</p>'}
    <h4>Vendre (moitié prix)</h4><ul class="ventes">${ventes}</ul>
  </section>`;
}

function sectionCampagne(etat, donnees) {
  const c = etat.campagne;
  const stock = Object.entries(c.stock).filter(([, v]) => v).map(([k, v]) => `${v} ${RESSOURCES[k]}`).join(', ') || 'vide';
  const attente = c.enAttente.slice(-6).map((e) => `<li>${echapper(e.texte)}</li>`).join('');
  return `<section class="campagne"><h3>Ville et campagne</h3>
    <p>Stock de la ville : ${stock}.${c.recrues ? ` ${c.recrues} recrue${c.recrues > 1 ? 's' : ''} attend${c.recrues > 1 ? 'ent' : ''} la garnison.` : ''}${c.reserve.length ? ` Réserve : ${c.reserve.map((id) => echapper(nomObjet(donnees, id))).join(', ')}.` : ''}</p>
    ${c.cimetiere.length ? `<p>Cimetière : ${c.cimetiere.map((m) => `${echapper(m.nom)} <span class="discret">(${echapper(m.cause)}, mission ${m.mission})</span>`).join(', ')}.</p>` : ''}
    ${attente ? `<p class="discret">Noté pour la ville et la carte (étapes 10 et 11) :</p><ul class="discret">${attente}</ul>` : ''}
  </section>`;
}

/** L'écran entier. */
export function htmlApres(etat, donnees) {
  const a = etat.apres;
  const reste = a.choix.filter((c) => c.resolu == null).length;
  const etapes = ETAPES.map(([id, nom]) => `<span class="etape ${a.etape === id ? 'active' : ''}">${nom}</span>`).join(' › ');
  let bouton;
  if (a.etape === 'bilan') bouton = `<button type="button" ${reste ? 'disabled' : action({ type: 'etape-suivante' })}>${reste ? `Encore ${reste} choix à faire` : 'Passer au partage'}</button>`;
  else if (a.etape === 'partage') bouton = `<button type="button" ${action({ type: 'etape-suivante' })}>Valider le partage et ouvrir le marché</button>`;
  else bouton = `<button type="button" ${action({ type: 'mission-suivante' })}>Mission suivante</button>`;
  const autres = a.choix.filter((c) => c.type === 'effets' && ![a.recompense?.nom, a.exploration?.lieu?.nom, 'Artisan'].includes(c.origine));
  const corps = a.etape === 'bilan'
    ? `${sectionBlessures(etat, donnees)}${sectionExperience(etat, donnees)}${sectionExploration(etat, donnees)}${sectionRecompense(etat)}${blocChoix(etat, autres)}`
    : a.etape === 'partage' ? sectionPartage(etat, donnees) : `${sectionPartage(etat, donnees)}${sectionMarche(etat, donnees)}`;
  return `<header class="apres-tete">
      <h2>Après la mission ${a.numero} : ${a.victoire ? 'victoire' : 'défaite'}</h2>
      <p class="etapes">${etapes}</p>
      <div class="boutons">${bouton}</div>
    </header>
    ${corps}
    ${sectionCampagne(etat, donnees)}`;
}
