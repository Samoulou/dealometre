import { describe, expect, it } from "vitest";
import { estRetenu, statutMarchand } from "./marchands";
import { lirePrixChf } from "./prix";

describe("marchands retenus", () => {
  it.each(["digitec.ch", "galaxus.ch", "MediaMarkt Suisse", "Fust", "Brack", "Sony Store Online CH", "iRobot Schweiz", "coop city", "hornbach.ch"])(
    "%s est un marchand suisse",
    (nom) => expect(statutMarchand(nom)).toBe("suisse"),
  );

  it.each(["Ricardo", "tutti", "anibis", "eBay - vendeur-0", "ricardo.ch", "Resell-lausanne.ch", "Seconde main Genève"])("%s est une occasion", (nom) =>
    expect(statutMarchand(nom)).toBe("occasion"),
  );

  it.each(["Amazon.fr - Seller", "Amazon.it", "OnBuy.com", "Made-in-China.com - fr.made-in-china.com", "reichelt.com"])(
    "%s est étranger",
    (nom) => expect(statutMarchand(nom)).toBe("etranger"),
  );

  it("la boutique officielle de la marque est retenue, pas un marchand inconnu", () => {
    expect(estRetenu("BIRKENSTOCK", "Birkenstock")).toBe(true);
    expect(estRetenu("Birkenstock Official Store", "Birkenstock")).toBe(true);
    expect(estRetenu("We in Style", "Birkenstock")).toBe(false);
    expect(estRetenu("BIRKENSTOCK", null)).toBe(false);
    expect(estRetenu("farfetch.com", "Birkenstock")).toBe(false);
    expect(estRetenu("StockX", "Birkenstock")).toBe(false);
  });

  it("un marchand inconnu n'est pas retenu", () => {
    expect(statutMarchand("Big Bazar Online")).toBe("inconnu");
  });

  it("un mot court ne trouve pas un mot plus long (salt dans Basalt)", () => {
    expect(statutMarchand("Basalt Shop")).toBe("inconnu");
  });
});

describe("lecture des prix", () => {
  it("lit les prix suisses avec apostrophes", () => {
    expect(lirePrixChf("199.00 CHF")).toBe(199);
    expect(lirePrixChf("1'600.47 CHF")).toBe(1600.47);
    expect(lirePrixChf("53'938.46 CHF")).toBe(53938.46);
  });

  it("refuse une autre devise ou un texte illisible", () => {
    expect(lirePrixChf("199.00 €")).toBeNull();
    expect(lirePrixChf("gratuit")).toBeNull();
    expect(lirePrixChf(null)).toBeNull();
  });
});
