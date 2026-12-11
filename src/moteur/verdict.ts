// Verdict d'un produit et d'une offre : fonctions pures, sans IA (plan : docs/plans/mvp.md, étape 4).
// Seul un « même produit » fait un prix de référence ; les produits proches servent de garde-fou.
import { societe } from "./marchands.ts";
import { mediane } from "./hotels.ts";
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

/** Une part du produit vendu par QoQa, avec les preuves de son prix à l'unité. */
export interface PartAPrixer {
  description: string;
  quantite: number;
  preuves: Preuve[];
}

/**
 * Verdict d'un produit vendu tel quel.
 * @param prixQoqa prix QoQa, livraison comprise
 * @param preuves résultats des marchands retenus, déjà jugés par l'IA
 * @param bonus ce que QoQa ajoute en plus du produit (accessoires offerts), ou null
 */
export function verdictProduit(type: TypeOffre, prixQoqa: number | null, preuves: Preuve[], bonus: string | null = null): Verdict {
  if (type === "experience") return blanc("Expérience : la prestation n'a pas été trouvée sur le site officiel de l'établissement.");
  return verdictComposants(type, prixQoqa, [{ description: "", quantite: 1, preuves }], bonus);
}

/**
 * Verdict d'un lot, d'un carton ou d'un bon (D-011) : la référence est la somme des prix à l'unité
 * de chaque part, multipliés par leur quantité. Une part sans prix sûr rend le tout invérifiable.
 */
export function verdictComposants(type: TypeOffre, prixQoqa: number | null, parts: PartAPrixer[], bonus: string | null = null): Verdict {
  if (type === "experience") {
    if (parts.length === 0) return blanc("Expérience : aucune prestation à comparer n'a été reconnue dans l'offre.");
    // Une expérience se compare seulement au site officiel de l'établissement (référence, section 3.1).
    parts = parts.map((p) => ({ ...p, preuves: p.preuves.filter((x) => x.source === "site" || x.source === "qoqa" || x.source === "hotel") }));
  }
  if (type === "non_comparable") return blanc("Bon d'achat, lot ou produit sans équivalent vendu ailleurs : pas de comparaison possible.");
  if (prixQoqa === null) return blanc("Le prix QoQa n'est pas public.");
  if (parts.length === 0) return blanc("Aucun produit à comparer n'a été reconnu.");

  const multi = parts.length > 1 || parts[0].quantite !== 1 || type === "experience";
  const memes = (p: PartAPrixer) => p.preuves.filter((x) => x.correspondance === "meme");
  const proches = (p: PartAPrixer) => p.preuves.filter((x) => x.correspondance === "proche");

  const manquantes = parts.filter((p) => memes(p).length === 0);
  if (manquantes.length > 0) {
    if (!multi) {
      return blanc(
        proches(parts[0]).length > 0
          ? "Seuls des produits proches (autre version, contenance ou lot) sont vendus ailleurs : pas de comparaison sûre."
          : "Aucun marchand suisse sérieux ne vend ce produit.",
      );
    }
    return blanc(`Pas de prix sûr pour : ${manquantes.map((p) => p.description).join(" ; ")}.`);
  }

  // Une nuitée relevée à plusieurs dates (D-013) : la médiane des dates, chacune à son tarif le plus bas. Sinon : le moins cher.
  const datee = (p: PartAPrixer) => memes(p).every((x) => x.source === "hotel");
  const prixParDate = (p: PartAPrixer) => {
    const parDate = new Map<string, number>();
    for (const x of memes(p)) parDate.set(x.date ?? "", Math.min(parDate.get(x.date ?? "") ?? Infinity, x.prix));
    return [...parDate.values()];
  };
  const prixUnitaire = (p: PartAPrixer) => (datee(p) ? arrondi(mediane(prixParDate(p))) : Math.min(...memes(p).map((x) => x.prix)));
  const reference = arrondi(parts.reduce((s, p) => s + p.quantite * prixUnitaire(p), 0));
  const ecart = (reference - prixQoqa) / reference;

  // Confiance haute : deux sociétés vendent la même chose, ou le prix vient du site officiel de l'établissement, cité mot pour mot.
  const sure = (p: PartAPrixer) => marchandsDistincts(memes(p)) >= MARCHANDS_CONFIANCE_HAUTE || memes(p).every((x) => x.source === "site" || x.source === "qoqa");
  // Un prix d'hôtel dépend de la date choisie : jamais une confiance haute, donc jamais de 🔴 (garde-fou 2).
  const fragiles = parts.filter((p) => !datee(p) && !sure(p));
  const confiance: Confiance = fragiles.length === 0 && !parts.some(datee) ? "haute" : "moyenne";

  const toutes = parts.flatMap(memes);
  const reserves: string[] = [];
  if (toutes.some((x) => (x.source ?? "shopping") === "shopping")) reserves.push(RESERVE_PORT);
  if (toutes.some((x) => x.source === "web")) reserves.push("Prix lus sur les pages des marchands, extraits par l'IA avec la phrase qui les porte.");
  if (toutes.some((x) => x.source === "site")) reserves.push("Prix lus sur le site officiel de l'établissement ; boissons et suppléments non compris sauf mention.");
  for (const p of parts.filter(datee)) {
    const prix = prixParDate(p);
    reserves.push(
      `Prix de la chambre selon la date : de ${formatChf(Math.min(...prix))} à ${formatChf(Math.max(...prix))} la nuit (${prix.length} dates en semaine, Google Hotels, tarif le plus bas) ; la médiane est retenue.`,
    );
  }
  if (fragiles.length > 0) {
    reserves.push(multi ? `Un seul marchand pour : ${fragiles.map((p) => p.description).join(" ; ")}.` : "Un seul marchand suisse vend ce produit.");
  }
  if (multi) {
    reserves.push(`Référence : ${parts.map((p) => `${p.quantite} × ${formatChf(prixUnitaire(p))} (${p.description})`).join(" + ")}.`);
  }
  if (bonus) reserves.push(`QoQa inclut en plus : ${bonus}.`);

  let couleur: Couleur;
  if (ecart >= SEUIL_VERT) couleur = "vert";
  else if (ecart >= SEUIL_ROUGE) couleur = "jaune";
  else couleur = "rouge";

  // Un verdict se prouve par deux vendeurs (ou le site officiel de l'établissement) : un seul prix peut être
  // un prix catalogue, une fiche périmée ou une erreur de lecture (faux 🟢 du jeu de test, 11.12.2026).
  // Le 🔴 garde ses propres règles, plus bas.
  if (couleur !== "rouge" && fragiles.length > 0) {
    return {
      couleur: "blanc",
      confiance: null,
      reference,
      ecart,
      reserves: [
        multi
          ? `Trouvé à ${formatChf(reference)} au total, mais avec un seul vendeur pour : ${fragiles.map((p) => p.description).join(" ; ")}. Pas assez de sources pour conclure.`
          : `Trouvé à ${formatChf(reference)} chez un seul vendeur : pas assez de sources pour conclure.`,
        ...reserves,
      ],
    };
  }

  if (couleur === "rouge") {
    // Garde-fou 2 : un 🔴 exige une confiance haute et un produit vendu tel quel.
    // Et un deuxième vendeur doit le confirmer : un seul prix bas peut être une erreur de format ou de page.
    const deuxieme = (p: PartAPrixer) => {
      const m = memes(p);
      if (m.every((x) => x.source === "site" || x.source === "qoqa")) return prixUnitaire(p);
      const moinsCher = m.reduce((a, b) => (b.prix < a.prix ? b : a));
      const premier = societe(moinsCher.marchand);
      const autres = m.filter((x) => societe(x.marchand) !== premier).map((x) => x.prix);
      return autres.length > 0 ? Math.min(...autres) : Infinity;
    };
    const confirmation = parts.reduce((s, p) => s + p.quantite * deuxieme(p), 0);
    if (confiance === "haute" && (confirmation - prixQoqa) / confirmation >= SEUIL_ROUGE) {
      return blanc(
        `Trouvé à ${formatChf(reference)} chez un seul vendeur ; les autres sont plus chers que QoQa : à confirmer avant de conclure.`,
        reference,
        ecart,
      );
    }
    if (parts.some(datee)) {
      return blanc(`Réservé en direct, le séjour revient à ${formatChf(reference)} (médiane des dates) : pas plus cher que QoQa, mais le prix dépend de la date choisie.`, reference, ecart);
    }
    if (confiance !== "haute") {
      return blanc(
        multi
          ? `Trouvé à ${formatChf(reference)} au total, mais avec un seul marchand pour une partie : pas assez de sources pour conclure.`
          : `Trouvé à ${formatChf(reference)} chez un seul marchand suisse : pas assez de sources pour conclure.`,
        reference,
        ecart,
      );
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
  if (couleur === "vert" && toutes.every((p) => p.officiel)) {
    couleur = "jaune";
    reserves.push("Seul le prix public de la boutique de la marque a été trouvé : souvent plus haut que le marché.");
  }

  // Une version proche vendue moins cher retire la « vraie affaire » si, comparé à elle, QoQa n'est plus 15 % en dessous.
  if (couleur === "vert") {
    const procheMoinsCher = (p: PartAPrixer) =>
      proches(p)
        .filter((x) => x.prix < prixUnitaire(p))
        .sort((a, b) => a.prix - b.prix)[0];
    const alternative = arrondi(parts.reduce((s, p) => s + p.quantite * (procheMoinsCher(p)?.prix ?? prixUnitaire(p)), 0));
    if (alternative < reference && (alternative - prixQoqa) / alternative < SEUIL_VERT) {
      couleur = "jaune";
      const proche = procheMoinsCher(parts.find((p) => procheMoinsCher(p)) as PartAPrixer) as Preuve;
      reserves.push(
        multi
          ? `Avec des versions proches, le tout reviendrait à ${formatChf(alternative)} (dont ${proche.marchand} à ${formatChf(proche.prix)}).`
          : `Une version proche est vendue ${formatChf(proche.prix)} chez ${proche.marchand}.`,
      );
    }
  }

  return { couleur, confiance, reference, ecart, reserves };
}

function arrondi(n: number): number {
  return Math.round(n * 100) / 100;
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
