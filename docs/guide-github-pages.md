# Publier Bloom sur GitHub Pages

Durée : 10 minutes environ. Aucune ligne de commande n'est nécessaire.

## Avant de commencer

- Un compte GitHub. Un compte **dédié à Bloom** est recommandé : toutes les apps publiées par un même compte partagent la même adresse `https://<compte>.github.io`, et donc le même espace de stockage dans le navigateur. Un compte dédié isole Bloom.
- L'archive `bloom.zip`, décompressée sur l'ordinateur.

> GitHub Pages gratuit exige un dépôt **public**. Le code de Bloom ne contient aucune donnée personnelle et aucune clé : il peut être public. Vos données, elles, ne quittent jamais l'iPhone.

## Étapes

1. Sur github.com, cliquez sur **+** (en haut à droite), puis **New repository**.
2. Nom : `bloom`. Visibilité : **Public**. Ne cochez rien d'autre. Cliquez sur **Create repository**.
3. Sur la page du dépôt vide, cliquez sur **uploading an existing file**.
4. Ouvrez le dossier `bloom` décompressé, sélectionnez **tout son contenu** (pas le dossier lui-même) et glissez-le dans la page. Les sous-dossiers sont conservés.
5. En bas, cliquez sur **Commit changes**.
6. Allez dans **Settings**, puis **Pages** (menu de gauche).
7. Dans **Build and deployment** : Source = **Deploy from a branch**, Branch = **main**, dossier **/ (root)**. Cliquez sur **Save**.
8. Attendez 1 à 2 minutes, puis rechargez la page : l'adresse s'affiche, de la forme `https://<compte>.github.io/bloom/`.

Ouvrez cette adresse dans Safari sur l'iPhone, puis suivez le [guide d'installation sur iPhone](guide-iphone.md).

## Vérifier

- `index.html` doit être **à la racine** du dépôt (et non dans un sous-dossier `bloom/bloom/`).
- Si la page affiche une erreur 404, attendez quelques minutes : la première publication peut prendre jusqu'à 10 minutes.

## Ce qu'il ne faut jamais publier

- Les sauvegardes `.bloom`, des enregistrements, des notes de terrain, des transcriptions.
- Une clé d'API (la clé de l'IA est rangée dans Cloudflare, voir le [guide IA](guide-ia-niveau3.md)).
- Le fichier `tests/last-results.json` n'est pas sensible mais inutile ; le `.gitignore` l'exclut si vous utilisez Git.
