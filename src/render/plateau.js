// Dessin 2D du combat sur un canvas : terrain, hauteur, ce que les capacités posent (palissade,
// barricade, brume, pièges, chausse-trappes, charges de poudre), portées, cibles d'une capacité,
// flèches de charge et de tir, personnages à la couleur de leur joueur (le champion en grand et
// cerclé, ses suivants en petit) avec leurs effets, et animations simples.
// Deux vues : « dessus » (graphismes de travail, vue de dessus) et « inclinee » (direction
// artistique de l'étape 12, à valider : grille vue de biais, cases en volume, figurines debout
// cernées d'encre sur un socle, fond de silhouettes, halo de torche et vignettage). Les réglages
// de la vue inclinée vivent dans data/apparence.json.
// Troisième vue, « 3d » : une scène three.js (src/render/scene3d.js) dessine le terrain et les
// personnages sous ce canvas, devenu transparent ; le plateau n'y trace plus que les marques,
// les étiquettes, les flèches et les textes, placés par la caméra de la scène. Sans three.js
// (pas de réseau, pas de WebGL), la vue « 3d » retombe sur la vue inclinée.
// Aucune règle ici : le plateau dessine ce que l'interface lui donne.

import { toutesLesCases, centre, depuisPixel, dansLaCarte, cle, coins } from '../core/hex.js';
import { typeCase, hauteurCase } from '../core/carte.js';
import { joueursDuGroupe, assombrir, voile, melanger, eclaircir } from './couleurs.js';
import { Hauteurs } from './hauteurs.js';
import { tracerIcone, enTete } from './icones.js';
import { peindreFigure, cleDeFigure, TOILE, hacherTexte } from './figures.js';
import { avancee, dureePortee, mortsSurTable, surLeChemin } from './figurine.js';

// Le fond des cases selon leur type (diversité des cartes, 9 décembre).
const FONDS = {
  mur: '#9a907c', rocher: '#6a6354', ruine: '#4a4134', eau: '#2f4f66', 'eau-profonde': '#1f3a52',
  glace: '#8fa9b3', pont: '#6b5233', chemin: '#463d2d', palissade: '#2a261d',
  batiment: '#5a4a3a', plancher: '#6b5236', etal: '#5d4a2c', fontaine: '#4a6270',
  terrasse: '#5f5644', toit: '#6a3c34', escalier: '#6b6150', cheminee: '#6a3c34', pilier: '#4d4231',
  banc: '#4d4231', tombe: '#34301f', puits: '#4d4231', statue: '#4d4231', brasero: '#4d4231',
};

const COULEURS = {
  sol: '#2a261d',
  bord: '#3b352a',
  arbre: '#3f6b3a',
  rocher: '#6a6354',
  muret: '#8b7a5c',
  mur: '#9a907c',
  ruine: '#4a4134',
  eau: '#2f4f66',
  etage: '#4d4536',
  echelle: '#d8c79a',
  marche: 'rgba(214, 178, 96, 0.40)',
  course: 'rgba(205, 92, 52, 0.24)',
  desengagement: 'rgba(150, 110, 210, 0.32)',
  survol: '#e8e0cc',
  joueur: '#5b8fd6',
  joueurFait: '#3b5d8c',
  ennemi: '#c0563f',
  ennemiFait: '#8a3e2e',
  selection: '#f4ecd6',
  cibleOk: '#7fbf6a',
  cibleTir: '#e3c06d',
  rouge: '#e0644f',
  texte: '#16140f',
  palissade: '#7a5a32',
  planche: '#a37b45',
  brouillard: 'rgba(196, 200, 204, 0.55)',
  capacite: '#b98ee8',
  zoneCapacite: 'rgba(185, 142, 232, 0.22)',
  zoneVisee: 'rgba(185, 142, 232, 0.55)',
  menace: 'rgba(206, 52, 36, 0.5)',
  menaceBord: '#ff6a4a',
  champion: '#e9d9a6',
};

/** Vrai si (x, y) est dans le polygone convexe donné (coins dans l'ordre). */
function dansPolygone(x, y, points) {
  let signe = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const z = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
    if (Math.abs(z) < 1e-9) continue;
    if (signe === 0) signe = Math.sign(z);
    else if (Math.sign(z) !== signe) return false;
  }
  return true;
}

/** Un nombre entier stable tiré d'une case : la même case reçoit toujours la même variante. */
function hacher(q, r, sel = 0) {
  let h = (q * 374761393 + r * 668265263 + sel * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Un nombre entier stable tiré d'un texte (archétype, métier) : la même figure garde la même tête. */

/** Petit tirage à graine pour le décor (silhouettes du fond) : ne touche jamais aux dés de la partie. */
function tirageDecor(graine) {
  let s = graine >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Le nom écrit sous un personnage, raccourci s'il est long. La troupe ennemie n'en porte pas, sinon
 * une bande serrée devient illisible : il apparaît au survol, sur la carte ou dans la liste.
 */
function nomCourt(u, vue) {
  if (u.camp !== 'joueurs' && (u.rang ?? 'troupe') === 'troupe' && vue.montre !== u.id && vue.survole !== u.id) return '';
  return u.nom.length > 16 ? `${u.nom.slice(0, 15)}…` : u.nom;
}

// Le rythme des figurines quand la page n'a pas de réglages (vue de dessus seule).
const DE_BASE = { leve: 120, repose: 120, parCase: 80, pousse: 95, haut: 0.6, mort: 0.5 };

/** Le son d'un coup selon ce qu'il fait (voir data/sons.json). */
const SON_DU_COUP = { sang: 'coup-chair', etincelles: 'coup-metal', poussiere: 'coup-sourd', rate: 'coup-rate', feu: 'explosion' };

export class Plateau {
  /** apparence : les réglages de data/apparence.json ; sans eux, seule la vue de dessus existe. */
  constructor(canvas, apparence = null, skins = null) {
    this.figurines = apparence?.figurines ?? DE_BASE;
    // skins : data/skins.json ; avec eux, la vue inclinée montre les personnages dessinés.
    this.skins = skins;
    this.images = new Map();
    // La saison de la campagne et la règle spéciale de la mission, pour le décor de la scène 3D.
    this.ambiance = { saison: null, regle: null };
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.taille = 14;
    this.origine = { x: 0, y: 0 };
    this.animations = [];
    // Cases signalées par les joueurs : à part des animations, elles ne retardent pas la partie.
    this.signaux = [];
    this.source = null;
    this.boucle = null;
    this.apparence = apparence;
    this.hauteurs = new Hauteurs(apparence.trois);
    this.vue = 'dessus';
    this.carte = null;
    // La scène three.js, quand elle est chargée ; les cases qu'elle doit marquer à cette image.
    this.scene = null;
    this.marques = [];
    this.niveauMarque = 0;
  }

  /** La police des textes tracés sur le canvas. */
  get police() {
    return this.apparence?.polices?.texte ?? 'system-ui, sans-serif';
  }

  /** Vrai quand la scène three.js dessine le combat. */
  get trois() {
    return this.vue === '3d' && !!this.scene && !this.scene.perdue;
  }

  /** Vrai quand le plateau se dessine en vue inclinée (ou à la place de la scène 3D, si elle manque). */
  get incline() {
    return (this.vue === 'inclinee' || (this.vue === '3d' && !this.trois)) && !!this.apparence;
  }

  /** Écrasement vertical de la grille : 1 en vue de dessus. */
  get k() {
    return this.trois ? this.scene.k : this.incline ? this.apparence.inclinaison : 1;
  }

  /** Recalcule la taille des cases pour que toute la carte tienne dans le canvas. */
  ajuster(carte) {
    this.carte = carte;
    const rect = this.canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(rect.width * ratio);
    this.canvas.height = Math.round(rect.height * ratio);
    this.ratio = ratio;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (this.trois) {
      this.scene.ajuster(carte, rect.width, rect.height, this.canvas.offsetLeft, this.canvas.offsetTop);
      this.taille = this.scene.unite();
      this.origine = { x: 0, y: 0 };
      return;
    }
    const largeurUnites = Math.sqrt(3) * (carte.largeur + 0.5);
    if (this.incline) {
      // Au-dessus de la première rangée : la plus haute figurine, le plus haut étage ou le plus haut mur.
      const A = this.apparence;
      const k = A.inclinaison;
      const hautEtage = Math.max(0, ...carte.h) * A.hauteurParMetre;
      const hautVolume = Math.max(0, ...Object.values(A.volumes ?? {}));
      const haut = Math.max(A.figures.hauteur * A.figures.champion, hautEtage + k, hautVolume + k) + 0.3;
      const bas = k + 0.3;
      const hauteurUnites = 1.5 * (carte.hauteur - 1) * k + haut + bas;
      this.taille = Math.max(5, Math.min((rect.width - 16) / largeurUnites, (rect.height - 8) / hauteurUnites));
      this.origine = {
        x: (rect.width - largeurUnites * this.taille) / 2 + (Math.sqrt(3) / 2) * this.taille,
        y: (rect.height - hauteurUnites * this.taille) / 2 + haut * this.taille,
      };
      return;
    }
    const hauteurUnites = 1.5 * (carte.hauteur - 1) + 2;
    this.taille = Math.max(5, Math.min((rect.width - 16) / largeurUnites, (rect.height - 16) / hauteurUnites));
    const largeur = largeurUnites * this.taille;
    const hauteur = hauteurUnites * this.taille;
    this.origine = {
      x: (rect.width - largeur) / 2 + (Math.sqrt(3) / 2) * this.taille,
      y: (rect.height - hauteur) / 2 + this.taille,
    };
  }

  /** Hauteur à l'écran du dessus d'une case (ses étages), en pixels ; 0 en vue de dessus. */
  leve(q, r) {
    if (!this.incline || !this.carte || !dansLaCarte(this.carte, q, r)) return 0;
    return hauteurCase(this.carte, q, r) * this.apparence.hauteurParMetre * this.taille;
  }

  /** Centre d'une case à l'écran : sur le dessus de la case (ses étages compris) en vue inclinée. */
  pixel(q, r) {
    if (this.trois) return this.scene.projeterCase(q, r);
    const c = centre(q, r, this.taille);
    if (!this.incline) return { x: c.x + this.origine.x, y: c.y + this.origine.y };
    return { x: c.x + this.origine.x, y: c.y * this.k + this.origine.y - this.leve(q, r) };
  }

  /** Les six coins d'un hexagone vu de biais, autour de (x, y). */
  coinsVus(x, y, rayon) {
    const k = this.k;
    return coins(0, 0, rayon).map((p) => ({ x: x + p.x, y: y + p.y * k }));
  }

  /**
   * Case sous un point du canvas (en pixels CSS), ou null hors de la carte. En vue inclinée, on
   * cherche de l'avant vers le fond la première case dont le volume (dessus et flancs) contient le point.
   */
  caseSous(x, y, carte) {
    if (this.trois) return this.scene.caseSous(x, y);
    if (!this.incline) {
      const c = depuisPixel(x - this.origine.x, y - this.origine.y, this.taille);
      return dansLaCarte(carte, c.q, c.r) ? c : null;
    }
    this.carte = carte;
    const cases = toutesLesCases(carte);
    for (let i = cases.length - 1; i >= 0; i--) {
      const c = cases[i];
      const dessus = this.pixel(c.q, c.r);
      const volume = (this.apparence.volumes?.[typeCase(carte, c.q, c.r)] ?? 0) * this.taille;
      const haut = this.coinsVus(dessus.x, dessus.y - volume, this.taille);
      const bas = this.coinsVus(dessus.x, dessus.y + this.leve(c.q, c.r), this.taille);
      // Enveloppe d'un hexagone étiré vers le bas : haut, coin haut droit, puis le bas, puis coin haut gauche.
      if (dansPolygone(x, y, [haut[5], haut[0], bas[1], bas[2], bas[3], haut[4]])) return { q: c.q, r: c.r };
    }
    return null;
  }

  /** Position d'une case à l'écran (pour placer une infobulle). */
  ecran(q, r) {
    return this.pixel(q, r);
  }

  /** Dessine `dessin` couché sur le sol autour de (x, y) : écrasé en vue inclinée, tel quel sinon. */
  aplati(x, y, dessin) {
    if (!this.incline) return dessin();
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, this.k);
    ctx.translate(-x, -y);
    dessin();
    ctx.restore();
    return undefined;
  }

  /** Comme aplati, autour du centre d'une case. */
  auSol(q, r, dessin) {
    const { x, y } = this.pixel(q, r);
    this.aplati(x, y, dessin);
  }

  hexagone(q, r, remplissage, trait, epaisseur = 1, echelle = 1) {
    // En 3D, la case est marquée dans la scène, sur le sol, derrière les personnages.
    if (this.trois) {
      this.marques.push({ q, r, remplissage, trait, echelle, niveau: this.niveauMarque, alpha: this.ctx.globalAlpha });
      return;
    }
    const { x, y } = this.pixel(q, r);
    const ctx = this.ctx;
    ctx.beginPath();
    this.coinsVus(x, y, (this.taille - 0.5) * echelle).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    if (remplissage) { ctx.fillStyle = remplissage; ctx.fill(); }
    if (trait) { ctx.strokeStyle = trait; ctx.lineWidth = epaisseur; ctx.stroke(); }
  }

  /** Un cercle couché au sol : une ellipse en vue inclinée. Trace le chemin seulement. */
  cercle(x, y, rayon) {
    this.ctx.beginPath();
    this.ctx.ellipse(x, y, rayon, rayon * this.k, 0, 0, Math.PI * 2);
  }

  // ---------- Animations ----------

  /**
   * Programme les animations d'une liste d'événements, les unes après les autres.
   * Rend la durée totale en millisecondes.
   */
  animer(evenements, etat, avant) {
    const maintenant = performance.now();
    let t = 0;
    const position = (id) => {
      const u = etat.combattants.find((c) => c.id === id) ?? avant?.combattants.find((c) => c.id === id);
      return u ? { q: u.q, r: u.r } : null;
    };
    // Les mots qui comptent (une blessure, une chute) s'écrivent en grand.
    const FORTS = new Set(['-1 PV', 'Brisé !', 'À terre', 'Sonné', 'Hors de combat', 'Renversé', 'Chute']);
    const texte = (id, mot, couleur, decalage = 0) => {
      const p = position(id);
      if (p) this.animations.push({ type: 'texte', ...p, mot, couleur, debut: maintenant + t + decalage, duree: FORTS.has(mot) ? 1200 : 900, fort: FORTS.has(mot) });
    };
    for (const e of evenements) {
      switch (e.type) {
        case 'deplacement': {
          const duree = this.deplacer(e.id, e.chemin, maintenant + t, e.mode === 'grappin' ? { duree: Math.max(320, e.metres * 45) } : {});
          if (e.mode === 'grappin') this.animations.push({ type: 'corde', de: e.chemin[0], vers: e.chemin.at(-1), debut: maintenant + t, duree });
          t += duree;
          break;
        }
        case 'tas-charge': texte(etat.combattants.find((u) => u.nom === e.nom)?.id, `+${e.n}`, COULEURS.capacite); t += 200; break;
        case 'repousse': {
          const duree = this.deplacer(e.cible, e.chemin, maintenant + t, { poussee: true });
          texte(e.cible, 'Repoussé', COULEURS.cibleTir);
          t += duree + 150;
          break;
        }
        case 'capacite': {
          const def = etat.regles.capacites?.[e.capacite];
          texte(e.id, def ? `${def.icone} ${def.nom}` : 'Capacité', COULEURS.capacite);
          t += 450;
          break;
        }
        case 'garde': texte(e.id, 'Garde', COULEURS.cibleOk); t += 200; break;
        case 'riposte': texte(e.id, 'Riposte', COULEURS.cibleTir); t += 200; break;
        case 'renverse': texte(e.cible, e.ok ? 'Renversé' : 'Tient bon', e.ok ? COULEURS.rouge : COULEURS.survol); t += 350; break;
        case 'piege': texte(e.id, 'Piège !', COULEURS.rouge); t += 400; break;
        case 'invocation': texte(e.id, 'Arrive', COULEURS.cibleOk); t += 300; break;
        case 'esquive': texte(e.id, e.ok ? 'Esquive' : 'Touché', e.ok ? COULEURS.cibleOk : COULEURS.rouge); t += 250; break;
        case 'bulle': texte(e.id, 'Bulle', COULEURS.capacite); t += 250; break;
        case 'garrot': texte(e.id, 'Garrot', COULEURS.cibleOk); t += 250; break;
        case 'soin': texte(e.id, '+1 PV', COULEURS.cibleOk); t += 200; break;
        case 'recul': texte(e.id, 'Recule', COULEURS.survol); t += 150; break;
        case 'potion': texte(e.id, `Potion ${e.de}`, COULEURS.capacite); t += 250; break;
        case 'permutation': texte(e.id, 'Permute', COULEURS.capacite); texte(e.cible, 'Permute', COULEURS.capacite); t += 300; break;
        case 'attire': {
          const duree = this.deplacer(e.cible, e.chemin, maintenant + t, { poussee: true });
          texte(e.cible, 'Attiré', COULEURS.cibleTir);
          t += duree + 150;
          break;
        }
        case 'explosion': {
          this.animations.push({ type: 'impact', q: e.q, r: e.r, debut: maintenant + t, duree: 500, genre: 'feu', fort: true, son: 'explosion' });
          t += 500;
          break;
        }
        case 'menace': texte(e.id, e.nom, COULEURS.rouge); t += 900; break;
        case 'menace-levee': texte(e.id, 'Coup manqué', COULEURS.cibleOk); t += 500; break;
        case 'partie-brisee': texte(e.id, 'Brisé !', COULEURS.capacite); t += 900; break;
        case 'coup-monstre': {
          const p = position(e.id);
          if (p && e.centre) this.animations.push({ type: 'elan', id: e.id, vers: e.centre, debut: maintenant + t, duree: 420 });
          const genre = { cone: 'feu', bond: 'feu' }[e.forme] ?? 'poussiere';
          e.cases.forEach((c, i) => this.animations.push({ type: 'impact', q: c.q, r: c.r, debut: maintenant + t + 160 + (i % 5) * 40, duree: 460, genre, fort: i === 0, ...(i ? {} : { son: e.forme === 'appel' ? null : 'explosion' }) }));
          t += 760;
          break;
        }
        case 'rallie': texte(e.id, 'Se reprend', COULEURS.cibleOk); t += 200; break;
        case 'retour': texte(e.id, 'Revient', COULEURS.cibleOk); t += 300; break;
        case 'terrain': t += 250; break;
        case 'tir': {
          const de = position(e.id);
          const vers = position(e.cible);
          if (de && vers) this.animations.push({ type: 'projectile', de, vers, debut: maintenant + t, duree: 280, couleur: COULEURS.cibleTir, son: 'tir' });
          if (de && vers && e.toucher?.ok) {
            const genre = e.sauvegarde?.ok ? 'etincelles' : e.blesser?.ok === false ? 'poussiere' : 'sang';
            this.animations.push({ type: 'impact', ...vers, debut: maintenant + t + 260, duree: 300, genre, son: SON_DU_COUP[genre] });
          }
          t += 300;
          if (!e.toucher.ok) texte(e.cible, 'Raté', COULEURS.survol);
          else if (e.sauvegarde?.ok) texte(e.cible, 'Armure', COULEURS.survol);
          else if (!e.blesser?.ok) texte(e.cible, 'Sans effet', COULEURS.survol);
          t += 120;
          break;
        }
        case 'coup': {
          const vers = position(e.cible);
          const rate = e.toucher && !e.toucher.ok;
          const genre = rate ? 'rate' : e.parade?.ok || e.sauvegarde?.ok ? 'etincelles' : e.blesser && !e.blesser.ok ? 'poussiere' : 'sang';
          if (vers) this.animations.push({ type: 'impact', ...vers, debut: maintenant + t, duree: 320, genre, fort: genre === 'sang', son: SON_DU_COUP[genre] });
          if (vers && e.id) this.animations.push({ type: 'elan', id: e.id, vers, debut: maintenant + t - 120, duree: 360 });
          if (e.toucher && !e.toucher.ok) texte(e.cible, 'Raté', COULEURS.survol);
          else if (e.parade?.ok) texte(e.cible, 'Paré', COULEURS.cibleTir);
          else if (e.sauvegarde?.ok) texte(e.cible, 'Armure', COULEURS.survol);
          else if (e.blesser && !e.blesser.ok) texte(e.cible, 'Sans effet', COULEURS.survol);
          t += 420;
          break;
        }
        case 'blessure':
          if (e.etat === 'a-terre') texte(e.id, 'À terre', COULEURS.rouge);
          else if (e.etat === 'sonne') texte(e.id, 'Sonné', COULEURS.rouge);
          else if (!e.jets.length) texte(e.id, '-1 PV', COULEURS.rouge);
          t += 200;
          break;
        case 'hors-de-combat': {
          const p = position(e.id);
          const u = etat.combattants.find((c) => c.id === e.id);
          // Le personnage reste visible jusqu'au coup qui le met hors de combat.
          if (p && t > 0) this.animations.push({ type: 'fantome', id: e.id, ...p, camp: u?.camp, couleur: u?.camp === 'joueurs' ? joueursDuGroupe(etat).get(u.id)?.couleur : null, debut: maintenant, duree: t });
          if (p) this.animations.push({ type: 'croix', ...p, debut: maintenant + t, duree: 900 });
          // En 3D, il s'effondre et reste couché ; un leurre s'efface.
          if (p) this.animations.push({ type: 'tombe', id: e.id, ...p, debut: maintenant + t, duree: 950, son: 'chute' });
          texte(e.id, 'Hors de combat', COULEURS.rouge);
          t += 350;
          break;
        }
        case 'chute': texte(e.id, 'Chute', COULEURS.rouge); t += 300; break;
        case 'fuite': texte(e.id, 'Fuit', COULEURS.rouge); t += 200; break;
        case 'test':
          texte(e.id, e.reussi ? 'Réussi' : 'Raté', e.reussi ? COULEURS.cibleOk : COULEURS.rouge);
          t += 350;
          break;
        case 'etat':
          texte(e.id, e.apres === 'debout' ? 'Se relève' : e.apres === 'sonne' ? 'Sonné' : 'À terre', COULEURS.survol);
          t += 300;
          break;
        case 'charge': texte(e.id, 'Charge', COULEURS.cibleOk); break;
        case 'desengagement': texte(e.id, 'Se désengage', COULEURS.cibleTir); t += 250; break;
        case 'phase': t += 450; break;
        case 'ordre': t += 300; break;
        default: break;
      }
    }
    this.lancerBoucle();
    return t;
  }

  /**
   * Une figurine change de place : on la porte (elle se soulève, voyage, se repose avec un petit
   * bruit de bois), ou on la pousse au ras du sol. Rend la durée du trajet, en millisecondes.
   */
  deplacer(id, chemin, debut, { poussee = false, duree = null } = {}) {
    const n = chemin.length - 1;
    if (n < 1) return 0;
    const F = this.figurines;
    const ms = duree ?? (poussee ? n * F.pousse : dureePortee(F, n));
    this.animations.push({ type: 'glisse', id, chemin, debut, duree: ms, poussee });
    this.animations.push({ type: 'pose', id, ...chemin.at(-1), debut: debut + ms, duree: 260, poussee, son: 'figurine' });
    return ms;
  }

  /** Temps restant avant la fin de toutes les animations, en millisecondes. */
  restant() {
    const maintenant = performance.now();
    return Math.max(0, ...this.animations.map((a) => a.debut + a.duree - maintenant));
  }

  lancerBoucle() {
    if (this.boucle || !this.source) return;
    const image = () => {
      const maintenant = performance.now();
      this.animations = this.animations.filter((a) => a.debut + a.duree > maintenant);
      this.signaux = this.signaux.filter((a) => a.debut + a.duree > maintenant);
      const { etat, vue } = this.source();
      // Rien à dessiner tant que le combat est caché (autre écran, onglet en arrière-plan).
      if (!this.trois || (this.canvas.offsetParent !== null && !document.hidden)) this.dessiner(etat, vue);
      // En 3D, la scène vit sans cesse (respiration des personnages, torche) : la boucle ne s'arrête pas.
      this.boucle = this.animations.length || this.signaux.length || this.trois ? requestAnimationFrame(image) : null;
    };
    this.boucle = requestAnimationFrame(image);
  }

  /** Une case signalée par un joueur : trois anneaux à sa couleur, et son nom, pendant 3 secondes. */
  signaler(q, r, couleur, nom) {
    this.signaux = this.signaux.filter((a) => a.nom !== nom);
    this.signaux.push({ q, r, couleur, nom, debut: performance.now(), duree: 3000 });
    this.lancerBoucle();
  }

  dessinerSignal(a, maintenant) {
    const { x, y } = this.pixel(a.q, a.r);
    const k = (maintenant - a.debut) / a.duree;
    const ctx = this.ctx;
    for (let i = 0; i < 3; i++) {
      const t = ((maintenant - a.debut) / 900 + i / 3) % 1;
      ctx.globalAlpha = (1 - t) * (1 - k * 0.5);
      this.anneau(x, y, this.taille * (0.35 + t * 1.1), a.couleur, 3);
    }
    ctx.globalAlpha = 1 - k * k;
    this.hexagone(a.q, a.r, null, a.couleur, 3);
    ctx.font = `600 ${Math.max(11, this.taille * 0.42)}px ${this.police}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    const yNom = y - this.hautFigure() - this.taille * 1.1;
    ctx.strokeText(a.nom, x, yNom);
    ctx.fillStyle = a.couleur;
    ctx.fillText(a.nom, x, yNom);
    ctx.globalAlpha = 1;
  }

  /** Position affichée d'un personnage : le long de son chemin tant qu'il glisse. */
  positionAffichee(u, maintenant) {
    return this.positionGlissee(u, maintenant, (q, r) => this.pixel(q, r));
  }

  /**
   * La place d'un personnage, le long de son chemin tant qu'il glisse. `place(q, r)` rend la place
   * d'une case (à l'écran, ou dans la scène 3D) ; `marche` dit s'il est en route, `vol` s'il est
   * soulevé (0 posé, 1 porté).
   */
  positionGlissee(u, maintenant, place) {
    // La plus ancienne glissade pas encore terminée décide de la position.
    const enCours = this.animations.filter((a) => a.type === 'glisse' && a.id === u.id).sort((a, b) => a.debut - b.debut);
    if (!enCours.length) return { ...place(u.q, u.r), vol: 0 };
    const a = enCours[0];
    const { s, vol } = avancee(this.figurines, a.chemin.length - 1, maintenant - a.debut, a.duree, a.poussee);
    return { ...surLeChemin(a.chemin.map((c) => place(c.q, c.r)), s), marche: maintenant >= a.debut, vol: this.scene?.calme ? 0 : vol };
  }

  // ---------- Dessin ----------

  /**
   * vue : { selection, portee (Map clé → nœud avec mode et désengagement), ciblesOk (Set d'ids), ciblesTir (Set d'ids),
   *         fleche { de, vers, possible, texte }, survol, choix (Set d'ids),
   *         capacite { unites (Set d'ids), cases (liste), touches (Set d'ids), zone (liste de cases visées) } }
   */
  dessiner(etat, vue = {}) {
    const ctx = this.ctx;
    const rect = this.canvas.getBoundingClientRect();
    // L'échelle se repose à chaque image : le navigateur l'efface s'il perd la carte graphique.
    const ratio = this.ratio ?? 1;
    ctx.setTransform?.(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    const maintenant = performance.now();
    const { carte } = etat;
    this.carte = carte;
    const { portee = new Map(), survol = null } = vue;
    const terrain = etat.terrain ?? {};
    const trois = this.trois;
    if (trois) {
      this.marques = [];
      this.niveauMarque = 0;
      this.scene.ambiancer(this.ambiance);
      if (this.scene.suivre(carte)) this.scene.cadrer();
      this.taille = this.scene.unite();
    }

    // Terrain
    if (trois) {
      // La scène dessine le terrain, les décors et ce que les capacités dressent.
    } else if (this.incline) {
      this.fond(rect, carte);
      this.terrainIncline(carte, terrain);
    } else {
      for (const c of toutesLesCases(carte)) {
        const i = this.index(carte, c.q, c.r);
        const type = carte.types[i];
        const h = carte.h[i];
        this.hexagone(c.q, c.r, h > 0 && type !== 'plancher' ? COULEURS.etage : FONDS[type] ?? COULEURS.sol, COULEURS.bord);
        if (h > 0) this.hexagone(c.q, c.r, null, '#857558', 1, 0.72);
        if (type === 'arbre') this.rond(c.q, c.r, 0.45, COULEURS.arbre);
        if (type === 'roseaux') this.rond(c.q, c.r, 0.3, '#8c8f4e');
        if (type === 'pont') this.trait(c.q, c.r, '#b08a58');
        if (type === 'palissade') this.palissade(c.q, c.r);
        if (type === 'muret') this.trait(c.q, c.r, COULEURS.muret);
        if (type === 'ruine') this.gravats(c.q, c.r);
        if (carte.acces[cle(c.q, c.r)] === 'echelle') this.echelle(c.q, c.r);
      }
      // Palissades et barricades posées par les capacités (en vue inclinée, elles se dressent avec le terrain).
      for (const m of terrain.murs ?? []) for (const c of m.cases) this.palissade(c.q, c.r);
    }

    // Ce que les capacités ont posé : barricades, chausse-trappes, pièges et charges de poudre
    // (pièges et charges vus des joueurs seulement)
    if (!trois) for (const m of terrain.murets ?? []) this.auSol(m.q, m.r, () => this.trait(m.q, m.r, COULEURS.planche));
    for (const c of terrain.chausse ?? []) this.auSol(c.q, c.r, () => this.chausseTrappes(c.q, c.r));
    for (const p of terrain.pieges ?? []) this.auSol(p.q, p.r, () => this.piege(p.q, p.r));
    for (const c of terrain.charges ?? []) this.auSol(c.q, c.r, () => this.chargeDePoudre(c.q, c.r));

    // Objectif secondaire à atteindre : la case marquée, tant qu'aucun allié ne l'a rejointe.
    if (etat.objectif && !etat.objectif.atteint) {
      const p = this.pixel(etat.objectif.q, etat.objectif.r);
      ctx.save();
      ctx.strokeStyle = '#e8c35a';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      this.cercle(p.x, p.y, this.taille * 0.78);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      this.icone('✦', p.x, p.y, this.taille * 0.85, '#e8c35a');
      this.nommer(etat.objectif.nom, p.x, p.y + this.taille * 1.15, '#e8c35a');
    }

    // Les cases où va tomber le coup annoncé d'un monstre.
    for (const m of terrain.menaces ?? []) for (const c of m.cases) this.hexagone(c.q, c.r, COULEURS.menace, COULEURS.menaceBord, 2.5);

    // Portée de déplacement
    for (const [k, n] of portee) {
      const [q, r] = k.split(',').map(Number);
      this.hexagone(q, r, n.desengagement ? COULEURS.desengagement : n.mode === 'course' ? COULEURS.course : COULEURS.marche, null);
    }
    // Cibles d'une capacité : cases permises, puis la zone visée sous la souris
    if (vue.capacite) {
      for (const c of vue.capacite.cases ?? []) this.hexagone(c.q, c.r, COULEURS.zoneCapacite, null);
      for (const c of vue.capacite.zone ?? []) this.hexagone(c.q, c.r, COULEURS.zoneVisee, COULEURS.capacite, 1.5);
    }
    if (survol) this.hexagone(survol.q, survol.r, null, COULEURS.survol, 2);

    // Flèche de charge ou de tir
    if (vue.fleche) this.fleche(vue.fleche);

    // Objectifs de mission : caisses à ramener, coffres à piller.
    for (const k of trois ? [] : etat.objets ?? []) {
      if (k.etat === 'rentre' || k.etat === 'pille') continue;
      this.symbole(k.q, k.r, k.genre === 'coffre' ? '💰' : '📦', k.etat === 'porte' ? 0.7 : 1.1);
    }

    for (const k of trois ? [] : etat.tas ?? []) if (k.etat === 'au-sol') this.symbole(k.q, k.r, { B: '🪵', P: '🪨', F: '⛓' }[k.ressource], 0.9);

    // Personnages : en vue inclinée, des figurines debout, dessinées du fond vers l'avant.
    const presents = etat.combattants.filter((u) => u.etat !== 'hors-de-combat' && u.etat !== 'enfui');
    if (!trois) this.poserMorts(etat, presents, maintenant);
    if (trois) this.figurerSurScene(etat, vue, presents, maintenant);
    else if (this.incline) {
      const places = presents.map((u) => ({ u, y: this.positionAffichee(u, maintenant).y })).sort((a, b) => a.y - b.y);
      for (const { u } of places) this.figurine(u, vue, maintenant, nomCourt(u, vue), etat.regles, joueursDuGroupe(etat).get(u.id)?.couleur);
    } else {
      for (const u of presents) this.personnage(u, vue, maintenant, nomCourt(u, vue), etat.regles, joueursDuGroupe(etat).get(u.id)?.couleur);
    }
    // La bête à abattre en mission de chasse : un cercle rouge.
    for (const u of presents.filter((k) => k.proie)) {
      const p = this.positionAffichee(u, maintenant);
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = '#e0644f';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      this.cercle(p.x, p.y, this.taille * 0.95);
      ctx.stroke();
      ctx.restore();
    }

    // Brouillard par-dessus le terrain et les personnages : on devine à peine ce qui s'y cache.
    this.niveauMarque = 1.5;
    for (const b of terrain.brouillard ?? []) for (const c of b.cases) this.hexagone(c.q, c.r, COULEURS.brouillard, null);
    this.niveauMarque = 0;

    // Vue inclinée : halo de torche sur le groupe, bords plongés dans le noir.
    if (this.incline) this.lumiere(rect, presents, maintenant);
    if (this.incline) this.etiqueterHauteurs(etat, presents);

    // Animations par-dessus
    const tirs = [];
    for (const a of this.animations) {
      if (maintenant < a.debut) continue;
      // Chaque coup sonne une fois, à l'instant où on le voit.
      if (a.son && !a.sonne) {
        a.sonne = true;
        this.surSon?.(a.son);
      }
      const k = (maintenant - a.debut) / a.duree;
      if (a.type === 'projectile' && trois) {
        // La flèche vole dans la scène, de poitrine à poitrine.
        const haut = this.apparence.trois.figures.hauteur * 0.6;
        const de = this.scene.monde3d(a.de.q, a.de.r);
        const vers = this.scene.monde3d(a.vers.q, a.vers.r);
        if (k <= 1) tirs.push({ de: { ...de, y: de.y + haut }, vers: { ...vers, y: vers.y + haut }, k });
      } else if (a.type === 'projectile') this.projectile(a, k);
      else if (a.type === 'corde' && k < 1) this.corde(a);
      else if (a.type === 'pose' && trois && !a.joue) {
        // Un peu de poussière sous le socle qu'on repose.
        a.joue = true;
        const p = this.scene.monde3d(a.q, a.r);
        this.scene.eclat(p.x, p.y + 0.1, p.z, 'poussiere', a.poussee ? 6 : 3);
      } else if (a.type === 'impact' && trois) this.impactSurScene(a, k);
      else if (a.type === 'impact') this.impact(a, k);
      else if (a.type === 'croix') this.croix(a, k);
      else if (a.type === 'fantome' && k < 1 && !trois) this.rond(a.q, a.r, 0.6, a.couleur ?? (a.camp === 'joueurs' ? COULEURS.joueur : COULEURS.ennemi));
      else if (a.type === 'texte') this.texteFlottant(a, k);
    }
    for (const a of this.signaux) this.dessinerSignal(a, maintenant);

    if (trois) {
      this.scene.tirs(tirs);
      this.scene.marquer(this.marques);
      this.scene.poser(terrain, etat.objets, etat.tas);
      this.scene.rendre(maintenant);
      this.lancerBoucle();
    }
  }

  /** Un coup dans la scène 3D : éclats, secousse et bref gros plan, une seule fois ; puis l'anneau de l'impact. */
  impactSurScene(a, k) {
    if (!a.joue) {
      a.joue = true;
      const p = this.scene.monde3d(a.q, a.r);
      const haut = this.apparence.trois.figures.hauteur * 0.55;
      const M = this.apparence.trois.miseEnScene;
      if (a.genre === 'feu') {
        this.scene.eclat(p.x, p.y + 0.3, p.z, 'feu', M.eclats * 3);
        this.scene.secouer(M.secousse * 2);
      } else if (a.genre && a.genre !== 'rate') {
        this.scene.eclat(p.x, p.y + haut, p.z, a.genre, a.genre === 'sang' ? M.eclats : Math.round(M.eclats * 0.7));
        if (a.fort) {
          this.scene.secouer();
          this.scene.grosPlan(p.x, p.z);
        } else if (a.genre === 'etincelles') this.scene.secouer(M.secousse * 0.5);
      } else if (a.genre === 'rate') this.scene.eclat(p.x, p.y + 0.1, p.z, 'poussiere', 5);
    }
    if (k <= 1 && a.genre !== 'rate') this.impact(a, k);
  }

  /** Les étiquettes « 4 m » des plateaux, en 3D comme en 2D. */
  etiqueterHauteurs(etat, presents) {
    this.hauteurs.dessiner(this.ctx, etat.carte, {
      taille: this.taille, police: this.police, occupees: new Set(presents.map((u) => cle(u.q, u.r))),
      placeDe: (q, r) => this.pixel(q, r),
    });
  }

  /**
   * Vue 3D : donne à la scène la place et l'état de chaque personnage, puis trace par-dessus son
   * étiquette, ses effets et ses marques d'état.
   */
  figurerSurScene(etat, vue, presents, maintenant) {
    const R = this.apparence.trois;
    this.etiqueterHauteurs(etat, presents);
    const groupe = joueursDuGroupe(etat);
    const enCours = (a) => maintenant >= a.debut && maintenant < a.debut + a.duree;
    // Celui qui tombe reste debout jusqu'au coup qui l'abat.
    const chutes = new Map(this.animations.filter((a) => a.type === 'tombe' && maintenant < a.debut + a.duree).map((a) => [a.id, Math.max(0, (maintenant - a.debut) / a.duree)]));
    const fantomes = new Set([...this.animations.filter((a) => a.type === 'fantome' && enCours(a)).map((a) => a.id), ...chutes.keys()]);
    const morts = mortsSurTable(etat.combattants, presents);
    const montres = [...presents, ...etat.combattants.filter((u) => (fantomes.has(u.id) || morts.has(u.id)) && !presents.includes(u))];
    const liste = montres.map((u) => {
      // Mort et déjà tombé : il ne porte plus aucune marque, et le coup reçu sur sa case n'est pas pour lui.
      const mort = morts.has(u.id) && !fantomes.has(u.id);
      const p = this.positionGlissee(u, maintenant, (q, r) => this.scene.monde3d(q, r));
      const joueur = u.camp === 'joueurs';
      const chef = u.comportement === 'chef' || u.rang === 'chef';
      const F = R.figures;
      const echelle = u.monstre ? F.monstre : !joueur ? (chef ? F.chef : F.ennemi) : u.role === 'invocation' ? F.invocation : u.role === 'suivant' ? F.suivant : u.role === 'champion' ? F.champion : 1;
      const anneaux = [];
      if (vue.selection === u.id) anneaux.push({ couleur: COULEURS.selection, rayon: 0.86, pulse: true });
      if (vue.montre === u.id) anneaux.push({ couleur: COULEURS.survol, rayon: 0.98, pulse: true });
      if (vue.ciblesOk?.has(u.id)) anneaux.push({ couleur: COULEURS.cibleOk, rayon: 0.86 });
      if (vue.ciblesTir?.has(u.id)) anneaux.push({ couleur: COULEURS.cibleTir, rayon: 0.86 });
      if (vue.choix?.has(u.id)) anneaux.push({ couleur: COULEURS.cibleTir, rayon: 0.94, pulse: true });
      if (vue.capacite?.unites?.has(u.id)) anneaux.push({ couleur: COULEURS.capacite, rayon: 0.9 });
      if (vue.capacite?.touches?.has(u.id)) anneaux.push({ couleur: COULEURS.capacite, rayon: 0.8 });
      if (mort) anneaux.length = 0;
      else if (chef && anneaux.length < 3) anneaux.push({ couleur: '#f0d27a', rayon: 0.74 });
      else if (u.rang === 'heros' && anneaux.length < 3) anneaux.push({ couleur: '#c9c4b8', rayon: 0.74 });
      const impact = !mort && this.animations.find((a) => a.type === 'impact' && enCours(a) && a.q === u.q && a.r === u.r);
      const elan = this.animations.find((a) => a.type === 'elan' && enCours(a) && a.id === u.id);
      const pose = this.animations.find((a) => a.type === 'pose' && enCours(a) && a.id === u.id);
      const cible = elan && this.scene.monde3d(elan.vers.q, elan.vers.r);
      return {
        u, x: p.x, y: p.y, z: p.z, marche: !!p.marche, vol: p.vol, posee: pose ? (maintenant - pose.debut) / pose.duree : null, echelle,
        couleur: joueur ? groupe.get(u.id)?.couleur ?? COULEURS.joueur : this.apparence.palette.sang,
        fait: !mort && !!(u.tour && (u.tour.bouge || u.tour.tire)),
        mort, recul: morts.get(u.id) ?? 0,
        anneaux: anneaux.slice(0, 3),
        choc: impact ? (maintenant - impact.debut) / impact.duree : null,
        elan: elan ? { x: cible.x, z: cible.z, k: (maintenant - elan.debut) / elan.duree } : null,
        tombe: chutes.has(u.id) && !presents.includes(u) ? chutes.get(u.id) : null,
      };
    });
    this.scene.figurer(liste, maintenant);
    // La caméra rejoint le personnage qu'on vient de choisir s'il est hors du cadre.
    if (vue.selection !== this.selectionVue) {
      this.selectionVue = vue.selection;
      const choisi = liste.find((d) => d.u.id === vue.selection);
      if (choisi) this.scene.montrer(choisi.x, choisi.z);
    }
    // La caméra rejoint celui qui agit s'il sort du cadre.
    const acteur = liste.find((d) => d.marche || d.elan);
    if (acteur) this.scene.suivreAction(acteur.x, acteur.z);
    for (const d of liste) {
      if (d.tombe !== null || d.mort) continue;
      const pieds = this.scene.projeter(d.x, d.y, d.z);
      const couche = d.u.etat === 'a-terre' || d.u.etat === 'sonne';
      const tete = this.scene.projeter(d.x, d.y + d.vol * this.figurines.haut + (couche ? 1.15 : R.figures.hauteur * d.echelle * 1.08), d.z);
      this.etiquetteSurScene(d.u, pieds, tete, nomCourt(d.u, vue), etat.regles, d.couleur, vue.selection === d.u.id || vue.montre === d.u.id);
    }
  }

  /** Le nom d'un personnage devant son socle, à sa couleur ; ses effets et son état au-dessus de sa tête. */
  etiquetteSurScene(u, pieds, tete, nom, regles, teinte, choisi = false) {
    const ctx = this.ctx;
    const A = this.apparence;
    const t = this.taille;
    const police = this.police;
    this.nommer(nom, pieds.x, pieds.y + t * 0.72, u.camp === 'joueurs' ? teinte : '#d98a7c', choisi);
    const icones = [...new Set((u.effets ?? []).map((e) => regles?.capacites?.[e.source]?.icone).filter(Boolean))].slice(0, 3);
    if (icones.length && t >= 9) {
      icones.forEach((icone, i) => this.icone(icone, tete.x + (i - (icones.length - 1) / 2) * t * 0.55, tete.y, Math.max(11, t * 0.5), A.palette.os));
    }
    const etat = u.fuite ? '!' : u.etat === 'sonne' ? '~' : u.etat === 'a-terre' ? '↓' : null;
    if (etat) {
      ctx.font = `700 ${Math.max(11, Math.round(t * 0.6))}px ${police}`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = A.palette.encre;
      ctx.strokeText(etat, tete.x + t * 0.5, tete.y + t * 0.3);
      ctx.fillStyle = COULEURS.rouge;
      ctx.fillText(etat, tete.x + t * 0.5, tete.y + t * 0.3);
    }
  }

  /** Un nom sous un personnage : sans cadre, cerclé d'encre ; en grand quand il est choisi. */
  nommer(nom, x, y, couleur, choisi = false) {
    if (!nom) return;
    const ctx = this.ctx;
    const corps = Math.max(10, Math.min(15, Math.round(this.taille * (choisi ? 0.5 : 0.4))));
    ctx.font = `700 ${corps}px ${this.police}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10, 8, 6, 0.9)';
    ctx.strokeText(nom, x, y);
    ctx.fillStyle = choisi ? '#f5ead0' : couleur;
    ctx.fillText(nom, x, y);
  }

  /** Une icône dessinée, centrée en (x, y) ; à défaut de dessin, le caractère lui-même. */
  icone(signe, x, y, taille, couleur) {
    const ctx = this.ctx;
    if (tracerIcone(ctx, signe, x, y, taille, couleur, 'rgba(14, 12, 10, 0.85)')) return;
    ctx.save();
    ctx.font = `${Math.round(taille)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = couleur;
    ctx.fillText(signe, x, y);
    ctx.restore();
  }

  index(carte, q, r) {
    const ligne = r;
    const colonne = q + (r - (r & 1)) / 2;
    return ligne * carte.largeur + colonne;
  }

  /** Un symbole (caisse, coffre) au centre d'une case. */
  symbole(q, r, texte, echelle = 0.8) {
    const p = this.pixel(q, r);
    this.icone(texte, p.x, p.y, this.taille * echelle * 1.15, '#e8c35a');
  }

  rond(q, r, rayon, couleur) {
    const { x, y } = this.pixel(q, r);
    this.cercle(x, y, this.taille * rayon);
    this.ctx.fillStyle = couleur;
    this.ctx.fill();
  }

  trait(q, r, couleur) {
    const { x, y } = this.pixel(q, r);
    const ctx = this.ctx;
    ctx.strokeStyle = couleur;
    ctx.lineWidth = Math.max(2, this.taille * 0.28);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - this.taille * 0.55, y);
    ctx.lineTo(x + this.taille * 0.55, y);
    ctx.stroke();
  }

  gravats(q, r) {
    const { x, y } = this.pixel(q, r);
    const ctx = this.ctx;
    ctx.fillStyle = '#6d6150';
    for (const [dx, dy] of [[-0.35, -0.2], [0.25, -0.3], [0.05, 0.25], [-0.25, 0.3], [0.38, 0.15]]) {
      ctx.fillRect(x + dx * this.taille - 1.5, y + dy * this.taille - 1.5, 3, 3);
    }
  }

  echelle(q, r) {
    const { x, y } = this.pixel(q, r);
    const ctx = this.ctx;
    const t = this.taille;
    ctx.strokeStyle = COULEURS.echelle;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - t * 0.22, y - t * 0.5);
    ctx.lineTo(x - t * 0.22, y + t * 0.5);
    ctx.moveTo(x + t * 0.22, y - t * 0.5);
    ctx.lineTo(x + t * 0.22, y + t * 0.5);
    for (let i = -2; i <= 2; i++) {
      ctx.moveTo(x - t * 0.22, y + i * t * 0.2);
      ctx.lineTo(x + t * 0.22, y + i * t * 0.2);
    }
    ctx.stroke();
  }

  /**
   * Un personnage. Groupe : la couleur de son joueur ; le champion en grand, cerclé de clair,
   * ses suivants en petit, ce qu'il appelle encore plus petit, le cadavre planté en pointillés.
   */
  personnage(u, vue, maintenant, nom, regles, teinte = COULEURS.joueur) {
    const ctx = this.ctx;
    const { x, y } = this.positionAffichee(u, maintenant);
    const t = this.taille;
    const fait = u.tour && (u.tour.bouge || u.tour.tire);
    const joueur = u.camp === 'joueurs';
    const couleur = joueur ? (fait ? assombrir(teinte, 0.42) : teinte) : (fait ? COULEURS.ennemiFait : COULEURS.ennemi);
    const couche = u.etat === 'a-terre' || u.etat === 'sonne';
    const rayon = !joueur ? 0.6 : u.leurre ? 0.42 : u.role === 'invocation' ? 0.4 : u.role === 'suivant' ? 0.48 : u.role === 'champion' ? 0.66 : 0.6;

    // Anneaux : sélection, cible possible, cible ou personnage touché par une capacité
    this.anneauxDeVue(u, vue, x, y);

    ctx.beginPath();
    if (couche) ctx.ellipse(x, y + t * 0.12, t * (rayon + 0.06), t * Math.min(0.36, rayon * 0.6), 0, 0, Math.PI * 2);
    else ctx.arc(x, y, t * rayon, 0, Math.PI * 2);
    ctx.fillStyle = u.leurre ? voile(teinte, 0.3) : couleur;
    ctx.fill();
    if (u.comportement === 'chef' || u.rang === 'chef') this.anneau(x, y, t * 0.6, '#f0d27a', 2);
    else if (u.rang === 'heros') this.anneau(x, y, t * 0.6, '#c9c4b8', 1.5);
    if (joueur) {
      if (u.role === 'champion') {
        this.anneau(x, y, t * rayon, COULEURS.texte, 3.5);
        this.anneau(x, y, t * rayon, COULEURS.champion, 2);
      } else if (u.leurre || u.role === 'invocation') {
        ctx.setLineDash([2.5, 2]);
        this.anneau(x, y, t * rayon, u.leurre ? teinte : COULEURS.texte, 1.5);
        ctx.setLineDash([]);
      } else this.anneau(x, y, t * rayon, COULEURS.texte, 1.2);
    }

    // Effets en cours : leurs icônes au-dessus du jeton (trois au plus)
    const icones = [...new Set((u.effets ?? []).map((e) => regles?.capacites?.[e.source]?.icone).filter(Boolean))].slice(0, 3);
    if (icones.length && t >= 9) {
      icones.forEach((icone, i) => this.icone(icone, x + (i - (icones.length - 1) / 2) * t * 0.55, y - t * 0.95, Math.max(10, t * 0.5), '#e8dcc0'));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    }

    this.nommer(nom, x, y + t * 0.9, joueur ? teinte : '#d98a7c', vue.selection === u.id || vue.montre === u.id);

    // Marques d'état
    const marque = u.fuite ? '!' : u.etat === 'sonne' ? '~' : u.etat === 'a-terre' ? '↓' : null;
    if (marque) {
      ctx.fillStyle = COULEURS.rouge;
      ctx.font = `bold ${Math.max(8, Math.round(t * 0.6))}px ${this.police}`;
      ctx.fillText(marque, x + t * 0.62, y - t * 0.55);
    }
  }

  /** Hauteur d'une figurine debout à l'écran, en pixels ; 0 en vue de dessus. */
  hautFigure() {
    if (this.trois) return this.taille * this.apparence.trois.figures.hauteur * this.scene.aplomb * 1.15;
    return this.incline ? this.taille * this.apparence.figures.hauteur : 0;
  }

  /** Anneaux au sol sous un personnage : sélection, cible possible, cible d'une capacité. */
  anneauxDeVue(u, vue, x, y) {
    const t = this.taille;
    if (vue.selection === u.id) this.anneau(x, y, t * 0.86, COULEURS.selection, 2.5);
    if (vue.montre === u.id) this.anneau(x, y, t * 0.98, COULEURS.survol, 2.5);
    if (vue.ciblesOk?.has(u.id)) this.anneau(x, y, t * 0.86, COULEURS.cibleOk, 2);
    if (vue.ciblesTir?.has(u.id)) this.anneau(x, y, t * 0.86, COULEURS.cibleTir, 2);
    if (vue.choix?.has(u.id)) this.anneau(x, y, t * 0.92, COULEURS.cibleTir, 3);
    if (vue.capacite?.unites?.has(u.id)) this.anneau(x, y, t * 0.9, COULEURS.capacite, 2.5);
    if (vue.capacite?.touches?.has(u.id)) this.anneau(x, y, t * 0.8, COULEURS.capacite, 1.5);
  }

  // ---------- Vue inclinée (direction artistique, étape 12) ----------

  /** Trace un polygone (chemin seulement). */
  polygone(points) {
    const ctx = this.ctx;
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  }

  /** Le fond, derrière la carte : ciel de nuit, silhouettes de toits (ou d'arbres en forêt), brume. */
  fond(rect, carte) {
    const ctx = this.ctx;
    const F = this.apparence.fond;
    const t = this.taille;
    const ciel = ctx.createLinearGradient(0, 0, 0, rect.height);
    ciel.addColorStop(0, F.haut);
    ciel.addColorStop(1, F.bas);
    ctx.fillStyle = ciel;
    ctx.fillRect(0, 0, rect.width, rect.height);
    const horizon = this.origine.y - t * this.k + t * 0.6;
    const compte = (types) => carte.types.filter((x) => types.includes(x)).length;
    const foret = compte(['arbre', 'roseaux']) > compte(['mur', 'batiment', 'ruine']);
    const hasard = tirageDecor(carte.largeur * 7919 + carte.hauteur * 104729 + compte(['arbre']) * 31 + compte(['mur', 'ruine']));
    ctx.fillStyle = F.silhouettes;
    for (let x = -t; x < rect.width + t;) {
      const l = t * (1.2 + hasard() * 2.4);
      const h = t * (1.4 + hasard() * 3);
      if (foret) {
        // Sapins et arbres morts : trois étages de branches sur un tronc.
        const cx = x + l / 2;
        ctx.fillRect(cx - t * 0.1, horizon - h * 0.3, t * 0.2, h * 0.3);
        for (let e = 0; e < 3; e++) {
          const pied = horizon - h * 0.2 - e * h * 0.26;
          const demi = (l / 2) * (1 - e * 0.25);
          this.polygone([{ x: cx - demi, y: pied }, { x: cx, y: pied - h * 0.42 }, { x: cx + demi, y: pied }]);
          ctx.fill();
        }
      } else {
        const forme = hasard();
        const mur = horizon - h * 0.6;
        const points = [{ x, y: horizon }, { x, y: mur }];
        if (forme < 0.25) {
          // Tour à flèche.
          points.push({ x: x + l * 0.3, y: mur }, { x: x + l * 0.3, y: horizon - h }, { x: x + l * 0.45, y: horizon - h * 1.4 }, { x: x + l * 0.6, y: horizon - h }, { x: x + l * 0.6, y: mur });
        } else if (forme < 0.7) {
          points.push({ x: x + l / 2, y: horizon - h }); // pignon
        } else {
          for (let i = 1; i < 5; i++) points.push({ x: x + (l * i) / 5, y: mur - hasard() * h * 0.45 }); // toit effondré
        }
        points.push({ x: x + l, y: mur }, { x: x + l, y: horizon });
        this.polygone(points);
        ctx.fill();
      }
      x += l * (0.7 + hasard() * 0.5);
    }
    // Brume au pied des silhouettes.
    const brume = ctx.createLinearGradient(0, horizon - t * 2.5, 0, horizon + t * 0.5);
    brume.addColorStop(0, 'rgba(0, 0, 0, 0)');
    brume.addColorStop(1, F.brume);
    ctx.fillStyle = brume;
    ctx.fillRect(0, horizon - t * 2.5, rect.width, t * 3);
  }

  /**
   * Le terrain en vue inclinée, du fond vers l'avant : chaque case est une dalle (ou un bloc quand
   * elle a des étages), d'une des variantes de son type tirée de sa position, puis son décor debout.
   */
  terrainIncline(carte, terrain) {
    const A = this.apparence;
    const n = A.variantes?.nombre ?? 1;
    const ecart = A.variantes?.ecartDeLumiere ?? 0;
    const posees = new Set((terrain.murs ?? []).flatMap((m) => m.cases.map((c) => cle(c.q, c.r))));
    for (const c of toutesLesCases(carte)) {
      const type = typeCase(carte, c.q, c.r);
      const leve = this.leve(c.q, c.r);
      const v = hacher(c.q, c.r) % n;
      const base = leve > 0 ? A.dessus.etage : A.dessus[type] ?? A.dessus.sol;
      const couleur = eclaircir(base, n > 1 ? (v / (n - 1) - 0.5) * 2 * ecart : 0);
      const { x, y } = this.pixel(c.q, c.r);
      if (leve > 0) this.prisme(x, y + leve, leve, couleur);
      else this.dalle(x, y, couleur);
      this.decor(c.q, c.r, type, v, x, y);
      if (posees.has(cle(c.q, c.r))) this.pieux(x, y, v);
      if (carte.acces[cle(c.q, c.r)] === 'echelle') this.auSol(c.q, c.r, () => this.echelle(c.q, c.r));
    }
  }

  /** Une case plate : sa couleur, un bord d'encre discret. */
  dalle(x, y, couleur) {
    const ctx = this.ctx;
    this.polygone(this.coinsVus(x, y, this.taille - 0.5));
    ctx.fillStyle = couleur;
    ctx.fill();
    ctx.strokeStyle = voile(this.apparence.palette.encre, this.apparence.trait.cases);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  /**
   * Un bloc hexagonal debout, du sol (yBase) jusqu'à `hauteur` pixels plus haut : ses deux flancs
   * avant (le gauche éclairé, le droit dans l'ombre), leur motif, son dessus, le tout cerné d'encre.
   */
  prisme(x, yBase, hauteur, dessus, { flancs = dessus, motif = 'hachures', rayon = this.taille - 0.5 } = {}) {
    const ctx = this.ctx;
    const A = this.apparence;
    const encre = A.palette.encre;
    const haut = this.coinsVus(x, yBase - hauteur, rayon);
    const bas = this.coinsVus(x, yBase, rayon);
    const faces = [
      { points: [haut[2], haut[3], bas[3], bas[2]], garde: A.flancs.gauche },
      { points: [haut[1], haut[2], bas[2], bas[1]], garde: A.flancs.droit },
    ];
    for (const f of faces) {
      this.polygone(f.points);
      ctx.fillStyle = melanger(flancs, encre, 1 - f.garde);
      ctx.fill();
      if (hauteur > 5) this.motifDeFace(f.points, motif);
      this.polygone(f.points);
      ctx.strokeStyle = encre;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    this.polygone(haut);
    ctx.fillStyle = dessus;
    ctx.fill();
    ctx.strokeStyle = encre;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  /** Le motif d'un flanc : hachures d'encre, assises de pierres ou colombages. */
  motifDeFace(points, motif) {
    const ctx = this.ctx;
    const A = this.apparence;
    const [a, b, c, d] = points; // a-b : arête du haut ; d-c : arête du bas
    const entre = (p, q, f) => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f });
    ctx.save();
    this.polygone(points);
    ctx.clip();
    ctx.beginPath();
    if (motif === 'pierres') {
      const assises = Math.max(2, Math.round(Math.abs(d.y - a.y) / (this.taille * 0.28)));
      for (let i = 1; i < assises; i++) {
        const g = entre(a, d, i / assises);
        const h = entre(b, c, i / assises);
        ctx.moveTo(g.x, g.y);
        ctx.lineTo(h.x, h.y);
        for (const f of i % 2 ? [0.33, 0.66] : [0.5]) {
          const p = entre(g, h, f);
          const q = entre(entre(a, d, (i - 1) / assises), entre(b, c, (i - 1) / assises), f);
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
        }
      }
      ctx.strokeStyle = voile(A.palette.encre, 0.55);
      ctx.lineWidth = 1;
    } else if (motif === 'colombage') {
      for (const f of [0, 0.5, 1]) {
        const p = entre(a, b, f);
        const q = entre(d, c, f);
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
      }
      const g = entre(a, d, 0.5);
      const h = entre(b, c, 0.5);
      ctx.moveTo(g.x, g.y);
      ctx.lineTo(h.x, h.y);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(entre(g, h, 0.5).x, entre(g, h, 0.5).y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = '#2a1c12';
      ctx.lineWidth = Math.max(1.5, this.taille * 0.09);
    } else {
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      for (let x = x0 - (y1 - y0); x < x1; x += 4) {
        ctx.moveTo(x, y1);
        ctx.lineTo(x + (y1 - y0), y0);
      }
      ctx.strokeStyle = voile(A.palette.encre, A.flancs.hachures);
      ctx.lineWidth = 1;
    }
    ctx.stroke();
    ctx.restore();
  }

  /** Le décor d'une case : murs, maisons, palissades, rochers et arbres debout ; eau, pont et chemin au sol. */
  decor(q, r, type, v, x, y) {
    const A = this.apparence;
    const t = this.taille;
    const V = A.volumes ?? {};
    const ctx = this.ctx;
    switch (type) {
      case 'mur': this.prisme(x, y, (V.mur ?? 1.5) * t, eclaircir(A.palette.pierre, 0.08), { motif: 'pierres' }); break;
      case 'batiment': this.prisme(x, y, (V.batiment ?? 1.7) * t, '#4a2a20', { flancs: '#8a7860', motif: 'colombage' }); break;
      case 'muret': this.prisme(x, y, (V.muret ?? 0.3) * t, A.palette.pierre, { motif: 'pierres' }); break;
      case 'etal': this.prisme(x, y, 0.4 * t, '#6a4a2a', { rayon: t * 0.6 }); break;
      case 'fontaine': this.prisme(x, y, 0.35 * t, '#4a6270', { flancs: A.palette.pierre, motif: 'pierres' }); break;
      case 'cheminee': this.prisme(x, y, 0.9 * t, '#5a5046', { flancs: '#7a5244', rayon: t * 0.45 }); break;
      case 'pilier': this.prisme(x, y, 1.4 * t, '#6a4a2e', { rayon: t * 0.32 }); break;
      case 'banc': this.prisme(x, y, 0.25 * t, '#6a4a2a', { rayon: t * 0.5 }); break;
      case 'tombe': this.prisme(x, y, 0.5 * t, '#857d6e', { rayon: t * 0.38 }); break;
      case 'puits': this.prisme(x, y, 0.4 * t, '#10151a', { flancs: A.palette.pierre, motif: 'pierres', rayon: t * 0.7 }); break;
      case 'statue': this.prisme(x, y, 1.3 * t, '#8f8a7c', { rayon: t * 0.42 }); break;
      case 'brasero': this.prisme(x, y, 0.45 * t, '#c8541e', { flancs: '#3a3632', rayon: t * 0.45 }); break;
      case 'palissade': this.pieux(x, y, v); break;
      case 'rocher': this.rocher(x, y, v); break;
      case 'arbre': this.arbre(x, y, v); break;
      case 'roseaux': this.roseaux(x, y, v); break;
      case 'ruine':
        this.auSol(q, r, () => this.gravats(q, r));
        if (v === 0) this.prisme(x - t * 0.2, y, t * 0.55, A.palette.pierre, { motif: 'pierres', rayon: t * 0.42 });
        break;
      case 'pont':
        this.auSol(q, r, () => {
          ctx.strokeStyle = '#7a5a3a';
          ctx.lineWidth = t * 0.16;
          ctx.beginPath();
          for (let i = -2; i <= 2; i++) {
            ctx.moveTo(x - t * 0.62, y + i * t * 0.24);
            ctx.lineTo(x + t * 0.62, y + i * t * 0.24);
          }
          ctx.stroke();
        });
        break;
      case 'eau':
      case 'eau-profonde':
        this.auSol(q, r, () => {
          ctx.strokeStyle = 'rgba(170, 196, 214, 0.22)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          const d = (v - 1.5) * t * 0.15;
          for (const [cx, cy] of [[x - t * 0.2 + d, y - t * 0.05], [x + t * 0.25 - d, y + t * 0.35]]) {
            ctx.moveTo(cx + Math.cos(Math.PI * 1.15) * t * 0.25, cy + Math.sin(Math.PI * 1.15) * t * 0.25);
            ctx.arc(cx, cy, t * 0.25, Math.PI * 1.15, Math.PI * 1.85);
          }
          ctx.stroke();
        });
        break;
      case 'glace':
        if (v < 2) this.auSol(q, r, () => {
          ctx.strokeStyle = 'rgba(235, 242, 245, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x - t * 0.4, y - t * 0.2);
          ctx.lineTo(x - t * 0.05, y + t * 0.05);
          ctx.lineTo(x + t * 0.35, y - t * 0.1);
          ctx.stroke();
        });
        break;
      case 'sol':
      case 'chemin':
        // Une fissure, une touffe ou des cailloux sur certaines variantes : le sol ne se répète pas.
        if (v === 1) this.auSol(q, r, () => {
          ctx.strokeStyle = voile(A.palette.encre, 0.4);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x - t * 0.35, y - t * 0.15);
          ctx.lineTo(x - t * 0.05, y + t * 0.05);
          ctx.lineTo(x + t * 0.1, y - t * 0.05);
          ctx.lineTo(x + t * 0.4, y + t * 0.2);
          ctx.stroke();
        });
        else if (v === 2 && type === 'sol') {
          ctx.strokeStyle = 'rgba(90, 90, 52, 0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (const dx of [-0.08, 0, 0.08]) {
            ctx.moveTo(x + dx * t + t * 0.2, y + t * 0.1);
            ctx.lineTo(x + dx * t * 2.2 + t * 0.2, y - t * 0.12);
          }
          ctx.stroke();
        } else if (v === 3) this.auSol(q, r, () => {
          ctx.fillStyle = voile(A.palette.os, 0.18);
          for (const [dx, dy] of [[-0.3, 0.2], [0.25, -0.25], [0.1, 0.3]]) ctx.fillRect(x + dx * t - 1.5, y + dy * t - 1, 3, 2);
        });
        break;
      default: break;
    }
  }

  /** Ombre portée au sol : une flaque noire à bord net, décalée vers la droite (lumière en haut à gauche). */
  ombre(x, y, rayon) {
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    this.cercle(x + rayon * 0.18, y + rayon * 0.08, rayon);
    this.ctx.fill();
  }

  /** Un arbre debout : tronc et trois masses de feuillage cernées d'encre ; une variante sur quatre est un arbre mort. */
  arbre(x, y, v) {
    const ctx = this.ctx;
    const t = this.taille;
    const encre = this.apparence.palette.encre;
    const s = 0.85 + (v % 3) * 0.12;
    const penche = (v % 2 ? 1 : -1) * t * 0.06;
    this.ombre(x, y, t * 0.42 * s);
    if (v === 3) {
      // Arbre mort : un tronc tordu et des branches nues, à l'encre.
      ctx.lineCap = 'round';
      const branches = [[0, 0, 0.1, -1.05], [0.02, -0.45, -0.38, -0.85], [0.05, -0.6, 0.36, -0.95], [-0.2, -0.7, -0.3, -1.05], [0.22, -0.8, 0.18, -1.15]];
      for (const [epaisseur, couleur] of [[t * 0.16, encre], [t * 0.08, '#3a2e22']]) {
        ctx.strokeStyle = couleur;
        ctx.beginPath();
        branches.forEach(([x0, y0, x1, y1], i) => {
          ctx.lineWidth = Math.max(1, epaisseur * (i ? 0.55 : 1));
          ctx.moveTo(x + x0 * t * s, y + y0 * t * s);
          ctx.quadraticCurveTo(x + (x0 + x1) * 0.5 * t * s + penche, y + (y0 + y1) * 0.5 * t * s, x + x1 * t * s, y + y1 * t * s);
        });
        ctx.stroke();
      }
      return;
    }
    this.polygone([{ x: x - t * 0.08, y }, { x: x - t * 0.05 + penche, y: y - t * 0.6 * s }, { x: x + t * 0.05 + penche, y: y - t * 0.6 * s }, { x: x + t * 0.08, y }]);
    ctx.fillStyle = '#2a2018';
    ctx.fill();
    ctx.strokeStyle = encre;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const masses = [[0, -0.98, 0.42], [-0.27, -0.72, 0.32], [0.27, -0.7, 0.3]].map(([dx, dy, r]) => ({ x: x + penche + dx * t * s, y: y + dy * t * s, r: r * t * s }));
    for (const [couleur, marge, decale, part] of [[encre, 1.6, 0, 1], ['#1e2619', 0, 0, 1], ['#2f3b24', 0, 0.3, 0.5]]) {
      ctx.fillStyle = couleur;
      for (const m of masses) {
        ctx.beginPath();
        ctx.arc(m.x - m.r * decale * 0.8, m.y - m.r * decale, m.r * part + marge, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** Des roseaux : quelques tiges fines et leurs épis. */
  roseaux(x, y, v) {
    const ctx = this.ctx;
    const t = this.taille;
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 5; i++) {
      const dx = (i - 2) * t * 0.16 + ((v + i) % 3 - 1) * t * 0.04;
      const h = t * (0.45 + ((v + i * 2) % 3) * 0.12);
      ctx.strokeStyle = '#8c8f4e';
      ctx.beginPath();
      ctx.moveTo(x + dx, y + t * 0.1);
      ctx.quadraticCurveTo(x + dx, y - h * 0.6, x + dx + t * 0.08, y - h);
      ctx.stroke();
      ctx.fillStyle = '#4a3a24';
      ctx.fillRect(x + dx + t * 0.06, y - h - 1, 2.5, t * 0.14);
    }
  }

  /** Une palissade debout : quatre pieux taillés en pointe et une traverse. */
  pieux(x, y, v) {
    const ctx = this.ctx;
    const t = this.taille;
    const encre = this.apparence.palette.encre;
    const hauteur = (this.apparence.volumes?.palissade ?? 1.1) * t;
    this.ombre(x, y, t * 0.6);
    const pieux = [-0.45, -0.15, 0.15, 0.45].map((f, i) => ({ x: x + f * t, h: hauteur * (0.9 + ((v + i) % 3) * 0.06) }));
    for (const p of pieux) {
      const l = t * 0.13;
      this.polygone([{ x: p.x - l, y: y + t * 0.05 }, { x: p.x - l, y: y - p.h }, { x: p.x, y: y - p.h - l * 1.6 }, { x: p.x + l, y: y - p.h }, { x: p.x + l, y: y + t * 0.05 }]);
      ctx.fillStyle = '#6e5030';
      ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(p.x, y - p.h, l, p.h + t * 0.05);
      ctx.strokeStyle = encre;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.fillStyle = '#5a4026';
    ctx.fillRect(x - t * 0.6, y - hauteur * 0.62, t * 1.2, t * 0.12);
    ctx.strokeRect(x - t * 0.6, y - hauteur * 0.62, t * 1.2, t * 0.12);
  }

  /** Un rocher : un bloc irrégulier, sa moitié droite dans une ombre franche. */
  rocher(x, y, v) {
    const ctx = this.ctx;
    const t = this.taille;
    const A = this.apparence;
    const s = (V) => 0.8 + (hacher(v, V, 7) % 5) * 0.08;
    this.ombre(x, y, t * 0.4);
    const cy = y - t * (A.volumes?.rocher ?? 0.55) * 0.45;
    const points = Array.from({ length: 8 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 8 - Math.PI / 2;
      return { x: x + Math.cos(angle) * t * 0.5 * s(i), y: cy + Math.sin(angle) * t * 0.38 * s(i + 9) };
    });
    this.polygone(points);
    ctx.fillStyle = A.palette.pierre;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fillRect(x + t * 0.05, cy - t, t, t * 2);
    ctx.restore();
    this.polygone(points);
    ctx.strokeStyle = A.palette.encre;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  /**
   * Une figurine debout sur son socle : silhouette cernée d'encre (capuche, casque ou chapeau selon
   * son archétype), la couleur de son joueur sur le socle et le capuchon, une ombre franche à droite.
   * À terre ou sonnée, elle est couchée. L'étiquette reste lisible sur sa poitrine.
   */
  figurine(u, vue, maintenant, nom, regles, teinte = COULEURS.joueur) {
    const ctx = this.ctx;
    const A = this.apparence;
    const F = A.figures;
    const encre = A.palette.encre;
    const t = this.taille;
    const { x, y: sol, vol } = this.positionAffichee(u, maintenant);
    // Le dessus du socle : au-dessus de la case de son épaisseur, et plus haut quand on le porte.
    const y = sol - t * (0.14 + vol * this.figurines.haut);
    const joueur = u.camp === 'joueurs';
    const fait = u.tour && (u.tour.bouge || u.tour.tire);
    const chef = u.comportement === 'chef' || u.rang === 'chef';
    const echelle = u.monstre ? F.monstre : !joueur ? (chef ? F.chef : F.ennemi) : u.leurre ? F.suivant : u.role === 'invocation' ? F.invocation : u.role === 'suivant' ? F.suivant : u.role === 'champion' ? F.champion : 1;
    const marque = joueur ? teinte : A.palette.sang;
    const couleur = fait ? melanger(marque, encre, 0.42) : marque;
    const couche = u.etat === 'a-terre' || u.etat === 'sonne';
    const H = t * F.hauteur * echelle;

    this.anneauxDeVue(u, vue, x, sol);

    // Ombre et socle à la couleur du joueur.
    const rs = t * 0.5 * (u.monstre ? 1.7 : Math.min(1.15, echelle));
    this.ombre(x, sol, rs * 1.1);
    this.cercle(x, y + t * 0.14, rs * 1.1);
    ctx.fillStyle = encre;
    ctx.fill();
    this.cercle(x, y + t * 0.08, rs * 1.04);
    ctx.fillStyle = melanger(couleur, encre, 0.35);
    ctx.fill();
    this.cercle(x, y, rs);
    ctx.fillStyle = melanger(couleur, encre, 0.55);
    ctx.fill();
    ctx.strokeStyle = couleur;
    ctx.lineWidth = joueur && u.role === 'champion' ? 2.6 : 1.8;
    ctx.stroke();
    if (chef) this.anneau(x, y, rs + 3, '#f0d27a', 1.5);
    else if (u.rang === 'heros') this.anneau(x, y, rs + 3, '#c9c4b8', 1.2);

    ctx.save();
    if (u.leurre) ctx.globalAlpha = 0.45;
    if (this.skins) this.figureDessinee(u, x, y, H * 0.8, couche, joueur ? 1 : -1);
    else {
      ctx.translate(couche ? x - H * 0.42 : x, couche ? y - t * 0.06 : y);
      if (couche) ctx.rotate(Math.PI / 2);
      this.silhouette(u, H, couleur, joueur);
    }
    ctx.restore();

    this.nommer(nom, x, sol + t * 0.5, joueur ? teinte : '#d98a7c', vue.selection === u.id || vue.montre === u.id);
    ctx.strokeStyle = encre;

    // Effets en cours au-dessus de la tête (trois au plus), marques d'état.
    const sommet = couche ? y - t * 0.7 : y - H - t * 0.25;
    const icones = [...new Set((u.effets ?? []).map((e) => regles?.capacites?.[e.source]?.icone).filter(Boolean))].slice(0, 3);
    if (icones.length && t >= 9) {
      icones.forEach((icone, i) => this.icone(icone, x + (i - (icones.length - 1) / 2) * t * 0.55, sommet, Math.max(10, t * 0.5), '#e8dcc0'));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    }
    const etat = u.fuite ? '!' : u.etat === 'sonne' ? '~' : u.etat === 'a-terre' ? '↓' : null;
    if (etat) {
      ctx.font = `bold ${Math.max(9, Math.round(t * 0.6))}px ${this.police}`;
      ctx.strokeText(etat, x + t * 0.55, sommet + t * 0.3);
      ctx.fillStyle = COULEURS.rouge;
      ctx.fillText(etat, x + t * 0.55, sommet + t * 0.3);
    }
  }

  /** Sans la 3D : les morts restés sur la table, couchés et éteints, sous les vivants, sans nom ni marque. */
  poserMorts(etat, presents, maintenant) {
    const ctx = this.ctx;
    const t = this.taille;
    const groupe = joueursDuGroupe(etat);
    const morts = mortsSurTable(etat.combattants, presents);
    for (const u of etat.combattants) {
      if (!morts.has(u.id) || this.animations.some((a) => a.type === 'fantome' && a.id === u.id && maintenant < a.debut + a.duree)) continue;
      const p = this.pixel(u.q, u.r);
      const y = p.y - t * morts.get(u.id) * this.k;
      const joueur = u.camp === 'joueurs';
      ctx.save();
      ctx.globalAlpha = this.figurines.mort;
      this.cercle(p.x, y, t * 0.5);
      ctx.fillStyle = assombrir(joueur ? groupe.get(u.id)?.couleur ?? COULEURS.joueur : COULEURS.ennemi, 0.5);
      ctx.fill();
      if (this.incline && this.skins) this.figureDessinee(u, p.x, y, t * this.apparence.figures.hauteur * 0.8, true, joueur ? 1 : -1);
      else {
        ctx.strokeStyle = COULEURS.texte;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const s of [-1, 1]) {
          ctx.moveTo(p.x - t * 0.24, y - s * t * 0.24);
          ctx.lineTo(p.x + t * 0.24, y + s * t * 0.24);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** Le personnage dessiné (src/render/figures.js), pieds en (x, y) ; un humain mesure H pixels. */
  figureDessinee(u, x, y, H, couche, sens) {
    const cle = `${cleDeFigure(this.skins, u)}|${sens}|${couche ? 1 : 0}`;
    let image = this.images.get(cle);
    if (!image) {
      const E = 2;
      image = document.createElement('canvas');
      image.width = TOILE.largeur * E;
      image.height = TOILE.hauteur * E;
      peindreFigure(image.getContext('2d'), this.skins, u, { echelle: E, sens, couche });
      this.images.set(cle, image);
    }
    const s = H / TOILE.unite;
    this.ctx.drawImage(image, x - TOILE.piedsX * s, y - TOILE.piedsY * s, TOILE.largeur * s, TOILE.hauteur * s);
  }

  /** La silhouette d'une figurine, pieds à l'origine, tête vers le haut, haute de H pixels. */
  silhouette(u, H, couleur, joueur) {
    const ctx = this.ctx;
    const A = this.apparence;
    const encre = A.palette.encre;
    const corps = joueur ? A.figures.corps : A.figures.corpsEnnemi;
    const trait = A.trait.figures;
    const w = H * 0.46;
    if (u.role === 'invocation') {
      // Ce qu'un champion appelle : une masse basse.
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.75, H * 0.42, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = corps;
      ctx.fill();
      ctx.strokeStyle = encre;
      ctx.lineWidth = trait;
      ctx.stroke();
      ctx.fillStyle = couleur;
      ctx.fillRect(-w * 0.5, -H * 0.2, w, H * 0.07);
      return;
    }
    const tete = ['capuche', 'casque', 'chapeau'][hacherTexte(u.archetype ?? u.metier ?? u.nom) % 3];
    // L'arme, tenue à droite (à gauche pour les ennemis), derrière le corps.
    const cote = joueur ? 1 : -1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cote * w * 0.35, -H * 0.4);
    ctx.lineTo(cote * (w * 0.35 + H * 0.24), -H * 1.02);
    ctx.strokeStyle = encre;
    ctx.lineWidth = Math.max(3, H * 0.07);
    ctx.stroke();
    ctx.strokeStyle = '#b9b2a2';
    ctx.lineWidth = Math.max(1.2, H * 0.03);
    ctx.stroke();
    // Le corps : un manteau évasé.
    const manteau = () => {
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, 0);
      ctx.quadraticCurveTo(-w * 0.54, -H * 0.36, -w * 0.36, -H * 0.62);
      ctx.lineTo(-w * 0.16, -H * 0.7);
      ctx.lineTo(w * 0.16, -H * 0.7);
      ctx.lineTo(w * 0.36, -H * 0.62);
      ctx.quadraticCurveTo(w * 0.54, -H * 0.36, w * 0.5, 0);
      ctx.closePath();
    };
    manteau();
    ctx.fillStyle = corps;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Écharpe à la couleur du joueur, puis l'ombre franche sur la moitié droite.
    this.polygone([{ x: -w * 0.6, y: -H * 0.64 }, { x: w * 0.6, y: -H * 0.38 }, { x: w * 0.6, y: -H * 0.24 }, { x: -w * 0.6, y: -H * 0.5 }]);
    ctx.fillStyle = couleur;
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(w * 0.06, -H, w, H);
    ctx.restore();
    manteau();
    ctx.strokeStyle = encre;
    ctx.lineWidth = trait;
    ctx.stroke();
    // La tête.
    const r = H * 0.11;
    const cy = -H * 0.8;
    const peau = melanger(A.palette.os, encre, 0.35);
    const rond = (cx, yy, rr, couleurRond) => {
      ctx.beginPath();
      ctx.arc(cx, yy, rr, 0, Math.PI * 2);
      ctx.fillStyle = couleurRond;
      ctx.fill();
      ctx.strokeStyle = encre;
      ctx.lineWidth = trait;
      ctx.stroke();
    };
    if (tete === 'capuche') {
      this.polygone([{ x: -r * 1.4, y: cy + r * 1.1 }, { x: -r * 1.5, y: cy - r * 0.6 }, { x: r * 0.2, y: cy - r * 2.1 }, { x: r * 1.5, y: cy - r * 0.4 }, { x: r * 1.4, y: cy + r * 1.1 }]);
      ctx.fillStyle = couleur;
      ctx.fill();
      ctx.strokeStyle = encre;
      ctx.lineWidth = trait;
      ctx.stroke();
      // Le visage dans l'ombre du capuchon.
      ctx.beginPath();
      ctx.ellipse(0, cy + r * 0.2, r * 0.7, r * 0.85, 0, 0, Math.PI * 2);
      ctx.fillStyle = encre;
      ctx.fill();
    } else if (tete === 'casque') {
      rond(0, cy, r, peau);
      ctx.beginPath();
      ctx.arc(0, cy, r * 1.15, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = '#7d7a72';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, cy - r * 1.1);
      ctx.quadraticCurveTo(r * 1.2, cy - r * 2.2, r * 2, cy - r * 1.2);
      ctx.strokeStyle = couleur;
      ctx.lineWidth = Math.max(2, r * 0.45);
      ctx.stroke();
    } else {
      rond(0, cy, r, peau);
      ctx.beginPath();
      ctx.ellipse(0, cy - r * 0.7, r * 2, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = corps;
      ctx.fill();
      ctx.strokeStyle = encre;
      ctx.lineWidth = trait;
      ctx.stroke();
      this.polygone([{ x: -r * 0.9, y: cy - r * 0.8 }, { x: -r * 0.7, y: cy - r * 2 }, { x: r * 0.7, y: cy - r * 2 }, { x: r * 0.9, y: cy - r * 0.8 }]);
      ctx.fillStyle = corps;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = couleur;
      ctx.fillRect(-r * 0.85, cy - r * 1.2, r * 1.7, r * 0.35);
    }
  }

  /** Halo de torche autour du groupe, puis les bords plongés dans le noir. */
  lumiere(rect, presents, maintenant) {
    const ctx = this.ctx;
    const A = this.apparence;
    const L = A.lumiere;
    const groupe = presents.filter((u) => u.camp === 'joueurs').map((u) => this.positionAffichee(u, maintenant));
    const cx = groupe.length ? groupe.reduce((s, p) => s + p.x, 0) / groupe.length : rect.width / 2;
    const cy = groupe.length ? groupe.reduce((s, p) => s + p.y, 0) / groupe.length : rect.height / 2;
    const diagonale = Math.hypot(rect.width, rect.height);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, diagonale * L.rayon);
    halo.addColorStop(0, voile(L.couleur, L.force));
    halo.addColorStop(1, voile(L.couleur, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.globalCompositeOperation = 'source-over';
    const noir = ctx.createRadialGradient(rect.width / 2, rect.height / 2, diagonale * 0.28, rect.width / 2, rect.height / 2, diagonale * 0.62);
    noir.addColorStop(0, voile(A.palette.encre, 0));
    noir.addColorStop(1, voile(A.palette.encre, A.vignettage));
    ctx.fillStyle = noir;
    ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.restore();
  }

  /** Palissade : planches de bois sur la case. */
  palissade(q, r) {
    this.hexagone(q, r, COULEURS.palissade, '#3d2c16', 1.5);
    const { x, y } = this.pixel(q, r);
    const ctx = this.ctx;
    const t = this.taille;
    ctx.strokeStyle = COULEURS.planche;
    ctx.lineWidth = Math.max(1.5, t * 0.12);
    ctx.beginPath();
    for (const dx of [-0.32, 0, 0.32]) {
      ctx.moveTo(x + dx * t, y - t * 0.55);
      ctx.lineTo(x + dx * t, y + t * 0.55);
    }
    ctx.stroke();
  }

  /** Chausse-trappes : quelques pointes semées sur la case. */
  chausseTrappes(q, r) {
    const { x, y } = this.pixel(q, r);
    const ctx = this.ctx;
    const t = this.taille;
    ctx.fillStyle = '#b9b2a2';
    for (const [dx, dy] of [[-0.3, -0.2], [0.25, -0.28], [0.05, 0.1], [-0.22, 0.32], [0.32, 0.28]]) {
      ctx.beginPath();
      ctx.moveTo(x + dx * t, y + dy * t - t * 0.1);
      ctx.lineTo(x + dx * t + t * 0.09, y + dy * t + t * 0.07);
      ctx.lineTo(x + dx * t - t * 0.09, y + dy * t + t * 0.07);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** Charge de poudre : un baril sombre et sa mèche, vu des joueurs seulement. */
  chargeDePoudre(q, r) {
    const { x, y } = this.pixel(q, r);
    const ctx = this.ctx;
    const t = this.taille;
    ctx.beginPath();
    ctx.arc(x, y + t * 0.05, t * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#1f1c17';
    ctx.fill();
    ctx.strokeStyle = '#e0644f';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + t * 0.15, y - t * 0.25);
    ctx.quadraticCurveTo(x + t * 0.35, y - t * 0.55, x + t * 0.5, y - t * 0.45);
    ctx.strokeStyle = '#d8c79a';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + t * 0.5, y - t * 0.45, t * 0.09, 0, Math.PI * 2);
    ctx.fillStyle = '#f0a03c';
    ctx.fill();
  }

  /** Piège à loup : deux mâchoires dentées, visibles des joueurs seulement. */
  piege(q, r) {
    const { x, y } = this.pixel(q, r);
    const ctx = this.ctx;
    const t = this.taille;
    ctx.strokeStyle = '#b9b2a2';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, t * 0.42, Math.PI * 0.15, Math.PI * 0.85);
    ctx.arc(x, y, t * 0.42, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    for (let i = -2; i <= 2; i++) {
      ctx.moveTo(x + i * t * 0.14, y - t * 0.12);
      ctx.lineTo(x + i * t * 0.14, y + t * 0.12);
    }
    ctx.stroke();
  }

  corde(a) {
    const p0 = this.pixel(a.de.q, a.de.r);
    const p1 = this.pixel(a.vers.q, a.vers.r);
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(232, 224, 204, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  anneau(x, y, rayon, couleur, epaisseur) {
    const ctx = this.ctx;
    this.cercle(x, y, rayon);
    ctx.strokeStyle = couleur;
    ctx.lineWidth = epaisseur;
    ctx.stroke();
  }

  /** Flèche d'un personnage vers sa cible, avec un texte au milieu. Verte si possible, rouge sinon. */
  fleche({ de, vers, possible, texte, couleur }) {
    const ctx = this.ctx;
    const a = this.pixel(de.q, de.r);
    const b = this.pixel(vers.q, vers.r);
    const teinte = couleur ?? (possible ? COULEURS.cibleOk : COULEURS.rouge);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const fin = { x: b.x - Math.cos(angle) * this.taille * 0.7, y: b.y - Math.sin(angle) * this.taille * 0.7 };
    ctx.strokeStyle = teinte;
    ctx.fillStyle = teinte;
    ctx.lineWidth = 2.5;
    ctx.setLineDash(possible ? [] : [6, 4]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(fin.x, fin.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(fin.x, fin.y);
    ctx.lineTo(fin.x - Math.cos(angle - 0.45) * 10, fin.y - Math.sin(angle - 0.45) * 10);
    ctx.lineTo(fin.x - Math.cos(angle + 0.45) * 10, fin.y - Math.sin(angle + 0.45) * 10);
    ctx.closePath();
    ctx.fill();
    if (texte) {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      ctx.font = `700 13px ${this.police}`;
      const largeur = ctx.measureText(texte).width + 10;
      ctx.fillStyle = 'rgba(22, 20, 15, 0.88)';
      ctx.fillRect(mx - largeur / 2, my - 10, largeur, 20);
      ctx.fillStyle = teinte;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(texte, mx, my);
    }
  }

  projectile(a, k) {
    if (k > 1) return;
    const p0 = this.pixel(a.de.q, a.de.r);
    const p1 = this.pixel(a.vers.q, a.vers.r);
    // En vue inclinée, le trait part et arrive à hauteur de poitrine.
    const poitrine = this.hautFigure() * 0.55;
    const x = p0.x + (p1.x - p0.x) * k;
    const y = p0.y + (p1.y - p0.y) * k - poitrine;
    const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    const ctx = this.ctx;
    ctx.strokeStyle = a.couleur;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(angle) * 10, y - Math.sin(angle) * 10);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  impact(a, k) {
    const { x, y } = this.pixel(a.q, a.r);
    this.anneau(x, y, this.taille * (0.5 + k * 0.6), `rgba(244, 236, 214, ${1 - k})`, 2);
  }

  croix(a, k) {
    const { x, y } = this.pixel(a.q, a.r);
    const ctx = this.ctx;
    const t = this.taille * 0.5;
    ctx.strokeStyle = `rgba(224, 100, 79, ${1 - k})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - t, y - t);
    ctx.lineTo(x + t, y + t);
    ctx.moveTo(x + t, y - t);
    ctx.lineTo(x - t, y + t);
    ctx.stroke();
  }

  texteFlottant(a, k) {
    const { x, y } = this.pixel(a.q, a.r);
    const ctx = this.ctx;
    ctx.globalAlpha = Math.max(0, 1 - k * k);
    // Un mot fort surgit en grand, dans la police des titres, puis se pose.
    const corps = a.fort ? Math.round(26 * (1 + Math.max(0, 0.18 - k) * 2.2)) : 15;
    ctx.font = a.fort ? `800 ${corps}px ${this.apparence?.polices?.titre ?? this.police}` : `700 15px ${this.police}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = a.fort ? 5 : 3.5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(14, 12, 10, 0.92)';
    const yy = y - this.hautFigure() - this.taille * (this.trois ? 0.5 + k * 0.8 : 1 + k * 1.2) - (a.fort ? 8 : 0);
    // L'emoji en tête du mot (l'icône d'une capacité) devient un dessin, à gauche du texte.
    const { signe, reste } = enTete(a.mot);
    const decalage = signe ? 9 : 0;
    ctx.strokeText(reste, x + decalage, yy);
    ctx.fillStyle = a.couleur;
    ctx.fillText(reste, x + decalage, yy);
    if (signe) this.icone(signe, x - ctx.measureText(reste).width / 2 - 2, yy, corps, a.couleur);
    ctx.globalAlpha = 1;
  }
}
