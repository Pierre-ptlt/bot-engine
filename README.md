# Exercice technique — moteur de chatbot

2 à 3h, à rendre sous 5 jours. Agents de code autorisés. Backend uniquement.

## Contexte

Un chatbot bancaire suit un **parcours** : des étapes reliées entre elles, décrites en JSON (`flows/`). Ce repo contient le moteur qui exécute ces parcours.

| Type d'étape | Rôle |
| --- | --- |
| `message` | Envoie un texte, variables possibles : `{{nom}}` |
| `question` | Attend la réponse de l'utilisateur, peut détecter son intention via le LLM |
| `condition` | Choisit l'étape suivante selon une variable |
| `webservice` | Appelle une API |
| `end` | Termine la conversation |

## Lancer

Node 20+.

```bash
npm install
npm test
npm run simulators                    # LLM et API banque simulés
npm run chat                          # dans un autre terminal
npm run chat -- examples/boucle.json
npm start                             # API HTTP : POST /sessions, POST /sessions/:id/messages
```

L'API banque simulée est instable, comme en production. `BANK_MODE=stable npm run simulators` la rend fiable.

## Tâches

1. Avec `examples/boucle.json`, répondez `123` : le moteur ne répond plus. Corrigez, avec un test.
2. Réorganisez le moteur pour qu'ajouter un type d'étape ne demande pas de modifier son cœur.
3. Réécrivez l'étape `webservice` :
   - délai maximum configurable, nouvelle tentative sur erreur passagère ;
   - sortie « erreur » vers une autre étape en cas d'échec ;
   - extraction de valeurs du résultat dans des variables (ex. `{{carte.last4}}`) ;
   - tout configurable dans le JSON. Adaptez `flows/opposition-carte.json`.
4. Bonus : masquer IBAN, téléphone et numéro de carte dans l'historique des conversations.
5. Bonus avancé : deux messages envoyés très vite sur une même conversation sont traités en même temps. Faites-les traiter un par un, dans l'ordre, sans bloquer les autres conversations. Test à l'appui.

Une question ? **[email de contact]**. Sinon, notez votre hypothèse.

## À rendre

- Le repo, avec l'historique git.
- `NOTES.md` : choix, hypothèses, ce qui manque.
- `AI-NOTES.md` (une demi-page) : comment vous avez travaillé avec votre agent, ce que vous avez corrigé, un exemple où il s'est trompé.

Un exercice incomplet mais bien expliqué vaut mieux qu'un exercice complet que vous ne savez pas expliquer.
