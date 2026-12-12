// L'affichage des monstres des traques : la barre en haut du combat (points de vie à crans, coup
// annoncé), la bulle d'une case menacée, la page de sa fiche, et son avis de prime sur la carte du monde.
// Les règles sont dans src/core/monstres.js, les textes dans data/monstres.json.

import * as Q from '../core/requetes.js';
import { coupDe, partiesDe } from '../core/monstres.js';
import { atout } from '../core/atouts.js';
import { echapper, info } from './forme.js';

const maj = (t) => `${t[0].toUpperCase()}${t.slice(1)}`;

/** Ce que fait un coup, en clair. */
function texteCoup(coup, forceEnPlus = 0) {
  const zone = {
    cercle: `tout autour, à ${coup.rayon} m`, cible: `à ${coup.portee} m, sur ${coup.rayon} m autour du point visé`, bond: `il saute jusqu'à ${coup.portee} m et retombe sur ${coup.rayon} m`,
    cone: `en éventail, ${coup.portee} m devant lui`, ligne: `tout droit, ${coup.portee} m`, appel: 'des renforts sortent des cases marquées ; une case occupée les bloque',
  }[coup.forme];
  return [
    zone, coup.force ? `touche de Force ${coup.force + forceEnPlus}${coup.sansArmure ? ', sans armure' : ''}` : '', coup.renverse ? `renverse sur ${coup.renverse}+` : '',
    coup.repousse ? `repousse de ${coup.repousse} m` : '', coup.entrave ? 'cloue sur place un tour' : '', coup.malus ? `${coup.malus} pour toucher un tour` : '',
    coup.sol ? 'ne touche pas ceux qui sont 2 m plus haut' : '',
  ].filter(Boolean).join(' ; ');
}

const leMonstre = (etat) => etat.combattants.find((u) => u.monstre) ?? null;
const sonCoup = (etat, u) => {
  const m = (etat.terrain?.menaces ?? []).find((k) => k.par === u.id);
  return m ? coupDe(etat, u, m.coup) : null;
};

/** La barre du monstre, au-dessus du plateau ; vide hors d'une traque. */
export function htmlBarreMonstre(etat) {
  const u = (etat.mode ?? 'combat') === 'combat' && !etat.issue ? leMonstre(etat) : null;
  if (!u) return '';
  const part = (n) => `${Math.round((100 * n) / u.monstre.pvMax)}%`;
  const crans = partiesDe(etat, u).map((p) => `<i class="cran${p.brisee ? ' brise' : ''}" style="left: ${part(p.seuil)}" title="${echapper(maj(p.nom))} : ${p.brisee ? 'brisé' : `se brise à ${p.seuil} PV`}"></i>`).join('');
  const coup = sonCoup(etat, u);
  const prochaine = partiesDe(etat, u).find((p) => !p.brisee);
  const annonce = coup
    ? `<p class="coup-annonce"><strong>${echapper(coup.nom)}</strong> au prochain tour ennemi : il ${echapper(coup.signe.replace(/^il /, ''))}. ${coup.forme === 'appel' ? 'Tenez-vous sur les cases rouges pour les boucher.' : `Quittez les cases rouges${coup.sol ? ', ou montez d\'un étage' : ''} : s'écarter de lui est sans risque.`}</p>`
    : `<p class="discret">${prochaine ? `Prochaine partie à briser : ${echapper(prochaine.nom)}, à ${prochaine.seuil} PV.` : 'Il ne tient plus que par la colère.'}</p>`;
  return `<button type="button" class="nom-monstre" data-fiche="${echapper(u.id)}" title="Sa fiche : ses coups, ses parties, ce qu'il craint">${echapper(u.nom)}</button>
    <div class="vie-monstre" role="img" aria-label="${u.pv} points de vie sur ${u.monstre.pvMax}"><b style="width: ${part(u.pv)}"></b>${crans}<span>${u.pv} / ${u.monstre.pvMax}</span></div>${annonce}`;
}

/** La bulle d'une case menacée : le coup qui va tomber là. */
export function lignesMenace(etat, case_) {
  const m = Q.menaceSur(etat, case_);
  const u = m && Q.combattant(etat, m.par);
  const coup = u && coupDe(etat, u, m.coup);
  return coup ? [`<strong class="menace">${echapper(coup.nom)} va tomber ici</strong>`, echapper(maj(texteCoup(coup, u.monstre.force)))] : [];
}

/** Les sections de sa fiche : ses coups, ses parties, son point faible. */
export function ficheMonstre(etat, donnees, u) {
  const m = donnees.monstres.liste[u.monstre.id];
  const crainte = donnees.monstres.craintes[atout(u, 'craint')];
  return `<h3>Ses coups, annoncés un tour à l'avance</h3><ul>${m.coups.map((c) => `<li${u.monstre.perdus.includes(c.id) ? ' class="perdu"' : ''}><strong>${echapper(c.nom)}</strong> : ${echapper(texteCoup(c, u.monstre.force))}.</li>`).join('')}</ul>
    <h3>Le briser, partie par partie</h3><ul>${partiesDe(etat, u).map((p, i) => `<li${p.brisee ? ' class="perdu"' : ''}><strong>${echapper(maj(p.nom))}</strong>, à ${p.seuil} PV : ${echapper(m.parties[i].texte)}</li>`).join('')}</ul>
    <h3>Ce qu'on en dit</h3><p>${echapper(m.conseil)}</p>${crainte ? `<p>Il craint ${echapper(crainte)}.</p>` : ''}`;
}

/** L'avis de prime d'une traque, sur la carte du monde : son portrait, la rumeur et le conseil. */
export function avisDePrime(donnees, bande) {
  const m = donnees.monstres.liste[bande];
  if (!m) return '';
  const ligne = donnees.ennemis.find((e) => e.id === bande);
  const crainte = donnees.monstres.craintes[/craint:(\w+)/.exec(ligne.codes)?.[1]];
  return `<div class="avis-de-prime"><canvas data-portrait-ennemi="${bande}" width="96" height="96" aria-hidden="true"></canvas>
    <div><p>« ${echapper(m.avis)} »</p><p class="discret">${info('🐾', `${echapper(m.conseil)}${crainte ? ` Il craint ${echapper(crainte)}.` : ''}`)}</p></div></div>`;
}
