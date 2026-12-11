// Scène three.js du combat (direction artistique, étape 12) : le terrain en volume (cases
// hexagonales, étages, murs de pierre, maisons à colombages, palissades, rochers, arbres), les
// personnages dessinés (src/render/figures.js) debout dans la scène comme des figurines de
// papier, une lumière de lune, une torche qui suit le groupe et un fond de silhouettes dans la
// brume. Encre autour des volumes, ombres franches en trois tons. La scène ne connaît aucune
// règle : le plateau lui dit quoi montrer. Réglages : bloc « trois » de data/apparence.json.

import { toutesLesCases, centre, dansLaCarte, DIRECTIONS } from '../core/hex.js';
import { typeCase, hauteurCase } from '../core/carte.js';
import { eclaircir, melanger } from './couleurs.js';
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
    this.rendu = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: capture });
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
  lot(geometrie, materiau, { cerne = this.R.trait, ombre = true } = {}) {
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
        const coque = new T.InstancedMesh(geometrie, this.materiauEncre, objets.length);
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
    const signature = `${carte.largeur}x${carte.hauteur}|${carte.types.join(',')}|${carte.h.join(',')}|${Object.keys(carte.acces ?? {}).join(';')}`;
    if (signature === this.signatureCarte) return false;
    this.signatureCarte = signature;
    this.carte = carte;
    this.construire(carte);
    return true;
  }

  liberer(groupe) {
    if (!groupe) return;
    this.scene.remove(groupe);
    groupe.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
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
    const uni = this.toon();
    this.materiauEncre = new this.T.MeshBasicMaterial({ color: this.encre, side: this.T.BackSide });
    this.mat = {
      uni,
      sol: [this.toon({ map: flanc }), uni, uni],
      pierre: [this.toon({ map: pierre }), uni, uni],
      colombage: [this.toon({ map: colombage }), uni, uni],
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
    const cases = toutesLesCases(carte);
    const pierre = A.palette.pierre;
    const nuance = (couleur, q, r, sel = 1) => eclaircir(couleur, ((hacher(q, r, sel) % 1000) / 1000 - 0.5) * 2 * A.variantes.ecartDeLumiere);

    const sols = this.lot(G.prisme, M.sol, { cerne: 0 });
    const murs = this.lot(G.prisme, M.pierre);
    const maisons = this.lot(G.prisme, M.colombage);
    const toits = this.lot(G.toit, M.uni);
    const boites = this.lot(G.boite, M.uni);
    const pieux = this.lot(G.pieu, M.uni);
    const pointes = this.lot(G.pointe, M.uni, { cerne: 0 });
    const troncs = this.lot(G.tronc, M.uni);
    const sapins = this.lot(G.sapin, M.uni);
    const lames = this.lot(G.lame, M.uni, { cerne: 0, ombre: false });
    const roches = this.lot(G.roche, M.uni);
    const prises = [];
    const traits = [];
    this.sommets = [];
    this.hauts = [];
    let bois = 0;
    let ville = 0;
    const boite = new T.Box3();

    cases.forEach((c, i) => {
      const type = typeCase(carte, c.q, c.r);
      const h = hauteurCase(carte, c.q, c.r);
      const p = centre(c.q, c.r, 1);
      const x = p.x;
      const z = p.y;
      const v = hacher(c.q, c.r) % A.variantes.nombre;
      const al = tirage(hacher(c.q, c.r, 3));
      let haut = h * hm;
      if (type === 'eau') haut -= 0.1;
      if (type === 'eau-profonde') haut -= 0.2;
      const dessus = h > 0 && ['sol', 'chemin', 'rocher', 'muret', 'palissade'].includes(type) ? A.dessus.etage : A.dessus[type] ?? A.dessus.sol;
      sols.ajouter(this.matrice(x, haut, z, 1, haut + BASE, 1), nuance(dessus, c.q, c.r));
      this.sommets[i] = haut;
      let volume = 0;

      if (type === 'mur') {
        volume = V.mur * (0.92 + al() * 0.16);
        murs.ajouter(this.matrice(x, haut + volume, z, 0.995, volume, 0.995), nuance(pierre, c.q, c.r, 2));
        ville++;
      } else if (type === 'batiment') {
        volume = V.batiment;
        maisons.ajouter(this.matrice(x, haut + volume, z, 0.995, volume, 0.995), nuance('#e9e1d0', c.q, c.r, 2));
        toits.ajouter(this.matrice(x, haut + volume, z, 1, 0.8 + al() * 0.5, 1), nuance(v % 2 ? '#4a2a20' : '#3d2c2a', c.q, c.r, 4));
        volume += 0.6;
        ville++;
      } else if (type === 'palissade') {
        this.planterPieux(pieux, pointes, x, haut, z, al, V.palissade);
        volume = V.palissade;
      } else if (type === 'rocher') {
        roches.ajouter(this.matrice(x + (al() - 0.5) * 0.2, haut + 0.24, z + (al() - 0.5) * 0.2, 0.66, 0.5 + al() * 0.16, 0.56, al() * TAU, al() * 0.5), nuance('#6f685a', c.q, c.r, 2));
        roches.ajouter(this.matrice(x + 0.5, haut + 0.1, z + 0.32, 0.24, 0.2, 0.22, al() * TAU), nuance('#5f584c', c.q, c.r, 5));
        volume = V.rocher;
      } else if (type === 'muret') {
        boites.ajouter(this.matrice(x, haut, z, 1.62, V.muret, 0.42, [0, Math.PI / 3, -Math.PI / 3][v % 3]), nuance(pierre, c.q, c.r, 2));
        volume = V.muret;
      } else if (type === 'arbre') {
        bois++;
        const ax = x + (al() - 0.5) * 0.5;
        const az = z - 0.34;
        if (v === 3) {
          // Un arbre mort : un tronc nu, deux branches.
          troncs.ajouter(this.matrice(ax, haut, az, 1.2, 1.9, 1.2, 0, 0, (al() - 0.5) * 0.2), '#3a2e24');
          troncs.ajouter(this.matrice(ax, haut + 1.05, az, 0.6, 0.8, 0.6, 0, 0, 0.95), '#3a2e24');
          troncs.ajouter(this.matrice(ax, haut + 1.4, az, 0.5, 0.6, 0.5, 0, 0, -0.85), '#3a2e24');
        } else {
          const g = 0.85 + al() * 0.4;
          troncs.ajouter(this.matrice(ax, haut, az, 1, 1.05 * g, 1), '#3b2d21');
          sapins.ajouter(this.matrice(ax, haut + 0.75 * g, az, 0.6 * g, 1.05 * g, 0.6 * g, al() * TAU), nuance('#2c3823', c.q, c.r, 2));
          sapins.ajouter(this.matrice(ax, haut + 1.35 * g, az, 0.43 * g, 0.9 * g, 0.43 * g, al() * TAU), nuance('#35432a', c.q, c.r, 5));
        }
      } else if (type === 'roseaux') {
        bois++;
        for (let k = 0; k < 7; k++) {
          const a = al() * TAU;
          const d = 0.15 + al() * 0.5;
          lames.ajouter(this.matrice(x + Math.cos(a) * d, haut, z + Math.sin(a) * d, 1, 0.55 + al() * 0.5, 1, 0, (al() - 0.5) * 0.3, (al() - 0.5) * 0.3), nuance('#7c8046', k, c.q + c.r, 6));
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
      } else if (type === 'pont') {
        for (const dz of [-0.5, 0, 0.5]) boites.ajouter(this.matrice(x, haut, z + dz, 1.7, 0.03, 0.05), '#33261a');
      } else if (v === 2 && (type === 'sol' || type === 'chemin')) {
        // Un caillou ou une touffe d'herbe, de loin en loin.
        if (al() < 0.5) roches.ajouter(this.matrice(x + (al() - 0.5), haut + 0.03, z + (al() - 0.5) * 0.8, 0.1, 0.07, 0.09, al() * TAU), '#5a5348');
        else for (let k = 0; k < 3; k++) lames.ajouter(this.matrice(x + 0.3 + k * 0.07, haut, z + 0.2, 0.8, 0.22 + al() * 0.12, 0.8, 0, 0, (k - 1) * 0.3), '#4a5230');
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

    for (const l of [sols, murs, maisons, toits, boites, pieux, pointes, troncs, sapins, lames, roches]) l.construire(monde);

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
    const terre = new T.Mesh(new T.PlaneGeometry(600, 600), this.toon({ color: melanger(A.dessus.sol, this.encre, 0.18) }));
    terre.rotation.x = -Math.PI / 2;
    terre.position.set(milieu.x, -0.02, milieu.z);
    terre.receiveShadow = true;
    monde.add(terre);
    const ombres = new T.MeshBasicMaterial({ color: A.fond.silhouettes });
    const blocs = this.lot(G.boite, ombres, { cerne: 0, ombre: false });
    const pics = this.lot(bois > ville ? G.sapin : G.toit4, ombres, { cerne: 0, ombre: false });
    const al = tirage(carte.largeur * 131 + carte.hauteur);
    const poser = (x, z) => {
      const l = 2.2 + al() * 3;
      const h = 2.5 + al() * 5;
      if (bois > ville) {
        pics.ajouter(this.matrice(x, 0, z, l * 0.55, h * 1.3, l * 0.55, al() * TAU));
        return;
      }
      blocs.ajouter(this.matrice(x, 0, z, l, h, l * 0.8));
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
    blocs.construire(monde);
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
    const d = this.recul / this.zoom;
    const p = this.plongee;
    this.camera.position.set(
      this.cible.x + Math.sin(this.lacet) * Math.cos(p) * d,
      this.cible.y + Math.sin(p) * d,
      this.cible.z + Math.cos(this.lacet) * Math.cos(p) * d,
    );
    this.camera.lookAt(this.cible);
    this.camera.updateMatrixWorld(true);
    // La brume commence derrière la carte : elle ne voile que le fond.
    const fond = d + (this.portee ?? 20) * 0.5;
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

  /** Palissades et barricades des capacités, caisses et coffres de la mission. */
  poser(terrain, objets) {
    const signature = JSON.stringify([terrain.murs ?? [], terrain.murets ?? [], (objets ?? []).map((k) => [k.genre, k.q, k.r, k.etat])]);
    if (signature === this.signaturePose) return;
    this.signaturePose = signature;
    this.liberer(this.pose);
    const T = this.T;
    const G = this.geometries();
    const M = this.materiaux();
    const groupe = new T.Group();
    const pieux = this.lot(G.pieu, M.uni);
    const pointes = this.lot(G.pointe, M.uni, { cerne: 0 });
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
    for (const l of [pieux, pointes, boites]) l.construire(groupe);
    this.scene.add(groupe);
    this.pose = groupe;
  }

  // ---------- Personnages ----------

  /** La texture d'un personnage : peinte une fois par skin, variation, équipement, sens et posture. */
  textureDe(u, sens, couche) {
    const cle = `${cleDeFigure(this.skins, u)}|${sens}|${couche ? 1 : 0}`;
    let t = this.textures.get(cle);
    if (t) return t;
    const T = this.T;
    const E = 3;
    const c = document.createElement('canvas');
    c.width = TOILE.largeur * E;
    c.height = TOILE.hauteur * E;
    peindreFigure(c.getContext('2d'), this.skins, u, { echelle: E, sens, couche });
    t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    this.textures.set(cle, t);
    return t;
  }

  creerFigure(id) {
    const T = this.T;
    const groupe = new T.Group();
    const socle = new T.Mesh(this.formes.socle, new T.MeshBasicMaterial({ color: '#888888' }));
    const bord = new T.Mesh(this.formes.socle, new T.MeshBasicMaterial({ color: this.encre }));
    bord.scale.set(1.12, 0.6, 1.12);
    const pivot = new T.Group();
    pivot.rotation.order = 'YXZ';
    const plan = new T.Mesh(this.formes.plan, new T.MeshBasicMaterial({ alphaTest: 0.45, side: T.DoubleSide, transparent: false }));
    pivot.add(plan);
    const anneaux = [0, 1, 2].map((i) => {
      const a = new T.Mesh(this.formes.anneau, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false }));
      a.position.y = 0.09 + i * 0.004;
      a.renderOrder = 400 + i;
      return a;
    });
    groupe.add(bord, socle, pivot, ...anneaux);
    this.scene.add(groupe);
    const f = { groupe, socle, bord, pivot, plan, anneaux, sens: 0, phase: (hacherTexte(String(id)) % 1000) / 1000, x: null };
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

      const texture = this.textureDe(u, sens, couche);
      if (f.plan.material.map !== texture) {
        f.plan.material.map = texture;
        f.plan.material.needsUpdate = true;
      }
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
      const transparent = !!u.leurre;
      if (f.plan.material.transparent !== transparent) {
        f.plan.material.transparent = transparent;
        f.plan.material.opacity = transparent ? 0.6 : 1;
        f.plan.material.needsUpdate = true;
      }

      f.groupe.position.set(d.x, d.y, d.z);
      f.pivot.position.set(dx, 0.07 + dy, dz);
      f.pivot.rotation.set(-(R.redressement * Math.PI) / 180, this.lacet, 0);
      const rs = R.socle * Math.min(1.12, d.echelle) * (skin.genre === 'bete' ? 1.15 : 1);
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
      for (const m of [f.socle, f.bord, f.plan, ...f.anneaux]) m.material.dispose();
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

  rendre() {
    this.rendu.render(this.scene, this.camera);
  }
}
