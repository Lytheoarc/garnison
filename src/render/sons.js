// Sons du jeu (après la V1, 10 décembre) : de petits effets synthétisés avec WebAudio, sans aucun
// fichier son. Les recettes (voix, fréquences, durées) et le son de chaque événement sont dans
// data/sons.json. Le navigateur n'ouvre le son qu'après un geste du joueur : avant le premier
// clic ou la première touche, rien ne joue. Le menu coupe et rend le son, et règle quatre potards
// (général, musique, ambiance, bruitages) ; ces choix restent dans le navigateur.
//
// Ambiance et musique (11 décembre), toujours en synthèse et réglées dans data/sons.json :
// une ambiance est faite de nappes qui tournent en boucle (vent, grondement) et de sons épars tirés
// au hasard (corbeau, cloche lointaine, craquement) ; la musique est un bourdon et une mélodie lente
// inventée phrase après phrase, sans fin. On dit ce qu'on veut entendre (`ambiance`, `musique`,
// ou `pourEcran`) à n'importe quel moment : rien ne démarre avant le premier geste du joueur, et
// le bouton de coupure fait tout taire. Bruitages, ambiance et musique ont chacun leur volume.

const CLE = 'garnison-son';
const CLE_POTARDS = 'garnison-volumes';
const FAMILLES = ['bruitages', 'ambiance', 'musique'];
const PASSES = { bas: 'lowpass', bande: 'bandpass', haut: 'highpass' };

/** Le son d'un événement, ou null : les cas qui dépendent du contenu de l'événement, puis la table. */
function sonDeLEvenement(reglages, e) {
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

// ---------- Musique : hauteurs et phrases (sans WebAudio, pour pouvoir les vérifier) ----------

/** Un nombre, ou un tirage entre deux bornes [min, max]. */
const entre = (v, hasard = Math.random) => (Array.isArray(v) ? v[0] + hasard() * (v[1] - v[0]) : v);
const tirer = (liste, hasard = Math.random) => liste[Math.min(liste.length - 1, Math.floor(hasard() * liste.length))];
const liste = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

/** La fréquence d'un degré de la gamme (0 : la fondamentale ; 7 : son octave dans une gamme de sept notes). */
function frequenceDuDegre(musique, degre, octave = 0) {
  const gamme = musique.gamme;
  const rang = ((degre % gamme.length) + gamme.length) % gamme.length;
  return musique.fondamentale * 2 ** (octave + Math.floor(degre / gamme.length) + gamme[rang] / 12);
}

/**
 * Une phrase de la mélodie, à partir du degré `depart` : une marche par petits pas dans l'étendue,
 * des durées tirées au hasard, quelques silences, puis une note longue sur un degré de repos.
 * Rend { notes: [{ degre, debut, duree }] (en temps), duree (temps, respiration comprise), degre }.
 */
function phraseMusicale(musique, depart = 0, hasard = Math.random) {
  const m = musique.melodie;
  const [bas, haut] = m.etendue;
  const nombre = Math.round(entre(m.phrase, hasard));
  const notes = [];
  let degre = Math.max(bas, Math.min(haut, depart));
  let quand = 0;
  for (let i = 0; i < nombre; i++) {
    const derniere = i === nombre - 1;
    if (derniere) {
      // Le repos le plus proche : la phrase se pose.
      degre = m.repos.reduce((mieux, r) => (Math.abs(r - degre) < Math.abs(mieux - degre) ? r : mieux), m.repos[0]);
    } else if (i > 0) {
      let suivant = degre + tirer(m.pas, hasard);
      // Aux bords de l'étendue, la marche rebrousse chemin.
      if (suivant > haut) suivant = haut - (suivant - haut);
      if (suivant < bas) suivant = bas + (bas - suivant);
      degre = Math.max(bas, Math.min(haut, suivant));
    }
    const duree = derniere ? entre(m.finale, hasard) : tirer(m.durees, hasard);
    if (derniere || i === 0 || hasard() >= (m.silence ?? 0)) notes.push({ degre, debut: quand, duree });
    quand += duree;
  }
  return { notes, duree: quand + entre(m.respiration, hasard), degre };
}

export class Sons {
  constructor(reglages, stockage = globalThis.localStorage) {
    this.reglages = reglages;
    this.stockage = stockage;
    this.contexte = null;
    this.bruits = {};
    this.bus = null;
    // Ce qu'on veut entendre, et ce qui joue vraiment (rien avant le premier geste, rien si le son est coupé).
    this.ambianceVoulue = null;
    this.musiqueVoulue = false;
    this.ambianceEnCours = null;
    this.musiqueEnCours = null;
    try {
      this.coupe = stockage?.getItem(CLE) === 'non';
    } catch {
      this.coupe = false;
    }
    // Les potards du joueur, de 0 à 1 ; au départ, ceux de data/sons.json.
    this.potards = { general: 1, musique: 1, ambiance: 1, bruitages: 1, ...this.reglages.potards };
    try {
      const gardes = JSON.parse(stockage?.getItem(CLE_POTARDS) ?? '{}');
      for (const k of Object.keys(this.potards)) if (Number.isFinite(gardes[k])) this.potards[k] = gardes[k];
    } catch {
      // Réglage illisible : celui des données.
    }
    // Jeu caché (autre onglet, fenêtre réduite) ou laissé de côté (la fenêtre a perdu le focus, ce
    // que fait aussi un panneau fermé qui se croit visible) : le son se suspend, et reprend au retour.
    this.horsFocus = false;
    globalThis.document?.addEventListener?.('visibilitychange', () => this.selonVisibilite());
    globalThis.addEventListener?.('blur', () => {
      this.horsFocus = true;
      this.selonVisibilite();
    });
    globalThis.addEventListener?.('focus', () => {
      this.horsFocus = false;
      this.selonVisibilite();
    });
  }

  /** Vrai si le joueur ne regarde pas le jeu : page cachée, ou fenêtre sans focus (réglable : sourdineHorsFocus). */
  ailleurs() {
    if (globalThis.document?.hidden) return true;
    return this.reglages.sourdineHorsFocus !== false && this.horsFocus;
  }

  /** Suspend tout le son quand le joueur ne regarde pas le jeu ; le reprend à son retour, si le son n'est pas coupé. */
  selonVisibilite() {
    const ctx = this.contexte;
    if (!ctx) return;
    if (this.ailleurs()) {
      if (ctx.state === 'running') ctx.suspend()?.catch?.(() => {});
    } else if (!this.coupe && ctx.state === 'suspended') {
      ctx.resume()?.then?.(() => this.accorder(), () => {});
    }
  }

  /** À appeler sur un geste du joueur : le navigateur ouvre alors le son, et l'ambiance voulue démarre. */
  debloquer() {
    // Un vrai geste dans la page lui donne le focus ; un clic simulé dans une fenêtre laissée de côté, non.
    this.horsFocus = globalThis.document?.hasFocus ? !globalThis.document.hasFocus() : false;
    if (this.coupe || this.ailleurs()) return;
    if (!this.contexte) {
      const Contexte = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!Contexte) return;
      this.contexte = new Contexte();
    }
    if (this.contexte.state === 'suspended') this.contexte.resume()?.then?.(() => this.accorder(), () => {});
    else this.accorder();
  }

  basculer() {
    this.coupe = !this.coupe;
    try {
      this.stockage?.setItem(CLE, this.coupe ? 'non' : 'oui');
    } catch {
      // Stockage refusé : le choix vaut pour cette page seulement.
    }
    if (this.coupe) this.taire();
    else this.debloquer();
    return this.coupe;
  }

  /** La position d'un potard, de 0 à 1 : general, musique, ambiance ou bruitages. */
  reglage(famille) {
    return this.potards[famille];
  }

  /** Tourne un potard : on l'entend tout de suite, et le navigateur le garde. */
  regler(famille, valeur) {
    this.potards[famille] = Math.min(1, Math.max(0, valeur));
    try {
      this.stockage?.setItem(CLE_POTARDS, JSON.stringify(this.potards));
    } catch {
      // Stockage refusé : le réglage vaut pour cette page seulement.
    }
    if (!this.bus) return;
    for (const f of FAMILLES) this.bus[f].gain.setTargetAtTime(this.volume(f), this.contexte.currentTime, 0.05);
  }

  /** Le volume d'une famille de sons : celui des données, réduit par son potard et le potard général. */
  volume(famille) {
    return (this.reglages.volumes?.[famille] ?? 0.3) * this.potards[famille] * this.potards.general;
  }

  /** Une sortie par famille de sons, chacune à son volume. */
  sorties() {
    if (this.bus?.contexte === this.contexte) return this.bus;
    const ctx = this.contexte;
    this.bus = { contexte: ctx };
    for (const famille of FAMILLES) {
      const gain = ctx.createGain();
      gain.gain.value = this.volume(famille);
      gain.connect(ctx.destination);
      this.bus[famille] = gain;
    }
    return this.bus;
  }

  /** Du bruit blanc, fait une fois par durée (une seconde pour les bruitages, plus long pour les nappes). */
  tamponDeBruit(secondes = 1) {
    if (this.bruits[secondes]) return this.bruits[secondes];
    const ctx = this.contexte;
    const tampon = ctx.createBuffer(1, Math.round(ctx.sampleRate * secondes), ctx.sampleRate);
    const canal = tampon.getChannelData(0);
    for (let i = 0; i < canal.length; i++) canal[i] = Math.random() * 2 - 1;
    this.bruits[secondes] = tampon;
    return tampon;
  }

  /**
   * Programme les voix d'une recette à l'instant `debut`, vers `sortie`. `gain` multiplie le volume
   * de chaque voix, `hauteur` leurs fréquences (un corbeau n'a jamais deux fois la même voix).
   */
  voix(recette, { debut: t0, sortie, gain: force = 1, hauteur = 1 }) {
    const ctx = this.contexte;
    for (const v of recette) {
      const debut = t0 + (v.debut ?? 0);
      const fin = debut + (v.duree ?? 0.1);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, debut);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, (v.gain ?? 0.3) * force), debut + Math.min(v.attaque ?? 0.01, (v.duree ?? 0.1) / 2));
      gain.gain.exponentialRampToValueAtTime(0.0001, fin);
      let source;
      if (v.type === 'bruit') {
        source = ctx.createBufferSource();
        source.buffer = this.tamponDeBruit();
        source.loop = true;
      } else {
        source = ctx.createOscillator();
        source.type = v.type ?? 'sine';
        const [f0, f1] = (v.f ?? [440, 440]).map((f) => f * hauteur);
        source.frequency.setValueAtTime(f0, debut);
        if (f1 !== f0) source.frequency.exponentialRampToValueAtTime(Math.max(1, f1), fin);
        // Vibrato : la hauteur tremble (la voix rauque d'un corbeau, le cri d'une chouette).
        if (v.vibrato) {
          const onde = ctx.createOscillator();
          const ecart = ctx.createGain();
          onde.frequency.value = v.vibrato.f;
          ecart.gain.value = v.vibrato.ecart * hauteur;
          onde.connect(ecart);
          ecart.connect(source.frequency);
          onde.start(debut);
          onde.stop(fin + 0.02);
        }
      }
      let etage = source;
      if (v.filtre) {
        const filtre = ctx.createBiquadFilter();
        filtre.type = PASSES[v.passe] ?? 'lowpass';
        filtre.frequency.value = v.filtre;
        if (v.q) filtre.Q.value = v.q;
        etage.connect(filtre);
        etage = filtre;
      }
      etage.connect(gain);
      gain.connect(sortie);
      source.start(debut);
      source.stop(fin + 0.02);
    }
  }

  /** Joue un son de data/sons.json, `decalage` secondes plus tard. */
  jouer(nom, decalage = 0) {
    const recette = this.reglages.sons?.[nom];
    const ctx = this.contexte;
    if (this.coupe || !recette || !ctx || ctx.state !== 'running') return;
    this.voix(recette, { debut: ctx.currentTime + decalage, sortie: this.sorties().bruitages });
  }

  /** Les sons d'une mise à jour du moteur, un peu espacés. */
  pourEvenements(evenements) {
    if (this.coupe || !this.contexte) return;
    sonsDesEvenements(this.reglages, evenements).forEach((nom, i) => this.jouer(nom, i * (this.reglages.ecart ?? 0.09)));
  }

  // ---------- Ambiance et musique ----------

  /** L'ambiance à entendre (un nom de data/sons.json, ou null pour le silence) : on y passe en fondu. */
  ambiance(nom) {
    this.ambianceVoulue = nom && this.reglages.ambiances?.[nom] ? nom : null;
    this.accorder();
  }

  /** Lance ou arrête la musique. */
  musique(actif = true) {
    this.musiqueVoulue = Boolean(actif) && Boolean(this.reglages.musique);
    this.accorder();
  }

  /** L'ambiance et la musique d'un écran du jeu (« combat », « carte », « apres »), d'après data/sons.json. */
  pourEcran(ecran) {
    const voulu = this.reglages.ecrans?.[ecran] ?? {};
    this.ambiance(voulu.ambiance ?? null);
    this.musique(Boolean(voulu.musique));
  }

  /** Met ce qui joue d'accord avec ce qu'on veut entendre, dès que le son est ouvert. Ne coûte rien si tout y est. */
  accorder() {
    const ctx = this.contexte;
    if (this.coupe || !ctx || ctx.state !== 'running') return;
    const fondu = this.reglages.fondu ?? 3;
    if ((this.ambianceEnCours?.nom ?? null) !== this.ambianceVoulue) {
      this.arreter(this.ambianceEnCours, fondu);
      this.ambianceEnCours = this.ambianceVoulue ? this.demarrerAmbiance(this.ambianceVoulue, fondu) : null;
    }
    if (Boolean(this.musiqueEnCours) !== this.musiqueVoulue) {
      this.arreter(this.musiqueEnCours, fondu);
      this.musiqueEnCours = this.musiqueVoulue ? this.demarrerMusique(fondu) : null;
    }
  }

  /** Le son est coupé : ambiance et musique s'éteignent vite ; elles reprendront au retour du son. */
  taire() {
    this.arreter(this.ambianceEnCours, 0.25);
    this.arreter(this.musiqueEnCours, 0.25);
    this.ambianceEnCours = null;
    this.musiqueEnCours = null;
  }

  /** Une piste (ambiance ou musique) : sa sortie qui monte en fondu, ses sources, ses minuteries. */
  ouvrirPiste(famille, fondu) {
    const ctx = this.contexte;
    const sortie = ctx.createGain();
    sortie.gain.setValueAtTime(0, ctx.currentTime);
    sortie.gain.linearRampToValueAtTime(1, ctx.currentTime + fondu);
    sortie.connect(this.sorties()[famille]);
    return { sortie, sources: [], minuteries: new Set(), actif: true };
  }

  /** Éteint une piste en fondu, arrête ses boucles et ses minuteries. */
  arreter(piste, fondu) {
    if (!piste) return;
    piste.actif = false;
    for (const id of piste.minuteries) clearTimeout(id);
    piste.minuteries.clear();
    const ctx = this.contexte;
    const t = ctx.currentTime;
    piste.sortie.gain.cancelScheduledValues(t);
    piste.sortie.gain.setValueAtTime(piste.sortie.gain.value, t);
    piste.sortie.gain.linearRampToValueAtTime(0, t + fondu);
    for (const source of piste.sources) {
      try {
        source.stop(t + fondu + 0.1);
      } catch {
        // Source déjà arrêtée.
      }
    }
    setTimeout(() => piste.sortie.disconnect(), (fondu + 0.5) * 1000);
  }

  /** Une minuterie attachée à une piste : elle ne sonne plus une fois la piste arrêtée. */
  plusTard(piste, secondes, faire) {
    const id = setTimeout(() => {
      piste.minuteries.delete(id);
      if (piste.actif) faire();
    }, Math.max(0, secondes) * 1000);
    piste.minuteries.add(id);
  }

  /** Une onde lente qui fait respirer un réglage (volume d'une nappe, fréquence d'un filtre) ; sa période varie un peu d'une fois à l'autre. */
  onde(piste, periode, ampleur, reglage) {
    const ctx = this.contexte;
    const onde = ctx.createOscillator();
    const force = ctx.createGain();
    onde.frequency.value = 1 / (periode * (0.85 + 0.3 * Math.random()));
    force.gain.value = ampleur;
    onde.connect(force);
    force.connect(reglage);
    onde.start();
    piste.sources.push(onde);
  }

  /**
   * Une nappe : un son tenu, en boucle. `type` : bruit (filtré : le vent) ou une forme d'onde à la
   * fréquence `f`, doublée d'une seconde voix désaccordée de `desaccord` centièmes (un battement).
   * `houle` fait respirer son volume, `balayage` déplace son filtre.
   */
  nappe(piste, n) {
    const ctx = this.contexte;
    const gain = ctx.createGain();
    gain.gain.value = n.gain ?? 0.1;
    for (const h of liste(n.houle)) this.onde(piste, h.periode, (n.gain ?? 0.1) * h.ampleur, gain.gain);
    let entree = gain;
    if (n.filtre) {
      const filtre = ctx.createBiquadFilter();
      filtre.type = PASSES[n.passe] ?? 'lowpass';
      filtre.frequency.value = n.filtre;
      if (n.q) filtre.Q.value = n.q;
      for (const b of liste(n.balayage)) this.onde(piste, b.periode, b.ecart, filtre.frequency);
      filtre.connect(gain);
      entree = filtre;
    }
    const sources = [];
    if (n.type === 'bruit') {
      const source = ctx.createBufferSource();
      source.buffer = this.tamponDeBruit(4);
      source.loop = true;
      sources.push(source);
    } else {
      for (const centiemes of [0, ...(n.desaccord ? [n.desaccord] : [])]) {
        const source = ctx.createOscillator();
        source.type = n.type ?? 'sine';
        source.frequency.value = n.f ?? 110;
        source.detune.value = centiemes;
        sources.push(source);
      }
    }
    for (const source of sources) {
      source.connect(entree);
      source.start();
      piste.sources.push(source);
    }
    gain.connect(piste.sortie);
  }

  /** Un son épars : il revient à intervalles irréguliers, plus ou moins fort, plus ou moins aigu, d'un côté ou de l'autre. */
  semer(piste, e, premier = true) {
    const recette = this.reglages.sons?.[e.son];
    if (!recette) return;
    const [min, max] = e.chaque;
    // La première fois peut venir plus tôt : on n'attend pas une minute la première cloche.
    const attente = premier ? entre([min * 0.3, max * 0.7]) : entre([min, max]);
    this.plusTard(piste, attente, () => {
      const ctx = this.contexte;
      if (ctx.state === 'running') {
        const gain = ctx.createGain();
        gain.gain.value = entre(e.gain ?? 1);
        if (e.cote && ctx.createStereoPanner) {
          const cote = ctx.createStereoPanner();
          cote.pan.value = (Math.random() * 2 - 1) * e.cote;
          gain.connect(cote);
          cote.connect(piste.sortie);
        } else gain.connect(piste.sortie);
        this.voix(recette, { debut: ctx.currentTime + 0.05, sortie: gain, hauteur: entre(e.hauteur ?? 1) });
      }
      this.semer(piste, e, false);
    });
  }

  demarrerAmbiance(nom, fondu) {
    const recette = this.reglages.ambiances[nom];
    const piste = this.ouvrirPiste('ambiance', fondu);
    piste.nom = nom;
    for (const n of recette.nappes ?? []) this.nappe(piste, n);
    for (const e of recette.epars ?? []) this.semer(piste, e);
    return piste;
  }

  /**
   * Une note de la mélodie : une attaque douce, la note tenue qui faiblit jusqu'à son « soutien »,
   * puis une queue qui s'éteint en débordant sur la note suivante (« tenue »).
   */
  note(piste, frequence, debut, duree, m) {
    const ctx = this.contexte;
    const fin = debut + duree * Math.max(1, m.tenue ?? 1.5);
    const gain = ctx.createGain();
    const force = (m.gain ?? 0.2) * (0.8 + 0.4 * Math.random());
    gain.gain.setValueAtTime(0.0001, debut);
    gain.gain.linearRampToValueAtTime(force, debut + Math.min(m.attaque ?? 0.05, duree / 2));
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, force * (m.soutien ?? 0.35)), debut + duree);
    gain.gain.exponentialRampToValueAtTime(0.0001, fin + 0.01);
    const source = ctx.createOscillator();
    source.type = m.type ?? 'triangle';
    source.frequency.value = frequence;
    let etage = source;
    if (m.filtre) {
      const filtre = ctx.createBiquadFilter();
      filtre.type = 'lowpass';
      filtre.frequency.value = m.filtre;
      etage.connect(filtre);
      etage = filtre;
    }
    etage.connect(gain);
    gain.connect(piste.sortie);
    source.start(debut);
    source.stop(fin + 0.05);
  }

  /** Écrit la phrase suivante de la mélodie à partir de l'instant `quand`, puis prévoit celle d'après. */
  ecrirePhrase(piste, quand) {
    const ctx = this.contexte;
    const r = this.reglages.musique;
    // Son suspendu par le navigateur (onglet endormi) : on attend sans rien écrire.
    if (ctx.state !== 'running') {
      this.plusTard(piste, 1, () => this.ecrirePhrase(piste, quand));
      return;
    }
    const depart = Math.max(quand, ctx.currentTime + 0.1);
    const phrase = phraseMusicale(r, piste.degre);
    piste.degre = phrase.degre;
    const m = r.melodie;
    for (const n of phrase.notes) {
      // Un rien de flottement : personne ne joue pile sur le temps.
      const debut = depart + n.debut * r.temps + Math.random() * (m.flou ?? 0);
      this.note(piste, frequenceDuDegre(r, n.degre, m.octave ?? 0), debut, n.duree * r.temps, m);
    }
    const suite = depart + phrase.duree * r.temps;
    this.plusTard(piste, suite - ctx.currentTime - 1.5, () => this.ecrirePhrase(piste, suite));
  }

  demarrerMusique(fondu) {
    const r = this.reglages.musique;
    const piste = this.ouvrirPiste('musique', fondu);
    piste.degre = r.melodie.depart ?? 0;
    // Le bourdon : des notes tenues sous la mélodie (la fondamentale et sa quinte, à l'octave grave).
    const b = r.bourdon;
    for (const degre of b?.degres ?? []) this.nappe(piste, { ...b, f: frequenceDuDegre(r, degre, b.octave ?? -1) });
    this.ecrirePhrase(piste, this.contexte.currentTime + (r.entree ?? 2));
    return piste;
  }
}
