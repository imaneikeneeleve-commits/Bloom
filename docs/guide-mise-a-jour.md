# Mettre à jour Bloom

## Côté iPhone

Quand une nouvelle version est publiée, Bloom la télécharge en arrière-plan et affiche **« Nouvelle version de Bloom disponible »** avec un bouton **Mettre à jour**. Les données ne sont pas touchées : elles sont dans IndexedDB, séparées des fichiers de l'app.

Si le message n'apparaît pas : fermez complètement l'app (balayez-la vers le haut dans le sélecteur d'apps), puis rouvrez-la, avec une connexion.

## Côté publication (pour la personne qui modifie l'app)

À chaque publication, **deux numéros** doivent changer, sinon l'iPhone garde l'ancienne version en cache :

1. `sw.js` : `const CACHE_VERSION = 'bloom-v1.0.0';` → par exemple `'bloom-v1.1.0'`.
2. `js/core/version.js` : `APP_VERSION = '1.0.0'` → `'1.1.0'` (affiché dans Moi).

Si vous ajoutez un fichier (un nouvel écran, un nouveau fichier de contenu, une image), ajoutez-le aussi à la liste `ASSETS` de `sw.js`, sinon il ne sera pas disponible hors connexion. Les tests automatiques le vérifient.

Puis sur GitHub : ouvrez le dépôt > **Add file** > **Upload files**, déposez les fichiers modifiés **au même endroit** (même dossier), et **Commit changes**. GitHub Pages republie en une à deux minutes.

## Si la structure des données change

Voir [Faire évoluer l'app](guide-evolution.md), section « Base de données ». Une mise à jour ne doit jamais supprimer de données : on ajoute une étape de migration.

## Revenir en arrière

Dans le dépôt GitHub, chaque fichier a un **historique** (bouton History). Republiez l'ancienne version du fichier, **en augmentant quand même** `CACHE_VERSION` pour que les iPhones la reçoivent.
