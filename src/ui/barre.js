// Barre de capacités sous la carte de combat, à la manière d'un jeu de rôle tactique : le personnage,
// puis une plaque par capacité. Sa hauteur ne change jamais, quel que soit le personnage choisi :
// la carte ne saute pas. Les choix partent à app.js, qui tient le ciblage.

import * as Q from '../core/requetes.js';
import * as K from '../core/capacites.js';
import { joueursDuGroupe } from '../render/couleurs.js';
import { echapper } from './forme.js';
import { etatCapacite, texteLimite } from './textes.js';

const COURT = { joueurs: 'Main', charges: 'Charge', mouvement: 'Mouv.', tir: 'Tir', 'corps-a-corps': 'Corps à corps', passive: 'Passive' };

export class BarreCapacites {
  /**
   * `zones` : { barre, bulle, centre } ; `api` : { etat(), ui, championActif(etat), selectionne(etat),
   * choisirCapacite(u, id), choisir(id), ouvrirFiche(id), redessiner(), dessinerPortrait(canvas, u) }.
   */
  constructor(zones, api) {
    this.zones = zones;
    this.api = api;
  }

  afficher(etat) {
    const { barre } = this.zones;
    barre.hidden = Boolean(etat.issue) || (etat.mode ?? 'combat') !== 'combat';
    if (barre.hidden) return;
    const u = this.api.championActif(etat);
    if (!u) {
      const s = this.api.selectionne(etat);
      const vide = document.createElement('div');
      vide.className = 'barre-vide';
      vide.textContent = s?.camp === 'joueurs' ? `${s.nom} : un suivant n'a pas de capacités de champion.` : 'Cliquez sur un personnage pour voir ses capacités.';
      barre.replaceChildren(...(s?.camp === 'joueurs' ? [this.tete(etat, s)] : []), vide);
      return;
    }
    barre.replaceChildren(this.tete(etat, u), ...u.capacites.map((c, i) => this.plaque(etat, u, c, i)));
  }

  tete(etat, u) {
    const tete = document.createElement('div');
    tete.className = 'barre-tete';
    tete.style.setProperty('--joueur-couleur', joueursDuGroupe(etat).get(u.id)?.couleur);
    tete.innerHTML = `<canvas class="portrait" width="96" height="96" aria-hidden="true"></canvas><div><strong>${echapper(u.nom)}</strong><span class="discret">${echapper(u.metier)}</span>${Q.surCarte(u) ? '' : '<span class="discret">hors de combat</span>'}</div>`;
    tete.title = 'Double clic : fiche complète';
    this.api.dessinerPortrait(tete.querySelector('canvas'), u);
    tete.addEventListener('click', () => { if (Q.surCarte(u)) this.api.choisir(u.id); });
    tete.addEventListener('dblclick', () => this.api.ouvrirFiche(u.id));
    return tete;
  }

  plaque(etat, u, c, i) {
    const { ui } = this.api;
    const def = K.definition(etat, c.id);
    const d = K.disponibilite(etat, u, c.id);
    const b = document.createElement('button');
    b.type = 'button';
    const enCiblage = ui.capacite?.id === c.id && ui.capacite?.champion === u.id;
    const auCoup = etat.attente === 'choix' && ui.coupCapacite === c.id;
    b.className = ['capacite', d.ok ? 'prete' : '', d.verrouillee ? 'verrou' : '', d.passive ? 'passive' : '', d.epuisee ? 'epuisee' : '', d.recharge ? 'recharge' : '', enCiblage || auCoup ? 'choisie' : ''].filter(Boolean).join(' ');
    b.innerHTML = `<span class="touche">${i + 1}</span><span class="icone">${def.icone}</span><span class="nom">${def.nom}</span><span class="moment">${COURT[def.phase]}</span>${d.recharge ? `<span class="compte">${d.recharge}</span>` : ''}${d.verrouillee ? '<span class="cadenas">🔒</span>' : ''}`;
    b.addEventListener('click', () => this.api.choisirCapacite(u, c.id));
    b.addEventListener('mouseenter', () => { ui.bulleBarre = { champion: u.id, id: c.id }; this.afficherBulle(b); this.api.redessiner(); });
    b.addEventListener('mouseleave', () => { ui.bulleBarre = null; this.zones.bulle.hidden = true; this.api.redessiner(); });
    return b;
  }

  /** Bulle d'une capacité survolée dans la barre : moment, limite, effet, et pourquoi elle attend. */
  afficherBulle(bouton) {
    const etat = this.api.etat();
    const { bulle, centre } = this.zones;
    const u = Q.combattant(etat, this.api.ui.bulleBarre.champion);
    const def = K.definition(etat, this.api.ui.bulleBarre.id);
    const limite = texteLimite(def, u.capacites.find((c) => c.id === def.id)) || 'toujours active';
    bulle.innerHTML = `<strong>${def.icone} ${def.nom}</strong> <span class="discret">· ${K.PHASES_CAPACITE[def.phase]} · ${limite}</span><div>${def.description}</div><div class="discret">${etatCapacite(etat, u, def.id)}</div>`;
    bulle.hidden = false;
    const zone = centre.getBoundingClientRect();
    const r = bouton.getBoundingClientRect();
    bulle.style.left = `${Math.max(8, Math.min(r.left - zone.left, zone.width - bulle.offsetWidth - 8))}px`;
    bulle.style.top = `${r.top - zone.top - bulle.offsetHeight - 8}px`;
  }
}
