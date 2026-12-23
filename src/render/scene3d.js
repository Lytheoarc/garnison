// Scène three.js du combat (direction artistique, étape 12) : le terrain en volume (cases
// hexagonales, étages, murs de pierre, maisons à colombages, palissades, rochers, arbres), les
// personnages dessinés (src/render/figures.js) debout sur le socle d'une figurine de jeu (figurine.js), une lumière de lune, une torche qui suit le groupe et un fond de silhouettes dans la
// brume. Encre autour des volumes, ombres franches en trois tons. Les accessoires (tonneaux,
// caisses, lanternes, tombes, buissons, cheminées qui fument), les saisons (teinte du sol, neige,
// feuilles, lucioles), la météo des règles spéciales (pluie, brouillard, nuit), les éclats d'un
// coup, la secousse de la caméra et les flèches en vol sont aussi dessinés ici. Un personnage
// caché par un décor se devine en silhouette à sa couleur. La scène ne connaît aucune règle : le
// plateau lui dit quoi montrer. Réglages : bloc « trois » de data/apparence.json.

import { toutesLesCases, centre, cle, dansLaCarte, DIRECTIONS } from '../core/hex.js';
import { typeCase, hauteurCase } from '../core/carte.js';
import { eclaircir, melanger } from './couleurs.js';
import { maisonsEntieres, couvrirMaison, planDesBatisses, orner } from './batisses3d.js';
import { couleurDeHauteur } from './hauteurs.js';
import { garnirCase } from './decors3d.js';
import { matieres, geometries } from './matieres3d.js';
import { hacher, tirage, TAU } from './variantes.js';
import { peindreFigure, cleDeFigure, skinDe, hacherTexte, TOILE } from './figures.js';
import { chute, formesDuSocle, peindreTerre, tangage } from './figurine.js';

const BASE = 0.8; // épaisseur de terre sous le niveau zéro
const BLOQUANTS = new Set(['mur', 'batiment']);
// Ce qui fait le fond de la carte : des sapins autour d'un bois, des toits autour d'une ville.
const BOIS = new Set(['arbre', 'roseaux']);
// Sur quoi l'on marche : des pavés plutôt que de la terre.
const PAVES = new Set(['chemin', 'ruine', 'pont', 'batiment', 'mur', 'terrasse', 'escalier', 'pilier', 'banc', 'puits', 'brasero', 'fontaine', 'etal']);
const VILLE = new Set(['mur', 'batiment', 'plancher', 'etal', 'ruine', 'toit', 'terrasse', 'escalier', 'pilier', 'tombe']);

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
    this.plongee = this.assise;
    this.lacet = 0;
    // D'où l'on est « derrière le groupe » : le lacet qui met les ennemis au fond de l'écran.
    this.axe = 0;
    this.visee = null;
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
    const rond = new T.CircleGeometry(0.5, 28);
    rond.rotateX(-Math.PI / 2);
    const plan = new T.PlaneGeometry(TOILE.largeur, TOILE.hauteur);
    plan.translate(0, TOILE.piedsY - TOILE.hauteur / 2, 0);
    this.formes = { hexa, contour, anneau, rond, plan, ...formesDuSocle(T, apparence.figurines.socle) };
    // Le pied noir et la terre du socle sont les mêmes pour tous ; seule la couleur du flanc change.
    this.pied = this.pochoir(new T.MeshBasicMaterial({ color: this.encre, side: T.DoubleSide }), 0);
    this.terre = this.pochoir(new T.MeshBasicMaterial({ map: this.texture(128, 128, peindreTerre), side: T.DoubleSide }), 0);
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

  construire(carte) {
    const T = this.T;
    const A = this.A;
    const R = this.R;
    this.liberer(this.monde);
    for (const t of this.textures.values()) t.dispose();
    this.textures.clear();
    const monde = new T.Group();
    const M = matieres(this);
    const G = geometries(this);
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
    const lots = {
      sols: this.lot(G.prisme, M.sol, { cerne: 0 }),
      pavages: this.lot(G.prisme, M.paves, { cerne: 0 }),
      eaux: this.lot(G.prisme, M.eau, { cerne: 0 }),
      murs: this.lot(G.prisme, M.pierre, decor),
      maisons: this.lot(G.prisme, M.colombage, decor),
      toits: this.lot(G.toit, M.decor, decor),
      pignons: this.lot(G.pignon, M.tuiles, decor),
      blocs: this.lot(G.boite, M.decor, decor),
      boites: this.lot(G.boite, M.uni),
      pieux: this.lot(G.pieu, M.decor, decor),
      pointes: this.lot(G.pointe, M.decor, { cerne: 0 }),
      troncs: this.lot(G.tronc, M.decor, decor),
      sapins: this.lot(G.sapin, M.decor, decor),
      feuillages: this.lot(G.roche, M.decor, decor),
      lames: this.lot(G.lame, M.uni, { cerne: 0, ombre: false }),
      roches: this.lot(G.roche, M.uni),
      tonneaux: this.lot(G.tonneau, M.uni),
      buches: this.lot(G.buche, M.uni),
      lampes: this.lot(G.boite, M.lampe, { cerne: 0, ombre: false }),
      flaques: this.lot(G.disque, M.flaque, { cerne: 0, ombre: false }),
      briques: this.lot(G.prisme, M.brique, decor),
      bardages: this.lot(G.prisme, M.planches, decor),
      ailes: this.lot(G.boite, M.decor, { ...decor, ombre: false }),
      rebords: this.lot(G.boite, M.rebord, { cerne: 0, ombre: false }),
    };
    const { sols, pavages, eaux, murs, boites } = lots;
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
      lots.lampes.ajouter(this.matrice(x, sol + hauteur - 0.06, lz, 0.13, 0.19, 0.13));
      boites.ajouter(this.matrice(x, sol + hauteur + 0.13, lz, 0.17, 0.04, 0.17), '#2a2118');
      lueurs.push({ x, y: sol + hauteur + 0.04, z: lz });
      lots.flaques.ajouter(this.matrice(x, sol + 0.026, lz, D.lanterne.flaque, 1, D.lanterne.flaque));
    };

    // Le plan du quartier : de quelle bâtisse est chaque case, avec ses murs et ses couleurs.
    const plan = planDesBatisses(carte);
    const ton = { A, V, D, R, hm, pierre, nuance, blanchir, neige, glace, couleurSapin, couleurFeuillu, couleurHerbe, lanterne, cheminees };
    // Les maisons debout portent un seul toit ; une sur trois l'a perdu et montre sa charpente.
    const toitures = maisonsEntieres(carte, V.batiment);
    for (const m of new Set(toitures.values())) couvrirMaison(this, { ...lots, ...ton, m });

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
      let dessus = h > 0 && !carte.terrasses && ['sol', 'chemin', 'rocher', 'muret', 'palissade'].includes(type) ? A.dessus.etage : A.dessus[type] ?? A.dessus.sol;
      if (gelee) dessus = A.dessus.glace ?? dessus;
      dessus = teinter(dessus, (NATURELS[type] ?? 0) * (h > 0 ? 0.6 : 1));
      const tapis = type === 'eau' || type === 'eau-profonde' ? (gelee ? sols : eaux) : PAVES.has(type) ? pavages : sols;
      const tour = (hacher(c.q, c.r, 8) % 6) * (Math.PI / 3);
      const autour = voisins(c, x, z);
      if (h > 0) dessus = eclaircir(dessus, h * R.hauteurs.eclat); // plus c'est haut, plus c'est clair
      const bati = plan.get(cle(c.q, c.r));
      if (h > 0 && type === 'pont') {
        // Une passerelle : des planches en l'air dans le sens où l'on passe, la rue dessous.
        pavages.ajouter(this.matrice(x, 0, z, 1, BASE, 1, tour), nuance(A.dessus.chemin, c.q, c.r));
        const bouts = autour.filter((n) => n.h === h);
        const sens = bouts.length ? -Math.atan2(bouts[0].dz, bouts[0].dx) : 0;
        boites.ajouter(this.matrice(x, haut - 0.09, z, 1.9, 0.09, 1.1, sens), nuance(dessus, c.q, c.r));
        for (const d of [-0.52, 0.52]) boites.ajouter(this.matrice(x + Math.sin(sens) * d, haut, z + Math.cos(sens) * d, 1.9, 0.05, 0.05, sens), '#33261a');
      } else if (h > R.bati.marche) {
        // Un étage : les murs de la bâtisse, niveau par niveau, et son plancher par-dessus.
        const roche = carte.terrasses || type === 'sol' || (!bati && type !== 'plancher' && type !== 'muret');
        const corps = roche ? murs : lots[bati?.murs ?? 'maisons'];
        const niveau = roche || bati?.murs === 'murs' ? h : R.bati.etage;
        for (let n = h; n > 0; n -= niveau) corps.ajouter(this.matrice(x, n * hm - 0.04, z, 0.995, Math.min(n, niveau) * hm, 0.995), nuance(roche ? pierre : bati?.teinte ?? '#d9cfb9', c.q, c.r, 2));
        tapis.ajouter(this.matrice(x, haut, z, 1, 0.08, 1, tour), nuance(type === 'toit' && bati ? bati.toit : dessus, c.q, c.r));
      } else tapis.ajouter(this.matrice(x, haut, z, 1, haut + BASE, 1, tour), nuance(dessus, c.q, c.r));
      this.sommets[i] = haut;
      const volume = garnirCase(this, { ...lots, ...ton, type, h, haut, x, z, v, al, de, autour, c, toitures, bati, gelee });
      if (BOIS.has(type)) bois++;
      else if (VILLE.has(type)) ville++;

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

      // Le rebord des hauteurs : un liseré clair là où le sol tombe, plus vif à chaque étage.
      if (h > 0) for (const n of autour) {
        const chute = h - n.h;
        if (chute < 1) continue;
        const bord = couleurDeHauteur(R, chute <= R.bati.marche ? chute : h);
        lots.rebords.ajouter(this.matrice(x + n.dx * 0.475, haut + 0.005, z + n.dz * 0.475, 1, chute <= R.bati.marche ? 0.035 : 0.06, chute <= R.bati.marche ? 0.06 : 0.1, Math.atan2(n.dx, n.dz)), bord);
      }

      // Une échelle contre la case la plus haute ou la plus basse d'à côté.
      if (carte.acces?.[`${c.q},${c.r}`] === 'echelle') this.dresserEchelle(lots.rebords, carte, c, x, haut, z, hm);
    });

    // Ce qui fait reconnaître une bâtisse de loin : ailes, croix, charpente, enseigne, bannière.
    for (const b of new Set(plan.values())) orner(this, { ...lots, ...ton, b, carte });

    for (const l of Object.values(lots)) l.construire(monde);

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
    this.milieu = new T.Vector3(milieu.x, 0, milieu.z);
    this.centre.copy(this.milieu);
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

  dresserEchelle(barreaux, carte, c, x, haut, z, hm) {
    let choix = null;
    for (const [dq, dr] of DIRECTIONS) {
      const n = { q: c.q + dq, r: c.r + dr };
      if (!dansLaCarte(carte, n.q, n.r)) continue;
      const ecart = hauteurCase(carte, n.q, n.r) * hm - haut;
      const p = centre(n.q, n.r, 1);
      // Elle descend vers le palier le plus proche ; à écart égal, du côté tourné vers la caméra.
      const note = (ecart < 0 ? 100 : 0) - Math.abs(ecart) * 10 + (p.y - z);
      if (Math.abs(ecart) > this.R.bati.marche * hm + 0.01 && (!choix || note > choix.note)) choix = { ecart, dx: p.x - x, dz: p.y - z, note };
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
    const teinte = this.R.hauteurs.echelle;
    for (const d of [-0.2, 0.2]) barreaux.ajouter(this.matrice(mx + cx * d, bas, mz + sz * d, 0.06, long, 0.06, angle), teinte);
    for (let y = 0.2; y < long - 0.05; y += 0.24) barreaux.ajouter(this.matrice(mx, bas + y, mz, 0.44, 0.045, 0.045, angle), eclaircir(teinte, -0.25));
    // Deux chevrons au pied : c'est là qu'on monte.
    const [nx, nz] = [choix.dx * vers, choix.dz * vers];
    const norme = Math.hypot(nx, nz) || 1;
    for (const recul of [0.3, 0.5]) for (const cote of [-1, 1]) {
      const px = mx + (nx / norme) * recul + cx * 0.1 * cote;
      const pz = mz + (nz / norme) * recul + sz * 0.1 * cote;
      barreaux.ajouter(this.matrice(px, bas + 0.02, pz, 0.26, 0.02, 0.06, angle + cote * 0.6), teinte);
    }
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
    this.centre.copy(this.milieu);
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
    // Vers le fond de l'écran, d'où que la caméra regarde.
    this.centre.x -= (Math.sin(this.lacet) * decalage) / Math.sin(this.plongee);
    this.centre.z -= (Math.cos(this.lacet) * decalage) / Math.sin(this.plongee);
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
    this.visee = null;
    this.lacet += angle;
    this.placer();
  }

  /** Tourne d'un cran vers la droite (1) ou la gauche (-1) : les touches Q et E. */
  tournerDUnCran(sens) {
    this.tourner((sens * this.R.vues.cran * Math.PI) / 180);
  }

  /**
   * Mène la caméra à l'une des vues de l'apparence (bloc trois.vues) : derrière le groupe, de trois
   * quarts à sa gauche ou à sa droite, ou au-dessus. Le lacet d'une vue se compte depuis l'axe du
   * groupe vers ses ennemis. Rend false si la vue n'existe pas.
   */
  regarder(id, maintenant = performance.now()) {
    const vue = this.R.vues.liste.find((v) => v.id === id);
    if (!vue) return false;
    const lacet = this.axe + (vue.lacet * Math.PI) / 180;
    // Par le plus court chemin autour de la carte.
    const tour = Math.atan2(Math.sin(lacet - this.lacet), Math.cos(lacet - this.lacet));
    this.visee = { debut: maintenant, lacet: [this.lacet, this.lacet + tour], plongee: [this.plongee, (vue.plongee * Math.PI) / 180] };
    return true;
  }

  /** Avance la caméra vers la vue demandée, s'il y en a une. */
  animerVue(maintenant) {
    const v = this.visee;
    if (!v) return;
    const k = Math.min(1, Math.max(0, (maintenant - v.debut) / this.R.vues.duree));
    const doux = k * k * (3 - 2 * k);
    this.lacet = v.lacet[0] + (v.lacet[1] - v.lacet[0]) * doux;
    this.plongee = v.plongee[0] + (v.plongee[1] - v.plongee[0]) * doux;
    if (k >= 1) this.visee = null;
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
    this.visee = null;
    this.lacet = 0;
    this.plongee = this.assise;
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

  /** La plongée de départ, en radians : au-delà, les figures se couchent vers la caméra. */
  get assise() {
    return (this.R.plongee * Math.PI) / 180;
  }

  /** La part de sa hauteur qu'une figure debout montre à l'écran. */
  get aplomb() {
    return Math.cos(Math.min(this.plongee, this.assise));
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
    const G = geometries(this);
    const M = matieres(this);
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
  textureDe(u, sens, pose = 'repos') {
    const cle = `${cleDeFigure(this.skins, u)}|${sens}|${pose}`;
    let t = this.textures.get(cle);
    if (t) return t;
    const T = this.T;
    const E = 3;
    const c = document.createElement('canvas');
    c.width = TOILE.largeur * E;
    c.height = TOILE.hauteur * E;
    peindreFigure(c.getContext('2d'), this.skins, u, { echelle: E, sens, pose });
    t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    this.textures.set(cle, t);
    return t;
  }

  /** Enlève une figurine de la table et rend ses matières. */
  retirerFigure(id) {
    const f = this.figures.get(id);
    this.scene.remove(f.groupe);
    for (const m of [f.flanc, f.ombre, f.plan, f.cache, ...f.anneaux]) m.material.dispose();
    this.figures.delete(id);
  }

  creerFigure(id) {
    const T = this.T;
    const groupe = new T.Group();
    // Le socle et le personnage ne font qu'une pièce : on ne bouge jamais l'un sans l'autre.
    const piece = new T.Group();
    const socle = new T.Group();
    const flanc = new T.Mesh(this.formes.flanc, this.pochoir(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), 0));
    socle.add(new T.Mesh(this.formes.pied, this.pied), flanc, new T.Mesh(this.formes.dessus, this.terre));
    const pivot = new T.Group();
    socle.rotation.order = pivot.rotation.order = 'YXZ';
    // Son ombre reste sur la table quand on la soulève.
    const ombre = new T.Mesh(this.formes.rond, new T.MeshBasicMaterial({ color: '#000000', transparent: true, depthWrite: false }));
    ombre.renderOrder = 200;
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
    piece.add(socle, pivot);
    groupe.add(ombre, piece, ...anneaux);
    this.scene.add(groupe);
    const f = { groupe, piece, socle, flanc, pivot, plan, cache, ombre, anneaux, sens: 0, regard: null, phase: (hacherTexte(String(id)) % 1000) / 1000, x: null, penche: 0, couche: null, arrivee: null, mort: false, eteint: 0, recul: 0 };
    this.figures.set(id, f);
    return f;
  }

  /**
   * Met les personnages à jour. liste : [{ u, x, y, z, couleur, echelle, fait, anneaux: [{ couleur, rayon }],
   * choc (0 à 1 pendant un coup reçu, sinon null), elan ({ x, z, k } vers la cible, sinon null), marche
   * (en route), vol (0 posée, 1 portée), posee (0 à 1 juste après qu'on l'a posée, sinon null),
   * tombe (0 à 1 pendant qu'elle s'effondre, sinon null), mort (couchée pour de bon), recul (de combien
   * la pousser vers le fond de sa case) }].
   */
  figurer(liste, maintenant) {
    const R = this.R;
    const F = this.A.figurines;
    const RAD = Math.PI / 180;
    const t = maintenant / 1000;
    const pas = Math.min(0.1, Math.max(0, t - (this.tempsFigures ?? t)));
    this.tempsFigures = t;
    this.animerVue(maintenant);
    const droite = { x: Math.cos(this.lacet), z: -Math.sin(this.lacet) };
    // Sous une caméra qui plonge, les figures se couchent vers elle pour rester lisibles.
    const penche = (R.redressement * Math.PI) / 180 + Math.max(0, this.plongee - this.assise);
    const milieu = { joueurs: { x: 0, z: 0, n: 0 }, ennemis: { x: 0, z: 0, n: 0 } };
    for (const f of liste) {
      if (f.mort) continue;
      const m = milieu[f.u.camp] ?? milieu.ennemis;
      m.x += f.x;
      m.z += f.z;
      m.n++;
    }
    const vus = new Set();
    let nouvelles = 0;
    for (const d of liste) {
      const { u } = d;
      vus.add(u.id);
      let f = this.figures.get(u.id);
      // Nouvelle mission : le mort d'hier ne se relève pas, une autre figurine prend sa place.
      if (f?.mort && u.etat !== 'hors-de-combat') {
        this.retirerFigure(u.id);
        f = null;
      }
      if (!f) {
        // Une figurine qui arrive est posée sur la table, l'une après l'autre.
        f = this.creerFigure(u.id);
        if (!this.calme && !d.mort) f.arrivee = maintenant + nouvelles++ * 45;
      }
      const skin = skinDe(this.skins, u);
      const allure = { ...this.skins.defauts.allure, ...(skin.allure ?? {}) };
      f.mort = !!d.mort;
      const aTerre = f.mort || u.etat === 'a-terre' || u.etat === 'sonne';
      const voyage = f.x === null ? 0 : (d.x - f.x) * droite.x + (d.z - f.z) * droite.z;

      // Il regarde où il va ; à l'arrêt, il fait face à l'autre camp.
      const autre = milieu[u.camp === 'joueurs' ? 'ennemis' : 'joueurs'];
      const vers = (x, z, court) => {
        const l = Math.hypot(x, z);
        if (l > court) f.regard = { x: x / l, z: z / l };
      };
      // Poussé, il ne se retourne pas : on ne pousse pas une figurine par le visage.
      const poussee = d.marche && d.vol === 0 && !this.calme;
      if (!poussee && f.x !== null && Math.hypot(d.x - f.x, d.z - f.z) > 0.004) vers(d.x - f.x, d.z - f.z, 0);
      else if (d.elan) vers(d.elan.x - d.x, d.elan.z - d.z, 0);
      else if (!d.marche && !f.mort && autre.n) vers(autre.x / autre.n - d.x, autre.z / autre.n - d.z, f.regard ? 0.6 : 0);
      // Toujours de côté, pour qu'on voie son habit : tourné vers la droite ou la gauche de l'écran, là
      // où il regarde. S'il regarde droit vers le fond ou vers la caméra, les deux camps se font face :
      // le groupe regarde à droite, l'ennemi à gauche.
      const cote = f.regard ? f.regard.x * droite.x + f.regard.z * droite.z : 0;
      const parDefaut = u.camp === 'joueurs' ? 1 : -1;
      let sens = f.sens || parDefaut;
      if (f.mort) sens = f.sens || parDefaut;
      else if (Math.abs(cote) > R.vues.profil) sens = cote >= 0 ? 1 : -1;
      else if (Math.abs(cote) < R.vues.profil / 2) sens = parDefaut;
      f.sens = sens;
      f.x = d.x;
      f.z = d.z;

      // La pose : il frappe au milieu de son élan, il plie sous le coup qu'il reçoit.
      const tombe = d.tombe ?? null;
      const pose = d.elan && d.elan.k > 0.2 && d.elan.k < 0.9 ? 'attaque' : d.choc !== null && d.choc !== undefined && d.choc < 0.75 ? 'blesse' : 'repos';
      const texture = this.textureDe(u, sens, aTerre || tombe !== null ? 'repos' : pose);
      for (const m of [f.plan.material, f.cache.material]) {
        if (m.map === texture) continue;
        m.map = texture;
        m.needsUpdate = true;
      }
      f.cache.material.color.set(eclaircir(d.couleur, 0.25));
      const echelle = (R.figures.hauteur * d.echelle) / TOILE.unite;
      const souffle = aTerre ? 0 : F.vie * Math.sin((t * allure.rythme + f.phase) * TAU);
      f.plan.scale.set(echelle, echelle * (1 + allure.souffle * souffle), echelle);
      // Le rayon du socle ; sous une bête il s'allonge dans le sens du corps, comme sous un cavalier.
      const profond = skin.genre === 'monstre' ? R.socleMonstre : R.socle * Math.min(1.12, d.echelle);
      const rs = profond * (skin.genre === 'bete' ? R.socleBete : 1);

      // Tout ce qui bouge bouge d'une pièce. « incline » : l'angle dans le plan de l'image, en degrés,
      // positif quand la tête part à gauche.
      let dx = 0;
      let dz = 0;
      let dy = d.vol * F.haut;
      let incline = F.vie * Math.sin((t * allure.rythme * 0.5 + f.phase) * TAU) * allure.balance * 126;
      const calme = this.calme ? 0 : 1;
      // Portée, on la tient par la tête : elle penche vers où elle va. Poussée, la tête reste en arrière.
      const vise = d.marche && Math.abs(voyage) > 0.002 ? -Math.sign(voyage) * (d.vol > 0 ? 1 : -1) * F.penche * calme : 0;
      f.penche += (vise - f.penche) * Math.min(1, pas * 14);
      incline += f.penche + tangage(d.posee) * F.tangue * sens * calme;
      if (d.choc !== null && d.choc !== undefined) {
        // Un coup reçu : elle rougit et tangue sur son socle, comme si on l'avait heurtée du doigt.
        const force = 1 - d.choc;
        incline += (Math.sin(d.choc * 15) * 1.6 + 0.5) * F.tangue * force * sens * calme;
        f.plan.material.color.setRGB(1, 1 - 0.65 * force, 1 - 0.7 * force);
      } else {
        // Un mort s'éteint peu à peu, pour qu'on ne le prenne pas pour un vivant à terre.
        const eteint = f.mort || (tombe !== null && !u.leurre) ? 1 : 0;
        f.eteint = f.couche === null ? eteint : f.eteint + (eteint - f.eteint) * Math.min(1, pas * 3);
        f.plan.material.color.setScalar((d.fait ? R.figures.fait : 1) * (1 - (1 - F.mort) * f.eteint));
      }
      if (d.elan) {
        // Un coup porté : on la soulève à peine et on la cogne contre sa cible.
        const l = Math.hypot(d.elan.x - d.x, d.elan.z - d.z) || 1;
        const force = Math.sin(d.elan.k * Math.PI);
        dx += ((d.elan.x - d.x) / l) * force * 0.5;
        dz += ((d.elan.z - d.z) / l) * force * 0.5;
        dy += force * 0.12;
        incline -= sens * force * F.penche * 1.2 * calme;
      }
      // À terre, elle est couchée sur le côté ; elle se relève comme elle est tombée.
      if (tombe !== null) f.couche = Math.max(f.couche ?? 0, Math.min(1, tombe / 0.4));
      else if (f.couche === null) f.couche = aTerre ? 1 : 0;
      else f.couche = Math.min(1, Math.max(0, f.couche + (aTerre ? pas / 0.38 : -pas / 0.3)));
      const bascule = chute(f.couche);
      // Un humain tombe de côté ; une bête ou un monstre, plus long que haut, se couche sur le flanc,
      // vers la caméra, jusqu'à ce que son dos touche la table.
      const flanc = skin.genre === 'bete' || skin.genre === 'monstre';
      // Un monstre remplit toute sa toile, un humain n'en prend qu'une partie.
      const long = R.figures.hauteur * d.echelle * (skin.genre === 'monstre' ? TOILE.piedsY / TOILE.unite : 1);
      const recentre = bascule * long * 0.36;
      if (!flanc) incline += bascule * F.couche * sens;
      dx += recentre * (flanc ? -Math.sin(this.lacet) : sens * droite.x);
      dz += recentre * (flanc ? -Math.cos(this.lacet) : sens * droite.z);
      const verse = flanc ? bascule * (Math.PI / 2 + Math.atan2(profond, long)) : 0;
      // Reculée vers le fond de sa case quand un vivant s'y tient ou qu'un autre mort y est déjà.
      f.recul += ((d.recul ?? 0) - f.recul) * Math.min(1, pas * 6);
      dx -= Math.sin(this.lacet) * f.recul;
      dz -= Math.cos(this.lacet) * f.recul;
      // Un mort reste sur la table ; un leurre détruit, on l'enlève.
      const retiree = tombe === null || !u.leurre ? 0 : Math.max(0, (tombe - 0.55) / 0.45);
      dy += retiree ** 2 * 1.6;
      if (f.arrivee !== null) {
        const k = (maintenant - f.arrivee) / 260;
        f.piece.visible = k > 0;
        if (k < 1) dy += (1 - Math.max(0, k) ** 2) * 1.5;
        else incline += tangage((k - 1) / 1.2) * F.tangue * sens;
        if (k > 2.3) f.arrivee = null;
      }
      // Un leurre est translucide, et s'efface quand il tombe.
      const transparent = !!u.leurre;
      if (f.plan.material.transparent !== transparent) {
        f.plan.material.transparent = transparent;
        f.plan.material.needsUpdate = true;
      }
      f.plan.material.opacity = u.leurre ? 0.6 * (1 - retiree) : 1;
      f.cache.visible = tombe === null && !f.mort;
      f.cache.scale.copy(f.plan.scale);
      if (retiree > 0.75) f.piece.visible = false;

      // Penchée, elle repose sur l'arête de son socle.
      const angle = incline * RAD;
      f.groupe.position.set(d.x, d.y, d.z);
      f.piece.position.set(dx, dy + Math.abs(Math.sin(angle)) * rs + Math.sin(verse) * profond, dz);
      f.pivot.rotation.set(flanc ? verse - penche * (1 - bascule) : -penche, this.lacet, angle);
      f.socle.rotation.set(flanc ? verse : -penche * bascule, this.lacet, angle);
      f.socle.scale.set(rs / 0.5, 1, profond / 0.5);
      f.plan.position.y = f.cache.position.y = F.socle * 0.9;
      f.flanc.material.color.set(melanger(d.couleur, this.encre, Math.max(d.fait ? 0.5 : 0, 0.6 * f.eteint)));
      // L'ombre s'éloigne et pâlit quand la figurine monte, s'allonge quand elle est couchée.
      const haut = Math.min(1, dy);
      f.ombre.position.set(dx + haut * 0.3, 0.02, dz + haut * 0.12);
      f.ombre.rotation.y = this.lacet;
      f.ombre.scale.set((rs / 0.5) * (1.28 + bascule * 1.1), 1, (profond / 0.5) * 1.28);
      f.ombre.material.opacity = f.piece.visible ? 0.5 * (1 - haut * 0.45) * (1 - retiree) : 0;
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
    for (const id of [...this.figures.keys()]) if (!vus.has(id)) this.retirerFigure(id);
    // La torche suit le groupe et vacille.
    const g = milieu.joueurs;
    const e = milieu.ennemis;
    if (g.n && e.n && Math.hypot(g.x / g.n - e.x / e.n, g.z / g.n - e.z / e.n) > 1.5) {
      // Derrière le groupe : la caméra du côté opposé aux ennemis, au cran de rotation le plus proche.
      const cran = (R.vues.cran * Math.PI) / 180;
      this.axe = Math.round(Math.atan2(g.x / g.n - e.x / e.n, g.z / g.n - e.z / e.n) / cran) * cran;
    }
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
      map: matieres(this).halo, color: couleur, size: taille, sizeAttenuation: true, transparent: true, opacity: opacite,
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
