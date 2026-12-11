import { describe, expect, it } from "vitest";
import gants from "./__fixtures__/qoqa-offre-101179.json";
import { extraireJson, validerAnalyse, validerJugements } from "./ia";
import type { ProduitQoqa } from "./types";

const produits = gants.products as ProduitQoqa[];

describe("lecture des réponses de l'IA", () => {
  it("lit le JSON même entouré de texte", () => {
    expect(extraireJson('Voici :\n```json\n{"a": 1}\n```')).toEqual({ a: 1 });
    expect(() => extraireJson("pas de json")).toThrow();
  });

  it("garde seulement les produits connus avec une requête", () => {
    const a = validerAnalyse(
      { type: "marque", produits: [{ id: produits[0].id, requete: "Leki Hevon Zero", description: "Gants" }, { id: "inconnu", requete: "x" }, { id: produits[1].id, requete: "" }] },
      produits,
    );
    expect(a.type).toBe("marque");
    expect(a.marque).toBeNull();
    expect(a.produits[0].bonus).toBeNull();
    expect(a.produits.map((p) => p.id)).toEqual([produits[0].id]);
  });

  it("lit la marque et le bonus offert par QoQa", () => {
    const a = validerAnalyse({ type: "marque", marque: "Roborock", produits: [{ id: produits[0].id, requete: "x", bonus: "3 sacs" }] }, produits);
    expect(a.marque).toBe("Roborock");
    expect(a.produits[0].bonus).toBe("3 sacs");
  });

  it("un type inconnu devient non comparable", () => {
    expect(validerAnalyse({ type: "bizarre" }, produits).type).toBe("non_comparable");
  });

  it("écarte les index hors liste ou en double, et une correspondance inconnue devient autre", () => {
    const j = validerJugements(
      { jugements: [{ index: 0, correspondance: "meme" }, { index: 0, correspondance: "proche" }, { index: 5, correspondance: "meme" }, { index: 1, correspondance: "peut-etre" }] },
      2,
    );
    expect(j).toEqual([
      { index: 0, correspondance: "meme", raison: "" },
      { index: 1, correspondance: "autre", raison: "" },
    ]);
  });
});
