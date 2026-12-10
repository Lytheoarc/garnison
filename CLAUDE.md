# Consignes pour Claude

## Langue

Tout se fait en français : code (noms de fonctions et de variables compris quand c'est naturel), commentaires, données, messages de commit et réponses.

## Référence

Le GDD (document de conception, Claude Doc « Projet Garnison ») est la seule référence. Une décision prise dans le chat y est reportée. En début de session, Lytheo donne l'étape visée ; on lit la section correspondante du GDD (Partie 2, « Étapes de construction ») avant de coder.

## Méthode

- Une session, une étape, un test. On ne passe à l'étape suivante qu'une fois la précédente validée.
- Une idée nouvelle en cours d'étape va dans « Après la V1 » du GDD, pas dans le code.
- Les chiffres et tableaux vivent dans `data/`, jamais en dur dans le code : Lytheo doit pouvoir rééquilibrer seul.
- Pendant la construction : 5 tests au plus par étape, tous types confondus (code, équilibrage, vérifications dans le navigateur) ; une grosse session de test viendra à part (décision du 7 décembre, 17 h 41). Couper court plutôt que multiplier les essais. `node --test` doit passer avant chaque envoi.
- Chaque étape validée fait l'objet d'un commit clair sur `main`.

## Architecture (à respecter)

1. **Moteur pur** : l'état de partie est un objet sérialisable. `appliquer(etat, action)` rend un nouvel état et une liste d'événements, sans modifier l'état reçu. Aucune règle dans l'interface.
2. **Dés à graine** : le générateur de hasard vit dans l'état. Même graine, mêmes dés : une partie se sauvegarde et se rejoue à l'identique.
3. **Tout passe par une session** : l'interface parle au moteur par une session : `SessionLocale` en local, `SessionHote` ou `SessionClient` en ligne (étape 7). Elles ont la même interface (`etat`, `envoyer`, `remplacer`, `ecouter`) ; seul l'hôte applique les règles, un client affiche l'état reçu.
4. **L'hôte valide** les actions dans leur ordre d'arrivée.
5. **Pas d'étape de compilation** : modules JavaScript publiés tels quels sur GitHub Pages, aucune dépendance npm.
6. **Rangement** : `src/core/` (règles, état, IA, dés), `src/net/` (sessions), `src/render/` (dessin 2D), `src/ui/` (panneaux, menus, console).

## Règle de propriété

Les règles s'inspirent d'un jeu de figurines existant. Rien n'en est recopié : ni nom, ni terme, ni texte, ni tableau. Tout est réécrit et renommé. Aucun PDF ni livre de règles dans le dépôt (le `.gitignore` les exclut). Le test `tests/depot.test.mjs` vérifie l'absence des termes protégés.

Exception décidée par Lytheo le 7 décembre (13 h 30) : les tables de blessures graves, de progression, de compétences et d'exploration restent telles qu'écrites dans le GDD, même si leur structure et leurs valeurs suivent de près celles du jeu d'origine. Les noms et les textes protégés restent interdits.

## Interface

Graphismes de travail (formes simples, 2D vue de dessus) jusqu'au point de contrôle V1. Textes de l'interface sans tiret cadratin.
