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

- **11.12.2026, deuxième thread (fin) :** D-010 sur la remarque de Sam (Birkenstock Boston 🟡 au lieu de 🟢) : revendeurs écartés, titre abrégé = même produit, requête Google courte, une version proche ne retire le 🟢 que si elle l'annule. Résultat : 6 🟢, 5 🟡, 0 🔴, 22 ⚪ sur 33 offres. **Site en ligne sur dealometre.vercel.app** (projet créé par Sam, redéployé à chaque push sur `main`, fermé aux moteurs).
- **11.12.2026, thread « Vérifier vins, lots et restaurants » (PR 12, D-011) :** lots et cartons découpés en articles (le carton de 3 bouteilles était comparé au prix d'une seule) ; quand Google Shopping ne trouve pas le même produit, lecture polie de 3 pages de vendeurs suisses et prix relevé par l'IA avec la phrase exacte ; expériences comparées au même menu sur le site officiel, cartes PDF comprises (DuPeyrou : Menu d'Antan 189 CHF contre 2 × 140 CHF, 🟢). Garde-fous : contenance obligatoire pour un vin, prix par caisse plus grande écarté, 🔴 confirmé par un deuxième vendeur. Essai réel : ⚪ de 24 à 15 sur 32 offres. 124 tests.
- **11.12.2026, thread « Chiffrer le séjour Six Senses » (D-013) :** les hôtels se comparent à la même chambre sur Google Hotels (SerpApi), 4 mercredis de la validité du bon, médiane, petit-déjeuner comme dans le bon, crédit à sa valeur. Six Senses Crans-Montana : 699 CHF contre 808.50 (chambre 548 à 835 CHF + crédit 180), −13.5 %, 🟡. Attendu du jeu de test passé de ⚪ à 🟡 (proposé par `chasseur-bons-plans`, à valider par Sam). Clé SerpApi posée par Sam le 11.12 ; PR 14 mergée ; passage réel du 11.12 à 17 h 16 : Six Senses 🟡 (808.50 CHF, 4 recherches Google Hotels, 2 appels IA). Jeu de test : 50.7 %, 6 couleurs sur 16 (le score compte enfin les expériences vérifiées par variante). Le premier passage réel avait rendu ⚪ (« aucune prestation reconnue ») : l'analyse IA des expériences est instable, piste confiée au thread « Fiabiliser le moteur par catégorie ».

## Prochaines actions
0. Premier passage réel fait le 11.12.2026 (32 offres) : 1 🔴, 7 🟡, 0 🟢, 24 ⚪ (dont 4 expériences et 3 non comparables). Sur les produits de marque, 62 % de ⚪ : H-01 visait moins d'un tiers. Pistes : distinguer « variante » (même modèle, autre finition) de « proche » (autre modèle) pour ne plus retirer un 🟢 à cause d'un modèle inférieur moins cher ; élargir les marchands suisses reconnus ; seuils à recaler quand il y aura une centaine de verdicts.
   Fait le 11.12 (D-010, après la remarque de Sam sur les Birkenstock Boston) : titre abrégé = même produit, autre matière ou autre type = « autre », revendeurs écartés, verdicts recalculés. Reste : élargir les marchands suisses, recaler les seuils.
   Suivis notés par le vérificateur : variantes de contenance dans une même offre, verdict jamais recalculé, mesure du coût réel (H-05), push du bot si `main` devient protégée.
1. **Jeu de test en place (D-012, 11.12)** : 30 offres réelles, verdicts attendus proposés par `chasseur-bons-plans`, réponses Serper, IA et pages enregistrées, `pnpm jeu-de-test` rejoue gratuitement (détail : `jeu-de-test/score.md`). **Moteur avant D-011 : 38,8 %, 6 couleurs trouvées sur 15, 3 faux 🔴, 4 faux 🟢. Moteur D-011 : 50,7 %, 5 sur 15, 0 faux 🔴, 8 faux 🟢.** Les faux 🔴 des vins par lot ont disparu, mais les faux 🟢 doublent : références gonflées par le découpage en articles (Roborock Saros 20X comparé à 1929 CHF, Qrevo 2 ProX à 900 CHF : les sacs et flacons offerts semblent comptés), casque POC Obex et Columbia Last Tracks III sans référence sûre, Geomag. Birkenstock Boston reste ⚪ au lieu de 🟢. Prochaine étape (thread « Préparer le MVP ») : corriger d'abord ces faux 🟢, puis requêtes multiples, référence fabricant, double jugement, chacun mesuré sur ce score.
2. Fait (D-011). Restes : accord mets-vins de DuPeyrou pas encore trouvé sur la carte ; hôtels ⚪ tant que le site n'affiche pas de tarif fixe (Google Hotels à justifier par le jeu de test) ; vins étrangers vendus surtout au domaine en euros restent ⚪ ; vérifier que la page lue est bien celle de l'établissement (nom sur la page) ; un recalcul complet prend environ 26 min.
3. Edox SkyDiver vérifié : inoxy.ch affiche le prix catalogue Edox (1890 CHF), pas un prix de marché. Attendu ⚪.
4. Plus tard : un RAG n'est pas utile maintenant (pas de base à interroger) ; l'historique des verdicts pourra servir quand il y en aura.

## À trancher par Sam
- Valider l'attendu 🟡 de Six Senses (101433) dans le jeu de test (D-013).
- **dealometre.vercel.app ouvert à qui a le lien, ou protégé ?** (garde-fou 6, question posée le 11.12.)
- Plus tard : le paquet Serper à 50 $ quand les 2 500 crédits offerts seront épuisés (environ 5 semaines au rythme prévu).
- Valider les verdicts attendus du jeu de test (`jeu-de-test/attendus.json`, résumé dans la PR du 11.12). Points à trancher : DuPeyrou mis ⚪ (bon non relu) alors que la carte donne −20 à −32 % ; Leki Tyton Zero 🔴 sur un écart de 2,8 %.
- Activer ou non la relecture Claude des PR sur GitHub (`docs/relecture-pr.md`) : sans le secret, le job reste inerte.

## Journal des sessions
- **11.12.2026 — thread « Chiffrer le séjour Six Senses ».** D-013, PR 14. Dépense : 7 appels Google Hotels via Treg (0.105 $), quelques appels IA du jeu de test, 8 recherches SerpApi (plan gratuit).
- **11.12.2026 — thread jeu de test.** D-012 : 30 offres, attendus, rejeu, score de départ 38,8 %. Dépense : environ 120 appels Serper (crédits gratuits) et une soixantaine d'appels Haiku, moins de 0,50 $.
- **11.12.2026 — premier thread.** Gabarit adapté à Dealomètre, agent `chasseur-bons-plans`, socle Next.js avec tests et CI. Décisions D-003 à D-005. Non fait : le choix de la source de prix en production, reporté avant E2.
- **11.12.2026 — deuxième thread.** D-006 (prix du marché via Serper), H-06, étude des sources. Dépense : 0,002 $ via Treg.
- **11.12.2026 — deuxième thread, suite.** MVP (D-007, D-008) codé, premier passage réel, corrections D-009 et D-010 (PR 4 à 10). Site en ligne sur Vercel. Deux threads ouverts : jeu de test, et vins/lots/restaurants. Dépenses Treg : 0,008 $ au total. Modèle IA : `anthropic/claude-haiku-5.5`.
- **11.12.2026 — thread vins, lots, restaurants.** D-011, PR 12. Deux essais réels sur la branche (mode essai, rien sur `main`), environ 100 crédits Serper et moins de 1 $ d'IA.
