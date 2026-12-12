---
type: registre
maj: 2026-12-11
---

# Registre des décisions

> On n'efface jamais une décision. Si elle change, on en ajoute une nouvelle
> et on marque l'ancienne « Remplacée par D-xxx ».
> Format : ID · date · décision · pourquoi · statut.

## D-001 · 11.12.2026 · Reprendre le gabarit EnCave
**Décision :** le projet reprend la méthode du repo EnCave (CLAUDE.md, agents planificateur, codeur, verificateur, treg, règles, skills, CI), dans un repo et un Claude Project séparés.
**Pourquoi :** Sam l'a trouvée rapide, propre et efficace ; le garde-fou « le terroir d'abord » d'EnCave exclut ce projet de son repo.
**Décidé par :** Sam
**Statut :** active

## D-002 · 11.12.2026 · Dans le doute, « invérifiable »
**Décision :** un verdict n'est publié qu'avec ses preuves et sa confiance ; sans équivalent sûr, le verdict est ⚪.
**Pourquoi :** un faux « fausse affaire » trompe l'acheteur et expose juridiquement.
**Décidé par :** agent
**Statut :** active

## D-003 · 11.12.2026 · Règles reprises d'EnCave et adaptées
**Décision :** les règles d'autonomie, de git et de notes, les agents et les skills copiés d'EnCave valent ici, une fois leurs mentions d'EnCave remplacées. Le verdict du vérificateur se poste sur les PR de `Samoulou/dealometre`. Une mise en ligne publique s'ajoute à ce que Sam tranche. La règle de performance est réécrite pour la page publique et le passage quotidien.
**Pourquoi :** garder la méthode que Sam connaît ; tel quel, `git.md` faisait commenter le repo EnCave et `performance.md` parlait d'écrans qui n'existent pas ici. Alternative écartée : repartir de règles vierges.
**Décidé par :** agent
**Statut :** active

## D-004 · 11.12.2026 · Pile technique : Next.js seul pour le socle, le reste au premier besoin
> Précisée par D-008 pour le stockage et le passage quotidien du MVP.
**Décision :** socle en Next.js 16, React 19 et TypeScript, tests Vitest et Playwright à 390 px, CI GitHub Actions, `vercel.json` (main seulement, Francfort). Postgres Neon avec Drizzle, Vercel Cron, Brevo et OpenRouter restent la cible, ajoutés chacun avec le premier epic qui en a besoin. Pas de Tailwind ni de design system pour l'instant : une feuille de style simple. La CI tourne sans base de données jusqu'à la première table.
**Pourquoi :** même pile qu'EnCave, que les agents et Sam connaissent ; le plus simple qui fonctionne (garde-fou 7) interdit d'installer ce qui ne sert pas encore. Alternative écartée : copier tout le `package.json` d'EnCave (Stripe, GSAP, agendas), inutile ici.
**Décidé par :** agent
**Statut :** active

## D-005 · 11.12.2026 · Site fermé aux moteurs de recherche jusqu'à l'accord de Sam
**Décision :** `robots.txt` interdit tout le site et les pages portent `noindex`, avec un test pour chacun. On l'ouvre par une décision de Sam, au moment de la première mise en ligne publique.
**Pourquoi :** garde-fou 6 ; un déploiement Vercel est joignable par quiconque a l'adresse, autant qu'il ne soit pas référencé. Ce n'est pas une protection d'accès : une adresse partagée reste lisible.
**Décidé par :** agent
**Statut :** active

## D-006 · 11.12.2026 · Prix du marché en production : Google Shopping via Serper, derrière une interface
**Décision :** l'application obtient les prix des produits de marque par Google Shopping (Suisse, français) via l'API Serper, avec une clé à elle rangée dans les secrets Vercel. Les produits de producteur et les expériences passent par une recherche web Serper puis la lecture polie de la page du vendeur, le prix étant extrait par l'IA. Le moteur ne connaît qu'une interface « source de prix » : changer de fournisseur ne touche qu'un fichier. Plan B si le jeu de test le demande : DataForSEO (liste des vendeurs avec liens). Treg reste l'outil des agents pour construire le jeu de test, pas celui de l'application.
**Pourquoi :** testé le 11.12.2026, Google Shopping en Suisse rend les grands marchands suisses avec leur prix en CHF ; Serper est le moins cher fiable (2 crédits par recherche, 2 500 crédits offerts, environ 300 recherches par mois prévues, donc rien à payer pendant des mois, bien sous H-05). Alternatives écartées : toppreise.ch (pas d'API, bloque les centres de données : garde-fou 5), SerpApi (abonnement), Treg en production (compte de Sam). Détail : `docs/etudes/sources-de-prix.md`.
**Décidé par :** agent
**Statut :** active

## D-007 · 11.12.2026 · Sources de prix par type d'offre
**Décision :** une table par type d'offre (référence produit, section 3.1) fixe où chercher le prix : d'abord ce que QoQa inclut, puis le site officiel, puis les marchands suisses de la catégorie. Pour un produit de marque, la référence est le meilleur prix marchand, le site officiel ne donne que le prix conseillé. Occasions, petites annonces et marchands étrangers sont exclus. Tout passe par Serper (D-006) : Google Shopping pour les produits, recherche web pour trouver le site officiel.
**Pourquoi :** Sam a proposé cet ordre le 11.12.2026 (site officiel, avantages QoQa, marketplaces, toppreise, Galaxus, Digitec). On le garde, avec un ajustement : le prix conseillé de la marque est souvent au-dessus du marché, et le prendre comme référence ferait passer de fausses affaires pour des vraies. Alternative écartée : toppreise.ch, qui bloque les serveurs (garde-fou 5) ; Digitec et Galaxus remontent déjà par Google Shopping.
**Décidé par :** agent, sur la proposition de Sam
**Statut :** active

## D-008 · 11.12.2026 · Architecture du MVP : passage dans GitHub Actions, verdicts en fichiers JSON
**Décision :** le passage quotidien tourne dans GitHub Actions (deux fois par jour, après les nouvelles offres de midi et du soir). Il lit les offres par l'API publique que QoQa ouvre aux agents (`api.qoqa.ch/v2/agents`, sans clé), cherche les prix (Serper, D-006), demande à l'IA de juger « même produit » (OpenRouter, modèle `anthropic/claude-haiku-5.5` par défaut), calcule le verdict, et enregistre le tout en fichiers JSON dans `donnees/`, sur `main`. Le site Next.js lit ces fichiers et se reconstruit à chaque passage : pages statiques, aucun appel externe à l'affichage. Pas de base de données ni de Vercel Cron pour le MVP. Les expériences (hôtel, restaurant, spa) reçoivent ⚪ tant que leur méthode n'est pas en service.
**Pourquoi :** le plus simple qui fonctionne (garde-fou 7). Une trentaine d'offres vivent en même temps : des fichiers suffisent, et git garde l'historique des prix (E6) sans rien ajouter. Sam n'a que deux clés à poser dans les secrets GitHub, pas de compte Neon. L'API agents de QoQa est la lecture la plus polie possible (garde-fou 5). Remplace en partie D-004 : Neon, Drizzle et Vercel Cron attendent le jour où les fichiers ne suffisent plus. Alternatives écartées : Neon + Vercel Cron (deux comptes et une base pour 30 lignes par jour), lire les pages HTML de QoQa (moins poli, plus fragile).
**Décidé par :** agent
**Statut :** active

## D-009 · 11.12.2026 · Seul le « même produit » fait un verdict
**Décision :** après le premier passage réel, le prix de référence ne vient que d'un marchand qui vend le même produit. Un produit « proche » (autre version, contenance, lot) ne donne plus de verdict à lui seul : ⚪. S'il est vendu moins cher que la référence, il retire le 🟢 (au mieux 🟡, avec le prix en réserve). Les accessoires offerts par QoQa sont signalés et empêchent le 🔴. La boutique officielle de la marque compte comme marchand suisse (D-007), mais son seul prix public ne donne pas de 🟢. Les annonces en double sont fusionnées. Les seuils (15 % et 3 %) ne bougent pas : trop peu de verdicts pour les recaler.
**Pourquoi :** sur 31 offres, deux 🟢 reposaient sur une version plus chère alors qu'une version proche était vendue presque au prix de QoQa (masque POC Zonula : 🟢 à 42 % au lieu d'environ 6 %), et des 🟡 « confiance basse » comparaient des produits différents (montre Edox). Garde-fou 2. Remplace la phrase « comparaison au plus proche, confiance basse » de la référence produit, section 4.
**Décidé par :** agent
**Statut :** active

## D-010 · 11.12.2026 · « Même produit » : titre abrégé accepté, autre matière écartée, revendeurs exclus
**Décision :** l'IA compte comme « même produit » un titre de marchand moins précis qui nomme le même modèle (matière ou couleur non indiquée). Une autre matière annoncée, un autre type de produit (pantoufle au lieu de sabot) ou une édition spéciale devient « autre » : ces produits ne retirent plus le 🟢. « Proche » est réservé à une version qu'un acheteur prendrait à la place (génération voisine, autre verre, autre contenance). Les revendeurs et la seconde main (« resell », « occasion », « seconde main »…) sont écartés comme les petites annonces. Les verdicts en cours sont recalculés. Ajout du même jour : la requête Google Shopping tient en 2 à 4 mots (marque + modèle, sans matière ni type de produit), car « Birkenstock Boston sabot cuir velours » ne trouvait plus aucune Birkenstock. Et une version proche ne retire le 🟢 que si, comparé à elle, QoQa n'est plus 15 % en dessous (la Boston de la boutique à 185 CHF retirait le 🟢 d'une offre à 119 CHF).
**Pourquoi :** Sam a relevé que les Birkenstock Boston à 129 CHF étaient 🟡 au lieu de 🟢. La seule référence venait d'un revendeur (Resell-lausanne.ch), Manor (165 CHF) et la boutique Birkenstock étaient classés « proche » faute de matière dans le titre, et une pantoufle Boston LEOI à 69.90 CHF retirait le 🟢. Complète D-009.
**Décidé par :** agent
**Statut :** active

## D-011 · 11.12.2026 · Lots découpés en articles, prix lus sur les pages, expériences comparées au site officiel
**Décision :** l'IA découpe la variante QoQa comparée en articles avec leur quantité ; la référence d'un lot ou d'un carton est la somme des prix unitaires (un article sans prix sûr : ⚪). Quand Google Shopping ne trouve pas le même produit, le moteur cherche sur le web, lit au plus 3 pages de vendeurs suisses (robots.txt respecté, une page par seconde) et l'IA y relève le prix avec la phrase exacte qui le porte ; une citation introuvable sur la page est rejetée. Les expériences ne sont plus ⚪ d'office : chaque variante du bon est décomposée (menu × personnes, accord mets-vins, crédit à sa valeur faciale) et comparée au même menu ou à la même prestation sur le site officiel, cartes PDF comprises. Le prix du site officiel d'un établissement, cité mot pour mot, vaut une confiance haute. 4 produits vérifiés par offre au lieu de 3, un article commun n'étant cherché qu'une fois. Le passage peut revérifier des offres (`RECALCUL`) et tourner en essai sans rien écrire sur `main`.
**Pourquoi :** Sam a relevé le 11.12.2026 que trop d'offres restaient ⚪, que des lots étaient comparés comme un seul article (le carton de 3 Trocla Nera à 96 CHF était comparé au prix d'une bouteille), et qu'un restaurant se juge au même menu sur son site, avantages QoQa compris. La citation exigée garde la règle « pas de verdict sans preuve » face à une IA qui lit des pages. Alternatives écartées : un service payant de lecture de pages (inutile, la lecture directe suffit et reste polie), Google Hotels pour les hôtels (payant, à justifier par le jeu de test, D-006), lire les prix au domaine en euros (marchands étrangers exclus, référence section 3.1).
**Décidé par :** agent, sur la demande de Sam
**Statut :** active

## D-012 · 11.12.2026 · Jeu de test : 30 offres réelles, réponses enregistrées, un score par produit
**Décision :** le jeu de test (référence, section 6) vit dans `jeu-de-test/` : le contenu de 30 offres QoQa relevées le 11.12.2026 (23 en cours, 7 terminées), le verdict attendu par offre et par produit, et les réponses Serper et OpenRouter enregistrées une par appel (clé = adresse + corps, sans la clé d'API). `pnpm jeu-de-test` rejoue le moteur gratuitement et écrit `score.md`. Le score se calcule par produit : juste +1, ⚪ au lieu d'une couleur 0, mauvaise couleur −1, 🟢 à tort −2, 🔴 à tort −3. Second chiffre : les couleurs attendues trouvées. Le workflow « Jeu de test » tourne à chaque push d'une branche qui touche le moteur : il enregistre les seuls appels nouveaux (une consigne ou une requête changée), pousse les réponses et le score sur la branche, et échoue si le score recule. Les verdicts attendus sont proposés par `chasseur-bons-plans` et validés par Sam.
**Pourquoi :** mesurer avant d'optimiser. Le jugement de l'IA varie d'un appel à l'autre (deux largeurs Boston, deux verdicts) : sans réponses figées, on ne sait pas si un changement aide. Le rejeu coûte zéro ; l'enregistrement d'un changement coûte quelques centimes. Pénalités inégales : garde-fou 2. Alternatives écartées : noter l'offre entière (la règle d'agrégation brouille le résultat), enregistrer au niveau du juge plutôt que du HTTP (un changement de consigne ne se verrait pas), offres inventées (le moteur doit réussir sur du réel).
**Décidé par :** agent
**Statut :** active

## D-013 · 11.12.2026 · Hôtels : la même chambre sur Google Hotels, à 4 dates de la validité
**Décision :** pour un séjour à l'hôtel, le moteur lit la validité du bon et ses exclusions sur la fiche QoQa, choisit 4 mercredis répartis sur cette période, et relève sur Google Hotels (API SerpApi, clé `SERPAPI_API_KEY`) les tarifs de l'établissement pour le nombre d'adultes du bon. L'IA dit quelles chambres sont la même que celle du bon ; par date, on garde le tarif le plus bas de cette chambre, avec petit-déjeuner si le bon l'inclut (sans, sinon). La chambre vaut la médiane des dates ; il faut au moins 3 dates. Le reste se valorise comme en D-011 : crédit à sa valeur faciale, autres prestations sur le site officiel. Les preuves montrent chaque date et la fourchette. Confiance moyenne au plus, donc jamais de 🔴 : un prix qui dépend de la date choisie ne permet pas de dire « moins cher ailleurs » (garde-fou 2). Sans clé, rien ne change : l'hôtel reste ⚪.
**Pourquoi :** Sam a demandé le 11.12.2026 de juger l'offre Six Senses (⚪) en décomposant chambre et repas. Le site d'un hôtel n'affiche ses prix qu'après le choix d'une date ; Google Hotels les donne par chambre, avec petit-déjeuner et annulation. Essai : Terrace Room avec petit-déjeuner 548, 707, 835 et 550 CHF (avril à septembre 2027) ; médiane 628.50 + crédit 180 = 808.50 contre 699 : −13.5 %, 🟡. Le mercredi, parce que le week-end est souvent limité pour les bons et plus cher : la référence reste prudente. Le tarif non remboursable, parce qu'un bon est prépayé. Coût : 4 recherches par séjour, dans le plan gratuit SerpApi (250 par mois, H-07).
**Alternatives écartées :** lire le moteur de réservation de l'hôtel (pages dynamiques, contournement, garde-fou 5) ; DataForSEO (dépôt minimum de 50 $) ; la date la moins chère comme référence (un bon se garde pour l'été aussi : trop sévère) ; Treg en production (réservé aux agents).
**Décidé par :** agent, sur la demande de Sam
**Statut :** active

## D-014 · 11.12.2026 · Un verdict coloré se prouve par deux vendeurs, et un 🟢 est mis à l'épreuve
**Décision :** (1) Une couleur 🟢 ou 🟡 exige que chaque part du produit ait deux vendeurs de sociétés différentes (ou le site officiel de l'établissement, ou une nuitée datée D-013). Sur un seul vendeur, le verdict est ⚪, avec le prix trouvé en réserve. Le 🔴 garde ses règles (D-011). (2) Avant un 🟢, le moteur cherche à le contredire : il lit les pages de marchands suisses (recherche web) pour trouver un prix plus bas, même quand Google Shopping donne déjà deux vendeurs. (3) Quand la requête courte ne trouve pas le même produit, une seconde requête Shopping reprend le nom QoQa avec la marque (« Leki Hevon Zero » trouvait des bâtons, « Leki Gants de ski Hevon Zero » trouve les gants). (4) La boutique suisse de la marque (« Columbia Sportswear - Switzerland ») est reconnue comme telle : son prix public seul ne fait pas de 🟢. (5) « Lot de 3 sacs à poussière … inclus » désigne des accessoires offerts, pas trois robots. (6) Jeu de test : la recherche web est enregistrée avec ses résultats (elle l'était vide : ni le site officiel ni les pages de marchands n'étaient trouvés au rejeu), et une page injoignable est enregistrée comme telle pour que le rejeu soit reproductible.
**Pourquoi :** Sam veut que le moteur se fiabilise seul, catégorie par catégorie (11.12.2026). Le jeu de test montrait 8 faux 🟢, dus à un seul prix haut (Galaxus 257 pour un masque vendu 159 ailleurs), au lot d'accessoires compté comme trois robots (Roborock 3 × 643 CHF), ou à la boutique de la marque. Garde-fous 1 et 2 : un prix unique peut être un prix catalogue, une fiche périmée ou une erreur. Résultat : score 50,7 % → 70,1 %, couleurs trouvées 5/15 → 15/21, faux 🔴 0, faux 🟢 8 → 4. Les attendus ont été revus en même temps (réaudit `chasseur-bons-plans` et prix cités par le moteur, voir la PR) : la comparaison n'est donc pas à attendus constants.
**Alternatives écartées :** 🟡 au lieu de ⚪ sur un seul vendeur (essayé : un prix unique non confirmé n'est pas une preuve, et le score reculait) ; ne compter que les vendeurs indépendants de la marque pour la confiance (trop sévère pour Last Tracks III, Manor et Columbia à 240) ; prendre la médiane des prix plutôt que le plus bas (moins prudent).
**Décidé par :** agent
**Statut :** active

## D-015 · 11.12.2026 · Expériences : conditions du bon, accord nommé d'après son menu, soins et activités
**Décision :** l'analyse d'une expérience relève jusqu'à 4 conditions du bon (validité, jours et horaires, exclusions, ce qui n'est pas compris), affichées avec chaque verdict. L'accord mets-vins devient « Accord mets-vins du Menu X », pour que l'IA le retrouve sur la carte. Un bon valable seulement à un créneau étroit (midi, semaine, basse saison) le porte dans son libellé, pour être comparé au prix de ce créneau. Un soin se décompose par soin et par durée, une activité par durée ou nombre de tours. Une analyse qui ne reconnaît aucune prestation est relue une fois, avec un rappel. Sur le site officiel, les autres pages du même site renvoyées par la recherche (réservation, tarifs) sont lues avant les liens découverts.
**Pourquoi :** Sam veut qu'on vérifie les disponibilités, les exclusions et les conditions (11.12.2026). Au jeu de test, l'accord du Menu d'Antan restait « proche » faute de menu nommé (offre ⚪) ; il est trouvé à 50 CHF et l'offre devient 🟢 (285 contre 380). L'analyse de Six Senses avait rendu « aucune prestation » une fois sur trois en production. Le simulateur Nürburgring (60 min à 49 CHF contre 85 CHF) avait son tarif sur une page de réservation que l'exploration ne lisait pas.
**Alternatives écartées :** baisser la valeur d'un bon selon ses restrictions par un coefficient (arbitraire, pas une preuve) ; compter un élément non chiffré à zéro comme borne basse (sûr, mais n'a rien changé au jeu de test : gardé pour plus tard).
**Décidé par :** agent
**Statut :** active

## D-016 · 12.12.2026 · Le site résume chaque verdict en deux lignes, le détail est replié
**Décision :** la carte d'une offre montre le verdict, le titre, deux lignes « pourquoi », la ligne week-end des bons de repas, et les liens. Ligne 1 : la comparaison (« QoQa 139,90 CHF contre 240,00 CHF chez Manor.ch et 1 autre vendeur : 42 % moins cher sur QoQa »), ou la raison du ⚪. Ligne 2 : ce qui permet d'y croire, ou pourquoi on ne conclut pas. Les deux lignes sont tirées des données du verdict (`src/site/resume.ts`), sans appel à l'IA à l'affichage. La page de preuves met ces deux lignes en haut ; les réserves, les produits et les tableaux de prix sont dans un bloc « Le détail » replié, ouvert d'un geste.
**Pourquoi :** Sam a demandé le 12.12.2026 « moins d'infos et 2 lignes pour résumer la réflexion de l'IA ». Tirer le résumé des données plutôt que d'un texte écrit par l'IA garde le résumé exact (il ne peut pas dire autre chose que le verdict, garde-fou 1) et ne coûte rien. Les preuves restent sur la page, à un geste.
**Alternatives écartées :** un résumé écrit par l'IA pendant le passage (un appel de plus par offre, et un texte qui peut contredire les chiffres) ; supprimer les tableaux de prix (garde-fou 1).
**Décidé par :** agent, sur la demande de Sam
**Statut :** active

## D-017 · 12.12.2026 · Un prix qu'on ne peut plus payer n'est pas une référence
**Décision :** quand l'IA lit un prix sur la page d'un marchand et écrit dans sa raison que l'article est « plus disponible », « épuisé », « en rupture » ou « ausverkauft », le prix est écarté. L'IA le signalait déjà d'elle-même ; le moteur n'en tenait pas compte. Complément du 12.12 : l'extrait cité est lu aussi, et « pas disponible » ou « indisponible » comptent (boutique Morand : « CHF 53.90 … Pas disponible à la vente » gardé à tort comme référence de la Vieille Williamine, offre 101092).
**Pourquoi :** Sam a demandé dès le 11.12.2026 de vérifier les disponibilités. Au jeu de test, le pantalon Shafer Canyon II était comparé à 155 CHF chez un marchand dont la page disait « Ce produit n'est plus disponible ». Un prix qu'on ne peut plus payer gonfle le rabais : c'est un 🟢 à tort en puissance (garde-fou 2).
Jeu de test : 73,2 % → 74,6 %, faux 🟢 4 → 3 (Smoke Trail : 65 CHF chez Hardloop, toutes tailles épuisées). La veste Snowy Summit passe de 🟢 à ⚪ pour la même raison : il ne reste que la boutique de la marque, et c'est juste.
**Alternatives écartées :** un champ `disponible` dans la consigne (essayé : changer la consigne fait rejouer tous les appels IA, et la variance du modèle a masqué l'effet, score 71,8 %) ; garder le prix avec une réserve (il compterait encore dans la référence) ; vérifier le stock taille par taille (trop de pages).
**Décidé par :** agent
**Statut :** active

## D-018 · 12.12.2026 · Spiritueux : « liqueur » chez le producteur, « eau-de-vie » chez QoQa, même article
**Décision :** quand un article lu est un spiritueux, la consigne de lecture des prix ajoute une règle : même producteur, même nom, même contenance et même degré, c'est le même article, même si l'un dit « liqueur » et l'autre « eau-de-vie ». Le complément n'est ajouté que pour les spiritueux, pour ne pas toucher aux autres lectures. Le coffret Morand (101092) entre au jeu de test.
**Pourquoi :** Sam a trouvé en un clic la Vieille Prune Morand à 50.79 CHF sur la boutique du producteur, en stock, même coffret. Le moteur l'avait classée « proche » à cause du mot « liqueur » et gardait 55 CHF comme référence : l'offre semblait 9 % moins chère, elle l'est de 1.8 %. C'est un 🟡 qui aurait dû être 🔴 ou ⚪.
**Alternatives écartées :** changer la consigne pour tous les articles (fait rejouer tous les appels IA, variance du modèle, voir D-017) ; ignorer le mot par une règle de texte (le jugement du même produit reste à l'IA).
**Décidé par :** agent, sur la remarque de Sam
**Statut :** active
