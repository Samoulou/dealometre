# Performance (D-057)

L'application est petite aujourd'hui ; elle doit rester rapide à chaque epic. Une cave l'ouvre sur son téléphone, souvent avec un mauvais réseau à la vigne.

## Budgets (téléphone, 390 px)
- **Changer de page dans l'application : moins de 300 ms** une fois la base réveillée. Repère du 3.12.2026 : environ 120 ms en local, 300 ms en production.
- **Une action (enregistrer, publier, archiver) : moins de 500 ms**, hors appel à l'IA.
- **Appel à l'IA (traduire, dicter) :** un retour visible tout de suite (bouton « L'IA écrit… »), un délai maximal nommé, et rien d'écrit en cas d'échec.

## À faire
- **Mesurer avant et après** tout changement qui touche la navigation, les données d'une page ou le chargement : `node scripts/mesurer-navigation.mjs <adresse de la liste des offres>`. Noter les chiffres dans la PR.
- **Peu d'allers-retours vers la base** : une transaction par affichage, une requête par table, pas de requête dans une boucle. Une même donnée lue une seule fois par affichage (`cache` de React, comme `caveOu404`).
- **Les appels lents hors transaction** (IA, stockage), comme `proposerTraduction`, `ajouterPhoto`, `dicterOffre`.
- **Images légères** : réduites dans le navigateur avant l'envoi, taille fixe à l'affichage.
- **Pas de dépendance lourde côté navigateur** sans raison écrite dans la PR.

## À ne pas faire
- **Pas de `loading.tsx`** : mesuré le 3.12.2026, il fait passer un changement de page de 120 à 830 ms (D-056). Un indicateur de chargement passe par le lien touché (`useLinkStatus`) et se mesure avant d'être gardé.
- Pas de cache partagé entre caves pour aller plus vite : le cloisonnement passe avant (D-049).

## Connu
- La base Neon gratuite s'endort après 5 minutes sans visite : le premier affichage après une pause prend environ une seconde de plus. Ça disparaît avec le plan payant de Neon prévu au lancement de la cave pilote.
