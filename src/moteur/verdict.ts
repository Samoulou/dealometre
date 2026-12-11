// Verdict d'un produit et d'une offre : fonctions pures, sans IA (plan : docs/plans/mvp.md, étape 4).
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
 */
export function verdictProduit(type: TypeOffre, prixQoqa: number | null, preuves: Preuve[]): Verdict {
  if (type === "experience") return blanc("Expérience : la méthode de comparaison des séjours et prestations n'est pas encore en service.");
  if (type === "non_comparable") return blanc("Bon d'achat, lot ou produit sans équivalent vendu ailleurs : pas de comparaison possible.");
  if (prixQoqa === null) return blanc("Le prix QoQa n'est pas public.");

  const memes = preuves.filter((p) => p.correspondance === "meme");
  const proches = preuves.filter((p) => p.correspondance === "proche");
  const base = memes.length > 0 ? memes : proches;
  if (base.length === 0) return blanc("Aucun marchand suisse sérieux ne vend ce produit, ou rien d'assez proche pour comparer.");

  let confiance: Confiance;
  if (memes.length === 0) confiance = "basse";
  else confiance = marchandsDistincts(memes) >= MARCHANDS_CONFIANCE_HAUTE ? "haute" : "moyenne";

  const reference = Math.min(...base.map((p) => p.prix));
  const ecart = (reference - prixQoqa) / reference;
  const reserves = [RESERVE_PORT];
  if (confiance === "basse") reserves.push("Pas de vente du même produit trouvée : comparaison au plus proche.");
  if (confiance === "moyenne") reserves.push("Un seul marchand suisse vend ce produit.");

  let couleur: Couleur;
  if (ecart >= SEUIL_VERT) couleur = "vert";
  else if (ecart >= SEUIL_ROUGE) couleur = "jaune";
  else couleur = "rouge";

  // Garde-fou 2 : un 🔴 exige une confiance haute ; sinon on reste invérifiable, en le disant.
  if (couleur === "rouge" && confiance !== "haute") {
    return blanc(
      `Trouvé à ${formatChf(reference)} chez un marchand suisse, mais pas assez de sources pour conclure.`,
      reference,
      ecart,
    );
  }
  // Une comparaison au plus proche ne suffit pas pour dire « vraie affaire ».
  if (couleur === "vert" && confiance === "basse") couleur = "jaune";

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
