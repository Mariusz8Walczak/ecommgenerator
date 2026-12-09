import { describeCommerceClientContract } from "@ecomm/storefront-kit/contract";
import { describe, expect, it } from "vitest";
import { createFakeStorefrontApi, FAKE_PUBLIC_TOKEN, FAKE_STORE_DOMAIN, FAKE_TOKEN } from "../test/fake-storefront-api.js";
import { ShopifyApiError, ShopifyCommerceClient, type ShopifyCommerceClientOptions } from "./client.js";
import { SHOPIFY_METAFIELDS } from "./metafields.js";

function fakeClient(opts: Partial<ShopifyCommerceClientOptions> = {}) {
  const api = createFakeStorefrontApi();
  const client = new ShopifyCommerceClient({ storeDomain: FAKE_STORE_DOMAIN, storefrontAccessToken: FAKE_TOKEN, fetch: api.fetch, ...opts });
  return { api, client };
}

const P = (n: number) => `gid://shopify/Product/${n}`;
const V = (n: number) => `gid://shopify/ProductVariant/${n}`;

describeCommerceClientContract("ShopifyCommerceClient (fake Storefront API)", async () => ({
  client: fakeClient().client,
  knownProductSlug: "krzeslo-luk",
  knownCategorySlug: "krzesla",
  knownVariantId: V(2002),
  validCouponCode: "witaj10",
}));

describe("ShopifyCommerceClient (fake Storefront API) - platform specifics", () => {
  it("sends the private token, buyer IP, pinned version and @inContext(country, language)", async () => {
    const { client, api } = fakeClient({ buyerIp: () => "203.0.113.7" });
    expect(client.endpoint).toBe(`https://${FAKE_STORE_DOMAIN}/api/2026-10/graphql.json`);
    await client.getProduct("krzeslo-luk");
    const r = api.requests[0]!;
    expect(r.operationName).toBe("ProductByHandle");
    expect(r.headers["shopify-storefront-private-token"]).toBe(FAKE_TOKEN);
    expect(r.headers["shopify-storefront-buyer-ip"]).toBe("203.0.113.7");
    expect(r.headers["x-shopify-storefront-access-token"]).toBeUndefined();
    expect(r.variables).toMatchObject({ handle: "krzeslo-luk", country: "PL", language: "PL" });
    expect(r.query).toContain("@inContext(country: $country, language: $language)");
  });

  it("public token goes in X-Shopify-Storefront-Access-Token, without buyer IP", async () => {
    const { client, api } = fakeClient({ tokenType: "public", storefrontAccessToken: FAKE_PUBLIC_TOKEN, buyerIp: () => "203.0.113.7", storeDomain: `https://${FAKE_STORE_DOMAIN}/` });
    expect(await client.getProduct("krzeslo-luk")).not.toBeNull();
    expect(api.requests[0]!.headers["x-shopify-storefront-access-token"]).toBe(FAKE_PUBLIC_TOKEN);
    expect(api.requests[0]!.headers["shopify-storefront-buyer-ip"]).toBeUndefined();
  });

  it("a wrong token surfaces as ShopifyApiError 401 (string `errors` body)", async () => {
    const { client } = fakeClient({ storefrontAccessToken: "wrong" });
    const err = await client.getProduct("krzeslo-luk").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ShopifyApiError);
    expect(err).toMatchObject({ status: 401, message: expect.stringContaining("Invalid API key") });
  });

  it("market context follows country/locale options; US = English labels, net prices, USD empty cart", async () => {
    const { client, api } = fakeClient({ country: "de", locale: "de-DE" });
    await client.listPosts(1);
    expect(api.requests[0]!.variables).toMatchObject({ country: "DE", language: "DE" });
    expect(client.capabilities.pricesIncludeTax).toBe(true);

    const us = fakeClient({ country: "US", locale: "en-US" });
    expect(us.client.capabilities.pricesIncludeTax).toBe(false);
    expect((await us.client.getCart("stale")).total).toEqual({ amount: 0, currency: "USD" });
    const facets = await us.client.getFacets({ category: "krzesla" });
    expect(facets[0]).toMatchObject({ code: "dostepnosc", label: "Availability", values: [{ label: "In stock" }] });
    await us.client.getProduct("krzeslo-luk");
    expect(us.api.requests.at(-1)!.variables).toMatchObject({ country: "US", language: "EN" });
    expect((await us.client.getProduct("krzeslo-luk"))!.attributes![0]!.label).toBe("Brand");
    await expect(us.client.startCheckout("x")).rejects.toThrow("The cart is empty.");
  });

  it("forMarket: same store, other market context and tax mode (Shopify Markets selector)", async () => {
    const { client, api } = fakeClient({ country: "US", locale: "en-US", buyerIp: () => "203.0.113.7" });
    const eu = client.forMarket({ country: "DE", locale: "en-DE" });
    expect(eu).not.toBe(client);
    expect(eu.capabilities.pricesIncludeTax).toBe(true);
    expect((await eu.getCart("stale")).total.currency).toBe("EUR");
    await eu.getProduct("stol-debowy");
    expect(api.requests.at(-1)!).toMatchObject({ variables: { country: "DE", language: "EN" }, headers: { "shopify-storefront-buyer-ip": "203.0.113.7" } });
  });

  it("maps a product: options/variants by slug, sale + Omnibus from metafields, collections as categories", async () => {
    const { client } = fakeClient();
    const chair = (await client.getProduct("krzeslo-luk"))!;
    expect(chair.options).toEqual([{ code: "drewno", label: "Drewno", display: "button", values: [{ value: "dab", label: "Dąb" }, { value: "orzech", label: "Orzech" }] }]);
    expect(chair.variants.map((v) => [v.id, v.options, v.price.amount, v.inStock, v.sku])).toEqual([
      [V(2002), { drewno: "dab" }, 89000, true, "KR-LUK-DAB"],
      [V(2003), { drewno: "orzech" }, 99000, true, "KR-LUK-ORZ"],
    ]);
    expect(chair.categoryIds).toEqual(["gid://shopify/Collection/502"]);
    expect(chair.relatedIds).toEqual([P(1001), P(1006)]);
    expect(chair.description).toBe("Gięte oparcie, siedzisko z tkaniny.");
    expect(chair.attributes).toEqual([
      { code: "marka", label: "Marka", value: "pracownia-las", valueLabel: "Pracownia Las" },
      { code: "typ", label: "Typ", value: "krzeslo", valueLabel: "Krzesło" },
    ]);

    const table = (await client.getProduct("stol-debowy"))!;
    expect(table.options).toEqual([]); // "Title / Default Title" hidden
    expect(table.variants[0]).toMatchObject({ options: {}, price: { amount: 249000, currency: "PLN" }, compareAtPrice: { amount: 299000 }, lowestPrice30d: { amount: 259000, currency: "PLN" } });
    expect(table.badges).toEqual(["sale", "bestseller"]);
    expect(table.summary).toBe("Lity dąb, olejowany.");
    expect(table.specs).toEqual([{ label: "Wymiary", value: "160 × 90 cm" }]);
    expect(table.description).toBe("Stół z litego dębu, olejowany.\n\nWymiary 160 × 90 cm.");
  });

  it("swatches, out-of-stock variant, lead time, rating and subtitle", async () => {
    const { client } = fakeClient();
    const p = (await client.getProduct("komoda-fala"))!;
    expect(p.options[0]).toEqual({ code: "kolor", label: "Kolor", display: "swatch", values: [{ value: "bialy", label: "Biały", swatch: "#f4f1ea" }, { value: "grafit", label: "Grafit", swatch: "#3b3d40" }] });
    expect(p.variants.find((v) => v.options["kolor"] === "grafit")!.inStock).toBe(false);
    expect(p.variants[0]!.leadTimeDays).toBe(21);
    expect(p.badges).toEqual(["made-to-order"]);
    expect(p.rating).toEqual({ average: 4.5, count: 2 });
    const [s] = await client.getProductsByIds([P(1003)]);
    expect(s).toMatchObject({ subtitle: "Studio Fala", rating: { average: 4.5, count: 2 }, swatches: [{ value: "bialy" }, { value: "grafit" }] });
    expect(s!.quickAddVariantId).toBeUndefined();
  });

  it("deposit and unit price per variant; food info from JSON metafield; deposit is display-only (not in cart)", async () => {
    const { client } = fakeClient();
    const juice = (await client.getProduct("sok-jablkowy-750"))!;
    expect(juice.variants[0]).toMatchObject({ price: { amount: 790 }, deposit: { amount: 100, currency: "PLN" }, unitPrice: { price: { amount: 1053, currency: "PLN" }, unit: "l" } });
    expect(juice.foodInfo).toMatchObject({ ingredients: "Jabłka 100%", nutritionBasis: "100 ml" });
    const [s] = await client.getProductsByIds([P(1005)]);
    expect(s).toMatchObject({ quickAddVariantId: V(2007), unitPrice: { unit: "l" } });
    const cart = await client.addToCart(undefined, V(2007), 3);
    expect(cart.deposits).toBeUndefined();
    expect(cart.total.amount).toBe(2370);
  });

  it("listing: cursor walk gives page numbers and totals; sorts map to Shopify sort keys", async () => {
    const { client, api } = fakeClient();
    const p2 = await client.listProducts({ pageSize: 2, page: 2, sort: "price-desc" });
    expect(p2).toMatchObject({ total: 6, page: 2, pageSize: 2, pageCount: 3 });
    expect(p2.items.map((i) => i.slug)).toEqual(["krzeslo-luk", "krzeslo-proste"]);
    const ops = api.requests.map((r) => [r.operationName, r.variables["full"], r.variables["sortKey"], r.variables["reverse"]]);
    expect(ops).toEqual([
      ["CatalogProducts", false, "PRICE", true], // walk
      ["CatalogProducts", true, "PRICE", true], // page 2 after cursor #2
    ]);
    expect(api.requests[1]!.variables["after"]).toEqual(expect.any(String));

    const newest = await client.listProducts({ category: "krzesla", sort: "newest" });
    expect(newest.items.map((i) => i.slug)).toEqual(["krzeslo-proste", "krzeslo-luk"]);
    expect(api.requests.at(-1)!.variables).toMatchObject({ handle: "krzesla", sortKey: "CREATED", reverse: true });
    expect((await client.listProducts({ page: 9 })).items).toEqual([]);
    expect(await client.listProducts({ category: "nie-ma-takiej" })).toEqual({ items: [], total: 0, page: 1, pageSize: 12, pageCount: 1 });
  });

  it("walk results are cached for cacheTtlMs", async () => {
    let t = 0;
    const { client, api } = fakeClient({ cacheTtlMs: 1000, now: () => t });
    await client.listProducts({ pageSize: 2, page: 2 });
    await client.listProducts({ pageSize: 2, page: 3 });
    expect(api.calls.filter((c) => c === "CatalogProducts")).toHaveLength(3); // 1 walk + 2 pages
    t = 2000;
    await client.listProducts({ pageSize: 2, page: 3 });
    expect(api.calls.filter((c) => c === "CatalogProducts")).toHaveLength(5);
  });

  it("search uses search(productFilters) with totalCount-capable connection; name sort falls back to relevance", async () => {
    const { client, api } = fakeClient();
    const r = await client.listProducts({ search: "krzesło", sort: "name" });
    expect(r.items.map((i) => i.slug).sort()).toEqual(["krzeslo-luk", "krzeslo-proste"]);
    expect(api.requests.at(-1)!).toMatchObject({ operationName: "SearchProducts", variables: { query: "krzesło", sortKey: "RELEVANCE" } });
  });

  it("facets from Shopify filters: option, swatch, vendor and availability; price range skipped; filters resolve to ProductFilter inputs", async () => {
    const { client, api } = fakeClient();
    const facets = await client.getFacets({ category: "krzesla" });
    expect(facets.map((f) => f.code)).toEqual(["dostepnosc", "drewno", "marka"]);
    expect(facets[0]).toEqual({ code: "dostepnosc", label: "Dostępność", type: "list", values: [{ value: "w-magazynie", label: "Dostępne od ręki", count: 2 }] });
    expect(facets[1]!.values).toEqual([{ value: "dab", label: "Dąb", count: 1 }, { value: "orzech", label: "Orzech", count: 1 }]);

    const filtered = await client.listProducts({ category: "krzesla", filters: { drewno: ["orzech"], nieznany: ["x"] } });
    expect(filtered.items.map((i) => i.slug)).toEqual(["krzeslo-luk"]);
    expect(api.requests.at(-1)!.variables["filters"]).toEqual([{ variantOption: { name: "Drewno", value: "Orzech" } }]);

    const komody = await client.getFacets({ category: "komody" });
    expect(komody.find((f) => f.code === "kolor")).toMatchObject({ type: "swatch", values: [{ value: "bialy", swatch: "#f4f1ea" }, { value: "grafit", swatch: "#3b3d40" }] });
    const inStock = await client.listProducts({ search: "o", filters: { dostepnosc: ["w-magazynie"] }, pageSize: 50 });
    expect(inStock.items.map((i) => i.slug)).not.toContain("lampa-kula");
    expect(inStock.items.every((i) => i.inStock)).toBe(true);
    // catalogue-wide (no category / search): Shopify root products() has no filters
    expect(await client.getFacets({})).toEqual([]);
  });

  it("categories: collections with product counts; unknown handle -> null", async () => {
    const { client } = fakeClient();
    const cats = await client.listCategories();
    expect(cats.map((c) => [c.slug, c.productCount])).toEqual([["stoly", 1], ["krzesla", 2], ["komody", 1], ["lampy", 1], ["napoje", 1]]);
    expect(cats[0]).toMatchObject({ id: "gid://shopify/Collection/501", name: "Stoły", description: "Stoły z litego drewna.", image: { src: expect.stringContaining("kolekcja-stoly") } });
    expect(await client.getCategory("nope")).toBeNull();
  });

  it("cart: GID ids, line merge, coupon list replaced with applicable codes only, totals from cost", async () => {
    const { client, api } = fakeClient();
    let cart = await client.addToCart(undefined, V(2003), 1);
    expect(cart.id).toBe("gid://shopify/Cart/fake-cart-1?key=k1");
    expect(cart.checkoutUrl).toBe(`https://${FAKE_STORE_DOMAIN}/cart/c/fake-cart-1?key=k1`);
    expect(cart.lines[0]).toMatchObject({ productId: P(1002), variantId: V(2003), slug: "krzeslo-luk", name: "Krzesło Łuk", optionsLabel: "Orzech", unitPrice: { amount: 99000 } });
    expect(api.requests[0]!.variables["input"]).toEqual({ lines: [{ merchandiseId: V(2003), quantity: 1 }], buyerIdentity: { countryCode: "PL" } });

    cart = await client.applyCoupon(cart.id, "BLEDNY");
    cart = await client.applyCoupon(cart.id, "WITAJ10");
    expect(api.requests.at(-1)!.variables["discountCodes"]).toEqual(["WITAJ10"]); // BLEDNY (not applicable) dropped
    expect(cart).toMatchObject({ couponCodes: ["WITAJ10"], subtotal: { amount: 99000 }, discount: { amount: 9900 }, total: { amount: 89100 } });
    cart = await client.applyCoupon(cart.id, "witaj10");
    expect(cart.couponCodes).toEqual(["WITAJ10"]);
  });

  it("cart: stale or foreign cart id starts a fresh cart; real errors (sold out) throw", async () => {
    const { client, api } = fakeClient();
    const fresh = await client.addToCart("cart-from-mock-1", V(2002), 2);
    expect(fresh.id).toMatch(/^gid:\/\/shopify\/Cart\//);
    expect(fresh.itemCount).toBe(2);
    api.completeCheckout(fresh.id);
    expect((await client.getCart(fresh.id)).lines).toEqual([]); // finished checkout -> empty
    const again = await client.addToCart(fresh.id, V(2002), 1);
    expect(again.id).not.toBe(fresh.id);
    await expect(client.addToCart(again.id, V(2006), 1)).rejects.toThrow(/sold out/);
    await expect(client.addToCart(undefined, "gid://shopify/ProductVariant/9999", 1)).rejects.toThrow(ShopifyApiError);
  });

  it("hosted checkout: no shipping/payment/pickup on our side; startCheckout prefills buyer and redirects to checkoutUrl", async () => {
    const { client, api } = fakeClient();
    const cart = await client.addToCart(undefined, V(2002), 1);
    expect(client.capabilities).toEqual({ wishlist: false, compare: false, reviews: false, coupons: true, customerAccounts: false, b2bPrices: false, checkout: "hosted", pricesIncludeTax: true, recommendations: true });
    expect(await client.getShippingMethods(cart.id)).toEqual([]);
    expect(await client.getPaymentMethods(cart.id)).toEqual([]);
    expect(await client.searchPickupPoints({ methodId: "x", text: "Kraków" })).toEqual([]);
    expect((await client.setShipping(cart.id, "x")).id).toBe(cart.id);

    const res = await client.startCheckout(cart.id, { email: "jan@example.com", phone: "+48 500-100-200", address: { street: "", postcode: "", city: "", country: "PL" } });
    expect(res).toEqual({ kind: "redirect", url: cart.checkoutUrl });
    expect(api.requests.at(-1)!).toMatchObject({ operationName: "CartBuyerIdentityUpdate", variables: { buyerIdentity: { countryCode: "PL", email: "jan@example.com", phone: "+48500100200" } } });
    expect([...api.carts.values()][0]!.buyer).toEqual({ email: "jan@example.com", phone: "+48500100200", countryCode: "PL" });

    // an invalid email never blocks the redirect; empty input works too
    expect((await client.startCheckout(cart.id, { email: "not-an-email" })).kind).toBe("redirect");
    expect(await client.startCheckout(cart.id)).toEqual({ kind: "redirect", url: cart.checkoutUrl });
    await expect(client.startCheckout("gid://shopify/Cart/nope?key=x")).rejects.toThrow(/pusty/);
  });

  it("accounts degrade (Customer Account API out of scope); content from pages and blog articles", async () => {
    const { client } = fakeClient();
    expect(await client.login("a@b.pl", "x")).toBeNull();
    await expect(client.register({ email: "a@b.pl", password: "x", firstName: "A", lastName: "B" })).rejects.toThrow(/Customer Account API/);
    expect(await client.getCustomer()).toBeNull();
    expect(await client.listOrders()).toEqual([]);
    expect(await client.getPage("regulamin")).toEqual({ slug: "regulamin", title: "Regulamin", body: "§1 Postanowienia ogólne\n\nSklep prowadzi Pracownia Las & Spółka." });
    const posts = await client.listPosts(2);
    expect(posts).toEqual([
      { slug: "nowa-kolekcja", title: "Nowa kolekcja", excerpt: "Krzesło Proste już w sklepie.", publishedAt: "2026-11-25T09:00:00Z" },
      { slug: "jak-dbac-o-dab", title: "Jak dbać o dąb", excerpt: "Olejuj raz w roku.", publishedAt: "2026-11-20T09:00:00Z", image: { src: expect.stringContaining("dab.jpg"), alt: "Blat dębowy", width: 1600, height: 900 } },
    ]);
  });

  it("metafield contract: every key the client reads is declared (ecomm namespace + standard reviews)", () => {
    const keys = Object.values(SHOPIFY_METAFIELDS).map((m) => `${m.ownerType}:${m.namespace}.${m.key}:${m.type}`);
    expect(keys).toEqual([
      "PRODUCTVARIANT:ecomm.lowest_price_30d:json",
      "PRODUCTVARIANT:ecomm.deposit:number_integer",
      "PRODUCTVARIANT:ecomm.lead_time_days:number_integer",
      "PRODUCT:ecomm.summary:multi_line_text_field",
      "PRODUCT:ecomm.subtitle:single_line_text_field",
      "PRODUCT:ecomm.badges:list.single_line_text_field",
      "PRODUCT:ecomm.specs:json",
      "PRODUCT:ecomm.food_info:json",
      "PRODUCT:ecomm.related:list.product_reference",
      "PRODUCT:ecomm.also_bought:list.product_reference",
      "PRODUCT:ecomm.pairs_with:list.product_reference",
      "PRODUCT:ecomm.compatibility:json",
      "PRODUCT:ecomm.compliance:json",
      "PRODUCT:reviews.rating:rating",
      "PRODUCT:reviews.rating_count:number_integer",
    ]);
  });

  it("is deterministic: identical inputs give identical outputs", async () => {
    const run = async () => {
      const { client } = fakeClient();
      return JSON.stringify([await client.listProducts({ pageSize: 50 }), await client.getProduct("komoda-fala"), await client.addToCart(undefined, V(2007), 2)]);
    };
    expect(await run()).toBe(await run());
  });
});
