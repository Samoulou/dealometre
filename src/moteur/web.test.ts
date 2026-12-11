import { describe, expect, it, vi } from "vitest";
import type { Lecteur, Page } from "./lecteur";
import { explorerSite, interetLien, lireReponseSerperWeb, pagesMarchandsSuisses, siteOfficiel } from "./web";

const r = (lien: string) => ({ titre: "", lien });

describe("recherche web", () => {
  it("lit les résultats Serper", () => {
    expect(lireReponseSerperWeb({ organic: [{ title: "A", link: "https://a.ch" }, { title: "B" }, { link: "ftp://x" }] })).toEqual([{ titre: "A", lien: "https://a.ch" }]);
  });

  it("garde des pages de marchands suisses, une par site, sans QoQa, occasions ni comparateurs", () => {
    const pages = pagesMarchandsSuisses([
      r("https://www.qoqa.ch/fr/offers/1"),
      r("https://www.vivino.com/x"),
      r("https://www.ricardo.ch/fr/a/1"),
      r("https://weingut-obrecht.ch/shop/monolith"),
      r("https://weingut-obrecht.ch/shop/trocla"),
      r("https://www.pauly.de/riesling"),
      r("https://www.flaschenpost.ch/monolith"),
      r("https://www.toppreise.ch/x"),
      r("https://www.gerstl.ch/a"),
      r("https://www.martel.ch/b"),
    ]);
    expect(pages).toEqual(["https://weingut-obrecht.ch/shop/monolith", "https://www.flaschenpost.ch/monolith", "https://www.gerstl.ch/a"]);
  });

  it("le site officiel est le premier résultat qui n'est ni un annuaire ni un réseau", () => {
    expect(siteOfficiel([r("https://www.tripadvisor.ch/x"), r("https://www.facebook.com/dp"), r("https://www.dupeyrou.ch/"), r("https://qoqa.ch")])?.lien).toBe("https://www.dupeyrou.ch/");
    expect(siteOfficiel([r("https://www.gaultmillau.ch/x")])).toBeNull();
  });

  it("préfère une carte en PDF, puis les pages de menus ; écarte les autres langues et les images", () => {
    expect(interetLien("https://r.ch/media/carte-fr-2026-12.pdf", "")).toBe(3);
    expect(interetLien("https://r.ch/le-restaurant/la-carte/", "La carte")).toBe(1);
    expect(interetLien("https://r.ch/media/carte-en-2026-12.pdf", "")).toBe(0);
    expect(interetLien("https://r.ch/le-palais/historique/", "Historique")).toBe(0);
    expect(interetLien("https://r.ch/menu.jpg", "")).toBe(-1);
  });
});

describe("exploration d'un site officiel", () => {
  it("lit la page trouvée, puis les liens utiles du même site, dans la limite fixée", async () => {
    const site: Record<string, Page> = {
      "https://r.ch/": { url: "https://r.ch/", texte: "Accueil", liens: [{ url: "https://r.ch/la-carte/", texte: "La carte" }, { url: "https://r.ch/historique/", texte: "" }, { url: "https://autre.ch/menu", texte: "menu" }] },
      "https://r.ch/la-carte/": { url: "https://r.ch/la-carte/", texte: "Carte", liens: [{ url: "https://r.ch/carte.pdf", texte: "Carte complète" }] },
      "https://r.ch/carte.pdf": { url: "https://r.ch/carte.pdf", texte: "Menu 140", liens: [] },
    };
    const lecteur: Lecteur = { lire: vi.fn(async (u: string) => site[u] ?? null) };
    const pages = await explorerSite("https://r.ch/", lecteur, 6);
    expect(pages.map((p) => p.url)).toEqual(["https://r.ch/", "https://r.ch/la-carte/", "https://r.ch/carte.pdf"]);
    expect(lecteur.lire).not.toHaveBeenCalledWith("https://autre.ch/menu");
    expect(await explorerSite("https://r.ch/", lecteur, 2)).toHaveLength(2);
  });
});

describe("exploration avec les pages trouvées par Google", () => {
  it("lit aussi les autres pages du même site renvoyées par la recherche (réservation), pas celles d'un autre site", async () => {
    const lues: string[] = [];
    const lecteur = {
      lire: async (u: string) => {
        lues.push(u);
        return { url: u, texte: "", liens: [{ url: "https://n.ch/fr/events/x", texte: "Événement" }] };
      },
    };
    await explorerSite("https://n.ch/fr/lounge", lecteur, 3, ["https://n.ch/fr/booking/roche", "https://autre.ch/booking"]);
    expect(lues[0]).toBe("https://n.ch/fr/lounge");
    expect(lues).toContain("https://n.ch/fr/booking/roche");
    expect(lues).not.toContain("https://autre.ch/booking");
    expect(lues).toHaveLength(4); // budget 3, plus la page de réservation
  });
});
