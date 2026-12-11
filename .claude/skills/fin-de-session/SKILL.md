---
name: fin-de-session
description: Clôt une session de travail Dealomètre en mettant à jour la progression, les décisions, les hypothèses et Linear. À lancer quand Sam dit « fin de session », « on s'arrête », « on ferme », ou avant un /clear.
---

# Fin de session

But : la prochaine session doit pouvoir reprendre sans que Sam réexplique quoi que ce soit.

## Étapes
1. **Résume la session** en 3 à 5 puces : ce qui a été fait, ce qui a été appris, ce qui bloque.
2. **Mets à jour `docs/progression.md`** :
   - coche les actions terminées ;
   - ajoute ou réordonne les prochaines actions (la plus importante en premier) ;
   - note l'epic dont la porte de validation est franchie (voir `docs/produit/reference.md`, section 5) ;
   - ajoute une entrée datée au « Journal des sessions » ; s'il y en a plus de 5, résume les plus anciennes en une ligne chacune ;
   - mets à jour `maj` dans le frontmatter.
3. **Décisions** : enregistre avec `/decision` toute décision structurante prise pendant la session qui n'y est pas encore. Ce qui relève de Sam (vision, garde-fous, dépense de plus de 10 $, action externe en son nom, mise en ligne publique) va dans « À trancher par Sam » de `docs/progression.md`.
4. **Hypothèses** : si un test a avancé, mets à jour le statut et la colonne « Comment on la teste » dans `docs/hypotheses.md`.
5. **Linear** (si le connecteur Linear est disponible) : passe à « Done » les tickets terminés et crée les tickets pour les nouvelles actions.
6. **Commit et push** sur la branche du thread, avec un message court en français ; ouvre ou mets à jour la PR (fait, décidé, à trancher par Sam).
7. **Relecture avant merge** (`.claude/rules/git.md`) :
   - si la PR a une CI, attends qu'elle soit verte ;
   - lance l'agent `verificateur` à contexte vierge avec le diff de la PR (et le plan s'il y a du code). Il vérifie entre autres : faits sourcés ou `inconnu`, rien d'inventé, registres en ajout seulement, décisions bien numérotées, rien qui relève de Sam (dépense, action externe, mise en ligne publique) ;
   - colle son verdict en 2 à 4 lignes dans la description de la PR, sous « Relecture » ; corrige ce qu'il relève ;
   - merge seulement si la CI est verte et la relecture sans point bloquant. Sinon, la PR reste ouverte et le point va dans « À trancher par Sam » ou dans le résumé.
8. **Résumé pour Sam**, à la fin, en 3 blocs courts : ce qui a été fait, les décisions prises par les agents (ID + une ligne chacune, pour qu'il puisse challenger), ce qui attend sa décision.

## Règles
- N'efface jamais l'historique : on ajoute, on résume, on marque comme remplacé.
- Écris pour un humain qui lit sur mobile : court, des puces, pas de jargon inutile.
- Termine par une seule ligne : « Prochaine fois, on commence par : … ».
