# Git, PR et relecture (D-039)

- **Un thread = une branche = une PR.** Titre en français, résumé en 3 lignes (fait, décidé, à trancher par Sam).
- **Avant chaque merge, le `verificateur` relit** à contexte vierge (il reçoit la PR et la commande `git diff origin/main...HEAD`).
- **Son verdict est posté sur la PR**, en commentaire, avant le merge : `gh api repos/EnCave-organization/EnCave/issues/<n>/comments -f body=@verdict.md`. Le commentaire commence par « Relecture du vérificateur » et finit par le pied de page Claude Code. Sam relit ainsi depuis GitHub, après coup.
- **Merge seulement sur `OK pour merge`.** Sur `BLOQUANT` : corriger, relancer le `verificateur`, poster le nouveau verdict.
- **Relecture Claude sur GitHub** (`.github/workflows/relecture-claude.yml`) : quand le secret est en place, Claude commente chaque PR ouverte, et répond à « @claude » dans les commentaires. C'est un second avis pour Sam : il ne bloque pas le merge. Si son commentaire arrive après le merge et signale un vrai problème, le thread suivant le corrige.
- Jamais de force-push sur `main`. Pas de secret dans le repo : ils vivent dans les secrets GitHub.
