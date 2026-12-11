import { defineConfig, devices } from "@playwright/test";

// Parcours testés au téléphone d'abord : 390 px de large.
export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:3000", trace: "off" },
  projects: [{ name: "telephone", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 } } }],
  webServer: {
    command: "pnpm build && pnpm start",
    env: { DEALOMETRE_DONNEES: "tests/donnees-exemple" },
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
