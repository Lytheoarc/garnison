// Écran d'après-mission : un onglet par joueur (blessures graves, expérience et piste, choix,
// marché pour ses personnages), le récap pour tout le monde, le partage des ressources, puis la
// mission suivante. L'écran lit l'état et envoie des actions ; aucune règle ici. Les boutons portent leur
// action en JSON (data-action) ; app.js les écoute une seule fois sur le conteneur.

import { joueursDuGroupe, PALETTE } from '../render/couleurs.js';
import { nomDuSiege } from '../core/sieges.js';
import { htmlPiste, textePiste } from './piste.js';
import { htmlVille } from './ville.js';
import { info, ICONE } from './forme.js';
import { htmlObjet, nomObjet } from './objets.js';
import { catalogue, verrouMarchandise, siegesSansChampion, prixEnVille, qualiteEnVente, familiersEnVente } from '../core/ville.js';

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

const prixObjet = (donnees, id) => donnees.armes.find((a) => a.id === id)?.prix ?? donnees.armures.find((a) => a.id === id)?.prix ?? (donnees.objets ?? []).find((o) => o.id === id)?.prix ?? 0;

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
  // Les lots tombent au hasard sur les ressources : le groupe ne choisit pas et ne voit pas de dés (décision du 7 décembre, 20 h 07).
  const valeur = donnees.economie.exploration.valeurDuLot;
  const gains = Object.entries(ex.repartition ?? {}).filter(([, n]) => n).map(([k, n]) => `${n * valeur} ${RESSOURCES[k]}`).join(', ');
  const lieu = ex.lieu ? `<p>Le groupe découvre : <strong>${echapper(ex.lieu.nom)}</strong> <span class="discret">(${echapper(ex.lieu.texte)})</span>${ex.lieu.notes.length ? `<br><span class="detail">${echapper(ex.lieu.notes.join(' ; '))}</span>` : ''}</p>` : '';
  const choix = a.etape === 'partage' ? a.choix.filter((c) => !c.perso && (c.type === 'objet' || (c.type === 'effets' && c.origine === ex.lieu?.nom))) : [];
  return `<section><h3>Exploration</h3>
    <p>${gains ? `Vous avez gagné ${gains}, versés au stock de la ville.` : 'Rien de plus à rapporter.'}</p>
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
    return `<li>${htmlObjet(donnees, o.objet)} <span class="discret">(${echapper(o.origine)})</span>
      <select data-modele="${echapper(JSON.stringify({ type: 'attribuer', objet: o.id }))}" data-champ="perso"><option value="">à la réserve</option>${choixPerso}</select></li>`;
  }).join('');
  return `<section><h3>Butin et partage</h3>
    <p><strong>${a.butin.ecus} écus</strong> à partager entre les joueurs.</p>${lignesButin ? `<ul>${lignesButin}</ul>` : ''}
    ${sieges.length ? `<ul class="parts">${parts}</ul>` : ''}
    ${a.objets.length ? `<h4>Objets trouvés</h4><ul class="objets">${objets}</ul><p class="discret">Un objet laissé à la réserve attend en ville (étape 10).</p>` : '<p class="discret">Aucun objet trouvé.</p>'}
  </section>`;
}

const RAYONS = [
  ['Armes de corps à corps', (o) => o.genre === 'arme' && o.type === 'mêlée'],
  ['Armes de tir', (o) => o.genre === 'arme' && o.type === 'tir'],
  ['Armures et boucliers', (o) => o.genre === 'armure'],
  ['Objets', (o) => o.genre === 'objet'],
];

/** Le marché d'un joueur : tout le catalogue, grisé là où il manque un bâtiment, les offres rares du retour, la réserve. */
function sectionMarche(etat, donnees, siege) {
  const a = etat.apres;
  const c = etat.campagne;
  const ferme = Boolean(a.termines[siege]);
  const vivants = c.personnages.filter((p) => p.etat === 'actif' && p.siege === Number(siege));
  const bourse = c.bourses[siege] ?? 0;
  const pour = vivants.length
    ? `<label>Acheter pour <select data-pour="marche" ${ferme ? 'disabled' : ''}>${vivants.map((p) => `<option value="${p.id}">${echapper(p.nom)}</option>`).join('')}</select></label>`
    : '<span class="discret">aucun personnage pour acheter</span>';
  const bouton = (modele, prix, texte = 'Acheter') => `<button type="button" class="secondaire mini-texte" data-achat="${echapper(JSON.stringify(modele))}" ${ferme || !vivants.length || prix > bourse ? 'disabled' : ''} title="${prix > bourse ? `Il manque ${prix - bourse} écus` : ''}">${texte}${prix ? ` · ${prix} écus` : ''}</button>`;
  const offres = a.marche.offres.map((o) => `<li>${htmlObjet(donnees, o.objet)} <span class="discret">(${echapper(o.origine)})</span> ${bouton({ type: 'acheter', offre: o.id }, o.prix)}</li>`).join('');
  const ligne = (o) => {
    const prix = prixEnVille(donnees, c, o);
    const verrou = verrouMarchandise(donnees, c, o);
    if (verrou) return `<li class="verrou">${htmlObjet(donnees, o.id)} · ${prix} écus <span class="detail">${echapper(verrou)}</span></li>`;
    const rarete = typeof o.rarete === 'number' ? ` <span class="rarete">${String(o.vendu_par).endsWith(':2') ? 'très rare' : 'rare'}</span>` : '';
    // Forge niveau 2 : la même arme, de qualité (+1 pour toucher), au double du prix.
    const qualite = qualiteEnVente(donnees, c, o) ? ` ${bouton({ type: 'acheter', objet: o.id, qualite: true }, prixEnVille(donnees, c, o, { qualite: true }), 'De qualité')}` : '';
    return `<li>${htmlObjet(donnees, o.id)}${rarete}${prix < o.prix ? ' <span class="rarete">remise</span>' : ''} ${bouton({ type: 'acheter', objet: o.id }, prix)}${qualite}</li>`;
  };
  const familiers = familiersEnVente(donnees, c).map((f) => `<li>${echapper(f.nom)} <span class="discret">(familier)</span> ${bouton({ type: 'acheter-familier', familier: f.id }, f.prix)}</li>`).join('');
  const tout = catalogue(donnees);
  const rayons = RAYONS.map(([titre, garde]) => `<div class="rayon"><h4>${titre}</h4><ul>${tout.filter(garde).map(ligne).join('')}</ul></div>`).join('');
  const reserve = c.reserve.map((id) => `<li>${htmlObjet(donnees, id)} ${bouton({ type: 'prendre', objet: id }, 0, 'Prendre')}</li>`).join('');
  const ventes = vivants.map((p) => {
    const objets = p.equipement.filter((id) => donnees.armes.find((k) => k.id === id)?.type !== 'naturelle');
    if (!objets.length) return '';
    return `<li>${nomPerso(etat, p.id)} : ${objets.map((id) => `<button type="button" class="secondaire mini-texte" ${ferme ? 'disabled' : action({ type: 'vendre', perso: p.id, objet: id })} title="${echapper(nomObjet(donnees, id))}">${echapper(nomObjet(donnees, id))} (${Math.floor(prixObjet(donnees, id) * donnees.apresMission.marche.venteAuPrixDe)})</button>`).join(' ')}</li>`;
  }).join('');
  return `<section><h3>Marché <span class="discret">(pour ses personnages, avec sa bourse ; survolez un objet pour voir ce qu'il fait)</span></h3>
    <p><span class="bourse"><span class="pastille-siege" style="background: ${couleurSiege(siege)}"></span> ${echapper(nomDuSiege(etat, siege))} : <strong>${bourse}</strong> écus</span> · ${pour}</p>
    ${offres ? `<h4>Offres du retour</h4><ul class="offres">${offres}</ul>` : ''}
    <div class="rayons">${rayons}</div>
    ${familiers ? `<h4>Familiers en vente</h4><ul>${familiers}</ul>` : ''}
    ${reserve ? `<h4>Réserve de la ville <span class="discret">(gratuit)</span></h4><ul>${reserve}</ul>` : ''}
    <h4>Vendre (moitié prix)</h4><ul class="ventes">${ventes}</ul>
  </section>`;
}

/** Ce qu'un joueur a acheté et vendu, pour le récap. */
function lignesEchanges(etat, donnees, siege) {
  const lignes = (etat.apres.echanges ?? []).filter((k) => siegeDe(etat, k.perso) === Number(siege))
    .map((k) => `<li>${nomPerso(etat, k.perso)} ${k.type === 'achat' ? 'achète' : 'vend'} ${htmlObjet(donnees, k.objet)} (${k.prix} écus)</li>`).join('');
  return lignes ? `<section><h4>Marché</h4><ul>${lignes}</ul></section>` : '';
}

/** Les choix d'un joueur qui ne tiennent ni aux blessures ni à l'expérience. */
function autresChoix(etat, siege) {
  const a = etat.apres;
  const avecXp = new Set(a.experience.map((e) => e.perso));
  return blocChoix(etat, a.choix.filter((c) => c.perso && c.type !== 'rancon' && !avecXp.has(c.perso) && siegeDe(etat, c.perso) === Number(siege)));
}

/** Un joueur dont le champion est mort promeut un de ses suivants (aussi possible en ville). */
export function blocPromotion(etat, siege) {
  const c = etat.campagne;
  if (!siegesSansChampion(c).includes(Number(siege))) return '';
  const suivants = c.personnages.filter((p) => p.siege === Number(siege) && p.role === 'suivant' && p.etat === 'actif');
  if (!suivants.length) return '';
  return `<section class="promotion"><h3>Le champion du joueur ${siege} est mort</h3>
    <p>Un de ses suivants peut devenir le nouveau champion : il reçoit une classe de champion tirée au hasard, avec ses capacités, et les autres suivants le suivent. En ville, un suivant disponible de la garnison peut aussi être promu.</p>
    <div class="options">${suivants.map((p) => `<button type="button" class="secondaire option" ${action({ type: 'promouvoir', perso: p.id, siege: Number(siege) })}>Promouvoir ${echapper(p.nom)} (${echapper(p.metier)}, ${p.xp} XP)</button>`).join('')}</div></section>`;
}

/**
 * Au retour de la mission : objectif secondaire, événement du chemin du retour, saison qui change,
 * nouvelles de la ville, événement de ville ou grand événement, chacun sous son icône.
 */
function sectionRetour(etat) {
  const a = etat.apres;
  const lignes = [];
  const o = a.objectifSecondaire;
  if (o) lignes.push(`<p>${info(ICONE.objectif, `<strong>Objectif secondaire, ${echapper(o.nom)}</strong> : ${o.reussi ? 'rempli' : 'manqué'}${o.reussi && o.notes.length ? ` · ${echapper(o.notes.join(' ; '))}, +1 XP chacun` : ''}`)}</p>`);
  if (a.saison) lignes.push(`<p>${info(a.saison.icone || ICONE.nouvelle, `<strong>Changement de saison</strong> : ${echapper(a.saison.fin)} › ${echapper(a.saison.debut)}`)}</p>`);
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
export function htmlApres(etat, donnees, { onglet = null, quartier = null, moi = null, noms = null } = {}) {
  const a = etat.apres;
  const sieges = a.sieges ?? [];
  const nom = (n) => echapper(noms?.[n] ?? nomDuSiege(etat, n));
  const etapes = ETAPES.map(([id, nom]) => `<span class="etape ${a.etape === id ? 'active' : ''}">${nom}</span>`).join(' › ');
  let bouton;
  let corps;
  /** Barre d'onglets et bouton « Terminer » de l'onglet ouvert (onglets des joueurs et marché). */
  const ongletsDe = () => {
    // En partie à plusieurs, chacun n'ouvre que ses onglets ; les autres montrent seulement où ils en sont.
    const ouverts = sieges.filter((n) => !moi || moi.includes(n));
    const courant = ouverts.includes(onglet) ? onglet : ouverts.find((n) => !a.termines[n]) ?? ouverts[0] ?? null;
    const reste = a.choix.filter((c) => c.resolu == null && c.perso && siegeDe(etat, c.perso) === courant).length;
    const tete = courant == null
      ? '<button type="button" disabled>Pas de siège : prends-en un dans le salon</button>'
      : a.termines[courant]
        ? `<button type="button" disabled>${nom(courant)} a terminé</button>`
        : `<button type="button" ${reste ? 'disabled' : action({ type: 'terminer', siege: courant })}>${reste ? `Encore ${reste} choix à faire` : `Terminer l'onglet de ${nom(courant)}`}</button>`;
    const attente = sieges.filter((n) => !a.termines[n]);
    const ferme = (n) => !ouverts.includes(n);
    const barre = `<nav class="onglets" aria-label="Onglets des joueurs">${sieges.map((n) => `<button type="button" class="onglet ${n === courant ? 'actif' : ''}" data-onglet="${n}" ${ferme(n) ? `disabled title="Onglet de ${nom(n)}"` : ''} style="--joueur-couleur: ${couleurSiege(n)}"><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> ${nom(n)}${a.termines[n] ? ' ✔' : ''}</button>`).join('')}</nav>
      <p class="discret">${moi ? 'Chacun termine son onglet.' : 'Partie locale : tous les onglets sont ouverts.'} En attente : ${attente.map(nom).join(', ') || 'personne'}.</p>`;
    return { courant, tete, barre, finis: !attente.length };
  };
  if (a.etape === 'joueurs') {
    const { courant, tete, barre } = ongletsDe();
    bouton = tete;
    corps = courant == null ? barre : `${barre}${blocPromotion(etat, courant)}${sectionBlessures(etat, donnees, courant)}${sectionExperience(etat, donnees, courant)}${autresChoix(etat, courant)}`;
  } else if (a.etape === 'marche') {
    const { courant, tete, barre, finis } = ongletsDe();
    bouton = finis ? `<button type="button" ${action({ type: 'etape-suivante' })}>Aller en ville</button>` : tete;
    corps = courant == null ? barre : `${barre}${sectionMarche(etat, donnees, courant)}`;
  } else if (a.etape === 'ville') {
    bouton = `<button type="button" ${action({ type: 'mission-suivante' })}>Partir en mission</button>`;
    corps = htmlVille(etat, donnees, quartier ?? (siegesSansChampion(etat.campagne).length ? 'Garnison' : null));
  } else if (a.etape === 'recap') {
    bouton = `<button type="button" ${action({ type: 'etape-suivante' })}>Passer au partage des ressources</button>`;
    const parJoueur = sieges.map((n) => `<section class="recap-siege" style="--joueur-couleur: ${couleurSiege(n)}"><h3><span class="pastille-siege" style="background: ${couleurSiege(n)}"></span> ${nom(n)}</h3>
      ${sectionBlessures(etat, donnees, n, 'h4')}${sectionExperience(etat, donnees, n, 'h4')}${lignesEchanges(etat, donnees, n)}</section>`).join('');
    const ensemble = [...a.familiers, ...a.moments, ...etat.campagne.enAttente.filter((e) => e.mission === a.numero).map((e) => `noté pour la suite : ${e.texte}`)].map((l) => `<li>${echapper(l)}</li>`).join('');
    corps = `${parJoueur}${ensemble ? `<section><h3>Pour tout le groupe</h3><ul>${ensemble}</ul></section>` : ''}${sectionRetour(etat)}${sectionExploration(etat, donnees)}${sectionRecompense(etat)}`;
  } else {
    const reste = a.choix.filter((c) => c.resolu == null).length;
    bouton = `<button type="button" ${reste ? 'disabled' : action({ type: 'etape-suivante' })}>${reste ? `Encore ${reste} choix à faire` : 'Valider le partage et ouvrir le marché'}</button>`;
    const autres = a.choix.filter((c) => !c.perso && !c.ville && c.type === 'effets' && ![a.recompense?.nom, a.exploration?.lieu?.nom].includes(c.origine));
    corps = `${sectionRetour(etat)}${sectionExploration(etat, donnees)}${sectionRecompense(etat)}${blocChoix(etat, autres)}${sectionPartage(etat, donnees)}`;
  }
  return `<header class="apres-tete">
      <h2>Après la mission ${a.numero} : ${a.victoire ? 'victoire' : 'défaite'}</h2>
      <p class="etapes">${etapes}</p>
      <div class="boutons">${bouton}</div>
    </header>
    ${corps}`;
}
