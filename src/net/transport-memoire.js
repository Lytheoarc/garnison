// Transport sans réseau, pour les tests automatiques : même interface que transport-peerjs.js.
// Un « réseau » en mémoire relie un hôte et ses clients ; les messages passent en texte (comme sur
// le vrai canal), arrivent dans l'ordre et plus tard (tâche suivante). On peut perdre des messages
// et couper une connexion pour simuler les incidents.

class ConnexionMemoire {
  constructor(reseau, id) {
    this.reseau = reseau;
    this.id = id;
    this.autre = null;
    this.ouverte = true;
    this.ecouteursMessage = [];
    this.ecouteursFermeture = [];
    /** Fonction (message) → vrai pour perdre ce message en route (tests). */
    this.perte = null;
  }

  envoyer(message) {
    if (!this.ouverte || !this.autre) return;
    if (this.perte?.(message)) return;
    const texte = JSON.stringify(message);
    const autre = this.autre;
    this.reseau.livrer(() => {
      if (!autre.ouverte) return;
      const recu = JSON.parse(texte);
      for (const f of autre.ecouteursMessage) f(recu);
    });
  }

  surMessage(f) {
    this.ecouteursMessage.push(f);
  }

  surFermeture(f) {
    this.ecouteursFermeture.push(f);
  }

  /** Ferme les deux bouts, comme une coupure réseau. */
  fermer() {
    for (const c of [this, this.autre]) {
      if (!c?.ouverte) continue;
      c.ouverte = false;
      this.reseau.livrer(() => c.ecouteursFermeture.forEach((f) => f()));
    }
  }
}

export class ReseauMemoire {
  constructor() {
    this.salons = new Map();
    this.file = [];
    this.compteur = 0;
  }

  livrer(f) {
    this.file.push(f);
    if (this.file.length === 1) setTimeout(() => this.vider(), 0);
  }

  vider() {
    while (this.file.length) this.file.shift()();
  }

  /** Attend que plus aucun message ne soit en route (tests). */
  async calme() {
    for (let i = 0; i < 200; i++) {
      await new Promise((ok) => setTimeout(ok, 0));
      if (!this.file.length) return;
    }
  }

  /** L'hôte ouvre son salon. Même interface que ouvrirSalon() de transport-peerjs.js. */
  async ouvrirSalon(code) {
    if (this.salons.has(code)) throw Object.assign(new Error('code déjà pris'), { raison: 'pris' });
    const ecouteurs = [];
    const salon = {
      code,
      surConnexion: (f) => ecouteurs.push(f),
      fermer: () => this.salons.delete(code),
      ecouteurs,
    };
    this.salons.set(code, salon);
    return salon;
  }

  /** Un client rejoint un salon. Rend sa connexion vers l'hôte. */
  async rejoindre(code) {
    const salon = this.salons.get(code);
    if (!salon) throw Object.assign(new Error('salon introuvable'), { raison: 'introuvable' });
    const n = ++this.compteur;
    const client = new ConnexionMemoire(this, `client-${n}`);
    const hote = new ConnexionMemoire(this, `hote-${n}`);
    client.autre = hote;
    hote.autre = client;
    this.livrer(() => salon.ecouteurs.forEach((f) => f(hote)));
    return client;
  }
}
