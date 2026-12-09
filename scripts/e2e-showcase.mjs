#!/usr/bin/env node
/**
 * Factory only: runs the storefront e2e/a11y suite (starters/storefront, Playwright) against the three US showcase demo
 * shops in mock mode (PRD-012, PRD-015). The preset is fixed at build time, so the shops run one after another, each
 * with its own build and port. Extra arguments go to `playwright test` (e.g. `--grep @axe`).
 *
 *   pnpm storefront:e2e:showcase            # everything
 *   pnpm storefront:e2e:showcase --grep @axe
 */
import { spawnSync } from "node:child_process";

const SHOPS = ["circuit-spec-us", "lumen-editorial-us", "harvest-fresh-us"];
const args = process.argv.slice(2);
const results = [];
SHOPS.forEach((shop, i) => {
  console.log(`\n=== ${shop} ===`);
  const r = spawnSync("pnpm", ["--filter", "@ecomm/storefront-starter", "exec", "playwright", "test", ...args], {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, STOREFRONT_PRESET: shop, E2E_PORT: String(4311 + i) },
  });
  results.push([shop, r.status ?? 1]);
});
console.log("\nSummary:");
for (const [shop, code] of results) console.log(`  ${code === 0 ? "PASS" : "FAIL"}  ${shop}`);
process.exit(results.some(([, c]) => c !== 0) ? 1 : 0);
