# Performance

Dealomètre a deux moments qui comptent : la page publique, lue au téléphone avant d'acheter, et le passage quotidien, qui lit les offres et cherche les prix.

## Budgets
- **Page publique (offres du jour, page de preuves), téléphone, 390 px : affichée en moins d'une seconde**, sans appel externe au moment de l'affichage. Les verdicts sont calculés par le passage quotidien et lus en base.
- **Passage quotidien : il tient dans la durée maximale d'une fonction Vercel.** Si le nombre d'offres grandit, on découpe par offre plutôt que d'allonger la fonction.
- **Coût du passage :** chaque appel payant est compté ; le total du mois reste sous l'hypothèse H-05 (`docs/hypotheses.md`).

## À faire
- **Mesurer avant et après** tout changement qui touche une page publique ou le passage quotidien, et noter les chiffres dans la PR.
- **Peu d'allers-retours vers la base** : une requête par table, pas de requête dans une boucle.
- **Les appels lents (prix, IA, lecture d'une page) hors de l'affichage** : jamais pendant qu'un visiteur attend.
- **Pas de dépendance lourde côté navigateur** sans raison écrite dans la PR.

## Connu
- La base Neon gratuite s'endort après 5 minutes sans visite : le premier affichage après une pause prend environ une seconde de plus (mesuré sur EnCave le 3.12.2026, à remesurer ici).
