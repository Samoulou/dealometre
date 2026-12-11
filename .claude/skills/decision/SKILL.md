---
name: decision
description: Enregistre une décision (prise par un agent ou par Sam) dans docs/decisions.md, avec date, raison, auteur et statut, et gère les contradictions. À utiliser dès qu'un choix structurant est fait (technique, archi, organisation), quand Sam dit « on décide », « on part sur », ou lance /decision.
---

# Enregistrer une décision

Rappel (`.claude/rules/autonomie.md`) : les agents tranchent tout, sauf la vision et les garde-fous, les dépenses de plus de 10 $, les actions externes au nom de Sam et les mises en ligne publiques. Ce registre est ce que Sam relit pour comprendre et challenger.

## Étapes
1. **Vérifie qui peut trancher.** Si la décision touche la vision, un garde-fou, une dépense de plus de 10 $, une action externe au nom de Sam ou une mise en ligne publique : ne l'enregistre pas comme active, prépare-la et demande à Sam. Sinon, tranche toi-même.
2. **Lis `docs/decisions.md`** et trouve le prochain identifiant libre (D-001, D-002…).
3. **Gère les contradictions** avec les décisions actives :
   - si la nouvelle décision en remplace une ancienne prise par un agent, change le statut de l'ancienne en « Remplacée par D-xxx » ;
   - si l'ancienne a été prise par Sam, garde la sienne et signale-lui le conflit.
   N'efface jamais rien.
4. **Ajoute l'entrée** en bas du fichier, au format :

```markdown
## D-xxx · JJ.MM.AAAA · Titre court
**Décision :** …
**Pourquoi :** … (alternatives écartées en une ligne)
**Décidé par :** agent | Sam
**Statut :** active
```

5. **Mets à jour `maj`** dans le frontmatter.

## Règles
- Le « Pourquoi » est obligatoire et honnête : faits, contraintes, alternatives écartées. Écris-le pour que Sam comprenne et apprenne en le lisant.
- Une décision = un choix tranché. Une idée ou une piste va dans `docs/hypotheses.md`.
- N'enregistre pas les micro-choix (nom d'une variable, ordre d'un fichier) : seulement ce que Sam voudrait pouvoir challenger.
