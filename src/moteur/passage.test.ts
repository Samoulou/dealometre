import { describe, expect, it, vi } from "vitest";
import offres from "./__fixtures__/qoqa-offres.json";
import gants from "./__fixtures__/qoqa-offre-101179.json";
import robots from "./__fixtures__/qoqa-offre-101799.json";
import dolder from "./__fixtures__/qoqa-offre-101220.json";
import serperSony from "./__fixtures__/serper-sony.json";
import serperRoborock from "./__fixtures__/serper-roborock.json";
import { ErreurAcces } from "./http";
import type { Juge } from "./ia";
import { lancerPassage, prixDuProduit, verifierOffre } from "./passage";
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
      produits: produits.map((p) => ({ id: p.id, requete: requetes[p.id] ?? p.name ?? "", description: p.name ?? "", bonus: null })),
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

  it("limite à 3 produits vérifiés par offre et compte les autres", async () => {
    const s = source({});
    const verifiee = await verifierOffre(gants as ContenuOffreQoqa, { source: s, juge: juge() }, maintenant);
    expect(verifiee.produits).toHaveLength(3);
    expect(verifiee.produitsNonVerifies).toBe(gants.products.length - 3);
    expect(s.chercher).toHaveBeenCalledTimes(3);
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
