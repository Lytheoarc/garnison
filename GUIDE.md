# Reprendre Garnison sans Claude

Ce guide est fait pour quelqu'un qui ouvre ce dossier seul, sans assistant : lancer le jeu, comprendre comment il tourne, changer quelque chose sans rien casser, et publier.

Trois autres documents le complètent :

- [`CARTE-DU-CODE.md`](CARTE-DU-CODE.md) : « où changer quoi », puis le rôle de chaque fichier, en une ligne.
- [`data/README.md`](data/README.md) : ce que contient chaque tableau de chiffres.
- [`README.md`](README.md) : la présentation du projet et le jeu à plusieurs.

## 1. Ce qu'il faut sur l'ordinateur

- **Node.js 22** ou plus récent ([nodejs.org](https://nodejs.org)). Il sert à lancer le jeu chez soi et les tests.
- Un navigateur (Chrome, Firefox, Safari, Edge).
- Un éditeur de texte. Visual Studio Code convient très bien.
- **git**, seulement pour publier.

Il n'y a rien à installer d'autre. Le jeu n'a aucune dépendance et aucune étape de compilation : les fichiers du dossier sont ceux que le navigateur lit.

## 2. Lancer le jeu

Dans un terminal ouvert sur ce dossier :

```
npm start
```

Puis ouvrir http://127.0.0.1:8765 dans le navigateur. `Ctrl+C` arrête le serveur. Une modification se voit en rechargeant la page.

- Le navigateur range la sauvegarde par adresse, port compris. `npm start -- 8766` lance le jeu sur un autre port, donc avec une autre partie : pratique pour essayer sans toucher à sa campagne.
- `?graine=demo&champions=4` à la fin de l'adresse ouvre une partie d'essai qui ne s'enregistre pas. Ajouter `&tutoriel=oui` pour y voir les conseils de la première mission.
- La touche `²` ouvre la console du jeu. `aide` liste les commandes ; `victoire` gagne le combat en cours ; `auto` fait jouer le groupe tout seul.

## 3. Les commandes

| Commande | Ce qu'elle fait |
| --- | --- |
| `npm start` | sert le jeu sur cet ordinateur |
| `npm test` | lance tous les tests (une dizaine de secondes) |
| `npm run entretien` | bilan du code : code mort, copies, styles orphelins, gros fichiers |
| `npm run carte-du-code` | remet `CARTE-DU-CODE.md` à jour après un fichier ajouté, retiré ou renommé |
| `npm run mesures` | chiffres du chargement, de la fluidité et du coût d'une action, dans un vrai navigateur |
| `node tools/photo.mjs ecran.png "?graine=demo&champions=4"` | photo d'un écran du jeu, sans ouvrir de fenêtre |
| `npm run simulation` | simule le rythme de la ville sur une campagne |
| `npm run robot` | un robot joue des campagnes entières et signale les écrans bloqués |

`npm run mesures`, la photo et un des tests ont besoin de Chrome ou de Chromium sur l'ordinateur.

## 4. Où est quoi

| Dossier | Contenu | Quand y aller |
| --- | --- | --- |
| `data/` | tous les chiffres et presque tous les textes du jeu | rééquilibrer, écrire du contenu |
| `src/core/` | les règles. Aucun affichage ici | changer ce que fait le jeu |
| `src/net/` | les sessions : partie locale, hôte, client | le jeu à plusieurs |
| `src/render/` | le dessin : plateau, 3D, personnages, icônes, sons | changer l'allure du combat |
| `src/ui/` | les écrans et les panneaux. Aucune règle ici | changer un écran |
| `styles/`, `style.css` | l'habillage, une feuille par grand écran | couleurs, tailles, mise en page |
| `tests/` | les tests automatiques | vérifier, ou comprendre une règle par l'exemple |
| `tools/` | outils hors jeu : serveur local, simulations, entretien, photos | voir le tableau des commandes |
| `vendor/`, `polices/` | three.js et les polices, recopiés tels quels | ne pas toucher |

Chaque fichier commence par un commentaire qui dit à quoi il sert. Pour le sommaire d'un gros fichier, avec les numéros de ligne : `node tools/entretien.mjs src/ui/app.js`.

## 5. Comment le jeu tourne : le trajet d'un clic

1. Le joueur clique. `src/ui/app.js` traduit le clic en **action**, un petit objet : `{ type: 'deplacer', id: 'p1', q: 4, r: 7 }`.
2. L'action part dans la **session** : `session.envoyer(action)`. En solo, c'est `src/net/session-locale.js` ; à plusieurs, l'hôte reçoit les actions de tout le monde.
3. La session appelle le **moteur** : `appliquer(etat, action, donnees)` dans `src/core/etat.js`. Il aiguille vers le combat (`combat.js`), le retour de mission (`apres-mission.js`) ou la carte du monde (`monde.js`).
4. Le moteur rend un **nouvel état** et une liste d'**événements** (« untel a bougé », « jet de dés : 4 »). Il ne modifie jamais l'état reçu. Une action interdite rend un événement `refus` avec sa raison.
5. La session prévient l'interface (`surMiseAJour` dans `app.js`) : la partie s'enregistre, le journal raconte les événements, le plateau les anime, puis `rafraichir()` redessine tous les panneaux d'après le nouvel état.

Trois règles tiennent tout le projet :

- **Une règle du jeu s'écrit dans `src/core/`**, jamais dans un écran. L'interface lit l'état et envoie des actions, rien d'autre.
- **Un chiffre s'écrit dans `data/`**, jamais dans le code.
- **Le hasard vient de l'état** (les dés à graine, `src/core/des.js`) : la même partie rejouée donne les mêmes dés. Ne jamais appeler `Math.random()` dans une règle.

## 6. Recettes

### Changer un chiffre

1. Trouver le fichier dans [`data/README.md`](data/README.md). Exemple : le prix d'une arme est dans `data/armes.tsv`, le nombre de rounds d'un combat dans `data/combat.json` (`roundsMax`).
2. Changer la valeur. Dans un `.tsv`, les colonnes sont séparées par des tabulations : garder les tabulations, ne pas mettre d'espaces à la place.
3. Lancer `npm test`. Un tableau mal rempli fait échouer un test, qui nomme le fichier et la ligne.
4. Recharger la page et regarder.

### Changer un texte

La plupart des textes sont dans `data/` : les rencontres (`rencontres.json`), les événements (`evenements.json`), le prologue et la fondation (`fondation.json`), les conseils du tutoriel (`tutoriel.json`). Les libellés des boutons et des panneaux sont dans `src/ui/`, dans le fichier de l'écran concerné. Pour retrouver une phrase vue à l'écran : chercher ses premiers mots dans tout le dossier avec l'éditeur.

Les textes de l'interface n'utilisent pas de tiret long.

### Ajouter un conseil au tutoriel

Ouvrir `data/tutoriel.json` et copier un bloc de la liste `conseils`. Lui donner un `id` neuf, un `titre`, un ou deux paragraphes dans `texte`, et une situation dans `quand` (les lignes possibles sont décrites en tête du fichier). L'ordre de la liste donne la priorité. `npm test` vérifie que le conseil est bien formé.

### Ajouter une arme, une armure, un bâtiment

Ajouter une ligne au tableau (`armes.tsv`, `armures.tsv`, `batiments.tsv`) en recopiant une ligne voisine, puis changer ses valeurs. L'`id` doit être unique, en minuscules, sans espace. La colonne `codes` relie la ligne à des règles déjà écrites (`data/README.md` les liste) : un code inventé ne fait rien tant que la règle n'existe pas dans `src/core/`. `npm test` dit ce qui manque (icône inconnue, colonne vide, renvoi vers un élément absent).

### Changer l'allure d'un personnage

Ce que porte chaque classe, chaque ennemi et chaque créature est dans `data/skins.json` (gabarit, posture, habit, tête, accessoires, couleurs). Changer une valeur, puis recharger `planche.html` : tous les personnages y sont, avec leur équipement, leurs tenues et leurs trente couleurs.

Pour que les ennemis d'un même type ne se ressemblent pas, un skin peut porter des `variantes` : une liste d'autres allures, où l'on n'écrit que ce qui change (`gabarit`, `posture`, `habit`, `tete`, `extras`). « Pillard 1 » garde l'allure du skin, « Pillard 2 » prend la première variante, et ainsi de suite, puis on recommence. Ajouter une ligne à la liste suffit ; un test refuse une pièce que le dessin ne connaît pas. En bas de `planche.html`, choisir l'ennemi pour voir ses allures défiler.

Le dessin lui-même est dans `src/render/`, une pièce par fonction :

- une arme : une fonction de plus dans `ARMES` de `attirail.js` (la poignée à l'origine, la pointe vers le haut), et sa longueur dans `PORTEES` ;
- un habit : dans `HABITS` de `corps.js`, puis ses manches et ses jambes dans `COUPES` de `personnage.js` ;
- une coiffe ou une barbe : dans `tetes.js` ; un accessoire porté : dans `accessoires.js` ;
- la façon de peindre (trait, ombres, lavis) : `encre.js`, pour tous les personnages à la fois.

Les bêtes et les monstres ont leurs fichiers (`betes.js`, `figures-monstres.js`) et se peignent avec `trace.js`.

### Changer le socle ou les déplacements des figurines

Tout est dans `data/apparence.json`, bloc `figurines`. Les durées sont en millisecondes, les angles en degrés.

- plus rapide ou plus lent : `parCase` (chaque case portée), `leve` et `repose` (soulever, reposer) ;
- plus haut : `haut`. Plus penché en voyage : `penche`. Plus de tangage à l'arrivée et sous un coup : `tangue` ;
- un socle plus épais : `socle`. Plus large : bloc `trois`, `socle` (rayon, une case fait 1 de côté), `socleMonstre`, et `socleBete` (de combien il s'allonge sous une bête) ;
- les morts, qui restent couchés sur le terrain jusqu'à la fin du combat, plus clairs ou plus sombres : `mort` ;
- des personnages qui respirent au lieu de figurines immobiles : `vie` à 1.

La forme du socle et sa terre sont dessinées dans `src/render/figurine.js`.

### Changer la création d'un personnage

- les qualités et les défauts : `data/traits.tsv`. Combien chacun en reçoit : `traits.depart` dans `data/apres-mission.json` ;
- les textes de l'écran et des cartes : `data/creation.json` ;
- les couleurs proposées : `data/skins.json`, bloc `apparence`. Une classe qui porte `"teinture": false` n'a pas de choix d'étoffe, parce que la couleur ne se verrait pas sur elle.

### Changer l'image ou la couleur d'une capacité

Dans la barre de combat et le livret de la fiche, une capacité est une plaque : sa forme, sa couleur et son petit signe disent son usage (le coup, soi et les siens, l'ennemi, le terrain, une passive).

- La couleur et le nom d'un usage, et les cibles qui le donnent : `data/apparence.json`, bloc `capacites`. L'usage se déduit des colonnes `phase` et `cible` de `capacites.tsv` : rien à écrire par capacité.
- L'image : une capacité montre le glyphe de sa colonne `icone`, peint à la teinte de son usage. Pour lui donner une vraie scène en couleur, ajouter une fonction à son identifiant dans `EMBLEMES` de `src/render/emblemes.js` (un carré de 80 unités centré sur l'origine).
- La forme et le signe de chaque usage : `USAGES` de `src/ui/plaques.js` et `styles/plaques.css`.

Les armes et les objets ont aussi leur image en couleur, dans une case (inventaire, râteliers de la fiche) : celle de `ARMES` ou `OBJETS` de `attirail.js` si elle existe, sinon le glyphe de leur colonne `icone`. `src/render/vignettes.js` les cadre tout seul.

### Changer la ville dessinée

La ville de l'après-mission est une peinture à l'encre, de nuit ou par un jour de cendre. Tout est mesuré en centimètres : un homme fait 180, et la même carte sert aux trois étapes (le camp, le village, la ville), qui la montrent de plus ou moins loin.

- Déplacer un bâtiment, un quartier, les passants : `src/render/ville/plan.js`. `PARCELLES` donne la place de chaque bâtiment (x, y, et l'étape où sa parcelle apparaît), `ANCRES` celle du nom de chaque quartier, `ETAPES` le cadre de chaque étape et la ligne de l'enceinte, au fond.
- Changer le dessin d'un bâtiment : `src/render/ville/batisses.js`, une recette par `id` de `data/batiments.tsv`, avec son niveau 1 et son niveau 2. Un bâtiment sans recette prend l'allure d'une maison. Les murs sont dans `enceinte.js`, le petit décor dans `objets.js`, les maisons des habitants dans `logis.js`.
- Ajouter un habitant ou changer sa tenue : `src/render/ville/habitants.js`. `HABITANTS` les décrit comme les skins de `data/skins.json`, `GENS_DES_BATISSES` dit qui se tient devant quel bâtiment, `PASSANTS` dans quel ordre ils arrivent.
- Changer la nuit, le jour de cendre, les lueurs : `HEURES` dans `src/render/ville/peinture.js`.
- Ce qui se lit et se clique par-dessus (noms des quartiers, marques, bouton de l'heure) : `src/ui/ville-vue.js` et `styles/ville.css`.

Pour juger du résultat sans jouer une campagne : `npm start`, nouvelle campagne, puis `victoire` dans la console du jeu.

### Changer la carte du monde

La carte est dessinée à l'encre sur un parchemin clair, que le noir mange là où le groupe ne connaît rien. Elle se dessine à partir des données : pas d'image à refaire.

- Déplacer un lieu, ajouter une route ou changer le cours d'une rivière : `data/carte-du-monde.json` (x vers l'est, y vers le sud, en lieues, la ville au centre). Un gué, un bac ou un pont doit rester sur un point du cours d'une rivière : un test le vérifie. `npm run carte` refait l'image de relecture `data/carte-du-monde.svg`.
- Changer le terrain autour d'un lieu : `terrainDesLieux` dans `data/monde.json`.
- Changer le dessin d'un relief, d'un lieu, du bourg, des sceaux, du bord brûlé : `src/ui/monde-dessin.js`. `VIGNETTES` a un dessin par lieu, `VIGNETTE_DU_GENRE` dit lequel prend chaque genre de lieu, `BOURGS` celui de la ville à ses trois étapes.
- Changer les couleurs et les épaisseurs : `styles/monde.css`, les variables en tête du fichier d'abord.
- Changer le cadrage, les étiquettes, ce qui est montré : `plan` dans `src/ui/monde.js`. `CADRE_MINI` règle de combien la carte se rapproche.

### Régler la caméra du combat et ses vues

La caméra tourne tout autour du combat : glisser avec le bouton du milieu de la souris (ou Maj + glisser), les touches Q et E, ou les quatre boutons en haut à droite de la carte (derrière le groupe, trois quarts à gauche, trois quarts à droite, dessus). La touche 0 revient près du groupe.

- Les vues : `data/apparence.json`, bloc `trois.vues.liste`. Chaque vue a un `lacet` (en degrés, compté depuis l'axe du groupe vers ses ennemis) et une `plongee`. Ajouter une ligne ajoute un bouton, sans toucher au code.
- `duree` : le temps du passage d'une vue à l'autre. `cran` : l'angle d'un appui sur Q ou E. `profil` : les personnages se montrent toujours de côté ; quand ils regardent droit vers le fond ou vers la caméra, le groupe regarde à droite et l'ennemi à gauche.
- Le code : `regarder`, `tourner` et `figurer` de `src/render/scene3d.js` ; les boutons dans `src/ui/vues.js`.

### Reprendre le style de l'interface

Trois matières, réglées une fois pour tout le jeu à la fin de `style.css` :

- le **vélin noirci** (`--velin`) pour les grandes surfaces : fiches, inventaire, feuilles de l'après-mission, fin de combat ;
- le **parchemin clair** (`--parchemin`) pour ce qui se lit vite : le bandeau du tour et les bulles ;
- la **braise** pour le bouton de l'action principale, un seul par écran.

Un portrait (`.portrait`) est un médaillon cerclé de la couleur de son joueur. Les vies sont des losanges : `vies(u)` de `src/ui/forme.js`. Une rubrique se titre en rouge (`.rubrique`, ou un `h3` dans une feuille de l'après-mission).

### Ajouter une action de jeu (du code)

1. Écrire la règle dans `src/core/` : une fonction qui reçoit l'état et l'action, et rend `{ etat, evenements }`, ou `refus(etat, 'la raison')`. Copier l'état avant de le changer : les fonctions voisines montrent comment.
2. La relier à l'aiguillage : `appliquerCombat` (`combat.js`), `appliquerApres` (`apres-mission.js`) ou `appliquerMonde` (`monde.js`).
3. **L'autoriser pour le jeu à plusieurs** : ajouter son `type` à `ACTIONS_DES_CLIENTS` dans `src/net/garde.js`, et ses champs à `CHAMPS`. Sans cela, l'action marche en solo et l'hôte la refuse à ses amis.
4. Dans l'écran, ajouter le bouton qui envoie l'action par la session.
5. Écrire un test dans `tests/`, en copiant un test voisin.

### Changer la forme de la sauvegarde

Une partie enregistrée doit rester lisible après une mise à jour. Si un champ de l'état change de nom ou de sens, ajouter une étape à la liste `ETAPES` de `src/core/migration.js` : elle reçoit une ancienne partie et la met au format du jour. Ne jamais modifier une étape existante.

## 7. Vérifier avant de publier

```
npm test
npm run entretien
```

Tous les tests doivent passer. Si le test « carte du code à jour » échoue, lancer `npm run carte-du-code`. Puis jouer quelques minutes : une mission, son retour, un tour en ville.

## 8. Publier

Le site public est le dépôt GitHub lui-même. Chaque envoi sur la branche `main` lance les tests sur GitHub, puis met le site en ligne s'ils passent.

```
git add -A
git commit -m "Ce qui a changé, en une phrase"
git push
```

L'onglet **Actions** du dépôt montre où en est la mise en ligne (deux à trois minutes). Si les tests échouent là-bas, rien n'est publié : le site garde sa version d'avant.

Pour annuler une publication, `git revert HEAD` crée un envoi qui défait le dernier, puis `git push`.

Rien de secret ne doit entrer dans le dépôt : il est public. Aucun livre de règles ni PDF non plus (voir « Règle de propriété » dans le README).

## 9. Quand quelque chose ne marche pas

| Ce qu'on voit | Où regarder |
| --- | --- |
| Page blanche, ou le chargement ne finit pas | la console du navigateur (touche F12, onglet Console) : la première ligne rouge nomme le fichier et la ligne |
| « Le port 8765 est déjà pris » | un autre serveur tourne déjà : le fermer, ou `npm start -- 8766` |
| Une modification ne se voit pas | recharger en vidant le cache (Ctrl+Maj+R, ou Cmd+Maj+R sur Mac) |
| Un panneau ne s'affiche plus, le reste marche | la console du jeu (touche `²`) : « Affichage en panne » dit lequel et pourquoi |
| Le jeu refuse un geste | le message en bas de l'écran donne la raison ; le bouton « Que faire ? » propose des sorties |
| Un test échoue | lire son message : il nomme le fichier de test, la ligne, et ce qui était attendu |
| La partie ne se charge plus après une modification | la forme de l'état a changé : voir « Changer la forme de la sauvegarde ». L'ancienne partie est gardée dans le navigateur sous la clé `garnison-combat-illisible` |
| Le jeu à plusieurs ne relie pas deux joueurs | le serveur public de PeerJS ou le réseau : essayer `?transport=onglets` dans deux onglets pour vérifier que le jeu lui-même marche |

## 10. Petit lexique du code

Le code est écrit en français. Quelques mots reviennent partout :

| Mot | Sens |
| --- | --- |
| `etat` | toute la partie à un instant : carte, combattants, campagne, dés |
| `action` | ce qu'un joueur demande : `{ type, … }` |
| `evenements` | ce qui vient de se passer, pour le journal, les sons et les animations |
| `donnees` | les tableaux de `data/`, lus au chargement |
| `regles` | les mêmes tableaux, rangés par identifiant pour le moteur |
| `session` | le lien entre l'interface et le moteur ; la même en solo et à plusieurs |
| `graine` | le texte d'où sortent tous les dés d'une campagne |
| `siege` | la place d'un joueur : un champion et ses suivants |
| `champion`, `suivant` | le personnage principal d'un joueur, et ceux qui l'accompagnent |
| `apres` | le retour de mission (blessures, expérience, butin, marché, ville) |
| `monde` | la carte du monde et le voyage |
| `refus` | la réponse du moteur à une action interdite |
| `q`, `r` | les deux coordonnées d'une case hexagonale (`src/core/hex.js`) |
