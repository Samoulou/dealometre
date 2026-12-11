// Verdict d'un produit et d'une offre : fonctions pures, sans IA (plan : docs/plans/mvp.md, étape 4).
// Seul un « même produit » fait un prix de référence ; les produits proches servent de garde-fou.
import { societe } from "./marchands.ts";
import { MARCHANDS_CONFIANCE_HAUTE, SEUIL_ROUGE, SEUIL_VERT } from "./seuils.ts";
import type { Confiance, Couleur, Preuve, TypeOffre, Verdict } from "./types.ts";

const RESERVE_PORT =
  "Prix des marchands relevés sur Google Shopping, sans les frais de port ; le prix QoQa inclut la livraison.";

function blanc(reserve: string, reference: number | null = null, ecart: number | null = null): Verdict {
  return { couleur: "blanc", confiance: null, reference, ecart, reserves: [reserve] };
}

function marchandsDistincts(preuves: Preuve[]): number {
  return new Set(preuves.map((p) => societe(p.marchand))).size;
}

function formatChf(n: number): string {
  return `${n.toFixed(2)} CHF`;
}

/**
 * Verdict d'un produit.
 * @param prixQoqa prix QoQa, livraison comprise
 * @param preuves résultats des marchands retenus, déjà jugés par l'IA
 * @param bonus ce que QoQa ajoute en plus du produit (accessoires offerts), ou null
 */
export function verdictProduit(type: TypeOffre, prixQoqa: number | null, preuves: Preuve[], bonus: string | null = null): Verdict {
  if (type === "experience") return blanc("Expérience : la méthode de comparaison des séjours et prestations n'est pas encore en service.");
  if (type === "non_comparable") return blanc("Bon d'achat, lot ou produit sans équivalent vendu ailleurs : pas de comparaison possible.");
  if (prixQoqa === null) return blanc("Le prix QoQa n'est pas public.");

  const memes = preuves.filter((p) => p.correspondance === "meme");
  const proches = preuves.filter((p) => p.correspondance === "proche");
  if (memes.length === 0) {
    return blanc(
      proches.length > 0
        ? "Seuls des produits proches (autre version, contenance ou lot) sont vendus ailleurs : pas de comparaison sûre."
        : "Aucun marchand suisse sérieux ne vend ce produit.",
    );
  }

  const confiance: Confiance = marchandsDistincts(memes) >= MARCHANDS_CONFIANCE_HAUTE ? "haute" : "moyenne";
  const reference = Math.min(...memes.map((p) => p.prix));
  const ecart = (reference - prixQoqa) / reference;
  const reserves = [RESERVE_PORT];
  if (confiance === "moyenne") reserves.push("Un seul marchand suisse vend ce produit.");
  if (bonus) reserves.push(`QoQa inclut en plus : ${bonus}.`);

  let couleur: Couleur;
  if (ecart >= SEUIL_VERT) couleur = "vert";
  else if (ecart >= SEUIL_ROUGE) couleur = "jaune";
  else couleur = "rouge";

  if (couleur === "rouge") {
    // Garde-fou 2 : un 🔴 exige une confiance haute et un produit vendu tel quel.
    if (confiance !== "haute") {
      return blanc(`Trouvé à ${formatChf(reference)} chez un seul marchand suisse : pas assez de sources pour conclure.`, reference, ecart);
    }
    if (bonus) {
      return blanc(
        `Trouvé dès ${formatChf(reference)} ailleurs, mais QoQa ajoute : ${bonus}. Sans la valeur de ces extras, pas de conclusion.`,
        reference,
        ecart,
      );
    }
  }

  // Le seul prix public de la marque ne suffit pas pour dire « vraie affaire ».
  if (couleur === "vert" && memes.every((p) => p.officiel)) {
    couleur = "jaune";
    reserves.push("Seul le prix public de la boutique de la marque a été trouvé : souvent plus haut que le marché.");
  }

  // Une version proche vendue moins cher retire la « vraie affaire » si, comparé à elle, QoQa n'est plus 15 % en dessous.
  const procheMoinsCher = proches
    .filter((p) => p.prix < reference && (p.prix - prixQoqa) / p.prix < SEUIL_VERT)
    .sort((a, b) => a.prix - b.prix)[0];
  if (couleur === "vert" && procheMoinsCher) {
    couleur = "jaune";
    reserves.push(`Une version proche est vendue ${formatChf(procheMoinsCher.prix)} chez ${procheMoinsCher.marchand}.`);
  }

  return { couleur, confiance, reference, ecart, reserves };
}

const ORDRE: Couleur[] = ["vert", "jaune", "rouge"];

/** Verdict d'une offre : la couleur majoritaire de ses produits vérifiés, 🟡 en cas d'égalité, ⚪ si aucun. */
export function verdictOffre(verdicts: Verdict[]): Verdict {
  const verifies = verdicts.filter((v) => v.couleur !== "blanc");
  if (verifies.length === 0) {
    return verdicts[0] ?? blanc("Aucun produit vérifiable dans cette offre.");
  }
  const comptes = ORDRE.map((c) => verifies.filter((v) => v.couleur === c).length);
  const max = Math.max(...comptes);
  const gagnantes = ORDRE.filter((_, i) => comptes[i] === max);
  const couleur: Couleur = gagnantes.length === 1 ? gagnantes[0] : "jaune";

  const memeCouleur = verifies.filter((v) => v.couleur === couleur);
  const rang: Record<Confiance, number> = { basse: 0, moyenne: 1, haute: 2 };
  const confiances = (memeCouleur.length > 0 ? memeCouleur : verifies).map((v) => v.confiance as Confiance);
  const confiance = confiances.reduce((a, b) => (rang[a] <= rang[b] ? a : b));

  const reserves: string[] = [];
  if (verifies.length < verdicts.length) reserves.push(`${verdicts.length - verifies.length} produit(s) de l'offre invérifiable(s).`);
  if (gagnantes.length > 1) reserves.push("Les produits de l'offre n'ont pas tous le même verdict.");
  return { couleur, confiance, reference: null, ecart: null, reserves };
}
