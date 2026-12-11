# Jeu de test des verdicts

Référence produit, section 6, et décision D-012. Il sert à mesurer le moteur avant de l'optimiser :
chaque changement du moteur doit faire monter le score, ou au moins ne pas le faire baisser.

- `offres/` : le contenu de 30 offres QoQa, relevé le 11.12.2026 par l'API agents. Les offres terminées
  n'ont plus de prix dans l'API : leurs prix QoQa viennent du passage du moteur (champ `_note_jeu_de_test`).
- `attendus.json` : le verdict attendu par offre et, si besoin, par produit, avec la raison et la référence de prix.
  Proposé par l'agent `chasseur-bons-plans`, à valider par Sam (`valideParSam`).
- `enregistrements/` : les réponses Serper et OpenRouter, une cassette par offre. Clé = adresse + corps de l'appel :
  une requête ou une consigne qui change crée un nouvel appel, enregistré une seule fois.
- `score.md` et `score.json` : écrits par le script, à ne pas modifier.

## Commandes
- `pnpm jeu-de-test` : rejoue gratuitement et écrit le score.
- `pnpm jeu-de-test --enregistrer` : appelle Serper et OpenRouter pour les réponses manquantes (clés requises).
- `pnpm jeu-de-test --verifier` : échoue si le score recule.

Le workflow « Jeu de test » fait tout cela à chaque push d'une branche qui touche `src/moteur/`, et pousse
les réponses et le score sur la branche.

## Le score
Par produit (les 3 premiers de chaque offre, plus ceux nommés dans les attendus) : juste +1 ;
⚪ au lieu d'une couleur 0 ; mauvaise couleur −1 ; 🟢 à tort −2 ; 🔴 à tort −3 (garde-fou 2).
Le score est la somme sur le nombre de produits, en pour cent. Second chiffre : les couleurs attendues
que le moteur trouve, qui doivent monter quand on réduit les ⚪.
