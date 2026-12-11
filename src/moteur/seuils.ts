// Seuils du verdict, réunis ici pour être recalés sur le jeu de test (référence, section 6).

/** QoQa au moins 15 % moins cher que la référence : vraie affaire. */
export const SEUIL_VERT = 0.15;
/** Moins de 3 % d'écart (ou plus cher) : moins cher ou équivalent ailleurs. */
export const SEUIL_ROUGE = 0.03;
/** Marchands « même produit » qu'il faut pour une confiance haute. */
export const MARCHANDS_CONFIANCE_HAUTE = 2;
/** Produits vérifiés au plus par offre (coût du passage, H-05) ; un article déjà cherché dans l'offre ne coûte rien de plus. */
export const PRODUITS_PAR_OFFRE = 4;
