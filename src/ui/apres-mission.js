// Écran d'après-mission : un onglet par joueur (blessures graves, expérience et piste, choix,
// marché pour ses personnages), le récap pour tout le monde, le partage des ressources, puis la
// mission suivante. L'écran lit l'état et envoie des actions ; aucune règle ici. Les boutons portent leur
// action en JSON (data-action) ; app.js les écoute une seule fois sur le conteneur.

import { joueursDuGroupe, PALETTE } from '../render/couleurs.js';
import { htmlPiste, textePiste } from './piste.js';
import { htmlVille } from './ville.js';

const echapper = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const action = (a) => `data-action="${echapper(JSON.stringify(a))}"`;
const NOMS_STATS = { MV: 'MV', MEL: 'MÊL', TIR: 'TIR', FOR: 'FOR', ROB: 'ROB', PV: 'PV', INI: 'INI', ATT: 'ATT', SF: 'SF' };
const RESSOURCES = { B: 'Bois', P: 'Pierre', F: 'Fer', V: 'Vivres', R: 'Reliques' };
const ETAPES = [['joueurs', 'Onglets des joueurs'], ['recap', 'Récap'], ['partage', 'Partage des ressources'], ['marche', 'Marché'], ['ville', 'Ville']];

/** Couleur d'un siège de joueur. */
const couleurSiege = (n) => PALETTE[(Number(n) - 1) % PALETTE.length];

function nomPerso(etat, id) {
  const p = etat.campagne.personnages.find((k) => k.id === id) ?? etat.campagne.cimetiere.find((k) => k.id === id);
  if (!p) return echapper(id);
  return `<b class="nom-perso" style="--joueur-couleur: ${couleurSiege(p.siege)}">${echapper(p.nom)}</b>`;
}

/** Le siège d'un personnage, vivant ou mort pendant la mission. */
const siegeDe = (etat, id) => (etat.campagne.personnages.find((p) => p.id === id) ?? etat.campagne.cimetiere.find((p) => p.id === id))?.siege ?? null;
/** Filtre : tout le groupe (siege null) ou un seul joueur. */
const duSiege = (etat, siege) => (id) => siege == null || siegeDe(etat, id) === Number(siege);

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

function sectionBlessures(etat, donnees, siege = null, balise = 'h3') {
  const a = etat.apres;
  const garde = duSiege(etat, siege);
  const lignes = a.blessures.filter((b) => garde(b.perso)).map((b) => `<li>${nomPerso(etat, b.perso)} : D66 ${b.d66}, <strong>${echapper(b.nom)}</strong> <span class="discret">(${echapper(b.texte)})</span>${b.notes.length ? `<br><span class="detail">${echapper(b.notes.join(' ; '))}</span>` : ''}${b.issue === 'mort' ? ' <span class="mort">mort</span>' : b.issue === 'captif' ? ' <span class="captif">captif</span>' : ''}</li>`);
  if (siege == null) {
    for (const f of a.familiers) lignes.push(`<li>${echapper(f)}</li>`);
    for (const m of a.moments) lignes.push(`<li>${echapper(m)}</li>`);
  }
  const rancons = a.choix.filter((c) => c.type === 'rancon' && garde(c.perso));
  return `<section><${balise}>Blessures graves</${balise}>${lignes.length ? `<ul>${lignes.join('')}</ul>` : '<p class="discret">Personne n\'a été mis hors de combat.</p>'}${blocChoix(etat, rancons)}</section>`;
}

function sectionExperience(etat, donnees, siege = null, balise = 'h3') {
  const a = etat.apres;
  const garde = duSiege(etat, siege);
  const lignes = a.experience.filter((e) => garde(e.perso)).map((e) => {
    const p = etat.campagne.personnages.find((k) => k.id === e.perso);
    const progressions = a.progressions.filter((r) => r.perso === e.perso).map((r) => (r.case === 'capacite'
      ? `<li><span class="marque-capacite">Case de capacité ${r.numero}</span> (${r.xp} XP) : ${echapper(r.texte)}</li>`
      : `<li>Palier ${r.numero} (${r.xp} XP)${r.de ? ` · 2D6 ${r.de.join('+')} = ${r.de[0] + r.de[1]}` : ''} : ${echapper(r.texte)}</li>`)).join('');
    const choix = a.choix.filter((c) => c.perso === e.perso && c.type !== 'rancon');
    const traits = a.traitsGagnes.filter((t) => t.perso === e.perso).map((t) => `<li>Trait ${echapper(donnees.traits.find((k) => k.id === t.trait)?.nom)} (${echapper(t.raison)})${t.remplace ? `, à la place de ${echapper(donnees.traits.find((k) => k.id === t.remplace)?.nom)}` : ''}</li>`).join('');
    return `<div class="perso-xp">
      <p>${nomPerso(etat, e.perso)} <span class="discret">${echapper(p?.metier ?? '')}</span> · XP ${e.avant} → <strong>${e.apres}</strong> <span class="discret">(${e.gains.map((g) => `${echapper(g.raison)} +${g.xp}`).join(', ')})</span></p>
      ${p ? htmlPiste(donnees, p, e.apres, e.avant) : ''}
      ${progressions || traits ? `<ul>${progressions}${traits}</ul>` : ''}
      ${blocChoix(etat, choix)}
    </div>`;
  });
  return `<section><${balise}>Expérience et progression</${balise}>${lignes.join('') || '<p class="discret">Personne ne revient.</p>'}${balise === 'h3' ? `<p class="discret">Piste d'expérience : un jet de progression à chaque palier (bord épais). Suivants : ${textePiste(donnees, {})} Un champion a en plus ses cases de capacité (dorées) : ${textePiste(donnees, { capacites: [] }, 9)}</p>` : ''}</section>`;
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
  const controles = a.etape === 'partage' && total ? cles.map((k) => {
    const autres = cles.filter((o) => o !== k);
    const plusGros = autres.filter((o) => r[o] > 0).sort((p, q) => r[q] - r[p])[0];
    const plusPetit = autres.sort((p, q) => r[p] - r[q])[0];
    return `<span class="lot">${RESSOURCES[k]} <strong>${r[k] ?? 0}</strong>
      <button type="button" class="mini" ${r[k] > 0 ? action(deplacer(plusPetit, k)) : 'disabled'} title="Un lot de moins">−</button>
      <button type="button" class="mini" ${plusGros ? action(deplacer(k, plusGros)) : 'disabled'} title="Un lot de plus">+</button></span>`;
  }).join('') : cles.filter((k) => r[k]).map((k) => `${RESSOURCES[k]} ${r[k]}`).join(', ');
  const lieu = ex.lieu ? `<p>${ex.lieu.nombre} dés de ${ex.lieu.valeur} : <strong>${echapper(ex.lieu.nom)}</strong> <span class="discret">(${echapper(ex.lieu.texte)})</span>${ex.lieu.notes.length ? `<br><span class="detail">${echapper(ex.lieu.notes.join(' ; '))}</span>` : ''}</p>` : '<p class="discret">Aucun dé identique : pas de lieu particulier.</p>';
  const choix = a.etape === 'partage' ? a.choix.filter((c) => !c.perso && (c.type === 'objet' || (c.type === 'effets' && c.origine === ex.lieu?.nom))) : [];
  return `<section><h3>Exploration</h3>
    <p>Dés : ${des} · somme ${ex.somme}${relances ? ` <span class="discret">(${relances})</span>` : ''}</p>
    <p>${total} lot${total > 1 ? 's' : ''} de ${donnees.economie.exploration.valeurDuLot}${ex.lotsEnPlus ? ` (dont ${ex.lotsEnPlus} en plus)` : ''} : ${controles || 'rien'}</p>
    ${lieu}${blocChoix(etat, choix)}</section>`;
}

function sectionRecompense(etat) {
  const r = etat.apres.recompense;
  const choix = etat.apres.etape === 'partage' ? etat.apres.choix.filter((c) => !c.perso && c.type === 'effets' && c.origine === r.nom) : [];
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

function sectionMarche(etat, donnees, siege) {
  const a = etat.apres;
  const c = etat.campagne;
  const ferme = Boolean(a.termines[siege]);
  const vivants = c.personnages.filter((p) => p.etat === 'actif' && p.siege === Number(siege));
  const bourses = `<span class="bourse"><span class="pastille-siege" style="background: ${couleurSiege(siege)}"></span> Joueur ${siege} : <strong>${c.bourses[siege] ?? 0}</strong> écus</span>`;
  const choixPerso = (id) => `<select data-pour="${id}" ${ferme ? 'disabled' : ''}>${vivants.map((p) => `<option value="${p.id}">${echapper(p.nom)}</option>`).join('')}</select>`;
  const offres = vivants.length ? a.marche.offres.map((o) => `<li>${echapper(nomObjet(donnees, o.objet))} · <strong>${o.prix}</strong> écus <span class="discret">(${echapper(o.origine)})</span> pour ${choixPerso(o.id)} <button type="button" class="secondaire mini-texte" data-achat="${o.id}" ${ferme ? 'disabled' : ''}>Acheter</button></li>`).join('') : '';
  const ventes = vivants.map((p) => {
    const objets = p.equipement.filter((id) => donnees.armes.find((k) => k.id === id)?.type !== 'naturelle');
    if (!objets.length) return '';
    return `<li>${nomPerso(etat, p.id)} : ${objets.map((id) => `<button type="button" class="secondaire mini-texte" ${ferme ? 'disabled' : action({ type: 'vendre', perso: p.id, objet: id })}>${echapper(nomObjet(donnees, id))} (${Math.floor(prixObjet(donnees, id) * donnees.apresMission.marche.venteAuPrixDe)})</button>`).join(' ')}</li>`;
  }).join('');
  return `<section><h3>Marché <span class="discret">(pour ses personnages, avec sa bourse)</span></h3>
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

/** Ce qu'un joueur a acheté et vendu, pour le récap. */
function lignesEchanges(etat, donnees, siege) {
  const lignes = (etat.apres.echanges ?? []).filter((k) => siegeDe(etat, k.perso) === Number(siege))
    .map((k) => `<li>${nomPerso(etat, k.perso)} ${k.type === 'achat' ? 'achète' : 'vend'} ${echapper(nomObjet(donnees, k.objet))} (${k.prix} écus)</li>`).join('');
  return lignes ? `<section><h4>Marché</h4><ul>${lignes}</ul></section>` : '';
}

/** Les choix d'un joueur qui ne tiennent ni aux blessures ni à l'expérience. */
function autresChoix(etat, siege) {
  const a = etat.apres;
  const avecXp = new Set(a.experience.map((e) => e.perso));
  return blocChoix(etat, a.choix.filter((c) => c.perso && c.type !== 'rancon' && !avecXp.has(c.perso) && siegeDe(etat, c.perso) === Number(siege)));
}

/** L'écran entier. `onglet` : le joueur dont on montre l'onglet (en essai, tous sont ouverts). */
export function htmlApres(etat, donnees, { onglet = null } = {}) {
  const a = etat.apres;
  const sieges = a.sieges ?? [];
  const etapes = ETAPES.map(([id, nom]) => `<span class="etape ${a.etape === id ? 'active' : ''}">${nom}</span>`).join(' › ');
  let bouton;
  let corps;
  /** Barre d'onglets et bouton « Terminer » de l'onglet ouvert (onglets des joueurs et marché). */
  const ongletsDe = () => {
    const courant = sieges.includes(onglet) ? onglet : sieges.find((n) => !a.termines[n]) ?? sieges[0];
    const reste = a.choix.filter((c) => c.resolu == null && c.perso && siegeDe(etat, c.perso) === courant).length;
    const tete = a.termines[courant]
      ? `<button type="button" disabled>Joueur ${courant} a terminé</button>`
      : `<button type="button" ${reste ? 'disabled' : action({ type: 'terminer', siege: courant })}>${reste ? `Encore ${reste} choix à faire` : `Terminer l'onglet du joueur ${courant}`}</button>`;
    const attente = sieges.filter((n) => !a.termines[n]);
    const barre = `<nav class="onglets" aria-label="Onglets des joueurs">${sieges.map((n) => `<button type="button" class="onglet ${n === courant ? 'actif' : ''}" data-onglet="${n}" style="--joueur-couleur: ${couleurSiege(n)}"><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> Joueur ${n}${a.termines[n] ? ' ✔' : ''}</button>`).join('')}</nav>
      <p class="discret">Phase de test : tous les onglets sont ouverts. En partie à plusieurs, chaque joueur ne verra que le sien. En attente : ${attente.map((n) => `Joueur ${n}`).join(', ') || 'personne'}.</p>`;
    return { courant, tete, barre, finis: !attente.length };
  };
  if (a.etape === 'joueurs') {
    const { courant, tete, barre } = ongletsDe();
    bouton = tete;
    corps = `${barre}${sectionBlessures(etat, donnees, courant)}${sectionExperience(etat, donnees, courant)}${autresChoix(etat, courant)}`;
  } else if (a.etape === 'marche') {
    const { courant, tete, barre, finis } = ongletsDe();
    bouton = finis ? `<button type="button" ${action({ type: 'etape-suivante' })}>Aller en ville</button>` : tete;
    corps = `${barre}${sectionMarche(etat, donnees, courant)}`;
  } else if (a.etape === 'ville') {
    bouton = `<button type="button" ${action({ type: 'mission-suivante' })}>Partir en mission</button>`;
    corps = htmlVille(etat, donnees);
  } else if (a.etape === 'recap') {
    bouton = `<button type="button" ${action({ type: 'etape-suivante' })}>Passer au partage des ressources</button>`;
    const parJoueur = sieges.map((n) => `<section class="recap-siege" style="--joueur-couleur: ${couleurSiege(n)}"><h3><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> Joueur ${n}</h3>
      ${sectionBlessures(etat, donnees, n, 'h4')}${sectionExperience(etat, donnees, n, 'h4')}${lignesEchanges(etat, donnees, n)}</section>`).join('');
    const ensemble = [...a.familiers, ...a.moments].map((l) => `<li>${echapper(l)}</li>`).join('');
    corps = `${parJoueur}${ensemble ? `<section><h3>Pour tout le groupe</h3><ul>${ensemble}</ul></section>` : ''}${sectionExploration(etat, donnees)}${sectionRecompense(etat)}`;
  } else {
    const reste = a.choix.filter((c) => c.resolu == null).length;
    bouton = `<button type="button" ${reste ? 'disabled' : action({ type: 'etape-suivante' })}>${reste ? `Encore ${reste} choix à faire` : 'Valider le partage et ouvrir le marché'}</button>`;
    const autres = a.choix.filter((c) => !c.perso && c.type === 'effets' && ![a.recompense?.nom, a.exploration?.lieu?.nom].includes(c.origine));
    corps = `${sectionExploration(etat, donnees)}${sectionRecompense(etat)}${blocChoix(etat, autres)}${sectionPartage(etat, donnees)}`;
  }
  return `<header class="apres-tete">
      <h2>Après la mission ${a.numero} : ${a.victoire ? 'victoire' : 'défaite'}</h2>
      <p class="etapes">${etapes}</p>
      <div class="boutons">${bouton}</div>
    </header>
    ${corps}
    ${sectionCampagne(etat, donnees)}`;
}
