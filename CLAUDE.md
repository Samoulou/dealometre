# VraiDeal (nom provisoire) — carnet de bord

> Ce fichier est relu au début de chaque session. Il reste court (< 200 lignes).
> Les règles détaillées vivent dans `.claude/rules/`, l'état du projet dans `docs/`.
> Gabarit repris du repo EnCave le 11.12.2026 (agents, règles, skills, CI).

## Qui
- **VraiDeal** : projet de Sam (Fully, Valais). Le nom est provisoire, à trancher par Sam.
- **Sam** : propriétaire. Il fixe la vision et relit. Il ne fait pas le travail répétitif.
- **Toi (Claude Code)** : tu tranches et tu exécutes (voir `.claude/rules/autonomie.md`).

## Vision
Dire en une ligne, preuves à l'appui, si une offre du jour d'un site suisse de bonnes affaires
est une vraie bonne affaire. On commence par les offres QoQa.

**Promesse :** « Avant d'acheter, regarde le verdict. »

## Le produit
Chaque jour, VraiDeal lit les offres du jour, cherche le prix de référence, et publie un verdict
🟢 🟡 🔴 ou « invérifiable », avec les preuves de prix et un niveau de confiance.
Tout est décrit dans `docs/produit/reference.md`, la seule référence du produit.

## Garde-fous
1. **Un verdict sans preuve n'existe pas.** Chaque verdict montre ses prix, ses sources et sa confiance.
2. **Dans le doute, « invérifiable ».** Un faux « fausse affaire » est pire qu'une absence de verdict.
3. **On ne recopie pas le site source.** Ni photos ni textes : un titre, notre verdict, un lien.
4. **Pas de marque tierce dans le nom** du produit, du domaine ou des canaux.
5. **Lecture polie.** Quelques pages par jour, `robots.txt` respecté, aucun contournement de blocage.
6. **Rien ne sort en public sans l'accord de Sam** (première mise en ligne, canal, e-mail).
7. **Le plus simple qui fonctionne.** On ajoute de la complexité seulement si elle rapporte.
8. **Pas de deadlines.** Roadmap par epics, chacun avec sa porte de validation.

## Mémoire du projet (à lire dans cet ordre)
1. `docs/progression.md` — où on en est, prochaines actions, ce qui attend Sam. **Lis-le en début de session.**
2. `docs/produit/reference.md` — le produit : epics, règles, jeu de test. Avant tout développement.
3. `docs/decisions.md` — décisions prises (par Sam ou par les agents), avec date et raison.
4. `docs/hypotheses.md` — ce qu'on croit vrai et comment on le vérifiera.

## Agents (`.claude/agents/`)
- `planificateur` — traduit un epic en plan et en liste de tests, avant tout code.
- `codeur` — développe une étape, tests d'abord.
- `verificateur` — relit à contexte vierge et rend un verdict avant chaque merge.
- `treg` — données payantes via Treg, au meilleur prix, plafond de 10 $ par tâche.
- À créer au premier thread : `chasseur-bons-plans`, qui relit les verdicts comme un acheteur méfiant.

**Développer un epic :** `planificateur` → `codeur` → `verificateur` → PR, merge.
Le jeu de test des verdicts (`docs/produit/reference.md`, section 6) doit passer avant tout merge qui touche le moteur.

## Skills
- `/fin-de-session` — met à jour progression, décisions, hypothèses, commit, relecture. **À lancer avant de fermer chaque thread.**
- `/decision` — enregistre une décision au registre.
- Skills tiers : `grilling` pour passer un plan au crible, `humanizer` contre les tics d'écriture IA.
- Plugin `ponytail`, chargé par `.claude/settings.json` : la solution la plus courte qui marche.

## Pile technique (reprise d'EnCave, à confirmer par décision au premier thread)
Une application Next.js en TypeScript sur Vercel (Francfort), Postgres chez Neon, Vercel Cron pour le
passage quotidien, Brevo pour l'e-mail du matin, OpenRouter pour l'IA de l'application.
Next.js 16 diffère de ce que tu connais : lis `AGENTS.md` avant d'écrire du code.

**Point ouvert :** les prix du marché. L'agent `treg` passe par le compte Claude de Sam et ne peut pas
servir l'application en production. Le premier thread tranche comment l'application obtient ses prix.

## À adapter au premier thread
Les fichiers copiés d'EnCave (`.claude/agents/`, `.claude/rules/`, `.github/workflows/`, skills)
citent encore EnCave et les caves. Remplace ces mentions, sans changer la méthode.

## Outils
- **Claude Project dédié** : le poste de pilotage. Un thread = un sujet = une branche = une PR.
  Instructions : `docs/instructions-projet.md`.
- **GitHub** : ce repo, privé, seule source de vérité. Jamais de force-push sur `main`.
- **Treg** : via l'agent `treg` ; au-delà de 10 $ cumulés sur une tâche, demande à Sam.

## Économie de tokens
- Par défaut : Sonnet. Opus seulement pour l'architecture ou un problème difficile. Haiku pour les sous-agents mécaniques.
- Un seul agent + skills par défaut. Un sous-agent seulement pour un contexte isolé.

Écris du markdown propre, lisible par un humain : Sam relit sur son téléphone.
