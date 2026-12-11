---
type: registre
maj: 2026-12-11
---

# Hypothèses

> Ce qu'on croit vrai, mais qui n'est pas prouvé. Chaque hypothèse a un test.
> Statuts : à tester · en test · confirmée · infirmée · abandonnée.

| ID | Hypothèse | Comment on la teste | Statut |
|---|---|---|---|
| H-01 | Le moteur identifie le bon produit de référence assez souvent pour être utile. | Jeu de test : aucun 🔴 à tort, moins d'un tiers de ⚪ sur les produits de marque. | à tester |
| H-02 | Une part notable des offres n'est pas une vraie affaire. | 30 jours de verdicts ; publier la part de 🟢. | à tester |
| H-03 | Des gens s'abonnent à un verdict quotidien gratuit. | Abonnés au canal et à l'e-mail après 30 jours. | à tester |
| H-04 | Quelqu'un paie pour ce service. | À définir après H-03 ; une alternative gratuite et manuelle existe (Preispirat). | à tester |
| H-05 | Le passage quotidien coûte moins de 20 $ par mois de données. | `docs/depenses.md` après 30 jours. | à tester |
| H-07 | Google Hotels donne le tarif de la même chambre, petit-déjeuner compris ou non, pour au moins 3 dates sur 4 dans la plupart des offres d'hôtel ; le plan gratuit SerpApi (250 recherches par mois) suffit. | Passages réels après la pose de la clé ; compter les hôtels ⚪ et les recherches du mois (journal). | à tester |
| H-06 | Google Shopping Suisse (via Serper) donne un prix de marchand suisse sérieux pour au moins deux tiers des produits de marque. | Jeu de test, au début d'E2 ; sinon plan B de D-006. | à tester |
| H-08 | Une base de connaissances consultée par l'IA (RAG ou KAG, demandée par Sam le 11.12.2026) améliorerait les verdicts : historique des verdicts, prix relevés par marchand et par date, conditions récurrentes des bons QoQa. | Pas avant que les prix relevés soient fiables. À reprendre quand il y aura une centaine de verdicts : mesurer sur le jeu de test si l'historique d'un produit réduit les ⚪ ou les faux 🟢. | à tester |
