# Rapport de tests — Bloom 1.0.0

Date : 2 décembre 2026. Commande : `node tests/run-tests.mjs` (résultat brut dans `tests/last-results.json` lors d'une exécution locale).

Ce rapport distingue clairement :

- **A. Les tests exécutés** automatiquement, dans Chromium avec émulation d'iPhone 13 (écran, tactile, agent Safari iOS). Ils prouvent que la logique de l'app fonctionne, mais **ce n'est pas Safari** : le moteur WebKit d'iOS n'était pas disponible dans l'environnement de test.
- **B. Les tests à faire à la main sur un vrai iPhone**, parce qu'ils dépendent de Safari, d'iOS ou du matériel (micro, voix, écran d'accueil). **Aucun n'a encore été fait.**

## A. Tests exécutés : 18 sur 18 réussis

| # | Test | Résultat | Détail |
|---|---|---|---|
| 1 | Chaque fichier listé dans le Service Worker existe | ✓ | 38 fichiers |
| 2 | Chaque fichier de l'app est mis en cache pour le hors connexion | ✓ | |
| 3 | Chemins relatifs, compatibles avec l'adresse `…github.io/bloom/` | ✓ | |
| 4 | Aucune clé secrète dans les fichiers publiés (motifs de clés Claude, OpenAI, AWS, GitHub, Google, clés privées) | ✓ | 46 fichiers analysés ; le relais lit la clé depuis les secrets Cloudflare |
| 5 | Aucune donnée personnelle dans les contenus (courriels, téléphones) | ✓ | |
| 6 | Contenus pédagogiques cohérents (identifiants uniques, renvois valides) | ✓ | 92 cartes, 13 exercices oraux, 7 écrits, 4 personnages, 3 chapitres |
| 7 | Relais IA : refuse un mauvais code et une autre origine, appelle bien le modèle (appel simulé) | ✓ | |
| 8 | Chargement sous `/bloom/` et installation du Service Worker | ✓ | |
| 9 | Tous les écrans s'affichent sans erreur | ✓ | 30 écrans |
| 10 | Session Express complète (cartes puis oral enregistré), progression enregistrée | ✓ | micro simulé |
| 11 | Reprise automatique au dernier écran après fermeture | ✓ | |
| 12 | Écriture : brouillon conservé après rechargement, vérificateur local | ✓ | |
| 13 | Sauvegarde chiffrée : export, mauvaise phrase refusée, restauration complète | ✓ | cartes, textes et enregistrements retrouvés |
| 14 | Hors connexion : cartes, histoires et Jour J restent disponibles | ✓ | |
| 15 | Mise à jour publiée : message « Mettre à jour », nouvelle version activée, données conservées, ancien cache supprimé | ✓ | |
| 16 | IA niveau 3 avec un faux relais : test, correction, simulation ; aucune requête sans action | ✓ | 3 requêtes, toutes déclenchées par un bouton |
| 17 | Mode sombre et zones de sécurité | ✓ | |
| 18 | Aucune erreur JavaScript pendant toute la série | ✓ | |

### Défauts trouvés et corrigés pendant les tests

- **Mise à jour** : dans Chromium, une nouvelle version s'activait d'elle-même et rechargeait l'app sans attendre, ce qui aurait pu interrompre un exercice. Corrigé : la nouvelle version attend que vous touchiez « Mettre à jour » (test 15).
- Le message « Nouvelle version disponible » disparaissait après 9 secondes : il reste désormais affiché jusqu'au choix.
- Liens soulignés, libellés des formats qui passaient à la ligne, une expression non surlignée dans l'histoire : corrigés après relecture des captures.

### Ce que les tests automatiques ne couvrent pas

- Le vrai micro : l'enregistrement a été testé avec un micro simulé par le navigateur.
- Les voix anglaises : la synthèse vocale dépend des voix installées sur l'iPhone.
- Le vrai relais Cloudflare et la vraie API : un faux relais local a servi pour l'app, et un appel simulé pour le code du relais. Le premier essai réel se fera lors de l'activation du niveau 3.

## B. À tester à la main sur un vrai iPhone (non fait)

Cochez au fur et à mesure. Notez le modèle d'iPhone et la version d'iOS (Réglages > Général > Informations).

**Installation**
- [ ] L'adresse GitHub Pages s'ouvre dans Safari.
- [ ] « Sur l'écran d'accueil » propose le nom Bloom et la bonne icône.
- [ ] Ouverte depuis l'icône : plein écran, sans barre Safari ; rien n'est caché sous l'encoche ni sous la barre du bas.

**Hors connexion**
- [ ] Après une première ouverture, passer en mode Avion, fermer complètement l'app, la rouvrir : elle s'affiche.
- [ ] En mode Avion : cartes, histoire, exercice oral avec enregistrement, écriture avec vérificateur local, Jour J.
- [ ] En mode Avion, les boutons d'IA indiquent clairement qu'il faut une connexion.

**Oral et audio**
- [ ] Première séance d'oral : iOS demande le micro ; après accord, l'enregistrement fonctionne et se réécoute.
- [ ] Les barres de niveau bougent pendant l'enregistrement.
- [ ] Le bouton haut-parleur lit l'anglais avec une voix anglaise (et non française).
- [ ] Le réglage de vitesse de la voix est pris en compte.
- [ ] Lecture d'un chapitre complet ; le bouton Arrêter fonctionne.
- [ ] Enregistrer, quitter l'app pendant l'enregistrement, revenir : pas de blocage.

**Écriture**
- [ ] La barre d'expressions reste au-dessus du clavier.
- [ ] Fermer l'app en pleine rédaction, la rouvrir : le brouillon est là.

**Données**
- [ ] Faire une session, fermer l'app, redémarrer l'iPhone : la progression est conservée.
- [ ] Sauvegarde : le menu de partage s'ouvre, « Enregistrer dans Fichiers » fonctionne.
- [ ] Restauration depuis Fichiers avec la bonne phrase ; refus avec une mauvaise.
- [ ] Rappel du soir : l'événement s'ajoute à Calendrier et sonne à l'heure choisie.

**Mise à jour**
- [ ] Publier une version avec `CACHE_VERSION` augmenté, rouvrir l'app : le message de mise à jour apparaît, « Mettre à jour » recharge, les données sont toujours là.

**IA niveau 3 (si activée)**
- [ ] « Tester » affiche « Relais joignable ».
- [ ] Correction d'un texte, analyse d'un enregistrement (si transcription configurée), simulation et bilan.
- [ ] Un mauvais code d'accès affiche « Code d'accès incorrect ».

**Apparence**
- [ ] Mode sombre de l'iPhone : l'app suit.
- [ ] Taille de texte agrandie (Réglages > Luminosité et affichage) : rien ne déborde.
