// Transport réseau : PeerJS relie les navigateurs en pair à pair (WebRTC), avec le serveur public
// de mise en relation de PeerJS. Une seule connexion par client, vers l'hôte (étoile).
// PeerJS se charge depuis un CDN, version figée et vérifiée, seulement quand on joue à plusieurs :
// le jeu seul n'en dépend pas. Les messages longs partent en morceaux (protocole.js).

import { PREFIXE_PAIR, decouper, Recolleur, lireMessageDeClient } from './protocole.js';

const URL_PEERJS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
const INTEGRITE_PEERJS = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
const DELAI_CONNEXION_MS = 15000;

let chargement = null;

/** Charge PeerJS une fois. Rend la classe Peer. */
function chargerPeerJS() {
  if (globalThis.Peer) return Promise.resolve(globalThis.Peer);
  chargement ??= new Promise((ok, ko) => {
    const script = document.createElement('script');
    script.src = URL_PEERJS;
    script.integrity = INTEGRITE_PEERJS;
    script.crossOrigin = 'anonymous';
    script.onload = () => (globalThis.Peer ? ok(globalThis.Peer) : ko(new Error('PeerJS illisible')));
    script.onerror = () => {
      chargement = null;
      ko(new Error('PeerJS ne se charge pas : vérifiez la connexion internet'));
    };
    document.head.append(script);
  });
  return chargement;
}

/**
 * Enveloppe une connexion PeerJS ouverte : même interface que la connexion en mémoire. Chez l'hôte,
 * un message illisible ou trop long est transmis comme null : il compte dans le débit du client.
 */
function envelopper(conn, pairAFermer = null) {
  const chezLHote = !pairAFermer;
  const recolleur = new Recolleur();
  const ecouteursMessage = [];
  const ecouteursFermeture = [];
  let numero = 0;
  let ouverte = true;
  const fermee = () => {
    if (!ouverte) return;
    ouverte = false;
    ecouteursFermeture.forEach((f) => f());
  };
  conn.on('data', (donnee) => {
    const m = chezLHote ? lireMessageDeClient(donnee) : recolleur.recevoir(donnee);
    if (m || chezLHote) ecouteursMessage.forEach((f) => f(m));
  });
  conn.on('close', fermee);
  conn.on('error', fermee);
  // Certains navigateurs ne signalent pas la fermeture : l'état du canal fait foi.
  conn.peerConnection?.addEventListener?.('connectionstatechange', () => {
    if (['failed', 'closed'].includes(conn.peerConnection.connectionState)) fermee();
  });
  return {
    id: conn.peer,
    get ouverte() { return ouverte; },
    envoyer(message) {
      if (!ouverte || !conn.open) return;
      numero += 1;
      try {
        for (const morceau of decouper(message, numero)) conn.send(morceau);
      } catch {
        fermee();
      }
    },
    surMessage: (f) => ecouteursMessage.push(f),
    surFermeture: (f) => ecouteursFermeture.push(f),
    fermer() {
      try { conn.close(); } catch { /* déjà fermée */ }
      pairAFermer?.destroy();
      fermee();
    },
  };
}

function erreurReseau(e) {
  const textes = {
    'unavailable-id': ['code déjà pris', 'pris'],
    'peer-unavailable': ['salon introuvable : vérifiez le code, ou l\'hôte a fermé son onglet', 'introuvable'],
    network: ['serveur de mise en relation injoignable', 'reseau'],
    'server-error': ['serveur de mise en relation injoignable', 'reseau'],
    'socket-error': ['serveur de mise en relation injoignable', 'reseau'],
    'browser-incompatible': ['navigateur sans WebRTC', 'navigateur'],
  };
  const [texte, raison] = textes[e?.type] ?? [e?.message ?? 'erreur réseau', 'autre'];
  return Object.assign(new Error(texte), { raison });
}

/**
 * L'hôte ouvre son salon : son pair prend l'identifiant garnison-CODE. Rend { code, surConnexion, fermer }.
 * Rejette avec { raison: 'pris' } si le code est déjà utilisé.
 */
export async function ouvrirSalon(code) {
  const Peer = await chargerPeerJS();
  return new Promise((ok, ko) => {
    const pair = new Peer(`${PREFIXE_PAIR}${code}`, { debug: 1 });
    const ecouteurs = [];
    let ouvert = false;
    pair.on('open', () => {
      ouvert = true;
      ok({
        code,
        surConnexion: (f) => ecouteurs.push(f),
        fermer: () => pair.destroy(),
      });
    });
    pair.on('connection', (conn) => {
      conn.on('open', () => {
        const c = envelopper(conn);
        ecouteurs.forEach((f) => f(c));
      });
    });
    pair.on('disconnected', () => {
      // Perte du serveur de mise en relation : les connexions ouvertes tiennent, on se réinscrit.
      if (!pair.destroyed) setTimeout(() => { if (!pair.destroyed) pair.reconnect(); }, 2000);
    });
    pair.on('error', (e) => {
      if (!ouvert) {
        pair.destroy();
        ko(erreurReseau(e));
      }
    });
  });
}

/** Un client rejoint le salon CODE. Rend sa connexion vers l'hôte. */
export async function rejoindre(code) {
  const Peer = await chargerPeerJS();
  return new Promise((ok, ko) => {
    const pair = new Peer({ debug: 1 });
    let fini = false;
    const echec = (erreur) => {
      if (fini) return;
      fini = true;
      pair.destroy();
      ko(erreur);
    };
    const minuterie = setTimeout(() => echec(Object.assign(new Error('pas de réponse de l\'hôte : réseau bloqué ou salon fermé'), { raison: 'delai' })), DELAI_CONNEXION_MS);
    pair.on('error', (e) => echec(erreurReseau(e)));
    pair.on('open', () => {
      const conn = pair.connect(`${PREFIXE_PAIR}${code}`, { reliable: true, serialization: 'raw' });
      conn.on('open', () => {
        if (fini) return;
        fini = true;
        clearTimeout(minuterie);
        ok(envelopper(conn, pair));
      });
      conn.on('error', (e) => echec(erreurReseau(e)));
    });
  });
}

/** Le transport réseau, sous la forme qu'attendent les sessions. */
export const transportPeerJS = { ouvrirSalon, rejoindre };
