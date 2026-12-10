# Garnison

Jeu de navigateur en coopération, de 2 à 6 joueurs : une garnison défend et fait grandir l'avant-poste de Krähenfurt, mission après mission, sur une carte de combat en hexagones.

- **Jouer** : https://lytheoarc.github.io/garnison/
- **Conception** : le GDD (document de conception) reste la seule référence. Toute décision prise ailleurs y est reportée.

## Ce que contient le dépôt

| Dossier | Contenu |
| --- | --- |
| `index.html`, `style.css` | la page du jeu |
| `src/core/` | les règles : état de partie, dés à graine, grille hexagonale, données, carte de combat, combat, IA |
| `src/net/` | les sessions : boucle locale, hôte et client en pair à pair (PeerJS), protocole, transports |
| `src/render/` | le dessin 2D |
| `src/ui/` | les panneaux, menus et la console de développement |
| `data/` | tous les chiffres du jeu, en tableaux modifiables sans toucher au code |
| `tools/` | outils hors jeu : simulation du rythme de la ville, simulation des combats, dessin de la carte du monde |
| `tests/` | tests automatiques des règles et des données |

## Jouer à plusieurs

Un joueur héberge : bouton « Jouer à plusieurs », puis « Créer un salon ». Il donne le code de 5 caractères (ou le lien) à ses amis, qui rejoignent depuis le même bouton. Chacun prend un siège, c'est-à-dire un champion et ses suivants ; les sièges libres restent à l'hôte. L'hôte calcule toute la partie dans son navigateur : s'il ferme son onglet, la partie s'arrête jusqu'à ce qu'il recharge la page, et ses amis reviennent seuls. On se parle sur Discord.

La liaison passe par le serveur public de PeerJS, gratuit mais sans garantie ; certains réseaux d'entreprise bloquent le pair à pair. La campagne s'exporte en fichier texte depuis le panneau du salon : n'importe qui peut héberger la fois suivante en le chargeant.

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

## Mise en ligne

Chaque envoi sur la branche `main` lance les tests, puis publie le site sur GitHub Pages s'ils réussissent.

## Règle de propriété

Les mécanismes de jeu sont réécrits, renommés et rééquilibrés. Aucun nom, terme, texte ou tableau n'est recopié d'un jeu existant, et aucun livre de règles ou PDF ne doit entrer dans ce dépôt. Un test le vérifie à chaque envoi.
