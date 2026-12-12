// Scène three.js du combat (direction artistique, étape 12) : le terrain en volume (cases
// hexagonales, étages, murs de pierre, maisons à colombages, palissades, rochers, arbres), les
// personnages dessinés (src/render/figures.js) debout dans la scène comme des figurines de
// papier, une lumière de lune, une torche qui suit le groupe et un fond de silhouettes dans la
// brume. Encre autour des volumes, ombres franches en trois tons. Les accessoires (tonneaux,
// caisses, lanternes, tombes, buissons, cheminées qui fument), les saisons (teinte du sol, neige,
// feuilles, lucioles), la météo des règles spéciales (pluie, brouillard, nuit), les éclats d'un
// coup, la secousse de la caméra et les flèches en vol sont aussi dessinés ici. Un personnage
// caché par un décor se devine en silhouette à sa couleur. La scène ne connaît aucune règle : le
// plateau lui dit quoi montrer. Réglages : bloc « trois » de data/apparence.json.

import { toutesLesCases, centre, cle, dansLaCarte, DIRECTIONS } from '../core/hex.js';
import { typeCase, hauteurCase } from '../core/carte.js';
import { eclaircir, melanger } from './couleurs.js';
import { geometriesDesToits, peindreTuiles, maisonsEntieres, couvrirMaison, garnirEtal } from './batisses3d.js';
import { peindreFigure, cleDeFigure, skinDe, hacherTexte, TOILE } from './figures.js';

const BASE = 0.8; // épaisseur de terre sous le niveau zéro
const TAU = Math.PI * 2;
const BLOQUANTS = new Set(['mur', 'batiment']);

/** Un nombre entier stable tiré d'une case (variantes de décor ; ne touche pas aux dés de la partie). */
function hacher(q, r, sel = 0) {
  let h = (Math.imul(q + 374761, 668265263) ^ Math.imul(r + 91, 2147483647) ^ Math.imul(sel + 7, 374761393)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Une suite de nombres entre 0 et 1, stable pour une graine donnée. */
function tirage(graine) {
  let e = graine >>> 0 || 1;
  return () => {
    e = (Math.imul(e, 1664525) + 1013904223) >>> 0;
    return e / 4294967296;
  };
}

/** Lit « rgba(r, v, b, a) » ou « #rrggbb » : rend la couleur #rrggbb et l'opacité. */
function lireCouleur(texte) {
  const m = /rgba?\(([^)]+)\)/.exec(texte);
  if (!m) return { couleur: texte, opacite: 1 };
  const [r, v, b, a = 1] = m[1].split(',').map(Number);
  return { couleur: `#${[r, v, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`, opacite: a };
}

export class Scene3D {
  /** T : le module three.js ; canvas : le canvas WebGL ; apparence et skins : les données de data/. */
  constructor(T, canvas, apparence, skins, { capture = false } = {}) {
    this.T = T;
    this.canvas = canvas;
    this.A = apparence;
    this.R = apparence.trois;
    this.skins = skins;
    this.encre = apparence.palette.encre;

    // capture : garde l'image après chaque rendu, pour qu'un outil de capture d'écran la voie (?capture dans l'adresse).
    this.perdue = false;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault(); // sans quoi le navigateur ne rend jamais la scène
      this.perdue = true;
      this.surPanne?.();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.perdue = false;
      this.surPanne?.();
    });
    this.rendu = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, preserveDrawingBuffer: capture });
    this.rendu.setClearColor(0x000000, 0);
    this.rendu.shadowMap.enabled = true;
    this.rendu.shadowMap.type = T.PCFSoftShadowMap;

    this.scene = new T.Scene();
    this.scene.fog = new T.Fog(this.R.brume.couleur, this.R.brume.debut, this.R.brume.fin);
    this.camera = new T.PerspectiveCamera(this.R.champ, 1, 0.5, 500);
    this.plongee = (this.R.plongee * Math.PI) / 180;
    this.lacet = 0;
    this.zoom = 1;
    this.recul = 30;
    this.centre = new T.Vector3();
    this.cible = new T.Vector3();
    this.largeur = 1;
    this.hauteur = 1;

    // Trois tons francs : ombre, demi-teinte, lumière.
    this.degrade = new T.DataTexture(new Uint8Array(this.R.tons), this.R.tons.length, 1, T.RedFormat);
    this.degrade.minFilter = T.NearestFilter;
    this.degrade.magFilter = T.NearestFilter;
    this.degrade.needsUpdate = true;

    this.ciel = new T.HemisphereLight(this.R.ciel.couleur, this.R.ciel.sol, this.R.ciel.force);
    this.lune = new T.DirectionalLight(this.R.lune.couleur, this.R.lune.force);
    this.lune.castShadow = true;
    this.lune.shadow.mapSize.set(2048, 2048);
    this.lune.shadow.bias = -0.0006;
    this.lune.shadow.normalBias = 0.04;
    this.torche = new T.PointLight(this.R.torche.couleur, this.R.torche.force, this.R.torche.portee, 1.6);
    this.scene.add(this.ciel, this.lune, this.lune.target, this.torche);

    this.monde = null; // le terrain et ses décors, reconstruits quand la carte change
    this.pose = null; // ce que la partie pose : palissades, barricades, caisses, coffres
    this.signaturePose = '';
    this.signatureCarte = '';
    this.carte = null;
    this.prise = null; // volumes invisibles pour trouver la case sous la souris
    this.sommets = [];
    this.hauts = [];
    this.figures = new Map();
    this.textures = new Map();
    this.marques = [];
    this.materiauxMarque = new Map();
    this.rayon = new T.Raycaster();
    this.v = new T.Vector3();
    this.ambiance = { saison: null, regle: null };
    this.calme = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.secousse = null; // { debut, duree, force }
    this.pulse = null; // gros plan d'un coup : { debut, duree, force, x, z }
    this.aMontrer = null; // un point que la caméra rejoint s'il sort du cadre
    this.tremble = new T.Vector3();
    this.grossi = 1;
    this.lumiere = 1;
    this.voileBrume = 1;
    this.fumees = [];
    this.lueurs = [];
    this.fleches = [];
    this.temps = 0;

    const hexa = new T.CircleGeometry(0.97, 6, Math.PI / 6);
    hexa.rotateX(-Math.PI / 2);
    const contour = new T.RingGeometry(0.84, 0.97, 6, 1, Math.PI / 6);
    contour.rotateX(-Math.PI / 2);
    const anneau = new T.RingGeometry(0.62, 0.74, 40);
    anneau.rotateX(-Math.PI / 2);
    const socle = new T.CylinderGeometry(0.5, 0.56, 0.07, 28);
    socle.translate(0, 0.035, 0);
    const plan = new T.PlaneGeometry(TOILE.largeur, TOILE.hauteur);
    plan.translate(0, TOILE.piedsY - TOILE.hauteur / 2, 0);
    this.formes = { hexa, contour, anneau, socle, plan };
  }

  // ---------- Outils ----------

  toon(options = {}) {
    return new this.T.MeshToonMaterial({ gradientMap: this.degrade, ...options });
  }

  /**
   * Marque au pochoir ce que dessine un matériau : 1 pour un décor qui peut cacher quelqu'un (mur,
   * maison, arbre), 0 pour le reste. La silhouette d'un personnage caché ne se trace que sur du 1.
   */
  pochoir(materiau, marque) {
    const T = this.T;
    for (const m of Array.isArray(materiau) ? materiau : [materiau]) {
      m.stencilWrite = true;
      m.stencilRef = marque;
      m.stencilFunc = T.AlwaysStencilFunc;
      m.stencilZPass = T.ReplaceStencilOp;
    }
    return materiau;
  }

  /** Une géométrie à facettes franches. */
  facettes(geometrie) {
    const g = geometrie.index ? geometrie.toNonIndexed() : geometrie;
    g.computeVertexNormals();
    return g;
  }

  matrice(x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) {
    const T = this.T;
    return new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(sx, sy, sz));
  }

  /** Une texture peinte sur un canvas 2D. */
  texture(largeur, hauteur, peindre) {
    const T = this.T;
    const c = document.createElement('canvas');
    c.width = largeur;
    c.height = hauteur;
    peindre(c.getContext('2d'), largeur, hauteur);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = T.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }

  /**
   * Un lot d'objets identiques : une géométrie, un matériau, une matrice et une couleur par objet.
   * cerne : épaisseur du trait d'encre autour (0 : aucun).
   */
  lot(geometrie, materiau, { cerne = this.R.trait, ombre = true, encre = this.materiauEncre } = {}) {
    const T = this.T;
    const objets = [];
    return {
      ajouter: (matrice, couleur = '#ffffff') => objets.push({ matrice, couleur }),
      construire: (parent) => {
        if (!objets.length) return;
        const maille = new T.InstancedMesh(geometrie, materiau, objets.length);
        const teinte = new T.Color();
        objets.forEach((o, i) => {
          maille.setMatrixAt(i, o.matrice);
          maille.setColorAt(i, teinte.set(o.couleur));
        });
        maille.castShadow = ombre;
        maille.receiveShadow = true;
        parent.add(maille);
        if (!cerne) return;
        // Le trait d'encre : la même forme, un peu plus grande, vue de l'intérieur.
        geometrie.computeBoundingBox();
        const b = geometrie.boundingBox;
        const demi = new T.Vector3(Math.max(-b.min.x, b.max.x), Math.max(-b.min.y, b.max.y), Math.max(-b.min.z, b.max.z));
        const coque = new T.InstancedMesh(geometrie, encre, objets.length);
        const e = new T.Vector3();
        const p = new T.Vector3();
        const q = new T.Quaternion();
        objets.forEach((o, i) => {
          o.matrice.decompose(p, q, e);
          const gonfle = new T.Matrix4().makeScale(1 + cerne / (demi.x * e.x), 1 + cerne / (demi.y * e.y), 1 + cerne / (demi.z * e.z));
          coque.setMatrixAt(i, o.matrice.clone().multiply(gonfle));
        });
        parent.add(coque);
      },
    };
  }

  // ---------- Terrain ----------

  /** Reconstruit le terrain si la carte a changé. */
  suivre(carte) {
    const signature = `${carte.largeur}x${carte.hauteur}|${carte.types.join(',')}|${carte.h.join(',')}|${Object.keys(carte.acces ?? {}).join(';')}|${this.ambiance.saison}|${this.ambiance.regle}`;
    if (signature === this.signatureCarte) return false;
    this.signatureCarte = signature;
    this.carte = carte;
    this.construire(carte);
    return true;
  }

  /** La saison de la campagne et la règle spéciale de la mission : elles changent le décor et le temps qu'il fait. */
  ambiancer(ambiance) {
    this.ambiance = { saison: ambiance?.saison ?? null, regle: ambiance?.regle ?? null };
  }

  liberer(groupe) {
    if (!groupe) return;
    this.scene.remove(groupe);
    groupe.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.isSprite) o.material.dispose();
    });
  }

  materiaux() {
    if (this.mat) return this.mat;
    const encre = 'rgba(14, 12, 10, ';
    const pierre = this.texture(768, 128, (ctx, L, H) => {
      const al = tirage(41);
      ctx.fillStyle = '#d9d1c2';
      ctx.fillRect(0, 0, L, H);
      const rangs = 4;
      for (let j = 0; j < rangs; j++) {
        let x = -al() * 40;
        while (x < L) {
          const l = 34 + al() * 44;
          if (al() < 0.28) {
            ctx.fillStyle = `${encre}${0.08 + al() * 0.12})`;
            ctx.fillRect(x, (j * H) / rangs, l, H / rangs);
          }
          ctx.strokeStyle = `${encre}0.7)`;
          ctx.lineWidth = 2.5;
          ctx.strokeRect(x, (j * H) / rangs, l, H / rangs);
          x += l;
        }
      }
      // L'ombre s'accumule vers le bas.
      const d = ctx.createLinearGradient(0, 0, 0, H);
      d.addColorStop(0.35, `${encre}0)`);
      d.addColorStop(1, `${encre}0.5)`);
      ctx.fillStyle = d;
      ctx.fillRect(0, 0, L, H);
    });
    const colombage = this.texture(768, 128, (ctx, L, H) => {
      ctx.fillStyle = '#e4d8bc';
      ctx.fillRect(0, 0, L, H);
      const pan = L / 6;
      const poutre = '#2c2118';
      ctx.strokeStyle = poutre;
      ctx.lineCap = 'butt';
      for (let i = 0; i < 6; i++) {
        const x = i * pan;
        ctx.fillStyle = `${encre}${i % 2 ? 0.1 : 0})`;
        ctx.fillRect(x, 0, pan, H);
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.moveTo(x + pan / 2, H * 0.5);
        ctx.lineTo(x + pan / 2, H);
        ctx.stroke();
        ctx.lineWidth = 7;
        ctx.beginPath();
        if (i % 2) {
          ctx.moveTo(x + 4, H * 0.5);
          ctx.lineTo(x + pan / 2, 6);
        } else {
          ctx.moveTo(x + pan - 4, H * 0.5);
          ctx.lineTo(x + pan / 2, 6);
        }
        ctx.stroke();
        if (i % 3 === 1) {
          // Une fenêtre : noire, ou éclairée d'une chandelle.
          ctx.fillStyle = i === 1 ? '#e8962e' : '#15110d';
          ctx.fillRect(x + pan * 0.56, H * 0.14, pan * 0.3, H * 0.27);
          ctx.strokeStyle = poutre;
          ctx.lineWidth = 5;
          ctx.strokeRect(x + pan * 0.56, H * 0.14, pan * 0.3, H * 0.27);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x + pan * 0.71, H * 0.14);
          ctx.lineTo(x + pan * 0.71, H * 0.41);
          ctx.stroke();
          ctx.strokeStyle = poutre;
        }
      }
      ctx.lineWidth = 9;
      for (const y of [4, H * 0.5, H - 4]) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(L, y);
        ctx.stroke();
      }
      const d = ctx.createLinearGradient(0, 0, 0, H);
      d.addColorStop(0.5, `${encre}0)`);
      d.addColorStop(1, `${encre}0.38)`);
      ctx.fillStyle = d;
      ctx.fillRect(0, 0, L, H);
    });
    const flanc = this.texture(768, 128, (ctx, L, H) => {
      const al = tirage(17);
      ctx.fillStyle = '#b3a791';
      ctx.fillRect(0, 0, L, H);
      ctx.strokeStyle = `${encre}0.4)`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 150; i++) {
        const x = al() * L;
        const y = al() * H;
        const l = 8 + al() * 16;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - l * 0.45, y + l);
        ctx.stroke();
      }
      const d = ctx.createLinearGradient(0, 0, 0, H);
      d.addColorStop(0, `${encre}0.1)`);
      d.addColorStop(1, `${encre}0.6)`);
      ctx.fillStyle = d;
      ctx.fillRect(0, 0, L, H);
    });
    // Le dessus d'une case de terre : coups de pinceau, cailloux, bord assombri. Le disque de la
    // texture couvre l'hexagone ; chaque case la tourne d'un sixième de tour au hasard.
    const dessus = (graine, peindre) => {
      const t = this.texture(256, 256, (ctx, L) => {
        const al = tirage(graine);
        ctx.fillStyle = '#f4f0e8';
        ctx.fillRect(0, 0, L, L);
        peindre(ctx, L, al);
        const bord = ctx.createRadialGradient(L / 2, L / 2, L * 0.3, L / 2, L / 2, L * 0.52);
        bord.addColorStop(0, `${encre}0)`);
        bord.addColorStop(1, `${encre}0.32)`);
        ctx.fillStyle = bord;
        ctx.fillRect(0, 0, L, L);
      });
      t.wrapT = this.T.RepeatWrapping;
      return t;
    };
    const terre = dessus(7, (ctx, L, al) => {
      ctx.lineCap = 'round';
      for (let i = 0; i < 70; i++) {
        const x = al() * L;
        const y = al() * L;
        const l = 6 + al() * 18;
        const a = al() * 0.5 - 0.25;
        ctx.strokeStyle = `${encre}${0.07 + al() * 0.13})`;
        ctx.lineWidth = 1.5 + al() * 2.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        ctx.stroke();
      }
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = `${encre}${0.12 + al() * 0.16})`;
        ctx.beginPath();
        ctx.ellipse(al() * L, al() * L, 2 + al() * 5, 1.5 + al() * 3, al() * 3, 0, TAU);
        ctx.fill();
      }
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = 'rgba(255, 250, 235, 0.35)';
        ctx.beginPath();
        ctx.ellipse(al() * L, al() * L, 4 + al() * 9, 2 + al() * 4, al() * 3, 0, TAU);
        ctx.fill();
      }
    });
    const paves = dessus(23, (ctx, L, al) => {
      ctx.strokeStyle = `${encre}0.42)`;
      ctx.lineWidth = 3;
      const pas = L / 6;
      for (let j = 0; j < 7; j++) {
        for (let i = -1; i < 7; i++) {
          const x = i * pas + (j % 2 ? pas / 2 : 0) + (al() - 0.5) * 6;
          const y = j * pas * 0.86 + (al() - 0.5) * 5;
          if (al() < 0.3) {
            ctx.fillStyle = `${encre}${0.06 + al() * 0.1})`;
            ctx.beginPath();
            ctx.ellipse(x + pas / 2, y + pas * 0.43, pas * 0.46, pas * 0.38, 0, 0, TAU);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.ellipse(x + pas / 2, y + pas * 0.43, pas * 0.46, pas * 0.38, 0, 0, TAU);
          ctx.stroke();
        }
      }
    });
    const onde = dessus(31, (ctx, L, al) => {
      ctx.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        const x = al() * L;
        const y = al() * L;
        const l = 14 + al() * 30;
        ctx.strokeStyle = i % 3 ? 'rgba(235, 245, 255, 0.5)' : `${encre}0.2)`;
        ctx.lineWidth = 2 + al() * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + l / 2, y - 5 - al() * 5, x + l, y);
        ctx.stroke();
      }
    });
    onde.center.set(0.5, 0.5);
    this.onde = onde;
    const T = this.T;
    const uni = this.pochoir(this.toon(), 0);
    const decor = this.pochoir(this.toon(), 1);
    this.materiauEncre = this.pochoir(new T.MeshBasicMaterial({ color: this.encre, side: T.BackSide }), 0);
    this.materiauEncreDecor = this.pochoir(new T.MeshBasicMaterial({ color: this.encre, side: T.BackSide }), 1);
    // Un halo : un disque clair qui s'éteint vers le bord, ajouté à l'image (lanternes, braises, lucioles).
    const halo = this.texture(64, 64, (ctx, L) => {
      const d = ctx.createRadialGradient(L / 2, L / 2, 0, L / 2, L / 2, L / 2);
      d.addColorStop(0, 'rgba(255, 255, 255, 1)');
      d.addColorStop(0.35, 'rgba(255, 255, 255, 0.45)');
      d.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = d;
      ctx.fillRect(0, 0, L, L);
    });
    const volute = this.texture(64, 64, (ctx, L) => {
      const al = tirage(5);
      for (let i = 0; i < 9; i++) {
        const x = L * (0.3 + al() * 0.4);
        const y = L * (0.3 + al() * 0.4);
        const d = ctx.createRadialGradient(x, y, 0, x, y, L * 0.3);
        d.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
        d.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = d;
        ctx.fillRect(0, 0, L, L);
      }
    });
    const lanterne = this.R.decors.lanterne;
    this.mat = {
      uni,
      decor,
      halo,
      volute,
      sol: this.pochoir([this.toon({ map: flanc }), this.toon({ map: terre }), uni], 0),
      paves: this.pochoir([this.toon({ map: flanc }), this.toon({ map: paves }), uni], 0),
      eau: this.pochoir([this.toon({ map: flanc }), this.toon({ map: onde }), uni], 0),
      pierre: this.pochoir([this.toon({ map: pierre }), decor, decor], 1),
      colombage: this.pochoir([this.toon({ map: colombage }), decor, decor], 1),
      tuiles: this.pochoir(this.toon({ map: this.texture(256, 256, peindreTuiles(encre)), side: T.DoubleSide }), 1),
      lampe: new T.MeshBasicMaterial({ color: lanterne.couleur, fog: false }),
      flaque: new T.MeshBasicMaterial({ color: lanterne.couleur, map: halo, transparent: true, opacity: lanterne.force, blending: T.AdditiveBlending, depthWrite: false, fog: false }),
    };
    return this.mat;
  }

  geometries() {
    if (this.geo) return this.geo;
    const T = this.T;
    const aSol = (g) => {
      g.computeBoundingBox();
      g.translate(0, -g.boundingBox.min.y, 0);
      return this.facettes(g);
    };
    const prisme = new T.CylinderGeometry(1, 1, 1, 6);
    prisme.translate(0, -0.5, 0); // le dessus à zéro, le corps vers le bas
    this.geo = {
      prisme: this.facettes(prisme),
      toit: aSol(new T.ConeGeometry(1.17, 1, 6)),
      toit4: aSol(new T.ConeGeometry(1, 1, 4)),
      boite: aSol(new T.BoxGeometry(1, 1, 1)),
      pieu: aSol(new T.CylinderGeometry(0.17, 0.2, 1, 6)),
      pointe: aSol(new T.ConeGeometry(0.17, 0.3, 6)),
      tronc: aSol(new T.CylinderGeometry(0.09, 0.15, 1, 5)),
      sapin: aSol(new T.ConeGeometry(1, 1, 7)),
      lame: aSol(new T.ConeGeometry(0.05, 1, 4)),
      roche: this.facettes(new T.IcosahedronGeometry(1, 0)),
      tonneau: aSol(new T.CylinderGeometry(0.2, 0.17, 0.44, 8)),
      buche: this.facettes(new T.CylinderGeometry(0.07, 0.07, 0.6, 6).rotateZ(Math.PI / 2)),
      disque: new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
      ...geometriesDesToits(T),
    };
    return this.geo;
  }

  construire(carte) {
    const T = this.T;
    const A = this.A;
    const R = this.R;
    this.liberer(this.monde);
    for (const t of this.textures.values()) t.dispose();
    this.textures.clear();
    const monde = new T.Group();
    const M = this.materiaux();
    const G = this.geometries();
    const hm = R.hauteurParMetre;
    const V = R.volumes;
    const D = R.decors;
    const cases = toutesLesCases(carte);
    const pierre = A.palette.pierre;
    const nuance = (couleur, q, r, sel = 1) => eclaircir(couleur, ((hacher(q, r, sel) % 1000) / 1000 - 0.5) * 2 * A.variantes.ecartDeLumiere);

    // La saison de la campagne et la règle spéciale de la mission teintent le sol et les feuillages.
    const S = R.saisons?.[this.ambiance.saison] ?? null;
    const Me = R.meteo?.[this.ambiance.regle] ?? null;
    const neige = !!S?.neige;
    const glace = neige || !!Me?.glace;
    const NATURELS = { sol: 1, arbre: 1, roseaux: 1, rocher: 1, muret: 1, palissade: 1, chemin: 0.5, ruine: 0.5 };
    const teinter = (couleur, force) => {
      let c = couleur;
      if (S?.sol && force) c = melanger(c, S.sol, S.part * force);
      if (Me?.sol && force) c = melanger(c, Me.sol, Me.part * force);
      return c;
    };
    const blanchir = (couleur, part = 0.5) => (neige ? melanger(couleur, '#e4e9ee', part) : couleur);
    const couleurSapin = S?.sapin ?? '#2c3823';
    const couleurFeuillu = S ? S.feuillu : '#5a6a2c'; // null : les feuillus sont nus (hiver)
    const couleurHerbe = S?.herbe ?? '#4a5230';

    const decor = { encre: this.materiauEncreDecor };
    const sols = this.lot(G.prisme, M.sol, { cerne: 0 });
    const pavages = this.lot(G.prisme, M.paves, { cerne: 0 });
    const eaux = this.lot(G.prisme, M.eau, { cerne: 0 });
    const murs = this.lot(G.prisme, M.pierre, decor);
    const maisons = this.lot(G.prisme, M.colombage, decor);
    const toits = this.lot(G.toit, M.decor, decor);
    const pignons = this.lot(G.pignon, M.tuiles, decor);
    const blocs = this.lot(G.boite, M.decor, decor);
    const boites = this.lot(G.boite, M.uni);
    const pieux = this.lot(G.pieu, M.decor, decor);
    const pointes = this.lot(G.pointe, M.decor, { cerne: 0 });
    const troncs = this.lot(G.tronc, M.decor, decor);
    const sapins = this.lot(G.sapin, M.decor, decor);
    const feuillages = this.lot(G.roche, M.decor, decor);
    const lames = this.lot(G.lame, M.uni, { cerne: 0, ombre: false });
    const roches = this.lot(G.roche, M.uni);
    const tonneaux = this.lot(G.tonneau, M.uni);
    const buches = this.lot(G.buche, M.uni);
    const lampes = this.lot(G.boite, M.lampe, { cerne: 0, ombre: false });
    const flaques = this.lot(G.disque, M.flaque, { cerne: 0, ombre: false });
    const prises = [];
    const traits = [];
    const lueurs = [];
    const cheminees = [];
    this.sommets = [];
    this.hauts = [];
    let bois = 0;
    let ville = 0;
    const boite = new T.Box3();

    const voisins = (c, x, z) => DIRECTIONS.map(([dq, dr]) => {
      if (!dansLaCarte(carte, c.q + dq, c.r + dr)) return null;
      const p = centre(c.q + dq, c.r + dr, 1);
      return { type: typeCase(carte, c.q + dq, c.r + dr), h: hauteurCase(carte, c.q + dq, c.r + dr), dx: p.x - x, dz: p.y - z };
    }).filter(Boolean);

    /** Une lanterne : sur un poteau, ou accrochée (murale). Elle éclaire le sol d'une flaque chaude. */
    const lanterne = (lx, sol, lz, hauteur, murale = false) => {
      let x = lx;
      if (!murale) {
        boites.ajouter(this.matrice(lx, sol, lz, 0.07, hauteur + 0.22, 0.07), '#2a2118');
        boites.ajouter(this.matrice(lx + 0.13, sol + hauteur + 0.16, lz, 0.32, 0.05, 0.05), '#2a2118');
        x += 0.25;
      }
      lampes.ajouter(this.matrice(x, sol + hauteur - 0.06, lz, 0.13, 0.19, 0.13));
      boites.ajouter(this.matrice(x, sol + hauteur + 0.13, lz, 0.17, 0.04, 0.17), '#2a2118');
      lueurs.push({ x, y: sol + hauteur + 0.04, z: lz });
      flaques.ajouter(this.matrice(x, sol + 0.026, lz, D.lanterne.flaque, 1, D.lanterne.flaque));
    };

    // Les maisons debout portent un seul toit ; une sur trois l'a perdu et montre sa charpente.
    const toitures = maisonsEntieres(carte);
    for (const m of new Set(toitures.values())) couvrirMaison(this, { pignons, boites, blocs, cheminees, m, V, nuance, blanchir });

    cases.forEach((c, i) => {
      const type = typeCase(carte, c.q, c.r);
      const h = hauteurCase(carte, c.q, c.r);
      const p = centre(c.q, c.r, 1);
      const x = p.x;
      const z = p.y;
      const v = hacher(c.q, c.r) % A.variantes.nombre;
      const al = tirage(hacher(c.q, c.r, 3));
      const de = (hacher(c.q, c.r, 11) % 1000) / 10 / Math.max(0.1, D.densite); // 0 à 100 : plus il est bas, plus la case est garnie
      let haut = h * hm;
      const gelee = glace && (type === 'eau' || type === 'eau-profonde');
      if (type === 'eau' && !gelee) haut -= 0.1;
      if (type === 'eau-profonde' && !gelee) haut -= 0.2;
      let dessus = h > 0 && ['sol', 'chemin', 'rocher', 'muret', 'palissade'].includes(type) ? A.dessus.etage : A.dessus[type] ?? A.dessus.sol;
      if (gelee) dessus = A.dessus.glace ?? dessus;
      dessus = teinter(dessus, (NATURELS[type] ?? 0) * (h > 0 ? 0.6 : 1));
      const tapis = type === 'eau' || type === 'eau-profonde' ? (gelee ? sols : eaux) : ['chemin', 'ruine', 'pont', 'batiment', 'mur'].includes(type) ? pavages : sols;
      const tour = (hacher(c.q, c.r, 8) % 6) * (Math.PI / 3);
      const autour = voisins(c, x, z);
      if (h > 0 && type === 'pont') {
        // Une passerelle : des planches en l'air, la rue dessous.
        pavages.ajouter(this.matrice(x, 0, z, 1, BASE, 1, tour), nuance(A.dessus.chemin, c.q, c.r));
        boites.ajouter(this.matrice(x, haut - 0.09, z, 1.9, 0.09, 1.1), nuance(dessus, c.q, c.r));
        for (const dz of [-0.52, 0.52]) boites.ajouter(this.matrice(x, haut, z + dz, 1.9, 0.05, 0.05), '#33261a');
      } else if (h > R.bati.marche) {
        // Un étage : les murs de la bâtisse, niveau par niveau, et son plancher par-dessus.
        const corps = type === 'sol' ? murs : maisons;
        const niveau = type === 'sol' ? h : R.bati.etage;
        for (let n = h; n > 0; n -= niveau) corps.ajouter(this.matrice(x, n * hm - 0.04, z, 0.995, Math.min(n, niveau) * hm, 0.995), nuance(type === 'sol' ? pierre : '#d9cfb9', c.q, c.r, 2));
        tapis.ajouter(this.matrice(x, haut, z, 1, 0.08, 1, tour), nuance(dessus, c.q, c.r));
      } else tapis.ajouter(this.matrice(x, haut, z, 1, haut + BASE, 1, tour), nuance(dessus, c.q, c.r));
      this.sommets[i] = haut;
      let volume = 0;
      const pres = (genre) => autour.find((n) => n.type === genre);

      if (type === 'mur') {
        volume = V.mur * (0.92 + al() * 0.16);
        murs.ajouter(this.matrice(x, haut + volume, z, 0.995, volume, 0.995), nuance(pierre, c.q, c.r, 2));
        // Des créneaux : un bloc sur un coin sur deux.
        for (let k = v % 2; k < 6; k += 2) {
          const a = (Math.PI / 3) * k + Math.PI / 6;
          blocs.ajouter(this.matrice(x + Math.cos(a) * 0.7, haut + volume, z + Math.sin(a) * 0.7, 0.34, 0.2, 0.34, -a), blanchir(nuance(pierre, c.q + k, c.r, 7), 0.6));
        }
        // Une torche accrochée au mur, du côté où l'on marche.
        const libre = autour.find((n) => n.dz > 0 && ['sol', 'chemin'].includes(n.type));
        if (libre && de < 7) lanterne(x + libre.dx * 0.52, haut, z + libre.dz * 0.52, volume * 0.72, true);
        ville++;
      } else if (type === 'batiment') {
        volume = V.batiment;
        maisons.ajouter(this.matrice(x, haut + volume, z, 0.995, volume, 0.995), nuance('#e9e1d0', c.q, c.r, 2));
        const commun = toitures.has(cle(c.q, c.r));
        const pente = commun ? 0 : 0.8 + al() * 0.5;
        if (!commun) toits.ajouter(this.matrice(x, haut + volume, z, 1, pente, 1), blanchir(nuance(v % 2 ? '#4a2a20' : '#3d2c2a', c.q, c.r, 4), 0.62));
        // Une porte sur une façade tournée vers nous, une cheminée, parfois une lanterne à la porte.
        const facade = autour.find((n) => n.dz > 0 && ['sol', 'chemin'].includes(n.type));
        if (facade && v % 2 === 0) {
          const ry = Math.atan2(facade.dx, facade.dz);
          boites.ajouter(this.matrice(x + facade.dx * 0.5, haut, z + facade.dz * 0.5, 0.36, 0.66, 0.06, ry), '#2a1c12');
          boites.ajouter(this.matrice(x + facade.dx * 0.5, haut + 0.66, z + facade.dz * 0.5, 0.46, 0.07, 0.1, ry), '#3a2a1c');
          if (de < 40) lanterne(x + facade.dx * 0.53 + Math.cos(ry) * 0.34, haut, z + facade.dz * 0.53 - Math.sin(ry) * 0.34, 0.86, true);
        }
        if (de < 55 && !commun) {
          const cx = x + 0.34;
          const cz = z - 0.22;
          blocs.ajouter(this.matrice(cx, haut + volume + pente * 0.25, cz, 0.24, 0.62, 0.24, 0.2), nuance('#5a5046', c.q, c.r, 9));
          if (de < 30) cheminees.push({ x: cx, y: haut + volume + pente * 0.25 + 0.66, z: cz });
        }
        volume += 0.6;
        ville++;
      } else if (type === 'plancher') {
        // Les lattes, et parfois une poutre cassée qui dépasse.
        for (const dz of [-0.5, 0, 0.5]) boites.ajouter(this.matrice(x, haut, z + dz, 1.66, 0.02, 0.04), '#33261a');
        const vide = autour.find((n) => n.h < h);
        if (vide && de < 22) boites.ajouter(this.matrice(x + vide.dx * 0.4, haut, z + vide.dz * 0.4, 0.14, 0.6 + al() * 0.7, 0.14, al(), 0, (al() - 0.5) * 0.3), '#3a2a1c');
        ville++;
      } else if (type === 'etal') {
        garnirEtal(this, { boites, tonneaux, x, haut, z, v, de, al, nuance: (couleur, sel) => nuance(couleur, c.q, c.r, sel) });
        ville++;
      } else if (type === 'fontaine') {
        tonneaux.ajouter(this.matrice(x, haut, z, 4.2, 0.95, 4.2), nuance(pierre, c.q, c.r, 2));
        tonneaux.ajouter(this.matrice(x, haut + 0.1, z, 3.5, 0.82, 3.5), glace ? '#a9c0c8' : '#2c4c60');
        tonneaux.ajouter(this.matrice(x, haut, z, 0.9, 2.6, 0.9), nuance(pierre, c.q, c.r, 5));
        roches.ajouter(this.matrice(x, haut + 1.2, z, 0.24, 0.2, 0.24, 0.4), nuance('#8a8172', c.q, c.r, 6));
        volume = 0.45;
      } else if (type === 'palissade') {
        this.planterPieux(pieux, pointes, x, haut, z, al, V.palissade);
        volume = V.palissade;
      } else if (type === 'rocher') {
        roches.ajouter(this.matrice(x + (al() - 0.5) * 0.2, haut + 0.24, z + (al() - 0.5) * 0.2, 0.66, 0.5 + al() * 0.16, 0.56, al() * TAU, al() * 0.5), blanchir(nuance('#6f685a', c.q, c.r, 2), 0.25));
        roches.ajouter(this.matrice(x + 0.5, haut + 0.1, z + 0.32, 0.24, 0.2, 0.22, al() * TAU), nuance('#5f584c', c.q, c.r, 5));
        if (v === 1) roches.ajouter(this.matrice(x - 0.46, haut + 0.07, z + 0.4, 0.16, 0.13, 0.15, al() * TAU), nuance('#665e50', c.q, c.r, 6));
        volume = V.rocher;
      } else if (type === 'muret') {
        // Sur un étage, un pan de façade resté debout du côté du vide.
        const vide = h > R.bati.marche ? autour.filter((n) => n.h < h).sort((m, n) => m.h - n.h || n.dz - m.dz)[0] : null;
        const ry = vide ? Math.atan2(vide.dx, vide.dz) : [0, Math.PI / 3, -Math.PI / 3][v % 3];
        if (vide) {
          boites.ajouter(this.matrice(x + vide.dx * 0.42, haut, z + vide.dz * 0.42, 1.02, V.muret * 1.5, 0.12, ry), nuance('#cfc3a8', c.q, c.r, 2));
          boites.ajouter(this.matrice(x + vide.dx * 0.42, haut + V.muret * 1.5, z + vide.dz * 0.42, 1.06, 0.07, 0.16, ry), '#33261a');
          volume = V.muret;
        } else {
        boites.ajouter(this.matrice(x, haut, z, 1.62, V.muret, 0.42, ry), nuance(pierre, c.q, c.r, 2));
        // Deux pierres dépassent : le muret est fait de moellons, pas d'un bloc.
        boites.ajouter(this.matrice(x + Math.cos(ry) * 0.4, haut + V.muret, z - Math.sin(ry) * 0.4, 0.4, 0.1, 0.36, ry), nuance(pierre, c.q, c.r, 5));
        boites.ajouter(this.matrice(x - Math.cos(ry) * 0.45, haut + V.muret, z + Math.sin(ry) * 0.45, 0.3, 0.07, 0.34, ry), nuance(pierre, c.q, c.r, 6));
        volume = V.muret;
        }
      } else if (type === 'arbre') {
        bois++;
        const ax = x + (al() - 0.5) * 0.5;
        const az = z - 0.34;
        if (v === 3 || (v === 1 && !couleurFeuillu)) {
          // Un arbre mort ou nu : un tronc, deux branches.
          troncs.ajouter(this.matrice(ax, haut, az, 1.2, 1.9, 1.2, 0, 0, (al() - 0.5) * 0.2), '#3a2e24');
          troncs.ajouter(this.matrice(ax, haut + 1.05, az, 0.6, 0.8, 0.6, 0, 0, 0.95), '#3a2e24');
          troncs.ajouter(this.matrice(ax, haut + 1.4, az, 0.5, 0.6, 0.5, 0, 0, -0.85), '#3a2e24');
        } else if (v === 1) {
          // Un feuillu : un tronc épais, trois masses de feuilles.
          const g = 0.9 + al() * 0.35;
          troncs.ajouter(this.matrice(ax, haut, az, 1.3, 1.2 * g, 1.3), '#3b2d21');
          feuillages.ajouter(this.matrice(ax, haut + 1.5 * g, az, 0.62 * g, 0.5 * g, 0.6 * g, al() * TAU), nuance(couleurFeuillu, c.q, c.r, 2));
          feuillages.ajouter(this.matrice(ax + 0.34 * g, haut + 1.22 * g, az + 0.1, 0.42 * g, 0.36 * g, 0.4 * g, al() * TAU), nuance(melanger(couleurFeuillu, this.encre, 0.18), c.q, c.r, 5));
          feuillages.ajouter(this.matrice(ax - 0.32 * g, haut + 1.3 * g, az - 0.06, 0.4 * g, 0.34 * g, 0.4 * g, al() * TAU), nuance(eclaircir(couleurFeuillu, 0.08), c.q, c.r, 6));
        } else {
          const g = 0.85 + al() * 0.4;
          troncs.ajouter(this.matrice(ax, haut, az, 1, 1.05 * g, 1), '#3b2d21');
          sapins.ajouter(this.matrice(ax, haut + 0.75 * g, az, 0.6 * g, 1.05 * g, 0.6 * g, al() * TAU), nuance(couleurSapin, c.q, c.r, 2));
          sapins.ajouter(this.matrice(ax, haut + 1.35 * g, az, 0.43 * g, 0.9 * g, 0.43 * g, al() * TAU), nuance(eclaircir(couleurSapin, 0.06), c.q, c.r, 5));
          if (neige) sapins.ajouter(this.matrice(ax, haut + 1.78 * g, az, 0.25 * g, 0.49 * g, 0.25 * g, al() * TAU), '#e4e9ee');
        }
        // Le sous-bois : quelques herbes, un champignon ou une souche.
        if (!neige) for (let k = 0; k < 3; k++) lames.ajouter(this.matrice(x + 0.42 + k * 0.08, haut, z + 0.3, 0.8, 0.2 + al() * 0.14, 0.8, 0, 0, (k - 1) * 0.3), couleurHerbe);
        if (de < 14) troncs.ajouter(this.matrice(x - 0.5, haut, z + 0.34, 1.5, 0.2, 1.5), '#4a3a2a');
      } else if (type === 'roseaux') {
        bois++;
        for (let k = 0; k < 7; k++) {
          const a = al() * TAU;
          const d = 0.15 + al() * 0.5;
          lames.ajouter(this.matrice(x + Math.cos(a) * d, haut, z + Math.sin(a) * d, 1, 0.55 + al() * 0.5, 1, 0, (al() - 0.5) * 0.3, (al() - 0.5) * 0.3), nuance(neige ? '#9a9a7a' : '#7c8046', k, c.q + c.r, 6));
        }
      } else if (type === 'ruine') {
        ville++;
        for (let k = 0; k < 4; k++) {
          const a = al() * TAU;
          const d = 0.2 + al() * 0.45;
          const t = 0.1 + al() * 0.1;
          roches.ajouter(this.matrice(x + Math.cos(a) * d, haut + t * 0.5, z + Math.sin(a) * d, t * 1.3, t, t * 1.1, al() * TAU), nuance('#6a6152', k, c.q + c.r, 6));
        }
        if (v < 2) boites.ajouter(this.matrice(x - 0.1, haut, z - 0.42, 0.95, 0.45 + al() * 0.6, 0.3, (al() - 0.5) * 0.5), nuance(pierre, c.q, c.r, 2));
        if (de < 34) {
          // Une tombe : une dalle dressée et sa croix.
          const tx = x + 0.38;
          const tz = z + 0.1;
          const ry = (al() - 0.5) * 0.5;
          boites.ajouter(this.matrice(tx, haut, tz, 0.3, 0.42, 0.09, ry, 0, (al() - 0.5) * 0.16), nuance('#7a7264', c.q, c.r, 9));
          boites.ajouter(this.matrice(tx, haut + 0.42, tz, 0.08, 0.2, 0.07, ry), '#7a7264');
          boites.ajouter(this.matrice(tx, haut + 0.5, tz, 0.2, 0.06, 0.07, ry), '#7a7264');
        } else if (de < 46) {
          // Un fût de colonne brisée.
          tonneaux.ajouter(this.matrice(x + 0.4, haut, z + 0.2, 0.9, 1.5 + al(), 0.9), nuance('#8a8172', c.q, c.r, 9));
        }
      } else if (type === 'pont') {
        for (const dz of [-0.5, 0, 0.5]) boites.ajouter(this.matrice(x, haut, z + dz, 1.7, 0.03, 0.05), '#33261a');
        // Un garde-corps de part et d'autre, là où il y a de l'eau.
        for (const n of autour) {
          if (!n.type.startsWith('eau')) continue;
          const bx = x + n.dx * 0.46;
          const bz = z + n.dz * 0.46;
          boites.ajouter(this.matrice(bx, haut, bz, 0.07, 0.42, 0.07), '#3a2a1c');
          boites.ajouter(this.matrice(bx, haut + 0.36, bz, 0.9, 0.06, 0.06, Math.atan2(n.dx, n.dz) + Math.PI / 2), '#4a3626');
        }
      } else if ((type === 'eau' || type === 'eau-profonde') && !gelee) {
        // Quelques joncs au bord de l'eau, près de la rive.
        if (type === 'eau' && de < 16 && autour.some((n) => !n.type.startsWith('eau'))) {
          for (let k = 0; k < 4; k++) lames.ajouter(this.matrice(x + (al() - 0.5) * 0.9, haut, z + (al() - 0.5) * 0.9, 0.8, 0.4 + al() * 0.3, 0.8, 0, 0, (al() - 0.5) * 0.3), '#6a7040');
        }
      } else if (type === 'sol' || type === 'chemin') {
        const maison = pres('batiment');
        const bx = maison ? x + maison.dx * 0.34 : x;
        const bz = maison ? z + maison.dz * 0.34 : z;
        if (maison && de < 12) {
          // Deux tonneaux contre le mur.
          tonneaux.ajouter(this.matrice(bx, haut, bz, 1, 1, 1, al() * TAU), nuance('#6a4a2a', c.q, c.r, 9));
          tonneaux.ajouter(this.matrice(bx + 0.34, haut, bz + 0.12, 0.85, 0.9, 0.85, al() * TAU), nuance('#5a3f24', c.q, c.r, 10));
        } else if (maison && de < 22) {
          // Des caisses empilées.
          boites.ajouter(this.matrice(bx, haut, bz, 0.4, 0.36, 0.4, al()), nuance('#8a6a3c', c.q, c.r, 9));
          boites.ajouter(this.matrice(bx + 0.06, haut + 0.36, bz, 0.3, 0.26, 0.3, al()), nuance('#7a5c32', c.q, c.r, 10));
        } else if (maison && de < 31) {
          // Un tas de bûches.
          for (let k = 0; k < 5; k++) buches.ajouter(this.matrice(bx + (k % 3) * 0.02, haut + 0.07 + (k > 2 ? 0.13 : 0), bz - 0.14 + (k % 3) * 0.14 + (k > 2 ? 0.07 : 0), 1, 1, 1, Math.atan2(maison.dz, maison.dx) + Math.PI / 2), nuance('#6b4e2e', c.q + k, c.r, 9));
        } else if (type === 'chemin' && de < 8) {
          lanterne(x + 0.5, haut, z - 0.42, 1.2);
        } else if (de < 5) {
          // Un buisson.
          feuillages.ajouter(this.matrice(x + 0.42, haut + 0.16, z - 0.36, 0.3, 0.2, 0.26, al() * TAU), blanchir(nuance(couleurFeuillu ?? '#4a4636', c.q, c.r, 9), 0.4));
          feuillages.ajouter(this.matrice(x + 0.62, haut + 0.12, z - 0.2, 0.2, 0.15, 0.18, al() * TAU), blanchir(nuance(couleurSapin, c.q, c.r, 10), 0.4));
        } else if (de < 8 && pres('arbre')) {
          // Une souche.
          troncs.ajouter(this.matrice(x + 0.46, haut, z + 0.3, 1.6, 0.22, 1.6), '#4a3a2a');
        } else if (de < 10) {
          // Des ossements : un crâne et deux os.
          roches.ajouter(this.matrice(x - 0.46, haut + 0.07, z + 0.36, 0.09, 0.08, 0.1, al() * TAU), '#cfc6b0');
          boites.ajouter(this.matrice(x - 0.3, haut, z + 0.44, 0.22, 0.035, 0.04, al() * TAU), '#cfc6b0');
          boites.ajouter(this.matrice(x - 0.36, haut, z + 0.5, 0.18, 0.035, 0.04, al() * TAU), '#bdb49e');
        } else if (v === 2) {
          // Un caillou ou une touffe d'herbe, de loin en loin.
          if (al() < 0.5) roches.ajouter(this.matrice(x + (al() - 0.5), haut + 0.03, z + (al() - 0.5) * 0.8, 0.1, 0.07, 0.09, al() * TAU), '#5a5348');
          else for (let k = 0; k < 3; k++) lames.ajouter(this.matrice(x + 0.3 + k * 0.07, haut, z + 0.2, 0.8, 0.22 + al() * 0.12, 0.8, 0, 0, (k - 1) * 0.3), couleurHerbe);
        } else if (type === 'sol' && v === 0 && !neige && this.ambiance.saison === 'printemps') {
          // Au printemps, quelques fleurs.
          for (let k = 0; k < 3; k++) roches.ajouter(this.matrice(x - 0.5 + k * 0.12, haut + 0.05, z + 0.42 - k * 0.05, 0.035, 0.035, 0.035), k % 2 ? '#e8d870' : '#d8a0c0');
        }
      }

      const sommet = haut + (BLOQUANTS.has(type) ? volume : 0);
      this.hauts[i] = sommet;
      const prise = haut + volume;
      prises.push(this.matrice(x, prise, z, 1, prise + BASE, 1));
      boite.expandByPoint(this.v.set(x - 1, -0.1, z - 1)).expandByPoint(new T.Vector3(x + 1, prise, z + 1));

      // Le trait d'encre du bord de la case.
      for (let k = 0; k < 6; k++) {
        const a0 = (Math.PI / 3) * k + Math.PI / 6;
        const a1 = a0 + Math.PI / 3;
        traits.push(x + Math.cos(a0), haut + 0.012, z + Math.sin(a0), x + Math.cos(a1), haut + 0.012, z + Math.sin(a1));
      }

      // Une échelle contre la case la plus haute ou la plus basse d'à côté.
      if (carte.acces?.[`${c.q},${c.r}`] === 'echelle') this.dresserEchelle(boites, carte, c, x, haut, z, hm);
    });

    for (const l of [sols, pavages, eaux, murs, maisons, toits, pignons, blocs, boites, pieux, pointes, troncs, sapins, feuillages, lames, roches, tonneaux, buches, lampes, flaques]) l.construire(monde);

    // Les halos des lanternes et la fumée des cheminées : des images tournées vers la caméra.
    this.lueurs = lueurs.slice(0, 48).map((l) => {
      const halo = new T.Sprite(new T.SpriteMaterial({ map: M.halo, color: D.lanterne.couleur, blending: T.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
      halo.position.set(l.x, l.y, l.z);
      halo.scale.setScalar(D.lanterne.halo);
      monde.add(halo);
      return halo;
    });
    this.fumees = cheminees.slice(0, D.fumees).map((f) => ({
      ...f,
      volutes: [0, 1, 2, 3].map(() => {
        const volute = new T.Sprite(new T.SpriteMaterial({ map: M.volute, color: '#9a968c', depthWrite: false, transparent: true, opacity: 0 }));
        monde.add(volute);
        return volute;
      }),
    }));
    this.lumiere = Me?.lumiere ?? 1;
    this.voileBrume = Me?.brume ?? 1;
    this.ciel.intensity = R.ciel.force * this.lumiere;
    this.lune.intensity = R.lune.force * this.lumiere;
    this.preparerParticules(Me?.particules ?? S?.particules ?? null);

    const lignes = new T.BufferGeometry();
    lignes.setAttribute('position', new T.Float32BufferAttribute(traits, 3));
    monde.add(new T.LineSegments(lignes, new T.LineBasicMaterial({ color: this.encre, transparent: true, opacity: A.trait.cases })));

    this.prise = new T.InstancedMesh(G.prisme, new T.MeshBasicMaterial(), prises.length);
    prises.forEach((m, i) => this.prise.setMatrixAt(i, m));
    this.prise.instanceMatrix.needsUpdate = true;
    this.prise.computeBoundingSphere();
    this.cases = cases;

    // La terre autour de la carte et les silhouettes du fond : sans détail, elles bouchent les trous.
    const taille = boite.getSize(new T.Vector3());
    const milieu = boite.getCenter(new T.Vector3());
    const terre = new T.Mesh(new T.PlaneGeometry(600, 600), this.pochoir(this.toon({ color: melanger(teinter(A.dessus.sol, 1), this.encre, 0.18) }), 0));
    terre.rotation.x = -Math.PI / 2;
    terre.position.set(milieu.x, -0.02, milieu.z);
    terre.receiveShadow = true;
    monde.add(terre);
    const ombres = new T.MeshBasicMaterial({ color: A.fond.silhouettes });
    const masses = this.lot(G.boite, ombres, { cerne: 0, ombre: false });
    const pics = this.lot(bois > ville ? G.sapin : G.toit4, ombres, { cerne: 0, ombre: false });
    const al = tirage(carte.largeur * 131 + carte.hauteur);
    const poser = (x, z) => {
      const l = 2.2 + al() * 3;
      const h = 2.5 + al() * 5;
      if (bois > ville) {
        pics.ajouter(this.matrice(x, 0, z, l * 0.55, h * 1.3, l * 0.55, al() * TAU));
        return;
      }
      masses.ajouter(this.matrice(x, 0, z, l, h, l * 0.8));
      pics.ajouter(this.matrice(x, h, z, l * 0.78, 1 + al() * 2.4, l * 0.62, Math.PI / 4));
    };
    for (let rang = 0; rang < 3; rang++) {
      const recul = 3.5 + rang * 4.5;
      for (let x = boite.min.x - 14; x < boite.max.x + 14; x += 3 + al() * 2.5) poser(x, boite.min.z - recul - al() * 2);
      for (let z = boite.min.z - 4; z < boite.max.z + 2; z += 3.5 + al() * 3) {
        poser(boite.min.x - recul - 1 - al() * 2, z);
        poser(boite.max.x + recul + 1 + al() * 2, z);
      }
    }
    masses.construire(monde);
    pics.construire(monde);

    this.scene.add(monde);
    this.monde = monde;
    this.boite = boite;
    this.centre.set(milieu.x, 0, milieu.z);
    this.cible.copy(this.centre);
    this.zoom = 1;

    // La lune éclaire de l'arrière gauche : les ombres tombent vers l'avant droit.
    const portee = Math.max(taille.x, taille.z) * 0.75 + 4;
    this.lune.position.set(milieu.x - portee * 0.7, portee * 1.1, milieu.z - portee * 0.45);
    this.lune.target.position.copy(this.centre);
    const o = this.lune.shadow.camera;
    o.left = -portee;
    o.right = portee;
    o.top = portee;
    o.bottom = -portee;
    o.near = 1;
    o.far = portee * 4;
    o.updateProjectionMatrix();
    this.torche.position.set(milieu.x, R.torche.hauteur, milieu.z);
    this.portee = portee;
    this.cadrer();
    // Au départ, la caméra se pose près du groupe : une carte entière rendrait les personnages minuscules.
    this.zoomDepart = Math.min(4, Math.max(1, taille.x / R.largeurDeDepart));
    this.zoom = this.zoomDepart;
    this.aCentrer = true;
    this.placer();
  }

  planterPieux(pieux, pointes, x, y, z, al, hauteur, couleur = '#6b4e2e') {
    for (const dx of [-0.63, -0.21, 0.21, 0.63]) {
      const h = hauteur * (0.82 + al() * 0.22);
      const px = x + dx;
      const pz = z + (al() - 0.5) * 0.12;
      const teinte = eclaircir(couleur, (al() - 0.5) * 0.14);
      pieux.ajouter(this.matrice(px, y, pz, 1, h, 1, al() * TAU, (al() - 0.5) * 0.08, (al() - 0.5) * 0.08), teinte);
      pointes.ajouter(this.matrice(px, y + h, pz, 1, 1, 1), teinte);
    }
  }

  dresserEchelle(boites, carte, c, x, haut, z, hm) {
    let choix = null;
    for (const [dq, dr] of DIRECTIONS) {
      const n = { q: c.q + dq, r: c.r + dr };
      if (!dansLaCarte(carte, n.q, n.r)) continue;
      const ecart = hauteurCase(carte, n.q, n.r) * hm - haut;
      const p = centre(n.q, n.r, 1);
      // À écart égal, on préfère le côté tourné vers la caméra.
      const note = Math.abs(ecart) * 10 + (p.y - z);
      if (Math.abs(ecart) > 0.1 && (!choix || note > choix.note)) choix = { ecart, dx: p.x - x, dz: p.y - z, note };
    }
    if (!choix) return;
    const bas = Math.min(haut, haut + choix.ecart);
    const long = Math.abs(choix.ecart) + 0.25;
    // Au milieu de l'arête commune, du côté de la case basse.
    const vers = choix.ecart > 0 ? -1 : 1;
    const mx = x + choix.dx * (0.5 + vers * 0.06);
    const mz = z + choix.dz * (0.5 + vers * 0.06);
    const angle = Math.atan2(choix.dx, choix.dz) + Math.PI / 2;
    const cx = Math.cos(angle);
    const sz = -Math.sin(angle);
    for (const d of [-0.2, 0.2]) boites.ajouter(this.matrice(mx + cx * d, bas, mz + sz * d, 0.06, long, 0.06, angle), '#b89a62');
    for (let y = 0.2; y < long - 0.05; y += 0.24) boites.ajouter(this.matrice(mx, bas + y, mz, 0.44, 0.045, 0.045, angle), '#a3854f');
  }

  // ---------- Caméra ----------

  /** Taille du rendu et place du canvas (en pixels CSS). */
  ajuster(carte, largeur, hauteur, gauche = 0, haut = 0) {
    this.largeur = Math.max(1, largeur);
    this.hauteur = Math.max(1, hauteur);
    Object.assign(this.canvas.style, { left: `${gauche}px`, top: `${haut}px`, width: `${this.largeur}px`, height: `${this.hauteur}px` });
    this.rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.rendu.setSize(this.largeur, this.hauteur, false);
    this.camera.aspect = this.largeur / this.hauteur;
    this.camera.updateProjectionMatrix();
    if (!this.suivre(carte)) this.cadrer();
  }

  placer() {
    const d = this.recul / (this.zoom * this.grossi);
    const p = this.plongee;
    const c = this.v.copy(this.cible).add(this.tremble);
    this.camera.position.set(
      c.x + Math.sin(this.lacet) * Math.cos(p) * d,
      c.y + Math.sin(p) * d,
      c.z + Math.cos(this.lacet) * Math.cos(p) * d,
    );
    this.camera.lookAt(c);
    this.camera.updateMatrixWorld(true);
    // La brume commence derrière la carte : elle ne voile que le fond. Le brouillard ou la nuit la rapprochent.
    const fond = (d + (this.portee ?? 20) * 0.5) * this.voileBrume;
    this.scene.fog.near = fond;
    this.scene.fog.far = fond + this.R.brume.fin - this.R.brume.debut;
  }

  /** Garde le point visé par la caméra au-dessus de la carte. */
  borner() {
    if (!this.boite) return;
    this.cible.x = Math.min(this.boite.max.x, Math.max(this.boite.min.x, this.cible.x));
    this.cible.z = Math.min(this.boite.max.z, Math.max(this.boite.min.z, this.cible.z));
  }

  /** Recule la caméra juste assez pour que toute la carte tienne à l'écran. */
  cadrer() {
    if (!this.boite) return;
    const T = this.T;
    const b = this.boite;
    const haut = b.max.y + this.R.figures.hauteur * 1.3;
    const coins = [];
    for (const x of [b.min.x, b.max.x]) for (const z of [b.min.z, b.max.z]) for (const y of [0, haut]) coins.push(new T.Vector3(x, y, z));
    const zoom = this.zoom;
    const cible = this.cible.clone();
    this.zoom = 1;
    this.cible.copy(this.centre);
    let pres = 4;
    let loin = 400;
    for (let i = 0; i < 22; i++) {
      this.recul = (pres + loin) / 2;
      this.placer();
      let dedans = true;
      let yMin = 1;
      let yMax = -1;
      for (const c of coins) {
        const v = this.v.copy(c).project(this.camera);
        if (Math.abs(v.x) > 0.97 || v.z > 1) dedans = false;
        yMin = Math.min(yMin, v.y);
        yMax = Math.max(yMax, v.y);
      }
      if (yMax - yMin > 1.9) dedans = false;
      if (dedans) loin = this.recul;
      else pres = this.recul;
    }
    this.recul = loin;
    this.placer();
    // Recentre la carte dans la hauteur de l'écran.
    let yMin = 1;
    let yMax = -1;
    for (const c of coins) {
      const v = this.v.copy(c).project(this.camera);
      yMin = Math.min(yMin, v.y);
      yMax = Math.max(yMax, v.y);
    }
    const decalage = ((yMin + yMax) / 2) * Math.tan((this.camera.fov * Math.PI) / 360) * this.recul;
    this.centre.z -= decalage / Math.sin(this.plongee);
    this.cible.copy(zoom === 1 ? this.centre : cible);
    this.zoom = zoom;
    this.placer();
  }

  /** Molette : approche ou éloigne la caméra, vers le point visé (x, y en pixels CSS). */
  zoomer(facteur, x, y) {
    const avant = this.zoom;
    this.zoom = Math.min(5, Math.max(1, this.zoom * facteur));
    if (this.zoom === 1) this.cible.copy(this.centre);
    else if (this.zoom > avant) {
      const p = this.pointAuSol(x, y);
      if (p) this.cible.lerp(p, 1 - avant / this.zoom);
    } else this.cible.lerp(this.centre, 1 - (this.zoom - 1) / Math.max(0.001, avant - 1));
    this.borner();
    this.placer();
  }

  /** Fait tourner la caméra autour du point visé (radians). */
  tourner(angle) {
    this.lacet += angle;
    this.placer();
  }

  /** Fait glisser la caméra : dx, dy en pixels CSS (le sol suit la souris). */
  glisser(dx, dy) {
    const u = this.unite();
    const droite = { x: Math.cos(this.lacet), z: -Math.sin(this.lacet) };
    const fond = { x: -Math.sin(this.lacet), z: -Math.cos(this.lacet) };
    const avance = dy / (u * Math.sin(this.plongee));
    this.cible.x += (-dx / u) * droite.x + avance * fond.x;
    this.cible.z += (-dx / u) * droite.z + avance * fond.z;
    this.borner();
    this.placer();
  }

  /** Remet la caméra à sa place de départ, près du groupe. */
  recentrer() {
    this.lacet = 0;
    this.zoom = this.zoomDepart ?? 1;
    if (this.foyer) this.cible.set(this.foyer.x, 0, this.foyer.z);
    this.borner();
    this.placer();
  }

  /** Si l'action sort du cadre, la caméra la rejoint doucement. */
  suivreAction(x, z) {
    const v = this.v.set(x, 0, z).project(this.camera);
    if (Math.abs(v.x) < 0.72 && v.y < 0.6 && v.y > -0.7) return;
    this.cible.lerp(this.v.set(x, 0, z), 0.07);
    this.borner();
    this.placer();
  }

  viser(x, y) {
    this.rayon.setFromCamera(new this.T.Vector2((x / this.largeur) * 2 - 1, 1 - (y / this.hauteur) * 2), this.camera);
    return this.rayon.ray;
  }

  pointAuSol(x, y) {
    const r = this.viser(x, y);
    if (r.direction.y >= -1e-4) return null;
    const t = -r.origin.y / r.direction.y;
    return r.origin.clone().addScaledVector(r.direction, t);
  }

  /** La case sous un point de l'écran (pixels CSS), ou null. */
  caseSous(x, y) {
    if (!this.prise) return null;
    this.viser(x, y);
    const touche = this.rayon.intersectObject(this.prise, false)[0];
    if (!touche) return null;
    const c = this.cases[touche.instanceId];
    return { q: c.q, r: c.r };
  }

  indice(q, r) {
    return r * this.carte.largeur + q + (r - (r & 1)) / 2;
  }

  /** La place d'une case dans la scène : son centre, sur le sol où l'on marche. */
  monde3d(q, r) {
    const p = centre(q, r, 1);
    const dedans = this.carte && dansLaCarte(this.carte, q, r);
    return { x: p.x, y: dedans ? this.sommets[this.indice(q, r)] : 0, z: p.y };
  }

  /** Un point de la scène, en pixels CSS du canvas. */
  projeter(x, y, z) {
    const v = this.v.set(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.largeur, y: ((1 - v.y) / 2) * this.hauteur };
  }

  projeterCase(q, r) {
    const p = this.monde3d(q, r);
    return this.projeter(p.x, p.y, p.z);
  }

  /** Nombre de pixels d'un rayon de case, au milieu de l'écran. */
  unite() {
    const a = this.projeter(this.cible.x, 0, this.cible.z);
    const b = this.projeter(this.cible.x + Math.cos(this.lacet), 0, this.cible.z - Math.sin(this.lacet));
    return Math.max(4, Math.hypot(b.x - a.x, b.y - a.y));
  }

  /** Écrasement d'un cercle posé au sol, vu de la caméra. */
  get k() {
    return Math.sin(this.plongee);
  }

  // ---------- Marques au sol ----------

  materiauMarque(texte, alpha = 1) {
    const cle = `${texte}|${alpha.toFixed(2)}`;
    let m = this.materiauxMarque.get(cle);
    if (!m) {
      const { couleur, opacite } = lireCouleur(texte);
      // Sur un sol sombre, une teinte se voit vite : les aplats sont allégés.
      m = new this.T.MeshBasicMaterial({ color: couleur, transparent: true, opacity: opacite * alpha * (opacite < 1 ? this.R.marques : 1), depthWrite: false, fog: false });
      this.materiauxMarque.set(cle, m);
    }
    return m;
  }

  /** Cases marquées : [{ q, r, remplissage, trait, niveau, alpha }]. */
  marquer(liste) {
    const T = this.T;
    let n = 0;
    const prendre = (forme, materiau, p, niveau, echelle) => {
      let m = this.marques[n];
      if (!m) {
        m = new T.Mesh(forme, materiau);
        this.marques[n] = m;
        this.scene.add(m);
      }
      m.geometry = forme;
      m.material = materiau;
      m.visible = true;
      m.scale.set(echelle, 1, echelle);
      m.position.set(p.x, p.y + 0.03 + niveau + n * 0.0015, p.z);
      m.renderOrder = 2 + n;
      n++;
    };
    for (const a of liste) {
      if (!this.carte || !dansLaCarte(this.carte, a.q, a.r)) continue;
      const p = centre(a.q, a.r, 1);
      const place = { x: p.x, y: this.hauts[this.indice(a.q, a.r)], z: p.y };
      if (a.remplissage) prendre(this.formes.hexa, this.materiauMarque(a.remplissage, a.alpha), place, a.niveau ?? 0, a.echelle ?? 1);
      if (a.trait) prendre(this.formes.contour, this.materiauMarque(a.trait, a.alpha), place, a.niveau ?? 0, a.echelle ?? 1);
    }
    for (let i = n; i < this.marques.length; i++) this.marques[i].visible = false;
  }

  // ---------- Ce que la partie pose ----------

  /** Palissades et barricades des capacités, caisses et coffres de la mission, tas de matériaux. */
  poser(terrain, objets, tas) {
    const signature = JSON.stringify([terrain.murs ?? [], terrain.murets ?? [], (objets ?? []).map((k) => [k.genre, k.q, k.r, k.etat]), (tas ?? []).map((k) => k.etat)]);
    if (signature === this.signaturePose) return;
    this.signaturePose = signature;
    this.liberer(this.pose);
    const T = this.T;
    const G = this.geometries();
    const M = this.materiaux();
    const groupe = new T.Group();
    const pieux = this.lot(G.pieu, M.decor, { encre: this.materiauEncreDecor });
    const pointes = this.lot(G.pointe, M.decor, { cerne: 0 });
    const boites = this.lot(G.boite, M.uni);
    for (const m of terrain.murs ?? []) {
      for (const c of m.cases) {
        const p = this.monde3d(c.q, c.r);
        this.planterPieux(pieux, pointes, p.x, p.y, p.z, tirage(hacher(c.q, c.r, 9)), this.R.volumes.palissade);
      }
    }
    for (const m of terrain.murets ?? []) {
      const p = this.monde3d(m.q, m.r);
      boites.ajouter(this.matrice(p.x, p.y, p.z, 1.5, 0.3, 0.12, 0.2, 0, 0.06), '#8a6a3c');
      boites.ajouter(this.matrice(p.x, p.y + 0.3, p.z + 0.05, 1.4, 0.22, 0.1, -0.15, 0, -0.05), '#7a5c32');
    }
    for (const k of objets ?? []) {
      if (k.etat === 'rentre' || k.etat === 'pille') continue;
      const p = this.monde3d(k.q, k.r);
      const porte = k.etat === 'porte';
      const t = porte ? 0.34 : 0.5;
      const y = p.y + (porte ? this.R.figures.hauteur * 1.12 : 0);
      const dx = porte ? 0 : 0.28;
      if (k.genre === 'coffre') {
        boites.ajouter(this.matrice(p.x + dx, y, p.z + 0.2, t * 1.3, t * 0.75, t * 0.85, 0.3), '#5a3d24');
        boites.ajouter(this.matrice(p.x + dx, y + t * 0.75, p.z + 0.2, t * 1.36, t * 0.2, t * 0.9, 0.3), this.A.palette.or);
      } else {
        boites.ajouter(this.matrice(p.x + dx, y, p.z + 0.2, t, t, t, 0.4), '#8a6a3c');
        boites.ajouter(this.matrice(p.x + dx, y + t, p.z + 0.2, t * 1.06, t * 0.1, t * 1.06, 0.4), '#6a4e2a');
      }
    }
    // Un tas : des rondins croisés, des blocs taillés ou des barres de fer.
    for (const k of tas ?? []) {
      if (k.etat !== 'au-sol') continue;
      const p = this.monde3d(k.q, k.r);
      const barre = (dx, dy, dz, l, h, w, lacet, couleur) => boites.ajouter(this.matrice(p.x + dx, p.y + dy, p.z + dz, l, h, w, lacet), couleur);
      if (k.ressource === 'B') {
        for (const [i, dz] of [-0.26, 0, 0.26].entries()) barre(0, 0, dz, 1.05, 0.2, 0.2, 0.12, i % 2 ? '#8a6238' : '#75512c');
        for (const [i, dz] of [-0.13, 0.13].entries()) barre(0.02, 0.2, dz, 1, 0.2, 0.2, 0.12, i ? '#7d582f' : '#94703f');
        barre(0.02, 0.4, 0, 0.95, 0.18, 0.18, 0.12, '#8a6238');
      } else if (k.ressource === 'P') {
        for (const [dx, dz, lacet, c] of [[-0.28, -0.14, 0.1, '#8d8a80'], [0.24, -0.1, -0.2, '#7c7a72'], [0, 0.28, 0.3, '#99958a']]) barre(dx, 0, dz, 0.5, 0.3, 0.36, lacet, c);
        barre(-0.02, 0.3, -0.02, 0.5, 0.28, 0.36, 0.5, '#a19d92');
      } else {
        for (const [i, dz] of [-0.2, -0.07, 0.07, 0.2].entries()) barre(0, 0, dz, 0.95, 0.1, 0.09, 0.25, i % 2 ? '#6d7683' : '#59616d');
        for (const dx of [-0.14, 0.14]) barre(dx, 0.1, 0, 0.1, 0.1, 0.85, 0.25, '#7b8594');
      }
    }
    for (const l of [pieux, pointes, boites]) l.construire(groupe);
    this.scene.add(groupe);
    this.pose = groupe;
  }

  // ---------- Personnages ----------

  /** La texture d'un personnage : peinte une fois par skin, variation, équipement, sens et posture. */
  textureDe(u, sens, couche, pose = 'repos') {
    const cle = `${cleDeFigure(this.skins, u)}|${sens}|${couche ? 1 : 0}|${pose}`;
    let t = this.textures.get(cle);
    if (t) return t;
    const T = this.T;
    const E = 3;
    const c = document.createElement('canvas');
    c.width = TOILE.largeur * E;
    c.height = TOILE.hauteur * E;
    peindreFigure(c.getContext('2d'), this.skins, u, { echelle: E, sens, couche, pose });
    t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    this.textures.set(cle, t);
    return t;
  }

  creerFigure(id) {
    const T = this.T;
    const groupe = new T.Group();
    const socle = new T.Mesh(this.formes.socle, this.pochoir(new T.MeshBasicMaterial({ color: '#888888' }), 0));
    const bord = new T.Mesh(this.formes.socle, this.pochoir(new T.MeshBasicMaterial({ color: this.encre }), 0));
    bord.scale.set(1.12, 0.6, 1.12);
    const pivot = new T.Group();
    pivot.rotation.order = 'YXZ';
    const plan = new T.Mesh(this.formes.plan, this.pochoir(new T.MeshBasicMaterial({ alphaTest: 0.45, side: T.DoubleSide, transparent: false }), 0));
    // La silhouette : le même dessin, teinté, tracé seulement là où un décor le cache.
    const cache = new T.Mesh(this.formes.plan, new T.MeshBasicMaterial({
      alphaTest: 0.45, side: T.DoubleSide, transparent: true, opacity: this.R.cache.opacite, depthFunc: T.GreaterDepth, depthWrite: false, fog: false,
      stencilWrite: true, stencilRef: 1, stencilFunc: T.EqualStencilFunc,
    }));
    cache.renderOrder = 300;
    pivot.add(plan, cache);
    const anneaux = [0, 1, 2].map((i) => {
      const a = new T.Mesh(this.formes.anneau, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false }));
      a.position.y = 0.09 + i * 0.004;
      a.renderOrder = 400 + i;
      return a;
    });
    groupe.add(bord, socle, pivot, ...anneaux);
    this.scene.add(groupe);
    const f = { groupe, socle, bord, pivot, plan, cache, anneaux, sens: 0, phase: (hacherTexte(String(id)) % 1000) / 1000, x: null };
    this.figures.set(id, f);
    return f;
  }

  /**
   * Met les personnages à jour. liste : [{ u, x, y, z, couleur, echelle, fait, anneaux: [{ couleur, rayon }],
   * choc (0 à 1 pendant un coup reçu, sinon null), elan ({ x, z } vers la cible, sinon null), marche (bool) }].
   */
  figurer(liste, maintenant) {
    const R = this.R;
    const t = maintenant / 1000;
    const droite = { x: Math.cos(this.lacet), z: -Math.sin(this.lacet) };
    const milieu = { joueurs: { x: 0, z: 0, n: 0 }, ennemis: { x: 0, z: 0, n: 0 } };
    for (const f of liste) {
      const m = milieu[f.u.camp] ?? milieu.ennemis;
      m.x += f.x;
      m.z += f.z;
      m.n++;
    }
    const vus = new Set();
    for (const d of liste) {
      const { u } = d;
      vus.add(u.id);
      const f = this.figures.get(u.id) ?? this.creerFigure(u.id);
      const skin = skinDe(this.skins, u);
      const allure = { ...this.skins.defauts.allure, ...(skin.allure ?? {}) };
      const couche = u.etat === 'a-terre' || u.etat === 'sonne';

      // Il regarde où il va ; à l'arrêt, il fait face à l'autre camp.
      let sens = f.sens || 1;
      const avance = f.x === null ? 0 : (d.x - f.x) * droite.x + (d.z - f.z) * droite.z;
      const autre = milieu[u.camp === 'joueurs' ? 'ennemis' : 'joueurs'];
      if (Math.abs(avance) > 0.004) sens = avance > 0 ? 1 : -1;
      else if (d.elan) sens = (d.elan.x - d.x) * droite.x + (d.elan.z - d.z) * droite.z >= 0 ? 1 : -1;
      else if (!d.marche && autre.n) {
        const vers = (autre.x / autre.n - d.x) * droite.x + (autre.z / autre.n - d.z) * droite.z;
        if (Math.abs(vers) > 0.6 || !f.sens) sens = vers >= 0 ? 1 : -1;
      }
      f.sens = sens;
      f.x = d.x;
      f.z = d.z;

      // La pose : il frappe au milieu de son élan, il plie sous le coup qu'il reçoit.
      const tombe = d.tombe ?? null;
      const pose = d.elan && d.elan.k > 0.2 && d.elan.k < 0.9 ? 'attaque' : d.choc !== null && d.choc !== undefined && d.choc < 0.75 ? 'blesse' : 'repos';
      const texture = this.textureDe(u, sens, couche || (tombe !== null && tombe > 0.35), couche || tombe !== null ? 'repos' : pose);
      for (const m of [f.plan.material, f.cache.material]) {
        if (m.map === texture) continue;
        m.map = texture;
        m.needsUpdate = true;
      }
      f.cache.material.color.set(eclaircir(d.couleur, 0.25));
      const echelle = (R.figures.hauteur * d.echelle) / TOILE.unite;
      const souffle = couche ? 0 : Math.sin((t * allure.rythme + f.phase) * TAU);
      f.plan.scale.set(echelle, echelle * (1 + allure.souffle * souffle), echelle);
      f.plan.rotation.z = couche ? 0 : Math.sin((t * allure.rythme * 0.5 + f.phase) * TAU) * allure.balance * 2.2;

      // Un coup reçu : la figure tremble et rougit ; un coup porté : elle s'élance vers sa cible.
      let dx = 0;
      let dz = 0;
      let dy = d.marche ? Math.abs(Math.sin(t * 13 + f.phase * 6)) * 0.1 : 0;
      const clair = d.fait ? R.figures.fait : 1;
      if (d.choc !== null && d.choc !== undefined) {
        const force = 1 - d.choc;
        dx += Math.sin(d.choc * 46) * 0.1 * force * droite.x;
        dz += Math.sin(d.choc * 46) * 0.1 * force * droite.z;
        f.plan.material.color.setRGB(1, 1 - 0.65 * force, 1 - 0.7 * force);
      } else {
        f.plan.material.color.setScalar(clair);
      }
      if (d.elan) {
        const l = Math.hypot(d.elan.x - d.x, d.elan.z - d.z) || 1;
        const pas = Math.sin(d.elan.k * Math.PI) * 0.45;
        dx += ((d.elan.x - d.x) / l) * pas;
        dz += ((d.elan.z - d.z) / l) * pas;
        dy += Math.sin(d.elan.k * Math.PI) * 0.08;
      }
      // Un leurre est translucide ; celui qui tombe s'efface.
      const transparent = !!u.leurre || tombe !== null;
      if (f.plan.material.transparent !== transparent) {
        f.plan.material.transparent = transparent;
        f.plan.material.needsUpdate = true;
      }
      f.plan.material.opacity = tombe !== null ? Math.max(0, 1 - Math.max(0, tombe - 0.45) / 0.55) : u.leurre ? 0.6 : 1;
      f.cache.visible = tombe === null;
      f.cache.scale.copy(f.plan.scale);
      f.cache.rotation.z = f.plan.rotation.z;
      if (tombe !== null) dy -= tombe * 0.05;

      f.groupe.position.set(d.x, d.y, d.z);
      f.pivot.position.set(dx, 0.07 + dy, dz);
      f.pivot.rotation.set(-(R.redressement * Math.PI) / 180, this.lacet, 0);
      const rs = R.socle * (skin.genre === 'monstre' ? R.socleMonstre : Math.min(1.12, d.echelle) * (skin.genre === 'bete' ? 1.15 : 1));
      f.socle.scale.set(rs / 0.5, 1, rs / 0.5);
      f.bord.scale.set((rs / 0.5) * 1.12, 0.6, (rs / 0.5) * 1.12);
      f.socle.material.color.set(d.fait ? melanger(d.couleur, this.encre, 0.5) : d.couleur);
      f.anneaux.forEach((a, i) => {
        const marque = d.anneaux[i];
        a.visible = !!marque;
        if (!marque) return;
        a.material.color.set(marque.couleur);
        a.material.opacity = marque.pulse ? 0.65 + 0.35 * Math.sin(t * 5) : 1;
        const s = (marque.rayon ?? 0.86) / 0.74;
        a.scale.set(s, 1, s);
      });
    }
    for (const [id, f] of this.figures) {
      if (vus.has(id)) continue;
      this.scene.remove(f.groupe);
      for (const m of [f.socle, f.bord, f.plan, f.cache, ...f.anneaux]) m.material.dispose();
      this.figures.delete(id);
    }
    // La torche suit le groupe et vacille.
    const g = milieu.joueurs;
    if (g.n) {
      this.foyer = { x: g.x / g.n, z: g.z / g.n };
      this.torche.position.lerp(this.v.set(this.foyer.x, R.torche.hauteur, this.foyer.z), 0.08);
      if (this.aCentrer) {
        this.aCentrer = false;
        this.cible.set(this.foyer.x, 0, this.foyer.z);
        this.torche.position.set(this.foyer.x, R.torche.hauteur, this.foyer.z);
        this.borner();
        this.placer();
      }
    }
    this.torche.intensity = R.torche.force * (0.88 + 0.08 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 23.7));
  }

  // ---------- Temps qu'il fait, éclats, mise en scène ----------

  /** Un nuage de points ronds et doux (flocons, feuilles, lucioles, éclats). */
  pointsDe(n, { couleur = '#ffffff', taille, opacite = 1, additif = false, teintes = false }) {
    const T = this.T;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 3).fill(-999), 3));
    if (teintes) g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const m = new T.PointsMaterial({
      map: this.materiaux().halo, color: couleur, size: taille, sizeAttenuation: true, transparent: true, opacity: opacite,
      depthWrite: false, fog: false, vertexColors: teintes, blending: additif ? T.AdditiveBlending : T.NormalBlending,
    });
    const points = new T.Points(g, m);
    points.frustumCulled = false;
    points.renderOrder = 500;
    return points;
  }

  /** Ce qui tombe ou flotte selon la saison ou la météo : neige, feuilles, pollen, lucioles, pluie. */
  preparerParticules(genre) {
    const T = this.T;
    const P = this.R.particules;
    for (const cle of ['grains', 'gouttes', 'poussieres', 'eclats']) {
      const o = this[cle];
      if (!o) continue;
      this.scene.remove(o);
      o.geometry.dispose();
      o.material.dispose();
      this[cle] = null;
    }
    this.genreGrains = genre;
    const semer = (n) => Array.from({ length: n }, () => ({ x: Math.random() * 2 - 1, y: Math.random(), z: Math.random() * 2 - 1, p: Math.random() * TAU, v: 0.6 + Math.random() * 0.8 }));
    const REGLAGES = {
      neige: { couleur: '#f2f6fa', taille: 0.17, opacite: 0.9, part: 1 },
      feuilles: { couleur: '#c06a24', taille: 0.22, opacite: 0.95, part: 0.45 },
      pollen: { couleur: '#efe6a8', taille: 0.09, opacite: 0.6, part: 0.3 },
      lucioles: { couleur: '#d6f06a', taille: 0.22, opacite: 0.95, additif: true, part: 0.16 },
    };
    if (genre === 'pluie') {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(P.nombre * 6).fill(-999), 3));
      this.gouttes = new T.LineSegments(g, new T.LineBasicMaterial({ color: '#a9bfd4', transparent: true, opacity: 0.42, depthWrite: false, fog: false }));
      this.gouttes.frustumCulled = false;
      this.gouttes.renderOrder = 500;
      this.semis = semer(P.nombre);
      this.scene.add(this.gouttes);
    } else if (REGLAGES[genre]) {
      const n = Math.max(8, Math.round(P.nombre * REGLAGES[genre].part));
      this.grains = this.pointsDe(n, REGLAGES[genre]);
      this.semis = semer(n);
      this.scene.add(this.grains);
    }
    // Des poussières dans la lumière de la torche, autour du groupe.
    this.poussieres = this.pointsDe(P.poussieres, { couleur: '#ffcf8a', taille: 0.07, opacite: 0.55, additif: true });
    this.semisPoussieres = semer(P.poussieres);
    this.scene.add(this.poussieres);
    // Les éclats des coups : une réserve de points qui vivent une demi-seconde.
    this.eclats = this.pointsDe(220, { taille: 0.16, teintes: true });
    this.vifs = [];
    this.scene.add(this.eclats);
  }

  /** Un éclat à l'endroit d'un coup. genre : sang, etincelles, poussiere, magie, feu. */
  eclat(x, y, z, genre = 'poussiere', nombre = this.R.miseEnScene.eclats) {
    if (!this.eclats) return;
    const GENRES = {
      sang: { teintes: ['#b0241c', '#7a1410', '#c8362a'], vitesse: 3.2, poids: 9, duree: 0.55 },
      etincelles: { teintes: ['#fff0b0', '#ffb040', '#ffffff'], vitesse: 4.2, poids: 7, duree: 0.4 },
      poussiere: { teintes: ['#b8a88a', '#8f8068'], vitesse: 1.1, poids: 0.6, duree: 0.7 },
      magie: { teintes: ['#c8a8ff', '#8a5cf0', '#ffffff'], vitesse: 2.2, poids: -1.5, duree: 0.8 },
      feu: { teintes: ['#ff8a30', '#ffd070', '#5a5046'], vitesse: 4.5, poids: 2, duree: 0.8 },
    };
    const g = GENRES[genre] ?? GENRES.poussiere;
    const teinte = new this.T.Color();
    for (let i = 0; i < nombre && this.vifs.length < 220; i++) {
      const a = Math.random() * TAU;
      const e = Math.random() * 1.2;
      const v = g.vitesse * (0.4 + Math.random() * 0.6);
      teinte.set(g.teintes[i % g.teintes.length]);
      this.vifs.push({
        x, y, z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v + 0.6, vz: Math.sin(a) * Math.cos(e) * v,
        poids: g.poids, age: 0, duree: g.duree * (0.6 + Math.random() * 0.4), r: teinte.r, v: teinte.g, b: teinte.b,
      });
    }
  }

  /** Secoue la caméra (force en cases), le temps d'un coup. */
  secouer(force = this.R.miseEnScene.secousse) {
    if (this.calme || !force) return;
    this.secousse = { debut: performance.now(), duree: 300, force };
  }

  /** Un bref gros plan : la caméra s'approche un instant du point (x, z). */
  grosPlan(x, z, force = this.R.miseEnScene.grosPlan) {
    if (this.calme || !force) return;
    this.pulse = { debut: performance.now(), duree: this.R.miseEnScene.duree, force };
  }

  /** La caméra rejoint ce point s'il est hors du cadre (un personnage qu'on vient de choisir). */
  montrer(x, z) {
    this.aMontrer = { x, z, fin: performance.now() + 900 };
  }

  /** Les flèches en vol : [{ de: {x, y, z}, vers: {x, y, z}, k }], k de 0 à 1. */
  tirs(liste) {
    const T = this.T;
    liste.forEach((tir, i) => {
      let f = this.fleches[i];
      if (!f) {
        const long = this.R.miseEnScene.fleche;
        f = new T.Group();
        const fut = new T.Mesh(new T.BoxGeometry(0.035, 0.035, long), new T.MeshBasicMaterial({ color: '#e8dcc0', fog: false }));
        const cerne = new T.Mesh(new T.BoxGeometry(0.075, 0.075, long + 0.04), new T.MeshBasicMaterial({ color: this.encre, side: T.BackSide, fog: false }));
        const empenne = new T.Mesh(new T.BoxGeometry(0.11, 0.02, 0.16), new T.MeshBasicMaterial({ color: this.A.palette.sang, fog: false }));
        empenne.position.z = -long / 2 + 0.06;
        f.add(fut, cerne, empenne);
        this.scene.add(f);
        this.fleches[i] = f;
      }
      const au = (k) => {
        const d = Math.hypot(tir.vers.x - tir.de.x, tir.vers.z - tir.de.z);
        const cloche = Math.sin(Math.min(1, Math.max(0, k)) * Math.PI) * (0.2 + d * 0.045);
        return new T.Vector3(tir.de.x + (tir.vers.x - tir.de.x) * k, tir.de.y + (tir.vers.y - tir.de.y) * k + cloche, tir.de.z + (tir.vers.z - tir.de.z) * k);
      };
      f.visible = tir.k >= 0 && tir.k <= 1;
      f.position.copy(au(tir.k));
      f.lookAt(au(tir.k + 0.03));
    });
    for (let i = liste.length; i < this.fleches.length; i++) this.fleches[i].visible = false;
  }

  /** Fait vivre la scène : eau, lanternes, fumée, flocons, éclats, secousse de la caméra. */
  animer(maintenant) {
    const dt = Math.min(0.05, Math.max(0, (maintenant - this.temps) / 1000));
    this.temps = maintenant;
    const t = maintenant / 1000;
    if (this.onde) this.onde.rotation = Math.sin(t * 0.45) * 0.22;
    const D = this.R.decors;
    this.lueurs.forEach((halo, i) => halo.scale.setScalar(D.lanterne.halo * (0.9 + 0.07 * Math.sin(t * 7.3 + i * 1.7) + 0.04 * Math.sin(t * 19 + i))));
    this.fumees.forEach((f, i) => {
      f.volutes.forEach((volute, k) => {
        const ph = (t * 0.15 + k / 4 + i * 0.37) % 1;
        volute.position.set(f.x + ph * 0.7 + Math.sin(ph * 4 + i) * 0.16, f.y + ph * 2.3, f.z);
        volute.scale.setScalar(0.45 + ph * 1.5);
        volute.material.opacity = Math.sin(ph * Math.PI) * 0.42;
      });
    });

    // Ce qui tombe du ciel reste autour du point que regarde la caméra.
    const c = this.cible;
    const L = 17;
    const H = 9;
    const autour = (valeur, milieu) => milieu + ((((valeur - milieu + L) % (2 * L)) + 2 * L) % (2 * L)) - L;
    if (this.grains) {
      const pos = this.grains.geometry.attributes.position;
      const genre = this.genreGrains;
      this.semis.forEach((g, i) => {
        let x = g.x * L;
        let y;
        let z = g.z * L;
        if (genre === 'neige') {
          y = H * (1 - ((t * 0.11 * g.v + g.y) % 1));
          x += Math.sin(t * 0.8 + g.p) * 0.5 + t * 0.3;
        } else if (genre === 'feuilles') {
          y = H * 0.7 * (1 - ((t * 0.09 * g.v + g.y) % 1));
          x += Math.sin(t * 1.1 + g.p) * 1.1 + t * 0.9;
          z += Math.cos(t * 0.7 + g.p) * 0.6;
        } else if (genre === 'pollen') {
          y = 0.3 + g.y * 3 + Math.sin(t * 0.3 + g.p) * 0.4;
          x += t * 0.25 + Math.sin(t * 0.2 + g.p);
        } else {
          y = 0.5 + g.y * 2 + Math.sin(t * 0.9 + g.p) * 0.3;
          x += Math.sin(t * 0.37 + g.p) * 1.4;
          z += Math.cos(t * 0.29 + g.p * 2) * 1.4;
        }
        pos.setXYZ(i, autour(x, c.x), y, autour(z, c.z));
      });
      pos.needsUpdate = true;
      if (genre === 'lucioles') this.grains.material.opacity = 0.6 + 0.35 * Math.sin(t * 2.3);
    }
    if (this.gouttes) {
      const pos = this.gouttes.geometry.attributes.position;
      this.semis.forEach((g, i) => {
        const y = H * (1 - ((t * 1.5 * g.v + g.y) % 1));
        const x = autour(g.x * L, c.x);
        const z = autour(g.z * L, c.z);
        pos.setXYZ(i * 2, x, y, z);
        pos.setXYZ(i * 2 + 1, x - 0.1, y - 0.75, z);
      });
      pos.needsUpdate = true;
    }
    if (this.poussieres && this.foyer) {
      const pos = this.poussieres.geometry.attributes.position;
      this.semisPoussieres.forEach((g, i) => {
        const ph = (t * 0.05 * g.v + g.y) % 1;
        pos.setXYZ(i, this.foyer.x + g.x * 3 + Math.sin(t * 0.5 + g.p) * 0.3, 0.3 + ph * 2.4, this.foyer.z + g.z * 3);
      });
      pos.needsUpdate = true;
    }
    if (this.eclats) {
      const pos = this.eclats.geometry.attributes.position;
      const col = this.eclats.geometry.attributes.color;
      this.vifs = this.vifs.filter((e) => (e.age += dt) < e.duree);
      for (let i = 0; i < 220; i++) {
        const e = this.vifs[i];
        if (!e) {
          pos.setXYZ(i, 0, -999, 0);
          continue;
        }
        e.vy -= e.poids * dt;
        e.x += e.vx * dt;
        e.y = Math.max(0.02, e.y + e.vy * dt);
        e.z += e.vz * dt;
        const reste = 1 - e.age / e.duree;
        pos.setXYZ(i, e.x, e.y, e.z);
        col.setXYZ(i, e.r * reste, e.v * reste, e.b * reste);
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
    }

    // La caméra : secousse et gros plan d'un coup, puis retour au calme.
    let bouge = false;
    if (this.secousse) {
      const k = (maintenant - this.secousse.debut) / this.secousse.duree;
      if (k >= 1) {
        this.secousse = null;
        this.tremble.set(0, 0, 0);
      } else {
        const force = this.secousse.force * (1 - k);
        this.tremble.set(Math.sin(maintenant * 0.09) * force, Math.cos(maintenant * 0.13) * force * 0.6, Math.sin(maintenant * 0.07) * force * 0.5);
      }
      bouge = true;
    }
    if (this.pulse) {
      const k = (maintenant - this.pulse.debut) / this.pulse.duree;
      this.grossi = k >= 1 ? 1 : 1 + this.pulse.force * Math.sin(k * Math.PI);
      if (k >= 1) this.pulse = null;
      bouge = true;
    }
    if (bouge) this.placer();
    if (this.aMontrer) {
      if (maintenant > this.aMontrer.fin) this.aMontrer = null;
      else this.suivreAction(this.aMontrer.x, this.aMontrer.z);
    }
  }

  rendre(maintenant = performance.now()) {
    this.animer(maintenant);
    this.rendu.render(this.scene, this.camera);
  }
}
