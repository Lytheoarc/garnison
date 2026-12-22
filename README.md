# Garnison

Jeu de navigateur en coopération, de 2 à 6 joueurs : une garnison défend et fait grandir l'avant-poste de Krähenfurt, mission après mission, sur une carte de combat en hexagones.

- **Jouer** : https://lytheoarc.github.io/garnison/
- **Conception** : le GDD (document de conception) reste la seule référence. Toute décision prise ailleurs y est reportée.
- **Reprendre le projet seul** : [`GUIDE.md`](GUIDE.md) explique comment lancer le jeu, comment il tourne, comment le modifier et le publier, sans assistant.

## Lancer le jeu sur son ordinateur

Avec Node.js 22 ou plus récent, sans rien installer d'autre :

```
npm start
```

Puis ouvrir http://127.0.0.1:8765. Une modification se voit en rechargeant la page.

## Ce que contient le dépôt

| Dossier | Contenu |
| --- | --- |
| `index.html`, `style.css` | la page du jeu |
| `styles/` | feuilles de style à part, une par grand écran : ville, carte du monde, dés, création, fondation, tutoriel |
| `src/core/` | les règles : état de partie, dés à graine, grille hexagonale, données, carte de combat, combat, IA |
| `src/net/` | les sessions : boucle locale, hôte et client en pair à pair (PeerJS), protocole, transports |
| `src/render/` | le dessin : plateau 2D, scène 3D du combat (three.js, vérifié par empreinte), personnages dessinés, icônes, sons |
| `vendor/three/` | three.js 0.170.0 (licence MIT), recopié tel quel : le jeu n'a besoin d'aucun réseau |
| `polices/` | les polices du jeu (Alegreya, Alegreya SC, Grenze Gotisch ; licence SIL OFL) |
| `planche.html` | planche de contrôle des personnages, de leurs 30 variations de couleurs, des armes et des icônes |
| `src/ui/` | les panneaux, menus et la console de développement |
| `data/` | tous les chiffres du jeu, en tableaux modifiables sans toucher au code |
| `tools/` | outils hors jeu : serveur local, simulation du rythme de la ville et des combats, dessin de la carte du monde, banc d'essai des cartes de combat, entretien du code, navigateur sans fenêtre (photos d'écran, mesures) |
| `tests/` | tests automatiques des règles et des données |

## Jouer à plusieurs

Un joueur héberge : bouton « Jouer à plusieurs », puis « Créer un salon ». Il donne le code de 5 caractères (ou le lien) à ses amis, qui rejoignent depuis le même bouton. Chacun prend un siège, c'est-à-dire un champion et ses suivants ; les sièges libres restent à l'hôte. L'hôte calcule toute la partie dans son navigateur : s'il ferme son onglet, la partie s'arrête jusqu'à ce qu'il recharge la page, et ses amis reviennent seuls. On se parle sur Discord.

Un ami qui arrive sans personnage peut aussi en prendre un dans la garnison : un suivant disponible devient le champion d'un nouveau siège. En pleine mission, il entre par la zone de départ au tour suivant des joueurs. Pendant un combat, Alt + clic (ou la touche S) signale une case aux autres ; les pastilles du bandeau disent qui est prêt.

La liaison passe par le serveur public de PeerJS, gratuit mais sans garantie ; certains réseaux d'entreprise bloquent le pair à pair. Pour essayer à plusieurs sur un seul ordinateur, sans réseau, ajoute `?transport=onglets` à l'adresse du jeu dans deux onglets du même navigateur. La campagne s'exporte en fichier texte depuis le panneau du salon : n'importe qui peut héberger la fois suivante en le chargeant.

## Modifier les chiffres

Les tableaux de `data/` sont des fichiers `.tsv` : une ligne par élément, colonnes séparées par des tabulations. GitHub les affiche comme des tableaux. Pour les modifier, ouvre le fichier sur GitHub, clique sur le crayon, change la valeur et enregistre ; ou ouvre-le dans un tableur, puis exporte-le en « texte séparé par des tabulations ».

Les tests vérifient les données à chaque envoi : si un tableau est mal rempli, la mise en ligne s'arrête et GitHub indique la ligne fautive.

## Lancer les tests sur un ordinateur

Avec Node.js 22 ou plus récent, sans rien installer d'autre :

```
node --test
node tools/simulation-rythme.mjs
node tools/simulation-combat.mjs
```

Pour rejouer un combat précis, ajoute sa graine à l'adresse du jeu : `?graine=essai&personnages=4`.

Le banc d'essai des cartes, `node tools/banc-cartes.mjs [nombre] [lieu]`, génère des centaines de cartes de combat par lieu (300 par défaut) avec le générateur du jeu et affiche, pour chaque lieu, la part de chaque type de case, les hauteurs, la part de cases où l'on peut marcher et les cartes à problème avec leur graine (départ enfermé ou non relié, objectif inaccessible, carte presque vide ou presque bouchée) ; `--voir=graine` dessine une de ces cartes en texte.

Le test `tests/navigateur.test.mjs` ouvre le jeu dans deux onglets d'un Chrome sans fenêtre (salon, siège, « Prêt », signal). Il est ignoré si Chrome ou Chromium manque ; la variable `CHROME` donne un autre chemin. Le même navigateur sans fenêtre sert à deux outils : `npm run mesures` (poids du chargement, images par seconde, coût d'une action) et `node tools/photo.mjs ecran.png "?graine=demo&champions=4"` (photo d'un écran).

L'entretien du code, `npm run entretien`, fait en une seconde le bilan de ce qui traîne : code mort, copies d'un fichier à l'autre, styles orphelins, réglages de `data/` que le code ne lit pas, gros fichiers. `CARTE-DU-CODE.md` dit où changer quoi et le rôle de chaque fichier ; `npm run carte-du-code` la remet à jour, et un test refuse une carte périmée.

Les sons sont fabriqués par le navigateur, sans fichier : leurs réglages sont dans `data/sons.json`, et le bouton 🔊 du bandeau les coupe.

## Mise en ligne

Chaque envoi sur la branche `main` lance les tests, puis publie le site sur GitHub Pages s'ils réussissent.

## Règle de propriété

Les mécanismes de jeu sont réécrits, renommés et rééquilibrés. Aucun nom, terme, texte ou tableau n'est recopié d'un jeu existant, et aucun livre de règles ou PDF ne doit entrer dans ce dépôt. Un test le vérifie à chaque envoi.
