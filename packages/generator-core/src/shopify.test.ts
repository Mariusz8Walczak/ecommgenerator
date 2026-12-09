// @vitest-environment node
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { parseYaml } from "@ecomm/manifest";
import { FACTORY_ROOT } from "@ecomm/registry";
import { SHOPIFY_METAFIELDS } from "../../commerce-clients/shopify/src/metafields.js";
import { generateShop } from "./index.js";
import { listFiles } from "./fsutil.js";
import { SHOPIFY_COPIED } from "./adapters/shopify.js";

const raw = (name: string) => parseYaml(readFileSync(join(FACTORY_ROOT, "fixtures/manifests", name), "utf8")) as Record<string, unknown>;

describe("shopify backend adapter (PRD-009 / PRD-012 showcase)", () => {
  const result = generateShop(raw("showcase-electronics.yaml"));
  const files = new Map(result.files.map((f) => [f.path, f]));
  const text = (p: string) => files.get(p)!.content.toString("utf8");
  const json = (p: string) => JSON.parse(text(p));

  it("plans the backend scripts with correct ownership, without test doubles", () => {
    expect(result.ctx.platform.id).toBe("shopify");
    for (const p of ["backend/src/provision.ts", "backend/src/seed-demo.ts", "backend/src/import-products.ts", "backend/src/price-history.ts", "backend/config/store.json", "backend/README.md"]) {
      expect(files.get(p)?.owner, p).toBe("generated");
    }
    for (const p of ["backend/config/shipping.json", "backend/config/product-mapping.json"]) expect(files.get(p)?.owner, p).toBe("user");
    expect([...files.keys()].filter((p) => p.startsWith("backend/test/") || p.includes("fake-admin"))).toEqual([]);
  });

  it("copies every starter source file (nothing forgotten in SHOPIFY_COPIED)", () => {
    const starter = listFiles(join(FACTORY_ROOT, "starters/shopify"), (r) => r === "test").filter((r) => !r.startsWith("config/") && r !== "tsconfig.json" && r !== "README.md");
    expect([...SHOPIFY_COPIED].sort()).toEqual(starter.sort());
  });

  it("store.json: US primary market in USD, EUR market for DE, net prices, English pages", () => {
    const store = json("backend/config/store.json");
    expect(store).toMatchObject({ storeName: "Voltaic Supply", currency: "USD", baseCountry: "US", sellingCountries: ["DE", "US"], pricesIncludeTax: false, locale: "en-US", weightUnit: "POUNDS", demo: "electronics" });
    expect(store.markets).toEqual([
      { handle: "us", name: "United States", countries: ["US"], currency: "USD" },
      { handle: "de", name: "Germany", countries: ["DE"], currency: "EUR" },
    ]);
    expect(store.pages.map((p: { handle: string }) => p.handle)).toEqual(["terms-of-service", "privacy-policy", "returns"]);
    expect(store.discounts).toEqual([{ code: "WELCOME10", title: "Welcome: 10% off the first order", percentage: 10 }]);
  });

  it("shipping seed: one zone per market in its currency; pickup only with shipping.pickup", () => {
    const zones = json("backend/config/shipping.json").shippingZones;
    expect(zones.map((z: { countries: string[]; currency: string }) => [z.countries, z.currency])).toEqual([[["US"], "USD"], [["DE"], "EUR"]]);
    expect(JSON.stringify(zones)).not.toContain("local_pickup");
    const grocery = generateShop(raw("showcase-grocery.yaml"));
    const g = JSON.parse(grocery.files.find((f) => f.path === "backend/config/shipping.json")!.content.toString("utf8"));
    expect(g.shippingZones[0].methods.map((m: { type: string }) => m.type)).toEqual(["flat_rate", "local_pickup"]);
    const gs = JSON.parse(grocery.files.find((f) => f.path === "backend/config/store.json")!.content.toString("utf8"));
    expect(gs.demo).toBe("grocery");
  });

  it("storefront uses the Shopify client with mock fallback; vendors only that client", () => {
    expect(json("storefront/package.json").dependencies).toHaveProperty("@ecomm/commerce-client-shopify", "workspace:*");
    expect(json("storefront/package.json").dependencies).not.toHaveProperty("@ecomm/commerce-client-woocommerce");
    const server = text("storefront/app/lib/commerce.server.ts");
    expect(server).toContain("ShopifyCommerceClient");
    expect(server).toContain("createMockClient(shopConfig.mockCatalog");
    const paths = [...files.keys()];
    expect(paths).toContain("packages/commerce-clients/shopify/src/index.ts");
    expect(paths.filter((p) => p.startsWith("packages/commerce-clients/woocommerce/"))).toEqual([]);
    expect(paths.filter((p) => /\.test\.|node_modules/.test(p))).toEqual([]);
  });

  it("shop lockfile covers the shopify workspace importers", () => {
    const lock = YAML.parse(text("pnpm-lock.yaml")) as { importers: Record<string, Record<string, Record<string, { specifier: string }>>> };
    const importers: Record<string, string> = { ".": "package.json", storefront: "storefront/package.json", "packages/template-atelier": "packages/template-atelier/package.json", "packages/storefront-kit": "packages/storefront-kit/package.json", "packages/commerce-clients/shopify": "packages/commerce-clients/shopify/package.json" };
    expect(Object.keys(lock.importers).sort()).toEqual(Object.keys(importers).sort());
    for (const [imp, pkgPath] of Object.entries(importers)) {
      const pkg = JSON.parse(text(pkgPath)) as Record<string, Record<string, string> | undefined>;
      for (const kind of ["dependencies", "devDependencies"] as const) {
        const want: Record<string, string> = { ...(pkg[kind] ?? {}) };
        if (kind === "dependencies") Object.assign(want, pkg["peerDependencies"] ?? {});
        const got = Object.fromEntries(Object.entries(lock.importers[imp]?.[kind] ?? {}).map(([k, v]) => [k, v.specifier]));
        expect(got, `${imp} ${kind} (refresh starters/shop-workspace/shopify/pnpm-lock.yaml)`).toEqual(want);
      }
    }
  });

  it(".env.example lists Shopify variable names only (no values except the token type)", () => {
    const env = text(".env.example");
    for (const n of ["SHOPIFY_STORE_DOMAIN=", "SHOPIFY_STOREFRONT_TOKEN=", "SHOPIFY_ADMIN_ACCESS_TOKEN=", "SHOPIFY_CLIENT_ID=", "SHOPIFY_CLIENT_SECRET=", "SHOPIFY_STOREFRONT_TOKEN_TYPE=public"]) expect(env).toContain(n);
    expect(env).not.toContain("SHOPIFY_STOREFRONT_ACCESS_TOKEN");
  });

  it("README lists scopes and the manual Shopify Payments / Tax steps", () => {
    const readme = text("backend/README.md");
    expect(readme).toContain("write_products");
    expect(readme).toContain("unauthenticated_write_checkouts");
    expect(readme).toContain("Settings → Payments");
    expect(readme).toContain("Settings → Taxes and duties");
  });

  it("starter metafield definitions mirror SHOPIFY_METAFIELDS of the client package", async () => {
    // The starter is a standalone Node package (.ts imports); loaded at runtime, outside this tsconfig.
    const starter = pathToFileURL(join(FACTORY_ROOT, "starters/shopify/src/lib/metafields.ts")).href;
    const { METAFIELD_DEFINITIONS } = (await import(starter)) as { METAFIELD_DEFINITIONS: { ownerType: string; key: string; type: string; storefront: string }[] };
    const fromClient = Object.values(SHOPIFY_METAFIELDS)
      .filter((d) => d.custom)
      .map((d) => `${d.ownerType}|${d.namespace}.${d.key}|${d.type}`)
      .sort();
    // Compliance definitions (PRD-014) live in the starter's compliance module until provision spreads them into METAFIELD_DEFINITIONS.
    const { COMPLIANCE_METAFIELD_DEFINITIONS } = (await import(pathToFileURL(join(FACTORY_ROOT, "starters/shopify/src/lib/compliance.ts")).href)) as { COMPLIANCE_METAFIELD_DEFINITIONS: { ownerType: string; key: string; type: string; storefront: string }[] };
    const all = [...METAFIELD_DEFINITIONS, ...COMPLIANCE_METAFIELD_DEFINITIONS.filter((c) => !METAFIELD_DEFINITIONS.some((d) => d.key === c.key))];
    const fromStarter = all.filter((d) => d.key !== "price_history").map((d) => `${d.ownerType}|ecomm.${d.key}|${d.type}`).sort();
    expect(fromStarter).toEqual(fromClient);
    expect(METAFIELD_DEFINITIONS.filter((d) => d.storefront !== "PUBLIC_READ").map((d) => d.key)).toEqual(["price_history"]);
  });
});
