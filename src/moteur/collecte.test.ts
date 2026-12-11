import { describe, expect, it, vi } from "vitest";
import offres from "./__fixtures__/qoqa-offres.json";
import gants from "./__fixtures__/qoqa-offre-101179.json";
import { contenuOffre, offresEnCours } from "./qoqa";
import { ErreurAcces, lireJson } from "./http";

const sansPause = () => Promise.resolve();

function reponse(corps: unknown, status = 200, entetes: Record<string, string> = {}) {
  return new Response(JSON.stringify(corps), { status, headers: entetes });
}

describe("collecte des offres QoQa (E1)", () => {
  it("liste les offres en cours en français", async () => {
    const f = vi.fn().mockResolvedValue(reponse(offres));
    const liste = await offresEnCours({ fetch: f, dormir: sansPause });
    expect(liste).toHaveLength(offres.count);
    expect(f.mock.calls[0][0]).toBe("https://api.qoqa.ch/v2/agents/offers?locale=fr");
  });

  it("lit le contenu d'une offre avec ses produits et variantes", async () => {
    const f = vi.fn().mockResolvedValue(reponse(gants));
    const offre = await contenuOffre("101179", { fetch: f, dormir: sansPause });
    expect(offre.products.length).toBeGreaterThan(0);
    expect(offre.products[0].variants[0].price).toBe(59.9);
  });

  it("attend une seconde entre deux lectures d'offre (lecture polie)", async () => {
    const dormir = vi.fn().mockResolvedValue(undefined);
    await contenuOffre("101179", { fetch: vi.fn().mockResolvedValue(reponse(gants)), dormir });
    expect(dormir).toHaveBeenCalledWith(1000);
  });

  it("refuse un identifiant qui n'est pas un nombre", async () => {
    await expect(contenuOffre("../admin", { fetch: vi.fn(), dormir: sansPause })).rejects.toThrow();
  });

  it("respecte Retry-After après un 429, puis reprend", async () => {
    const f = vi.fn().mockResolvedValueOnce(reponse({}, 429, { "Retry-After": "7" })).mockResolvedValueOnce(reponse({ ok: 1 }));
    const dormir = vi.fn().mockResolvedValue(undefined);
    expect(await lireJson("https://x.test", { fetch: f, dormir })).toEqual({ ok: 1 });
    expect(dormir).toHaveBeenCalledWith(7000);
  });

  it("abandonne après deux 429", async () => {
    const f = vi.fn().mockResolvedValue(reponse({}, 429, { "Retry-After": "1" }));
    await expect(lireJson("https://x.test", { fetch: f, dormir: sansPause })).rejects.toThrow();
  });

  it("distingue une clé refusée (401, 403)", async () => {
    const f = vi.fn().mockResolvedValue(reponse({}, 403));
    await expect(lireJson("https://x.test", { fetch: f, dormir: sansPause })).rejects.toThrow(ErreurAcces);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("reprend une fois après une erreur 5xx", async () => {
    const f = vi.fn().mockResolvedValueOnce(reponse({}, 504)).mockResolvedValueOnce(reponse({ ok: 1 }));
    expect(await lireJson("https://x.test", { fetch: f, dormir: sansPause })).toEqual({ ok: 1 });
  });

  it("signale une erreur HTTP qui persiste", async () => {
    const f = vi.fn().mockResolvedValue(reponse({}, 500));
    await expect(lireJson("https://x.test", { fetch: f, dormir: sansPause })).rejects.toThrow(/500/);
    expect(f).toHaveBeenCalledTimes(2);
  });
});
