// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { AdminClient } from "../src/lib/admin.ts";
import type { ShippingConfig, StoreConfig } from "../src/lib/config.ts";
import { ALL_OPERATIONS, operationName } from "../src/lib/ops.ts";
import { importProducts } from "../src/import-products.ts";
import { runPriceHistory } from "../src/price-history.ts";
import { provision } from "../src/provision.ts";
import { seedDemo } from "../src/seed-demo.ts";
import { FakeShopifyAdmin, type FakeOptions } from "./fake-admin.ts";

const STARTER = join(import.meta.dirname, "..");
const store = JSON.parse(readFileSync(join(STARTER, "config/store.json"), "utf8")) as StoreConfig;
const shipping = JSON.parse(readFileSync(join(STARTER, "config/shipping.json"), "utf8")) as ShippingConfig;
const mapping = JSON.parse(readFileSync(join(STARTER, "importer/product-mapping.example.json"), "utf8"));
const sampleCsv = readFileSync(join(STARTER, "importer/sample-products.csv"), "utf8");
const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 1, 3, 0, 0);

const tmp = mkdtempSync(join(tmpdir(), "ecomm-shopify-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function setup(opts: FakeOptions = {}, client: Partial<ConstructorParameters<typeof AdminClient>[0]> = {}) {
  const fake = new FakeShopifyAdmin(opts);
  const sleeps: number[] = [];
  const admin = new AdminClient({
    storeDomain: "fake-store",
    accessToken: "shpat_fake",
    fetch: fake.fetch,
    sleep: async (ms) => void sleeps.push(ms),
    ...client,
  });
  return { fake, admin, sleeps };
}

const allUnchanged = (t: { created: number; updated: number; unchanged: number }) => t.created === 0 && t.updated === 0 && t.unchanged > 0;

const euStore: StoreConfig = {
  ...store,
  storeName: "Voltaic Supply",
  sellingCountries: ["DE", "US"],
  markets: [...store.markets, { handle: "eu", name: "European Union", countries: ["DE"], currency: "EUR" }],
};
const euShipping: ShippingConfig = {
  shippingZones: [...shipping.shippingZones, { name: "European Union", countries: ["DE"], currency: "EUR", methods: [{ type: "flat_rate", title: "Standard EU", cost: "9.99" }] }],
};

describe("provision (idempotent)", () => {
  it("run 1 creates everything, run 2 changes nothing (delivery profile shipping)", async () => {
    const { fake, admin } = setup();
    const tokenFile = join(tmp, "token-1");
    const r1 = await provision(admin, { store, shipping, tokenFile, now: () => new Date(T0) });
    expect(r1.counts.get("metafield definitions").created).toBe(14); // + PRD-013 also_bought, pairs_with, compatibility; PRD-014 compliance
    expect(r1.counts.get("markets").created).toBe(0); // US = the store's home market, matched by country
    expect(r1.counts.get("shipping rates").created).toBe(2); // Standard + free over 75
    expect(r1.counts.get("local pickup").created).toBe(1);
    expect(r1.counts.get("pages").created).toBe(2);
    expect(r1.counts.get("discounts").created).toBe(1);
    expect(r1.counts.get("storefront token").created).toBe(1);
    expect(readFileSync(tokenFile, "utf8").trim()).toBe(r1.storefrontToken);
    expect(r1.manual.filter((m) => /Waluta|Ceny|Jednostka/.test(m))).toEqual([]);

    const before = fake.calls.length;
    const r2 = await provision(admin, { store, shipping, tokenFile, now: () => new Date(T0 + DAY) });
    expect(allUnchanged(r2.counts.total())).toBe(true);
    expect(r2.storefrontToken).toBe(r1.storefrontToken);
    expect(fake.calls.slice(before).filter((c) => c.query.trimStart().startsWith("mutation")).map((c) => c.op)).toEqual([]);

    expect(fake.definitions.find((d) => d.key === "lowest_price_30d")).toMatchObject({ ownerType: "PRODUCTVARIANT", type: "json", storefront: "PUBLIC_READ" });
    expect(fake.definitions.filter((d) => d.storefront !== "PUBLIC_READ").map((d) => d.key)).toEqual(["price_history"]);
    const zone = fake.profile.zones[0]!;
    expect(zone.countries).toEqual(["US"]);
    expect(zone.methods.map((m) => [m.name, m.price.amount, m.price.currencyCode])).toEqual([["Standard", "7.99", "USD"], ["Darmowa dostawa", "0.00", "USD"]]);
    expect(zone.methods[1]!.conditions[0]).toMatchObject({ operator: "GREATER_THAN_OR_EQUAL_TO", amount: "75.00" });
    expect(fake.discounts[0]!.input).toMatchObject({ code: "WELCOME10", customerGets: { value: { percentage: 0.1 }, items: { all: true } }, context: { all: "ALL" } });
  });

  it("US + EU (electronics): EUR market created, shipping per market (market-driven), rate updates", async () => {
    const { fake, admin } = setup({ marketDrivenShipping: true });
    const r1 = await provision(admin, { store: euStore, shipping: euShipping, tokenFile: null });
    expect(r1.counts.get("markets").created).toBe(1);
    const eu = fake.markets.find((m) => m.handle === "eu")!;
    expect(eu).toMatchObject({ currency: "EUR", countries: ["DE"], status: "ACTIVE" });
    expect(fake.markets.find((m) => m.handle === "international")!.countries).not.toContain("DE");
    expect(eu.shipping?.options[0]).toMatchObject({ name: "Standard EU", currency: "EUR" });
    const us = fake.markets.find((m) => m.countries.includes("US"))!;
    expect(us.shipping?.options.map((o) => [o.name, o.groups[0]!.price.amount, o.free?.amount])).toEqual([["Standard", "7.99", "75.00"]]);

    const r2 = await provision(admin, { store: euStore, shipping: euShipping, tokenFile: null });
    expect(allUnchanged(r2.counts.total())).toBe(true);

    const changed: ShippingConfig = JSON.parse(JSON.stringify(euShipping));
    changed.shippingZones[0]!.methods[0]!.cost = "8.49";
    const r3 = await provision(admin, { store: euStore, shipping: changed, tokenFile: null });
    expect(r3.counts.get("shipping rates")).toEqual({ created: 0, updated: 1, unchanged: 1 });
    expect(us.shipping?.options[0]!.groups[0]!.price.amount).toBe("8.49");
  });

  it("profile shipping cannot hold EUR rates on a USD store: reported as a manual step", async () => {
    const { admin } = setup();
    const r = await provision(admin, { store: euStore, shipping: euShipping, tokenFile: null });
    expect(r.manual.some((m) => m.includes("Strefa „European Union”: stawki w EUR"))).toBe(true);
  });

  it("reports what only the admin can change (store currency, tax-inclusive prices)", async () => {
    const { admin } = setup({ currency: "EUR", taxesIncluded: true });
    const r = await provision(admin, { store, shipping, tokenFile: null });
    expect(r.manual.some((m) => m.includes("Waluta sklepu to EUR"))).toBe(true);
    expect(r.manual.some((m) => m.includes("Wszystkie ceny zawierają podatek"))).toBe(true);
  });
});

describe("provision on a real-world app install (live store findings 2026-12-09)", () => {
  it("no read_locations and no own publication: location from the default profile, publish to Online Store, pickup reported", async () => {
    const { fake, admin } = setup({ deniedScopes: ["read_locations"], appPublication: false });
    const r1 = await provision(admin, { store, shipping, tokenFile: null });
    expect(r1.counts.get("local pickup").created).toBe(0);
    expect(r1.manual.some((m) => m.includes("read_locations"))).toBe(true);
    expect(r1.manual.some((m) => m.includes("Online Store"))).toBe(true);
    const c = await seedDemo(admin, { currency: "USD", set: "electronics", now: () => T0 });
    expect(c.get("products").created).toBe(3);
    for (const p of fake.products) expect(fake.published.has(`${p.id}|${fake.onlineStoreId}`), p.handle).toBe(true);
    expect(fake.product("pulse-65w-usb-c-charger")!.variants[0]!.quantity).toBe(25);
    const before = fake.calls.length;
    await provision(admin, { store, shipping, tokenFile: null });
    await seedDemo(admin, { currency: "USD", set: "electronics", now: () => T0 });
    expect(fake.calls.slice(before).filter((x) => x.query.trimStart().startsWith("mutation"))).toEqual([]);
  });
});

describe("Admin client", () => {
  it("retries THROTTLED responses after the bucket refill time", async () => {
    const { admin, sleeps, fake } = setup({ throttleFirst: 2 });
    await provision(admin, { store, shipping, tokenFile: null });
    expect(sleeps.length).toBeGreaterThanOrEqual(2);
    expect(sleeps[0]).toBe(250); // (10 requested - 0 available) / 100 per s = 0.1 s, floored at 250 ms
    expect(fake.calls[0]!.op).toBe("EcommShop");
  });

  it("gets a token with the client credentials grant when no admin token is set", async () => {
    const { admin, fake } = setup({}, { accessToken: undefined, clientId: "fake-client", clientSecret: "fake-secret" });
    await provision(admin, { store, shipping, tokenFile: null });
    expect(fake.calls.length).toBeGreaterThan(5);
  });

  it("fails clearly on a wrong token", async () => {
    const { admin } = setup({}, { accessToken: "wrong" });
    await expect(provision(admin, { store, shipping, tokenFile: null })).rejects.toThrow(/HTTP 401/);
  });

  it("endpoint is pinned to the verified API version", () => {
    expect(new AdminClient({ storeDomain: "https://my-store.myshopify.com/", accessToken: "x" }).endpoint).toBe("https://my-store.myshopify.com/admin/api/2026-10/graphql.json");
  });

  it("the fake implements every operation the scripts send", () => {
    const fake = new FakeShopifyAdmin();
    for (const doc of Object.values(ALL_OPERATIONS)) expect(typeof (fake as unknown as Record<string, unknown>)[`op${operationName(doc)}`], operationName(doc)).toBe("function");
  });
});

describe("seed-demo (idempotent by handle)", () => {
  it.each(["electronics", "jewelry", "grocery"] as const)("%s: run 1 creates, run 2 no changes", async (set) => {
    const { fake, admin } = setup();
    await provision(admin, { store, shipping, tokenFile: null });
    const c1 = await seedDemo(admin, { currency: "USD", set, now: () => T0 });
    expect(c1.get("products").created).toBe(3);
    expect(c1.get("collections").created).toBe(3);
    expect(c1.get("price history").created).toBe(1);
    const before = fake.calls.length;
    const c2 = await seedDemo(admin, { currency: "USD", set, now: () => T0 + DAY });
    expect(allUnchanged(c2.total())).toBe(true);
    expect(fake.calls.slice(before).filter((c) => c.query.trimStart().startsWith("mutation"))).toEqual([]);
    for (const p of fake.products) expect(fake.published.has(`${p.id}|${fake.publicationId}`), p.handle).toBe(true);
  });

  it("electronics sale product carries the Omnibus history and lowest_price_30d", async () => {
    const { fake, admin } = setup();
    await seedDemo(admin, { currency: "USD", set: "electronics", now: () => T0 });
    const charger = fake.product("pulse-65w-usb-c-charger")!.variants[0]!;
    expect(charger).toMatchObject({ sku: "DEMO-CHARGER-65", price: "39.00", compareAtPrice: "49.00" });
    expect(fake.metafields.get(`${charger.id}|ecomm|lowest_price_30d`)).toEqual({ type: "json", value: '{"USD":4508}' });
    const aurora = fake.product("aurora-anc-headphones")!;
    expect(aurora.options).toEqual([{ name: "Color", position: 1, values: ["Graphite", "Sand"] }]);
    expect(aurora.variants.map((v) => [v.sku, v.price, v.quantity])).toEqual([["DEMO-AURORA-GRAPHITE", "199.00", 12], ["DEMO-AURORA-SAND", "199.00", 8]]);
  });
});

describe("import-products (CSV, idempotent)", () => {
  it("maps the sample CSV, run 2 no changes, a changed row updates only that product", async () => {
    const { fake, admin } = setup();
    const r1 = await importProducts(admin, sampleCsv, mapping);
    expect(r1.warnings).toEqual([]);
    expect(r1.counts.get("products")).toEqual({ created: 3, updated: 0, unchanged: 0 });
    const echo = fake.product("echo-wireless-earbuds")!;
    expect(echo.options).toEqual([{ name: "Color", position: 1, values: ["Graphite", "Sand", "White"] }]);
    expect(echo.variants.map((v) => [v.sku, v.price, v.compareAtPrice, v.quantity, v.weight])).toEqual([
      ["IMP-ECHO-GRA", "129.00", null, 15, { unit: "KILOGRAMS", value: 0.1 }],
      ["IMP-ECHO-SND", "109.00", "129.00", 6, { unit: "KILOGRAMS", value: 0.1 }],
      ["IMP-ECHO-WHT", "129.00", null, 0, { unit: "KILOGRAMS", value: 0.1 }],
    ]);
    expect(echo.tags).toEqual(["Brand: Halcyon Audio (demo)"]);
    expect(echo.descriptionHtml).toBe("<p>True wireless earbuds with ANC, 8 h battery.</p>");
    expect(echo.media).toEqual([{ url: "https://cdn.example.com/echo.jpg", alt: "Echo earbuds in an open charging case, graphite" }]);
    expect(fake.product("loop-usb-c-cable-2m")!.title).toBe("Loop USB-C Cable, 2 m");
    expect(fake.collections.map((c) => c.handle).sort()).toEqual(["audio-headphones", "new", "power-cables", "power-chargers"]);

    const variantIds = echo.variants.map((v) => v.id);
    const before = fake.calls.length;
    const r2 = await importProducts(admin, sampleCsv, mapping);
    expect(allUnchanged(r2.counts.total())).toBe(true);
    expect(fake.calls.slice(before).filter((c) => c.query.trimStart().startsWith("mutation"))).toEqual([]);

    const r3 = await importProducts(admin, sampleCsv.replace("USB-C PD 30 W power bank.,49.00", "USB-C PD 30 W power bank.,44.00"), mapping);
    expect(r3.counts.get("products")).toEqual({ created: 0, updated: 1, unchanged: 2 });
    expect(fake.product("brick-power-bank")!.variants[0]!.price).toBe("44.00");
    expect(fake.product("echo-wireless-earbuds")!.variants.map((v) => v.id)).toEqual(variantIds);
  });

  it("dry run writes nothing", async () => {
    const { fake, admin } = setup();
    const r = await importProducts(admin, sampleCsv, mapping, { dryRun: true });
    expect(r.counts.get("products").created).toBe(3);
    expect(fake.calls.filter((c) => c.query.trimStart().startsWith("mutation"))).toEqual([]);
  });
});

describe("price-history (Omnibus job)", () => {
  it("records prices once, keeps lowest_price_30d in sync, second run unchanged", async () => {
    const { fake, admin } = setup();
    await importProducts(admin, sampleCsv, mapping);
    const variants = fake.products.flatMap((p) => p.variants).length;

    const r1 = await runPriceHistory(admin, { currency: "USD", now: () => T0 });
    expect(r1).toEqual({ variants, recorded: variants, lowestUpdated: 0, unchanged: 0 });
    const r2 = await runPriceHistory(admin, { currency: "USD", now: () => T0 + DAY });
    expect(r2).toEqual({ variants, recorded: 0, lowestUpdated: 0, unchanged: variants });

    // Price cut 10 days later: the lowest price of the 30 days before the cut is the old price.
    fake.setPrice("IMP-BRICK", "39.00", "49.00");
    const r3 = await runPriceHistory(admin, { currency: "USD", now: () => T0 + 10 * DAY });
    expect(r3).toMatchObject({ recorded: 1, lowestUpdated: 1 });
    const brick = fake.product("brick-power-bank")!.variants[0]!;
    expect(fake.metafields.get(`${brick.id}|ecomm|lowest_price_30d`)?.value).toBe('{"USD":4900}');
    const r4 = await runPriceHistory(admin, { currency: "USD", now: () => T0 + 11 * DAY });
    expect(r4.unchanged).toBe(variants);
  });
});
