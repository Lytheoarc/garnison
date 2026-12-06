# Données du jeu (étape 2, validée)

Tous les chiffres du jeu sont ici, hors du code. Les tableaux `.tsv` s'affichent comme des tableaux sur GitHub ; les fichiers `.json` décrivent ce qui n'est pas un simple tableau. Après une modification, les tests de la mise en ligne vérifient que tout reste cohérent.

| Fichier | Contenu |
| --- | --- |
| [`archetypes.tsv`](archetypes.tsv) | profils des 11 archétypes (5 communs, 6 rares), équipement de départ, bourse, arrivée |
| [`maximums.tsv`](maximums.tsv) | maximums des caractéristiques par peuple |
| [`ennemis.tsv`](ennemis.tsv) | profils des Brigands et des Bêtes sauvages, comportement, coût en budget de menace |
| [`armes.tsv`](armes.tsv) | armes : prix en écus, rareté (« commune » ou seuil du test sur 2D6), portée en mètres, Force, règles, codes lus par le combat |
| [`armures.tsv`](armures.tsv) | armures et boucliers : prix, sauvegarde, règles, codes lus par le combat |
| [`batiments.tsv`](batiments.tsv) | les 39 bâtiments par palier de ville (37 dans la V1) : coûts, production par mission, effets |
| [`classes.tsv`](classes.tsv) | les 15 classes : micro-bonus, bâtiment qui l'ouvre (`d-office`, ou `chapelle:2` pour un niveau 2), palier |
| [`economie.json`](economie.json) | départ, entretien, Bois brûlé en hiver, chantiers, seuils des niveaux, fourchettes de récompense, exploration, saisons |
| [`carte-du-monde.json`](carte-du-monde.json) | les 24 lieux de la carte fixe, leurs anneaux et les routes en jours ; image : [`carte-du-monde.svg`](carte-du-monde.svg) |
| [`generation-cartes.json`](generation-cartes.json) | règles de génération des cartes de combat et réglages de chacun des 24 types de lieux |
| [`combat.json`](combat.json) | règles chiffrées du combat : rounds, course, charge, seuils de toucher, de blesser et d'armure, coup critique, jet de blessure, déroute, fuite, chute, bonus des recrues |
| [`missions.json`](missions.json) | missions écrites à la main : la mission 1 « Ouvrir le camp » (budget de menace des ennemis, carte, récompense) |
| [`noms.json`](noms.json) | prénoms et surnoms des recrues |

## Colonnes à connaître

- **Caractéristiques** : MV mouvement, MEL mêlée, TIR tir, FOR force, ROB robustesse, PV points de vie, INI initiative, ATT attaques, SF sang-froid.
- **Coûts et productions** : « 400 B, 200 V » se lit 400 Bois et 200 Vivres. B Bois, P Pierre, F Fer, V Vivres, R Reliques.
- **regles1 / regles2** (bâtiments) : codes lus par le jeu et la simulation. `entretien:-25` (entretien -25 %), `bonus:ferme+boulangerie:25` (+25 % à ces bâtiments), `hiver:100` (production doublée en hiver), `anneau:1` (missions d'un anneau plus loin), `troc:2:1`, `compte:2`, `garnison:10`.
- **codes** (armes et armures) : règles lues par le combat. `sauvegarde:-1` (l'armure de la cible perd un cran), `assommant` (un 2 au jet de blessure donne Sonné), `parade`, `premier` (frappe d'abord au premier round), `dernier`, `deux-mains`, `force-premier-round`, `tirs:2:9` (deux tirs à 9 m ou moins), `sans-malus`, `lente` (pas de tir après un déplacement), `casque`, `bouclier`, `rondache`.
- **v1** : « oui » si l'élément fait partie du contenu minimum de la V1.

## Règles de l'économie

- Les chantiers ne sont pas limités en nombre : on lance tout ce qu'on peut payer. Un chantier dure une mission.
- Une mission réussie rapporte un montant tiré entre un minimum et un maximum selon son anneau : 400 à 1 000, 500 à 1 500, 700 à 1 900, 800 à 2 400. La moyenne de chaque fourchette (700, 1 000, 1 300, 1 600) donne l'ordre de grandeur ; le jeu du groupe place le montant dans la fourchette.
- En hiver, chaque mission brûle 300 Bois pour le chauffage. Si le Bois tombe à 0, l'événement « Le froid » oblige le groupe à choisir une perte.
- Seuils : hameau 3 bâtiments ; village 6 et le Puits ; bourg 10 et l'Hôtel de ville ; ville 15 et les Murailles ; cité 18 et l'Arène.

## Équilibre du combat

Les ennemis d'une mission se paient sur un budget de menace (`missions.json`), calibré pour l'effectif conseillé et augmenté ou réduit de 15 % par personnage d'écart : le chef et les ennemis obligatoires d'abord, puis la troupe tant que le budget le permet. La menace de chaque ennemi est dans `ennemis.tsv`.

Mission 1, depuis le 6 décembre au soir : 112 points pour 4 personnages (85 avant, environ +30 %), un chef en armure légère, un archer affamé obligatoire, des affamés casqués pour le reste. `node tools/simulation-combat.mjs 300` joue 300 combats par effectif, l'IA menant les deux camps :

| Personnages | Ennemis | Victoire | Rounds en moyenne | Hors de combat dans le groupe |
| --- | --- | --- | --- | --- |
| 2 | 2 | 54 % | 3,5 | 0,67 |
| 3 | 4 | 84 % | 3,3 | 0,82 |
| 4 | 5 | 74 % | 3,8 | 1,36 |
| 5 | 6 | 84 % | 3,6 | 1,51 |
| 6 | 7 | 90 % | 3,4 | 1,40 |

Avec l'ancienne composition, la même simulation donnait 70, 93, 88, 96 et 95 % de victoire. Les plus longs combats vont jusqu'à 8 à 10 rounds, selon les tirages.

## Rythme de la ville

`node tools/simulation-rythme.mjs 3000` joue 3 000 campagnes sur le papier avec ces chiffres. Résultat avec les valeurs actuelles (missions où chaque niveau est atteint) :

| Niveau | Médiane | 1 campagne sur 10 plus rapide | 1 sur 10 plus lente |
| --- | --- | --- | --- |
| Hameau | 3 | 3 | 4 |
| Village | 6 | 5 | 6 |
| Bourg | 8 | 7 | 9 |
| Ville | 11 | 10 | 12 |
| Cité | 12 | 11 | 14 |

La cité arrive vers la 12e mission, soit 4 sessions de 2 heures ; elle est atteinte en 12 missions ou moins dans 53 % des campagnes. Sur ces 12 premières missions, le revenu moyen est d'environ 1 700 ressources par mission : 670 de récompenses (missions ratées comprises), 250 d'exploration, 750 de production. La simulation suppose un groupe raisonnable : il bâtit d'abord le bois et la pierre, garde du Bois pour l'hiver, économise pour les bâtiments requis et troque ses vivres en trop au Marché.
