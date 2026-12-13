// Journal de combat : rounds, tours et phases en titres ; une ligne courte par action, avec
// des icônes et des dés colorés (vert réussi, rouge raté) à la place des longues phrases.
// Les suites d'une attaque (jet de blessure, hors de combat, butin) se rangent sur sa ligne.

import { NOMS_PHASES } from '../core/combat.js';
import { texteMods } from '../core/effets.js';
import { CAMPS, resumeIssue } from './textes.js';
import { echapper } from './forme.js';
import { joueursDuGroupe } from '../render/couleurs.js';
import { nomDuJoueur, nomDuSiege } from '../core/sieges.js';
import { NOMS_RESSOURCES } from '../core/ville.js';

const ICONES = {
  marche: '🥾', course: '🏃', charge: '⚡', desengagement: '↩️', escalade: '🧗', saut: '⤵️', chute: '🪨',
  tir: '🏹', coup: '⚔️', toucher: '🎯', parade: '🤺', blesser: '🩸', armure: '🛡️',
  aTerre: '⬇️', sonne: '💫', horsDeCombat: '💀', butin: '💰', releve: '⬆️',
  fuite: '🏳️', ralliement: '🚩', seul: '😨', enfui: '🚪', deroute: '🏳️', ordre: '⚖️', choix: '👉',
  repli: '↩️', console: '🛠️', victoire: '🏆', defaite: '☠️', refus: '⛔', jet: '🎲',
  capacite: '✨', fin: '⌛', garde: '🛡️', riposte: '🤺', piege: '🪤', chien: '🐕', hurlement: '🌕',
  mur: '🧱', brouillard: '🌫️', retour: '🕯️', repousse: '🔨', esquive: '💨', bulle: '🫧', garrot: '🩹', soin: '❤️',
  attire: '⛓️', recul: '↩️', permutation: '🔀', explosion: '💥', potion: '🧪', touche: '💥',
  muret: '🪵', chausse: '📍', charge: '💣', nuage: '☁️', apres: '🏕️', achat: '🛒', vente: '💰', forge: '🔨', fait: '✔️', frenesie: '😡', stupidite: '😵',
};

/** Icônes des déplacements particuliers des capacités. */
const MODES = { grappin: '🪝', ombre: '💨', galerie: '⛏️', clignement: '🌀', saut: '🤸', brancard: '🛏️', replace: '🚩', poursuite: '🏃' };

const ETATS_COURTS = { 'a-terre': `${ICONES.aTerre} À terre`, sonne: `${ICONES.sonne} Sonné`, 'hors-de-combat': `${ICONES.horsDeCombat} Hors de combat` };


/** Un dé : vert s'il atteint son seuil, rouge sinon, neutre s'il ne juge rien (jet de blessure, butin). */
export const de = (valeur, ok) => `<span class="de${ok === true ? ' ok' : ok === false ? ' ko' : ''}">${valeur}</span>`;

const capacite = (etat, id) => etat.regles.capacites?.[id];
const nomCapacite = (etat, id) => {
  const def = capacite(etat, id);
  return def ? `${def.icone} <b class="j-capacite">${echapper(def.nom)}</b>` : echapper(id);
};

/** Le nom d'un personnage, à la couleur de son joueur pour le groupe. */
function nom(etat, id) {
  const u = etat.combattants.find((c) => c.id === id);
  if (!u) return echapper(id);
  const couleur = u.camp === 'joueurs' ? joueursDuGroupe(etat).get(u.id)?.couleur : null;
  return `<b class="${u.camp}"${couleur ? ` style="--joueur-couleur: ${couleur}"` : ''}>${echapper(u.nom)}</b>`;
}

/** Les étapes d'une attaque : toucher, parade, blesser, armure. */
function etapesAttaque(e) {
  const morceaux = [];
  if (e.toucher?.auto) morceaux.push(`${ICONES.toucher} d'office`);
  else if (e.toucher?.relance) morceaux.push(`${ICONES.toucher}${e.toucher.seuil}+ ${de(e.toucher.de, false)} relance ${de(e.toucher.relance, e.toucher.ok)}`);
  else if (e.toucher) morceaux.push(`${ICONES.toucher}${e.toucher.seuil}+ ${de(e.toucher.de, e.toucher.ok)}`);
  if (e.parade) morceaux.push(`${ICONES.parade} ${e.parade.des.map((d, i) => de(d, i === e.parade.des.length - 1 ? e.parade.ok : false)).join('')}${e.parade.ok ? ' paré' : ''}`);
  if (e.blesser?.impossible) morceaux.push(`${ICONES.blesser} impossible`);
  else if (e.blesser) morceaux.push(`${ICONES.blesser}${e.blesser.seuil}+ ${de(e.blesser.de, e.blesser.ok)}${e.blesser.ok && e.blesser.critique ? ' critique' : ''}${e.blesser.braise ? ' salamandre +1' : ''}`);
  if (e.sauvegarde) morceaux.push(`${ICONES.armure}${e.sauvegarde.seuil}+ ${de(e.sauvegarde.de, e.sauvegarde.ok)}${e.sauvegarde.ok ? ' sauvé' : ''}`);
  if (e.esquiveTir) morceaux.push(`${ICONES.esquive} esquive ${e.esquiveTir.seuil}+ ${de(e.esquiveTir.de, e.esquiveTir.ok)}${e.esquiveTir.ok ? ' évité' : ''}`);
  if (e.pasDeCote) morceaux.push(`${ICONES.esquive} pas de côté ${e.pasDeCote.seuil}+ ${de(e.pasDeCote.de, e.pasDeCote.ok)}${e.pasDeCote.ok ? ' évité' : ''}`);
  return morceaux.join(' · ');
}

export class Journal {
  constructor(liste) {
    this.liste = liste;
    this.vider();
  }

  vider() {
    this.liste.replaceChildren();
    this.phase = null;
    this.derniere = null;
    this.capacite = null;
    this.finEffets = null;
  }

  ajouter(evenements, etat) {
    for (const e of evenements) this.un(e, etat);
    while (this.liste.children.length > 600) this.liste.firstChild.remove();
    this.liste.scrollTop = this.liste.scrollHeight;
  }

  ligne(html, classe = '') {
    if (this.phase) {
      const titre = document.createElement('li');
      titre.className = 'j-phase';
      titre.textContent = this.phase;
      this.liste.append(titre);
      this.phase = null;
    }
    const li = document.createElement('li');
    li.className = `j-ligne ${classe}`.trim();
    li.innerHTML = html;
    this.liste.append(li);
    return li;
  }

  titre(texte, classe) {
    const li = document.createElement('li');
    li.className = classe;
    li.textContent = texte;
    this.liste.append(li);
  }

  /** Ajoute à la dernière attaque si elle visait ce personnage, sinon crée sa propre ligne. */
  suite(id, html) {
    if (this.derniere?.cible === id) this.derniere.li.insertAdjacentHTML('beforeend', ` ${html}`);
    else this.ligne(html);
  }

  un(e, etat) {
    const n = (id) => nom(etat, id);
    if (!['effet', 'rallie', 'capacite'].includes(e.type)) this.capacite = null;
    if (e.type !== 'effet-fin') this.finEffets = null;
    switch (e.type) {
      case 'phase':
        this.derniere = null;
        if (e.phase === 'recuperation') {
          if (e.camp === 'joueurs') this.titre(`Round ${e.round} sur ${etat.regles.combat.roundsMax}`, 'j-round');
          this.titre(CAMPS[e.camp], `j-tour ${e.camp}`);
        }
        this.phase = NOMS_PHASES[e.phase];
        return;
      case 'deplacement':
        if (e.mode === 'charge' || e.mode === 'fuite' || e.mode === 'recul') return;
        if (MODES[e.mode]) {
          this.ligne(`${MODES[e.mode]} ${n(e.id)} ${e.metres} m`, 'j-discret');
          return;
        }
        this.ligne(`${e.mode === 'course' ? ICONES.course : ICONES.marche} ${n(e.id)} ${e.metres} m`, 'j-discret');
        return;
      case 'charge':
        this.ligne(`${ICONES.charge} ${n(e.id)} charge ${n(e.cible)} · ${e.metres}/${e.portee} m`, 'j-fort');
        return;
      case 'charge-ratee':
        this.ligne(`${ICONES.charge} ${n(e.id)} : charge ratée${e.raison === 'piege' ? ' (piège)' : e.raison === 'peur' ? ` (peur de ${n(e.cible)})` : ''}`);
        return;
      case 'frenesie':
        this.ligne(`${ICONES.frenesie} ${n(e.id)}, frénétique, se jette sur ${n(e.cible)}`, 'j-fort');
        return;
      case 'apres-mission':
        this.titre(`Après la mission ${e.numero}`, 'j-round');
        this.ligne(`${ICONES.apres} ${e.victoire ? 'Victoire' : 'Défaite'} : blessures graves, expérience, exploration et butin`, 'j-fort');
        return;
      case 'camp-fonde':
        this.ligne(`🚩 Le camp est fondé : ${echapper(e.nom)}, ${echapper(e.site.toLowerCase())} (+${echapper(e.gain)})`, 'j-fort');
        return;
      case 'apres-etape':
        this.ligne(`${ICONES.apres} ${{ joueurs: 'Chaque joueur ouvre son onglet', recap: 'Tous les joueurs ont terminé : le récap', partage: 'Partage des ressources', marche: 'Le marché ouvre', ville: 'Retour en ville : chantiers et recrues' }[e.etape]}`, 'j-discret');
        return;
      case 'chantier':
      case 'chantier-annule':
        this.ligne(`${ICONES.apres} ${e.type === 'chantier' ? 'Chantier lancé' : 'Chantier annulé'} : ${echapper(e.nom ?? e.batiment)}`, 'j-discret');
        return;
      case 'recrue-engagee':
        this.ligne(`${ICONES.fait} ${echapper(e.nom ?? e.perso)} rejoint ${echapper(e.nomChampion ?? e.champion)} comme suivant`, 'j-discret');
        return;
      case 'ville-niveau':
        this.ligne(`${ICONES.apres} La ville gagne un niveau : ${echapper(e.niveau)}`, 'j-fort');
        return;
      case 'garnison':
        this.ligne(`🛡️ ${echapper(nomDuSiege(etat, e.siege))} prend ${echapper(e.nom)} à la garnison : son champion, ${echapper(e.metier)}`, 'j-fort');
        return;
      case 'renfort-annonce':
        this.ligne(`🛡️ ${echapper(e.nom)} arrive : il entre par la zone de départ au prochain tour des joueurs`, 'j-discret');
        return;
      case 'renfort':
        this.ligne(`🛡️ ${n(e.id)} entre en renfort par la zone de départ`, 'j-fort');
        return;
      case 'apres-termine':
        this.ligne(`${ICONES.fait} ${echapper(nomDuSiege(etat, e.siege))} a terminé son onglet`, 'j-discret');
        return;
      case 'choix-fait':
        this.ligne(`${ICONES.fait} ${e.perso ? `${n(e.perso)} : ` : ''}${echapper(e.libelle)}${e.notes?.length ? ` <span class="j-petit">(${echapper(e.notes.join(' ; '))})</span>` : ''}`, 'j-discret');
        return;
      case 'achat':
        this.ligne(`${ICONES.achat} ${n(e.perso)} achète ${echapper(e.nom ?? etat.regles.armes[e.objet]?.nom ?? etat.regles.armures[e.objet]?.nom ?? e.objet)} pour ${e.prix} écus${e.notes?.length ? ` <span class="j-petit">(${echapper(e.notes.join(' ; '))})</span>` : ''}`);
        return;
      case 'prise':
        this.ligne(`${ICONES.achat} ${n(e.perso)} prend ${echapper(e.nom ?? e.objet)} à la réserve`, 'j-discret');
        return;
      case 'rangement':
        this.ligne(`${ICONES.achat} ${n(e.perso)} range ${echapper(e.nom ?? e.objet)} à la réserve`, 'j-discret');
        return;
      case 'don':
        this.ligne(`${ICONES.achat} ${n(e.perso)} donne ${echapper(e.nom ?? e.objet)} à ${n(e.a)}`, 'j-discret');
        return;
      case 'promotion':
        this.ligne(`${ICONES.apres} ${echapper(e.nom)} devient champion : classe ${echapper(e.classe)}, ${e.capacites} capacités`, 'j-fort');
        return;
      case 'forge':
        this.ligne(`${ICONES.forge} ${n(e.perso)} fait forger : ${echapper(e.nom)} (${echapper(e.texte)}), ${e.prix} écus`);
        break;
      case 'vente':
        this.ligne(`${ICONES.vente} ${n(e.perso)} vend ${echapper(etat.regles.armes[e.objet]?.nom ?? etat.regles.armures[e.objet]?.nom ?? e.objet)} : ${e.prix} écus`);
        return;
      case 'caisse-prise':
        this.ligne(`📦 ${echapper(e.nom)} prend une caisse (-${e.malus} m)`, 'j-discret');
        return;
      case 'caisse-rentree':
        this.ligne(`📦 ${echapper(e.nom)} rentre une caisse dans la zone de départ`, 'j-fort');
        return;
      case 'caisse-lachee':
        this.ligne(`📦 Caisse lâchée${e.nom ? ` par ${echapper(e.nom)}` : ''}`, 'j-discret');
        return;
      case 'tas-charge':
        this.ligne(`${{ B: '🪵', P: '🪨', F: '⛓' }[e.ressource]} ${echapper(e.nom)} charge ${e.n} ${NOMS_RESSOURCES[e.ressource]} pour la ville`, 'j-fort');
        return;
      case 'coffre-pille':
        this.ligne(`💰 ${echapper(e.nom)} pille un coffre (+${e.ecus} écus)`, 'j-fort');
        return;
      case 'pillage-double':
        this.ligne('💰 Camp vidé avant le 5e round : le butin double', 'j-fort');
        return;
      case 'proie-fuit':
        this.ligne(`🏹 ${echapper(e.nom)}, blessée, fuit vers le bord`, 'j-fort');
        return;
      case 'troc':
        this.ligne(`${ICONES.apres} Troc au Marché`, 'j-discret');
        return;
      case 'benediction':
        this.ligne(`${ICONES.apres} Bénédiction : ${echapper(e.nom ?? '')}`, 'j-discret');
        return;
      case 'objectif-atteint':
        this.ligne(`🎯 Objectif secondaire rempli : ${echapper(e.nom)} (${echapper(e.par)})`, 'j-fort');
        return;
      case 'suivant-pris':
        this.ligne(`${ICONES.apres} ${echapper(e.nom)} part avec ${echapper(e.nomChampion ?? '')}`, 'j-discret');
        return;
      case 'suivant-rendu':
        this.ligne(`${ICONES.apres} ${echapper(e.nom)} retourne à la garnison`, 'j-discret');
        return;
      case 'guilde':
        this.ligne(`${ICONES.apres} Guilde : ${echapper(e.nom)} devient ${echapper(e.nouveau ?? '')}`, 'j-discret');
        return;
      case 'evenement-ville':
        this.ligne(`${ICONES.apres} ${e.grand ? 'Grand événement de fin de saison' : 'En ville'} : ${echapper(e.nom)}`, 'j-fort');
        return;
      case 'secours':
      case 'demi-tour':
        this.ligne(`${ICONES.apres} ${echapper(e.texte)}`);
        return;
      case 'reparation':
        this.ligne(`${ICONES.apres} Réparé : ${echapper(e.nom ?? e.batiment)}`, 'j-discret');
        return;
      case 'carte-du-monde':
        this.titre('Carte du monde', 'j-round');
        return;
      case 'depart':
        this.ligne(`${ICONES.apres} Départ : ${echapper(e.mission)}${e.routes > 1 ? ', deux routes possibles' : ''}`, 'j-fort');
        return;
      case 'case':
        this.ligne(`${ICONES.apres} Case ${e.position} : ${echapper(e.texte ?? '')}`, 'j-discret');
        return;
      case 'rencontre':
      case 'reprise':
        this.ligne(`${ICONES.fait} ${echapper(e.texte)}`, 'j-discret');
        return;
      case 'nouvelle-mission':
        this.titre(e.duel ? `Duel (mission ${e.numero})` : e.petit ? `Combat en route (mission ${e.numero})` : `Mission ${e.numero} : ${etat.mission.nom}`, 'j-round');
        if (etat.mission.rival) this.ligne(`☠️ Un ennemi juré mène la bande. ${echapper(etat.mission.rival)}`, 'j-fort');
        for (const note of etat.notesDepart ?? []) this.ligne(`🩹 ${echapper(note)}`, 'j-discret');
        return;
      case 'capacite': {
        const cible = e.cible ? ` › ${n(e.cible)}` : '';
        this.capacite = { li: this.ligne(`${ICONES.capacite} ${n(e.id)} · ${nomCapacite(etat, e.capacite)}${cible}`, 'j-fort j-capacite-ligne'), touches: [], mods: null };
        return;
      }
      case 'effet': {
        const def = capacite(etat, e.source);
        // Les effets d'une capacité de zone se rangent sur sa ligne : « Kael, Bran : +1 MV, +1 INI ».
        if (this.capacite && def) {
          this.capacite.touches.push(n(e.id));
          this.capacite.mods = e.mods ? texteMods(e.mods) : this.capacite.mods;
          const queue = this.capacite.li.querySelector('.j-touches') ?? this.capacite.li.appendChild(document.createElement('span'));
          queue.className = 'j-touches';
          queue.innerHTML = ` → ${this.capacite.touches.join(', ')}${this.capacite.mods ? ` <span class="j-petit">${echapper(this.capacite.mods)}</span>` : ''}`;
          return;
        }
        this.ligne(`${def?.icone ?? ICONES.capacite} ${n(e.id)} : ${echapper(e.mods ? texteMods(e.mods) : e.effet)}`, 'j-discret');
        return;
      }
      case 'effet-fin': {
        if (this.finEffets?.source === e.source) {
          this.finEffets.noms.push(n(e.id));
          this.finEffets.li.querySelector('.j-noms').innerHTML = this.finEffets.noms.join(', ');
          return;
        }
        const def = capacite(etat, e.source);
        const li = this.ligne(`${ICONES.fin} Fin de ${def ? `${def.icone} ${echapper(def.nom)}` : echapper(e.source)} : <span class="j-noms">${n(e.id)}</span>`, 'j-discret');
        this.finEffets = { source: e.source, li, noms: [n(e.id)] };
        return;
      }
      case 'terrain': {
        const k = e.cases.length;
        const texte = {
          mur: `${ICONES.mur} ${n(e.par)} dresse une palissade de ${k} case${k > 1 ? 's' : ''}`,
          brouillard: `${ICONES.brouillard} La brume couvre ${k} cases`,
          piege: `${ICONES.piege} ${n(e.par)} pose un piège`,
          muret: `${ICONES.muret} ${n(e.par)} dresse une barricade`,
          chausse: `${ICONES.chausse} ${n(e.par)} sème des chausse-trappes sur ${k} cases`,
          charge: `${ICONES.charge} ${n(e.par)} pose une charge de poudre, qui sautera au prochain round`,
          nuage: `${ICONES.nuage} Un nuage couvre ${k} cases`,
        }[e.nature] ?? `${ICONES.capacite} ${e.nature}`;
        this.ligne(texte, 'j-discret');
        return;
      }
      case 'terrain-fin':
        this.ligne(`${ICONES.fin} ${e.nature === 'mur' ? 'La palissade tombe' : 'La fumée se dissipe'}`, 'j-discret');
        return;
      case 'piege':
        this.ligne(`${ICONES.piege} ${n(e.id)} marche dans un piège : <b class="j-etat">${ETATS_COURTS['a-terre']}</b>`, 'j-fort');
        return;
      case 'garde':
        this.ligne(`${ICONES.garde} ${n(e.id)} s'interpose pour ${n(e.protege)}`, 'j-discret');
        return;
      case 'frappe-vive':
        this.ligne(`${capacite(etat, 'frappe-vive')?.icone ?? ICONES.capacite} ${n(e.id)} frappe vite · INI ${e.initiative - e.de} + ${de(e.de)} = ${e.initiative}`, 'j-discret');
        return;
      case 'bond':
        this.ligne(`${capacite(etat, 'bond')?.icone ?? ICONES.capacite} ${n(e.id)} prend son élan · ${de(e.de)} m de plus`, 'j-discret');
        return;
      case 'desarme':
        this.ligne(`${capacite(etat, 'desarmement')?.icone ?? ICONES.capacite} ${n(e.id)} › ${n(e.cible)} · ${e.seuil}+ ${de(e.de, e.ok)} ${e.ok ? '<b class="j-etat">désarmé</b>' : 'garde son arme'}`);
        return;
      case 'riposte':
        this.ligne(`${ICONES.riposte} ${n(e.id)} riposte`, 'j-discret');
        return;
      case 'renverse':
        this.ligne(`${capacite(etat, e.source)?.icone ?? ICONES.aTerre} ${n(e.id)} › ${n(e.cible)} · ${e.seuil}+ ${de(e.de, e.ok)} ${e.ok ? `<b class="j-etat">${ETATS_COURTS['a-terre']}</b>` : 'tient debout'}`);
        return;
      case 'repousse':
        this.ligne(`${ICONES.repousse} ${n(e.id)} repousse ${n(e.cible)} de ${e.chemin.length - 1} m`, 'j-discret');
        return;
      case 'invocation': {
        const u = etat.combattants.find((c) => c.id === e.id);
        this.ligne(`${u?.leurre ? '🎎' : u?.archetype === 'mort-debout' ? '💀' : ICONES.chien} ${n(e.id)} arrive`, 'j-fort');
        return;
      }
      case 'esquive':
        this.ligne(`${ICONES.esquive} ${n(e.id)} esquive · ${e.seuil}+ ${de(e.de, e.ok)}${e.ok ? '' : ' touché quand même'}`);
        return;
      case 'bulle':
        this.ligne(`${ICONES.bulle} La bulle de ${n(e.id)} absorbe la blessure`, 'j-fort');
        return;
      case 'garrot':
        this.ligne(`${ICONES.garrot} Garrot : ${n(e.id)} reste <b class="j-etat">${ETATS_COURTS['a-terre']}</b> au lieu de tomber`, 'j-fort');
        return;
      case 'soin':
        this.ligne(`${ICONES.soin} ${n(e.id)} récupère 1 PV · PV ${e.pv}`);
        return;
      case 'attire':
        this.ligne(`${ICONES.attire} ${n(e.id)} attire ${n(e.cible)} de ${e.chemin.length - 1} m`, 'j-discret');
        return;
      case 'recul':
        this.ligne(`${ICONES.recul} ${n(e.id)} recule`, 'j-discret');
        return;
      case 'permutation':
        this.ligne(`${ICONES.permutation} ${n(e.id)} et ${n(e.cible)} échangent leurs places`);
        return;
      case 'explosion':
        this.ligne(`${ICONES.explosion} La charge de poudre de ${n(e.par)} explose`, 'j-fort');
        return;
      case 'potion':
        this.ligne(`${ICONES.potion} Potion douteuse pour ${n(e.id)} : ${de(e.de, e.de > 1)}${e.de === 1 ? ' il tombe à terre' : ''}`);
        return;
      case 'touche':
        this.derniere = { cible: e.id, li: this.ligne(`${ICONES.touche} ${n(e.id)} encaisse une touche F${e.force}${e.source ? ` <span class="j-petit">${echapper(capacite(etat, e.source)?.nom ?? '')}</span>` : ''} · ${etapesAttaque(e)}`) };
        return;
      case 'menace':
        this.ligne(`${ICONES.piege} <b class="j-menace">${echapper(e.nom)}</b> se prépare : ${n(e.id)} ${echapper(e.signe)}. Cases rouges touchées au prochain tour ennemi`, 'j-fort');
        return;
      case 'menace-levee':
        this.ligne(`${ICONES.esquive} ${n(e.id)} rate son coup (${echapper(e.nom)})${e.raison === 'entrave' ? ' : entravé' : ''}`, 'j-fort');
        return;
      case 'coup-monstre':
        this.ligne(`${ICONES.explosion} <b class="j-menace">${echapper(e.nom)}</b> de ${n(e.id)} : ${e.forme === 'appel' ? `${e.cases.length - e.bouches} renfort${e.cases.length - e.bouches > 1 ? 's' : ''}${e.bouches ? `, ${e.bouches} trou${e.bouches > 1 ? 's' : ''} bouché${e.bouches > 1 ? 's' : ''}` : ''}` : e.touches.length ? e.touches.map(n).join(', ') : 'personne dessous'}`, 'j-fort');
        return;
      case 'partie-brisee':
        this.ligne(`${ICONES.sonne} <b class="j-menace">${echapper(e.partie[0].toUpperCase() + e.partie.slice(1))}</b> : ${echapper(e.texte)} ${ICONES.butin} ${e.ecus} écus`, 'j-fort');
        return;
      case 'rallie':
        this.ligne(`${ICONES.ralliement} ${n(e.id)} se reprend`);
        return;
      case 'retour':
        this.ligne(`${ICONES.retour} ${n(e.id)} revient au combat, à terre`, 'j-fort');
        return;
      case 'desengagement':
        this.ligne(`${ICONES.desengagement} ${n(e.id)} se désengage`, 'j-fort');
        return;
      case 'test': {
        const icone = { escalade: ICONES.escalade, saut: ICONES.saut, ralliement: ICONES.ralliement, seul: ICONES.seul, peur: ICONES.hurlement, regeneration: '🦎', gaz: '😴', sommation: '⚖️', stupidite: ICONES.stupidite, acrobate: ICONES.saut, balayage: ICONES.esquive }[e.nature] ?? ICONES.jet;
        const quoi = { escalade: 'escalade', saut: 'saute', ralliement: 'ralliement', seul: 'seul contre plusieurs', peur: 'face à la peur', regeneration: 'se régénère', gaz: 'retient son souffle', sommation: 'face à la sommation', acrobate: 'retombe sur ses pieds', balayage: 'évite le balayage', stupidite: e.reussi ? 'garde ses esprits' : 'reste hébété ce tour' }[e.nature] ?? e.nature;
        const relance = e.relance ? ` · relance ${e.relance.map((d) => de(d)).join('')}` : '';
        let jet;
        if (e.courage) jet = 'porté par le courage, réussi d\'office';
        else if (e.doffice) jet = `${e.doffice}, réussi d'office`;
        else if (e.auDessus) jet = `${e.seuil}+ ${de(e.des[0], e.reussi)}`;
        else if (e.des.length === 1) jet = `INI ${e.seuil} ${de(e.des[0], e.reussi)}`;
        else jet = `SF ${e.seuil} ${e.des.map((d) => de(d)).join('')}${relance} = ${de(e.total, e.reussi)}`;
        this.ligne(`${icone} ${n(e.id)} ${quoi} · ${jet}${e.cerf ? ` · le cerf blanc de ${n(e.cerf)} le rassure, réussi` : ''}`);
        return;
      }
      case 'chute':
        this.derniere = {
          cible: e.id,
          li: this.ligne(`${ICONES.chute} ${n(e.id)} tombe de ${e.hauteur} m · ${e.coups} coup${e.coups > 1 ? 's' : ''} F${e.hauteur} · ${ICONES.blesser}${e.seuil ?? '-'}+ ${e.des.map((d) => de(d, e.seuil != null && d >= e.seuil)).join('')}`),
        };
        return;
      case 'tir':
        this.derniere = { cible: e.cible, li: this.ligne(`${ICONES.tir} ${n(e.id)} › ${n(e.cible)} · ${e.distance} m · ${etapesAttaque(e)}`) };
        return;
      case 'coup': {
        const arme = (etat.regles.armes[e.arme]?.nom ?? e.arme).toLowerCase();
        const rang = e.sur > 1 ? ` ${e.numero}/${e.sur}` : '';
        const tag = e.gratuit ? ' <i>opportunité</i>' : e.riposte ? ' <i>riposte</i>' : ` <span class="j-petit">${echapper(arme)}${rang}</span>`;
        const suite = e.dOffice ? `${ICONES.horsDeCombat} d'office (sonné)` : etapesAttaque(e);
        this.derniere = { cible: e.cible, li: this.ligne(`${ICONES.coup} ${n(e.id)} › ${n(e.cible)}${tag} · ${suite}`), horsDeCombat: e.dOffice };
        return;
      }
      case 'blessure': {
        const resultat = e.jets.length
          ? `→ ${e.jets.map((j) => de(j.de) + (j.bonus ? `+${j.bonus}` : '') + (j.relance ? ` relance ${de(j.relance)}` : '') + (j.casque ? ` casque ${de(j.casque, j.resultat === 'a-terre')}` : '') + (j.endurant ? ' endurant' : '') + (j.releve ? ' se relève aussitôt' : '')).join(' ')} <b class="j-etat">${ETATS_COURTS[e.etat] ?? ''}</b>`
          : `→ PV ${e.pv}`;
        this.suite(e.id, resultat);
        if (this.derniere?.cible === e.id && e.etat === 'hors-de-combat') this.derniere.horsDeCombat = true;
        return;
      }
      case 'hors-de-combat':
        if (e.raison === 'leurre') {
          this.suite(e.id, '→ ce n\'était qu\'un cadavre planté là');
          return;
        }
        if (e.raison === 'se rend' || e.raison === 'mis aux fers') {
          this.ligne(`${ICONES.horsDeCombat} ${n(e.id)} ${e.raison === 'se rend' ? 'se rend' : 'est mis aux fers'}`, 'j-fort');
          return;
        }
        if (this.derniere?.cible === e.id && this.derniere.horsDeCombat) return;
        this.suite(e.id, `→ <b class="j-etat">${ETATS_COURTS['hors-de-combat']}</b>`);
        if (this.derniere?.cible === e.id) this.derniere.horsDeCombat = true;
        return;
      case 'butin':
        this.suite(e.id, `${ICONES.butin} +${e.ecus}`);
        return;
      case 'etat': {
        const par = e.source ? ` <span class="j-petit">${echapper(capacite(etat, e.source)?.nom ?? '')}</span>` : '';
        if (e.apres === 'debout') this.ligne(`${ICONES.releve} ${n(e.id)} se relève${par}`);
        else if (e.apres === 'sonne') this.ligne(`${ICONES.sonne} ${n(e.id)} est sonné${par}`, 'j-fort');
        else this.ligne(`${ICONES.aTerre} ${n(e.id)} reprend ses esprits, à terre`);
        return;
      }
      case 'fuite':
        this.ligne(`${ICONES.fuite} ${n(e.id)} fuit ${e.des.map((d) => de(d)).join('')} = ${e.metres} m`, 'j-fort');
        return;
      case 'enfui':
        this.ligne(`${ICONES.enfui} ${n(e.id)} quitte le champ de bataille`);
        return;
      case 'deroute':
        this.ligne(`${ICONES.deroute} Déroute ${e.camp === 'ennemis' ? 'des ennemis' : 'du groupe'} · ${e.pertes}/${e.effectif} pertes · SF ${e.seuil} de ${n(e.meneur)} ${e.des.map((d) => de(d)).join('')}${e.relance ? ` · relance ${e.relance.map((d) => de(d)).join('')}` : ''} = ${de(e.total, e.reussi)} · ${e.reussi ? 'ils tiennent' : 'ils fuient'}`, 'j-fort');
        return;
      case 'ordre': {
        const egalites = e.departages.map((d) => d.ids.map((id, i) => `${n(id)} ${d.des[i].map((x) => de(x)).join('')}`).join(', ')).join(' ; ');
        this.ligne(`${ICONES.ordre} Ordre : ${e.ids.map(n).join(', ')}${egalites ? ` <span class="j-petit">(égalités au dé : ${egalites})</span>` : ''}`, 'j-discret');
        return;
      }
      case 'choix':
        this.ligne(`${ICONES.choix} ${n(e.id)} frappe : choisissez ${e.capacites?.length ? 'une capacité ou le coup normal' : 'sa cible'}`, 'j-fort');
        return;
      case 'personnage-cree':
        this.ligne(`${ICONES.fait} ${n(e.perso)}, ${echapper(e.classe)}, ${e.avant === e.nom ? 'se présente' : `rejoint le groupe à la place de ${echapper(e.avant)}`}`, 'j-discret');
        return;
      case 'renomme':
        this.ligne(`${ICONES.fait} ${echapper(e.avant)} s'appelle désormais ${n(e.perso)}`, 'j-discret');
        return;
      case 'repli':
        this.ligne(`${ICONES.repli} ${echapper(nomDuJoueur(etat, e.joueur))} ${e.replier ? 'vote le repli' : 'retire sa voix'} · ${e.pour} sur ${e.seuil} voix${e.pour >= e.seuil ? ' : le groupe se replie' : ''}`, 'j-fort');
        return;
      case 'console': {
        const texte = { victoire: 'victoire déclarée', repli: 'repli déclaré', capacites: 'toutes les capacités données aux champions', recharger: 'capacités rechargées' }[e.commande] ?? e.texte ?? e.commande;
        this.ligne(`${ICONES.console} Console de l'hôte : ${texte}`, 'erreur');
        return;
      }
      case 'fin':
        this.phase = null;
        this.ligne(`${e.issue.victoire ? ICONES.victoire : ICONES.defaite} ${echapper(resumeIssue(e.issue))}`, 'j-fin');
        return;
      case 'refus':
        this.ligne(`${ICONES.refus} ${echapper(e.raison)}`, 'erreur');
        return;
      case 'jet':
        this.ligne(`${ICONES.jet} ${echapper(e.expression)} = ${e.total} ${e.des.map((d) => de(d)).join('')}`);
        return;
      case 'nouvelle-partie':
      case 'chargement':
        this.titre(e.type === 'nouvelle-partie' ? 'Nouvelle mission' : 'Partie chargée', 'j-discret');
        return;
      default:
        // main, pret, phase-passee : rien à écrire, le bandeau suffit.
    }
  }
}
