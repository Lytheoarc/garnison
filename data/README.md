# Données du jeu (étape 2, validée)

Tous les chiffres du jeu sont ici, hors du code. Les tableaux `.tsv` s'affichent comme des tableaux sur GitHub ; les fichiers `.json` décrivent ce qui n'est pas un simple tableau. Après une modification, les tests de la mise en ligne vérifient que tout reste cohérent.

| Fichier | Contenu |
| --- | --- |
| [`archetypes.tsv`](archetypes.tsv) | profils des 11 archétypes (5 communs, 6 rares), équipement de départ, bourse, arrivée |
| [`maximums.tsv`](maximums.tsv) | maximums des caractéristiques par peuple |
| [`ennemis.tsv`](ennemis.tsv) | profils des ennemis (Brigands, Bêtes sauvages, Morts sans repos, Cultistes ; qui tient quel lieu : `monde.json`, `bandes`), comportement, coût en budget de menace, `codes` de leurs règles : `meute:1`, `charge-force:1` (au round où il charge), `grimpeur`, `peur`, `sans-peur`, `sans-seul` (pas de test seul contre plusieurs), `sans-ame` (ni effroi, ni sommation), `frenesie`, `grande` (grande cible : `combat.json`, `modificateursTir`) |
| [`bandes.json`](bandes.json) | listes des bandes ennemies : chef, héros et troupe, minimum, maximum et poids de chaque type, 15 figurines au plus, part de pertes avant la déroute (`deroute`, facultatif) |
| [`rivaux.json`](rivaux.json) | ennemis jurés : les chefs de bande qui survivent (combien à la fois, chances, absence), leurs grades et avantages (codes des compétences, menace en points), leurs noms, titres et marques par faction, la prime de leur défaite. Dans `evenements.json` : `exige.rival`, `offre.rival`, `rivalMonte` |
| [`capacites.tsv`](capacites.tsv) | les 90 capacités des quinze classes de champion, six par classe : moment, cible, portée, limite, durée, valeur, codes, effet |
| [`actions.tsv`](actions.tsv) | actions données par une compétence, un familier ou un objet (même id, colonne `archetype` : `competence`, `familier` ou `objet`), dans le même format que `capacites.tsv` ; l'élément porte alors le code `action`. Codes en plus : `tient-une-arme`, `deux-mains`, `replace`, `premier-round`, `meneur`, `hors-tour` (ne compte pas comme la capacité du tour), `consomme` (l'objet est perdu), `sonne:2:5`. `limite` 0 : à volonté |
| [`creatures.tsv`](creatures.tsv) | profils de ce qu'une capacité fait venir : le limier du veneur, le mort debout et le cadavre planté du fossoyeur |
| [`armes.tsv`](armes.tsv) | armes : prix en écus, rareté (« commune » ou seuil du test sur 2D6), portée en mètres, Force, règles, codes lus par le combat |
| [`armures.tsv`](armures.tsv) | armures et boucliers : prix, sauvegarde, règles, codes lus par le combat |
| [`batiments.tsv`](batiments.tsv) | les 39 bâtiments par palier de ville (37 dans la V1) : coûts, production par mission, effets |
| [`economie.json`](economie.json) | départ, entretien, Bois brûlé en hiver, chantiers, seuils des niveaux, fourchettes de récompense, exploration, saisons |
| [`carte-du-monde.json`](carte-du-monde.json) | les 24 lieux de la carte fixe, leurs anneaux et les routes en jours ; image : [`carte-du-monde.svg`](carte-du-monde.svg) |
| [`generation-cartes.json`](generation-cartes.json) | règles de génération des cartes de combat et réglages de chacun des 24 types de lieux (et de la ville défendue) : taille (`echelleLargeur`, `echelleProfondeur`, `variation`), éléments (`elements` : rivière et ponts, forêt, bosquets, flaques, falaises, enceinte, rangées, aqueduc, rue), types de cases (pont, chemin, roseaux) |
| [`combat.json`](combat.json) | règles chiffrées du combat : rounds, course, charge, seuils de toucher, de blesser et d'armure, coup critique, jet de blessure, déroute, fuite, chute, bonus des recrues |
| [`missions.json`](missions.json) | missions écrites à la main : la mission 1 « Ouvrir le camp » (bande ennemie, budget de menace, carte, récompense) |
| [`creation.json`](creation.json) | création d'un personnage : combien de qualités et de défauts le joueur choisit (le sort tire le reste), textes de l'écran ; les étoffes, peaux, cheveux, coupes et barbes sont dans `skins.json`, bloc `apparence` |
| [`fondation.json`](fondation.json) | fondation du camp par la première mission : prologue, places possibles et ce qu'elles donnent (`sites`, `gain`), couleurs et emblèmes de l'étendard, nom du camp tant qu'il n'est pas fondé |
| [`tutoriel.json`](tutoriel.json) | conseils de la première mission : pour chacun, la situation où il se montre (`quand`), son titre, son texte, les touches à rappeler et l'endroit de l'écran à montrer ; les libellés du volet |
| [`noms.json`](noms.json) | prénoms des recrues, et surnoms gagnés après un fait d'armes (seuils, chances et phrases) |
| [`faits.json`](faits.json) | faits marquants du retour de mission : conditions, phrases et gains tirés au hasard |
| [`monstres.json`](monstres.json) | les monstres des traques : où et à quel palier on les trouve, leur avis de prime, leurs coups annoncés au sol (forme, portée, force), les parties qui se brisent, ce qu'ils craignent, la récompense, le crâne pendu au rempart (`trophee` : cornes, crocs, bec, tetes ou ronces) ; leur profil est dans `ennemis.tsv` (faction Monstres), leur dessin dans `src/render/figures-monstres.js` |
| [`apres-mission.json`](apres-mission.json) | après-mission (étape 9) : gains d'expérience, piste d'expérience (paliers et cases de capacité), table de progression, traits de départ et moments de mission, familiers, marché, duel d'arène |
| [`blessures-graves.json`](blessures-graves.json) | la table D66 des blessures graves avec ses effets, et les séquelles qu'elle laisse |
| [`exploration.json`](exploration.json) | les lieux révélés par les séries de dés (2 à 6 dés identiques) et la table 2D6 des récompenses et revers |
| [`competences.tsv`](competences.tsv) | les 54 compétences des cinq familles : effet, codes lus par le combat, `v1` « oui » si elle est déjà active (seules celles-là sont proposées) |
| [`traits.tsv`](traits.tsv) | traits positifs et négatifs : effet, codes, `tirage` « oui » s'ils peuvent être tirés |
| [`monde.json`](monde.json) | carte du monde et trajet (étape 11) : cases par lieue, terrains, missions proposées, types de mission de la V1, paliers de quête (novice, intermédiaire, avancé : menace, renfort des ennemis, récompenses), tas de matériaux posés sur la carte, trajet (cases vides, petits combats, deux routes), petits combats |
| Garnison et Guilde (8 décembre) | `economie.json`, bloc garnison : recrues à recruter (`recruesProposees`), suivants disponibles offerts au départ (`disponiblesAuDepart`), places (`placesAuCamp`, la Caserne en ajoute) ; bloc guilde : prix en écus d'un changement de classe et de rôle. `monde.json` : `reglesSpeciales` (vue, tir, mv, par saison) et `objectifsSecondaires` (chef, rounds, intacts, point, par type de mission). `evenements.json` : `retour` et `chanceRetour`, les événements très rares du chemin du retour |
| [`evenements.json`](evenements.json) | événements de ville (53, par saison, avec leurs choix ; `requiert.classe` ou `capacite` réserve un choix à quelqu'un du groupe, nommé par `{acteur}`, et `qui: acteur` lui en donne les suites), grands événements de fin de saison (9 : au moins un par saison, clé `saison`), événements du chemin du retour (9), `negatif` (relancé par l'Hôtel de ville niveau 2), `pertes` (réduites par le Puits), milice ; clés d'effets de la ville en plus de celles de l'après-mission : recrueSaisonSuivante, recrueMarquee, desertion, endommager (+ jusqua), pourLaSaison (rarete, production, productionBatiments, boisHiver), offre (type, lieu proche ou ville, expireDans, budget, bande, siExpire), relation, payer, pertePart, milice, retirerTrait, traitPrecis, xpVille, si (condition) et qui : groupe |
| [`rencontres.json`](rencontres.json) | briques du générateur de rencontres : 62 situations par genre et par terrain. Un choix peut demander quelqu'un (`requiert` : `classe`, `capacite`, `competence`, `objet`, `peuple` ou `palier`, une seule des exigences suffit) : il s'en charge sans jet et gagne `role.xp`. Un `test` se joue sur le personnage que le groupe désigne ; `aide` : les classes du métier (+`role.bonusDuMetier`). `{acteur}` : son nom dans les textes. Effets : `trait` (positif ou negatif, gagné au retour), `qui` (tous, hasard, acteur), suites liées à la chronique (`fait`, puis `exige`), `enchaine` (la situation de genre `suite` qui suit aussitôt) |
| [`objets.tsv`](objets.tsv) | objets divers du marché (corde et grappin, porte-bonheur, cape de brume…) : prix, rareté, bâtiment qui les vend, effet, codes ; `v1` « non » : visibles au marché mais pas encore actifs |
| [`sons.json`](sons.json) | sons synthétisés (après la V1), sans fichier son : un volume par famille (`volumes` : bruitages, ambiance, musique), la recette de chaque son (`sons`) et le son joué pour chaque type d'événement (`evenements`) ; les ambiances en boucle (`ambiances` : nappes de vent et de grondement, sons épars tirés au hasard comme le corbeau, la cloche lointaine ou le craquement, avec leurs intervalles) ; la musique inventée phrase après phrase (`musique` : note de base, gamme, tempo, bourdon, règles de la mélodie) ; l'ambiance et la musique de chaque écran (`ecrans` : combat, carte du monde, après-mission et ville) ; la durée du fondu entre deux ambiances (`fondu`) |
| [`apparence.json`](apparence.json) | direction artistique (étape 12, à valider) : vue du combat par défaut (`3d`, `inclinee` ou `dessus`), polices du plateau (`polices`), palette, couleur du dessus de chaque type de case, hauteur des murs, maisons, palissades et rochers, variantes, taille des figurines, halo de torche, vignettage, fond. Le bloc `trois` règle la scène three.js : champ et plongée de la caméra, largeur vue au départ, hauteur d'un mètre d'étage, taille des personnages (champion, suivant, chef, ennemi), volumes des décors, ciel, lune, torche, brume, tons de l'ombrage ; `cache` (silhouette d'un personnage caché par un décor), `decors` (densité des accessoires, lanternes, cheminées qui fument), `miseEnScene` (secousse et gros plan d'un coup, éclats, flèches), `particules`, `saisons` (sol, sapins, feuillus, herbes, particules et neige de chaque saison) et `meteo` (une entrée par règle spéciale de mission : nuit, brouillard, pluie, boue, sol gelé). Chaque type de case doit y avoir sa couleur, chaque saison et chaque règle spéciale leur décor (un test le vérifie). Pour voir un décor : `?saison=hiver&meteo=nuit` dans l'adresse du jeu |
| [`skins.json`](skins.json) | les personnages dessinés (étape 12) : un skin par archétype, par type d'ennemi et par créature appelée (gabarit, posture, habit, tête, accessoires, couleurs, armes remplacées, phrase de caractère, allure : souffle, rythme, balancement), et les 30 variations de couleurs (`variations` : teintes et clartés des étoffes, des bêtes, peaux, cheveux). La planche [`planche.html`](../planche.html) montre tous les skins, leurs variations, les armes et les icônes. Chaque archétype, ennemi et créature doit y avoir son skin (un test le vérifie) |
| [`familiers.tsv`](familiers.tsv) | les 21 familiers : rareté, où on les trouve, codes, `v1` « oui » si leur effet est déjà actif |

## Colonnes à connaître

- **Caractéristiques** : MV mouvement, MEL mêlée, TIR tir, FOR force, ROB robustesse, PV points de vie, INI initiative, ATT attaques, SF sang-froid.
- **Coûts et productions** : « 400 B, 200 V » se lit 400 Bois et 200 Vivres. B Bois, P Pierre, F Fer, V Vivres, R Reliques.
- **icone** (armes, armures, objets, familiers) : le nom de l'icône dessinée montrée devant le nom de l'objet, au marché, dans l'inventaire et sur les fiches. Les noms possibles sont ceux de `src/render/icones.js` (la planche `planche.html` les montre tous) ; un test refuse un nom inconnu.
- **regles1 / regles2** (bâtiments) : codes lus par le jeu et la simulation. `entretien:-25` (entretien -25 %), `bonus:ferme+boulangerie:25` (+25 % à ces bâtiments), `hiver:100` (production doublée en hiver), `anneau:1` (missions d'un anneau plus loin), `troc:2:1`, `compte:2`, `garnison:10`.
- **codes** (armes et armures) : règles lues par le combat. `sauvegarde:-1` (l'armure de la cible perd un cran), `assommant` (un 2 au jet de blessure donne Sonné), `parade`, `premier` (frappe d'abord au premier round), `dernier`, `deux-mains`, `force-premier-round`, `tirs:2:9` (deux tirs à 9 m ou moins), `sans-malus`, `lente` (pas de tir après un déplacement), `recharge` (un round sur deux), `poudre`, `seule` (rien dans l'autre main), `casque`, `bouclier`, `rondache`.
- **v1** : « oui » si l'élément fait partie du contenu minimum de la V1.
- **Capacités** (`capacites.tsv`) : `depart` « oui » pour les deux du départ ; `phase` parmi `joueurs` (toute la main des joueurs), `charges`, `mouvement`, `tir`, `corps-a-corps` (au coup du champion), `passive` ; `cible` parmi `soi`, `allies` (les alliés à portée), `ennemis` (les ennemis à portée), `allie`, `ennemi`, `unite` (n'importe qui), `ennemi-contact`, `tous` (chaque ennemi au contact), `aucune` (le coup du champion, modifié), `case`, `charge` (une charge spéciale) ; `portee` en mètres (0 : la portée de l'arme) ; `limite` : rounds de recharge, `combat` pour une fois par combat, `combat:3` pour trois fois ; `duree` en rounds (0 : jusqu'à la fin du combat) ; `valeur` : le nombre propre à la capacité (bonus, seuil, mètres, Force). Codes, séparés par « ; » : `effets:stat:marque` (effets posés sur la cible), `stats:MV:INI` (caractéristiques changées de `valeur`), `etats:a-terre:sonne` (états des alliés visés), `tir` et `jet` (un tir avec l'arme ou un jet sans arme, qui doit toucher), `sans-degats` (touchée, la cible subit seulement l'effet), `toucher:1`, `tirs:2`, `force:2`, `sans-couvert`, `sans-armure`, `zone:1` et `anneau` (cases touchées autour de la case visée), `libre`, `vue`, `vu`, `mini:0`, `hors-contact`, `pres-ennemi`, `deplace` (le champion se déplace), `ombre`, `piege`, `surcout:2`, `recul:1`, `bonus:2` et `sauteur` (charge), `debout`, `tombe`, `actif`, `actifs`, `troupe`, `hors`, `soi` (le champion peut se viser), `arme`, `portee:4` et `tir-contre:-1` (passives), `mv:2`. Les effets nommés (`camoufle`, `esquive`, `bulle`, `garrot`, `provocation`…) sont décrits dans `src/core/combat.js` et `src/ui/textes.js`.

## Après-mission et campagne (étape 9)

- **Piste d'expérience** (`apres-mission.json`) : `paliers` donne les points où chaque personnage fait un jet de progression sur 2D6 (table `progression`). `casesDeCapacite` ajoute à la piste d'un champion une case juste après certains paliers (`apresLesPaliers` : 1er, 3e, 5e et 7e) ; la cocher débloque une capacité verrouillée de son choix. `ajoutees` à `true` : la case coûte un point et les paliers suivants du champion reculent d'autant (2, 3 capacité, 5, 7, 8 capacité, 10, 13, 14 capacité, 17, 20, 21 capacité, 24…) ; à `false`, elle se pose sur le point qui suit le palier sans rien décaler. Les suivants ont la piste sans cases de capacité.
- **Codes des compétences, traits, familiers, séquelles et objets**, séparés par « ; » : une caractéristique et un nombre (`MV:1`, `SF:-1`) change le profil ; les autres sont lus par le combat : `force-melee`, `force-recue-melee` (retiré à la Force des coups reçus), `critique-melee`, `critique-tir`, `blessure-melee`, `blessure-tir`, `blessure-subie`, `charge-mel`, `charge-att`, `portee` (mètres de plus au tir), `sans-couvert`, `tir-rapide`, `force-arc`, `bouge-et-tire`, `esquive-tir:5`, `pas-de-cote`, `fuite-habile:4`, `ini-escalade`, `grimpeur`, `sprint`, `relance-hdc` (Increvable), `sonne-terre` (Endurant), `releve`, `peur`, `sans-peur`, `commandement` (portée du meneur), `attaque-plusieurs`, `bouclier-attaque`, `parade-hache`, `ruines`, `fleau-toujours`, `une-main`, `stupidite`, `frenesie`, `haine`, `poursuite:2` (mètres), `pugiliste:1`, `couteaux:3` (lancers par tour), `rechargeur`, `force-poudre:1`, `jambes-solides`, `acrobate:12` (mètres), `reflexes`, `vue-nuit`, `lanterne:4` (mètres), `lueur:6` (Feu follet), `ombre:4` (Chat-ombre), `montagne:2`, `cerf:6`, `lievre`, `braise` et `sans-feu` (Salamandre), `premier-sf`, `relit-sf` ; en ville et en route : `vivres-gardes:25` (Chat de grange), `fouille:1` (Furet) ; `nuit-mel:-1` (Peur du noir, missions de nuit) ; et pour l'après-mission : `exploration`, `relance-exploration`, `lots-victoire`, `ecus-retour:D6`, `rarete`, `familiers:4`.
- **Effets des tables** (blessures graves, lieux, récompenses), lus par `src/core/apres-mission.js` : `mort`, `relances`, `stat`, `temporaire`, `tirage` et `resultats`, `sequelle`, `oeil`, `depouille`, `capture`, `arene`, `xp`, `ecus` (et `fois`), `ressource`, `objet` (et `nombre`), `lots`, `test`, `trait`, `recrue` (et `progressions`), `attente` (noté pour la ville et la carte, étapes 10 et 11), `choix`, `desEnPlus`, `marchand`, `familier`.
- **Duel d'arène** : l'adversaire est la ligne `champion-arene` de `ennemis.tsv`.
- **Marché** : colonne `vendu_par` de `armes.tsv`, `armures.tsv` et `objets.tsv` : le bâtiment qui met l'objet en vente (vide : dès le camp ; `marche` : objets rares ; `marche:2` : très rares, au niveau 2 du Marché ; `herboriste`, `chapelle`, `cabane-de-chasseur`, `poudrerie` : objets liés à une situation). Un colporteur apporte parfois un objet rare pas encore débloqué (`apres-mission.json`, `marche`).
- **Vivres** : ils ne servent qu'à recruter (`economie.json`, `garnison.vivresParRecrue` : base, archétype rare, par progression) ; la Cantine retire 25 % puis 50 % (code `recrutement`).
- **Ville (étape 10)** : `batiments.tsv` donne les coûts (`cout1`, `cout2`), la production à chaque retour (`prod1`, `prod2`), le palier où le bâtiment s'ouvre (son niveau 2 s'ouvre au niveau de ville suivant) et les codes (`garnison:10` : places de garnison). `economie.json` : `niveaux` (bâtiments et bâtiments requis par niveau), `garnison` (`placesAuCamp`, `recruesProposees` à chaque passage en ville, `suivantsParChampion`). `guilde.prix` : ce que coûte à un champion un changement de classe, aux niveaux 1 et 2 de la Guilde.

## Règles de l'économie

- Les chantiers ne sont pas limités en nombre : on lance tout ce qu'on peut payer. Un chantier dure une mission.
- Une mission réussie rapporte un montant tiré dans la fourchette de son palier de quête (`monde.json`, `paliers`) : 900 à 1 500 en novice, 1 600 à 2 500 en intermédiaire, 2 600 à 4 000 en avancé, plus 12 % par anneau au-delà du premier. Le type de mission répartit ce total entre Bois, Pierre, Fer et Vivres. Les tas chargés pendant le combat (`monde.json`, `tas`) s'y ajoutent, la moitié en cas de défaite.
- En hiver, chaque mission brûle 300 Bois pour le chauffage. Si le Bois tombe à 0, l'événement « Le froid » oblige le groupe à choisir une perte.
- Seuils : hameau 3 bâtiments ; village 6 et le Puits ; bourg 10 et l'Hôtel de ville ; ville 15 et les Murailles ; cité 18 et l'Arène.

## Équilibre du combat

Depuis le 7 décembre, chaque joueur mène un champion et ses suivants (un au premier combat). Les ennemis d'une mission forment une bande (`bandes.json`) payée sur un budget de menace (`missions.json`). Le budget est calibré pour un groupe de référence (4 champions, 4 suivants) et suit la valeur du groupe réel : un champion compte 1,5, un suivant 1. On achète le chef, les minimums de chaque type, puis des figurines tirées selon leur poids, jusqu'à 15. Une bande pleine dépense le reste du budget en remplaçant ses figurines les moins chères par de plus chères. La menace de chaque ennemi est dans `ennemis.tsv`.

Mission 1, depuis le 7 décembre : la bande « Les affamés », 290 points pour 4 champions et 4 suivants. `node tools/simulation-combat.mjs 150` joue 150 combats par effectif, l'IA menant les deux camps et le groupe utilisant les deux capacités de départ de chaque champion. Version 2 des classes (seize classes, suivants de tout archétype) :

| Champions | Groupe | Ennemis en moyenne | Victoire | Rounds en moyenne | Hors de combat dans le groupe |
| --- | --- | --- | --- | --- | --- |
| 2 | 4 | 6,1 | 75 % | 4,1 | 1,31 |
| 3 | 6 | 9,8 | 78 % | 3,9 | 2,13 |
| 4 | 8 | 13,7 | 86 % | 4,0 | 3,00 |
| 5 | 10 | 15 | 84 % | 4,1 | 3,44 |
| 6 | 12 | 15 | 97 % | 3,9 | 3,27 |

La première version des capacités donnait 75, 79, 78, 91 et 95 %. Avec les six capacités de chaque champion (`node tools/simulation-combat.mjs 100 mission-1 1 toutes`), la victoire passe à 78, 87, 84, 91 et 96 % de 2 à 6 champions (79, 92, 93, 95 et 100 % avec la première version) : la progression pèse moins qu'avant, comme voulu. L'IA du groupe laisse aux joueurs les déplacements (grappin, galerie, clignement, pirouette, bond, pas de l'ombre, permutation, repli elfique), le terrain délicat (palissade, barricade, brume) et les sacrifices (fouet, potion douteuse, pénitence partagée).

À 5 et 6 champions, la bande des affamés atteint ses 15 figurines et son meilleur équipement avant d'avoir dépensé son budget : la mission 1 reste plus facile pour un grand groupe.

### Avant le 7 décembre

Un personnage par joueur, sans suivants ni capacités ; le budget gagnait ou perdait 15 % par personnage d'écart avec l'effectif conseillé.

Mission 1, depuis le 6 décembre au soir : 112 points pour 4 personnages (85 avant, environ +30 %), un chef en armure légère, un archer affamé obligatoire, des affamés casqués pour le reste. `node tools/simulation-combat.mjs 300` joue 300 combats par effectif, l'IA menant les deux camps :

| Personnages | Ennemis | Victoire | Rounds en moyenne | Hors de combat dans le groupe |
| --- | --- | --- | --- | --- |
| 2 | 2 | 54 % | 3,5 | 0,67 |
| 3 | 4 | 84 % | 3,3 | 0,82 |
| 4 | 5 | 74 % | 3,8 | 1,36 |
| 5 | 6 | 84 % | 3,6 | 1,51 |
| 6 | 7 | 90 % | 3,4 | 1,40 |

Avec l'ancienne composition, la même simulation donnait 70, 93, 88, 96 et 95 % de victoire. Les plus longs combats vont jusqu'à 8 à 10 rounds, selon les tirages.

## Fin de la V1 (9 décembre)

- **Quartiers en ruine** (12 décembre) : `generation-cartes.json`, bloc `quartiers`. `part` : la part des missions ordinaires qui s'y jouent (0,75) ; `liste` : les dix quartiers (poids, réglages de carte et de l'élément `quartier` : rues, îlots, dix-sept sortes de bâtisses, `reperes` posés près du milieu, place, étages, passerelles). Leurs couleurs et leurs ornements sont dessinés par `src/render/batisses3d.js`. Pour en voir un en texte : `node tools/banc-cartes.mjs --voir=ruelles-2`.
- **Équipement évolutif** (12 décembre) : `ameliorations.json`. `crans` (Forge exigée, écus, Fer, Reliques), `effets` de chaque cran par famille d'objets, `butin` (chance qu'une trouvaille soit déjà forgée, par palier de quête). Les objets forgés (« hache+2 ») sont fabriqués au chargement : rien à ajouter dans `armes.tsv` ni `armures.tsv`.
- **Tenues à l'image** : `skins.json`, bloc `tenue` : ce que porte une classe sans armure, couleurs du métal et des dorures à chaque cran, capes, dessins de casque. À voir dans `planche.html`.
- **Mouvements et charges** : `combat.json`, blocs `course` (multiplicateur, distance à laquelle un ennemi empêche de courir) et `charge` (multiplicateur du mouvement, arrondi au-dessus). `generation-cartes.json`, `marche` : la hauteur franchie sans test.
- **Objectif principal de chaque type de mission** : `monde.json`, `types.<type>.but` (caisses à ramener et leur malus de mouvement, coffres et écus par coffre, bête à abattre, défense à tenir). Les règles sont dans `src/core/objectifs.js`.
- **Duel sur le trajet** : `monde.json`, bloc `duel` (arène, rounds, écus et XP du vainqueur, `refus` : multiplicateur de menace si le groupe refuse) et `trajet.poids.duel`.
- **Petits combats et duels** : tailles fixes ou fourchettes (`petitCombat.largeur`, `hauteur`, `elementsParTerrain`).
- **Effets des bâtiments de la V1** : colonnes `regles1` et `regles2` de `batiments.tsv`. Codes lus : `guet` (anneaux de plus sur la carte), `annonce` (attaque annoncée plus tôt), `relanceEvenement`, `pertes` (pourcentage), `ajout` (production d'un autre bâtiment), `lotsChasse`, `vente` (familier en vente), `remise`, `remedes`, `forge` (cran le plus haut que la Forge sait faire, voir `ameliorations.json`), `troc` (taux, lot dans `economie.json`, `lotDeTroc`), `benediction` (prix), `benedictionRelance`, `relique`, `archetype` (recrues rares), `recruesProgression`, `pieux` (Palissade), `missions` (missions proposées en plus, Relais des éclaireurs), `details` (menace des missions affichée), `relations` (nations rapprochées à chaque fin de saison, Ambassade). `apres-v1` sur un niveau : ce niveau ne se construit pas encore.
- **Nations voisines** (après la V1) : `monde.json`, `relations` : seuils « amie » et « hostile » et effets de chaque nation (recrues, production, prix, combats en route, lieux fermés, menace). Les attaques des nations hostiles sont des événements de ville (`evenements.json`, `exige.relationHostile`).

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
