# Bloom

Application d'entraînement à l'anglais, pensée pour une doctorante en science politique dont le terrain se déroule en anglais (entretiens, réunions, conférences, courriels). Priorité à l'oral, puis à la rédaction.

Bloom est une **PWA** : une page web qui s'installe sur l'écran d'accueil de l'iPhone depuis Safari, fonctionne hors connexion et garde toutes les données **sur l'appareil** (IndexedDB). Rien n'est envoyé à un serveur, sauf si vous activez l'IA de niveau 3, et seulement quand vous appuyez sur un bouton d'analyse.

## Ce que contient ce dossier

| Dossier ou fichier | Rôle |
|---|---|
| `index.html`, `manifest.webmanifest`, `sw.js` | Page d'entrée, fiche d'installation, Service Worker (hors connexion et mises à jour) |
| `css/app.css` | Apparence (thème clair et sombre, zones de sécurité de l'iPhone) |
| `js/core/` | Socle : base de données, sauvegarde chiffrée, audio, réglages, interface |
| `js/engines/` | Répétition espacée, session du jour, progression et jardin, vérificateur local |
| `js/features/` | Les écrans |
| `js/ai/client.js` | Appels au relais IA (niveau 3 seulement) |
| `content/` | Contenus pédagogiques (JSON) : cartes, exercices oraux et écrits, terrain, histoires |
| `assets/icons/` | Icônes de l'app |
| `relay/worker.js` | Relais IA à déployer **séparément** sur Cloudflare (la clé d'API reste chez Cloudflare) |
| `docs/` | Guides et rapport de tests |
| `tests/run-tests.mjs`, `tools/` | Tests automatiques et outil de génération des icônes (pas nécessaires au fonctionnement) |

## Les guides

1. [Publier sur GitHub Pages](docs/guide-github-pages.md)
2. [Installer sur l'iPhone](docs/guide-iphone.md)
3. [Sauvegarder et restaurer](docs/guide-sauvegarde.md)
4. [Mettre à jour l'app](docs/guide-mise-a-jour.md)
5. [Activer l'IA de niveau 3](docs/guide-ia-niveau3.md)
6. [Faire évoluer l'app](docs/guide-evolution.md)
7. [Rapport de tests](docs/rapport-de-tests.md)

## Les trois niveaux d'IA

| Niveau | Ce qu'il fait | Hors connexion | Coût | Données envoyées |
|---|---|---|---|---|
| 1 | Aucune IA : cartes, exercices, modèles, auto-évaluation, voix de l'iPhone | Oui | 0 | Aucune |
| 2 (par défaut) | Niveau 1 + vérificateur local des erreurs fréquentes des francophones | Oui | 0 | Aucune |
| 3 | Correction détaillée des textes, retour sur l'oral (transcription), simulation d'entretien, bilan | Non | Quelques euros par mois selon l'usage | Uniquement le texte ou l'audio que vous choisissez d'analyser, via votre propre relais |

## Confidentialité, en bref

- Le dépôt GitHub ne contient **que le code et des contenus fictifs**. Vos enregistrements, textes, journal, notes et progression restent dans l'iPhone et dans vos sauvegardes chiffrées.
- **Ne mettez jamais** de sauvegarde `.bloom`, de note de terrain ou de clé d'API dans le dépôt.
- Un dépôt GitHub Pages gratuit est **public** : tout ce qui y est publié est lisible par tous.
- Les personnages et organisations des simulations sont fictifs. N'y saisissez pas d'informations confidentielles de FIRST ou de vos enquêtés.
