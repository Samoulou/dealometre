---
type: plan
maj: 2026-12-11
---

# Vérification approfondie : lots, vins, restaurants (D-011)

> Demande de Sam le 11.12.2026 : trop de ⚪, des lots comparés comme un seul article,
> des restaurants à comparer au même menu sur leur site, et les avantages QoQa à chiffrer.

## Ce qui change
1. **La variante comparée** est la moins chère en vente (« 3 bouteilles » à 96 CHF), et l'IA la découpe en
   **composants** : article, quantité, unité. Un carton de 3 = 1 composant × 3 ; « 1 de chaque » = un composant par vin.
   Garde-fou sans IA : un nom de variante « 3 bouteilles » force la quantité 3 si l'IA a mis 1.
2. **Référence d'un lot** = somme des prix unitaires × quantités. Un composant sans prix sûr : ⚪ en le nommant.
   Confiance haute seulement si chaque composant a deux sociétés (ou le site officiel d'un établissement).
3. **Prix lus sur les pages** quand Google Shopping ne trouve pas le même produit : recherche web Serper,
   3 pages de vendeurs suisses au plus (domaine suisse, ni occasion ni comparateur), lues poliment
   (`robots.txt`, une page par seconde, rien sur un refus), puis l'IA relève le prix **avec la phrase exacte** qui le porte.
   Une citation absente de la page, ou dont le chiffre ne correspond pas, est rejetée.
4. **Expériences** : l'IA décompose chaque variante du bon en éléments (menu × 2 personnes, accord mets-vins × 2,
   crédit en francs à sa valeur). On trouve le site officiel (premier résultat qui n'est ni annuaire ni réseau),
   on lit jusqu'à 6 pages du même site, cartes en PDF comprises (pdftotext), et l'IA y relève le prix du même menu.
   Forfaits voyage, concerts : ⚪ expliqué. Hôtels : ⚪ tant que le site n'affiche pas un tarif fixe lisible.
5. Un article commun à plusieurs produits d'une offre n'est cherché qu'une fois ; on vérifie 4 produits par offre (3 avant).
6. Le passage accepte `RECALCUL` (tout, ou des numéros) et un mode **essai** qui n'écrit rien sur `main`.

## Tests
Lecteur (robots, HTML, PDF, refus), choix des pages, citations, quantités, verdict des lots et des expériences,
offre Obrecht (cartons et dégustation, chaque vin cherché une fois), offre DuPeyrou de bout en bout
(Menu d'Antan 2 × 140 = 280 CHF contre 189 CHF : 🟢 prouvé par « Cent quarante francs »).

## Coût (H-05)
Par article sans « même produit » sur Shopping : 1 recherche web (1 crédit Serper) + 3 pages + 1 appel IA.
Par expérience : 1 analyse, 1 recherche, 6 pages, 1 appel IA. Le journal compte désormais recherches web et pages lues.
