import { defineConfig, devices } from "@playwright/test";

/**
 * Storefront e2e + accessibility gate (PRD-015, ADR-012): axe-core on every page type, keyboard journey, dialogs, reflow.
 *
 * Runs against the production build in mock mode: `pnpm build && pnpm start` (no platform credentials needed).
 * Factory starter: the demo shop is chosen at build time with STOREFRONT_PRESET (e.g. circuit-spec-us); a generated shop
 * has one fixed shop.config.ts and ignores it. Outputs go under node_modules/.e2e so they never end up in the generator's
 * copy of the starter.
 */
const port = Number(process.env.E2E_PORT ?? 4310);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  outputDir: "node_modules/.e2e/results",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["list"], ["html", { outputFolder: "node_modules/.e2e/report", open: "never" }]] : "list",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "pnpm build && pnpm start",
        url: baseURL,
        env: { PORT: String(port), STOREFRONT_PRESET: process.env.STOREFRONT_PRESET ?? "" },
        reuseExistingServer: !process.env.CI,
        timeout: 240_000,
        stdout: "ignore",
        stderr: "pipe",
      },
});
