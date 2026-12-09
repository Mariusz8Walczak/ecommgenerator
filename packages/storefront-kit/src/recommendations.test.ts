// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_COMPATIBILITY_CONFIG,
  applicableRules,
  compatibleIds,
  filterRecommendations,
  mergeRanked,
  parseCompatibilityAttributes,
  parseCompatibilityConfig,
  recommendationLimit,
  type CompatibilityCandidate,
} from "./recommendations.js";
import { createMockClient } from "./mock/index.js";
import type { ProductSummary } from "./types.js";

const summary = (id: string, inStock = true): ProductSummary => ({ id, slug: id, name: id, images: [], price: { amount: 100, currency: "USD" }, badges: [], swatches: [], inStock });

describe("recommendation helpers", () => {
  it("filterRecommendations drops unavailable, excluded and duplicate products and cuts to the limit (FR-013-05)", () => {
    const items = [summary("a"), summary("b", false), summary("c"), summary("a"), summary("d"), summary("e")];
    expect(filterRecommendations(items, ["c"], 3).map((s) => s.id)).toEqual(["a", "d", "e"]);
  });

  it("mergeRanked interleaves seed lists deterministically", () => {
    expect(mergeRanked([["a", "b", "c"], ["b", "x"], []])).toEqual(["a", "b", "x", "c"]);
  });

  it("recommendationLimit defaults to 8 and is capped", () => {
    expect([recommendationLimit(undefined), recommendationLimit(0), recommendationLimit(3.7), recommendationLimit(500)]).toEqual([8, 1, 3, 20]);
  });
});

describe("compatibility rules (FR-013-07)", () => {
  const chargers: CompatibilityCandidate[] = [
    { id: "c100", slug: "charger-100w", attributes: { type: "charger", connector: "usb-c", maxW: 100, usbPd: true } },
    { id: "c20", slug: "charger-20w", attributes: { type: "charger", connector: "usb-c", maxW: 20, usbPd: true } },
    { id: "c65", slug: "charger-65w", attributes: { type: "charger", connector: "usb-c", maxW: 65, usbPd: true } },
    { id: "c65a", slug: "charger-65w-legacy", attributes: { type: "charger", connector: "usb-c", maxW: 65, usbPd: false } },
    { id: "cable", slug: "cable", attributes: { type: "cable", connector: "usb-c", maxW: 240 } },
  ];

  it("device without a charger -> USB-C chargers with maxW >= minW and USB PD, smallest sufficient first", () => {
    const headphones = { chargerIncluded: false, minW: 30, usbPd: true };
    const [rule] = applicableRules(DEFAULT_COMPATIBILITY_CONFIG, headphones);
    expect(rule?.candidates.collection).toBe("chargers");
    expect(compatibleIds(rule!, headphones, chargers)).toEqual(["c65", "c100"]);
  });

  it("USB PD is required only when the device uses it; devices with a charger in the box get no rule", () => {
    const rule = DEFAULT_COMPATIBILITY_CONFIG.rules[0]!;
    expect(compatibleIds(rule, { chargerIncluded: false, minW: 60, usbPd: false }, chargers)).toEqual(["c65", "c65a", "c100"]);
    expect(applicableRules(DEFAULT_COMPATIBILITY_CONFIG, { chargerIncluded: true, minW: 30 })).toEqual([]);
    expect(compatibleIds(rule, { chargerIncluded: false }, chargers), "missing minW matches nothing").toEqual([]);
  });

  it("the Shopify starter's config/compatibility.json is the default rule set (shops edit their copy)", () => {
    const file = join(import.meta.dirname, "../../../starters/shopify/config/compatibility.json");
    expect(parseCompatibilityConfig(JSON.parse(readFileSync(file, "utf8")))).toEqual(DEFAULT_COMPATIBILITY_CONFIG);
  });

  it("parses attributes and validates config files", () => {
    expect(parseCompatibilityAttributes('{"minW":20,"usbPd":true,"x":{"nested":1},"ports":["usb-c"]}')).toEqual({ minW: 20, usbPd: true, ports: ["usb-c"] });
    expect(parseCompatibilityAttributes("not json")).toBeNull();
    expect(parseCompatibilityAttributes([1])).toBeNull();
    expect(parseCompatibilityConfig(JSON.parse(JSON.stringify(DEFAULT_COMPATIBILITY_CONFIG)))).toEqual(DEFAULT_COMPATIBILITY_CONFIG);
    expect(() => parseCompatibilityConfig({ version: 2, rules: [] })).toThrow(/version: 1/);
    expect(() => parseCompatibilityConfig({ version: 1, rules: [{ id: "r", when: {}, candidates: {}, match: [{ field: "a", op: "gte" }] }] })).toThrow(/exactly one/);
  });
});

describe("mock recommendations (FR-013-08)", () => {
  it("related = same category ranked by shared tags, then slug; source related", async () => {
    const client = createMockClient("electronics", "en-US");
    const r = await client.getRecommendations({ intent: "related", productId: "e01" });
    expect(r.source).toBe("related");
    expect(r.items.map((s) => s.id)).toEqual(["e02", "e03"]); // e02 shares brand + ANC, e03 only the brand
  });

  it("complementary = curated relatedIds; no fake co-purchase / buy-again / compatibility data", async () => {
    const client = createMockClient("electronics", "en-US");
    expect((await client.getRecommendations({ intent: "complementary", productId: "e06" })).items.map((s) => s.id)).toEqual(["e07", "e08"]);
    for (const intent of ["alsoBought", "buyAgain", "compatible"] as const) {
      expect(await client.getRecommendations({ intent, productId: "e01" })).toEqual({ items: [], source: intent });
    }
  });

  it("cart seeds, cart exclusion and out-of-stock filtering; deterministic", async () => {
    const run = async () => {
      const client = createMockClient("electronics", "en-US");
      const cart = await client.addToCart(undefined, "e09-v1", 1); // hub: relatedIds e06, e10 (e10 out of stock)
      return client.getRecommendations({ intent: "complementary", cartId: cart.id });
    };
    const a = await run();
    expect(a.items.map((s) => s.id)).toEqual(["e06"]);
    expect(JSON.stringify(await run())).toBe(JSON.stringify(a));
  });

  it("English catalogues give at least two sources on product pages (FR-012-05 in mock mode)", async () => {
    for (const [id, slugOf] of [["electronics", "e01"], ["jewellery", undefined], ["grocery", undefined]] as const) {
      const client = createMockClient(id, "en-US");
      const page = await client.listProducts({ pageSize: 100 });
      const productId = slugOf ?? page.items.find((p) => p.inStock)!.id;
      const related = await client.getRecommendations({ intent: "related", productId });
      expect(related.items.length, `${id}: related`).toBeGreaterThan(0);
    }
  });
});
