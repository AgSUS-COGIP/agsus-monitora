import { defineConfig, devices } from "@playwright/test";

/*
  O teste de fumaça do site publicado (tests/publicado/): contra SITE_URL, sem servidor local
  nem build. O de sempre (playwright.config.js) ignora esta pasta.
*/
export default defineConfig({
  testDir: "./tests/publicado",
  testMatch: "**/*.spec.js",
  timeout: 240_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"]] : "list",
  use: { trace: "off", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
