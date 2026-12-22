// Fiche d'un personnage, ouverte d'un double clic. À gauche sa carte, sur vélin noirci : son nom, son
// visage en grand, son profil avec les maximums de son peuple, ses armes en deux râteliers (corps à
// corps, tir). À droite le détail : valeurs de combat, effets en cours, équipement, compétences,
// traits, état du tour ; les capacités du champion sont rangées dans un livret qu'on déplie.

import * as Q from '../core/requetes.js';
import * as K from '../core/capacites.js';
import { forceArme, seuilSauvegarde } from '../core/regles.js';
import { CARACTERISTIQUES, NOMS_CARAC } from '../core/donnees.js';
import { ETATS, etatCapacite, texteEffet, texteLimite, RANGS, TITRES_CARAC } from './textes.js';
import { joueursDuGroupe } from '../render/couleurs.js';
import { htmlPiste, prochainesCases } from './piste.js';
import { echapper, ICONE } from './forme.js';
import { rivalDe, portrait } from '../core/rivaux.js';
import { ficheMonstre } from './monstre.js';
import { niveauDe } from '../core/niveaux.js';
import { caseObjet } from './objets.js';
import { plaqueDe } from './plaques.js';

const COMPORTEMENTS = {
  brute: 'brute : charge le plus proche',
  chef: 'chef : reste en retrait et prête son Sang-froid',
  tireur: 'tireur : garde la distance et vise le plus exposé',
  bete: 'bête : fonce',
  gardien: "gardien : reste près de l'objectif",
};

const maj = (texte) => (texte ? texte[0].toUpperCase() + texte.slice(1) : '');

/** Le profil : une colonne par caractéristique, sa valeur en grand, le maximum de son peuple dessous. */
function profil(u, max) {
  const colonnes = CARACTERISTIQUES.map((c) => {
    const ecart = u.base ? u.profil[c] - u.base[c] : 0;
    const classe = ecart ? (ecart > 0 ? 'hausse' : 'baisse') : u.bonus === c ? 'bonus' : '';
    const pourquoi = ecart ? ` : ${u.base[c]} de base, ${ecart > 0 ? '+' : ''}${ecart} par les capacités` : u.bonus === c ? ' : +1 de recrue' : '';
    return `<div title="${echapper(`${TITRES_CARAC[c]}${pourquoi}${max ? `. Maximum de son peuple : ${max[c]}` : ''}`)}"><dt>${NOMS_CARAC[c]}</dt><dd${classe ? ` class="${classe}"` : ''}>${u.profil[c]}</dd>${max ? `<small>${max[c]}</small>` : ''}</div>`;
  });
  return `<dl class="profil">${colonnes.join('')}</dl>`;
}

/** Un râtelier de la carte : son titre, ses armes, ou une case vide s'il n'en porte pas. */
const ratelier = (donnees, titre, armes) => `<div><p class="rubrique">${titre}</p>${(armes.length ? armes : [null]).map((id) => caseObjet(donnees, id, 52)).join('')}</div>`;

/** La carte du personnage : nom, visage, devise, profil, armes. `d` : { rang, classe, devise, max, teinte } ; sans teinte de joueur, c'est un ennemi. */
function carte(etat, donnees, u, d) {
  const armes = u.equipement.filter((id) => etat.regles.armes[id]);
  const deTir = (id) => etat.regles.armes[id].type === 'tir';
  return `<article class="fiche-carte velin${d.teinte ? '' : ' ennemi'}"${d.teinte ? ` style="--teinte: ${d.teinte}"` : ''}>
    <header>${d.rang ? `<span class="rang-fiche">${echapper(d.rang)}</span>` : ''}<h2>${echapper(u.nom)}</h2><p>${echapper(d.classe)}${u.surnom ? ` · ${echapper(u.surnom)}` : ''}</p></header>
    <canvas class="buste" width="360" height="360" aria-hidden="true"></canvas>
    ${d.devise ? `<p class="devise">${echapper(d.devise)}</p>` : ''}
    ${profil(u, d.max)}
    <footer class="attirail">${ratelier(donnees, 'Corps à corps', armes.filter((id) => !deTir(id)))}${ratelier(donnees, 'Tir', armes.filter(deTir))}</footer>
  </article>`;
}

function lignesCombat(etat, u) {
  const regle = etat.regles.combat;
  const armes = Q.armesMelee(etat, u);
  const n = Q.nombreAttaques(etat, u);
  const deuxArmes = armes.length > 1 && n > u.profil.ATT;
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
  lignes.push(`Marche ${u.profil.MV} m · course ${Q.porteeDeCourse(etat, u)} m · charge ${Q.porteeDeCharge(etat, u)} m`);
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
    const o = etat.regles.objets?.[id];
    if (o) return `<tr><td>${echapper(o.nom)}</td><td>Objet</td><td></td><td></td><td>${echapper(o.effet)}</td></tr>`;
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

/** Le livret des capacités, replié : une ligne par capacité, sa plaque, son usage, son moment, sa limite et son effet. */
function livret(etat, donnees, u, titre, note) {
  const lignes = u.capacites.map((c) => {
    const def = K.definition(etat, c.id);
    const limite = texteLimite(def, c);
    const { tuile, signe, couleur, nom } = plaqueDe(donnees.apparence.capacites, def, 48);
    return `<li class="${c.debloquee ? '' : 'a-apprendre'}" style="--usage: ${couleur}">${tuile}
      <div><strong>${echapper(def.nom)}</strong><span class="usage">${signe}${echapper(nom)}</span>
      <p>${echapper(def.description)}</p>
      <small>${echapper(maj(K.PHASES_CAPACITE[def.phase]))}${limite ? ` · ${limite}` : ''} · ${echapper(etatCapacite(etat, u, c.id))}</small></div></li>`;
  });
  return `<details class="livret"><summary>${titre} <span class="discret">(${u.capacites.length})</span></summary><ul class="savoirs">${lignes.join('')}</ul><p class="discret">${note}</p></details>`;
}

/** HTML de la fiche d'un personnage. */
export function ficheHtml(etat, donnees, u) {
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
  // Le personnage de campagne, plus à jour que sa copie de combat pendant l'après-mission.
  const perso = joueur ? etat.campagne?.personnages.find((p) => p.id === u.id) ?? null : null;
  const xp = perso?.xp ?? u.xp ?? 0;
  const progressions = perso?.progressions ?? 0;
  sections.push(`<p><strong>${etat_}</strong>${u.profil.PV > 1 ? ` · PV ${u.pv} sur ${u.profil.PV}` : ''}${joueur && u.role !== 'invocation' ? ` · expérience ${xp}${progressions ? `, ${progressions} progression${progressions > 1 ? 's' : ''}` : ''}${perso?.missions ? ` · ${perso.missions} mission${perso.missions > 1 ? 's' : ''}, ${perso.abattus} ennemi${perso.abattus > 1 ? 's' : ''} abattu${perso.abattus > 1 ? 's' : ''}` : ''}` : ''}</p>`);
  if (perso && u.role !== 'invocation') {
    const { progression, capacite } = prochainesCases(donnees, perso);
    const suite = [progression ? `prochain palier à ${progression.xp} XP` : '', capacite ? `prochaine case de capacité à ${capacite.xp} XP` : ''].filter(Boolean).join(', ');
    sections.push(`<div class="fiche-piste">${htmlPiste(donnees, perso)}${suite ? `<p class="discret">${suite}</p>` : ''}</div>`);
  }
  if (u.bonus) sections.push(`<p class="discret">Recrue : +1 en ${NOMS_CARAC[u.bonus]} (${TITRES_CARAC[u.bonus].toLowerCase()}).</p>`);
  sections.push(`<h3>Au combat</h3><ul>${lignesCombat(etat, u).map((l) => `<li>${echapper(l)}</li>`).join('')}</ul>`);
  const effets = (u.effets ?? []).map((e) => texteEffet(etat, e)).filter(Boolean);
  if (effets.length) sections.push(`<h3>Effets en cours</h3><ul>${effets.map((l) => `<li>${l}</li>`).join('')}</ul>`);
  if (u.capacites && u.role !== 'champion') sections.push(livret(etat, donnees, u, 'Actions', 'Données par ses compétences, son familier ou ses objets. Un suivant n\'a pas de capacités de champion.'));
  else if (u.capacites) sections.push(livret(etat, donnees, u, 'Capacités de champion', 'Deux au départ ; les quatre autres se débloquent sur les cases de capacité de sa piste d\'expérience (dorées), en plus des jets de progression. En essai, la console les donne toutes (« capacites »).'));
  else if (u.role === 'suivant') sections.push('<h3>Capacités</h3><p class="discret">Un suivant n\'a pas de capacités de champion. Il garde son équipement et progresse avec l\'expérience (étape 9) ; il ne passe jamais à un autre joueur.</p>');
  sections.push(`<h3>Équipement</h3>${tableauEquipement(etat, u)}`);
  if (joueur && u.role !== 'invocation') {
    const source = perso ?? u;
    const competences = (source.competences ?? []).map((id) => donnees.competences.find((k) => k.id === id)).filter(Boolean);
    sections.push(`<h3>Compétences</h3>${competences.length ? `<ul>${competences.map((k) => `<li><strong>${echapper(k.nom)}</strong> (${echapper(k.famille)}) : ${echapper(k.effet)}</li>`).join('')}</ul>` : '<p class="discret">Aucune encore : elles viennent avec les progressions.</p>'}`);
    if (modele?.familles) sections.push(`<p class="discret">Familles accessibles : ${echapper(modele.familles)}.</p>`);
    const traits = (source.traits ?? []).map((id) => donnees.traits.find((k) => k.id === id)).filter(Boolean);
    sections.push(`<h3>Traits</h3>${traits.length ? `<ul>${traits.map((k) => `<li>${k.genre === 'positif' ? '➕' : '➖'} <strong>${echapper(k.nom)}</strong> : ${echapper(k.effet)}</li>`).join('')}</ul>` : '<p class="discret">Aucun.</p>'}`);
    const sequelles = (source.sequelles ?? []).map((q) => ({ ...donnees.blessuresGraves.sequelles.find((k) => k.id === q.id), faction: q.faction })).filter((q) => q.nom);
    const temporaires = perso?.temporaires ?? [];
    if (sequelles.length || temporaires.length || perso?.yeuxPerdus) {
      sections.push(`<h3>Séquelles</h3><ul>${sequelles.map((q) => `<li><strong>${echapper(q.nom)}</strong>${q.faction ? ` (${echapper(q.faction)})` : ''} : ${echapper(q.texte)}</li>`).join('')}${temporaires.map((k) => `<li>${echapper(k.texte)}</li>`).join('')}${perso?.yeuxPerdus === 1 ? '<li>Un œil perdu : -1 TIR</li>' : ''}</ul>`);
    }
    const familier = source.familier ? donnees.familiers.find((k) => k.id === source.familier) : null;
    if (familier) sections.push(`<h3>Familier</h3><p><strong>${echapper(familier.nom)}</strong> : ${echapper(familier.effet)}${familier.v1 === 'oui' ? '' : ' <span class="discret">(effet à venir)</span>'}</p>`);
    if (modele?.point_fort) sections.push(`<h3>${echapper(modele.nom)}</h3><p>${echapper(maj(modele.point_fort))}. Bourse de départ : ${echapper(modele.bourse)} écus.</p>`);
  } else {
    if (u.monstre) sections.push(ficheMonstre(etat, donnees, u));
    const regles = modele?.regles;
    sections.push(`<h3>Particularités</h3><p class="${regles ? '' : 'discret'}">${regles ? echapper(maj(regles)) : 'Aucune.'}</p>`);
    const rival = rivalDe(etat.campagne, u.rival);
    if (rival) sections.push(`<h3>Ennemi juré</h3><p>${ICONE.rival} ${echapper(portrait(donnees, etat.campagne, rival))}.</p><p class="discret">Croisé ${rival.rencontres} fois. Il relance ses coups ratés contre celui qu'il cherche, et le vise dès qu'il le peut. Abattu, il revient parfois d'entre les morts, une fois.</p>`);
    if (modele?.menace) sections.push(`<p class="discret">Coût en budget de menace : ${modele.menace}.</p>`);
  }
  sections.push(`<h3>Ce tour-ci</h3><p>${echapper(maj(ceTour(etat, u)))}.</p>`);

  const niveau = perso && u.role !== 'invocation' ? niveauDe(donnees, perso) : null;
  const laCarte = carte(etat, donnees, u, {
    rang: joueur ? (niveau ? `Niveau ${niveau.niveau}` : '') : maj(RANGS[u.rang] ?? ''),
    classe: joueur ? u.metier ?? modele?.nom ?? '' : modele?.faction ?? '',
    devise: donnees.skins?.skins[u.archetype]?.caractere,
    max,
    teinte: siege?.couleur,
  });
  return `
    <div class="fiche-entete"><button type="button" class="secondaire fermer-fiche">Fermer</button></div>
    <div class="fiche-corps">${laCarte}<div class="fiche-detail">${sections.join('\n')}</div></div>`;
}
