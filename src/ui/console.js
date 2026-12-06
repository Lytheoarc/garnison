// Console de développement (réservée à l'hôte une fois le réseau branché).
// S'ouvre avec le bouton « Console » ou la touche en haut à gauche du clavier.
// Elle termine un combat bloqué (victoire ou repli) ; chaque usage est noté dans le journal.

import { exporter, importer } from '../core/etat.js';

const AIDE = [
  'aide : cette liste',
  'de 2D6 : lance des dés (D6, 2D6, D3+1, D66…)',
  'nouvelle [personnages] [graine] : nouvelle mission, 2 à 6 personnages',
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
          const personnages = Number(args[0]);
          const avecNombre = Number.isInteger(personnages) && personnages >= 2 && personnages <= 6;
          const graine = (avecNombre ? args.slice(1) : args).join(' ');
          this.commandes.nouvelle?.({ personnages: avecNombre ? personnages : 4, graine });
          this.ecrire(`Nouvelle mission, graine ${session.etat.graine}.`);
          break;
        }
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
          session.remplacer(importer(ligne.slice(ligne.indexOf(' ') + 1)));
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
