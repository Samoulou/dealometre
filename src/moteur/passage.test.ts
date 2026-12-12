import { describe, expect, it, vi } from "vitest";
import offres from "./__fixtures__/qoqa-offres.json";
import gants from "./__fixtures__/qoqa-offre-101179.json";
import robots from "./__fixtures__/qoqa-offre-101799.json";
import dolder from "./__fixtures__/qoqa-offre-101220.json";
import serperSony from "./__fixtures__/serper-sony.json";
import serperRoborock from "./__fixtures__/serper-roborock.json";
import obrecht from "./__fixtures__/qoqa-offre-102104.json";
import dupeyrou from "./__fixtures__/qoqa-offre-101426.json";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { AnalyseExperience, PrixLu } from "./ia";
import type { Lecteur, Page } from "./lecteur";
import type { RechercheWeb } from "./web";
import { ErreurAcces } from "./http";
import type { Juge } from "./ia";
import { lancerPassage, prixDuProduit, requeteSecours, verifierOffre } from "./passage";
import { lireReponseSerper, type SourcePrix } from "./serper";
import type { ContenuOffreQoqa, OffreQoqa, ProduitQoqa } from "./types";

const maintenant = new Date("2026-12-11T09:00:00Z");

function source(reponses: Record<string, unknown>): SourcePrix {
  return { chercher: vi.fn(async (q: string) => lireReponseSerper((reponses[q] ?? { shopping: [] }) as never)) };
}

/** Une IA simulée : requête = nom du produit ; « même » si le titre contient la requête. */
function juge(type: "marque" | "experience" | "non_comparable" = "marque", requetes: Record<string, string> = {}): Juge {
  return {
    analyser: vi.fn(async (_o: ContenuOffreQoqa, produits: ProduitQoqa[]) => ({
      type,
      marque: null,
      produits: produits.map((p) => ({ id: p.id, composants: [{ requete: requetes[p.id] ?? p.name ?? "", description: p.name ?? "", quantite: 1, unite: null }], bonus: null })),
    })),
    juger: vi.fn(async (description: string, resultats) =>
      resultats.map((r: { titre: string }, index: number) => ({
        index,
        correspondance: r.titre.toLowerCase() === description.toLowerCase() ? ("meme" as const) : ("autre" as const),
        raison: "test",
      })),
    ),
  };
}

describe("prix d'un produit QoQa", () => {
  it("prend la variante la moins chère encore en vente, et le prix barré", () => {
    const p = { id: "1", name: "x", collection: null, url: null, content_markdown: null, variants: [
      { id: "a", name: null, price: 40, regular_price: 90, stock_status: "sold_out" },
      { id: "b", name: null, price: 50, regular_price: 80, stock_status: "available" },
    ] };
    expect(prixDuProduit(p)).toEqual({ prix: 50, barre: 80 });
  });
});

describe("vérification d'une offre", () => {
  it("compare aux seuls marchands suisses et rend un verdict prouvé", async () => {
    const offre = { ...(gants as ContenuOffreQoqa), products: [{ ...gants.products[0], name: "Sony WH-1000XM5" }] } as ContenuOffreQoqa;
    offre.products[0].variants = offre.products[0].variants.map((v) => ({ ...v, price: 150 }));
    const verifiee = await verifierOffre(offre, { source: source({ "Sony WH-1000XM5": serperSony }), juge: juge() }, maintenant);
    const produit = verifiee.produits[0];
    expect(produit.preuves.map((p) => p.marchand)).toEqual(["Sony Store Online CH", "digitec.ch", "MediaMarkt Suisse", "Fust"]);
    expect(produit.preuves.every((p) => !/ricardo|tutti|amazon|onbuy/i.test(p.marchand))).toBe(true);
    expect(produit.verdict).toMatchObject({ couleur: "vert", confiance: "haute", reference: 199 });
    expect(verifiee.verdict.couleur).toBe("vert");
    expect(verifiee.releveLe).toBe(maintenant.toISOString());
  });

  it("garde une seule fois une annonce répétée", async () => {
    const offre = { ...(gants as ContenuOffreQoqa), products: [{ ...gants.products[0], name: "Sony WH-1000XM5" }] } as ContenuOffreQoqa;
    const doublon = { shopping: [...serperSony.shopping, serperSony.shopping[1]] };
    const verifiee = await verifierOffre(offre, { source: source({ "Sony WH-1000XM5": doublon }), juge: juge() }, maintenant);
    expect(verifiee.produits[0].preuves.filter((p) => p.marchand === "digitec.ch")).toHaveLength(1);
  });

  it("invérifiable quand aucun marchand suisse ne vend le même produit", async () => {
    const robot = robots.products[2];
    const verifiee = await verifierOffre(
      { ...(robots as ContenuOffreQoqa), products: [robot] as ProduitQoqa[] },
      { source: source({ "Roborock Qrevo 2 ProX": serperRoborock }), juge: juge("marque", { [robot.id]: "Roborock Qrevo 2 ProX" }) },
      maintenant,
    );
    expect(verifiee.produits[0].verdict.couleur).toBe("blanc");
    expect(verifiee.verdict.couleur).toBe("blanc");
  });

  it("une expérience ne coûte aucune recherche et reste invérifiable", async () => {
    const s = source({});
    const j = juge();
    const verifiee = await verifierOffre(dolder as ContenuOffreQoqa, { source: s, juge: j }, maintenant);
    expect(verifiee.type).toBe("experience");
    expect(verifiee.verdict.couleur).toBe("blanc");
    expect(s.chercher).not.toHaveBeenCalled();
    expect(j.analyser).not.toHaveBeenCalled();
  });

  it("limite à 4 produits vérifiés par offre et compte les autres", async () => {
    const s = source({});
    const verifiee = await verifierOffre(gants as ContenuOffreQoqa, { source: s, juge: juge() }, maintenant);
    expect(verifiee.produits).toHaveLength(4);
    expect(verifiee.produitsNonVerifies).toBe(gants.products.length - 4);
    // Une requête par produit, plus la requête de secours (nom QoQa) quand le nom diffère de la requête.
    expect(vi.mocked(s.chercher).mock.calls.length).toBeLessThanOrEqual(8);
  });

  it("un « même produit » vendu à moins de 40 % du prix QoQa devient « proche »", async () => {
    const offre = { ...(gants as ContenuOffreQoqa), products: [{ ...gants.products[0], name: "Sony WH-1000XM5" }] } as ContenuOffreQoqa;
    offre.products[0].variants = offre.products[0].variants.map((v) => ({ ...v, price: 600 }));
    const verifiee = await verifierOffre(offre, { source: source({ "Sony WH-1000XM5": serperSony }), juge: juge() }, maintenant);
    expect(verifiee.produits[0].preuves.every((p) => p.correspondance === "proche")).toBe(true);
    expect(verifiee.produits[0].verdict.couleur).toBe("blanc"); // proche et plus cher : jamais 🔴
  });

  it("une panne de la source de prix fait échouer l'offre, pour qu'elle soit reprise", async () => {
    const s: SourcePrix = { chercher: vi.fn().mockRejectedValue(new Error("HTTP 500")) };
    await expect(verifierOffre(gants as ContenuOffreQoqa, { source: s, juge: juge() }, maintenant)).rejects.toThrow(/HTTP 500/);
  });
});

describe("passage", () => {
  const collecteGants = () => ({
    offresEnCours: vi.fn().mockResolvedValue((offres.offers as OffreQoqa[]).filter((o) => ["101179", "101220"].includes(o.id))),
    contenuOffre: vi.fn(async (id: string) => (id === "101179" ? gants : dolder) as ContenuOffreQoqa),
  });

  it("n'enregistre pas une offre dont la recherche de prix a échoué", async () => {
    const s: SourcePrix = { chercher: vi.fn().mockRejectedValue(new Error("HTTP 500")) };
    const bilan = await lancerPassage(collecteGants(), { source: s, juge: juge() }, new Set(), maintenant);
    expect(bilan.nouvelles.map((o) => o.id)).toEqual(["101220"]);
    expect(bilan.erreurs).toEqual([{ id: "101179", message: "HTTP 500" }]);
  });

  it("arrête tout le passage si une clé est refusée", async () => {
    const s: SourcePrix = { chercher: vi.fn().mockRejectedValue(new ErreurAcces("accès refusé")) };
    await expect(lancerPassage(collecteGants(), { source: s, juge: juge() }, new Set(), maintenant)).rejects.toThrow(ErreurAcces);
  });

  it("vérifie seulement les offres pas encore vues, et note les erreurs sans s'arrêter", async () => {
    const liste = (offres.offers as OffreQoqa[]).filter((o) => ["101179", "101220", "97435"].includes(o.id));
    const contenus: Record<string, unknown> = { "101179": gants, "101220": dolder };
    const collecte = {
      offresEnCours: vi.fn().mockResolvedValue(liste),
      contenuOffre: vi.fn(async (id: string) => {
        if (!contenus[id]) throw new Error("introuvable");
        return contenus[id] as ContenuOffreQoqa;
      }),
    };
    const bilan = await lancerPassage(collecte, { source: source({}), juge: juge() }, new Set(["101179"]), maintenant);
    expect(bilan.enCours).toEqual(liste.map((o) => o.id));
    expect(bilan.nouvelles.map((o) => o.id)).toEqual(["101220"]);
    expect(bilan.erreurs).toEqual([{ id: "97435", message: "introuvable" }]);
    expect(collecte.contenuOffre).not.toHaveBeenCalledWith("101179");
  });
});

describe("vins, lots et cartons (D-011)", () => {
  const offre = obrecht as ContenuOffreQoqa;
  const [trocla, monolith, , duo] = offre.products;
  const t = { requete: "Obrecht Trocla Nera", description: "Obrecht Trocla Nera 2024 75 cl", quantite: 1, unite: "bouteille" };
  const m = { requete: "Obrecht Monolith", description: "Obrecht Monolith 2024 75 cl", quantite: 1, unite: "bouteille" };

  function jugeVin(): Juge {
    return {
      analyser: vi.fn(async () => ({
        type: "producteur" as const,
        marque: "Obrecht",
        produits: [
          { id: trocla.id, composants: [{ ...t, quantite: 3 }], bonus: null },
          { id: monolith.id, composants: [{ ...m, quantite: 2 }], bonus: null },
          { id: duo.id, composants: [t, m], bonus: null },
        ],
      })),
      juger: vi.fn(async () => []),
      lirePrix: vi.fn(async (articles, pages: Page[]): Promise<PrixLu[]> =>
        pages.map((p, page) => ({ article: 0, page, titre: articles[0].description, prix: Number(/(\d+) CHF/.exec(p.texte)?.[1]), unites: 1, correspondance: "meme" as const, raison: "", citation: p.texte })),
      ),
    };
  }

  const pagesVin: Record<string, string> = {
    "https://www.flaschenpost.ch/trocla": "Trocla Nera 2024 38 CHF",
    "https://www.gerstl.ch/trocla": "Trocla Nera 2024 40 CHF",
    "https://www.flaschenpost.ch/monolith": "Monolith 2024 62 CHF",
    "https://www.gerstl.ch/monolith": "Monolith 2024 65 CHF",
  };
  const web: RechercheWeb = {
    chercher: vi.fn(async (q: string) => {
      const cle = /Monolith/.test(q) ? "monolith" : "trocla";
      return [{ titre: "", lien: "https://www.qoqa.ch/x" }, { titre: "", lien: `https://www.flaschenpost.ch/${cle}` }, { titre: "", lien: `https://www.gerstl.ch/${cle}` }];
    }),
  };
  const lecteur: Lecteur = { lire: vi.fn(async (u: string) => (pagesVin[u] ? { url: u, texte: pagesVin[u], liens: [] } : null)) };

  it("compare chaque carton au prix unitaire multiplié, et la dégustation à la somme", async () => {
    const s = source({});
    const v = await verifierOffre(offre, { source: s, juge: jugeVin(), web, lecteur }, maintenant);
    const par = (id: string) => v.produits.find((x) => x.id === id)!;
    const [p3, p2, pDuo] = [par(trocla.id), par(monolith.id), par(duo.id)];
    expect(p3).toMatchObject({ prixQoqa: 96, variante: "3 bouteilles" });
    expect(p3.verdict).toMatchObject({ reference: 114, confiance: "haute", couleur: "vert" });
    expect(p3.composants?.[0].preuves.map((x) => x.source)).toEqual(["web", "web"]);
    expect(p2.verdict.reference).toBe(124);
    expect(pDuo.verdict.reference).toBe(100);
    expect(pDuo.verdict.couleur).toBe("jaune");
    // Chaque vin est cherché une seule fois (requête et requête de secours), même s'il revient dans la dégustation.
    expect(s.chercher).toHaveBeenCalledTimes(4);
    expect(web.chercher).toHaveBeenCalledTimes(2);
  });

  it("un titre Google Shopping sans contenance ne fait pas de référence pour un vin : on lit les pages", async () => {
    const j = jugeVin();
    j.juger = vi.fn(async (_d: string, r: unknown[]) => r.map((_x, index) => ({ index, correspondance: "meme" as const, raison: "" })));
    const s = source({ "Obrecht Trocla Nera": { shopping: [{ title: "Obrecht Trocla Nera 2024", source: "Globus.ch", price: "80.00 CHF" }, { title: "Trocla Nera 2024 37.5cl", source: "Coop", price: "19.00 CHF" }] } });
    const v = await verifierOffre(offre, { source: s, juge: j, web, lecteur }, maintenant);
    const preuves = v.produits.find((x) => x.id === trocla.id)!.composants![0].preuves;
    expect(preuves.filter((x) => x.source === "shopping").every((x) => x.correspondance === "proche")).toBe(true);
    expect(preuves.filter((x) => x.correspondance === "meme").map((x) => x.prix)).toEqual([38, 40]);
  });

  it("un prix par caisse de 6 ne sert pas de référence pour un carton de 3", async () => {
    const j = jugeVin();
    j.lirePrix = vi.fn(async (articles, pages: Page[]): Promise<PrixLu[]> =>
      pages.map((p, page) => ({ article: 0, page, titre: "", prix: 6 * Number(/(\d+) CHF/.exec(p.texte)?.[1]), unites: 6, correspondance: "meme" as const, raison: "", citation: p.texte })),
    );
    const v = await verifierOffre(offre, { source: source({}), juge: j, web, lecteur }, maintenant);
    const p3 = v.produits.find((x) => x.id === trocla.id)!;
    expect(p3.composants![0].preuves.every((x) => x.correspondance === "proche")).toBe(true);
    expect(p3.verdict.couleur).toBe("blanc");
  });

  it("sans recherche web, Google Shopping seul : invérifiable plutôt qu'un prix faux", async () => {
    const v = await verifierOffre(offre, { source: source({}), juge: jugeVin() }, maintenant);
    expect(v.produits.every((p) => p.verdict.couleur === "blanc")).toBe(true);
  });
});

describe("restaurant : le même menu sur le site officiel (D-011)", () => {
  const offre = dupeyrou as ContenuOffreQoqa;
  const [antan, degustation] = offre.products;
  const carte = readFileSync(join(__dirname, "__fixtures__", "dupeyrou-carte.txt"), "utf8");
  const pages: Record<string, Page> = {
    "https://www.dupeyrou.ch/": { url: "https://www.dupeyrou.ch/", texte: "Accueil", liens: [{ url: "https://www.dupeyrou.ch/la-carte/", texte: "La carte" }] },
    "https://www.dupeyrou.ch/la-carte/": { url: "https://www.dupeyrou.ch/la-carte/", texte: "Menu dégustation\n169\nCHF\n6 plats et fromages", liens: [{ url: "https://www.dupeyrou.ch/media/carte-fr.pdf", texte: "Carte complète" }] },
    "https://www.dupeyrou.ch/media/carte-fr.pdf": { url: "https://www.dupeyrou.ch/media/carte-fr.pdf", texte: carte, liens: [] },
  };
  const variante = (p: ProduitQoqa, nom: string) => p.variants.find((v) => v.name === nom)!.id;
  const analyse: AnalyseExperience = {
    genre: "restaurant",
    etablissement: "Restaurant de l'Hôtel DuPeyrou",
    requete: "Restaurant Hôtel DuPeyrou Neuchâtel",
    prestations: [
      { produit: antan.id, variante: variante(antan as ProduitQoqa, "Menu uniquement"), elements: [{ libelle: "Menu d'Antan (4 plats)", quantite: 2, unite: "personne", valeur: null }] },
      { produit: antan.id, variante: variante(antan as ProduitQoqa, "Menu avec accord"), elements: [{ libelle: "Menu d'Antan (4 plats)", quantite: 2, unite: "personne", valeur: null }, { libelle: "Accord mets et vins du Menu d'Antan", quantite: 2, unite: "personne", valeur: null }] },
      { produit: degustation.id, variante: degustation.variants[0].id, elements: [{ libelle: "Menu Dégustation (6 plats et fromages)", quantite: 2, unite: "personne", valeur: null }] },
    ],
  };
  const lus: PrixLu[] = [
    { article: 0, page: 2, titre: "Menu d'Antan", prix: 140, unites: 1, correspondance: "meme", raison: "Même menu", citation: "Cent quarante francs" },
    { article: 1, page: 2, titre: "Accord des vins", prix: 50, unites: 1, correspondance: "meme", raison: "", citation: "Accord des vins · cinquante francs" },
    { article: 2, page: 1, titre: "Menu dégustation", prix: 169, unites: 1, correspondance: "meme", raison: "", citation: "169" },
  ];

  function outils(trouve = true) {
    const j: Juge = { ...juge(), analyserExperience: vi.fn(async () => analyse), lirePrix: vi.fn(async () => lus) };
    const web: RechercheWeb = { chercher: vi.fn(async () => (trouve ? [{ titre: "", lien: "https://www.tripadvisor.ch/x" }, { titre: "", lien: "https://www.dupeyrou.ch/" }] : [])) };
    const lecteur: Lecteur = { lire: vi.fn(async (u: string) => pages[u] ?? null) };
    return { source: source({}), juge: j, web, lecteur };
  }

  it("les conditions du bon accompagnent chaque verdict", async () => {
    const o = outils();
    o.juge.analyserExperience = vi.fn(async () => ({ ...analyse, conditions: ["Soir et samedi midi, du mardi au samedi", "Événements spéciaux exclus"] }));
    const v = await verifierOffre(offre, o, maintenant);
    expect(v.produits.every((p) => p.verdict.reserves.some((r) => r === "Conditions du bon : Soir et samedi midi, du mardi au samedi ; Événements spéciaux exclus."))).toBe(true);
  });

  it("ce que le bon permet le week-end est porté par l'offre", async () => {
    const o = outils();
    o.juge.analyserExperience = vi.fn(async () => ({ ...analyse, weekend: "Samedi midi et soir ; pas le dimanche" }));
    const v = await verifierOffre(offre, o, maintenant);
    expect(v.weekend).toBe("Samedi midi et soir ; pas le dimanche");
    expect((await verifierOffre(offre, outils(), maintenant)).weekend).toBeUndefined();
  });

  it("une analyse sans prestation est relue une fois, avec un rappel", async () => {
    const o = outils();
    const vide: AnalyseExperience = { genre: "restaurant", etablissement: null, requete: null, prestations: [] };
    o.juge.analyserExperience = vi.fn().mockResolvedValueOnce(vide).mockResolvedValueOnce(analyse);
    const v = await verifierOffre(offre, o, maintenant);
    expect(o.juge.analyserExperience).toHaveBeenCalledTimes(2);
    expect(vi.mocked(o.juge.analyserExperience!).mock.calls[1][1]).toBe(true);
    expect(v.verdict.couleur).toBe("vert");
  });

  it("Menu d'Antan pour 2 à 189 CHF contre 2 × 140 CHF à la carte : vraie affaire, prouvée", async () => {
    const o = outils();
    const v = await verifierOffre(offre, o, maintenant);
    expect(v.type).toBe("experience");
    const seul = v.produits.find((p) => p.variante === "Menu uniquement" && p.nom.includes("Antan"))!;
    expect(seul.verdict).toMatchObject({ couleur: "vert", confiance: "haute", reference: 280 });
    expect(seul.composants?.[0].preuves[0]).toMatchObject({ marchand: "dupeyrou.ch", source: "site", citation: "Cent quarante francs" });
    const accord = v.produits.find((p) => p.variante === "Menu avec accord")!;
    expect(accord.verdict.reference).toBe(380);
    const deg = v.produits.find((p) => p.nom.includes("Dégustation"))!;
    expect(deg.verdict).toMatchObject({ reference: 338, couleur: "vert" });
    expect(v.verdict.couleur).toBe("vert");
    expect(o.source.chercher).not.toHaveBeenCalled();
    expect(o.juge.lirePrix).toHaveBeenCalledTimes(1);
  });

  it("sans site officiel : invérifiable, avec la raison", async () => {
    const v = await verifierOffre(offre, outils(false), maintenant);
    expect(v.verdict.couleur).toBe("blanc");
    expect(v.produits[0].verdict.reserves[0]).toMatch(/introuvable/);
  });
});

describe("recherche par catégorie : requête de secours et deuxième vendeur", () => {
  const unProduit = (nom: string, prix: number): ContenuOffreQoqa =>
    ({ ...(gants as ContenuOffreQoqa), products: [{ ...gants.products[0], name: nom, variants: gants.products[0].variants.map((v) => ({ ...v, name: "Taille 8", price: prix })) }] }) as ContenuOffreQoqa;
  const jugeMarque = (requete: string, description: string, marque: string): Juge => ({
    analyser: vi.fn(async (_o: ContenuOffreQoqa, produits: ProduitQoqa[]) => ({
      type: "marque" as const,
      marque,
      produits: produits.map((p) => ({ id: p.id, composants: [{ requete, description, quantite: 1, unite: null }], bonus: null })),
    })),
    juger: vi.fn(async (_d: string, resultats) => resultats.map((r: { titre: string }, index: number) => ({ index, correspondance: /gants hevon zero/i.test(r.titre) ? ("meme" as const) : ("autre" as const), raison: "" }))),
  });

  it("raccourcit le nom QoQa et y met la marque", () => {
    expect(requeteSecours("Gants de ski Hevon Zero", "Leki")).toBe("Leki Gants de ski Hevon Zero");
    expect(requeteSecours("Sabots Boston en cuir velours, largeur étroite – Unisexe", "Birkenstock")).toBe("Birkenstock Sabots Boston en cuir velours");
    expect(requeteSecours("Leki Tyton Zero", "Leki")).toBe("Leki Tyton Zero");
    expect(requeteSecours(null, "Leki")).toBeNull();
  });

  it("« Leki Hevon Zero » trouve des bâtons : la requête avec le nom QoQa trouve les gants", async () => {
    const s = source({
      "Leki Hevon Zero": { shopping: [{ title: "Leki Bâtons Sherpa", source: "galaxus.ch", price: "158.00 CHF" }] },
      "Leki Gants de ski Hevon Zero": { shopping: [{ title: "Leki Gants Hevon Zero", source: "galaxus.ch", price: "64.40 CHF" }, { title: "Leki Gants Hevon Zero", source: "Bergfreunde.ch", price: "69.00 CHF" }] },
    });
    const v = await verifierOffre(unProduit("Gants de ski Hevon Zero", 59.9), { source: s, juge: jugeMarque("Leki Hevon Zero", "Leki Hevon Zero gants", "Leki") }, maintenant);
    expect(v.produits[0].requete).toBe("Leki Gants de ski Hevon Zero");
    expect(v.produits[0].verdict).toMatchObject({ couleur: "jaune", reference: 64.4 });
  });

  it("la boutique suisse de la marque n'est pas un vendeur indépendant : on cherche un deuxième prix ailleurs", async () => {
    const s = source({ "Leki Hevon Zero": { shopping: [{ title: "Leki Gants Hevon Zero", source: "Leki Switzerland", price: "99.00 CHF" }, { title: "Leki Gants Hevon Zero", source: "Manor.ch", price: "99.00 CHF" }] } });
    const web: RechercheWeb = { chercher: vi.fn(async () => []) };
    const lecteur: Lecteur = { lire: vi.fn(async () => null) };
    const j = jugeMarque("Leki Hevon Zero", "Leki Hevon Zero gants", "Leki");
    j.lirePrix = vi.fn(async () => []);
    const v = await verifierOffre(unProduit("Leki Hevon Zero", 59.9), { source: s, juge: j, web, lecteur }, maintenant);
    expect(v.produits[0].preuves.find((p) => p.marchand === "Leki Switzerland")?.officiel).toBe(true);
    expect(web.chercher).toHaveBeenCalledTimes(1);
  });

  it("une vraie affaire sur un seul vendeur : on lit les pages des marchands pour un deuxième prix", async () => {
    const s = source({ "Leki Hevon Zero": { shopping: [{ title: "Leki Gants Hevon Zero", source: "galaxus.ch", price: "99.00 CHF" }] } });
    const web: RechercheWeb = { chercher: vi.fn(async () => [{ titre: "", lien: "https://www.bergfreunde.ch/hevon" }]) };
    const lecteur: Lecteur = { lire: vi.fn(async (u: string) => ({ url: u, texte: "Leki Hevon Zero 95.00 CHF", liens: [] })) };
    const j = jugeMarque("Leki Hevon Zero", "Leki Hevon Zero gants", "Leki");
    j.lirePrix = vi.fn(async (): Promise<PrixLu[]> => [{ article: 0, page: 0, titre: "Leki Hevon Zero", prix: 95, unites: 1, correspondance: "meme", raison: "", citation: "95.00 CHF" }]);
    const v = await verifierOffre(unProduit("Leki Hevon Zero", 59.9), { source: s, juge: j, web, lecteur }, maintenant);
    expect(web.chercher).toHaveBeenCalledTimes(1);
    expect(v.produits[0].verdict).toMatchObject({ couleur: "vert", confiance: "haute", reference: 95 });
  });

  it("un 🟢 à deux vendeurs est mis à l'épreuve : un prix plus bas lu sur une page le ramène à 🟡", async () => {
    const s = source({ "Leki Hevon Zero": { shopping: [{ title: "Leki Gants Hevon Zero", source: "Manor.ch", price: "99.00 CHF" }, { title: "Leki Gants Hevon Zero", source: "Brack", price: "104.00 CHF" }] } });
    const web: RechercheWeb = { chercher: vi.fn(async () => [{ titre: "", lien: "https://www.galaxus.ch/hevon" }]) };
    const lecteur: Lecteur = { lire: vi.fn(async (u: string) => ({ url: u, texte: "Leki Hevon Zero 64.40 CHF", liens: [] })) };
    const j = jugeMarque("Leki Hevon Zero", "Leki Hevon Zero gants", "Leki");
    j.lirePrix = vi.fn(async (): Promise<PrixLu[]> => [{ article: 0, page: 0, titre: "Leki Hevon Zero", prix: 64.4, unites: 1, correspondance: "meme", raison: "", citation: "64.40 CHF" }]);
    const v = await verifierOffre(unProduit("Leki Hevon Zero", 59.9), { source: s, juge: j, web, lecteur }, maintenant);
    expect(v.produits[0].verdict).toMatchObject({ couleur: "jaune", reference: 64.4 });
  });
});
