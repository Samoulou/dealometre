import { describe, expect, it, vi } from "vitest";
import { decoderEntites, lecteurPoli, liensHtml, permis, reglesRobots, texteHtml } from "./lecteur";

function reponse(corps: string, statut = 200, type = "text/html"): Response {
  return new Response(corps, { status: statut, headers: { "content-type": type } });
}

describe("texte d'une page", () => {
  it("garde le texte lisible, sans scripts ni styles, une ligne par bloc", () => {
    const html = "<html><head><style>p{}</style><script>var x=1</script></head><body><h2>Menu d&#39;Antan</h2><p>140&nbsp;CHF</p><!-- note --></body></html>";
    expect(texteHtml(html)).toBe("Menu d'Antan\n140 CHF");
  });

  it("décode les entités courantes", () => {
    expect(decoderEntites("caf&eacute; &amp; th&#xe9; &rsquo;")).toBe("café & thé ’");
  });

  it("rend les liens en adresses absolues, sans ancre ni doublon", () => {
    const html = '<a href="/la-carte/">La <b>carte</b></a><a href="/la-carte/#haut">x</a><a href="mailto:a@b.ch">m</a><a href="https://autre.ch/p">p</a>';
    expect(liensHtml(html, "https://resto.ch/accueil")).toEqual([
      { url: "https://resto.ch/la-carte/", texte: "La carte" },
      { url: "https://autre.ch/p", texte: "p" },
    ]);
  });
});

describe("robots.txt", () => {
  const robots = "User-agent: *\nDisallow: /admin\nDisallow: /bons-cadeaux/commande/\nAllow: /admin/public\n\nUser-agent: GPTBot\nDisallow: /";

  it("applique le groupe « * » quand Dealomètre n'est pas nommé", () => {
    const r = reglesRobots(robots);
    expect(permis(r, "/le-restaurant/la-carte/")).toBe(true);
    expect(permis(r, "/admin/x")).toBe(false);
    expect(permis(r, "/admin/public")).toBe(true);
  });

  it("un groupe « User-agent: » vide ne vise pas Dealomètre", () => {
    expect(permis(reglesRobots("User-agent:\nDisallow: /\n\nUser-agent: *\nAllow: /"), "/carte")).toBe(true);
  });

  it("applique le groupe de Dealomètre s'il existe", () => {
    expect(permis(reglesRobots("User-agent: *\nAllow: /\n\nUser-agent: Dealometre\nDisallow: /"), "/carte")).toBe(false);
  });

  it("comprend * et $", () => {
    const r = reglesRobots("User-agent: *\nDisallow: /*.pdf$");
    expect(permis(r, "/media/carte.pdf")).toBe(false);
    expect(permis(r, "/media/carte.pdf.html")).toBe(true);
  });
});

describe("lecture polie", () => {
  it("lit une page permise, une fois, avec une pause", async () => {
    const fetch = vi.fn(async (url: string) => (url.endsWith("/robots.txt") ? reponse("User-agent: *\nDisallow: /prive") : reponse("<p>Menu 140 CHF</p>")));
    const dormir = vi.fn(async () => {});
    const l = lecteurPoli({ fetch: fetch as never, dormir });
    const page = await l.lire("https://resto.ch/carte");
    expect(page?.texte).toBe("Menu 140 CHF");
    await l.lire("https://resto.ch/carte");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(dormir).toHaveBeenCalledWith(1000);
    expect(l.pagesLues()).toBe(1);
  });

  it("ne lit pas une page interdite par robots.txt", async () => {
    const fetch = vi.fn(async (url: string) => (url.endsWith("/robots.txt") ? reponse("User-agent: *\nDisallow: /") : reponse("<p>x</p>")));
    const l = lecteurPoli({ fetch: fetch as never, dormir: async () => {} });
    expect(await l.lire("https://resto.ch/carte")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("s'abstient si robots.txt répond 403 ; lit tout si robots.txt n'existe pas", async () => {
    const refuse = lecteurPoli({ fetch: (async () => reponse("", 403)) as never, dormir: async () => {} });
    expect(await refuse.lire("https://a.ch/carte")).toBeNull();
    const absent = lecteurPoli({ fetch: (async (url: string) => (url.endsWith("/robots.txt") ? reponse("", 404) : reponse("<p>ok</p>"))) as never, dormir: async () => {} });
    expect((await absent.lire("https://b.ch/carte"))?.texte).toBe("ok");
  });

  it("ne garde pas une page redirigée vers un site dont robots.txt l'interdit", async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url === "https://autre.ch/robots.txt") return reponse("User-agent: *\nDisallow: /");
      if (url.endsWith("/robots.txt")) return reponse("", 404);
      const r = reponse("<p>Menu 140 CHF</p>");
      Object.defineProperty(r, "url", { value: "https://autre.ch/carte" });
      return r;
    });
    const l = lecteurPoli({ fetch: fetch as never, dormir: async () => {} });
    expect(await l.lire("https://resto.ch/carte")).toBeNull();
  });

  it("lit un PDF par le lecteur de PDF, et rend null sur une erreur", async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url.endsWith("/robots.txt")) return reponse("", 404);
      if (url.endsWith(".pdf")) return reponse("%PDF", 200, "application/pdf");
      return reponse("", 500);
    });
    const l = lecteurPoli({ fetch: fetch as never, dormir: async () => {}, pdf: async () => "MENU D'ANTAN\nCent quarante francs" });
    expect((await l.lire("https://resto.ch/carte.pdf"))?.texte).toContain("Cent quarante francs");
    expect(await l.lire("https://resto.ch/panne")).toBeNull();
  });
});
