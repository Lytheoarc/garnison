// L'encre illustrée (direction arrêtée le 22 décembre) : les outils de tracé et la façon de peindre
// des personnages et de leurs armes. Une forme reçoit un contour et une matière ; le style lui donne
// un trait de plume plein du côté de l'ombre, quatre tons, puis un lavis sur toute la figure.
// Aucune règle : seulement du dessin.

// Hors d'une page (les tests), le dessin se fait sur des toiles qui ne retiennent rien.
const muet = () => new Proxy(function () {}, { get: (o, c) => (c === Symbol.toPrimitive ? () => 0 : muet()), apply: () => muet(), set: () => true });
/** Une toile hors champ, de la taille voulue. */
export function toile(largeur = 1, hauteur = 1) {
  if (typeof document === 'undefined') return { width: largeur, height: hauteur, getContext: () => muet() };
  const c = document.createElement('canvas');
  c.width = largeur;
  c.height = hauteur;
  return c;
}
const Chemin = globalThis.Path2D ?? class { addPath() {} moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} arc() {} ellipse() {} closePath() {} };
const Matrice = globalThis.DOMMatrix ?? class { scale() { return this; } };

const TAU = Math.PI * 2;
const rad = (d) => (d * Math.PI) / 180;
/** Un point à `len` de `o`, dans la direction `ang` : 0 vers le bas, 90 vers l'avant (à droite), 180 vers le haut. */
const pol = (o, ang, len) => [o[0] + Math.sin(rad(ang)) * len, o[1] + Math.cos(rad(ang)) * len];
const tourner = (p, deg) => { const c = Math.cos(rad(deg)); const s = Math.sin(rad(deg)); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; };
const plus = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mel = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const milieu = (a, b) => mel(a, b, 0.5);

/** Un contour : chaque point est un angle vif [x, y] ou un arrondi [x, y, 1]. */
function trace(pts, ferme = true) {
  const p = new Chemin();
  const n = pts.length;
  if (ferme) {
    for (let i = 0; i < n; i++) {
      const A = pts[(i - 1 + n) % n];
      const B = pts[i];
      const C = pts[(i + 1) % n];
      if (B[2]) {
        const m1 = milieu(A, B);
        const m2 = milieu(B, C);
        if (i === 0) p.moveTo(m1[0], m1[1]); else p.lineTo(m1[0], m1[1]);
        p.quadraticCurveTo(B[0], B[1], m2[0], m2[1]);
      } else if (i === 0) p.moveTo(B[0], B[1]);
      else p.lineTo(B[0], B[1]);
    }
    p.closePath();
  } else {
    p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < n - 1; i++) {
      const B = pts[i];
      if (B[2]) {
        const m1 = milieu(pts[i - 1], B);
        const m2 = milieu(B, pts[i + 1]);
        p.lineTo(m1[0], m1[1]);
        p.quadraticCurveTo(B[0], B[1], m2[0], m2[1]);
      } else p.lineTo(B[0], B[1]);
    }
    p.lineTo(pts[n - 1][0], pts[n - 1][1]);
  }
  return p;
}

/** Un ruban le long d'une ligne brisée, d'une demi-largeur par point, aux bouts arrondis : un membre. */
function ruban(pts, larg) {
  const n = pts.length;
  const G = [];
  const D = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    const w = larg[i];
    G.push([pts[i][0] - dy * w, pts[i][1] + dx * w]);
    D.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  const p = new Chemin();
  // Les coudes sont adoucis : la courbe quitte le segment à 35 % du coin.
  const cote = (C) => {
    for (let i = 1; i < C.length - 1; i++) {
      const u = mel(C[i], C[i - 1], 0.35);
      const v = mel(C[i], C[i + 1], 0.35);
      p.lineTo(u[0], u[1]);
      p.quadraticCurveTo(C[i][0], C[i][1], v[0], v[1]);
    }
    p.lineTo(C[C.length - 1][0], C[C.length - 1][1]);
  };
  p.moveTo(G[0][0], G[0][1]);
  cote(G);
  const e = pts[n - 1];
  const a0 = Math.atan2(G[n - 1][1] - e[1], G[n - 1][0] - e[0]);
  p.arc(e[0], e[1], larg[n - 1], a0, a0 - Math.PI, true);
  cote(D.slice().reverse());
  const s = pts[0];
  const a1 = Math.atan2(D[0][1] - s[1], D[0][0] - s[0]);
  p.arc(s[0], s[1], larg[0], a1, a1 - Math.PI, true);
  p.closePath();
  return p;
}

const ell = (x, y, rx, ry, rot = 0) => { const p = new Chemin(); p.ellipse(x, y, rx, ry, rad(rot), 0, TAU); return p; };
const decale = (p, dx, dy) => { const q = new Chemin(); q.addPath(p, new Matrice([1, 0, 0, 1, dx, dy])); return q; };
const avec = (p, q) => { const r = new Chemin(p); r.addPath(q); return r; };

// ---------- Couleurs ----------
const rvb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (r, v, b) => `#${[r, v, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('')}`;
const meler = (a, b, t) => { const A = rvb(a); const B = rvb(b); return hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
const alpha = (h, a) => { const [r, v, b] = rvb(h); return `rgba(${r},${v},${b},${a})`; };

const ENCRE = '#0d0b09';

// ---------- La façon de peindre ----------

class Style {
  constructor(ctx, couleurs, sens = 1) {
    this.ctx = ctx;
    this.c = couleurs;
    this.L = [-0.86 * sens, -0.5]; // vers la lumière : la torche est en haut à gauche de l'écran
    this.B = [0, 1]; // vers le sol : ce qui pend à une arme pend toujours vers le bas
  }
  /** Dessine dans un repère déplacé et tourné ; la lumière, elle, ne tourne pas. */
  dans(x, y, deg, fn, k = 1) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rad(deg));
    if (k !== 1) ctx.scale(k, k);
    const L = this.L;
    const B = this.B;
    this.L = tourner(L, -deg);
    this.B = tourner(B, -deg);
    fn();
    this.L = L;
    this.B = B;
    ctx.restore();
  }
  /** Dessine ce qui pend d'un point : l'axe des y y suit l'aplomb, quelle que soit l'inclinaison de l'arme. */
  pendre(x, y, fn, k = 1) { this.dans(x, y, (Math.atan2(this.B[1], this.B[0]) * 180) / Math.PI - 90, fn, k); }
  couleur(m) { return this.c[m] ?? m; }
  croissant(p, d) { return avec(p, decale(p, this.L[0] * d, this.L[1] * d)); }
  trait(p, ep = 1.2, couleur = ENCRE) {
    const { ctx } = this;
    ctx.strokeStyle = couleur; ctx.lineWidth = ep; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke(p);
  }
  /** Assombrit, éclaire ou hachure une zone déjà peinte (un pan de lame, un creux de joue). */
  ombrer(p, force = 0.35) { this.ctx.fillStyle = `rgba(13,11,9,${force})`; this.ctx.fill(p); }
  eclairer(p, force = 0.3) { this.ctx.fillStyle = `rgba(255,240,214,${force})`; this.ctx.fill(p); }
  hachurer(p, force = 0.5) { this.ombrer(p, force * 0.4); }
  point(x, y, r, couleur = ENCRE) { const { ctx } = this; ctx.fillStyle = this.couleur(couleur); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  /** Un halo de lumière : sur le calque des lueurs s'il y en a un, pour rester au-dessus du trait. */
  lueur(x, y, r, couleur, force = 0.7) {
    const ctx = this.halo ?? this.ctx;
    if (this.halo) this.halo.setTransform(this.ctx.getTransform());
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, alpha(couleur, force));
    g.addColorStop(0.35, alpha(couleur, force * 0.35));
    g.addColorStop(1, alpha(couleur, 0));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }
}


/**
 * L'encre illustrée : un trait de plume plein du côté de l'ombre et délié du côté de la lumière,
 * quatre tons par forme (clair, teinte, ombre colorée hachurée, noir), puis un lavis sur toute la figure :
 * la torche réchauffe un côté, la lune borde l'autre.
 */
let MOTIFS = null;
/** Les motifs de l'encre (hachures de plume, mailles, veines du bois) : faits une fois, ils servent à toutes les figures. */
const motifs = (ctx) => (MOTIFS ??= { plume: motif(ctx, ENCRE, 2.05, 0.95), mailles: motifMailles(ctx), veines: motifVeines(ctx) });
/** Les hachures de plume, pour qui peint sans passer par un style (les bêtes, les monstres). */
const hachures = (ctx) => motifs(ctx).plume;

class Illustre extends Style {
  constructor(ctx, couleurs, sens) {
    super(ctx, couleurs, sens);
    Object.assign(this, motifs(ctx));
    this.hasard = alea(11);
  }
  forme(p, m, o = {}) {
    const { ctx, L } = this;
    const { ombre = 1, decal = 7, trait = 1.25, loin = 0, eclat = 0.4, metal = false } = o;
    const coul = this.couleur(m);
    // Le plein du trait : la forme, glissée vers l'ombre, en noir sous l'aplat.
    if (trait) { ctx.fillStyle = ENCRE; ctx.fill(decale(p, -L[0] * trait * 0.9, -L[1] * trait * 0.9)); }
    ctx.fillStyle = coul;
    ctx.fill(p);
    ctx.save();
    ctx.clip(p);
    if (m === 'maille') { ctx.fillStyle = this.mailles; ctx.fillRect(-999, -999, 1998, 1998); }
    if (m === 'bois') { ctx.fillStyle = this.veines; ctx.fillRect(-999, -999, 1998, 1998); }
    if (ombre && decal) {
      // Le clair : un ton plus chaud, du côté de la torche.
      ctx.fillStyle = alpha(meler(coul, '#ffe6b8', 0.5), loin ? 0.2 : 0.6);
      ctx.fill(this.croissant(p, -decal * 0.85), 'evenodd');
      // L'ombre colorée, ses hachures, puis le noir.
      ctx.fillStyle = alpha(meler(coul, '#191325', 0.66), 0.9 * ombre);
      ctx.fill(this.croissant(p, decal * 1.5), 'evenodd');
      if (decal >= 3) { ctx.fillStyle = this.plume; ctx.globalAlpha = 0.75 * ombre; ctx.fill(this.croissant(p, decal * 1.18), 'evenodd'); ctx.globalAlpha = 1; }
      ctx.fillStyle = alpha(ENCRE, 0.93 * ombre);
      ctx.fill(this.croissant(p, decal * 0.6), 'evenodd');
    }
    if (loin) { ctx.fillStyle = `rgba(12,10,20,${loin})`; ctx.fillRect(-999, -999, 1998, 1998); }
    if (metal) {
      // Le fer : un reflet franc vers la torche, un reflet froid sur l'arête d'ombre.
      ctx.fillStyle = `rgba(242,247,252,${loin ? 0.2 : 0.55})`;
      ctx.fill(this.croissant(p, -Math.max(1.5, decal * 0.42)), 'evenodd');
      ctx.fillStyle = `rgba(120,156,204,${loin ? 0.25 : 0.6})`;
      ctx.fill(this.croissant(p, 1.1), 'evenodd');
    }
    if (eclat && !loin) { ctx.fillStyle = `rgba(255,208,146,${eclat})`; ctx.fill(this.croissant(p, -1.15), 'evenodd'); }
    ctx.restore();
    if (trait) {
      this.trait(p, trait * 0.6);
      // Un second trait, à peine décalé : la main qui repasse à la plume.
      const a = this.hasard() * TAU;
      ctx.save();
      ctx.translate(Math.cos(a) * 0.6, Math.sin(a) * 0.6);
      ctx.globalAlpha = 0.5;
      this.trait(p, 0.42);
      ctx.restore();
    }
  }
  noir(p) { this.ctx.fillStyle = ENCRE; this.ctx.fill(p); }
  pli(p, ep = 1.2) { this.trait(p, ep * 0.92); }
  hachurer(p, force = 0.5) { const { ctx } = this; ctx.save(); ctx.globalAlpha = force; ctx.fillStyle = this.plume; ctx.fill(p); ctx.restore(); }
}



/** Des mailles : des rangs de petits anneaux. */
function motifMailles(ctx) {
  const K = 10;
  const t = toile();
  t.width = Math.round(2.9 * K); t.height = Math.round(2.5 * K);
  const x = t.getContext('2d');
  x.strokeStyle = 'rgba(13,11,9,0.62)'; x.lineWidth = K * 0.36;
  const r = t.width * 0.36;
  for (const [cx, cy] of [[t.width / 2, 0], [0, t.height / 2], [t.width, t.height / 2], [t.width / 2, t.height]]) { x.beginPath(); x.arc(cx, cy, r, 0.15, Math.PI - 0.15); x.stroke(); }
  const m = ctx.createPattern(t, 'repeat');
  m.setTransform(new Matrice().scale(1 / K));
  return m;
}

/** Le fil du bois : des veines dans le sens du manche. */
function motifVeines(ctx) {
  const K = 8;
  const t = toile();
  t.width = Math.round(5 * K); t.height = Math.round(22 * K);
  const x = t.getContext('2d');
  x.strokeStyle = 'rgba(13,11,9,0.3)'; x.lineWidth = K * 0.3;
  for (const [x0, d] of [[0.22, 0.1], [0.62, -0.12], [0.88, 0.06]]) {
    x.beginPath();
    x.moveTo(t.width * x0, 0);
    x.bezierCurveTo(t.width * (x0 + d), t.height * 0.3, t.width * (x0 - d), t.height * 0.7, t.width * x0, t.height);
    x.stroke();
  }
  const m = ctx.createPattern(t, 'repeat');
  m.setTransform(new Matrice().scale(1 / K));
  return m;
}

/** Un hasard stable : le même grain d'une fois sur l'autre. */
export function alea(graine) {
  let a = graine >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

let tuileGrain = null;
/** Le grain du papier : des points et de petites griffures, à poser en produit sur une figure. */
function grain() {
  if (tuileGrain) return tuileGrain;
  const n = 220;
  const t = toile();
  t.width = t.height = n;
  const x = t.getContext('2d');
  const h = alea(7);
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, n, n);
  for (let i = 0; i < 1100; i++) { x.fillStyle = `rgba(58,44,30,${0.04 + h() * 0.14})`; x.beginPath(); x.arc(h() * n, h() * n, 0.4 + h() * 1.3, 0, TAU); x.fill(); }
  // Des taches de lavis, larges et douces.
  for (let i = 0; i < 26; i++) {
    const cx = h() * n; const cy = h() * n; const r = 14 + h() * 30;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(52,38,30,${0.06 + h() * 0.1})`);
    g.addColorStop(1, 'rgba(52,38,30,0)');
    x.fillStyle = g;
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  x.strokeStyle = 'rgba(40,30,22,0.16)'; x.lineWidth = 0.8;
  for (let i = 0; i < 70; i++) { const a = h() * n; const b = h() * n; x.beginPath(); x.moveTo(a, b); x.lineTo(a + 3 + h() * 7, b - 3 - h() * 7); x.stroke(); }
  tuileGrain = t;
  return t;
}

/** Le bord d'une image du côté opposé à un décalage : un liseré de lumière. */
function lisere(image, dx, dy, couleur) {
  const c = toile();
  c.width = image.width; c.height = image.height;
  const x = c.getContext('2d');
  x.drawImage(image, 0, 0);
  x.globalCompositeOperation = 'destination-out';
  x.drawImage(image, dx, dy);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = couleur;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Un motif de hachures (en diagonale, ou croisées), à l'échelle des unités du dessin. */
function motif(ctx, couleur, pas, epaisseur, croise = false) {
  const K = 8; // finesse de la tuile
  const t = toile();
  t.width = t.height = Math.round(pas * K);
  const x = t.getContext('2d');
  const n = t.width;
  x.strokeStyle = couleur; x.lineWidth = epaisseur * K * 0.42; x.lineCap = 'square';
  const ligne = (ax, ay, bx, by) => { x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); };
  ligne(-n, n, n, -n); ligne(0, n, n, 0); ligne(0, 2 * n, 2 * n, 0);
  if (croise) { ligne(0, 0, n, n); ligne(-n, 0, n, 2 * n); ligne(0, -n, 2 * n, n); }
  const m = ctx.createPattern(t, 'repeat');
  m.setTransform(new Matrice().scale(1 / K));
  return m;
}

/** La silhouette d'une image, épaissie de `r` pixels et teinte d'une couleur. */
function contour(image, r, couleur) {
  const c = toile();
  c.width = image.width; c.height = image.height;
  const x = c.getContext('2d');
  const N = 20;
  for (let i = 0; i < N; i++) x.drawImage(image, Math.cos((i / N) * TAU) * r, Math.sin((i / N) * TAU) * r);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = couleur;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}
/**
 * Le dernier passage sur une figure peinte hors champ (`image`), posée sur `ctx` : la torche
 * réchauffe un côté, l'ombre gagne l'autre, le grain du papier, deux liserés de lumière et le
 * contour. `e` : pixels par unité du dessin.
 */
function finir(ctx, image, e) {
  const L = image.width;
  const H = image.height;
  const t = toile(L, H);
  const x = t.getContext('2d');
  x.drawImage(image, 0, 0);
  // La torche réchauffe le haut et la gauche.
  x.globalCompositeOperation = 'overlay';
  let g = x.createRadialGradient(L * 0.2, H * 0.22, 0, L * 0.2, H * 0.22, H * 0.78);
  g.addColorStop(0, 'rgba(255,184,104,0.46)');
  g.addColorStop(1, 'rgba(255,184,104,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, L, H);
  // L'ombre gagne le bas et le côté opposé.
  x.globalCompositeOperation = 'multiply';
  g = x.createLinearGradient(L * 0.3, H * 0.3, L * 0.7, H);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.5, '#ece6ee');
  g.addColorStop(1, '#6d6682');
  x.fillStyle = g;
  x.fillRect(0, 0, L, H);
  // Le grain du papier.
  x.fillStyle = x.createPattern(grain(), 'repeat');
  x.fillRect(0, 0, L, H);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(image, 0, 0);
  // Les liserés : la torche d'un côté, la lune de l'autre.
  x.globalCompositeOperation = 'lighter';
  x.globalAlpha = 0.62;
  x.drawImage(lisere(image, 0.86 * 1.5 * e, 0.5 * 1.5 * e, '#ffc88a'), 0, 0);
  x.globalAlpha = 0.4;
  x.drawImage(lisere(image, -0.86 * 1.15 * e, -0.5 * 1.15 * e, '#7ea2da'), 0, 0);
  // Le contour : fin vers la lumière, plein vers l'ombre.
  const c = contour(image, 0.85 * e, ENCRE);
  ctx.drawImage(c, 1.1 * e, 1.0 * e);
  ctx.drawImage(c, 0, 0);
  ctx.drawImage(t, 0, 0);
}

export { TAU, pol, tourner, plus, mel, trace, ruban, ell, meler, Illustre, finir, hachures };
