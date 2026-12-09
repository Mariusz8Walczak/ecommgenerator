import { describe, expect, it } from "vitest";
import type { CompatibilityConfig } from "@ecomm/storefront-kit";
import { createFakeStorefrontApi, FAKE_STORE_DOMAIN, FAKE_TOKEN } from "../test/fake-storefront-api.js";
import { ShopifyCommerceClient, type ShopifyCommerceClientOptions } from "./client.js";

const P = (n: number) => `gid://shopify/Product/${n}`;
const V = (n: number) => `gid://shopify/ProductVariant/${n}`;

function fakeClient(opts: Partial<ShopifyCommerceClientOptions> = {}) {
  const api = createFakeStorefrontApi();
  let t = 0;
  const client = new ShopifyCommerceClient({ storeDomain: FAKE_STORE_DOMAIN, storefrontAccessToken: FAKE_TOKEN, fetch: api.fetch, now: () => t, ...opts });
  return { api, client, advance: (ms: number) => (t += ms) };
}

/** The fake catalogue is furniture; the rule only reads attributes, so "chargers" live in the krzesla collection here. */
const RULES: CompatibilityConfig = {
  version: 1,
  rules: [
    {
      id: "usb-c-charger",
      when: { chargerIncluded: false },
      candidates: { collection: "krzesla", where: { type: "charger", connector: "usb-c" } },
      match: [
        { field: "maxW", op: "gte", deviceField: "minW" },
        { field: "usbPd", op: "eq", value: true, if: { usbPd: true } },
      ],
      sort: { field: "maxW", order: "asc" },
    },
  ],
};

describe("ShopifyCommerceClient recommendations (PRD-013)", () => {
  it("declares the capability and maps RELATED to productRecommendations with source related", async () => {
    const { client, api } = fakeClient({ country: "US", locale: "en-US" });
    expect(client.capabilities.recommendations).toBe(true);
    const r = await client.getRecommendations({ intent: "related", productId: P(1002) });
    expect(r.source).toBe("related");
    expect(r.items.map((s) => s.id)).toEqual([P(1001), P(1006)]);
    const req = api.requests.find((x) => x.operationName === "ProductRecommendations")!;
    expect(req.variables).toMatchObject({ productId: P(1002), intent: "RELATED", country: "US", language: "EN" });
    expect(req.query).toContain("@inContext(country: $country, language: $language)");
  });

  it("complementary: manual ecomm.pairs_with wins, else Shopify COMPLEMENTARY; sold-out items are dropped", async () => {
    const { client, api } = fakeClient();
    expect((await client.getRecommendations({ intent: "complementary", productId: P(1002) })).items.map((s) => s.id)).toEqual([P(1001)]);
    expect(api.requests.some((x) => x.operationName === "ProductRecommendations")).toBe(false);
    const table = await client.getRecommendations({ intent: "complementary", productId: P(1001) });
    expect(table).toMatchObject({ source: "complementary" });
    expect(table.items.map((s) => s.id)).toEqual([P(1002)]); // 1004 (sold out) filtered (FR-013-05)
    expect(api.requests.find((x) => x.operationName === "ProductRecommendations")!.variables).toMatchObject({ intent: "COMPLEMENTARY" });
  });

  it("alsoBought reads ecomm.also_bought in job order; excludes sold-out, self and cart contents", async () => {
    const { client } = fakeClient();
    const r = await client.getRecommendations({ intent: "alsoBought", productId: P(1001) });
    expect(r).toMatchObject({ source: "alsoBought" });
    expect(r.items.map((s) => s.id)).toEqual([P(1002), P(1006)]);
    const cart = await client.addToCart(undefined, V(2008), 1); // Krzesło Proste (1006)
    const withCart = await client.getRecommendations({ intent: "alsoBought", productId: P(1001), cartId: cart.id });
    expect(withCart.items.map((s) => s.id)).toEqual([P(1002)]);
    expect((await client.getRecommendations({ intent: "alsoBought", productId: P(1001), limit: 1 })).items).toHaveLength(1);
  });

  it("cart widget: seeds are the cart lines (optionally narrowed by line id), cart contents never recommended", async () => {
    const { client } = fakeClient();
    let cart = await client.addToCart(undefined, V(2001), 1); // table 1001
    cart = await client.addToCart(cart.id, V(2002), 1); // chair 1002
    const r = await client.getRecommendations({ intent: "alsoBought", cartId: cart.id });
    expect(r.items.map((s) => s.id)).toEqual([P(1006)]);
    const onlyChair = await client.getRecommendations({ intent: "alsoBought", cartId: cart.id, cartLineIds: [cart.lines[1]!.id] });
    expect(onlyChair.items).toEqual([]); // the chair has no co-purchase data
    expect(await client.getRecommendations({ intent: "related", cartId: "gid://shopify/Cart/nope?key=x" })).toEqual({ items: [], source: "related" });
  });

  it("compatible: rule from config over ecomm.compatibility (maxW >= device minW, USB PD), sorted by maxW", async () => {
    const { client, api } = fakeClient({ compatibility: RULES });
    const r = await client.getRecommendations({ intent: "compatible", productId: P(1003) });
    expect(r).toEqual({ source: "compatible", items: [expect.objectContaining({ id: P(1002) })] }); // 1006 has only 20 W
    expect(api.requests.find((x) => x.operationName === "RecommendationCandidates")!.variables).toMatchObject({ handle: "krzesla" });
    expect((await client.getRecommendations({ intent: "compatible", productId: P(1001) })).items).toEqual([]); // no attributes
    const lowPower = fakeClient({ compatibility: { version: 1, rules: [{ ...RULES.rules[0]!, match: [{ field: "maxW", op: "lte", value: 30 }] }] } });
    expect((await lowPower.client.getRecommendations({ intent: "compatible", productId: P(1003) })).items.map((s) => s.id)).toEqual([P(1006)]);
  });

  it("buyAgain is empty (no customer accounts); unknown / non-GID products give empty lists", async () => {
    const { client, api } = fakeClient();
    expect(await client.getRecommendations({ intent: "buyAgain", productId: P(1001) })).toEqual({ items: [], source: "buyAgain" });
    expect(await client.getRecommendations({ intent: "related", productId: P(9999) })).toEqual({ items: [], source: "related" });
    const before = api.requests.length;
    expect(await client.getRecommendations({ intent: "related", productId: "stol-debowy" })).toEqual({ items: [], source: "related" });
    expect(api.requests.length).toBe(before);
  });

  it("SSR cache: 10 min per market + intent + product, cart filtering after the cache (NFR-013-02)", async () => {
    const { client, api, advance } = fakeClient();
    const count = () => api.calls.filter((c) => c === "ProductRecommendations").length;
    await client.getRecommendations({ intent: "related", productId: P(1002) });
    const cart = await client.addToCart(undefined, V(2001), 1);
    const cached = await client.getRecommendations({ intent: "related", productId: P(1002), cartId: cart.id });
    expect(count()).toBe(1);
    expect(cached.items.map((s) => s.id)).toEqual([P(1006)]);
    advance(10 * 60 * 1000);
    await client.getRecommendations({ intent: "related", productId: P(1002) });
    expect(count()).toBe(2);
    const eu = client.forMarket({ country: "DE", locale: "en-DE" });
    await eu.getRecommendations({ intent: "related", productId: P(1002) });
    expect(count()).toBe(3);
  });

  it("addLinesToCart sends one cartLinesAdd with several lines", async () => {
    const { client, api } = fakeClient();
    const cart = await client.addToCart(undefined, V(2001), 1);
    const before = api.calls.length;
    const after = await client.addLinesToCart(cart.id, [{ variantId: V(2002), quantity: 1 }, { variantId: V(2008), quantity: 2 }]);
    expect(api.calls.slice(before)).toEqual(["CartLinesAdd"]);
    expect(after.lines.map((l) => [l.variantId, l.quantity])).toEqual([[V(2001), 1], [V(2002), 1], [V(2008), 2]]);
  });
});
