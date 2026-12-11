import { describe, expect, it, vi } from "vitest";
import { calculerScore, cleAppel, estEnRecul, fetchEnregistre, noter, ReponseManquante, sansCle, type Cassette } from "./jeu-de-test.ts";
import { sourceSerper } from "./serper.ts";
import type { OffreVerifiee, Verdict } from "./types.ts";

const corpsSerper = JSON.stringify({ q: "Leki Hevon Zero", gl: "ch", hl: "fr" });

describe("cassette", () => {
  it("la clé ignore les en-têtes, donc la clé d'API", () => {
    expect(cleAppel("https://google.serper.dev/shopping", corpsSerper)).toHaveLength(24);
    expect(cleAppel("https://a", "x")).not.toBe(cleAppel("https://a", "y"));
  });

  it("rejoue une réponse enregistrée sans appeler le réseau", async () => {
    const vrai = vi.fn();
    const cassette: Cassette = {
      [cleAppel("https://google.serper.dev/shopping", corpsSerper)]: {
        resume: "shopping : Leki Hevon Zero",
        reponse: { shopping: [{ title: "Leki Hevon Zero", source: "Galaxus", price: "CHF 64.40" }] },
      },
    };
    const source = sourceSerper("rejeu", { fetch: fetchEnregistre(cassette, "rejeu", new Set(), vrai), dormir: async () => {} });
    const resultats = await source.chercher("Leki Hevon Zero");
    expect(resultats).toEqual([{ titre: "Leki Hevon Zero", marchand: "Galaxus", prix: 64.4, lien: null }]);
    expect(vrai).not.toHaveBeenCalled();
  });

  it("en rejeu, un appel inconnu lève ReponseManquante", async () => {
    const source = sourceSerper("rejeu", { fetch: fetchEnregistre({}, "rejeu", new Set()), dormir: async () => {} });
    await expect(source.chercher("Inconnu")).rejects.toBeInstanceOf(ReponseManquante);
  });

  it("en enregistrement, garde seulement les champs utiles et note la clé utilisée", async () => {
    const vrai = vi.fn(async () =>
      Response.json({ searchParameters: { q: "x" }, shopping: [{ title: "T", source: "S", price: "CHF 10", link: "https://l", imageUrl: "i", rating: 4 }] }),
    );
    const cassette: Cassette = {};
    const utilises = new Set<string>();
    const source = sourceSerper("cle", { fetch: fetchEnregistre(cassette, "enregistrer", utilises, vrai as unknown as typeof fetch), dormir: async () => {} });
    await source.chercher("Leki Hevon Zero");
    const [cle] = Object.keys(cassette);
    expect(utilises.has(cle)).toBe(true);
    expect(cassette[cle]).toEqual({ resume: "shopping : Leki Hevon Zero", reponse: { shopping: [{ title: "T", source: "S", price: "CHF 10", link: "https://l" }] } });
  });

  it("garde les résultats d'une recherche web, et réenregistre une recherche web enregistrée sans eux", async () => {
    const url = "https://google.serper.dev/search";
    const corps = JSON.stringify({ q: "Leki Hevon Zero", gl: "ch", hl: "fr", num: 10 });
    const cassette: Cassette = { [cleAppel(url, corps)]: { resume: "shopping : Leki Hevon Zero", reponse: { shopping: [] } } };
    const vrai = vi.fn(async () => Response.json({ organic: [{ title: "Gants", link: "https://www.bergfreunde.ch/x", snippet: "…" }] }));
    const f = fetchEnregistre(cassette, "enregistrer", new Set(), vrai as unknown as typeof fetch);
    await (await f(url, { method: "POST", body: corps })).json();
    expect(vrai).toHaveBeenCalledTimes(1);
    expect(cassette[cleAppel(url, corps)]).toEqual({ resume: "web : Leki Hevon Zero", reponse: { organic: [{ title: "Gants", link: "https://www.bergfreunde.ch/x" }] } });
  });

  it("enregistre une page injoignable ou en erreur 503, pour que le rejeu la voie comme le moteur l'a vue", async () => {
    const cassette: Cassette = {};
    const vrai = vi.fn(async (u: string) => {
      if (u.includes("panne")) throw new TypeError("fetch failed");
      return new Response("indisponible", { status: 503 });
    });
    const f = fetchEnregistre(cassette, "enregistrer", new Set(), vrai as unknown as typeof fetch);
    expect((await f("https://marchand.ch/panne")).status).toBe(599);
    expect((await f("https://marchand.ch/503")).status).toBe(503);
    const rejeu = fetchEnregistre(cassette, "rejeu", new Set());
    expect((await rejeu("https://marchand.ch/panne")).status).toBe(599);
    expect((await rejeu("https://marchand.ch/503")).status).toBe(503);
  });

  it("enregistre et rejoue une page HTML telle quelle", async () => {
    const vrai = vi.fn(async () => new Response("<html>CHF 49.90</html>", { headers: { "Content-Type": "text/html; charset=utf-8" } }));
    const cassette: Cassette = {};
    await (await fetchEnregistre(cassette, "enregistrer", new Set(), vrai as unknown as typeof fetch)("https://marchand.ch/p")).text();
    const rejeu = await fetchEnregistre(cassette, "rejeu", new Set())("https://marchand.ch/p");
    expect(await rejeu.text()).toBe("<html>CHF 49.90</html>");
    expect(Object.values(cassette)[0].resume).toBe("page : https://marchand.ch/p");
  });

  it("enregistre un 404 de page et un PDF, et signale un manque même avalé par le lecteur", async () => {
    const vrai = vi.fn(async (u: string) =>
      u.endsWith("robots.txt") ? new Response("absent", { status: 404 }) : new Response(new Uint8Array([37, 80, 68, 70, 0, 255]), { headers: { "Content-Type": "application/pdf" } }),
    );
    const cassette: Cassette = {};
    const f = fetchEnregistre(cassette, "enregistrer", new Set(), vrai as unknown as typeof fetch);
    await f("https://resto.ch/robots.txt");
    await f("https://resto.ch/carte.pdf");
    const rejeu = fetchEnregistre(cassette, "rejeu", new Set());
    expect((await rejeu("https://resto.ch/robots.txt")).status).toBe(404);
    expect([...new Uint8Array(await (await rejeu("https://resto.ch/carte.pdf")).arrayBuffer())]).toEqual([37, 80, 68, 70, 0, 255]);
    const manquants = new Set<string>();
    await fetchEnregistre(cassette, "rejeu", new Set(), fetch, manquants)("https://autre.ch/").catch(() => null);
    expect(manquants.size).toBe(1);
  });
});

describe("score", () => {
  it("note plus sévèrement un 🔴 à tort qu'un 🟢 à tort, et un ⚪ prudent à zéro", () => {
    expect(noter("vert", "vert").points).toBe(1);
    expect(noter("vert", "blanc").points).toBe(0);
    expect(noter("jaune", "vert").points).toBe(-2);
    expect(noter("vert", "rouge").points).toBe(-3);
    expect(noter("vert", "jaune").points).toBe(-1);
    expect(noter("blanc", "jaune").classe).toBe("erreur");
  });

  const verdict = (couleur: Verdict["couleur"]): Verdict => ({ couleur, confiance: null, reference: 100, ecart: null, reserves: [] });
  const offre = (id: string, produits: [string, Verdict["couleur"]][]) =>
    ({ id, produits: produits.map(([pid, c]) => ({ id: pid, verdict: verdict(c) })) }) as unknown as OffreVerifiee;

  it("note les produits du périmètre fixe, un produit non vérifié compte ⚪", () => {
    const score = calculerScore(
      [{ id: "1", titre: "Gants", attendu: "rouge", produits: { a: { attendu: "jaune" }, d: { attendu: "vert" } } }],
      { "1": [{ id: "a", nom: "A" }, { id: "b", nom: "B" }, { id: "c", nom: "C" }, { id: "d", nom: "D" }] },
      { "1": offre("1", [["a", "jaune"], ["b", "rouge"], ["d", "vert"]]) },
      2,
    );
    // Périmètre : a et b (2 premiers), plus d (nommé). c n'est pas noté.
    expect(score.lignes.map((l) => [l.produit, l.attendu, l.obtenu])).toEqual([
      ["a", "jaune", "jaune"],
      ["b", "rouge", "rouge"],
      ["d", "vert", "vert"],
    ]);
    expect(score.score).toBe(100);
    expect(score.couleursTrouvees).toBe(3);
  });

  it("une offre sans résultat compte ⚪ partout", () => {
    const score = calculerScore([{ id: "1", titre: "X", attendu: "vert", produits: {} }], { "1": [{ id: "a", nom: "A" }] }, {}, 3);
    expect(score.lignes[0]).toMatchObject({ obtenu: "blanc", points: 0, classe: "manque" });
    expect(score.score).toBe(0);
  });

  it("une expérience vérifiée par variante compte pour son produit", () => {
    const score = calculerScore([{ id: "1", titre: "Hôtel", attendu: "jaune", produits: {} }], { "1": [{ id: "a", nom: "A" }] }, { "1": offre("1", [["a-v1", "jaune"]]) }, 3);
    expect(score.lignes[0]).toMatchObject({ produit: "a", obtenu: "jaune", classe: "juste" });
  });

  it("un recul se juge sur le score, puis sur les couleurs trouvées", () => {
    expect(estEnRecul({ score: 50, couleursTrouvees: 9 }, { score: 51, couleursTrouvees: 2 })).toBe(true);
    expect(estEnRecul({ score: 51, couleursTrouvees: 3 }, { score: 51, couleursTrouvees: 2 })).toBe(false);
    expect(estEnRecul({ score: 51, couleursTrouvees: 1 }, { score: 51, couleursTrouvees: 2 })).toBe(true);
  });
});

describe("clé d'API dans l'adresse (SerpApi, D-013)", () => {
  it("n'entre pas dans la clé de la cassette", () => {
    const a = "https://serpapi.com/search.json?engine=google_hotels&q=Six+Senses&api_key=secret1";
    const b = "https://serpapi.com/search.json?engine=google_hotels&q=Six+Senses&api_key=rejeu";
    expect(cleAppel(a, "")).toBe(cleAppel(b, ""));
    expect(sansCle(a)).not.toContain("secret1");
    expect(sansCle("https://google.serper.dev/shopping")).toBe("https://google.serper.dev/shopping");
  });
});
