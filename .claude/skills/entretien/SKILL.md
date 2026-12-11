---
name: entretien
description: Grand ménage de Garnison, une fois par mois ou avant une grande étape : bilan automatique, code mort et copies retirés, gros fichiers découpés, bancs d'essai relancés, carte du code et mémoire remises à jour, le tout sans relire le code en entier.
---

# Entretien de Garnison

Le but : garder un code qu'on peut faire évoluer toute l'année en lisant peu. Les outils font le repérage ; on n'ouvre que ce qu'ils désignent.

## 1. Le bilan

`npm run entretien` (une seconde). Il donne, dans l'ordre :

| Rubrique | Que faire |
|---|---|
| Carte du code périmée | `npm run carte-du-code` |
| Exports morts, déclarations jamais relues, CSS sans trace | les retirer (le test `tests/entretien.test.mjs` les refuse) |
| Exports qui ne servent que dans leur fichier | retirer le mot `export` |
| Copies d'un fichier à l'autre | garder une seule version, l'importer ailleurs. Copie admise : `ouvrir` et `fermer` de `src/core/monde.js` et `src/core/apres-mission.js`, propres à chaque moteur |
| Réglages de `data/` que le code ne lit pas | ne rien retirer sans Lytheo : soit la règle reste à coder, soit le réglage est en trop. Les lister dans le GDD |
| Gros fichiers | découper seulement celui qu'on s'apprête à retoucher beaucoup, par sujet, sans changer son comportement |

## 2. Les bancs d'essai

- `node tools/banc-cartes.mjs` : cartes de combat à problème par lieu.
- `node tools/simulation-combat.mjs 20` : victoires, durée, pertes par effectif.
- `npm run simulation` : rythme de la ville.

On note les écarts dans le GDD ; on ne rééquilibre pas sans Lytheo.

## 3. Vérifier et ranger

1. `node --test` doit passer.
2. Un parcours rapide dans le navigateur (savoir-faire `essayer`).
3. Commit « Entretien : … » sur `main`. Pas de push sans l'accord de Lytheo.
4. Mémoire du projet (`projet-garnison.md`) : l'état en quelques lignes, sans historique.

## Économie

- Ne jamais lire un fichier en entier pour l'entretien : `node tools/entretien.mjs <fichier>` donne son sommaire avec les numéros de ligne.
- Le GDD ne se relit pas pendant l'entretien ; on y ajoute seulement les constats.
