# Activer l'IA de niveau 3

Le niveau 3 ajoute : correction détaillée des textes, transcription et retour sur l'oral, simulation d'entretien avec un enquêté fictif, et bilan de vos questions. Il est **facultatif** : Bloom fonctionne entièrement sans lui (niveaux 1 et 2).

## Pourquoi un relais ?

Une clé d'API placée dans l'app serait lisible par n'importe qui (le code d'une PWA est public). Bloom appelle donc **votre propre relais**, un petit programme hébergé chez Cloudflare (offre gratuite). La clé y est rangée comme **secret chiffré** : elle n'apparaît jamais dans l'app, dans le dépôt GitHub ni dans ce dossier. L'app ne connaît que l'adresse du relais et un **code d'accès personnel**.

```
iPhone (Bloom) ──code d'accès──▶ Relais Cloudflare ──clé secrète──▶ API Claude
                                         └──────────clé secrète──▶ Service de transcription (facultatif)
```

Le relais ne conserve aucun texte ni aucun audio.

## Ce qu'il vous faut

1. Une **clé d'API Claude** : console.anthropic.com > API Keys > Create Key. Ajoutez un moyen de paiement et, conseillé, une **limite de dépense mensuelle** (Settings > Limits).
2. Facultatif, pour la transcription de l'oral : une clé d'un service compatible avec l'API de transcription d'OpenAI (par défaut `whisper-1`). Sans elle, tout le reste fonctionne ; seule l'analyse de vos enregistrements est indisponible.
3. Un compte Cloudflare gratuit : dash.cloudflare.com.

## Créer le relais (15 minutes)

1. Cloudflare > **Workers & Pages** > **Create** > **Create Worker**. Nom : `bloom-relay`. Cliquez sur **Deploy**.
2. Cliquez sur **Edit code**. Effacez le contenu, collez **tout** le fichier `relay/worker.js`, puis **Deploy**.
3. Revenez au Worker > **Settings** > **Variables and Secrets** > **Add** :

| Nom | Type | Valeur |
|---|---|---|
| `ANTHROPIC_API_KEY` | **Secret** | votre clé Claude |
| `ACCESS_CODE` | **Secret** | un code long que vous inventez (ex. quatre mots au hasard) |
| `ALLOWED_ORIGIN` | Texte | `https://<compte>.github.io` (sans `/bloom` ni `/` final) |
| `MODEL` | Texte, facultatif | `claude-opus-5-5` par défaut ; `claude-sonnet-5-5` pour diviser le coût par deux |
| `STT_API_KEY` | Secret, facultatif | clé du service de transcription |
| `STT_URL`, `STT_MODEL` | Texte, facultatif | seulement si vous utilisez un autre service de transcription |

4. Facultatif, plafond d'appels quotidien : **Storage & Databases** > **KV** > créez un espace `bloom-limits`, puis dans le Worker > **Settings** > **Bindings** > **Add** > KV namespace, nom de variable `LIMITS`. Par défaut, 300 appels par jour au maximum (variable `MAX_CALLS_PER_DAY` pour changer).
5. Notez l'adresse du Worker, de la forme `https://bloom-relay.<votre-sous-domaine>.workers.dev`.

## Brancher Bloom

Bloom > **Moi** > **Intelligence artificielle** > **Niveau 3**. Saisissez l'adresse du relais et le code d'accès, puis **Tester**. « ✓ Relais joignable » confirme que tout fonctionne.

Le code d'accès est stocké sur l'iPhone (et dans vos sauvegardes chiffrées), jamais sur GitHub. Si vous pensez qu'il a fuité : changez `ACCESS_CODE` dans Cloudflare, puis dans Bloom.

## Coûts (estimation)

Tarifs de l'API Claude au moment de l'écriture, par million de jetons (entrée / sortie) : Opus 5.5 4 $ / 20 $, Sonnet 5.5 2 $ / 10 $. Une correction de texte ou un retour sur l'oral coûte environ **3 à 5 centimes** avec Opus, deux fois moins avec Sonnet ; un échange de simulation, environ 1 centime. La transcription coûte de l'ordre de 0,6 centime par minute d'audio avec `whisper-1`.

Avec une dizaine d'analyses par jour, comptez **5 à 15 € par mois** avec Opus. Le plafond quotidien et la limite de dépense de la console protègent contre les mauvaises surprises. Ces chiffres sont des estimations : vérifiez votre consommation réelle dans la console après une semaine.

## Confidentialité

- Rien ne part sans action de votre part : un texte ou un audio n'est envoyé que lorsque vous touchez un bouton d'analyse. Les tests automatiques le vérifient.
- Ce qui est envoyé passe par Cloudflare, puis par Anthropic (et le service de transcription si vous l'activez). Selon leurs conditions actuelles, les données envoyées par API ne servent pas à entraîner les modèles, mais elles quittent l'iPhone.
- **N'analysez pas** de notes contenant des noms réels, des informations confidentielles de FIRST ou des propos identifiables de vos enquêtés. Anonymisez avant (« Team A », « a national CSIRT »). Les notes de debrief demandent une confirmation avant tout envoi.
- Le relais n'accepte que les requêtes venant de votre adresse GitHub Pages et portant le bon code d'accès.

## En cas de problème

| Message | Cause probable |
|---|---|
| Code d'accès incorrect | Le code saisi dans Bloom diffère de `ACCESS_CODE` |
| Origine non autorisée | `ALLOWED_ORIGIN` ne correspond pas exactement à `https://<compte>.github.io` |
| ANTHROPIC_API_KEY manquant | Le secret n'a pas été ajouté, ou le Worker n'a pas été redéployé |
| La transcription n'est pas configurée | `STT_API_KEY` absent : normal si vous ne l'utilisez pas |
| Limite quotidienne atteinte | Plafond `MAX_CALLS_PER_DAY` atteint, réessayez demain |
