# Travail avec l'agent (Claude Code)

## Méthode

Pour chaque tâche, même déroulé :

1. **Reformuler** : je fais d'abord expliquer l'énoncé et le code concerné, jusqu'à ce que l'objectif soit clair.
2. **Comparer les options** : je demande les approches possibles avec leurs avantages et inconvénients, puis je tranche. L'agent recommande, la décision reste la mienne.
3. **Coder et tester** : l'agent écrit le code et les tests, je relis et je teste à la main, avant chaque commit.

## Ce que j'ai corrigé ou réorienté

- **Conditions de nouvel essai (tâche 3)** : l'agent recommandait une liste fixe dans le code ; j'ai préféré la rendre configurable dans le JSON, pour pouvoir l'adapter plus tard.
- **Tests manuels** : l'agent proposait de choisir le client par variable d'environnement ; j'ai préféré des clients de test dans le simulateur, appelables directement en `curl`.
- **NOTES.md** : la première version était beaucoup trop longue ; je l'ai fait réécrire à partir de mes propres notes.

## Un exemple où il s'est trompé

Sur la tâche 1, le garde-fou arrêtait bien la boucle infinie, mais l'agent conservait les messages accumulés avant l'arrêt. En testant à la main avec l'ancien JSON, le bot envoyait une cinquantaine de fois « Numéro inconnu » avant le message d'erreur. Le test automatique ne l'avait pas vu, car il vérifiait seulement que le dernier message était l'erreur, pas la réponse entière. J'ai fait corriger le code et durcir le test (correction fusionnée dans le commit de la tâche 1).

Leçon : un test écrit par l'agent peut valider son propre bug. Le test manuel reste indispensable.
