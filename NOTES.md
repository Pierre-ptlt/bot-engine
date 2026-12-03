# Notes

Travail sur la branche `exercice` (`git diff main..exercice`).

## Tester à la main

J'ai ajouté au simulateur des clients au comportement forcé, pour reproduire chaque cas sans dépendre du hasard : `curl -i localhost:4002/customers/C222/cards`.

| Client | Comportement |
| --- | --- |
| C001 | normal (en mode instable, 503 ou lenteur au hasard, comme à l'origine) |
| C111 | toujours lent (8 s) |
| C222 | toujours 503 |
| C333 | 503 puis 200, en alternance |
| C444 | lent puis rapide, en alternance |
| C555 | 200 sans aucune carte |
| autre | 404 |

Pour voir la réaction du bot : `npm run chat -- --client C111`, puis « j'ai perdu ma carte ».

## 1. Boucle infinie

- **Garde-fou dans le moteur** : au-delà de 100 étapes enchaînées sans attendre l'utilisateur, le moteur journalise l'erreur et termine la conversation sur un message d'erreur technique. Sans ça, la boucle (synchrone) bloquait tout le processus Node, donc toutes les conversations.
- **Correction du JSON** : un numéro inconnu renvoie à la question du numéro.
- Les messages accumulés pendant la boucle sont abandonnés, seul le message d'erreur est envoyé.

**Manque** : la limite de 100 est arbitraire et codée en dur ; on pourrait détecter ces boucles dès le chargement du parcours.

## 2. Moteur modulaire

- Chaque type d'étape est une classe indépendante (`src/steps/handlers/`) qui sait se valider et s'exécuter. Le moteur ne connaît plus aucun type.
- Enregistrement par injection NestJS (multi-provider) : on utilise l'outil déjà présent dans le repo, et chaque étape reçoit ses dépendances (LLM, client HTTP).
- Écartés : un registre manuel (dépendances à câbler à la main), des décorateurs auto-découverts (trop « magique »), une classe par étape mêlant données et comportement (gros chantier, risque de bugs).
- Ajouter un type = une classe + une ligne dans `steps.module.ts`. Un type inconnu ou mal configuré est refusé au chargement.

## 3. Étape `webservice`

```json
"timeoutMs": 2000,
"retry": { "maxAttempts": 3, "delayMs": 300, "on": ["timeout", "network", "5xx", 429] },
"extract": { "carte": "cards[0]" },
"next": "confirmation",
"onError": "service-indisponible"
```

- **Format regroupé** : les réglages de tentatives ne sont pas éparpillés, et `next` reste une simple chaîne comme dans les autres étapes.
- **Erreurs à réessayer réglables dans le JSON** (`retry.on`), pour rester évolutif. Les autres (404…) échouent tout de suite.
- **Valeurs extraites rangées en objet imbriqué** (`carte.last4`), lisibles dans les messages et les conditions.
- **Délai et tentatives dans un `HttpClient` à part**, injecté par NestJS : l'étape ne gère que le parcours.
- **Une réponse 200 sans la valeur attendue compte comme un échec** (→ `onError`), pour éviter « Votre carte  est bloquée ».
- Valeurs par défaut si non précisé : 5 s, 3 essais, 300 ms ; sans `onError`, message d'erreur technique.

**Hypothèses** : l'API ne fait que lister les cartes, elle ne les bloque pas réellement ; on prend la première carte du client.

**Manque** : seulement des `GET` ; pause fixe entre deux essais (pas de backoff) ; pas de délai global (jusqu'à ~7 s d'attente dans le pire cas) ; réessayer un futur `POST` demanderait une clé d'idempotence.

## 4. Masquage des données sensibles

Pour vérifier : `npm run chat -- --historique`, taper un message contenant un IBAN, une carte ou un téléphone ; la session est affichée en fin de conversation.

- **Masqué dès l'écriture** dans l'historique : la donnée en clair n'y est jamais conservée.
- **Les variables restent en clair** (le parcours peut en avoir besoin, ex. envoyer l'IBAN à une API), mais sont **masquées dans `GET /sessions/:id`**, qui les exposait aussi.
- **Derniers chiffres conservés** (`**** **** **** 1111`, `FR76 **** … ***0 189`, `** ** ** ** 78`), comme le font les banques.
- **Détection par regex.** Pour les cartes, toute suite de 13 à 19 chiffres est masquée, sans contrôle de Luhn : un numéro mal tapé doit être masqué aussi. Masquer à tort une longue référence coûte moins cher que laisser fuiter une carte.
- Un service à liste de règles (`src/privacy/masking-rules.ts`) : masquer une nouvelle donnée = ajouter une règle.

**Hypothèses** : téléphones au format français ; IBAN de tous pays.

**Manque** : une donnée écrite en lettres ou coupée en plusieurs messages n'est pas détectée ; pas de vérification de la clé IBAN (un mot de 4 lettres collé à un IBAN espacé pourrait être masqué avec lui) ; le message brut est toujours envoyé au LLM pour détecter l'intention.

## 5 (bonus)

Non traité.
