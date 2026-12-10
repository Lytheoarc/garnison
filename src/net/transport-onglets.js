// Transport entre onglets d'un même navigateur (BroadcastChannel), sans réseau ni serveur : pour
// l'essai automatique à deux onglets (tests/navigateur.test.mjs) et pour essayer le jeu à plusieurs
// sur une seule machine. Même interface que transport-peerjs.js. On le choisit par l'adresse de la
// page : ?transport=onglets. Les messages passent en texte, comme sur le vrai canal.

const PREFIXE = 'garnison-onglets-';
const DELAI_MS = 3000;
const HOTE = 'hote';

const nouvelId = () => Math.random().toString(36).slice(2, 10);

/** Un bout de connexion : même interface que la connexion PeerJS enveloppée. */
function connexion(canal, moi, autre, auRevoir) {
  const ecouteursMessage = [];
  const ecouteursFermeture = [];
  let ouverte = true;
  const fermee = () => {
    if (!ouverte) return;
    ouverte = false;
    auRevoir?.();
    ecouteursFermeture.forEach((f) => f());
  };
  return {
    id: autre,
    get ouverte() { return ouverte; },
    envoyer(message) {
      if (ouverte) canal.postMessage({ de: moi, a: autre, type: 'msg', texte: JSON.stringify(message) });
    },
    surMessage: (f) => ecouteursMessage.push(f),
    surFermeture: (f) => ecouteursFermeture.push(f),
    fermer() {
      if (ouverte) canal.postMessage({ de: moi, a: autre, type: 'fin' });
      fermee();
    },
    recevoir(texte) {
      if (!ouverte) return;
      const m = JSON.parse(texte);
      ecouteursMessage.forEach((f) => f(m));
    },
    fermee,
  };
}

/** L'hôte ouvre son salon. Rejette avec { raison: 'pris' } si un autre onglet le tient déjà. */
export async function ouvrirSalon(code) {
  const canal = new BroadcastChannel(PREFIXE + code);
  const pris = await new Promise((ok) => {
    const ecoute = (e) => {
      if (e.data?.type !== 'present') return;
      clearTimeout(minuterie);
      canal.removeEventListener('message', ecoute);
      ok(true);
    };
    const minuterie = setTimeout(() => {
      canal.removeEventListener('message', ecoute);
      ok(false);
    }, 200);
    canal.addEventListener('message', ecoute);
    canal.postMessage({ type: 'qui' });
  });
  if (pris) {
    canal.close();
    throw Object.assign(new Error('code déjà pris'), { raison: 'pris' });
  }
  const ecouteurs = [];
  const connexions = new Map();
  canal.addEventListener('message', (e) => {
    const d = e.data ?? {};
    if (d.type === 'qui') {
      canal.postMessage({ type: 'present' });
      return;
    }
    if (d.a !== HOTE) return;
    if (d.type === 'bonjour' && !connexions.has(d.de)) {
      const c = connexion(canal, HOTE, d.de, () => connexions.delete(d.de));
      connexions.set(d.de, c);
      canal.postMessage({ de: HOTE, a: d.de, type: 'accueil' });
      ecouteurs.forEach((f) => f(c));
    } else if (d.type === 'msg') connexions.get(d.de)?.recevoir(d.texte);
    else if (d.type === 'fin') connexions.get(d.de)?.fermee();
  });
  const toutFermer = () => [...connexions.values()].forEach((c) => c.fermer());
  addEventListener('pagehide', toutFermer);
  return {
    code,
    surConnexion: (f) => ecouteurs.push(f),
    fermer() {
      toutFermer();
      removeEventListener('pagehide', toutFermer);
      canal.close();
    },
  };
}

/** Un client rejoint le salon CODE ouvert dans un autre onglet. Rend sa connexion vers l'hôte. */
export function rejoindre(code) {
  const canal = new BroadcastChannel(PREFIXE + code);
  const moi = nouvelId();
  return new Promise((ok, ko) => {
    let c = null;
    const partir = () => c?.fermer();
    const minuterie = setTimeout(() => {
      removeEventListener('pagehide', partir);
      canal.close();
      ko(Object.assign(new Error('salon introuvable : aucun onglet ne le tient'), { raison: 'introuvable' }));
    }, DELAI_MS);
    canal.addEventListener('message', (e) => {
      const d = e.data ?? {};
      if (d.a !== moi) return;
      if (d.type === 'accueil' && !c) {
        clearTimeout(minuterie);
        c = connexion(canal, moi, HOTE, () => {
          removeEventListener('pagehide', partir);
          canal.close();
        });
        ok(c);
      } else if (d.type === 'msg') c?.recevoir(d.texte);
      else if (d.type === 'fin') c?.fermee();
    });
    addEventListener('pagehide', partir);
    canal.postMessage({ de: moi, a: HOTE, type: 'bonjour' });
  });
}

/** Le transport entre onglets, sous la forme qu'attendent les sessions. */
export const transportOnglets = { ouvrirSalon, rejoindre };
