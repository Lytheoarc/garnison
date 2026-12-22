# Consignes pour Claude

## Langue

Tout se fait en français : code (noms de fonctions et de variables compris quand c'est naturel), commentaires, données, messages de commit et réponses.

## Référence

Le GDD (document de conception, Claude Doc « Projet Garnison ») est la seule référence. Une décision prise dans le chat y est reportée. En début de session, Lytheo donne l'étape visée ; on lit **seulement** la section correspondante du GDD avant de coder, jamais le document entier (il est très long).

## Lire peu, lire juste

- Commencer par `CARTE-DU-CODE.md` : où changer quoi, et le rôle de chaque fichier.
- Un gros fichier ne se lit pas en entier : `node tools/entretien.mjs <fichier>` donne son sommaire avec les numéros de ligne, puis on lit la plage utile. Pour un nom précis, chercher (grep) plutôt que lire.
- Les données : `data/README.md`.
- Essayer le jeu dans le navigateur : le savoir-faire `essayer` (`.claude/skills/essayer/`). Sans le navigateur intégré : `node tools/photo.mjs` (photo d'un écran), `tools/navigateur.mjs` (piloter Chrome sans fenêtre depuis un script) et `npm run mesures` (chargement, fluidité, coût d'une action, à relancer avant et après une optimisation). Le grand ménage périodique : le savoir-faire `entretien`.

## Méthode

- Le dépôt doit rester lisible par quelqu'un qui n'a pas Claude : `GUIDE.md` (lancer, comprendre, modifier, publier) se tient à jour comme le code. Une commande, une recette ou un piège qui change s'y reporte dans la même étape.

- Une session, une étape, un test. On ne passe à l'étape suivante qu'une fois la précédente validée.
- Une idée nouvelle en cours d'étape va dans « Après la V1 » du GDD, pas dans le code.
- Les chiffres et tableaux vivent dans `data/`, jamais en dur dans le code : Lytheo doit pouvoir rééquilibrer seul.
- Pendant la construction : 5 tests au plus par étape, tous types confondus (code, équilibrage, vérifications dans le navigateur) ; une grosse session de test viendra à part (décision du 7 décembre, 17 h 41). Couper court plutôt que multiplier les essais. `node --test` doit passer avant chaque envoi.
- Une aide sert à plusieurs fichiers : on l'importe depuis sa place (`echapper` et `action` dans `src/ui/forme.js`, `refus` dans `src/core/regles.js`, `couleurSiege` dans `src/render/couleurs.js`…), on ne la recopie pas.
- Fin d'étape : `npm run entretien` (bilan en une seconde). Après un fichier ou un export ajouté, retiré ou renommé : `npm run carte-du-code`. Le test `tests/entretien.test.mjs` refuse une carte périmée, du code mort et du CSS orphelin.
- Un fichier de plus de 700 lignes qu'on retouche beaucoup se découpe par sujet, dans la même étape.
- Chaque étape validée fait l'objet d'un commit clair sur `main`. Pousser publie le site : jamais sans l'accord de Lytheo.

## Architecture (à respecter)

1. **Moteur pur** : l'état de partie est un objet sérialisable. `appliquer(etat, action)` rend un nouvel état et une liste d'événements, sans modifier l'état reçu. Aucune règle dans l'interface.
2. **Dés à graine** : le générateur de hasard vit dans l'état. Même graine, mêmes dés : une partie se sauvegarde et se rejoue à l'identique.
3. **Tout passe par une session** : l'interface parle au moteur par une session : `SessionLocale` en local, `SessionHote` ou `SessionClient` en ligne. Elles ont la même interface (`etat`, `envoyer`, `remplacer`, `ecouter`) ; seul l'hôte applique les règles, un client affiche l'état reçu.
4. **L'hôte valide** les actions dans leur ordre d'arrivée.
5. **Pas d'étape de compilation** : modules JavaScript publiés tels quels sur GitHub Pages, aucune dépendance npm. Le code tiers est rangé dans le dépôt (`vendor/three`, `polices/`), vérifié par son empreinte.
6. **Rangement** : `src/core/` (règles, état, IA, dés), `src/net/` (sessions), `src/render/` (combat en 3D avec three.js, surcouche 2D, personnages, icônes, sons), `src/ui/` (écrans, panneaux, console), `styles/` (une feuille par grand écran), `tools/` (simulations, bancs d'essai, entretien).

## Règle de propriété

Les règles s'inspirent d'un jeu de figurines existant. Rien n'en est recopié : ni nom, ni terme, ni texte, ni tableau. Tout est réécrit et renommé. Aucun PDF ni livre de règles dans le dépôt (le `.gitignore` les exclut). Le test `tests/depot.test.mjs` vérifie l'absence des termes protégés, dans tous les fichiers du dépôt (ne jamais y écrire le nom du dossier parent).

Exception décidée par Lytheo le 7 décembre (13 h 30) : les tables de blessures graves, de progression, de compétences et d'exploration restent telles qu'écrites dans le GDD, même si leur structure et leurs valeurs suivent de près celles du jeu d'origine. Les noms et les textes protégés restent interdits.

## Interface

Direction artistique de l'étape 12 : Darkest Dungeon d'abord (encre, aplats sourds, gothique), combat en vraie 3D, personnages et icônes dessinés, vraies polices ; réglages dans `data/apparence.json`. Textes de l'interface sans tiret cadratin.
