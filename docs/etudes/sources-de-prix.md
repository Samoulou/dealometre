---
type: etude
maj: 2026-12-11
---

# D'où viennent les prix du marché en production

> Étude du 11.12.2026, base de la décision D-006.

## Le besoin
Chaque jour, pour chaque offre (environ 5 par jour), trouver le prix de référence avec la méthode
de sa catégorie (référence produit, section 3), depuis une fonction Vercel, sans le compte Claude de Sam.

## Ce qu'on a regardé

| Source | Couverture suisse | Coût | Verdict |
|---|---|---|---|
| Google Shopping via Serper | Oui : `gl=ch` rend digitec, MediaMarkt, Fust, Sony Store, prix en CHF (test du 11.12.2026) | 2 crédits par recherche ; 2 500 crédits offerts sans carte, puis 50 $ les 50 000 (valables 6 mois) | **Retenu pour commencer** |
| Google Shopping via DataForSEO | Oui (à confirmer, docs sans compte) | 0,001 à 0,002 $ par tâche, file d'attente jusqu'à 45 min | Plan B : donne aussi la liste des vendeurs avec leurs liens |
| Google Shopping via SerpApi | Oui | 25 $/mois minimum | Écarté : abonnement pour un petit volume |
| toppreise.ch (lecture directe) | Très bonne | — | Écarté : pas d'API publique, et le site bloque les IP de centres de données ; insister serait contourner un blocage (garde-fou 5) |
| Treg en production | Oui (même Serper derrière) | Même prix | Écarté : passe par le compte de Sam, un intermédiaire de plus |

Sources consultées le 11.12.2026 : [serper.dev](https://serper.dev/) (crédits et paquets), [tarifs DataForSEO Google Shopping](https://dataforseo.com/pricing/merchant/google-shopping-api), catalogue Treg (crédits Serper par recherche Shopping). Le paquet Serper à 50 $ dépasse 10 $ : il demandera l'accord de Sam, une fois les crédits offerts épuisés.

## Le test du 11.12.2026
Recherche « Sony WH-1000XM5 », Suisse, en français (un appel via Treg, 0,002 $) :
40 résultats ; les marchands neufs (Sony Store, digitec, MediaMarkt) affichent 199 CHF, Fust 229.95 CHF,
Swisscom une variante « SA avec étui » à 179 CHF.

Trois leçons pour E2 :
1. **Il faut filtrer les vendeurs.** Un tiers des résultats sont des occasions (Ricardo, tutti, anibis, eBay)
   ou des marchands étrangers. Une liste blanche de marchands suisses sérieux s'impose.
2. **Les variantes se glissent dans les résultats** (« SA avec étui »). Le contrôle « même produit » reste le cœur du moteur.
3. **Ni port ni stock dans la réponse**, et le lien pointe vers Google, pas vers le marchand.
   La preuve devra être complétée (page du marchand) ou la confiance baissée.

## Les deux autres catégories
- **Producteur (vin, alimentaire)** : recherche web Serper pour trouver la boutique du producteur, puis lecture
  de sa page (robots.txt respecté) et extraction du prix par l'IA (OpenRouter, D-004).
- **Expérience (hôtel, spa)** : même chemin, page du prestataire. Un service de prix d'hôtel par date
  (Google Hotels, environ 0,015 $ l'appel) ne sera ajouté que si le jeu de test montre assez d'offres d'hôtel
  pour le justifier. Sinon : ⚪.
