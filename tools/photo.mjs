// Photo d'un écran du jeu, sans ouvrir de fenêtre : pour juger d'un dessin ou d'une mise en page.
//   node tools/photo.mjs combat.png "?graine=demo&champions=4"
//   node tools/photo.mjs ville.png "?graine=demo&champions=4" --js "garnison.console('victoire')" --pause 1500
// Options : --js "code lancé dans la page" (plusieurs fois possible, dans l'ordre), --pause millisecondes
// avant la photo (800 par défaut), --taille 1440x900, --zone "x,y,largeur,hauteur".
// Le jeu est servi par un serveur à part, sur un port libre : la partie enregistrée n'est pas touchée.

import { ouvrirNavigateur } from './navigateur.mjs';
import { servir } from './serveur.mjs';

const [fichier, adresse = '', ...reste] = process.argv.slice(2);
if (!fichier) {
  console.error('Usage : node tools/photo.mjs fichier.png "?graine=demo&champions=4" [--js code] [--pause ms] [--taille LxH] [--zone x,y,l,h]');
  process.exit(1);
}
const options = { js: [], pause: 800, taille: '1440x900', zone: null };
for (let i = 0; i < reste.length; i += 2) {
  const nom = reste[i].replace(/^--/, '');
  if (nom === 'js') options.js.push(reste[i + 1]);
  else options[nom] = reste[i + 1];
}
const [largeur, hauteur] = options.taille.split('x').map(Number);
const serveur = await servir();
const navigateur = await ouvrirNavigateur({ largeur, hauteur });
try {
  const page = await navigateur.onglet(`http://127.0.0.1:${serveur.address().port}/${adresse}`);
  await page.attendre(`(document.querySelector('#chargement') === null || document.querySelector('#chargement').hidden) && window.garnison`, 30000);
  for (const code of options.js) {
    const resultat = await page.evaluer(code);
    if (resultat !== undefined && resultat !== null && resultat !== true) console.log(typeof resultat === 'string' ? resultat : JSON.stringify(resultat));
    await page.pause(300);
  }
  await page.pause(Number(options.pause));
  const zone = options.zone ? Object.fromEntries(options.zone.split(',').map((n, i) => [['x', 'y', 'width', 'height'][i], Number(n)])) : null;
  await page.photo(fichier, zone);
  console.log(`Photo : ${fichier}`);
  if (page.erreurs.length) console.log('Erreurs de la console :', page.erreurs.slice(0, 5));
} finally {
  await navigateur.fermer();
  serveur.close();
}
