// Fiche d'un personnage, ouverte d'un double clic : profil en une ligne avec les maximums
// de son peuple, valeurs de combat, capacités du champion, effets en cours, équipement,
// compétences, traits et état du tour.

import * as Q from '../core/requetes.js';
import * as K from '../core/capacites.js';
import { forceArme, seuilSauvegarde } from '../core/regles.js';
import { CARACTERISTIQUES } from '../core/donnees.js';
import { ETATS, etatCapacite, texteEffet, texteLimite, RANGS } from './textes.js';
import { joueursDuGroupe } from '../render/couleurs.js';

const NOMS_CARAC = { MV: 'MV', MEL: 'MÊL', TIR: 'TIR', FOR: 'FOR', ROB: 'ROB', PV: 'PV', INI: 'INI', ATT: 'ATT', SF: 'SF' };
const TITRES_CARAC = {
  MV: 'Mouvement', MEL: 'Mêlée', TIR: 'Tir', FOR: 'Force', ROB: 'Robustesse', PV: 'Points de vie', INI: 'Initiative', ATT: 'Attaques', SF: 'Sang-froid',
};
const COMPORTEMENTS = {
  brute: 'brute : charge le plus proche',
  chef: 'chef : reste en retrait et prête son Sang-froid',
  tireur: 'tireur : garde la distance et vise le plus exposé',
  bete: 'bête : fonce',
  gardien: "gardien : reste près de l'objectif",
};

const echapper = (texte) => String(texte ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const maj = (texte) => (texte ? texte[0].toUpperCase() + texte.slice(1) : '');

function tableauProfil(u, max) {
  const entete = CARACTERISTIQUES.map((c) => `<th title="${TITRES_CARAC[c]}">${NOMS_CARAC[c]}</th>`).join('');
  const valeurs = CARACTERISTIQUES.map((c) => {
    const ecart = u.base ? u.profil[c] - u.base[c] : 0;
    if (ecart) return `<td class="${ecart > 0 ? 'hausse' : 'baisse'}" title="${u.base[c]} de base, ${ecart > 0 ? '+' : ''}${ecart} par les capacités">${u.profil[c]}</td>`;
    return `<td${u.bonus === c ? ' class="bonus" title="+1 de recrue"' : ''}>${u.profil[c]}</td>`;
  }).join('');
  const maximums = max ? `<tr class="discret"><th>Maximum</th>${CARACTERISTIQUES.map((c) => `<td>${max[c]}</td>`).join('')}</tr>` : '';
  return `<table class="profil-ligne"><tr><th></th>${entete}</tr><tr><th>Profil</th>${valeurs}</tr>${maximums}</table>`;
}

function lignesCombat(etat, u) {
  const regle = etat.regles.combat;
  const armes = Q.armesMelee(etat, u);
  const n = Q.nombreAttaques(etat, u);
  const deuxArmes = n > u.profil.ATT;
  const lignes = [];
  const pourquoi = deuxArmes ? ` : ATT ${u.profil.ATT}, +1 avec deux armes et une main libre` : '';
  lignes.push(`Corps à corps : ${n} attaque${n > 1 ? 's' : ''} par phase de corps à corps (${armes[0].nom.toLowerCase()}${deuxArmes && armes[1] ? ` puis ${armes[1].nom.toLowerCase()}` : ''})${pourquoi}, Force ${forceArme(armes[0], u.profil.FOR)}`);
  const base = Q.sauvegardeBase(etat, u);
  const protections = Q.armures(etat, u).map((a) => a.nom.toLowerCase());
  lignes.push(`Sauvegarde : ${base == null ? 'aucune' : `${seuilSauvegarde(regle, base, regle.sauvegarde.forceSansMalus)}+ contre une Force de ${regle.sauvegarde.forceSansMalus} ou moins${protections.length ? ` (${protections.join(', ')})` : ''}`}`);
  const p = Q.parade(etat, u);
  const parades = p.max > 1 ? `${p.max} par phase` : 'une par phase';
  lignes.push(`Parade : ${p.peut ? `${parades}${p.relance ? ', une parade ratée se relance' : ''}` : 'non'}`);
  const tir = Q.armeDeTir(etat, u);
  if (tir) {
    const portee = Q.porteeDeTir(etat, u);
    const longue = portee > tir.portee ? 'jamais de longue portée' : `longue au-delà de ${portee / 2}`;
    lignes.push(`Tir : ${tir.nom.toLowerCase()}, portée ${portee} m (${longue}), Force ${forceArme(tir, u.profil.FOR)}`);
  }
  lignes.push(`Marche ${u.profil.MV} m · course et charge ${u.profil.MV * regle.course.multiplicateur} m`);
  return lignes;
}

function tableauEquipement(etat, u) {
  const lignes = u.equipement.map((id) => {
    const arme = etat.regles.armes[id];
    if (arme) {
      const portee = arme.type === 'tir' ? `${arme.portee} m` : '';
      return `<tr><td>${echapper(arme.nom)}</td><td>${echapper(maj(arme.type))}</td><td>${portee}</td><td>${forceArme(arme, u.profil.FOR)}</td><td>${echapper(arme.regles)}</td></tr>`;
    }
    const a = etat.regles.armures[id];
    if (a) {
      const sauvegarde = a.sauvegarde ? `sauvegarde ${a.sauvegarde}+` : '';
      const regles = [sauvegarde, a.regles].filter(Boolean).join(' ; ');
      return `<tr><td>${echapper(a.nom)}</td><td>Protection</td><td></td><td></td><td>${echapper(regles)}</td></tr>`;
    }
    return `<tr><td>${echapper(id)}</td><td colspan="4"></td></tr>`;
  });
  return `<table class="equipement"><tr><th>Objet</th><th>Type</th><th>Portée</th><th>Force</th><th>Règles</th></tr>${lignes.join('')}</table>`;
}

function ceTour(etat, u) {
  const marques = [];
  if (u.fuite) marques.push('en fuite');
  if (u.tour.charge) marques.push('a chargé');
  else if (u.tour.desengage) marques.push("s'est désengagé");
  else if (u.tour.couru) marques.push('a couru');
  else if (u.tour.bouge) marques.push('a bougé');
  if (u.tour.tire) marques.push('a tiré');
  if (u.tour.releve) marques.push("s'est relevé : demi-mouvement, frappe en dernier");
  if (u.tour.inactif) marques.push("s'est repris : ne fait rien de ce tour");
  if (u.tour.arrive) marques.push("vient d'arriver : agit au tour suivant");
  if (u.tour.grappin) marques.push('a pris le grappin : tire sans malus de mouvement');
  if (u.capaciteCeTour) marques.push('a utilisé sa capacité du tour');
  if (Q.surCarte(u) && Q.auContact(etat, u)) marques.push('au corps à corps');
  return marques.length ? marques.join(', ') : 'rien pour le moment';
}

/** Les six capacités d'un champion : icône, nom, moment, limite, état et effet. */
function tableauCapacites(etat, u) {
  const lignes = u.capacites.map((c) => {
    const def = K.definition(etat, c.id);
    const limite = texteLimite(def, c);
    const dispo = etatCapacite(etat, u, c.id);
    return `<tr class="${c.debloquee ? '' : 'verrouillee'}">
      <td class="icone-capacite">${def.icone}</td>
      <td><strong>${echapper(def.nom)}</strong><br><span class="discret">${echapper(maj(K.PHASES_CAPACITE[def.phase]))}${limite ? ` · ${limite}` : ''}</span></td>
      <td>${echapper(def.description)}<br><span class="discret">${echapper(maj(dispo))}</span></td>
    </tr>`;
  });
  return `<table class="equipement capacites">${lignes.join('')}</table>`;
}

/** HTML de la fiche d'un personnage. */
export function ficheHtml(etat, donnees, u, etiquette) {
  const joueur = u.camp === 'joueurs';
  const modele = joueur ? donnees.archetypes.find((a) => a.id === u.archetype) : donnees.ennemis.find((e) => e.id === u.archetype);
  const peuple = joueur ? modele?.peuple : null;
  const max = peuple ? donnees.maximums.find((m) => m.peuple === peuple) : null;
  const etat_ = u.fuite && Q.surCarte(u) ? 'En fuite' : ETATS[u.etat];
  const champion = u.champion ? Q.combattant(etat, u.champion) : null;
  const siege = joueur ? joueursDuGroupe(etat).get(u.id) : null;
  const role = [siege?.nom, { champion: 'champion', suivant: champion ? `suivant de ${champion.nom}` : 'suivant', invocation: champion ? `appelé par ${champion.nom}` : 'appelé' }[u.role]].filter(Boolean).join(', ') || null;
  const sousTitre = joueur
    ? [role, u.metier, peuple, u.role === 'invocation' ? null : modele?.rarete === 'commun' ? 'archétype commun' : 'archétype rare'].filter(Boolean).join(' · ')
    : [RANGS[u.rang], modele?.faction, u.comportement ? COMPORTEMENTS[u.comportement] ?? u.comportement : null].filter(Boolean).join(' · ');

  const sections = [];
  sections.push(`<p class="discret">${echapper(sousTitre)}</p>`);
  sections.push(`<p><strong>${etat_}</strong> · PV ${u.pv} sur ${u.profil.PV}${joueur ? ' · expérience 0' : ''}</p>`);
  sections.push(tableauProfil(u, max));
  if (u.bonus) sections.push(`<p class="discret">Recrue : +1 en ${NOMS_CARAC[u.bonus]} (${TITRES_CARAC[u.bonus].toLowerCase()}).</p>`);
  sections.push(`<h3>Au combat</h3><ul>${lignesCombat(etat, u).map((l) => `<li>${echapper(l)}</li>`).join('')}</ul>`);
  const effets = (u.effets ?? []).map((e) => texteEffet(etat, e)).filter(Boolean);
  if (effets.length) sections.push(`<h3>Effets en cours</h3><ul>${effets.map((l) => `<li>${l}</li>`).join('')}</ul>`);
  if (u.capacites) sections.push(`<h3>Capacités de champion</h3>${tableauCapacites(etat, u)}<p class="discret">Deux au départ ; les quatre autres se débloquent avec la progression (étape 9). En essai, la console les donne toutes (« capacites »).</p>`);
  else if (u.role === 'suivant') sections.push('<h3>Capacités</h3><p class="discret">Un suivant n\'a pas de capacités de champion. Il garde son équipement et progresse avec l\'expérience (étape 9) ; il ne passe jamais à un autre joueur.</p>');
  sections.push(`<h3>Équipement</h3>${tableauEquipement(etat, u)}`);
  if (joueur && u.role !== 'invocation') {
    sections.push('<h3>Compétences</h3><p class="discret">Aucune pour l\'instant : elles s\'apprennent avec l\'expérience, après les missions (étape 9).</p>');
    if (modele?.familles) sections.push(`<p class="discret">Familles accessibles : ${echapper(modele.familles)}.</p>`);
    sections.push('<h3>Traits</h3><p class="discret">Deux positifs et deux négatifs, tirés à la création à partir de l\'étape 9.</p>');
    if (modele?.point_fort) sections.push(`<h3>Archétype</h3><p>${echapper(maj(modele.point_fort))}. Bourse de départ : ${echapper(modele.bourse)} écus.</p>`);
  } else {
    const regles = modele?.regles;
    sections.push(`<h3>Particularités</h3><p class="${regles ? '' : 'discret'}">${regles ? echapper(maj(regles)) : 'Aucune.'}</p>`);
    if (modele?.menace) sections.push(`<p class="discret">Coût en budget de menace : ${modele.menace}.</p>`);
  }
  sections.push(`<h3>Ce tour-ci</h3><p>${echapper(maj(ceTour(etat, u)))}.</p>`);

  return `
    <div class="fiche-entete">
      <span class="pastille ${u.camp}"${siege ? ` style="--joueur-couleur: ${siege.couleur}"` : ''}>${echapper(etiquette ?? '')}</span>
      <h2>${echapper(u.nom)}${u.surnom ? ` <span class="discret">${echapper(u.surnom)}</span>` : ''}</h2>
      <button type="button" class="secondaire fermer-fiche">Fermer</button>
    </div>
    ${sections.join('\n')}`;
}
