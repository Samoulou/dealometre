---
type: progression
maj: 2026-12-11
---

# Progression

> Lu en début de chaque thread. Mis à jour par `/fin-de-session`.

## Où on en est
- **11.12.2026 :** gabarit posé à partir du repo EnCave (agents, règles, skills, CI) et référence produit écrite (`docs/produit/reference.md`).
- **11.12.2026, premier thread :** fichiers copiés d'EnCave adaptés (D-003), agent `chasseur-bons-plans` créé, pile technique confirmée (D-004), socle posé : une page « Dealomètre », 5 tests Vitest, 2 parcours Playwright à 390 px, CI, `vercel.json`. Le site est fermé aux moteurs de recherche (D-005). Rien n'est déployé.
- **11.12.2026, deuxième thread :** source des prix du marché tranchée (D-006) : Google Shopping Suisse via Serper, testé sur un produit (prix suisses en CHF, mais occasions et variantes à filtrer). Étude dans `docs/etudes/sources-de-prix.md`.
- **11.12.2026, premier passage réel :** clés posées par Sam ; deux corrections (une panne ne fait plus de verdict ; seul le même produit compte, D-009) ; reprise unique sur erreur 5xx.
- **11.12.2026, deuxième thread (suite) :** sources par type d'offre (D-007). MVP E1 à E4 codé (D-008) : collecte par l'API agents de QoQa, prix Serper, jugement « même produit » par l'IA, verdict calculé, pages d'accueil et de preuves, passage programmé dans GitHub Actions. 66 tests unitaires, 5 parcours. En attente des clés pour le premier passage réel.

## Prochaines actions
0. Premier passage réel fait le 11.12.2026 (32 offres) : 1 🔴, 7 🟡, 0 🟢, 24 ⚪ (dont 4 expériences et 3 non comparables). Sur les produits de marque, 62 % de ⚪ : H-01 visait moins d'un tiers. Pistes : distinguer « variante » (même modèle, autre finition) de « proche » (autre modèle) pour ne plus retirer un 🟢 à cause d'un modèle inférieur moins cher ; élargir les marchands suisses reconnus ; seuils à recaler quand il y aura une centaine de verdicts.
   Fait le 11.12 (D-010, après la remarque de Sam sur les Birkenstock Boston) : titre abrégé = même produit, autre matière ou autre type = « autre », revendeurs écartés, verdicts recalculés. Reste : élargir les marchands suisses, recaler les seuils.
   Suivis notés par le vérificateur : variantes de contenance dans une même offre, verdict jamais recalculé, mesure du coût réel (H-05), push du bot si `main` devient protégée.
1. Constituer le jeu de test (référence, section 6) : une trentaine d'offres passées avec le verdict attendu, relues par `chasseur-bons-plans`, validées par Sam.
2. E1 « Collecte ».
3. Au début d'E2 : mesurer H-06 sur le jeu de test ; Sam crée alors le compte Serper (gratuit, sans carte).

## À trancher par Sam
- Créer les comptes Serper (gratuit) et OpenRouter (crédit de 5 à 10 $), et poser les deux clés dans les secrets GitHub (`SERPER_API_KEY`, `OPENROUTER_API_KEY`).
- Plus tard : le paquet Serper à 50 $ quand les 2 500 crédits offerts seront épuisés (environ 5 semaines au rythme prévu).
- Le lien du masque de ski vérifié à la main, premier cas du jeu de test.
- Créer le projet Vercel relié à `Samoulou/dealometre` quand tu veux voir la page en ligne (rien ne presse : le socle n'affiche qu'un titre).
- Activer ou non la relecture Claude des PR sur GitHub (`docs/relecture-pr.md`) : sans le secret, le job reste inerte.

## Journal des sessions
- **11.12.2026 — premier thread.** Gabarit adapté à Dealomètre, agent `chasseur-bons-plans`, socle Next.js avec tests et CI. Décisions D-003 à D-005. Non fait : le choix de la source de prix en production, reporté avant E2.
- **11.12.2026 — deuxième thread.** D-006 (prix du marché via Serper), H-06, étude des sources. Dépense : 0,002 $ via Treg.
