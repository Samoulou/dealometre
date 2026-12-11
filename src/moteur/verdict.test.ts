import { describe, expect, it } from "vitest";
import type { Preuve, Verdict } from "./types";
import { verdictComposants, verdictOffre, verdictProduit } from "./verdict";

function preuve(marchand: string, prix: number, correspondance: Preuve["correspondance"] = "meme"): Preuve {
  return { titre: "Produit", marchand, prix, lien: null, correspondance, raison: "" };
}

describe("verdict d'un produit", () => {
  it("vert quand QoQa est au moins 15 % moins cher, deux marchands : confiance haute", () => {
    const v = verdictProduit("marque", 80, [preuve("digitec.ch", 100), preuve("MediaMarkt Suisse", 110)]);
    expect(v).toMatchObject({ couleur: "vert", confiance: "haute", reference: 100 });
    expect(v.ecart).toBeCloseTo(0.2);
  });

  it("prend le prix le plus bas comme référence", () => {
    expect(verdictProduit("marque", 80, [preuve("Brack", 110), preuve("digitec.ch", 90)]).reference).toBe(90);
  });

  it("jaune entre 3 et 15 %", () => {
    expect(verdictProduit("marque", 90, [preuve("digitec.ch", 100), preuve("Brack", 100)]).couleur).toBe("jaune");
  });

  it("rouge sous 3 % d'écart, en confiance haute", () => {
    expect(verdictProduit("marque", 99, [preuve("digitec.ch", 100), preuve("Brack", 100)]).couleur).toBe("rouge");
    expect(verdictProduit("marque", 120, [preuve("digitec.ch", 100), preuve("Brack", 100)]).couleur).toBe("rouge");
  });

  it("jamais rouge sans confiance haute : invérifiable, avec le prix trouvé en réserve", () => {
    const v = verdictProduit("marque", 120, [preuve("digitec.ch", 100)]);
    expect(v.couleur).toBe("blanc");
    expect(v.reference).toBe(100);
    expect(v.reserves[0]).toMatch(/100\.00 CHF/);
  });

  it("deux offres du même marchand ne font pas une confiance haute", () => {
    const v = verdictProduit("marque", 80, [preuve("digitec.ch", 100), preuve("Digitec.ch", 101)]);
    expect(v.couleur).toBe("blanc");
  });

  it("un seul vendeur ne fait pas de verdict : invérifiable, avec le prix trouvé", () => {
    const v = verdictProduit("marque", 149, [preuve("galaxus.ch", 257)]);
    expect(v).toMatchObject({ couleur: "blanc", reference: 257 });
    expect(v.reserves[0]).toMatch(/seul vendeur/);
    expect(verdictProduit("marque", 90, [preuve("galaxus.ch", 100)]).couleur).toBe("blanc");
  });

  it("deux enseignes d'une même société comptent pour un seul marchand", () => {
    expect(verdictProduit("marque", 99, [preuve("digitec.ch", 100), preuve("galaxus.ch", 100)])).toMatchObject({ couleur: "blanc" });
    expect(verdictProduit("marque", 80, [preuve("Interdiscount", 100), preuve("Fust", 100)]).couleur).toBe("blanc");
  });

  it("des produits proches seuls ne font pas de verdict", () => {
    const v = verdictProduit("marque", 50, [preuve("digitec.ch", 100, "proche"), preuve("Brack", 100, "proche")]);
    expect(v.couleur).toBe("blanc");
    expect(v.reserves[0]).toMatch(/produits proches/);
  });

  it("la référence ne vient que du même produit", () => {
    const v = verdictProduit("marque", 80, [preuve("digitec.ch", 100), preuve("Brack", 110), preuve("Fust", 120, "proche")]);
    expect(v.reference).toBe(100);
  });

  it("une version proche moins chère que la référence retire le vert", () => {
    const v = verdictProduit("marque", 149, [preuve("Snowleader.ch", 257), preuve("Transa", 260), preuve("galaxus.ch", 159, "proche")]);
    expect(v.couleur).toBe("jaune");
    expect(v.reserves.join(" ")).toMatch(/159\.00 CHF chez galaxus\.ch/);
  });

  it("Birkenstock Boston (11.12.2026) : Manor et la boutique officielle font un vert en confiance haute", () => {
    const v = verdictProduit("marque", 129, [preuve("Manor.ch", 165), { ...preuve("BIRKENSTOCK", 200), officiel: true }]);
    expect(v).toMatchObject({ couleur: "vert", confiance: "haute", reference: 165 });
  });

  it("une version proche à peine moins chère ne retire pas le vert si QoQa reste 15 % en dessous", () => {
    const v = verdictProduit("marque", 119, [preuve("galaxus.ch", 191), preuve("Zalando.ch", 260), { ...preuve("BIRKENSTOCK", 185, "proche"), officiel: true }]);
    expect(v.couleur).toBe("vert");
  });

  it("le seul prix de la boutique officielle ne donne pas de vert", () => {
    const v = verdictProduit("marque", 119, [{ ...preuve("BIRKENSTOCK", 185), officiel: true }]);
    expect(v.couleur).toBe("blanc");
    expect(v.reserves.join(" ")).toMatch(/seul vendeur/);
    expect(verdictProduit("marque", 119, [{ ...preuve("BIRKENSTOCK", 185), officiel: true }, preuve("Zalando.ch", 179)]).couleur).toBe("vert");
  });

  it("des accessoires offerts par QoQa empêchent le rouge et sont signalés", () => {
    const rouge = verdictProduit("marque", 333, [preuve("galaxus.ch", 299), preuve("Interdiscount", 299.95)], "3 sacs et 10 flacons");
    expect(rouge.couleur).toBe("blanc");
    expect(rouge.reserves[0]).toMatch(/3 sacs et 10 flacons/);
    const vert = verdictProduit("marque", 80, [preuve("digitec.ch", 100), preuve("Brack", 100)], "un étui");
    expect(vert.couleur).toBe("vert");
    expect(vert.reserves.join(" ")).toMatch(/QoQa inclut en plus : un étui/);
  });

  it("invérifiable sans marchand retenu", () => {
    expect(verdictProduit("marque", 80, [preuve("digitec.ch", 100, "autre")]).couleur).toBe("blanc");
    expect(verdictProduit("marque", 80, []).couleur).toBe("blanc");
  });

  it("invérifiable pour une expérience, un bon, ou un prix non public", () => {
    expect(verdictProduit("experience", 500, [preuve("digitec.ch", 900)]).couleur).toBe("blanc");
    expect(verdictProduit("non_comparable", 500, [preuve("digitec.ch", 900)]).couleur).toBe("blanc");
    expect(verdictProduit("marque", null, [preuve("digitec.ch", 900)]).couleur).toBe("blanc");
  });

  it("rappelle toujours que le port n'est pas compris chez les marchands", () => {
    expect(verdictProduit("marque", 80, [preuve("digitec.ch", 100)]).reserves.join(" ")).toMatch(/frais de port/);
  });
});

describe("verdict d'une offre", () => {
  const v = (couleur: Verdict["couleur"], confiance: Verdict["confiance"] = "haute"): Verdict => ({
    couleur,
    confiance,
    reference: null,
    ecart: null,
    reserves: [],
  });

  it("prend la couleur majoritaire", () => {
    expect(verdictOffre([v("vert"), v("vert"), v("rouge")]).couleur).toBe("vert");
  });

  it("jaune en cas d'égalité", () => {
    expect(verdictOffre([v("vert"), v("rouge")]).couleur).toBe("jaune");
  });

  it("ignore les produits invérifiables mais le signale", () => {
    const o = verdictOffre([v("blanc", null), v("vert", "moyenne")]);
    expect(o).toMatchObject({ couleur: "vert", confiance: "moyenne" });
    expect(o.reserves.join(" ")).toMatch(/invérifiable/);
  });

  it("invérifiable si aucun produit n'est vérifié", () => {
    expect(verdictOffre([v("blanc", null)]).couleur).toBe("blanc");
    expect(verdictOffre([]).couleur).toBe("blanc");
  });

  it("garde la confiance la plus faible des produits de la couleur retenue", () => {
    expect(verdictOffre([v("vert", "haute"), v("vert", "basse")]).confiance).toBe("basse");
  });
});

describe("verdict d'un lot, d'un carton ou d'un bon (D-011)", () => {
  const p = (marchand: string, prix: number, extra: Partial<Preuve> = {}): Preuve => ({ ...preuve(marchand, prix), ...extra });

  it("un carton de 3 bouteilles se compare à 3 fois le prix d'une bouteille", () => {
    const v = verdictComposants("producteur", 96, [{ description: "Trocla Nera 2024", quantite: 3, preuves: [p("flaschenpost.ch", 39), p("gerstl.ch", 42)] }]);
    expect(v).toMatchObject({ couleur: "vert", confiance: "haute", reference: 117 });
    expect(v.reserves.join(" ")).toMatch(/3 × 39\.00 CHF/);
  });

  it("une dégustation « 1 de chaque » se compare à la somme des prix unitaires", () => {
    const v = verdictComposants("producteur", 85, [
      { description: "Barolo 2006", quantite: 1, preuves: [p("a.ch", 50), p("b.ch", 52)] },
      { description: "Barolo 2005", quantite: 1, preuves: [p("a.ch", 45), p("c.ch", 47)] },
    ]);
    expect(v.reference).toBe(95);
    expect(v.couleur).toBe("jaune");
  });

  it("un article du lot sans prix sûr rend le tout invérifiable, en le nommant", () => {
    const v = verdictComposants("producteur", 85, [
      { description: "Barolo 2006", quantite: 1, preuves: [p("a.ch", 50)] },
      { description: "Barolo 2005", quantite: 1, preuves: [p("a.ch", 45, { correspondance: "proche" })] },
    ]);
    expect(v.couleur).toBe("blanc");
    expect(v.reserves[0]).toMatch(/Barolo 2005/);
  });

  it("jamais rouge si un article n'a qu'un seul marchand", () => {
    const v = verdictComposants("producteur", 200, [
      { description: "A", quantite: 2, preuves: [p("a.ch", 50), p("b.ch", 50)] },
      { description: "B", quantite: 1, preuves: [p("a.ch", 90)] },
    ]);
    expect(v.couleur).toBe("blanc");
    expect(v.reference).toBe(190);
  });

  it("des versions proches moins chères retirent le vert du lot", () => {
    const v = verdictComposants("producteur", 80, [
      { description: "A", quantite: 2, preuves: [p("a.ch", 50), p("b.ch", 50), p("c.ch", 42, { correspondance: "proche" })] },
    ]);
    expect(v.couleur).toBe("jaune");
    expect(v.reserves.join(" ")).toMatch(/84\.00 CHF/);
  });

  it("jamais rouge si un seul vendeur est moins cher : le deuxième doit confirmer", () => {
    expect(verdictProduit("marque", 100, [preuve("ullrich.ch", 99), preuve("Brack", 130)]).couleur).toBe("blanc");
    expect(verdictProduit("marque", 100, [preuve("ullrich.ch", 99), preuve("Brack", 101)]).couleur).toBe("rouge");
    // Digitec et Galaxus sont une seule société : Galaxus ne confirme pas Digitec.
    expect(verdictProduit("marque", 100, [preuve("digitec.ch", 99), preuve("galaxus.ch", 100), preuve("Brack", 130)]).couleur).toBe("blanc");
  });

  it("restaurant : le même menu au prix du site officiel, cité, donne une confiance haute", () => {
    const site = { source: "site" as const, citation: "Cent quarante francs" };
    const v = verdictComposants("experience", 189, [{ description: "Menu d'Antan", quantite: 2, preuves: [p("dupeyrou.ch", 140, site)] }]);
    expect(v).toMatchObject({ couleur: "vert", confiance: "haute", reference: 280 });
    expect(v.reserves.join(" ")).toMatch(/site officiel/);
  });

  it("restaurant : le menu et l'accord mets-vins s'additionnent", () => {
    const site = { source: "site" as const };
    const v = verdictComposants("experience", 285, [
      { description: "Menu d'Antan", quantite: 2, preuves: [p("dupeyrou.ch", 140, site)] },
      { description: "Accord mets et vins", quantite: 2, preuves: [p("dupeyrou.ch", 50, site)] },
    ]);
    expect(v.reference).toBe(380);
    expect(v.couleur).toBe("vert");
  });

  it("une expérience ne se compare pas à Google Shopping ni à un menu introuvable", () => {
    expect(verdictComposants("experience", 189, [{ description: "Menu", quantite: 2, preuves: [p("digitec.ch", 140), p("brack.ch", 140)] }]).couleur).toBe("blanc");
    expect(verdictComposants("experience", 189, []).couleur).toBe("blanc");
  });

  it("un crédit compris dans l'offre compte à sa valeur, mais ne suffit pas sans la nuitée", () => {
    const v = verdictComposants("experience", 699, [
      { description: "Nuitée chambre Deluxe", quantite: 1, preuves: [] },
      { description: "Crédit spa", quantite: 1, preuves: [p("QoQa", 180, { source: "qoqa" })] },
    ]);
    expect(v.couleur).toBe("blanc");
    expect(v.reserves[0]).toMatch(/Nuitée/);
  });
});
