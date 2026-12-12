import { describe, expect, it } from "vitest";
import type { OffreVerifiee, Preuve, ProduitVerifie, Verdict } from "../moteur/types.ts";
import { court, pourquoi } from "./resume.ts";

const preuve = (marchand: string, prix: number, autre: Partial<Preuve> = {}): Preuve => ({
  titre: "Produit",
  marchand,
  prix,
  lien: null,
  correspondance: "meme",
  raison: "",
  ...autre,
});

const produit = (verdict: Partial<Verdict>, preuves: Preuve[], autre: Partial<ProduitVerifie> = {}): ProduitVerifie => ({
  id: "1",
  nom: "Produit",
  prixQoqa: 149,
  prixBarreQoqa: null,
  requete: null,
  preuves,
  ecartes: 0,
  verdict: { couleur: "blanc", confiance: null, reference: null, ecart: null, reserves: [], ...verdict },
  ...autre,
});

const offre = (produits: ProduitVerifie[], couleur = produits[0]?.verdict.couleur ?? "blanc"): OffreVerifiee => ({
  id: "1",
  titre: "Offre",
  univers: null,
  lien: "",
  prixMin: 149,
  prixMax: 149,
  debut: null,
  fin: null,
  type: "marque",
  produits,
  produitsNonVerifies: 0,
  verdict: { couleur, confiance: "haute", reference: null, ecart: null, reserves: [] },
  releveLe: "2026-12-12T06:00:00Z",
});

describe("pourquoi : deux lignes qui résument le verdict", () => {
  it("🟢 : la comparaison, le vendeur le moins cher et le nombre d'autres vendeurs, puis la règle", () => {
    const p = produit({ couleur: "vert", reference: 199, ecart: 0.25 }, [
      preuve("Fust", 219),
      preuve("digitec.ch", 199),
      preuve("Fust", 225),
    ]);
    const [l1, l2] = pourquoi(offre([p]));
    expect(l1).toMatch(/^QoQa 149.00 CHF contre 199.00 CHF chez digitec.ch et 1 autre vendeur : 25 % moins cher sur QoQa\.$/);
    expect(l2).toMatch(/Au moins 15 %/);
  });

  it("ne compte que les preuves du même produit", () => {
    const p = produit({ couleur: "jaune", reference: 160, ecart: 0.07 }, [
      preuve("A", 160),
      preuve("B", 120, { correspondance: "proche" }),
    ]);
    expect(pourquoi(offre([p]))[0]).toMatch(/chez A :/);
  });

  it("expérience : le prix du site de l'établissement", () => {
    const p = produit({ couleur: "vert", reference: 380, ecart: 0.25 }, [preuve("DuPeyrou", 380, { source: "site" })], { prixQoqa: 285 });
    expect(pourquoi(offre([p]))[0]).toMatch(/contre 380.00 CHF au prix du site de l'établissement : 25 % moins cher/);
  });

  it("lot : dit que la référence additionne les articles", () => {
    const c = (prix: number) => ({
      description: "x",
      quantite: 1,
      requete: null,
      ecartes: 0,
      preuves: [preuve("A", prix), preuve("B", prix + 5)],
    });
    const p = produit({ couleur: "vert", reference: 300, ecart: 0.5 }, [], { composants: [c(100), c(200)] });
    expect(pourquoi(offre([p]))[0]).toMatch(/en additionnant le prix de chacun des 2 articles/);
  });

  it("⚪ avec un seul vendeur : le prix trouvé sans écart en pourcentage, puis pourquoi on ne conclut pas", () => {
    const p = produit(
      {
        couleur: "blanc",
        reference: 248,
        ecart: 0.2,
        reserves: ["Trouvé à 248.00 CHF chez un seul vendeur : pas assez de sources pour conclure."],
      },
      [preuve("bloomling.ch", 248)],
      { prixQoqa: 199 },
    );
    const [l1, l2] = pourquoi(offre([p]));
    expect(l1).toMatch(/^QoQa 199.00 CHF ; prix trouvé ailleurs, non confirmé : 248.00 CHF chez bloomling.ch\.$/);
    expect(l1).not.toMatch(/%/);
    expect(l2).toBe("Il faut deux vendeurs pour conclure : pas de verdict.");
  });

  it("⚪ sans prix : résume une longue liste d'articles", () => {
    const liste = Array.from({ length: 6 }, (_, i) => `Bière ${i}, canette 44cl`).join(" ; ");
    const p = produit({ reserves: [`Pas de prix sûr pour : ${liste}.`] }, []);
    expect(pourquoi(offre([p]))).toEqual([
      "Pas de prix sûr pour 6 articles de l'offre.",
      "Sans deux prix sûrs du même produit, on ne conclut pas.",
    ]);
  });

  it("⚪ sans prix pour un seul article : garde le nom, sans la description", () => {
    const p = produit({ reserves: ["Pas de prix sûr pour : Granit Viognier 2026, bouteille de vin blanc IGP."] }, []);
    expect(pourquoi(offre([p]))[0]).toBe("Pas de prix sûr pour Granit Viognier 2026.");
  });

  it("⚪ non comparable : le dit, sans parler de prix", () => {
    const p = produit({ reserves: ["Bon d'achat, lot ou produit sans équivalent vendu ailleurs : pas de comparaison possible."] }, []);
    expect(pourquoi(offre([p]))[1]).toMatch(/Dans le doute, pas de verdict/);
  });

  it("offre sans produit", () => {
    expect(pourquoi(offre([]))[0]).toMatch(/Aucun produit à comparer/);
  });

  it("signale que les autres produits de l'offre n'ont pas tous la même couleur", () => {
    const rouge = produit({ couleur: "rouge", reference: 57.9, ecart: -0.03 }, [preuve("A", 57.9), preuve("B", 58)]);
    const blanc = produit({ couleur: "blanc" }, []);
    expect(pourquoi(offre([rouge, blanc], "rouge"))[1]).toMatch(/Les autres produits de l'offre n'ont pas tous ce verdict/);
  });
});

describe("court", () => {
  it("coupe au dernier mot entier, avec des points de suspension", () => {
    const t = court("mot ".repeat(60));
    expect(t.length).toBeLessThanOrEqual(160);
    expect(t.endsWith("mot…")).toBe(true);
  });
});
