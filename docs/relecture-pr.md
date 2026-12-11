---
type: guide
maj: 2026-12-02
---

# Relecture des PR par Claude

> Décision : [[decisions]] D-039. Règle des threads : `.claude/rules/git.md`.

## Ce qui tourne déjà (0 $, rien à faire)
Avant chaque merge, le `verificateur` relit la PR à contexte vierge et **poste son verdict en commentaire sur la PR**. Tu le lis sur GitHub, depuis ton téléphone.

## Ce qui attend ton feu vert : Claude dans GitHub
Le fichier `.github/workflows/relecture-claude.yml` est en place mais **dort** tant qu'il n'a pas de clé. Une fois réveillé :
- Claude commente chaque PR à son ouverture (verdict + 5 points max, en français) ;
- tu peux écrire « @claude explique-moi ce changement » dans n'importe quel commentaire de PR, il répond.

### Option recommandée : ton abonnement Claude (0 $ de plus)
La relecture puise dans les limites de ton abonnement Pro ou Max, comme un thread.

1. **Créer le jeton.** Sur ton PC Windows, avec l'app Claude ouverte, dis-le dans le thread : je lance `claude setup-token` sur ton PC. Une page s'ouvre dans ton navigateur : clique **Autoriser**. Un jeton qui commence par `sk-ant-oat` s'affiche : copie-le.
   - Si tu préfères le faire seul : ouvre PowerShell, tape `claude setup-token`, Entrée, puis pareil.
2. **Le donner à GitHub.** Ouvre <https://github.com/EnCave-organization/EnCave/settings/secrets/actions/new> (marche sur téléphone).
   - Name : `CLAUDE_CODE_OAUTH_TOKEN`
   - Secret : colle le jeton
   - Clique **Add secret**.
3. **Résultat attendu :** à la PR suivante, un commentaire « Claude » apparaît en 2 à 5 minutes. Dans l'onglet **Actions** du repo, le job « Relecture Claude » est vert.
4. **Si ça bloque :** l'onglet Actions montre l'erreur ; dis-le dans un thread, je corrige. Si GitHub dit que l'app Claude n'est pas installée : <https://github.com/apps/claude> → **Configure** → coche `EnCave`.

### Option payante : une clé API
Tout se fait depuis le téléphone, mais c'est une dépense.
1. <https://console.anthropic.com> → Billing : acheter des crédits (5 $ minimum) et fixer une limite mensuelle (Limits).
2. API Keys → **Create Key** → copie la clé `sk-ant-api…`.
3. Même étape 2 que plus haut, avec le nom `ANTHROPIC_API_KEY`.

**Coût estimé :** Sonnet 5.5 coûte 2 $ par million de tokens lus et 10 $ par million écrits (source : grille des modèles Anthropic, <https://www.anthropic.com/pricing>, relevée le 2.12.2026). Une relecture de PR de doc lit 50 à 150k tokens (en bonne partie en cache) et en écrit quelques milliers : **5 à 30 centimes**. À 20 ou 40 PR par mois : **2 à 10 $ par mois**, plus les « @claude ». Estimation, pas une mesure : la limite mensuelle de la console sert de garde-fou.

## Écarté
- **Rendre la relecture GitHub bloquante** avant merge : les threads attendraient le check à chaque PR. On le reverra quand le code du produit arrivera, avec la CI.
- **Relire à chaque push** (`synchronize`) : coûte plus pour peu de gain, les threads poussent souvent.
