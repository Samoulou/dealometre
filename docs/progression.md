---
type: progression
maj: 2026-12-11
---

# Progression

> Lu en début de chaque thread. Mis à jour par `/fin-de-session`.

## Où on en est
- **11.12.2026 :** gabarit posé à partir du repo EnCave (agents, règles, skills, CI) et référence produit écrite (`docs/produit/reference.md`).
- **11.12.2026, premier thread :** fichiers copiés d'EnCave adaptés (D-003), agent `chasseur-bons-plans` créé, pile technique confirmée (D-004), socle posé : une page « Dealomètre », 5 tests Vitest, 2 parcours Playwright à 390 px, CI, `vercel.json`. Le site est fermé aux moteurs de recherche (D-005). Rien n'est déployé.

## Prochaines actions
1. Trancher comment l'application obtient les prix du marché en production (décision à écrire, avant E2).
2. Constituer le jeu de test (référence, section 6) : une trentaine d'offres passées avec le verdict attendu, relues par `chasseur-bons-plans`, validées par Sam.
3. E1 « Collecte ».

## À trancher par Sam
- Le lien du masque de ski vérifié à la main, premier cas du jeu de test.
- Créer le projet Vercel relié à `Samoulou/dealometre` quand tu veux voir la page en ligne (rien ne presse : le socle n'affiche qu'un titre).
- Activer ou non la relecture Claude des PR sur GitHub (`docs/relecture-pr.md`) : sans le secret, le job reste inerte.

## Journal des sessions
- **11.12.2026 — premier thread.** Gabarit adapté à Dealomètre, agent `chasseur-bons-plans`, socle Next.js avec tests et CI. Décisions D-003 à D-005. Non fait : le choix de la source de prix en production, reporté avant E2.
