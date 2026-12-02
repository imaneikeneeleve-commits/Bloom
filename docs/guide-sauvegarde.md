# Sauvegarder et restaurer

Toutes vos données (cartes, progression, textes, journal, notes, enregistrements) sont dans l'iPhone. La sauvegarde en fait une copie **chiffrée** que vous rangez où vous voulez.

## Faire une sauvegarde

1. Bloom > **Moi** > **Sauvegarder ou restaurer**.
2. Choisissez une **phrase de passe** (au moins 6 caractères ; une phrase de plusieurs mots est idéale). **Notez-la** : sans elle, la sauvegarde est illisible, et personne ne peut la récupérer.
3. Choisissez d'inclure ou non les enregistrements audio (le fichier est plus lourd avec).
4. Touchez **Exporter ma progression**. Le menu de partage d'iOS s'ouvre : choisissez **Enregistrer dans Fichiers** (iCloud Drive par exemple) ou envoyez-la-vous.

Le fichier se termine par `.bloom`. Il est chiffré (AES-GCM, clé dérivée de la phrase de passe par PBKDF2, 250 000 itérations) : sans la phrase, son contenu est illisible.

**Ne déposez jamais ce fichier dans le dépôt GitHub**, même chiffré.

## Restaurer

1. Bloom > **Moi** > **Sauvegarder ou restaurer**, rubrique **Restaurer ou changer de téléphone**.
2. Choisissez le fichier `.bloom`, saisissez la phrase de passe.
3. Bloom affiche ce que contient la sauvegarde (nombre de cartes, textes, enregistrements, date). Confirmez.

La restauration **remplace** les données actuelles de l'app par celles de la sauvegarde.

Une sauvegarde faite avec une version plus ancienne de Bloom est mise à niveau automatiquement. Une sauvegarde faite avec une version **plus récente** est refusée : mettez d'abord l'app à jour.

## Changer d'iPhone

Faites une sauvegarde sur l'ancien, installez Bloom sur le nouveau (voir le [guide iPhone](guide-iphone.md)), puis restaurez.

## Effacer ses données

Moi > **Confidentialité et données** permet d'effacer une catégorie (enregistrements, textes, journal, notes) ou tout effacer (il faut taper `EFFACER`).
