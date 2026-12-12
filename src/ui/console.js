// Console de développement (réservée à l'hôte une fois le réseau branché).
// S'ouvre avec le bouton « Console » ou la touche en haut à gauche du clavier.
// Elle termine un combat bloqué (victoire ou repli) et donne ou recharge les capacités des
// champions pour les essais ; chaque usage est noté dans le journal.

import { exporter, importer } from '../core/etat.js';

const AIDE = [
  'aide : cette liste',
  'de 2D6 : lance des dés (D6, 2D6, D3+1, D66…)',
  'nouvelle [champions] [suivants] [graine] : nouvelle mission ; champions = 2 à 6, ou leurs archétypes (sergent,chasseur) ; suivants = 0 à 2',
  'heros [archetype] : un nouveau héros et un suivant rejoignent le groupe (entre deux missions, essais)',
  'ressources [nombre] : ajoute du Bois, de la Pierre, du Fer et des Vivres (1000 par défaut, essais)',
  'ecus [nombre] : ajoute des écus à chaque joueur (100 par défaut, essais)',
  'capacites : donne aux champions leurs six capacités (essais)',
  'recharger : remet à zéro recharges et capacités utilisées',
  'auto : le groupe joue tout seul (ou reprend la main)',
  'avancer : fait un pas du déroulement automatique',
  'victoire : termine le combat par une victoire (noté au journal)',
  'repli : termine le combat par un repli (noté au journal)',
  'graine : affiche la graine de la partie',
  'etat : affiche l\'état de la partie',
  'exporter : copie la sauvegarde en texte',
  'importer texte : recharge une sauvegarde',
];

export class ConsoleDeDeveloppement {
  constructor({ panneau, sortie, formulaire, saisie }, session, commandes = {}) {
    this.panneau = panneau;
    this.sortie = sortie;
    this.saisie = saisie;
    this.session = session;
    this.commandes = commandes;
    formulaire.addEventListener('submit', (e) => {
      e.preventDefault();
      const ligne = saisie.value.trim();
      saisie.value = '';
      if (ligne) this.executer(ligne);
    });
  }

  basculer() {
    this.panneau.hidden = !this.panneau.hidden;
    if (!this.panneau.hidden) this.saisie.focus();
  }

  ecrire(texte, classe = '') {
    const ligne = document.createElement('div');
    ligne.textContent = texte;
    if (classe) ligne.className = classe;
    this.sortie.append(ligne);
    this.sortie.scrollTop = this.sortie.scrollHeight;
  }

  executer(ligne) {
    this.ecrire(`> ${ligne}`, 'commande');
    const [commande, ...args] = ligne.split(/\s+/);
    const session = this.session;
    try {
      switch (commande.toLowerCase()) {
        case 'aide':
          AIDE.forEach((l) => this.ecrire(l));
          break;
        case 'de':
        case 'des':
          session.envoyer({ type: 'lancer', expression: args.join('') || 'D6' });
          break;
        case 'nouvelle': {
          const reste = [...args];
          let champions = 4;
          const nombre = Number(reste[0]);
          if (Number.isInteger(nombre) && nombre >= 1 && nombre <= 6) {
            champions = nombre;
            reste.shift();
          } else {
            // Une liste d'archétypes : « sergent,chasseur,hasard ».
            const connus = new Set([...Object.values(session.etat.regles.capacites ?? {}).map((c) => c.archetype), 'hasard']);
            const liste = (reste[0] ?? '').split(',').filter(Boolean);
            if (liste.length && liste.every((a) => connus.has(a))) {
              champions = liste;
              reste.shift();
            }
          }
          let suivants = 1;
          if (/^[0-2]$/.test(reste[0] ?? '')) suivants = Number(reste.shift());
          this.commandes.nouvelle?.({ champions, suivants, graine: reste.join(' ') });
          this.ecrire(`Nouvelle mission, graine ${session.etat.graine}.`);
          break;
        }
        case 'ressources':
        case 'ecus':
          session.envoyer({ type: 'console', commande: commande.toLowerCase(), nombre: args[0] ?? null });
          break;
        case 'heros':
        case 'héros':
          session.envoyer({ type: 'console', commande: 'heros', archetype: args[0] ?? null });
          break;
        case 'capacites':
        case 'capacités':
          session.envoyer({ type: 'console', commande: 'capacites' });
          this.ecrire('Les champions ont leurs six capacités.');
          break;
        case 'recharger':
          session.envoyer({ type: 'console', commande: 'recharger' });
          this.ecrire('Capacités rechargées.');
          break;
        case 'auto': {
          const actif = this.commandes.basculerAuto?.();
          this.ecrire(actif ? 'Le groupe joue tout seul. Tape « auto » pour reprendre la main.' : 'Le groupe vous rend la main.');
          break;
        }
        case 'avancer':
          session.envoyer({ type: 'avancer' });
          break;
        case 'victoire':
        case 'repli':
          session.envoyer({ type: 'console', commande: commande.toLowerCase() });
          break;
        case 'graine':
          this.ecrire(`graine : ${session.etat.graine}`);
          break;
        case 'etat':
          this.ecrire(JSON.stringify({ ...session.etat, carte: '…', regles: '…' }));
          break;
        case 'exporter': {
          const texte = exporter(session.etat);
          navigator.clipboard?.writeText(texte).then(
            () => this.ecrire('Sauvegarde copiée dans le presse-papiers.'),
            () => this.ecrire(texte),
          );
          break;
        }
        case 'importer':
          session.remplacer(importer(ligne.slice(ligne.indexOf(' ') + 1), this.commandes.donnees));
          this.ecrire('Sauvegarde chargée.');
          break;
        default:
          this.ecrire(`Commande inconnue : ${commande}. Tape « aide ».`, 'erreur');
      }
    } catch (erreur) {
      this.ecrire(erreur.message, 'erreur');
    }
  }
}
