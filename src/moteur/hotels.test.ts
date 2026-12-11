import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { datesDeSejour, lirePeriode, lireReponseGoogleHotels, lireValidite, mediane, memeEtablissement, sourceSerpApiHotels } from "./hotels";
import { verifierOffre } from "./passage";
import type { Juge } from "./ia";
import type { SourceHotels, TarifHotel } from "./hotels";
import type { ContenuOffreQoqa } from "./types";

const sixSenses = JSON.parse(readFileSync(join(__dirname, "../../jeu-de-test/offres/101433.json"), "utf8")) as ContenuOffreQoqa;
const maintenant = new Date("2026-12-11T12:00:00Z");

describe("validité du bon", () => {
  it("lit une période, l'année du début pouvant manquer", () => {
    expect(lirePeriode("Du 29 mars au 24 octobre 2027")).toEqual({ debut: "2027-03-29", fin: "2027-10-24" });
    expect(lirePeriode("du 1er décembre au 15 février 2027")).toEqual({ debut: "2026-12-01", fin: "2027-02-15" });
    expect(lirePeriode("toute l'année")).toBeNull();
  });

  it("lit la validité et les exclusions de la fiche Six Senses", () => {
    expect(lireValidite(sixSenses.content_markdown)).toEqual({
      debut: "2027-03-29",
      fin: "2027-10-24",
      exclusions: [{ debut: "2027-08-30", fin: "2027-09-05" }],
    });
    expect(lireValidite("Pas de dates ici.")).toBeNull();
  });
});

describe("dates du séjour", () => {
  const validite = { debut: "2027-03-29", fin: "2027-10-24", exclusions: [{ debut: "2027-08-30", fin: "2027-09-05" }] };

  it("prend 4 mercredis répartis sur la validité", () => {
    const dates = datesDeSejour(validite, 1, maintenant);
    expect(dates).toEqual(["2027-04-28", "2027-06-16", "2027-08-11", "2027-09-29"]);
    for (const d of dates) expect(new Date(`${d}T00:00:00Z`).getUTCDay()).toBe(3);
  });

  it("évite les dates d'exclusion", () => {
    const dates = datesDeSejour({ debut: "2027-08-25", fin: "2027-09-10", exclusions: validite.exclusions }, 1, maintenant, 2);
    for (const d of dates) expect(d < "2027-08-30" || d > "2027-09-05").toBe(true);
  });

  it("ne garde que des dates d'au moins 7 jours après le relevé", () => {
    expect(datesDeSejour({ debut: "2026-12-01", fin: "2026-12-14", exclusions: [] }, 1, maintenant)).toEqual([]);
  });
});

describe("Google Hotels", () => {
  const reponse = {
    search_information: { hotels_results_state: "Showing results for property details" },
    name: "Six Senses Crans-Montana",
    link: "https://www.sixsenses.com/",
    featured_prices: [
      {
        source: "Booking.com",
        rooms: [
          {
            name: "Terrasse",
            rates: [
              { breakfast_included: true, total_rate: { extracted_lowest: 550 } },
              { breakfast_included: true, free_cancellation: true, total_rate: { extracted_lowest: 730 } },
            ],
          },
        ],
      },
    ],
  };

  it("lit chaque tarif, chambre par chambre", () => {
    const r = lireReponseGoogleHotels(reponse, "2027-04-28");
    expect(r?.nom).toBe("Six Senses Crans-Montana");
    expect(r?.tarifs).toEqual([
      { arrivee: "2027-04-28", source: "Booking.com", chambre: "Terrasse", prix: 550, petitDejeuner: true, annulable: false },
      { arrivee: "2027-04-28", source: "Booking.com", chambre: "Terrasse", prix: 730, petitDejeuner: true, annulable: true },
    ]);
  });

  it("refuse une liste d'hôtels au lieu d'une fiche", () => {
    expect(lireReponseGoogleHotels({ ...reponse, search_information: { hotels_results_state: "Showing results for query" } }, "2027-04-28")).toBeNull();
  });

  it("appelle SerpApi avec les dates, 2 adultes, en CHF", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(reponse), { status: 200 }));
    await sourceSerpApiHotels("cle", { fetch: fetch as never }).tarifs("Six Senses Crans-Montana", "2027-04-28", "2027-04-29", 2);
    const url = new URL(String((fetch.mock.calls[0] as unknown[])[0]));
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ engine: "google_hotels", check_in_date: "2027-04-28", check_out_date: "2027-04-29", adults: "2", currency: "CHF", gl: "ch" });
  });

  it("reconnaît l'établissement par les mots de son nom", () => {
    expect(memeEtablissement("Six Senses Crans-Montana", "Six Senses Crans-Montana")).toBe(true);
    expect(memeEtablissement("Hôtel Six Senses Crans Montana", "Six Senses Crans-Montana")).toBe(true);
    expect(memeEtablissement("Art de Vivre - Boutique Hôtel et Spa", "Six Senses Crans-Montana")).toBe(false);
  });

  it("calcule une médiane", () => {
    expect(mediane([548, 835, 707, 550])).toBe(628.5);
    expect(mediane([3, 1, 2])).toBe(2);
  });
});

describe("séjour à l'hôtel (D-013)", () => {
  const prix: Record<string, number> = { "2027-04-28": 548, "2027-06-16": 707, "2027-08-11": 835, "2027-09-29": 550 };
  const analyse = {
    genre: "hotel" as const,
    etablissement: "Six Senses Crans-Montana",
    requete: "Six Senses Crans-Montana",
    prestations: [
      {
        produit: sixSenses.products[0].id,
        variante: sixSenses.products[0].variants[0].id,
        elements: [
          { libelle: "Chambre Terrace Room", quantite: 1, unite: "nuit", valeur: null },
          { libelle: "Petit-déjeuner buffet", quantite: 2, unite: "personne", valeur: null },
          { libelle: "Crédit restaurant ou spa", quantite: 1, unite: "forfait", valeur: 180 },
        ],
      },
    ],
  };

  function outils(sansPetitDejeuner = false) {
    const hotels: SourceHotels = {
      tarifs: vi.fn(async (_e: string, arrivee: string) => {
        const tarifs: TarifHotel[] = [
          { arrivee, source: "Booking.com", chambre: "Terrasse", prix: prix[arrivee], petitDejeuner: !sansPetitDejeuner, annulable: false },
          { arrivee, source: "Booking.com", chambre: "Terrasse", prix: prix[arrivee] + 180, petitDejeuner: !sansPetitDejeuner, annulable: true },
          { arrivee, source: "Hotels.com", chambre: "Chambre Premium", prix: 880, petitDejeuner: true, annulable: false },
        ];
        return { nom: "Six Senses Crans-Montana", lien: "https://www.sixsenses.com/", tarifs };
      }),
    };
    const juge: Juge = {
      analyser: vi.fn(),
      analyserExperience: vi.fn(async () => analyse),
      lirePrix: vi.fn(async () => []),
      juger: vi.fn(async (_d: string, r: { titre: string }[]) => r.map((x, index) => ({ index, correspondance: x.titre === "chambre « Terrasse »" ? ("meme" as const) : ("autre" as const), raison: "test" }))),
    };
    const web = { chercher: vi.fn(async () => []) };
    const lecteur = { lire: vi.fn(async () => null), pagesLues: () => 0 };
    return { source: { chercher: vi.fn(async () => []) }, juge, web, lecteur, hotels };
  }

  it("compare la même chambre à 4 dates : médiane plus le crédit, 🟡 à 13,5 %", async () => {
    const o = outils();
    const v = await verifierOffre(sixSenses, o, maintenant);
    const p = v.produits[0];
    expect(p.verdict.reference).toBe(808.5);
    expect(p.verdict.couleur).toBe("jaune");
    expect(p.verdict.confiance).toBe("moyenne");
    expect(p.composants?.map((c) => c.description)).toEqual(["Chambre Terrace Room, petit-déjeuner compris pour 2", "Crédit restaurant ou spa"]);
    expect(p.composants?.[0].preuves.map((x) => [x.date, x.prix])).toEqual([
      ["2027-04-28", 548],
      ["2027-06-16", 707],
      ["2027-08-11", 835],
      ["2027-09-29", 550],
    ]);
    expect(p.verdict.reserves.join(" ")).toContain("de 548.00 CHF à 835.00 CHF");
    // Tout est chiffré par Google Hotels et l'offre : pas de lecture du site officiel.
    expect(o.web.chercher).not.toHaveBeenCalled();
    expect(o.hotels.tarifs).toHaveBeenCalledTimes(4);
  });

  it("un tarif sans petit-déjeuner n'est pas le même séjour : ⚪", async () => {
    const v = await verifierOffre(sixSenses, outils(true), maintenant);
    expect(v.produits[0].verdict.couleur).toBe("blanc");
    expect(v.produits[0].verdict.reserves.join(" ")).toContain("0 date(s) sur 4");
  });

  it("jamais de 🔴 sur un prix qui dépend de la date", async () => {
    const cher = { ...sixSenses, products: [{ ...sixSenses.products[0], variants: [{ ...sixSenses.products[0].variants[0], price: 900 }] }] };
    const v = await verifierOffre(cher, outils(), maintenant);
    expect(v.produits[0].verdict.couleur).toBe("blanc");
    expect(v.produits[0].verdict.reference).toBe(808.5);
  });

  it("sans source d'hôtels, l'hôtel reste comparé au site officiel, comme avant", async () => {
    const o = outils();
    const v = await verifierOffre(sixSenses, { ...o, hotels: undefined }, maintenant);
    expect(v.produits[0].verdict.couleur).toBe("blanc");
    expect(o.web.chercher).toHaveBeenCalled();
  });
});
