# Données du jeu (étape 2)

Tous les chiffres du jeu sont ici, hors du code. Les tableaux `.tsv` s'affichent comme des tableaux sur GitHub ; les fichiers `.json` décrivent ce qui n'est pas un simple tableau. Après une modification, les tests de la mise en ligne vérifient que tout reste cohérent.

| Fichier | Contenu |
| --- | --- |
| [`archetypes.tsv`](archetypes.tsv) | profils des 11 archétypes (5 communs, 6 rares), équipement de départ, bourse, arrivée |
| [`maximums.tsv`](maximums.tsv) | maximums des caractéristiques par peuple |
| [`ennemis.tsv`](ennemis.tsv) | profils des Brigands et des Bêtes sauvages, comportement, coût en budget de menace |
| [`armes.tsv`](armes.tsv) | armes : prix en écus, rareté (« commune » ou seuil du test sur 2D6), portée en mètres, Force, règles |
| [`armures.tsv`](armures.tsv) | armures et boucliers : prix, sauvegarde, règles |
| [`batiments.tsv`](batiments.tsv) | les 44 bâtiments par palier de ville : coûts, production par mission, effets, classe ouverte |
| [`economie.json`](economie.json) | départ, entretien, chauffage, chantiers, seuils des niveaux, récompenses, exploration, saisons |
| [`carte-du-monde.json`](carte-du-monde.json) | les 24 lieux de la carte fixe, leurs anneaux et les routes en jours ; image : [`carte-du-monde.svg`](carte-du-monde.svg) |
| [`generation-cartes.json`](generation-cartes.json) | règles de génération des cartes de combat et réglages de chacun des 24 types de lieux |

## Colonnes à connaître

- **Caractéristiques** : MV mouvement, MEL mêlée, TIR tir, FOR force, ROB robustesse, PV points de vie, INI initiative, ATT attaques, SF sang-froid.
- **Coûts et productions** : « 400 B, 200 V » se lit 400 Bois et 200 Vivres. B Bois, P Pierre, F Fer, V Vivres, R Reliques, C bois de chauffage.
- **regles1 / regles2** (bâtiments) : codes lus par le jeu et la simulation. `entretien:-25` (entretien -25 %), `bonus:ferme+boulangerie:25` (+25 % à ces bâtiments), `convertit:100 B:200 C`, `chantiers:3`, `troc:2:1`, `transport:1000`, `compte:2`, `garnison:10`.
- **v1** : « oui » si l'élément fait partie du contenu minimum de la V1.

## Rythme de la ville

`node tools/simulation-rythme.mjs` joue 3 000 campagnes sur le papier avec ces chiffres. Résultat avec les valeurs actuelles (missions où chaque niveau est atteint) :

| Niveau | Médiane | 1 campagne sur 10 plus rapide | 1 sur 10 plus lente |
| --- | --- | --- | --- |
| Hameau | 3 | 3 | 4 |
| Village | 6 | 5 | 6 |
| Bourg | 8 | 7 | 9 |
| Ville | 10 | 10 | 12 |
| Cité | 12 | 11 | 14 |

La cité arrive vers la 12e mission, soit 4 sessions de 2 heures ; elle est atteinte en 12 missions ou moins dans 56 % des campagnes. Sur ces 12 premières missions, le revenu moyen est d'environ 1 700 ressources par mission : 670 de récompenses (missions ratées comprises), 250 d'exploration, 790 de production. Pour comparer, un seuil de cité à 20 bâtiments la repousse vers la 13e mission (12e à 15e pour 8 campagnes sur 10). La simulation suppose un groupe raisonnable : il bâtit d'abord le bois et la pierre, économise pour les bâtiments requis et troque ses vivres en trop au Marché.
