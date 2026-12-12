import { describe, expect, it } from "vitest";
import gants from "./__fixtures__/qoqa-offre-101179.json";
import dupeyrou from "./__fixtures__/qoqa-offre-101426.json";
import { CONSIGNE_PRIX, CONSIGNE_PRIX_ETABLISSEMENT, CONSIGNE_PRIX_SPIRITUEUX, consignePrix, citationValide, contenance, extraireJson, quantiteVariante, validerAnalyse, validerExperience, validerJugements, validerPrixLus, varianteComparee } from "./ia";
import type { Page } from "./lecteur";
import type { ContenuOffreQoqa, ProduitQoqa } from "./types";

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

describe("lots et quantités (D-011)", () => {
  it("lit la quantité d'une variante", () => {
    expect(quantiteVariante("3 bouteilles")).toBe(3);
    expect(quantiteVariante("2 bouteille")).toBe(2);
    expect(quantiteVariante("Lot de 4")).toBe(4);
    expect(quantiteVariante("6 x 75 cl")).toBe(6);
    expect(quantiteVariante("1 magnum")).toBeNull();
    expect(quantiteVariante("Taille M")).toBeNull();
    expect(quantiteVariante("Couleur: Beige - Dimensions tapis (cm): 80x150cm")).toBeNull();
    expect(quantiteVariante("80 x 150 cm")).toBeNull();
    expect(quantiteVariante(null)).toBeNull();
    // Roborock (jeu de test) : le lot désigne les accessoires offerts, pas trois robots.
    expect(quantiteVariante("Noir – Lot de 3 sacs à poussière et 10 flacons de liquide nettoyant inclus")).toBeNull();
    expect(quantiteVariante("3 bouteilles + 1 verre offert")).toBe(3);
    expect(quantiteVariante("Lot de 6 bouteilles avec coffret")).toBe(6);
  });

  it("lit une contenance en centilitres", () => {
    expect(contenance("Gosset Grand Rosé 75cl")).toBe(75);
    expect(contenance("Monolith 2024 1.5l")).toBe(150);
    expect(contenance("Whisky 0,7 l")).toBe(70);
    expect(contenance("Bière 330 ml")).toBe(33);
    expect(contenance("Champagne Gosset Grand Rosé Brut")).toBeNull();
  });

  it("lit les composants d'un lot", () => {
    const a = validerAnalyse(
      { type: "producteur", produits: [{ id: produits[0].id, composants: [{ requete: "Obrecht Trocla Nera", description: "Trocla Nera 2024 75 cl", quantite: 1, unite: "bouteille" }, { requete: "Obrecht Monolith", description: "Monolith 2024 75 cl", quantite: 1 }] }] },
      produits,
    );
    expect(a.produits[0].composants).toEqual([
      { requete: "Obrecht Trocla Nera", description: "Trocla Nera 2024 75 cl", quantite: 1, unite: "bouteille" },
      { requete: "Obrecht Monolith", description: "Monolith 2024 75 cl", quantite: 1, unite: null },
    ]);
  });

  it("écarte un produit dont un composant est sans requête : un lot à moitié décrit fausserait la somme", () => {
    const a = validerAnalyse({ type: "producteur", produits: [{ id: produits[0].id, composants: [{ requete: "A", description: "A" }, { description: "B" }] }] }, produits);
    expect(a.produits).toEqual([]);
  });

  it("garde-fou : « 3 bouteilles » n'est jamais comparé au prix d'une seule", () => {
    const variante = { id: "v", name: "3 bouteilles", price: 96, regular_price: null, stock_status: "available" };
    const a = validerAnalyse({ type: "producteur", produits: [{ id: produits[0].id, requete: "Obrecht Trocla Nera", description: "Trocla Nera 2024" }] }, produits, { [produits[0].id]: variante });
    expect(a.produits[0].composants[0].quantite).toBe(3);
  });

  it("compare la variante la moins chère encore en vente", () => {
    const p = { ...produits[0], variants: [
      { id: "a", name: "1", price: 40, regular_price: null, stock_status: "sold_out" },
      { id: "b", name: "3 bouteilles", price: 96, regular_price: null, stock_status: "available" },
      { id: "c", name: "6 bouteilles", price: 192, regular_price: null, stock_status: "available" },
    ] } as ProduitQoqa;
    expect(varianteComparee(p)?.id).toBe("b");
  });
});

describe("prix lus sur une page (D-011)", () => {
  const page: Page = { url: "https://dupeyrou.ch/carte.pdf", texte: "MENU D'ANTAN\nMignardises\nCent quarante francs\nMenu dégustation\n169\nCHF", liens: [] };

  it("la citation doit figurer mot pour mot sur la page et porter le prix", () => {
    expect(citationValide("Cent quarante francs", 140, page)).toBe(true);
    expect(citationValide("Menu dégustation 169", 169, page)).toBe(true);
    expect(citationValide("Menu dégustation 169", 159, page)).toBe(false);
    expect(citationValide("Menu d'Antan 120 CHF", 120, page)).toBe(false);
  });

  it("écarte un prix sans citation exacte, hors liste, ou absurde", () => {
    const lus = validerPrixLus(
      { prix: [
        { article: 0, page: 0, titre: "Menu d'Antan", prix: 140, unites: 1, correspondance: "meme", citation: "Cent quarante francs" },
        { article: 0, page: 0, prix: 120, citation: "inventé 120" },
        { article: 3, page: 0, prix: 169, citation: "169" },
        { article: 1, page: 2, prix: 169, citation: "169" },
        { article: 1, page: 0, prix: -5, citation: "169" },
      ] },
      2,
      [page],
    );
    expect(lus).toEqual([{ article: 0, page: 0, titre: "Menu d'Antan", prix: 140, unites: 1, correspondance: "meme", raison: "", citation: "Cent quarante francs" }]);
  });
});

describe("consigne de lecture des prix", () => {
  it("ne change pas pour un article ordinaire, ajoute le complément établissement ou spiritueux au besoin", () => {
    expect(consignePrix(["Columbia Shafer Canyon II, pantalon de ski"])).toBe(CONSIGNE_PRIX);
    expect(consignePrix(["Menu d'Antan"], "DuPeyrou")).toBe(CONSIGNE_PRIX + CONSIGNE_PRIX_ETABLISSEMENT);
    expect(consignePrix(["Morand Vieille Prune 50 cl 41% vol, 12 mois en fût de chêne"])).toBe(CONSIGNE_PRIX + CONSIGNE_PRIX_SPIRITUEUX);
    expect(consignePrix(["Don Papa Rhum Gayuma 70 cl"])).toBe(CONSIGNE_PRIX + CONSIGNE_PRIX_SPIRITUEUX);
    // Pas de faux spiritueux : un vin à 13 % vol, une marque « Marc », un mot qui contient « rhum ».
    expect(consignePrix(["Chianti Classico Riserva 2020, 75 cl, 13.5% vol", "Sac Marc Jacobs", "Coussin anti-rhumatisme"])).toBe(CONSIGNE_PRIX);
  });
});

describe("disponibilité d'un prix lu (D-017)", () => {
  const page: Page = { url: "https://boutique.ch/pantalon", texte: "Shafer Canyon II Pant 155.00 CHF Ce produit n'est plus disponible", liens: [] };
  const lu = { article: 0, page: 0, titre: "Shafer Canyon II", prix: 155, unites: 1, correspondance: "meme", citation: "Shafer Canyon II Pant 155.00 CHF" };

  it("écarte un article que la raison dit indisponible", () => {
    expect(validerPrixLus({ prix: [{ ...lu, raison: "Même modèle, mais la page indique « Ce produit n'est plus disponible »." }] }, 1, [page])).toEqual([]);
    expect(validerPrixLus({ prix: [{ ...lu, raison: "Toutes les tailles sont épuisées." }] }, 1, [page])).toEqual([]);
  });

  it("écarte aussi quand l'extrait cité le dit (boutique Morand)", () => {
    const morand: Page = { url: "https://shop.morand.ch/williamine", texte: "LIQUEUR VIEILLE WILLIAMINE 50CL 41% CHF 53.90 CHF 44.24 Pas disponible à la vente", liens: [] };
    const brut = { prix: [{ article: 0, page: 0, prix: 53.9, correspondance: "meme", citation: "CHF 53.90 CHF 44.24 Pas disponible à la vente", raison: "Même eau-de-vie." }] };
    expect(validerPrixLus(brut, 1, [morand])).toEqual([]);
  });

  it("garde un article disponible", () => {
    expect(validerPrixLus({ prix: [{ ...lu, raison: "Même modèle, seule la couleur est précisée." }] }, 1, [page])).toHaveLength(1);
  });
});

describe("analyse d'une expérience (D-011)", () => {
  const offre = dupeyrou as ContenuOffreQoqa;
  const antan = offre.products[0];

  it("garde les prestations des variantes connues, avec leurs éléments", () => {
    const ex = validerExperience(
      { genre: "restaurant", etablissement: "Restaurant de l'Hôtel DuPeyrou", requete: "DuPeyrou Neuchâtel", prestations: [
        { produit: antan.id, variante: antan.variants[1].id, elements: [{ libelle: "Menu d'Antan", quantite: 2, unite: "personne", valeur: null }] },
        { produit: antan.id, variante: "inconnue", elements: [{ libelle: "x", quantite: 1 }] },
        { produit: antan.id, variante: antan.variants[1].id, elements: [{ libelle: "doublon", quantite: 1 }] },
      ] },
      offre,
    );
    expect(ex.genre).toBe("restaurant");
    expect(ex.prestations).toEqual([{ produit: antan.id, variante: antan.variants[1].id, elements: [{ libelle: "Menu d'Antan", quantite: 2, unite: "personne", valeur: null }] }]);
  });

  it("garde la phrase sur le week-end, sauf pour un hôtel", () => {
    expect(validerExperience({ genre: "restaurant", weekend: "Samedi midi et soir ; pas le dimanche", prestations: [] }, offre).weekend).toBe("Samedi midi et soir ; pas le dimanche");
    expect(validerExperience({ genre: "restaurant", prestations: [] }, offre).weekend).toBeNull();
    expect(validerExperience({ genre: "hotel", weekend: "x", prestations: [] }, offre).weekend).toBeNull();
  });

  it("garde au plus 4 conditions du bon, en texte", () => {
    const ex = validerExperience({ genre: "restaurant", conditions: ["Soir et samedi midi", "", 3, "Du mardi au samedi", "a", "b", "c"], prestations: [] }, offre);
    expect(ex.conditions).toEqual(["Soir et samedi midi", "Du mardi au samedi", "a", "b"]);
  });

  it("un forfait de voyage ou un concert n'a pas de prestation à comparer", () => {
    const ex = validerExperience({ genre: "autre", prestations: [{ produit: antan.id, variante: antan.variants[1].id, elements: [{ libelle: "x", quantite: 1 }] }] }, offre);
    expect(ex.prestations).toEqual([]);
  });
});
