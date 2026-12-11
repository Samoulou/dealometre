---
type: plan
maj: 2026-12-11
---

# Plan du MVP (E1 à E4)

> Architecture : D-008. Sources : D-006, D-007. Règles du verdict : référence produit, section 4.

## Le passage, pas à pas
1. **Collecte (E1).** `GET /offers` sur l'API agents de QoQa, puis `GET /offers/{id}` pour chaque offre pas encore traitée. Une requête par seconde, `Retry-After` respecté sur 429. Prix QoQa = prix TTC, livraison comprise.
2. **Analyse (IA).** Pour chaque offre : type (marque, producteur, expérience, bon ou lot non comparable) et, pour au plus 3 produits, la requête Google Shopping (marque + modèle exact).
3. **Prix de référence (E2).** Une recherche Google Shopping Suisse par produit. Filtre : occasions, petites annonces et marchands étrangers écartés (`marchands.ts`). L'IA classe chaque résultat restant : même produit, proche, ou autre.
4. **Verdict (E3).** Fonction pure, sans IA, testée à part :
   - référence = prix le plus bas d'un marchand retenu « même produit » ;
   - écart = (référence − prix QoQa) / référence ;
   - 🟢 si écart ≥ 15 % ; 🟡 de 3 à 15 % ; 🔴 sous 3 % (moins cher ou équivalent ailleurs) ;
   - confiance haute : au moins 2 marchands « même produit » ; moyenne : 1 ; basse : seulement des « proches » ;
   - 🔴 seulement en confiance haute, sinon ⚪ avec le prix trouvé en réserve ; confiance basse : au mieux 🟡 ;
   - rien de retenu, expérience, bon : ⚪.
   Verdict de l'offre : la couleur majoritaire de ses produits vérifiés, 🟡 en cas d'égalité, ⚪ si aucun.
   Seuils dans un seul fichier, à recaler sur le jeu de test.
5. **Enregistrement.** `donnees/offres/<id>.json` (titre, lien, prix, produits, preuves, verdict, date du relevé) et `donnees/jours/<date>.json`. Ni photo ni description de QoQa (garde-fou 3).
6. **Page (E4).** `/` : offres en cours triées 🟢 🟡 🔴 ⚪. `/offres/<id>` : preuves (marchands, prix, liens, date, confiance, réserves). Statique, 390 px d'abord.

## Tests
- Collecte : liste et détail lus depuis des réponses enregistrées ; offres déjà traitées sautées ; 429 attendu puis repris.
- Marchands : occasions et étrangers écartés, marchands suisses gardés.
- Verdict : chaque seuil, chaque niveau de confiance, 🔴 interdit sans confiance haute, ⚪ pour les expériences.
- Passage : de bout en bout avec QoQa, Serper et l'IA simulés.
- Page : accueil trié, page de preuves, 390 px sans débordement, `noindex` conservé.

## Hors MVP
Méthode des expériences et des producteurs (pages des vendeurs), Telegram et e-mail (E5), courbe d'historique (E6).
