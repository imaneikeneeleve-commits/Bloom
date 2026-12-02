# Faire évoluer Bloom

Bloom n'a pas d'étape de compilation : on modifie un fichier, on le publie, c'est en ligne. Après chaque modification, pensez à la [mise à jour](guide-mise-a-jour.md) (`CACHE_VERSION`).

## Ajouter du contenu (le plus courant)

Tout est dans `content/`, au format JSON. Respectez les guillemets droits `"` et les virgules entre éléments ; un outil comme jsonlint.com permet de vérifier un fichier.

- **Cartes** (`cards.json`) : chaque carte a `id` (unique), `deck` (paquet, défini dans `decks`), `fr`, `en`, `ex` (exemple).
- **Exercices oraux** (`speaking.json`) : `id`, `skill`, `title`, `prompt`, `seconds`, `tips`, `model` (réponse modèle).
- **Exercices écrits** (`writing.json`) : `id`, `title`, `prompt`, `minWords`, `phrases` (expressions proposées au-dessus du clavier), `checklist`, `model`.
- **Terrain** (`terrain.json`) : questions sensibles, reformulations, personnages fictifs, dialogues de réunion, étapes du Jour J.
- **Histoires** (`stories.json`) : chapitres avec paragraphes, expressions à surligner et question orale.

Règle de confidentialité : les contenus sont **publics**. Utilisez des personnages et des organisations **fictifs**, jamais d'extraits d'entretiens réels ni d'informations de FIRST.

Pour un nouveau fichier de contenu : l'ajouter dans `content/index.json` et dans `ASSETS` de `sw.js`.

## Ajouter une règle au vérificateur local

`js/engines/checker.js`, tableau `RULES` : une ligne par règle.

```js
{ re: /\bmake\s+a\s+research\b/gi, msg: '« do research » (indénombrable, avec do).' },
```

## Base de données

`js/core/db.js`. Pour ajouter un magasin ou un index :

1. augmenter `DB_VERSION` (1 → 2) ;
2. ajouter une étape `2(db, tx) { ... }` dans `MIGRATIONS`.

Ne modifiez jamais une étape existante : elle a déjà tourné chez vous. Si une étape échoue, IndexedDB annule tout et l'ancienne base reste intacte. Les sauvegardes portent le numéro de schéma, et `migrateBackupData` (dans `backup.js`) adapte les anciennes.

## Ajouter un écran

1. créer `js/features/mon-ecran.js` avec une fonction `export async function render(view) { ... }` ;
2. l'ajouter dans `ROUTES` de `js/app.js` ;
3. l'ajouter dans `ASSETS` de `sw.js`.

## Tests automatiques

Sur un ordinateur avec Node.js et Playwright : `node tests/run-tests.mjs`. Ils vérifient notamment qu'aucune clé ne traîne dans le code, que chaque fichier est disponible hors connexion, que la sauvegarde fonctionne et que les mises à jour conservent les données.
