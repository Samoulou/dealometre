---
type: reference
maj: 2026-12-11
---

# Dealomètre — référence produit

> Seule référence du produit. Issue du cadrage du 10 et 11.12.2026 entre Sam et Claude.

## 1. Le problème
Un site de bonnes affaires n'affiche pas toujours de bonnes affaires. Vérifier un produit de marque
prend 2 minutes à la main ; un forfait hôtel en prend 15, pour un montant plus élevé.

## 2. Ce que fait le produit
Chaque jour, pour chaque offre du jour :
1. lire l'offre (titre, prix, contenu, conditions) ;
2. trouver le prix de référence, avec la méthode de sa catégorie ;
3. rendre un verdict avec ses preuves et un niveau de confiance ;
4. le publier (page web, puis canal de messagerie et e-mail).

## 3. Trois méthodes de référence

| Catégorie | Référence | Pièges |
|---|---|---|
| Produit de marque (sport, électronique) | Meilleur prix suisse du jour, port compris, en stock, chez un marchand sérieux ; puis l'historique | Autre variante, ancien millésime, lot différent |
| Produit de producteur (vin, alimentaire) | Prix en direct chez le producteur, ramené à l'unité (bouteille, kilo, portion), port compris | Cuvée ou lot créé pour l'offre |
| Expérience (hôtel, spa, activité) | Prix direct de la même prestation sur 3 ou 4 dates de la validité ; extras au tarif catalogue | Prix dynamique, extras non voulus, conditions du bon |

### 3.1 Où chercher, par type d'offre (D-007)

Ordre de lecture d'une offre : **1.** ce que QoQa inclut vraiment (port, accessoire ou extra offert, conditions du bon) ;
**2.** le site officiel (marque, producteur, hôtel, restaurant) ; **3.** les marchands suisses de la catégorie.
Le site officiel donne le prix conseillé ou le prix direct ; pour un produit de marque, la référence reste le meilleur prix
d'un marchand suisse sérieux, car le prix conseillé est souvent au-dessus du marché.

Les lignes se rattachent aux trois méthodes ci-dessus : produits de marque (électronique à spiritueux), producteur (vin, alimentaire), expérience (hôtel, restaurant, spa, activité).

| Type d'offre | Référence | Où chercher | Pièges propres |
|---|---|---|---|
| Électronique, sport, maison | Meilleur prix marchand suisse | Google Shopping Suisse (Digitec, Galaxus, MediaMarkt, Interdiscount, Fust, Brack, SportX, Ochsner Sport) ; site de la marque pour le prix conseillé | Variante, génération précédente, lot |
| Vêtements, chaussures | Meilleur prix marchand suisse, taille courante disponible | Google Shopping Suisse (Zalando, Galaxus, Manor, magasins de sport) ; site de la marque | Collection précédente, couleur ou taille introuvable |
| Vin | Prix au domaine, par bouteille, port compris | Site du producteur ; sinon cavistes suisses (Flaschenpost, Mövenpick Wein, Gerstl) | Millésime, cuvée créée pour l'offre, 75 cl ou magnum |
| Spiritueux (whisky, gin, fine) | Meilleur prix caviste suisse | Google Shopping Suisse et cavistes (Flaschenpost, Globus, Mövenpick Wein) ; site de la marque | Âge, 70 cl ou 50 cl, coffret, édition limitée |
| Alimentaire de producteur | Prix direct, au kilo ou à la portion | Boutique du producteur | Lot exclusif, poids différent |
| Hôtel, séjour | Prix de la même chambre et du même forfait, 4 dates de la validité (médiane) | Google Hotels via SerpApi, tarif le plus bas de la même chambre (D-013) ; site officiel pour les autres prestations | Type de chambre, petit-déjeuner, dates exclues, taxe de séjour |
| Restaurant, repas | Prix à la carte du même menu | Carte sur le site du restaurant | Menu créé pour l'offre (sans carte : ⚪), boissons |
| Spa, activité | Prix direct de la même prestation | Site officiel du prestataire | Jours exclus, durée différente |

Exclus partout : occasions et petites annonces (Ricardo, tutti, anibis, eBay) et marchands étrangers, car ce n'est pas
le même achat. Les marchands cités sont des exemples, à confirmer avec le jeu de test. toppreise.ch bloque les serveurs : l'application ne le lit pas (garde-fou 5), mais Digitec et Galaxus
y figurent déjà via Google Shopping.

## 4. Le verdict
- 🟢 vraie affaire · 🟡 correct, sans plus · 🔴 moins cher ou équivalent ailleurs · ⚪ invérifiable.
- Toujours avec : prix de l'offre, prix de référence, écart, sources, confiance (haute, moyenne, basse), réserves.
- Expériences : deux chiffres, « prestation seule » et « forfait complet ». Une fourchette quand le prix varie selon la date.
- Produit sans équivalent exact : ⚪ ; une version proche vendue moins cher retire le 🟢 si, comparé à elle, l'écart passe sous 15 % (D-009, D-010).
- Lot, carton, dégustation : la référence est la somme des prix unitaires de chaque article, multipliés par leur quantité ; un article sans prix sûr rend le lot ⚪ (D-011).
- Prix lu sur une page (producteur, caviste, carte d'un restaurant) : seulement avec la phrase exacte qui le porte, affichée en preuve (D-011).
- Expérience : la même prestation (même menu, même nombre de plats, même chambre) sur le site officiel ; un crédit compris dans le bon compte à sa valeur faciale. Forfait voyage ou spectacle : ⚪ pour l'instant (D-011).
- Hôtel : la même chambre, petit-déjeuner compris ou non comme dans le bon, relevée sur Google Hotels à 4 mercredis de la validité ; la médiane fait la référence, la fourchette est affichée ; au moins 3 dates ; jamais de 🔴 (D-013).
- Dans le doute : ⚪. Seuils des couleurs à fixer avec le jeu de test (section 6).

## 5. Epics

| Epic | Contenu | Porte de validation |
|---|---|---|
| E1 Collecte | Lire les offres du jour d'un site source, une fois par jour | 7 jours sans offre manquée |
| E2 Prix de référence | Les trois méthodes de la section 3 | Référence juste sur le jeu de test |
| E3 Verdict | Couleur, écart, confiance, réserves, preuves | Jeu de test réussi ; aucun 🔴 à tort |
| E4 Page web | Offres du jour triées par verdict ; une page de preuves par offre | Sam relit et valide la mise en ligne |
| E5 Diffusion | Canal Telegram, e-mail du matin (collecte de l'adresse dès le début) | 14 jours d'envois sans erreur |
| E6 Historique | Garder chaque prix relevé pour bâtir l'historique | Courbe visible sur une page de preuves |

Plus tard, sans ordre arrêté : autres sites suisses, « envoie un lien, reçois le verdict », alertes
filtrées par catégorie, WhatsApp (API officielle, coût par message à mesurer), modèle de revenus.

## 6. Jeu de test
Une trentaine d'offres passées, chacune avec le verdict attendu et sa raison, réparties sur les trois
catégories, dont des cas pièges (variante différente, lot exclusif, prix selon la date).
Sam valide les verdicts attendus. Le moteur doit réussir ce jeu avant tout merge qui le touche.
En place depuis le 11.12.2026 (D-012) : `jeu-de-test/`, `pnpm jeu-de-test`, workflow « Jeu de test ». Un changement du moteur
ne doit pas faire reculer le score. Le masque de ski vérifié par Sam n'a plus de lien : le masque POC Zonula (offre 100647) en tient lieu.

## 7. Règles
- Lecture du site source : quelques pages par jour, `robots.txt` respecté, aucun contournement.
- On ne republie ni photos ni textes du site source.
- Un verdict erroné qui dénigre une offre expose à la loi contre la concurrence déloyale : preuves
  affichées, date du relevé, et ⚪ dans le doute. Les conditions d'utilisation du site source sont à lire
  avant la première mise en ligne (non lues à ce jour).
- Pas de marque tierce dans le nom du produit.

## 8. Questions ouvertes pour Sam
1. Le modèle de revenus (affiliation, formule annuelle, ou rien au début).
2. Le moment de la première mise en ligne publique.
