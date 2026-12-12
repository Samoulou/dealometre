import { expect, test } from "@playwright/test";

// Le site est construit avec le jeu d'exemple tests/donnees-exemple (playwright.config.ts).

test("l'accueil s'affiche au téléphone, sans débordement", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Dealomètre" })).toBeVisible();
  const deborde = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(deborde).toBe(false);
});

test("le site est fermé aux moteurs de recherche", async ({ request, page }) => {
  const reponse = await request.get("/robots.txt");
  expect(await reponse.text()).toContain("Disallow: /");
  await page.goto("/offres/900001");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("les offres en cours sont triées par verdict, sans l'offre terminée", async ({ page }) => {
  await page.goto("/");
  const titres = await page.locator(".offres h2").allTextContents();
  expect(titres).toEqual(["Exemple Casque X5 à réduction de bruit", "Exemple Gants de ski Zero", "Exemple Hôtel Séjour d'une nuit"]);
  await expect(page.getByText("Vraie affaire").first()).toBeVisible();
});

test("la page de preuves montre les prix, les marchands et la confiance", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Exemple Casque X5 à réduction de bruit" }).click();
  await expect(page).toHaveURL(/\/offres\/900001$/);
  await expect(page.getByText("Confiance haute").first()).toBeVisible();
  // Le résumé en deux lignes est en haut ; le détail est replié et s'ouvre d'un geste.
  await expect(page.locator(".pourquoi")).toContainText("25 % moins cher sur QoQa");
  await expect(page.getByRole("cell", { name: "digitec.ch" })).toBeHidden();
  await page.getByText("Le détail : prix relevés, vendeurs, réserves").click();
  await expect(page.getByRole("cell", { name: "digitec.ch" })).toBeVisible();
  await expect(page.getByText(/frais de port/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Voir l'offre sur QoQa" })).toHaveAttribute("href", "https://www.qoqa.ch/fr/offers/900001");
  const deborde = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(deborde).toBe(false);
});

test("la page de preuves d'un repas montre le week-end", async ({ page }) => {
  await page.goto("/offres/900003");
  await expect(page.getByText("Samedi midi et soir ; pas le dimanche")).toBeVisible();
});

test("une offre inconnue répond 404", async ({ request }) => {
  expect((await request.get("/offres/123")).status()).toBe(404);
});
