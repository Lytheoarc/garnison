# Carte du code

À lire avant d'ouvrir un fichier : elle dit où chercher, pour ne lire que ce qui sert.

- Le rôle de chaque fichier et ce qu'il exporte : plus bas, partie générée.
- Le sommaire d'un fichier, avec le numéro de ligne de chaque fonction : `node tools/entretien.mjs src/core/combat.js`. On lit ensuite seulement la plage utile.
- Les données (chiffres, tableaux, textes) : `data/README.md`.
- Le bilan de ce qui traîne (code mort, copies, CSS orphelin, réglages non lus, gros fichiers) : `npm run entretien`.
- Après avoir ajouté, retiré ou renommé un fichier ou un export : `npm run carte-du-code`. Le test `tests/entretien.test.mjs` refuse une carte périmée.

## Où changer quoi

| Pour changer | Règles (moteur) | Écran, dessin | Données |
|---|---|---|---|
| Un jet de dés, un seuil | `src/core/regles.js` | `src/ui/textes.js` (chances affichées) | `combat.json` |
| Le déroulé du combat (tours, phases, charge, tir, mêlée) | `src/core/combat.js`, lectures dans `src/core/requetes.js` | `src/ui/app.js` (barre, choix de cible), `src/ui/journal.js` | `combat.json` |
| Une capacité, un effet à durée | `src/core/capacites.js`, `src/core/effets.js` | `src/ui/fiche.js`, `src/ui/textes.js` | `capacites.tsv`, `archetypes.tsv` |
| Un ennemi, une bande, l'IA | `src/core/ia.js`, `src/core/mission.js` | `src/render/figures.js` (dessin) | `ennemis.tsv`, `bandes.json`, `skins.json` |
| Une mission, une carte de combat, un objectif | `src/core/mission.js`, `src/core/carte.js`, `src/core/objectifs.js` | `src/render/scene3d.js`, `src/render/plateau.js` | `missions.json`, `generation-cartes.json` (vérifier avec `node tools/banc-cartes.mjs`) |
| L'après-mission (blessures, expérience, exploration, marché) | `src/core/apres-mission.js`, `src/core/atouts.js`, `src/core/campagne.js` | `src/ui/apres-mission.js`, `src/ui/des-apres.js`, `src/ui/piste.js` | `apres-mission.json`, `blessures-graves.json`, `exploration.json`, `competences.tsv` |
| L'inventaire (équipement, réserve commune, prendre, ranger, donner) | `src/core/inventaire.js`, aiguillé par `src/core/apres-mission.js` | `src/ui/inventaire.js`, `styles/inventaire.css` | `armes.tsv`, `armures.tsv`, `objets.tsv`, `familiers.tsv` |
| La ville, la garnison, les recrues | `src/core/ville.js`, `src/core/nations.js` | `src/ui/ville.js`, `src/ui/ville-dessin.js`, `src/ui/ville-batisses.js` | `batiments.tsv`, `economie.json` |
| La carte du monde, le trajet, les rencontres | `src/core/monde.js` | `src/ui/monde.js`, `src/ui/monde-dessin.js` | `monde.json`, `carte-du-monde.json`, `rencontres.json` |
| Saisons, événements de ville, chronique | `src/core/saisons.js`, `src/core/evenements.js` | `src/ui/app.js` (barre des ressources) | `economie.json`, `evenements.json` |
| Le jeu à plusieurs | `src/core/sieges.js`, `src/core/renforts.js`, `src/net/` | `src/ui/salon.js` | |
| La sauvegarde, les deux emplacements, le fichier texte | `exporter`, `importer` dans `src/core/etat.js` | `src/ui/sauvegardes.js` | |
| L'écran d'accueil (menu, nouvelle campagne, sauvegardes, réglages) | | `src/ui/accueil.js`, `styles/accueil.css` | `sons.json` (musique de l'accueil) |
| L'image du combat (3D, lumière, décors, météo) | | `src/render/scene3d.js`, `src/render/trois.js` | `apparence.json` |
| Animations, textes flottants, sons des coups | | `src/render/plateau.js` | `apparence.json`, `sons.json` |
| Le socle des figurines, leur façon de se déplacer et de tomber | | `src/render/figurine.js` (formes et rythme), `figurer` dans `src/render/scene3d.js` | `apparence.json` (bloc `figurines`) |
| La création d'un personnage, les cartes du sort | `src/core/creation.js`, `personnageDe` dans `src/core/campagne.js` | `src/ui/creation.js`, `src/ui/sort.js`, `styles/creation.css`, `styles/fondation.css` | `creation.json`, `traits.tsv`, `skins.json` (bloc `apparence`) |
| Les personnages dessinés, les portraits | | `src/render/figures.js` (entrées, couleurs), `personnage.js` (du skin au personnage posé), `corps.js`, `tetes.js`, `accessoires.js`, `attirail.js` (armes), `encre.js` (la façon de peindre) ; contrôle : `planche.html` | `skins.json` |
| Les bêtes et les monstres dessinés | | `src/render/betes.js`, `src/render/figures-monstres.js`, `src/render/trace.js` | `skins.json` |
| Les plaques de capacité (forme, couleur et signe par usage), leurs images | | `src/ui/plaques.js`, `src/ui/barre.js`, `styles/plaques.css` ; images : `src/render/emblemes.js`, `src/render/vignettes.js` | `apparence.json` (bloc `capacites`), `capacites.tsv` |
| La fiche d'un personnage, les cases d'objets, le vélin noirci | | `src/ui/fiche.js`, `src/ui/objets.js` (`caseObjet`), `styles/fiches.css` | |
| La caméra du combat : tourner autour, vues rapides, personnages vus de dos | | `src/render/scene3d.js` (`regarder`, `tourner`, `figurer`), `src/ui/vues.js`, `styles/combat.css` | `apparence.json` (bloc `trois.vues`) |
| Le vélin, le parchemin clair, le bouton de braise, les médaillons, les vies | | jetons et règles communes à la fin de `style.css` ; `vies` dans `src/ui/forme.js` ; `styles/groupe.css` | |
| L'étal du marché (une case peinte par marchandise) | `src/core/ville.js`, `src/core/marche.js` | `sectionMarche` de `src/ui/apres-mission.js`, `styles/inventaire.css` | `armes.tsv`, `armures.tsv`, `objets.tsv` |
| Icônes, couleurs des joueurs | | `src/render/icones.js`, `src/render/couleurs.js` | |
| Sons et musique | | `src/render/sons.js` | `sons.json` |
| La page : écrans, boutons, rafraîchissement | | `src/ui/app.js`, `index.html` | |
| L'allure (polices, couleurs, mise en page) | | `style.css`, `styles/` | |
| Textes et mise en forme communs | | `src/ui/textes.js`, `src/ui/forme.js` (échappement, pastilles, data-action) | |
| Commandes de développement (`auto`, `victoire`) | | `src/ui/console.js` | |
| Le tutoriel de la première mission (conseils, moment où ils arrivent) | `src/core/tutoriel.js` (la situation du joueur, le conseil dû) | `src/ui/tutoriel.js`, `styles/tutoriel.css` | `tutoriel.json` |

Les rôles sont tenus : le moteur (`src/core`) ne touche jamais la page ; l'interface ne contient aucune règle et parle au moteur par une session (`src/net`).

<!-- Tout ce qui suit est écrit par `npm run carte-du-code` : ne pas le retoucher à la main. -->

## Fichiers

### Racine

- `index.html` · la page du jeu
- `package.json` · scripts npm (tests, simulation, entretien, carte du code)
- `planche.html` · planche de contrôle : tous les personnages dessinés, pour les vérifier d’un coup d’œil
- `style.css` · Styles communs de la page : couleurs, polices, les trois colonnes du combat, fiches, journal, barres et écrans · **gros**

### src/core : règles, état, IA, dés : le moteur pur, sans accès à la page

- `ameliorations.js` · Équipement évolutif : chaque arme et chaque protection a trois crans de plus
- `apres-mission.js` · Après-mission : blessures graves, expérience, progression, exploration, récompenses et revers, partage du butin et marché, puis la mission suivante · **gros**
- `arene.js` · Jeté dans l'arène (blessure grave) : un duel joué par le moteur de combat, le personnage mené par l'IA du groupe contre le champion de l'arène, sur…
- `assainir.js` · Ce qui vient d'ailleurs (un salon, un fichier donné par quelqu'un) est nettoyé avant d'entrer dans la page
- `atouts.js` · Atouts d'un personnage : ce que ses compétences, ses traits, son familier, ses séquelles et son équipement changent, en combat comme après la mission
- `autojeu.js` · Jeu automatique du groupe : l'IA joue les personnages des joueurs avec le style « joueur »
- `batisses.js` · Les bâtisses des quartiers, une fonction chacune : elle pose ses cases sur son lot, avec leurs hauteurs
- `campagne.js` · Campagne : ce qui dure d'une mission à l'autre
- `capacites.js` · Capacités des champions
- `carte.js` · Carte de combat : cases typées avec une hauteur, coûts de déplacement, ligne de vue et couvert
- `combat-capacites.js` · Résolution des capacités et des actions données par les compétences, les familiers et les objets : ce que chacune fait au combat
- `combat.js` · Moteur du combat : tours des deux camps, phases, déplacements, charges, tir, corps à corps, blessures, moral, capacités des champions et fin du combat · **gros**
- `creation.js` · Création des personnages
- `des.js` · Dés à graine
- `donnees.js` · Lecture des données du jeu : tableaux .tsv et fichiers .json du dossier data/
- `effets.js` · Effets à durée posés par les capacités : bonus et malus de caractéristiques, marque, défi, garde, riposte, entrave
- `etat.js` · État de partie
- `evenements.js` · Événements de ville et grand événement de fin de saison
- `faits.js` · Faits marquants : après chaque mission, un personnage de chaque joueur vit un moment lié à ce qui s'est passé au combat, et un dé dit s'il en tire…
- `fondation.js` · Fondation du camp : la première mission chasse les pillards des ruines
- `generation.js` · Génération des cartes de mission : l'élément propre au lieu d'abord, puis les maisons, puis les petits obstacles, et toujours un chemin entre les…
- `hex.js` · Grille hexagonale à pointe en haut
- `ia.js` · Comportements de l'IA
- `inventaire.js` · Inventaire : l'équipement de chaque personnage et la réserve commune de la garnison
- `marche.js` · Le marché et la Forge, entre deux missions : offres rares du retour, achats et ventes d'un joueur pour ses personnages, équipement amélioré, objets…
- `migration.js` · Sauvegardes d'avant : une campagne commencée avec d'anciennes règles se remet au format du jour quand on la charge
- `mission.js` · Mise en place d'une mission de combat : règles recopiées dans l'état, carte, groupe (un champion par siège de joueur et ses suivants), bande ennemie…
- `monde.js` · Carte du monde et trajet
- `monstres.js` · Monstres des traques : une créature énorme, qui annonce ses coups au sol un tour à l'avance (etat.terrain.menaces : les cases menacées), puis frappe…
- `nations.js` · Nations voisines : ce qu'apporte une nation amie (relation +2 ou plus) et ce qu'envoie une nation hostile (-2 ou moins)
- `niveaux.js` · Niveaux des personnages, de 1 à 9, en trois paliers (novice, intermédiaire, avancé)
- `noms.js` · Noms des personnages : un seul nom au départ, que le joueur change quand il veut, et un surnom qui se gagne par un exploit (data/noms.json,…
- `objectifs.js` · Objectifs de mission
- `outils-apres.js` · Outils de l'après-mission : la copie de travail d'une action, les personnages et leurs sièges, les objets par leur identifiant
- `quartiers.js` · Les quartiers en ruine : des rangées de bâtisses séparées par des rues décalées, pour casser les longues lignes de vue, une place avec ses étals, des…
- `regles.js` · Seuils de dés et chances du combat
- `rencontres.js` · Les rencontres du trajet (data/rencontres.json) : une situation, des choix, et quelqu'un qui s'avance
- `renforts.js` · Choix à la connexion et arrivée en cours de mission
- `requetes.js` · Lectures de l'état de combat, partagées par le moteur, l'IA et l'interface
- `rivaux.js` · Ennemis jurés : les chefs de bande qui survivent à un combat de mission reçoivent un nom, une marque et un avantage, gardent rancune à qui les a…
- `saisons.js` · Saisons et chronique
- `secours.js` · Secours : ce qui remet une partie en route quand plus aucun geste normal ne le peut
- `sieges.js` · Sièges de joueurs : chaque siège est un champion et ses suivants
- `tutoriel.js` · Le tutoriel : quel conseil montrer, selon où en est la partie pour un joueur
- `ville.js` · Ville et garnison : bâtiments à deux niveaux, chantiers payés sur le stock de la ville et finis au retour de la mission suivante, production à chaque…

### src/net : sessions et transports : jeu local, hôte, client

- `garde.js` · La garde du salon : ce que l'hôte accepte d'un navigateur qu'il ne connaît pas
- `horloge.js` · Minuteries qui tiennent quand l'onglet passe en arrière-plan
- `protocole.js` · Protocole du jeu à plusieurs : messages JSON entre l'hôte et chaque client, en étoile
- `session-client.js` · Session d'un client : même interface que SessionLocale pour l'interface (etat, envoyer, ecouter)
- `session-hote.js` · Session de l'hôte : même interface que SessionLocale (etat, envoyer, remplacer, ecouter), plus le salon
- `session-locale.js` · Boucle locale : l'interface envoie ses actions à la session, qui les applique dans l'ordre d'arrivée et prévient les écouteurs
- `transport-memoire.js` · Transport sans réseau, pour les tests automatiques : même interface que transport-peerjs.js
- `transport-onglets.js` · Transport entre onglets d'un même navigateur (BroadcastChannel), sans réseau ni serveur : pour l'essai automatique à deux onglets…
- `transport-peerjs.js` · Transport réseau : PeerJS relie les navigateurs en pair à pair (WebRTC), avec le serveur public de mise en relation de PeerJS

### src/render : dessin du combat (three.js et surcouche 2D), personnages, icônes, couleurs, sons

- `accessoires.js` · Ce qu'un personnage porte en plus de son habit, à l'encre illustrée : un carquois, une sacoche, des chaînes, un collier d'os, une queue de lézard
- `attirail.js` · Les armes et les objets tenus, à l'encre illustrée : chacun a sa forme et un détail d'histoire (une faveur au pommeau, une entaille par mort, une…
- `batisses3d.js` · Les bâtisses de la scène en 3D : les murs et les couleurs de chacune d'après le plan du quartier (carte.batis), les toits à deux pentes posés sur…
- `betes.js` · Les bêtes : quatre pattes aux proportions de chaque espèce, et l'araignée
- `corps.js` · Le corps d'un personnage à l'encre illustrée : son squelette posé (gabarit, posture, pose), ses jambes, ses bras, ses mains, son habit et ce qui…
- `couleurs.js` · Couleur de chaque joueur : un champion, ses suivants et ce qu'il appelle (limier, cadavre planté) partagent la même, pour voir d'un coup d'œil à qui…
- `decors3d.js` · Ce qui habille chaque case de la scène en 3D : pans de mur, portes, lanternes, lattes, caisses, tombes, arbres, herbes, tonneaux… Un type de case, un…
- `emblemes.js` · Les images des capacités, à l'encre illustrée : de petites scènes dans un carré de 80 unités centré sur l'origine
- `encre.js` · L'encre illustrée : les outils de tracé et la façon de peindre des personnages et de leurs armes
- `figures-monstres.js` · Les monstres des traques, un par un (data/monstres.json)
- `figures.js` · Figures dessinées : chaque archétype, chaque type d'ennemi et chaque créature a son personnage, peint sur un canvas 2D à partir de data/skins.json
- `figurine.js` · Tout le monde est une figurine de jeu de plateau : un personnage peint, debout sur un socle à la couleur de son camp
- `hauteurs.js` · Les hauteurs du combat, faciles à lire : une étiquette par plateau (« 4 m ») posée sur la scène, de la couleur de son liseré
- `icones.js` · Icônes dessinées : des silhouettes pleines, à l'encre, à la place des emojis
- `matieres3d.js` · Les matières et les formes de la scène en 3D : pierre, colombage, brique, planches, terre, pavés, eau, tuiles, peintes sur des canvas
- `personnage.js` · Un personnage entier à l'encre illustrée : son skin, tel que l'équipement l'habille, devient une description (gabarit, habit, tête, manches, arme…
- `plateau.js` · Dessin 2D du combat sur un canvas : terrain, hauteur, ce que les capacités posent (palissade, barricade, brume, pièges, chausse-trappes, charges de… · **gros**
- `scene3d.js` · Scène three.js du combat : le terrain en volume (cases hexagonales, étages, murs de pierre, maisons à colombages, palissades, rochers, arbres), les… · **gros**
- `sons.js` · Sons du jeu : de petits effets synthétisés avec WebAudio, sans aucun fichier son
- `tenues.js` · Ce que l'équipement change au dessin d'un personnage : sans armure, une classe de joueur n'a que son linge
- `tetes.js` · La tête d'un personnage à l'encre illustrée : le visage, les cheveux, la barbe, et ce qui la coiffe
- `trace.js` · Outils de tracé des bêtes (betes.js), des monstres (figures-monstres.js) et du mannequin (figures.js) : des formes pleines, des membres et des…
- `trois.js` · Chargement de three.js : la bibliothèque 3D (version 0.170.0, licence MIT) est rangée dans le dépôt, sous vendor/three, et vérifiée par son empreinte…
- `variantes.js` · Le hasard du décor : des nombres stables tirés d'une case ou d'une graine
- `vignettes.js` · Vignettes : l'image en couleur d'une capacité, d'une arme ou d'un objet, à l'encre illustrée, dans un carré
- `ville/batisses.js` · Les bâtisses du jeu, à l'encre : une par bâtiment de data/batiments.tsv, sous le même identifiant
- `ville/enceinte.js` · L'enceinte de la ville, toujours au fond de la vue : des piquets et une corde au camp, la palissade et sa porte, puis la muraille, ses tours et son…
- `ville/habitants.js` · Les habitants de la ville : des gens de métier et des passants, dessinés avec l'outil des personnages (src/render/figures.js) pour qu'ils aient la…
- `ville/logis.js` · Le logis : une maison paramétrée, de face (pignon) ou de côté (le toit nous fait face), à pans de bois ou en pierre, avec ou sans étage
- `ville/objets.js` · Les objets de la ville à l'encre : le camp (tentes, feu, étendard, charrette), la place (puits, étals, lanternes, brasero), le décor (sapins,…
- `ville/outils.js` · Les outils communs aux dessins de la ville à l'encre (objets.js, logis.js, batisses.js, enceinte.js) : les matières, ce qui brille par soi-même,…
- `ville/peinture.js` · La peinture de la ville à l'encre
- `ville/plan.js` · Le plan de la ville à l'encre : où se tient chaque chose
- `ville/scene.js` · La scène de la ville : de la description de l'écran (src/ui/ville.js) à la liste de ce qu'il faut peindre
- `ville/terrain.js` · Le sol de la ville à l'encre : l'herbe, le sous-bois derrière l'enceinte, la terre battue de la place et ses sentes, le pavé quand la ville est grande

### src/ui : écrans, panneaux et textes de la page

- `accueil.js` · Écran d'accueil : le titre sur la scène du combat assombrie, puis Continuer, Nouvelle campagne, Jouer à plusieurs, Sauvegardes (deux emplacements,…
- `app.js` · Point d'entrée de la page : charge les données, relie la session, le plateau, les panneaux, la barre de capacités des champions, le journal de… · **gros**
- `apres-mission.js` · Écran d'après-mission : un onglet par joueur (blessures graves, expérience et piste, choix, marché pour ses personnages), le récap pour tout le…
- `barre.js` · Barre de capacités sous la carte de combat, à la manière d'un jeu de rôle tactique : le personnage, puis une plaque par capacité, à la forme et à la…
- `console.js` · Console de développement (réservée à l'hôte une fois le réseau branché)
- `creation.js` · Création d'un personnage : sa figure en pied, son nom, sa classe, ses caractéristiques avec leur +1 et son apparence
- `deblocage.js` · Rien ne doit bloquer un joueur : ici, tout ce qui l'aide à repartir
- `des-apres.js` · Dés de l'après-mission : les jets sont déjà tirés par le moteur
- `fiche.js` · Fiche d'un personnage, ouverte d'un double clic
- `fondation.js` · Les deux écrans de la première mission (data/fondation.json, règles dans src/core/fondation.js) : le prologue, avant que quiconque agisse…
- `forme.js` · Mise en forme commune des textes courts : un titre, puis une information par pastille, chacune précédée de son icône, pour lire d'un coup d'œil
- `groupe.js` · Panneau de gauche : la carte du personnage choisi (portrait, niveau, caractéristiques, armes rangées par corps à corps et tir, protections, sac),…
- `inventaire.js` · Écran d'inventaire : chaque personnage d'un joueur, son portrait et son équipement rangé par emplacement, sur une feuille de vélin noirci
- `journal.js` · Journal de combat : rounds, tours et phases en titres
- `monde-dessin.js` · Les dessins de la carte du monde : une carte à l'encre sur un parchemin clair, que le noir mange là où le groupe n'est jamais allé
- `monde.js` · Écran de la carte du monde : une carte à l'encre sur parchemin clair (reliefs dessinés case par case, rivières, chemins, lieux, le bourg au centre)…
- `monstre.js` · L'affichage des monstres des traques : la barre en haut du combat (points de vie à crans, coup annoncé), la bulle d'une case menacée, la page de sa…
- `objets.js` · Les objets à l'écran : un nom en gras, et au survol ce que fait l'objet (arme, armure, objet divers, familier), précédé de son icône dessinée…
- `piste.js` · La piste d'expérience dessinée comme sur une feuille de bande, en trois paliers : une case par point d'expérience, cochée jusqu'à l'expérience du…
- `plaques.js` · Plaques de capacité : chaque usage (le coup, soi et les siens, l'ennemi, le terrain, une passive) a sa forme, sa couleur et son signe, et l'image de…
- `potards.js` · Les potards du son : un volume général, puis la musique, l'ambiance et les bruitages
- `salon.js` · Écran du salon : créer un salon ou en rejoindre un, voir qui est là, prendre un siège (un champion et ses suivants), et sauvegarder la campagne en…
- `sauvegardes.js` · Les deux emplacements de sauvegarde du navigateur, et le fichier texte d'une campagne
- `secours.js` · Le secours montré au joueur (src/core/secours.js) : un volontaire quand son champion est mort et que personne ne peut le remplacer, une évasion quand…
- `sort.js` · Ce que le sort réserve à chacun : une fois les personnages créés, leurs qualités et leurs défauts, tirés par le moteur (campagne.js, personnageDe),…
- `textes.js` · Textes de l'interface : états, seuils de dés avec leur chance, issue du combat, terrain
- `tutoriel.js` · Le tutoriel de la première mission : un conseil à la fois, dans un volet qui glisse depuis le bord droit de l'écran
- `ville-vue.js` · La vue de la ville à l'écran : une toile peinte à l'encre (src/render/ville/), et par-dessus ce qui se lit et se clique : le nom de la ville, le nom…
- `ville.js` · Écran de la ville, dernier temps de l'après-mission
- `vues.js` · Les vues rapides de la caméra du combat : un bouton par vue de data/apparence.json (bloc trois.vues), posé en haut à droite de la carte

### styles : feuilles de style par écran (style.css, à la racine, garde le commun)

- `accueil.css` · Écran d'accueil : le titre gothique sur la scène du combat assombrie, une brume qui passe, le menu à gauche, le sous-écran choisi à droite (nouvelle…
- `combat.css` · Ce qui se pose sur la carte de combat
- `creation.css` · Création d'un personnage : la figure en pied à gauche, les choix à droite
- `des.css` · Dés de l'après-mission (src/ui/des-apres.js) : des dés d'os sur fond sombre, points à l'encre
- `fiches.css` · Vélin noirci, cases et fiche d'un personnage (src/ui/fiche.js, src/ui/objets.js)
- `fondation.css` · La première mission : le prologue, puis la fondation du camp (src/ui/fondation.js)
- `groupe.css` · Panneau de gauche du combat (src/ui/groupe.js) : la carte du personnage choisi, puis le groupe et les ennemis, une ligne courte chacun
- `inventaire.css` · Inventaire : une feuille de vélin noirci par personnage (portrait, puis un emplacement par ligne) et la réserve commune de la garnison
- `monde.css` · Carte du monde illustrée (src/ui/monde.js, tracés de src/ui/monde-dessin.js) : une carte à l'encre sur un parchemin clair, que le noir mange là où le…
- `monstre.css` · Les traques : la barre du monstre au-dessus du plateau, son avis de prime, ses sections de fiche
- `plaques.css` · Plaques de capacité (src/ui/plaques.js) : une tuile à la forme et à la couleur de son usage, l'image peinte dedans, la pastille de l'usage en haut à…
- `tutoriel.css` · Le tutoriel de la première mission : un volet posé contre le bord droit de l'écran, qui glisse à l'arrivée d'un conseil et se replie dans un onglet…
- `ville.css` · Vue de la ville (src/ui/ville-vue.js) : une toile peinte à l'encre (src/render/ville/), de nuit ou par un jour de cendre

### tools : outils à lancer avec node : simulations, bancs d’essai, entretien

- `banc-cartes.mjs` · Banc d'essai des cartes de combat : génère des centaines de cartes par lieu avec le générateur du jeu (src/core/generation.js, réglages de…
- `dessiner-carte.mjs` · Dessine la carte du monde (data/carte-du-monde.json) en image SVG, pour la relire
- `entretien.mjs` · Entretien du code : une carte du code qui suit le code (CARTE-DU-CODE.md) et un bilan de ce qui traîne (code mort, doublons, CSS orphelin, réglages…
- `mesures.mjs` · Mesures du jeu dans un vrai navigateur (`npm run mesures`) : ce que pèse le chargement, le temps avant de pouvoir jouer, la fluidité, le coût d'une…
- `navigateur.mjs` · Un vrai navigateur sans fenêtre (Chrome ou Chromium), piloté depuis Node par le protocole DevTools, sans aucune dépendance (le WebSocket est celui de…
- `photo.mjs` · Photo d'un écran du jeu, sans ouvrir de fenêtre : pour juger d'un dessin ou d'une mise en page
- `robot.mjs` · Robot de déblocage : il joue des campagnes en ne touchant que ce que l'interface montre
- `serveur.mjs` · Petit serveur local pour jouer et essayer le jeu sans rien installer : `npm start`, puis ouvrir l'adresse affichée
- `simulation-combat.mjs` · Simulation des combats d'une mission joués par l'IA des deux côtés
- `simulation-rythme.mjs` · Simulation du rythme de la ville

### tests : tests de node --test

- `actifs.test.mjs` · Compétences, familiers, objets et armes activés dans la V2 : chaque code écrit dans les données est lu par le moteur, et les effets principaux se…
- `apparence.test.mjs` · Direction artistique : la vue inclinée du combat vise juste, et ses réglages couvrent tous les types de cases
- `apres-mission.test.mjs` · Après-mission et campagne : cinq essais au plus, tous types confondus
- `apres-v1.test.mjs` · Après la V1 : choisir son personnage dans la garnison, arrivée en cours de mission, Relais des éclaireurs, Ambassade, Murailles et effets des…
- `capacites.test.mjs` · Capacités des champions, version 2 (seize classes) : dix essais seulement pendant la construction, pour les bogues et l'équilibre
- `carte.test.mjs` · Cartes de combat : génération, coûts de passage, hauteur, ligne de vue et couvert
- `combat-coups.test.mjs` · Étape 5 · Combat, coups : tir, corps à corps par charge puis Initiative, parade, blessures, états, moral, déroute et fin du combat
- `combat-deplacements.test.mjs` · Étape 4 · Combat, déplacements : tours des deux camps, « Prêt », marche, course, charge, ligne de vue, hauteur et chutes
- `combat-ennemis.test.mjs` · Étape 6 · Combat, ennemis : comportements de l'IA, tour ennemi automatique, mission 1 complète
- `contenu.test.mjs` · Contenu écrit : événements de ville, rencontres en route et traits
- `creation.test.mjs` · Création des personnages et fondation du camp par la première mission
- `depot.test.mjs` · Garde-fous du dépôt : règle de propriété et structure minimale
- `des.test.mjs` · Dés à graine : reproductibles, dans les bornes, expressions comprises
- `donnees.test.mjs` · Cohérence des données de data/ : chaque tableau se lit et se tient avec les autres
- `entretien.test.mjs` · Entretien du code : la carte du code suit le code, et rien de mort ne traîne
- `etat.test.mjs` · État de partie : création, actions refusées, dés dans l'état, sauvegarde et boucle locale
- `figures.test.mjs` · Direction artistique : chaque personnage, chaque ennemi et chaque créature a son skin et se dessine avec son équipement
- `figurine.test.mjs` · Les figurines (src/render/figurine.js) : on les porte d'une case à l'autre, on les pousse, on les couche
- `fin-v1.test.mjs` · Fin de la V1 : cartes variées, objectifs de mission, duel, effets des bâtiments
- `forge.test.mjs` · Équipement évolutif : un objet forgé est un objet à part entière, la Forge le fait passer d'un cran au suivant, et ses effets comptent au combat
- `hex.test.mjs` · Grille hexagonale : distances, voisins, conversions, portée
- `inventaire.test.mjs` · Inventaire : prendre à la réserve, y ranger, donner à un autre personnage, au marché et en ville seulement, chacun pour ses personnages
- `monde.test.mjs` · Carte du monde et trajet : 5 essais au plus pour l'étape, tous types confondus
- `monstres.test.mjs` · Monstres des traques : les quatorze fiches se tiennent, un coup annoncé tombe sur les cases marquées un tour plus tard et pas ailleurs, une partie se…
- `navigateur.test.mjs` · Essai automatique à deux onglets : un vrai navigateur sans fenêtre (Chrome ou Chromium) ouvre le jeu deux fois, relié par le transport entre onglets…
- `outils-combat.mjs` · Outils partagés par les tests du combat : données, cartes d'essai, combats posés à la main, dés imposés
- `regles.test.mjs` · Tables du combat : seuils de dés et chances affichées au joueur
- `reseau.test.mjs` · Étape 7 · Réseau : quatre essais automatiques, sans réseau (transport en mémoire)
- `rivaux.test.mjs` · Ennemis jurés : données, puis le cycle entier d'un chef qui survit, revient, monte et tombe
- `robot.test.mjs` · Aucun écran ne bloque un joueur : le robot (tools/robot.mjs) joue en ne cliquant que sur ce que l'interface montre, avec des groupes décimés, et ne…
- `saisons.test.mjs` · Saisons, événements de ville et chronique : un seul essai automatique
- `sauvegardes.test.mjs` · Sauvegardes : deux emplacements dans le navigateur, le premier sous la clé d'avant la V2
- `tutoriel.test.mjs` · Le tutoriel de la première mission : des conseils bien formés, qui arrivent au bon moment d'une vraie partie, et un volet qui se ferme, se replie et…
- `ville.test.mjs` · Ville et garnison : la validation (la ville gagne un niveau), puis la promotion d'un suivant et le prix des recrues en vivres

### data : chiffres, tableaux et textes du jeu (le détail est dans data/README.md)

`actions.tsv`, `ameliorations.json`, `apparence.json`, `apres-mission.json`, `archetypes.tsv`, `armes.tsv`, `armures.tsv`, `bandes.json`, `batiments.tsv`, `blessures-graves.json`, `capacites.tsv`, `carte-du-monde.json`, `carte-du-monde.svg`, `combat.json`, `competences.tsv`, `creation.json`, `creatures.tsv`, `economie.json`, `ennemis.tsv`, `evenements.json`, `exploration.json`, `faits.json`, `familiers.tsv`, `fondation.json`, `generation-cartes.json`, `maximums.tsv`, `missions.json`, `monde.json`, `monstres.json`, `noms.json`, `objets.tsv`, `rencontres.json`, `rivaux.json`, `skins.json`, `sons.json`, `traits.tsv`, `tutoriel.json`
