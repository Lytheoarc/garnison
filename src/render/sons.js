// Sons du jeu (après la V1, 10 décembre) : de petits effets synthétisés avec WebAudio, sans aucun
// fichier son. Les recettes (voix, fréquences, durées) et le son de chaque événement sont dans
// data/sons.json. Le navigateur n'ouvre le son qu'après un geste du joueur : avant le premier
// clic ou la première touche, rien ne joue. Le bouton du bandeau coupe et rend le son ; le choix
// reste dans le navigateur.

const CLE = 'garnison-son';

/** Le son d'un événement, ou null : les cas qui dépendent du contenu de l'événement, puis la table. */
export function sonDeLEvenement(reglages, e) {
  if (e.type === 'phase') return e.phase === 'recuperation' ? (e.camp === 'joueurs' ? 'tour-joueurs' : 'tour-ennemis') : null;
  if (e.type === 'pret') return e.pret ? 'pret' : null;
  if (e.type === 'fin') return e.issue?.victoire ? 'victoire' : 'defaite';
  return reglages.evenements?.[e.type] ?? null;
}

/** Les sons d'une mise à jour : chacun une fois, dans l'ordre, au plus `max`. */
export function sonsDesEvenements(reglages, evenements) {
  const noms = [];
  for (const e of evenements) {
    const nom = sonDeLEvenement(reglages, e);
    if (nom && reglages.sons?.[nom] && !noms.includes(nom)) noms.push(nom);
  }
  return noms.slice(0, reglages.max ?? 4);
}

export class Sons {
  constructor(reglages, stockage = globalThis.localStorage) {
    this.reglages = reglages;
    this.stockage = stockage;
    this.contexte = null;
    this.bruit = null;
    try {
      this.coupe = stockage?.getItem(CLE) === 'non';
    } catch {
      this.coupe = false;
    }
  }

  /** À appeler sur un geste du joueur : le navigateur ouvre alors le son. */
  debloquer() {
    if (this.coupe) return;
    if (!this.contexte) {
      const Contexte = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!Contexte) return;
      this.contexte = new Contexte();
    }
    if (this.contexte.state === 'suspended') this.contexte.resume();
  }

  basculer() {
    this.coupe = !this.coupe;
    try {
      this.stockage?.setItem(CLE, this.coupe ? 'non' : 'oui');
    } catch {
      // Stockage refusé : le choix vaut pour cette page seulement.
    }
    if (!this.coupe) this.debloquer();
    return this.coupe;
  }

  /** Une seconde de bruit blanc, faite une fois. */
  tamponDeBruit() {
    if (this.bruit) return this.bruit;
    const ctx = this.contexte;
    this.bruit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const canal = this.bruit.getChannelData(0);
    for (let i = 0; i < canal.length; i++) canal[i] = Math.random() * 2 - 1;
    return this.bruit;
  }

  /** Joue un son de data/sons.json, `decalage` secondes plus tard. */
  jouer(nom, decalage = 0) {
    const voix = this.reglages.sons?.[nom];
    const ctx = this.contexte;
    if (this.coupe || !voix || !ctx || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + decalage;
    const volume = this.reglages.volume ?? 0.35;
    for (const v of voix) {
      const debut = t0 + (v.debut ?? 0);
      const fin = debut + (v.duree ?? 0.1);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, debut);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, (v.gain ?? 0.3) * volume), debut + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, fin);
      let source;
      if (v.type === 'bruit') {
        source = ctx.createBufferSource();
        source.buffer = this.tamponDeBruit();
      } else {
        source = ctx.createOscillator();
        source.type = v.type ?? 'sine';
        const [f0, f1] = v.f ?? [440, 440];
        source.frequency.setValueAtTime(f0, debut);
        if (f1 !== f0) source.frequency.exponentialRampToValueAtTime(Math.max(1, f1), fin);
      }
      let sortie = source;
      if (v.filtre) {
        const filtre = ctx.createBiquadFilter();
        filtre.type = 'lowpass';
        filtre.frequency.value = v.filtre;
        sortie.connect(filtre);
        sortie = filtre;
      }
      sortie.connect(gain);
      gain.connect(ctx.destination);
      source.start(debut);
      source.stop(fin + 0.02);
    }
  }

  /** Les sons d'une mise à jour du moteur, un peu espacés. */
  pourEvenements(evenements) {
    if (this.coupe || !this.contexte) return;
    sonsDesEvenements(this.reglages, evenements).forEach((nom, i) => this.jouer(nom, i * (this.reglages.ecart ?? 0.09)));
  }
}
