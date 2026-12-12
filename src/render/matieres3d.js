// Les matières et les formes de la scène en 3D : pierre, colombage, brique, planches, terre, pavés,
// eau, tuiles, peintes sur des canvas ; et les volumes simples dont tout le décor est fait.

import { tirage, TAU } from './variantes.js';
import { geometriesDesToits, peindreTuiles } from './batisses3d.js';

/** Les matières de la scène, peintes une fois. */
export function matieres(scene) {
  if (scene.mat) return scene.mat;
  const encre = 'rgba(14, 12, 10, ';
  const assombrirLeBas = (ctx, L, H, debut, force) => {
    const d = ctx.createLinearGradient(0, 0, 0, H);
    d.addColorStop(debut, `${encre}0)`);
    d.addColorStop(1, `${encre}${force})`);
    ctx.fillStyle = d;
    ctx.fillRect(0, 0, L, H);
  };
  const pierre = scene.texture(768, 128, (ctx, L, H) => {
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
    assombrirLeBas(ctx, L, H, 0.35, 0.5);
  });
  const colombage = scene.texture(768, 128, (ctx, L, H) => {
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
    assombrirLeBas(ctx, L, H, 0.5, 0.38);
  });
  const flanc = scene.texture(768, 128, (ctx, L, H) => {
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
  // Des briques : des rangs serrés, quelques-unes cuites plus fort.
  const brique = scene.texture(768, 128, (ctx, L, H) => {
    const al = tirage(59);
    ctx.fillStyle = '#e2cfc0';
    ctx.fillRect(0, 0, L, H);
    const rangs = 8;
    for (let j = 0; j < rangs; j++) for (let i = -1; i < 25; i++) {
      const x = i * 32 + (j % 2) * 16;
      const y = (j * H) / rangs;
      ctx.fillStyle = `${encre}${al() < 0.2 ? 0.28 : al() * 0.1})`;
      ctx.fillRect(x, y, 32, H / rangs);
      ctx.strokeStyle = `${encre}0.5)`;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 32, H / rangs);
    }
    assombrirLeBas(ctx, L, H, 0.4, 0.45);
  });
  // Un bardage : des planches debout, leurs nœuds, une traverse.
  const planches = scene.texture(768, 128, (ctx, L, H) => {
    const al = tirage(73);
    ctx.fillStyle = '#d8c4a2';
    ctx.fillRect(0, 0, L, H);
    for (let x = 0; x < L; x += 24) {
      ctx.fillStyle = `${encre}${0.03 + al() * 0.2})`;
      ctx.fillRect(x, 0, 24, H);
      ctx.fillStyle = `${encre}0.6)`;
      ctx.fillRect(x, 0, 3, H);
      if (al() < 0.4) ctx.fillRect(x + 10, al() * H, 5, 4);
    }
    ctx.fillStyle = `${encre}0.45)`;
    for (const y of [H * 0.16, H * 0.78]) ctx.fillRect(0, y, L, 7);
    assombrirLeBas(ctx, L, H, 0.5, 0.4);
  });
  // Le dessus d'une case de terre : coups de pinceau, cailloux, bord assombri. Le disque de la
  // texture couvre l'hexagone ; chaque case la tourne d'un sixième de tour au hasard.
  const dessus = (graine, peindre) => {
    const t = scene.texture(256, 256, (ctx, L) => {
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
    t.wrapT = scene.T.RepeatWrapping;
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
  scene.onde = onde;
  const T = scene.T;
  const uni = scene.pochoir(scene.toon(), 0);
  const decor = scene.pochoir(scene.toon(), 1);
  scene.materiauEncre = scene.pochoir(new T.MeshBasicMaterial({ color: scene.encre, side: T.BackSide }), 0);
  scene.materiauEncreDecor = scene.pochoir(new T.MeshBasicMaterial({ color: scene.encre, side: T.BackSide }), 1);
  // Un halo : un disque clair qui s'éteint vers le bord, ajouté à l'image (lanternes, braises, lucioles).
  const halo = scene.texture(64, 64, (ctx, L) => {
    const d = ctx.createRadialGradient(L / 2, L / 2, 0, L / 2, L / 2, L / 2);
    d.addColorStop(0, 'rgba(255, 255, 255, 1)');
    d.addColorStop(0.35, 'rgba(255, 255, 255, 0.45)');
    d.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = d;
    ctx.fillRect(0, 0, L, L);
  });
  const volute = scene.texture(64, 64, (ctx, L) => {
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
  const lanterne = scene.R.decors.lanterne;
  scene.mat = {
    uni,
    decor,
    halo,
    volute,
    sol: scene.pochoir([scene.toon({ map: flanc }), scene.toon({ map: terre }), uni], 0),
    paves: scene.pochoir([scene.toon({ map: flanc }), scene.toon({ map: paves }), uni], 0),
    eau: scene.pochoir([scene.toon({ map: flanc }), scene.toon({ map: onde }), uni], 0),
    pierre: scene.pochoir([scene.toon({ map: pierre }), decor, decor], 1),
    colombage: scene.pochoir([scene.toon({ map: colombage }), decor, decor], 1),
    brique: scene.pochoir([scene.toon({ map: brique }), decor, decor], 1),
    planches: scene.pochoir([scene.toon({ map: planches }), decor, decor], 1),
    rebord: new T.MeshBasicMaterial({ color: '#ffffff' }),
    tuiles: scene.pochoir(scene.toon({ map: scene.texture(256, 256, peindreTuiles(encre)), side: T.DoubleSide }), 1),
    lampe: new T.MeshBasicMaterial({ color: lanterne.couleur, fog: false }),
    flaque: new T.MeshBasicMaterial({ color: lanterne.couleur, map: halo, transparent: true, opacity: lanterne.force, blending: T.AdditiveBlending, depthWrite: false, fog: false }),
  };
  return scene.mat;
}

/** Les volumes simples, construits une fois. */
export function geometries(scene) {
  if (scene.geo) return scene.geo;
  const T = scene.T;
  const aSol = (g) => {
    g.computeBoundingBox();
    g.translate(0, -g.boundingBox.min.y, 0);
    return scene.facettes(g);
  };
  const prisme = new T.CylinderGeometry(1, 1, 1, 6);
  prisme.translate(0, -0.5, 0); // le dessus à zéro, le corps vers le bas
  scene.geo = {
    prisme: scene.facettes(prisme),
    toit: aSol(new T.ConeGeometry(1.17, 1, 6)),
    toit4: aSol(new T.ConeGeometry(1, 1, 4)),
    boite: aSol(new T.BoxGeometry(1, 1, 1)),
    pieu: aSol(new T.CylinderGeometry(0.17, 0.2, 1, 6)),
    pointe: aSol(new T.ConeGeometry(0.17, 0.3, 6)),
    tronc: aSol(new T.CylinderGeometry(0.09, 0.15, 1, 5)),
    sapin: aSol(new T.ConeGeometry(1, 1, 7)),
    lame: aSol(new T.ConeGeometry(0.05, 1, 4)),
    roche: scene.facettes(new T.IcosahedronGeometry(1, 0)),
    tonneau: aSol(new T.CylinderGeometry(0.2, 0.17, 0.44, 8)),
    buche: scene.facettes(new T.CylinderGeometry(0.07, 0.07, 0.6, 6).rotateZ(Math.PI / 2)),
    disque: new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
    ...geometriesDesToits(T),
  };
  return scene.geo;
}
