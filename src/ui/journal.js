// Journal de combat : rounds, tours et phases en titres ; une ligne courte par action, avec
// des icônes et des dés colorés (vert réussi, rouge raté) à la place des longues phrases.
// Les suites d'une attaque (jet de blessure, hors de combat, butin) se rangent sur sa ligne.

import { NOMS_PHASES } from '../core/combat.js';
import { CAMPS, resumeIssue } from './textes.js';

const ICONES = {
  marche: '🥾', course: '🏃', charge: '⚡', desengagement: '↩️', escalade: '🧗', saut: '⤵️', chute: '🪨',
  tir: '🏹', coup: '⚔️', toucher: '🎯', parade: '🤺', blesser: '🩸', armure: '🛡️',
  aTerre: '⬇️', sonne: '💫', horsDeCombat: '💀', butin: '💰', releve: '⬆️',
  fuite: '🏳️', ralliement: '🚩', seul: '😨', enfui: '🚪', deroute: '🏳️', ordre: '⚖️', choix: '👉',
  repli: '↩️', console: '🛠️', victoire: '🏆', defaite: '☠️', refus: '⛔', jet: '🎲',
};

const ETATS_COURTS = { 'a-terre': `${ICONES.aTerre} À terre`, sonne: `${ICONES.sonne} Sonné`, 'hors-de-combat': `${ICONES.horsDeCombat} Hors de combat` };

const echapper = (texte) => String(texte).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Un dé : vert s'il atteint son seuil, rouge sinon, neutre s'il ne juge rien (jet de blessure, butin). */
export const de = (valeur, ok) => `<span class="de${ok === true ? ' ok' : ok === false ? ' ko' : ''}">${valeur}</span>`;

function nom(etat, id) {
  const u = etat.combattants.find((c) => c.id === id);
  return u ? `<b class="${u.camp}">${echapper(u.nom)}</b>` : echapper(id);
}

/** Les étapes d'une attaque : toucher, parade, blesser, armure. */
function etapesAttaque(e) {
  const morceaux = [];
  if (e.toucher?.auto) morceaux.push(`${ICONES.toucher} d'office`);
  else if (e.toucher) morceaux.push(`${ICONES.toucher}${e.toucher.seuil}+ ${de(e.toucher.de, e.toucher.ok)}`);
  if (e.parade) morceaux.push(`${ICONES.parade} ${e.parade.des.map((d, i) => de(d, i === e.parade.des.length - 1 ? e.parade.ok : false)).join('')}${e.parade.ok ? ' paré' : ''}`);
  if (e.blesser?.impossible) morceaux.push(`${ICONES.blesser} impossible`);
  else if (e.blesser) morceaux.push(`${ICONES.blesser}${e.blesser.seuil}+ ${de(e.blesser.de, e.blesser.ok)}${e.blesser.ok && e.blesser.critique ? ' critique' : ''}`);
  if (e.sauvegarde) morceaux.push(`${ICONES.armure}${e.sauvegarde.seuil}+ ${de(e.sauvegarde.de, e.sauvegarde.ok)}${e.sauvegarde.ok ? ' sauvé' : ''}`);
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
        if (e.mode === 'charge' || e.mode === 'fuite') return;
        this.ligne(`${e.mode === 'course' ? ICONES.course : ICONES.marche} ${n(e.id)} ${e.metres} m`, 'j-discret');
        return;
      case 'charge':
        this.ligne(`${ICONES.charge} ${n(e.id)} charge ${n(e.cible)} · ${e.metres}/${e.portee} m`, 'j-fort');
        return;
      case 'charge-ratee':
        this.ligne(`${ICONES.charge} ${n(e.id)} : charge ratée`);
        return;
      case 'desengagement':
        this.ligne(`${ICONES.desengagement} ${n(e.id)} se désengage`, 'j-fort');
        return;
      case 'test': {
        const icone = { escalade: ICONES.escalade, saut: ICONES.saut, ralliement: ICONES.ralliement, seul: ICONES.seul }[e.nature] ?? ICONES.jet;
        const quoi = { escalade: 'escalade', saut: 'saute', ralliement: 'ralliement', seul: 'seul contre plusieurs' }[e.nature] ?? e.nature;
        const jet = e.des.length === 1
          ? `INI ${e.seuil} ${de(e.des[0], e.reussi)}`
          : `SF ${e.seuil} ${e.des.map((d) => de(d)).join('')} = ${de(e.total, e.reussi)}`;
        this.ligne(`${icone} ${n(e.id)} ${quoi} · ${jet}`);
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
        const tag = e.gratuit ? ' <i>opportunité</i>' : ` <span class="j-petit">${echapper(arme)}${rang}</span>`;
        const suite = e.dOffice ? `${ICONES.horsDeCombat} d'office (sonné)` : etapesAttaque(e);
        this.derniere = { cible: e.cible, li: this.ligne(`${ICONES.coup} ${n(e.id)} › ${n(e.cible)}${tag} · ${suite}`), horsDeCombat: e.dOffice };
        return;
      }
      case 'blessure': {
        const resultat = e.jets.length
          ? `→ ${e.jets.map((j) => de(j.de) + (j.casque ? ` casque ${de(j.casque, j.resultat === 'a-terre')}` : '')).join(' ')} <b class="j-etat">${ETATS_COURTS[e.etat] ?? ''}</b>`
          : `→ PV ${e.pv}`;
        this.suite(e.id, resultat);
        if (this.derniere?.cible === e.id && e.etat === 'hors-de-combat') this.derniere.horsDeCombat = true;
        return;
      }
      case 'hors-de-combat':
        if (this.derniere?.cible === e.id && this.derniere.horsDeCombat) return;
        this.suite(e.id, `→ <b class="j-etat">${ETATS_COURTS['hors-de-combat']}</b>`);
        if (this.derniere?.cible === e.id) this.derniere.horsDeCombat = true;
        return;
      case 'butin':
        this.suite(e.id, `${ICONES.butin} +${e.ecus}`);
        return;
      case 'etat':
        this.ligne(e.apres === 'debout' ? `${ICONES.releve} ${n(e.id)} se relève` : `${ICONES.aTerre} ${n(e.id)} reprend ses esprits, à terre`);
        return;
      case 'fuite':
        this.ligne(`${ICONES.fuite} ${n(e.id)} fuit ${e.des.map((d) => de(d)).join('')} = ${e.metres} m`, 'j-fort');
        return;
      case 'enfui':
        this.ligne(`${ICONES.enfui} ${n(e.id)} quitte le champ de bataille`);
        return;
      case 'deroute':
        this.ligne(`${ICONES.deroute} Déroute ${e.camp === 'ennemis' ? 'des ennemis' : 'du groupe'} · ${e.pertes}/${e.effectif} pertes · SF ${e.seuil} de ${n(e.meneur)} ${e.des.map((d) => de(d)).join('')} = ${de(e.total, e.reussi)} · ${e.reussi ? 'ils tiennent' : 'ils fuient'}`, 'j-fort');
        return;
      case 'ordre': {
        const egalites = e.departages.map((d) => d.ids.map((id, i) => `${n(id)} ${d.des[i].map((x) => de(x)).join('')}`).join(', ')).join(' ; ');
        this.ligne(`${ICONES.ordre} Ordre : ${e.ids.map(n).join(', ')}${egalites ? ` <span class="j-petit">(égalités au dé : ${egalites})</span>` : ''}`, 'j-discret');
        return;
      }
      case 'choix':
        this.ligne(`${ICONES.choix} ${n(e.id)} frappe : choisissez sa cible`, 'j-fort');
        return;
      case 'repli':
        this.ligne(`${ICONES.repli} ${e.replier ? 'Le groupe se replie' : 'Le groupe renonce au repli'}`, 'j-fort');
        return;
      case 'console':
        this.ligne(`${ICONES.console} Console de l'hôte : ${e.commande === 'victoire' ? 'victoire déclarée' : 'repli déclaré'}`, 'erreur');
        return;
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
