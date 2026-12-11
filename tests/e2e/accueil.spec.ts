import { expect, test } from "@playwright/test";

test("l'accueil s'affiche au téléphone, sans débordement", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Dealomètre" })).toBeVisible();
  const deborde = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(deborde).toBe(false);
});

test("le site est fermé aux moteurs de recherche", async ({ request }) => {
  const reponse = await request.get("/robots.txt");
  expect(await reponse.text()).toContain("Disallow: /");
});
