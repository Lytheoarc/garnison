// Les deux emplacements de sauvegarde du navigateur, et le fichier texte d'une campagne (V2,
// 11 décembre). Le premier emplacement garde la clé d'avant la V2 : une partie en cours n'est
// pas perdue. Du rangement seulement : aucune règle ici.

import { exporter, importer } from '../core/etat.js';

export const EMPLACEMENTS = [1, 2];
const CLES = { 1: 'garnison-combat', 2: 'garnison-combat-2' };
// L'emplacement en cours et l'heure de chaque enregistrement : { actif, quand: { 1, 2 } }.
const CLE_REGISTRE = 'garnison-emplacements';
// L'état de départ de l'étape en cours (combat, retour, carte), pour « Reprendre au début de l'étape ».
const CLE_ETAPE = 'garnison-etape';

export class Sauvegardes {
  /** `donnees` : les tables du jour, pour remettre à niveau une partie d'avant. */
  constructor(donnees, stockage = globalThis.localStorage) {
    this.donnees = donnees;
    this.stockage = stockage;
  }

  lireCle(cle) {
    try { return this.stockage?.getItem(cle) ?? null; } catch { return null; }
  }

  ecrireCle(cle, valeur) {
    try {
      if (valeur == null) this.stockage.removeItem(cle);
      else this.stockage.setItem(cle, valeur);
      return true;
    } catch {
      // Navigation privée ou stockage plein : la partie continue sans sauvegarde.
      return false;
    }
  }

  registre() {
    try { return JSON.parse(this.lireCle(CLE_REGISTRE)) ?? {}; } catch { return {}; }
  }

  /** L'emplacement où la partie s'enregistre toute seule. */
  get actif() {
    const n = Number(this.registre().actif);
    return EMPLACEMENTS.includes(n) ? n : 1;
  }

  choisir(n) {
    if (EMPLACEMENTS.includes(n)) this.ecrireCle(CLE_REGISTRE, JSON.stringify({ ...this.registre(), actif: n }));
  }

  /** La partie d'un emplacement, ou null s'il est vide ou illisible. */
  lire(n = this.actif) {
    const texte = this.lireCle(CLES[n]);
    if (!texte) return null;
    try {
      return importer(texte, this.donnees);
    } catch {
      // Illisible : on en garde une copie, la prochaine partie écrira par-dessus.
      this.ecrireCle(`${CLES[n]}-illisible`, texte);
      return null;
    }
  }

  /** L'étape en cours ({ cle, nom, emplacement }), dont l'état de départ est gardé pour y revenir. */
  etape() {
    const e = this.registre().etape;
    return e && e.emplacement === this.actif && this.occupeCle(CLE_ETAPE) ? e : null;
  }

  /** La partie passe à une autre étape : on garde son état de départ. */
  marquerEtape(etat, { cle, nom }) {
    const e = this.etape();
    if (e?.cle === cle && e.graine === etat.campagne?.graine) return;
    const fait = this.ecrireCle(CLE_ETAPE, exporter(etat));
    this.ecrireCle(CLE_REGISTRE, JSON.stringify({ ...this.registre(), etape: fait ? { cle, nom, emplacement: this.actif, graine: etat.campagne?.graine } : null }));
  }

  /** L'état de départ de l'étape en cours, ou null. */
  lireEtape() {
    try { return importer(this.lireCle(CLE_ETAPE), this.donnees); } catch { return null; }
  }

  occupeCle(cle) {
    return Boolean(this.lireCle(cle));
  }

  occupe(n) {
    return this.occupeCle(CLES[n]);
  }

  /** Quand l'emplacement a été écrit pour la dernière fois (horodatage), ou null. */
  quand(n) {
    return this.registre().quand?.[n] ?? null;
  }

  ecrire(etat, n = this.actif) {
    if (!this.ecrireCle(CLES[n], exporter(etat))) return;
    const r = this.registre();
    this.ecrireCle(CLE_REGISTRE, JSON.stringify({ ...r, quand: { ...r.quand, [n]: Date.now() } }));
  }

  effacer(n) {
    this.ecrireCle(CLES[n], null);
    const r = this.registre();
    const quand = { ...r.quand };
    delete quand[n];
    this.ecrireCle(CLE_REGISTRE, JSON.stringify({ ...r, quand }));
  }
}

/** Le fichier texte d'une campagne : une ligne lisible, puis la partie. */
export function fichierTexte(etat, legende = '') {
  const date = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `# Garnison, sauvegarde du ${date}${legende ? ` · ${legende}` : ''}\n${exporter(etat)}`;
}

/** Relit un fichier texte, avec ou sans sa ligne lisible (les fichiers d'avant la V2 n'en ont pas). */
export function lireFichier(texte, donnees) {
  return importer(String(texte).split('\n').filter((l) => !l.startsWith('#')).join('\n').trim(), donnees);
}

/** Propose le fichier au téléchargement. */
export function telecharger(texte, nom) {
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(new Blob([texte], { type: 'text/plain' }));
  lien.download = nom;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
}
