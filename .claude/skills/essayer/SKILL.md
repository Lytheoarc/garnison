---
name: essayer
description: Lancer Garnison dans le navigateur intégré et vérifier une modification (combat, après-mission, ville, carte du monde, salon) sans toucher à la partie sauvegardée de Lytheo, et sans dépenser de captures inutiles.
---

# Essayer Garnison dans le navigateur

## 1. Le bon serveur, la bonne adresse

- Lancer `preview_start` avec la configuration **`garnison-essais`** : port 8766, adresse http://127.0.0.1:8766. Elle est décrite dans `.claude/launch.json` du dossier parent du dépôt.
- Jamais la configuration `garnison` ni l'adresse localhost:8765 pour un essai : c'est là que vit la partie de Lytheo (le navigateur range la sauvegarde par adresse). Ne pas y naviguer avec `?graine=`, qui écraserait sa partie.
- Si le port est pris par un autre programme, ne pas l'arrêter : il n'est pas à nous.

## 2. Avant tout essai

Couper le son, puis recharger :

```js
localStorage.setItem('garnison-son', 'non'); location.reload();
```

Puis écouter les erreurs :

```js
window.__erreurs = []; addEventListener('error', (e) => __erreurs.push(e.message));
```

## 3. Mettre le jeu dans l'état voulu

- Adresse : `?graine=demo&champions=4` (nouvelle partie), `&saison=hiver&meteo=nuit` (décor forcé), `?capture=1` (seulement pour capturer la scène 3D), `?vue=dessus` ou `?vue=3d`.
- L'écran d'accueil s'ouvre sans paramètre ; `?graine=`, `?champions=`, `?capture=1` ou `?accueil=non` le sautent. Les deux emplacements de sauvegarde : `garnison.sauvegardes` dans la console du navigateur, l'accueil : `garnison.accueil`.
- Console du jeu (touche ² ou formulaire `#console-formulaire`) : `victoire` (gagne le combat), `auto` (le groupe joue seul ; `auto` de nouveau pour reprendre la main), `aide`.

```js
const f = document.getElementById('console-formulaire');
f.querySelector('input').value = 'victoire'; f.requestSubmit();
```

- Après `victoire`, le bouton « Après la mission » mène à l'après-mission ; `auto` la parcourt seule (joueurs, récap, partage, marché, ville, carte du monde, mission suivante).

## 4. Vérifier en lisant, pas en regardant

- L'état : `garnison.session.etat` (`mode` vaut `combat`, `apres` ou `carte` ; `apres.etape` ; `combattants`). Les données : `garnison.donnees`.
- Le texte de la page : `get_page_text` ou `read_page`, puis `read_console_messages` avec `onlyErrors`.
- Une capture seulement pour juger d'un dessin, avec `scale: 0.5`. Volet caché : la scène 3D sort noire, utiliser `?capture=1`.
- Un parcours complet tient en un script : `victoire`, clic sur « Après la mission », `auto`, puis relever `mode` et `apres.etape` toutes les demi-secondes et `__erreurs` à la fin.

## 4 bis. Sans le navigateur intégré

- Une photo d'un écran : `node tools/photo.mjs ecran.png "?graine=demo&champions=4" --js "code" --pause 1500`. Le jeu est servi à part, sur un port libre : la partie de Lytheo n'est pas touchée.
- Un parcours entier : un script qui importe `ouvrirNavigateur` (`tools/navigateur.mjs`) et `servir` (`tools/serveur.mjs`). Chaque onglet rend `evaluer`, `attendre`, `cliquer`, `photo`, `erreurs`. Modèle : `tests/navigateur.test.mjs`.
- Le tutoriel ne se montre pas dans une partie d'essai : ajouter `&tutoriel=oui`. Son état : `garnison.tutoriel` (`suivi.vus`, `courant`).
- Des chiffres avant et après une optimisation : `npm run mesures`.

## 5. Finir

- Un essai dans le navigateur compte parmi les 5 tests de l'étape.
- Arrêter le serveur d'essai (`preview_stop` avec son identifiant) et fermer l'onglet quand on a fini.
