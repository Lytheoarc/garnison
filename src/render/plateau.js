// Dessin 2D du combat sur un canvas : terrain, hauteur, ce que les capacités posent (palissade,
// barricade, brume, pièges, chausse-trappes, charges de poudre), portées, cibles d'une capacité,
// flèches de charge et de tir, personnages à la couleur de leur joueur (le champion en grand et
// cerclé, ses suivants en petit) avec leurs effets, et animations simples.
// Graphismes de travail : formes simples jusqu'au point de contrôle V1.
// Aucune règle ici : le plateau dessine ce que l'interface lui donne.

import { toutesLesCases, centre, depuisPixel, dansLaCarte, cle, coins } from '../core/hex.js';
import { joueursDuGroupe, assombrir, voile } from './couleurs.js';

// Le fond des cases selon leur type (diversité des cartes, 9 décembre).
const FONDS = {
  mur: '#9a907c', rocher: '#6a6354', ruine: '#4a4134', eau: '#2f4f66', 'eau-profonde': '#1f3a52',
  glace: '#8fa9b3', pont: '#6b5233', chemin: '#463d2d', palissade: '#2a261d',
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
  champion: '#e9d9a6',
};

const MS_PAR_CASE = 85;

/**
 * Étiquette courte de chaque personnage : l'initiale du prénom, ou le numéro d'un ennemi ;
 * deux prénoms qui commencent par la même lettre reçoivent aussi leur rang dans le groupe.
 */
export function etiquettes(etat) {
  const resultat = new Map();
  const groupe = etat.combattants.filter((u) => u.camp === 'joueurs');
  // Champion : l'initiale de son prénom (deux lettres si un autre champion a la même) ; ses
  // suivants : la même en minuscule et leur numéro (b1, b2) ; ce qu'il appelle : deux lettres.
  const champions = groupe.filter((u) => u.role === 'champion');
  const une = (u) => u.nom[0].toUpperCase();
  const deux = (u) => une(u) + (u.nom[1] ?? '').toLowerCase();
  champions.forEach((c, i) => {
    const code = champions.filter((x) => une(x) === une(c)).length === 1 ? une(c)
      : champions.filter((x) => deux(x) === deux(c)).length === 1 ? deux(c) : `${une(c)}${i + 1}`;
    resultat.set(c.id, code);
    groupe.filter((u) => u.role === 'suivant' && u.champion === c.id).forEach((u, k) => resultat.set(u.id, `${code.toLowerCase()}${k + 1}`));
  });
  for (const u of groupe.filter((x) => x.role === 'invocation')) resultat.set(u.id, (u.metier ?? u.nom).slice(0, 2));
  // Sans champion (essais) : l'initiale, numérotée si elle revient.
  const autres = groupe.filter((u) => !resultat.has(u.id));
  const initiales = autres.map(une);
  autres.forEach((u, i) => resultat.set(u.id, initiales.filter((x) => x === initiales[i]).length > 1 ? `${initiales[i]}${i + 1}` : initiales[i]));
  // Ennemis : un code court par type (A, Ar, B, Ch…), puis le numéro quand le type en a plusieurs.
  const codes = new Map();
  const pris = new Set();
  const ennemis = etat.combattants.filter((c) => c.camp === 'ennemis');
  const nombre = (u) => ennemis.filter((e) => e.archetype === u.archetype).length;
  // Le type le plus nombreux prend la lettre la plus courte.
  for (const u of [...ennemis].sort((a, b) => nombre(b) - nombre(a))) {
    if (codes.has(u.archetype)) continue;
    const mots = u.nom.replace(/\s*\d+$/, '').split(/\s+/);
    const essais = [mots[0][0], mots[0].slice(0, 2), mots[0][0] + (mots[1]?.[0] ?? ''), mots[0].slice(0, 3)].map((x) => x[0].toUpperCase() + x.slice(1).toLowerCase());
    const code = essais.find((x) => !pris.has(x)) ?? u.archetype.slice(0, 3);
    pris.add(code);
    codes.set(u.archetype, code);
  }
  for (const u of etat.combattants.filter((c) => c.camp === 'ennemis')) {
    const numero = u.nom.match(/\d+$/);
    resultat.set(u.id, `${codes.get(u.archetype)}${numero ? numero[0] : ''}`);
  }
  return resultat;
}

export class Plateau {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.taille = 14;
    this.origine = { x: 0, y: 0 };
    this.animations = [];
    // Cases signalées par les joueurs : à part des animations, elles ne retardent pas la partie.
    this.signaux = [];
    this.source = null;
    this.boucle = null;
  }

  /** Recalcule la taille des cases pour que toute la carte tienne dans le canvas. */
  ajuster(carte) {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(rect.width * ratio);
    this.canvas.height = Math.round(rect.height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const largeurUnites = Math.sqrt(3) * (carte.largeur + 0.5);
    const hauteurUnites = 1.5 * (carte.hauteur - 1) + 2;
    this.taille = Math.max(5, Math.min((rect.width - 16) / largeurUnites, (rect.height - 16) / hauteurUnites));
    const largeur = largeurUnites * this.taille;
    const hauteur = hauteurUnites * this.taille;
    this.origine = {
      x: (rect.width - largeur) / 2 + (Math.sqrt(3) / 2) * this.taille,
      y: (rect.height - hauteur) / 2 + this.taille,
    };
  }

  pixel(q, r) {
    const c = centre(q, r, this.taille);
    return { x: c.x + this.origine.x, y: c.y + this.origine.y };
  }

  /** Case sous un point du canvas (en pixels CSS), ou null hors de la carte. */
  caseSous(x, y, carte) {
    const c = depuisPixel(x - this.origine.x, y - this.origine.y, this.taille);
    return dansLaCarte(carte, c.q, c.r) ? c : null;
  }

  /** Position d'une case à l'écran (pour placer une infobulle). */
  ecran(q, r) {
    return this.pixel(q, r);
  }

  hexagone(q, r, remplissage, trait, epaisseur = 1, echelle = 1) {
    const { x, y } = this.pixel(q, r);
    const ctx = this.ctx;
    ctx.beginPath();
    coins(x, y, (this.taille - 0.5) * echelle).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    if (remplissage) { ctx.fillStyle = remplissage; ctx.fill(); }
    if (trait) { ctx.strokeStyle = trait; ctx.lineWidth = epaisseur; ctx.stroke(); }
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
    const texte = (id, mot, couleur, decalage = 0) => {
      const p = position(id);
      if (p) this.animations.push({ type: 'texte', ...p, mot, couleur, debut: maintenant + t + decalage, duree: 900 });
    };
    for (const e of evenements) {
      switch (e.type) {
        case 'deplacement': {
          const duree = e.mode === 'grappin' ? Math.max(250, e.metres * 45) : (e.chemin.length - 1) * MS_PAR_CASE;
          this.animations.push({ type: 'glisse', id: e.id, chemin: e.chemin, debut: maintenant + t, duree });
          if (e.mode === 'grappin') this.animations.push({ type: 'corde', de: e.chemin[0], vers: e.chemin.at(-1), debut: maintenant + t, duree });
          t += duree;
          break;
        }
        case 'repousse': {
          const duree = (e.chemin.length - 1) * MS_PAR_CASE;
          if (duree) this.animations.push({ type: 'glisse', id: e.cible, chemin: e.chemin, debut: maintenant + t, duree });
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
        case 'saignement': texte(e.id, 'Saigne', COULEURS.rouge); t += 300; break;
        case 'invocation': texte(e.id, 'Arrive', COULEURS.cibleOk); t += 300; break;
        case 'esquive': texte(e.id, e.ok ? 'Esquive' : 'Touché', e.ok ? COULEURS.cibleOk : COULEURS.rouge); t += 250; break;
        case 'bulle': texte(e.id, 'Bulle', COULEURS.capacite); t += 250; break;
        case 'garrot': texte(e.id, 'Garrot', COULEURS.cibleOk); t += 250; break;
        case 'soin': texte(e.id, '+1 PV', COULEURS.cibleOk); t += 200; break;
        case 'recul': texte(e.id, 'Recule', COULEURS.survol); t += 150; break;
        case 'potion': texte(e.id, `Potion ${e.de}`, COULEURS.capacite); t += 250; break;
        case 'permutation': texte(e.id, 'Permute', COULEURS.capacite); texte(e.cible, 'Permute', COULEURS.capacite); t += 300; break;
        case 'attire': {
          const duree = (e.chemin.length - 1) * MS_PAR_CASE;
          if (duree) this.animations.push({ type: 'glisse', id: e.cible, chemin: e.chemin, debut: maintenant + t, duree });
          texte(e.cible, 'Attiré', COULEURS.cibleTir);
          t += duree + 150;
          break;
        }
        case 'explosion': {
          this.animations.push({ type: 'impact', q: e.q, r: e.r, debut: maintenant + t, duree: 500 });
          t += 500;
          break;
        }
        case 'rallie': texte(e.id, 'Se reprend', COULEURS.cibleOk); t += 200; break;
        case 'retour': texte(e.id, 'Revient', COULEURS.cibleOk); t += 300; break;
        case 'terrain': t += 250; break;
        case 'tir': {
          const de = position(e.id);
          const vers = position(e.cible);
          if (de && vers) this.animations.push({ type: 'projectile', de, vers, debut: maintenant + t, duree: 280, couleur: COULEURS.cibleTir });
          t += 300;
          if (!e.toucher.ok) texte(e.cible, 'Raté', COULEURS.survol);
          else if (e.sauvegarde?.ok) texte(e.cible, 'Armure', COULEURS.survol);
          else if (!e.blesser?.ok) texte(e.cible, 'Sans effet', COULEURS.survol);
          t += 120;
          break;
        }
        case 'coup': {
          const vers = position(e.cible);
          if (vers) this.animations.push({ type: 'impact', ...vers, debut: maintenant + t, duree: 320 });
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
          if (p && t > 0) this.animations.push({ type: 'fantome', ...p, camp: u?.camp, couleur: u?.camp === 'joueurs' ? joueursDuGroupe(etat).get(u.id)?.couleur : null, debut: maintenant, duree: t });
          if (p) this.animations.push({ type: 'croix', ...p, debut: maintenant + t, duree: 900 });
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
      this.dessiner(etat, vue);
      this.boucle = this.animations.length || this.signaux.length ? requestAnimationFrame(image) : null;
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
    ctx.font = `600 ${Math.max(11, this.taille * 0.42)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.strokeText(a.nom, x, y - this.taille * 1.1);
    ctx.fillStyle = a.couleur;
    ctx.fillText(a.nom, x, y - this.taille * 1.1);
    ctx.globalAlpha = 1;
  }

  /** Position affichée d'un personnage : le long de son chemin tant qu'il glisse. */
  positionAffichee(u, maintenant) {
    // La plus ancienne glissade pas encore terminée décide de la position.
    const enCours = this.animations.filter((a) => a.type === 'glisse' && a.id === u.id).sort((a, b) => a.debut - b.debut);
    if (!enCours.length) return this.pixel(u.q, u.r);
    const a = enCours[0];
    const k = Math.min(1, Math.max(0, (maintenant - a.debut) / Math.max(1, a.duree)));
    const n = a.chemin.length - 1;
    const i = Math.min(n - 1, Math.floor(k * n));
    const f = k * n - i;
    const p0 = this.pixel(a.chemin[i].q, a.chemin[i].r);
    const p1 = this.pixel(a.chemin[Math.min(n, i + 1)].q, a.chemin[Math.min(n, i + 1)].r);
    return { x: p0.x + (p1.x - p0.x) * f, y: p0.y + (p1.y - p0.y) * f };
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
    ctx.clearRect(0, 0, rect.width, rect.height);
    const maintenant = performance.now();
    const { carte } = etat;
    const { portee = new Map(), survol = null } = vue;
    const terrain = etat.terrain ?? {};

    // Terrain
    for (const c of toutesLesCases(carte)) {
      const i = this.index(carte, c.q, c.r);
      const type = carte.types[i];
      const h = carte.h[i];
      this.hexagone(c.q, c.r, h > 0 ? COULEURS.etage : FONDS[type] ?? COULEURS.sol, COULEURS.bord);
      if (h > 0) this.hexagone(c.q, c.r, null, '#857558', 1, 0.72);
      if (type === 'arbre') this.rond(c.q, c.r, 0.45, COULEURS.arbre);
      if (type === 'roseaux') this.rond(c.q, c.r, 0.3, '#8c8f4e');
      if (type === 'pont') this.trait(c.q, c.r, '#b08a58');
      if (type === 'palissade') this.palissade(c.q, c.r);
      if (type === 'muret') this.trait(c.q, c.r, COULEURS.muret);
      if (type === 'ruine') this.gravats(c.q, c.r);
      if (carte.acces[cle(c.q, c.r)] === 'echelle') this.echelle(c.q, c.r);
    }

    // Ce que les capacités ont posé : palissades, barricades, chausse-trappes, pièges et charges
    // de poudre (pièges et charges vus des joueurs seulement)
    for (const m of terrain.murs ?? []) for (const c of m.cases) this.palissade(c.q, c.r);
    for (const m of terrain.murets ?? []) this.trait(m.q, m.r, COULEURS.planche);
    for (const c of terrain.chausse ?? []) this.chausseTrappes(c.q, c.r);
    for (const p of terrain.pieges ?? []) this.piege(p.q, p.r);
    for (const c of terrain.charges ?? []) this.chargeDePoudre(c.q, c.r);

    // Objectif secondaire à atteindre : la case marquée, tant qu'aucun allié ne l'a rejointe.
    if (etat.objectif && !etat.objectif.atteint) {
      const p = this.pixel(etat.objectif.q, etat.objectif.r);
      ctx.save();
      ctx.strokeStyle = '#e8c35a';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, this.taille * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e8c35a';
      ctx.font = `${Math.round(this.taille * 0.95)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✦', p.x, p.y + 1);
      ctx.restore();
    }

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
    for (const k of etat.objets ?? []) {
      if (k.etat === 'rentre' || k.etat === 'pille') continue;
      this.symbole(k.q, k.r, k.genre === 'coffre' ? '💰' : '📦', k.etat === 'porte' ? 0.7 : 1.1);
    }

    // Personnages
    const noms = etiquettes(etat);
    for (const u of etat.combattants) {
      if (u.etat === 'hors-de-combat' || u.etat === 'enfui') continue;
      this.personnage(u, vue, maintenant, noms.get(u.id), etat.regles, joueursDuGroupe(etat).get(u.id)?.couleur);
    }
    // La bête à abattre en mission de chasse : un cercle rouge.
    for (const u of etat.combattants.filter((k) => k.proie && k.etat !== 'hors-de-combat' && k.etat !== 'enfui')) {
      const p = this.pixel(u.q, u.r);
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = '#e0644f';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, this.taille * 0.95, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Brouillard par-dessus le terrain et les personnages : on devine à peine ce qui s'y cache.
    for (const b of terrain.brouillard ?? []) for (const c of b.cases) this.hexagone(c.q, c.r, COULEURS.brouillard, null);

    // Animations par-dessus
    for (const a of this.animations) {
      if (maintenant < a.debut) continue;
      const k = (maintenant - a.debut) / a.duree;
      if (a.type === 'projectile') this.projectile(a, k);
      else if (a.type === 'corde' && k < 1) this.corde(a);
      else if (a.type === 'impact') this.impact(a, k);
      else if (a.type === 'croix') this.croix(a, k);
      else if (a.type === 'fantome' && k < 1) this.rond(a.q, a.r, 0.6, a.couleur ?? (a.camp === 'joueurs' ? COULEURS.joueur : COULEURS.ennemi));
      else if (a.type === 'texte') this.texteFlottant(a, k);
    }
    for (const a of this.signaux) this.dessinerSignal(a, maintenant);
  }

  index(carte, q, r) {
    const ligne = r;
    const colonne = q + (r - (r & 1)) / 2;
    return ligne * carte.largeur + colonne;
  }

  /** Un symbole (caisse, coffre) au centre d'une case. */
  symbole(q, r, texte, echelle = 0.8) {
    const p = this.pixel(q, r);
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${Math.round(this.taille * echelle * 1.2)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(texte, p.x, p.y + 1);
    ctx.restore();
  }

  rond(q, r, rayon, couleur) {
    const { x, y } = this.pixel(q, r);
    this.ctx.beginPath();
    this.ctx.arc(x, y, this.taille * rayon, 0, Math.PI * 2);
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
   * ses suivants en petit, ce qu'il appelle encore plus petit, le mannequin en pointillés.
   */
  personnage(u, vue, maintenant, lettre, regles, teinte = COULEURS.joueur) {
    const ctx = this.ctx;
    const { x, y } = this.positionAffichee(u, maintenant);
    const t = this.taille;
    const fait = u.tour && (u.tour.bouge || u.tour.tire);
    const joueur = u.camp === 'joueurs';
    const couleur = joueur ? (fait ? assombrir(teinte, 0.42) : teinte) : (fait ? COULEURS.ennemiFait : COULEURS.ennemi);
    const couche = u.etat === 'a-terre' || u.etat === 'sonne';
    const rayon = !joueur ? 0.6 : u.leurre ? 0.42 : u.role === 'invocation' ? 0.4 : u.role === 'suivant' ? 0.48 : u.role === 'champion' ? 0.66 : 0.6;

    // Anneaux : sélection, cible possible, cible ou personnage touché par une capacité
    if (vue.selection === u.id) this.anneau(x, y, t * 0.86, COULEURS.selection, 2.5);
    if (vue.ciblesOk?.has(u.id)) this.anneau(x, y, t * 0.86, COULEURS.cibleOk, 2);
    if (vue.ciblesTir?.has(u.id)) this.anneau(x, y, t * 0.86, COULEURS.cibleTir, 2);
    if (vue.choix?.has(u.id)) this.anneau(x, y, t * 0.92, COULEURS.cibleTir, 3);
    if (vue.capacite?.unites?.has(u.id)) this.anneau(x, y, t * 0.9, COULEURS.capacite, 2.5);
    if (vue.capacite?.touches?.has(u.id)) this.anneau(x, y, t * 0.8, COULEURS.capacite, 1.5);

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
      ctx.font = `${Math.max(9, Math.round(t * 0.5))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      icones.forEach((icone, i) => ctx.fillText(icone, x + (i - (icones.length - 1) / 2) * t * 0.55, y - t * 0.95));
    }

    ctx.fillStyle = u.leurre ? teinte : COULEURS.texte;
    const echelle = Math.min(1, rayon / 0.6);
    ctx.font = `bold ${Math.max(8, Math.round(t * echelle * (lettre.length > 2 ? 0.42 : lettre.length > 1 ? 0.52 : 0.68)))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lettre, x, y + 1 + (couche ? t * 0.1 : 0));

    // Marques d'état
    const marque = u.fuite ? '!' : u.etat === 'sonne' ? '~' : u.etat === 'a-terre' ? '↓' : null;
    if (marque) {
      ctx.fillStyle = COULEURS.rouge;
      ctx.font = `bold ${Math.max(8, Math.round(t * 0.6))}px system-ui, sans-serif`;
      ctx.fillText(marque, x + t * 0.62, y - t * 0.55);
    }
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
    ctx.beginPath();
    ctx.arc(x, y, rayon, 0, Math.PI * 2);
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
      ctx.font = '600 12px system-ui, sans-serif';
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
    const x = p0.x + (p1.x - p0.x) * k;
    const y = p0.y + (p1.y - p0.y) * k;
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
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(22, 20, 15, 0.9)';
    const yy = y - this.taille * (1 + k * 1.2);
    ctx.strokeText(a.mot, x, yy);
    ctx.fillStyle = a.couleur;
    ctx.fillText(a.mot, x, yy);
    ctx.globalAlpha = 1;
  }
}
