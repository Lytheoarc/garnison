// Console de développement (réservée à l'hôte une fois le réseau branché).
// S'ouvre avec le bouton « Console » ou la touche en haut à gauche du clavier.

import { creerPartie, exporter, importer } from '../core/etat.js';

const AIDE = [
  'aide : cette liste',
  'de 2D6 : lance des dés (D6, 2D6, D3+1, D66…)',
  'deplacer q r : déplace la recrue vers la case (q, r)',
  'tour : termine le tour',
  'nouvelle [graine] : nouvelle partie, avec la graine donnée ou au hasard',
  'graine : affiche la graine de la partie',
  'etat : affiche l\'état de la partie',
  'exporter : copie la sauvegarde en texte',
  'importer texte : recharge une sauvegarde',
];

export class ConsoleDeDeveloppement {
  constructor({ panneau, sortie, formulaire, saisie }, session) {
    this.panneau = panneau;
    this.sortie = sortie;
    this.saisie = saisie;
    this.session = session;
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
        case 'deplacer':
          session.envoyer({ type: 'deplacer', pion: 'p1', q: Number(args[0]), r: Number(args[1]) });
          break;
        case 'tour':
          session.envoyer({ type: 'finir-tour' });
          break;
        case 'nouvelle':
          session.remplacer(creerPartie({ graine: args.join(' ') || `partie-${Date.now().toString(36)}` }), 'nouvelle-partie');
          break;
        case 'graine':
          this.ecrire(`graine : ${session.etat.graine}`);
          break;
        case 'etat':
          this.ecrire(JSON.stringify(session.etat));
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
