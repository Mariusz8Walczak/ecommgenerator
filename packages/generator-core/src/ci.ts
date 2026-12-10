import { mockCatalogFor } from "@ecomm/storefront-kit/mock";
import { urlsFor } from "@ecomm/template-atelier/paths";
import type { ShopContext } from "./context.js";
import { hashHeader, primaryMarket } from "./storefront.js";
import { adapterFor, LOCK_FILE } from "./version.js";

/**
 * Showcase readiness of every shop repo (PRD-012 FR-012-01/11, NFR-012-01/02): GitHub Actions CI, Lighthouse CI
 * config, gitleaks config and pre-commit hook. Pure: bytes derive from the manifest, the preset's mock catalogue
 * and the pinned tool versions below.
 */

/** Pinned versions, checked against the official release pages on 2026-12-09 (bump = generator MINOR). */
export const CI_PINS = {
  checkout: "actions/checkout@v7.0.1",
  setupNode: "actions/setup-node@v7.2.0",
  pnpm: "pnpm/action-setup@v6.1.1",
  uploadArtifact: "actions/upload-artifact@v7.0.2",
  gitleaksAction: "gitleaks/gitleaks-action@v3.0.0",
  gitleaks: "8.30.1",
  lhci: "0.16.1",
} as const;

/** Default port of storefront/server.mjs (PORT unset) - the server `pnpm start` runs in CI. */
export const LIGHTHOUSE_ORIGIN = "http://localhost:3000";

/**
 * Adapters whose storefront runs without a backend (mock catalogue when no tokens are set, FR-012-02).
 * Only these shops get e2e, a11y and Lighthouse jobs that run in CI without secrets.
 */
export function runsInMockMode(ctx: ShopContext): boolean {
  return adapterFor(ctx.platform.id).id !== "woocommerce";
}

/** Home, listing and product page of the preset's mock catalogue in the shop language (NFR-012-01). */
export function lighthousePages(ctx: ShopContext): { home: string; listing: string; product: string } {
  const { locale } = primaryMarket(ctx.manifest);
  const catalog = mockCatalogFor(ctx.preset.mockCatalog as Parameters<typeof mockCatalogFor>[0], locale);
  const product = catalog.products[0];
  if (!product) throw new Error(`Mock catalogue ${ctx.preset.mockCatalog} has no products`);
  const category = catalog.categories.find((c) => c.id === product.categoryIds[0]) ?? catalog.categories[0];
  if (!category) throw new Error(`Mock catalogue ${ctx.preset.mockCatalog} has no categories`);
  const urls = urlsFor(locale);
  return { home: urls.home, listing: urls.category(category.slug), product: urls.product(product.slug) };
}

export function lighthouseRc(ctx: ShopContext): Record<string, unknown> {
  const p = lighthousePages(ctx);
  return {
    ci: {
      collect: {
        startServerCommand: "pnpm start",
        startServerReadyPattern: "localhost",
        startServerReadyTimeout: 60000,
        url: [p.home, p.listing, p.product].map((u) => `${LIGHTHOUSE_ORIGIN}${u}`),
        numberOfRuns: 3,
        // Lighthouse defaults to mobile emulation (Moto G Power, slow 4G); stated explicitly for reviewers.
        settings: { formFactor: "mobile", screenEmulation: { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false } },
      },
      assert: {
        assertMatrix: [
          {
            matchingUrlPattern: ".*",
            assertions: {
              "categories:performance": ["error", { minScore: 0.95, aggregationMethod: "median-run" }],
              "categories:accessibility": ["error", { minScore: 1 }],
              "categories:best-practices": ["error", { minScore: 1 }],
              "categories:seo": ["error", { minScore: 1 }],
            },
          },
          {
            // NFR-012-02 on the product page; lab runs have no INP, Total Blocking Time is its lab proxy.
            matchingUrlPattern: `${p.product.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
            assertions: {
              "largest-contentful-paint": ["error", { maxNumericValue: 2000, aggregationMethod: "median-run" }],
              "cumulative-layout-shift": ["error", { maxNumericValue: 0.05, aggregationMethod: "median-run" }],
              "total-blocking-time": ["error", { maxNumericValue: 200, aggregationMethod: "median-run" }],
            },
          },
        ],
      },
      upload: { target: "temporary-public-storage" },
    },
  };
}

const setup = (indent: string) =>
  [
    `- uses: ${CI_PINS.checkout}`,
    `- uses: ${CI_PINS.pnpm}`,
    `  with:`,
    `    cache: true`,
    `- uses: ${CI_PINS.setupNode}`,
    `  with:`,
    `    node-version-file: .nvmrc`,
    `    package-manager-cache: false`,
    `- name: Install (frozen lockfile)`,
    `  run: pnpm install --frozen-lockfile`,
  ]
    .map((l) => `${indent}${l}`)
    .join("\n");

/** .github/workflows/ci.yml (FR-012-01, FR-012-11, NFR-012-01). Mock mode: no store tokens in CI. */
export function ciWorkflow(ctx: ShopContext): string {
  const s = "      ";
  const mock = runsInMockMode(ctx);
  const jobs: string[] = [
    `  verify:
    name: verify (generated files match ${LOCK_FILE})
    runs-on: ubuntu-latest
    steps:
      - uses: ${CI_PINS.checkout}
      - uses: ${CI_PINS.setupNode}
        with:
          node-version-file: .nvmrc
      - name: Generated files are unchanged (offline, no factory needed)
        run: node scripts/verify-lock.mjs`,
    `  factory-verify:
    # Full \`ecomm verify\`: regenerates the shop from ${"ecomm.manifest.yaml"} with the factory version from ${LOCK_FILE}.
    # Runs when the repository variable ECOMM_FACTORY_REPO (owner/repo of the factory) is set; the factory must have
    # a tag v<generatorVersion>. A private factory needs the secret ECOMM_FACTORY_TOKEN (read-only contents).
    name: ecomm verify (regenerate, diff = 0)
    if: \${{ vars.ECOMM_FACTORY_REPO != '' }}
    runs-on: ubuntu-latest
    steps:
      - uses: ${CI_PINS.checkout}
        with:
          path: shop
      - name: Factory version from ${LOCK_FILE}
        id: lock
        run: echo "ref=v$(node -p "require('./shop/${LOCK_FILE}').generatorVersion")" >> "$GITHUB_OUTPUT"
      - uses: ${CI_PINS.checkout}
        with:
          repository: \${{ vars.ECOMM_FACTORY_REPO }}
          ref: \${{ steps.lock.outputs.ref }}
          token: \${{ secrets.ECOMM_FACTORY_TOKEN || github.token }}
          path: factory
      - uses: ${CI_PINS.pnpm}
        with:
          package_json_file: factory/package.json
      - uses: ${CI_PINS.setupNode}
        with:
          node-version-file: shop/.nvmrc
          package-manager-cache: false
      - name: Install factory
        working-directory: factory
        run: pnpm install --frozen-lockfile
      - name: ecomm verify
        working-directory: factory
        run: pnpm ecomm verify "$GITHUB_WORKSPACE/shop"`,
    `  check:
    name: typecheck, unit, build
    runs-on: ubuntu-latest
    steps:
${setup(s)}
      - name: Typecheck
        run: pnpm typecheck
      - name: Unit tests
        run: pnpm -r --if-present run test
      - name: Build
        run: pnpm build`,
  ];
  if (mock) {
    for (const [id, name, script, report] of [
      ["e2e", "e2e (Playwright, mock mode)", "test:e2e", "playwright-report"],
      ["a11y", "accessibility (axe, mock mode)", "test:a11y", "playwright-report"],
    ] as const) {
      jobs.push(`  ${id}:
    name: ${name}
    needs: check
    runs-on: ubuntu-latest
    steps:
${setup(s)}
      - name: Playwright browser
        run: pnpm --filter storefront exec playwright install --with-deps chromium
      - name: Build
        run: pnpm build
      - name: ${script}
        run: pnpm --filter storefront ${script}
      - uses: ${CI_PINS.uploadArtifact}
        if: \${{ failure() }}
        with:
          name: ${id}-report
          path: storefront/${report}
          if-no-files-found: ignore`);
    }
    jobs.push(`  lighthouse:
    name: Lighthouse CI (mobile, mock mode)
    needs: check
    runs-on: ubuntu-latest
    steps:
${setup(s)}
      - name: Build
        run: pnpm build
      - name: Lighthouse CI (lighthouserc.json)
        run: pnpm dlx @lhci/cli@${CI_PINS.lhci} autorun
        env:
          LHCI_GITHUB_APP_TOKEN: \${{ secrets.LHCI_GITHUB_APP_TOKEN }}`);
  }
  jobs.push(`  gitleaks:
    name: gitleaks (secrets in git history)
    runs-on: ubuntu-latest
    steps:
      - uses: ${CI_PINS.checkout}
        with:
          fetch-depth: 0
      - uses: ${CI_PINS.gitleaksAction}
        env:
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}
          # Required only for repositories owned by an organization (free key from gitleaks.io).
          GITLEAKS_LICENSE: \${{ secrets.GITLEAKS_LICENSE }}
          GITLEAKS_CONFIG: .gitleaks.toml
          GITLEAKS_VERSION: "${CI_PINS.gitleaks}"
          GITLEAKS_ENABLE_COMMENTS: "false"`);
  return `${hashHeader()}
# CI of shop-${ctx.manifest.project.slug} (PRD-012): verify, typecheck, unit, build${mock ? ", e2e, a11y, Lighthouse" : ""}, gitleaks.
# ${mock ? "Runs in mock mode: no store tokens are set, the storefront uses the preset's mock catalogue." : `e2e, a11y and Lighthouse need the ${ctx.platform.name} backend and run outside this workflow.`}
name: CI

on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: ci-\${{ github.ref }}
  cancel-in-progress: true

jobs:
${jobs.join("\n\n")}
`;
}

/** .gitleaks.toml: default rules; generated hash lists are not secrets. */
export function gitleaksToml(): string {
  return `${hashHeader()}
# gitleaks ${CI_PINS.gitleaks}: default rule set + allowlist for generated hash files (FR-012-11).
title = "shop gitleaks config"

[extend]
useDefault = true

[[allowlists]]
description = "Generated content hashes and package integrity checksums"
paths = [
  '''(^|/)${LOCK_FILE.replace(".", "\\.")}$''',
  '''(^|/)pnpm-lock\\.yaml$''',
]

[[allowlists]]
description = "Shopify metafield key names (key: \\"lowest_price_30d\\"), not credentials"
targetRules = ["generic-api-key"]
regexTarget = "match"
regexes = [
  '''^key:\\s*"[a-z][a-z0-9]*(?:_[a-z0-9]+)+"$''',
]
`;
}

/** .pre-commit-config.yaml: gitleaks on staged changes (FR-012-11). */
export function preCommitConfig(): string {
  return `${hashHeader()}
# Secret scan before every commit: pip install pre-commit && pre-commit install (gitleaks reads .gitleaks.toml).
repos:
  - repo: https://github.com/gitleaks/gitleaks
    rev: v${CI_PINS.gitleaks}
    hooks:
      - id: gitleaks
`;
}
