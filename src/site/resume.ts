// Deux lignes qui résument le raisonnement du verdict, tirées des seules données du verdict (aucune IA à l'affichage).
// Ligne 1 : la comparaison (QoQa contre quoi, où). Ligne 2 : pourquoi on peut y croire, ou pourquoi on ne conclut pas.
import type { OffreVerifiee, Preuve, ProduitVerifie } from "../moteur/types.ts";
import { chf, ecart } from "./format.ts";

const memes = (p: ProduitVerifie): Preuve[] =>
  (p.composants && p.composants.length > 0 ? p.composants.flatMap((c) => c.preuves) : p.preuves).filter((x) => x.correspondance === "meme");

/** Où vient la référence, en quelques mots : « chez Interdiscount et 2 autres vendeurs », « sur le site de l'établissement ». */
function ou(p: ProduitVerifie): string {
  const m = memes(p);
  if (m.length === 0) return "";
  if (m.some((x) => x.source === "hotel")) return " pour la même chambre réservée en direct (Google Hotels, médiane des dates)";
  if (m.every((x) => x.source === "site" || x.source === "qoqa")) return " au prix du site de l'établissement";
  if ((p.composants?.length ?? 0) > 1) return ` en additionnant le prix de chacun des ${p.composants!.length} articles`;
  const ext = m.filter((x) => x.source !== "qoqa");
  const vendeurs = [...new Set(ext.map((x) => x.marchand))];
  const moinsCher = ext.reduce((a, b) => (b.prix < a.prix ? b : a), ext[0]);
  const autres = vendeurs.length - 1;
  return ` chez ${moinsCher.marchand}${autres > 0 ? ` et ${autres} autre${autres > 1 ? "s" : ""} vendeur${autres > 1 ? "s" : ""}` : ""}`;
}

/** Le produit qui porte la couleur de l'offre, avec une référence ; sinon le premier. */
export function produitPrincipal(o: OffreVerifiee): ProduitVerifie | null {
  return (
    o.produits.find((p) => p.verdict.couleur === o.verdict.couleur && p.verdict.reference !== null) ??
    o.produits.find((p) => p.verdict.reference !== null) ??
    o.produits[0] ??
    null
  );
}

/** Ligne 1 d'un produit : « QoQa 189.00 CHF contre 280.00 CHF au prix du site de l'établissement : 33 % moins cher sur QoQa. » */
export function comparaison(p: ProduitVerifie): string | null {
  if (p.prixQoqa === null || p.verdict.reference === null) return null;
  return `QoQa ${chf(p.prixQoqa)} contre ${chf(p.verdict.reference)}${ou(p)} : ${ecart(p.verdict.ecart)}.`;
}

const MAX = 160;
/** Coupe une ligne trop longue au dernier mot entier, pour tenir sur deux ou trois lignes de téléphone. */
export function court(t: string): string {
  if (t.length <= MAX) return t;
  const coupe = t.slice(0, MAX - 1);
  return `${coupe.slice(0, coupe.lastIndexOf(" ")).replace(/[ ,;:]+$/, "")}…`;
}

/** La réserve qui explique un ⚪, écrite pour l'acheteur : listes résumées, détails techniques retirés. */
export function raisonBlanc(p: ProduitVerifie): string {
  const r = p.verdict.reserves[0] ?? "Pas de prix sûr trouvé ailleurs.";
  const liste = r.match(/^Pas de prix sûr pour : (.+?)\.?$/);
  if (liste) {
    const articles = liste[1].split(" ; ");
    if (articles.length > 1) return `Pas de prix sûr pour ${articles.length} articles de l'offre.`;
    return court(`Pas de prix sûr pour ${articles[0].split(",")[0]}.`);
  }
  if (/^Trouvé à .+ chez un seul (vendeur|marchand)/.test(r))
    return "Il faut deux vendeurs pour conclure : pas de verdict.";
  return court(r);
}

/** Les deux lignes d'une offre. */
export function pourquoi(o: OffreVerifiee): [string, string] {
  const p = produitPrincipal(o);
  if (!p) return ["Aucun produit à comparer dans cette offre.", "Bon d'achat, lot maison ou forfait sans équivalent ailleurs."];

  // Un ⚪ ne montre pas d'écart en pourcentage : un prix non confirmé ne doit pas se lire comme une affaire.
  const ligne1 =
    o.verdict.couleur === "blanc" && p.prixQoqa !== null && p.verdict.reference !== null
      ? `QoQa ${chf(p.prixQoqa)} ; prix trouvé ailleurs, non confirmé : ${chf(p.verdict.reference)}${ou(p)}.`
      : (comparaison(p) ?? raisonBlanc(p));
  const autres = o.produits.length - 1;
  const melange = o.produits.some((x) => x.verdict.couleur !== o.verdict.couleur);

  let ligne2: string;
  switch (o.verdict.couleur) {
    case "vert":
      ligne2 =
        memes(p).length > 0 && memes(p).every((x) => x.source === "site" || x.source === "qoqa")
          ? "Au moins 15 % sous le prix affiché par l'établissement lui-même."
          : "Au moins 15 % sous le prix le plus bas trouvé, vérifié chez deux vendeurs ou sur le site officiel.";
      break;
    case "jaune":
      ligne2 = "Moins cher que le prix le plus bas trouvé, mais de moins de 15 % : correct, pas exceptionnel.";
      break;
    case "rouge":
      ligne2 = "Deux vendeurs au moins font aussi bien ou mieux que QoQa.";
      break;
    default:
      ligne2 = comparaison(p)
        ? raisonBlanc(p)
        : /^(Pas de prix sûr|Aucun marchand)/.test(ligne1)
          ? "Sans deux prix sûrs du même produit, on ne conclut pas."
          : "Dans le doute, pas de verdict : mieux vaut aucun avis qu'un avis faux.";
  }
  if (melange && autres > 0) ligne2 += " Les autres produits de l'offre n'ont pas tous ce verdict.";
  return [ligne1, ligne2];
}
