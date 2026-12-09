import { describeCommerceClientContract } from "@ecomm/storefront-kit/contract";
import { describe, expect, it } from "vitest";
import { createFakeMedusa, FAKE_BASE_URL, FAKE_PUBLISHABLE_KEY } from "../test/fake-store-api.js";
import { MedusaApiError, MedusaCommerceClient, priceBuckets, type MedusaCommerceClientOptions } from "./client.js";

function fakeClient(extra: Partial<MedusaCommerceClientOptions> = {}) {
  const api = createFakeMedusa();
  const client = new MedusaCommerceClient({ baseUrl: FAKE_BASE_URL, publishableKey: FAKE_PUBLISHABLE_KEY, fetch: api.fetch, locale: "pl-PL", countryCode: "pl", ...extra });
  return { api, client };
}

describeCommerceClientContract("MedusaCommerceClient (fake Store API)", async () => ({
  client: fakeClient().client,
  knownProductSlug: "krzeslo-luk",
  knownCategorySlug: "krzesla",
  knownVariantId: "variant_krzeslo_dab",
  validCouponCode: "witaj10",
}));

const checkoutInput = {
  email: "jan@example.com", firstName: "Jan", lastName: "Kowalski", phone: "+48500100200",
  address: { street: "ul. Prosta 1", postcode: "00-001", city: "Warszawa", country: "PL" },
  shippingMethodId: "so_kurier", paymentMethodId: "pp_system_default", consents: { terms: true, marketing: true },
  invoice: { nip: "5260250274", companyName: "Pracownia Las sp. z o.o." },
};

describe("MedusaCommerceClient (fake Store API) - platform specifics", () => {
  it("sends the publishable key, prices in the region of countryCode with tax (region_id + country_code)", async () => {
    const { client, api } = fakeClient();
    await client.listProducts({ pageSize: 2 });
    const call = api.calls.find((c) => c.startsWith("GET /store/products?"))!;
    expect(call).toContain("region_id=reg_pl");
    expect(call).toContain("country_code=pl");
    expect(decodeURIComponent(call)).toContain("fields=*variants.calculated_price,");
    const bad = new MedusaCommerceClient({ baseUrl: FAKE_BASE_URL, publishableKey: "pk_wrong", fetch: api.fetch });
    await expect(bad.listCategories()).rejects.toThrow(/x-publishable-api-key/);
  });

  it("converts decimal major units to grosze exactly (459.99 -> 45999, 19.9 -> 1990)", async () => {
    const { client } = fakeClient();
    const [hoker, sok] = await client.getProductsByIds(["prod_hoker", "prod_sok"]);
    expect(hoker!.price).toEqual({ amount: 45999, currency: "PLN" });
    expect(sok!.price).toEqual({ amount: 1990, currency: "PLN" });
  });

  it("maps options and variants; hides Medusa's 'Default option'", async () => {
    const { client } = fakeClient();
    const p = (await client.getProduct("krzeslo-luk"))!;
    expect(p.options).toEqual([{ code: "drewno", label: "Drewno", display: "button", values: [{ value: "dab", label: "Dąb" }, { value: "orzech", label: "Orzech" }] }]);
    expect(p.variants.map((v) => [v.id, v.options, v.price.amount, v.inStock])).toEqual([
      ["variant_krzeslo_dab", { drewno: "dab" }, 89000, true],
      ["variant_krzeslo_orzech", { drewno: "orzech" }, 99000, true],
    ]);
    expect(p.relatedIds).toEqual([]);
    const stol = (await client.getProduct("stol-debowy"))!;
    expect(stol.options).toEqual([]);
    expect(stol.variants[0]!.options).toEqual({});
    expect(stol.description).toBe("Blat z litego dębu.\n\nOlejowany.");
    expect(stol.summary).toBe("Lity dąb, olej");
  });

  it("sale price list -> compareAtPrice + sale badge; Omnibus lowest price, deposit and unit price from variant metadata", async () => {
    const { client } = fakeClient();
    const stol = (await client.getProduct("stol-debowy"))!;
    expect(stol.variants[0]).toMatchObject({ price: { amount: 199000 }, compareAtPrice: { amount: 249000 }, lowestPrice30d: { amount: 229000, currency: "PLN" } });
    expect(stol.badges).toEqual(["sale"]);
    const [summary] = await client.getProductsByIds(["prod_stol"]);
    expect(summary).toMatchObject({ quickAddVariantId: "variant_stol", lowestPrice30d: { amount: 229000 }, compareAtPrice: { amount: 249000 } });

    const sok = (await client.getProduct("sok-jablkowy-750"))!;
    expect(sok.variants[0]).toMatchObject({ deposit: { amount: 50, currency: "PLN" }, unitPrice: { price: { amount: 2653, currency: "PLN" }, unit: "1 l" }, inStock: true });
  });

  it("swatches from metadata JSON string, out-of-stock variant, collection subtitle and attribute", async () => {
    const { client } = fakeClient();
    const p = (await client.getProduct("komoda-fala"))!;
    expect(p.options[0]).toEqual({ code: "kolor", label: "Kolor", display: "swatch", values: [{ value: "bialy", label: "Biały", swatch: "#f4f1ea" }, { value: "grafit", label: "Grafit", swatch: "#3b3d40" }] });
    expect(p.variants.find((v) => v.options["kolor"] === "grafit")!.inStock).toBe(false);
    expect(p.badges).toEqual(["bestseller"]);
    expect(p.attributes).toEqual([{ code: "kolekcja", label: "Kolekcja", value: "pracownia-las", valueLabel: "Pracownia Las" }]);
    const [s] = await client.getProductsByIds(["prod_komoda"]);
    expect(s).toMatchObject({ subtitle: "Pracownia Las", swatches: [{ value: "bialy" }, { value: "grafit" }], inStock: true, price: { amount: 249000 } });
    expect(s!.quickAddVariantId).toBeUndefined();
    const [lampa] = await client.getProductsByIds(["prod_lampa"]);
    expect(lampa).toMatchObject({ inStock: false });
    expect(lampa!.quickAddVariantId).toBeUndefined();
  });

  it("categories: tree with product counts; a parent category lists its subcategories' products", async () => {
    const { client } = fakeClient();
    const cats = await client.listCategories();
    expect(cats.map((c) => [c.slug, c.productCount, c.parentId ?? null])).toEqual([
      ["hokery", 1, "pcat_krzesla"], ["stoly", 1, null], ["krzesla", 1, null], ["komody", 1, null], ["napoje", 1, null], ["oswietlenie", 1, null],
    ]);
    expect((await client.getCategory("komody"))!.description).toBe("Komody & szafki.");
    const chairs = await client.listProducts({ category: "krzesla" });
    expect(chairs.items.map((p) => p.slug)).toEqual(["krzeslo-luk", "hoker-wysoki"]);
    expect((await client.listProducts({ category: "no-such-category" })).total).toBe(0);
  });

  it("price sort, option and availability filters run locally over a scan", async () => {
    const { client } = fakeClient();
    const desc = await client.listProducts({ sort: "price-desc", pageSize: 3 });
    expect(desc.items.map((p) => p.price.amount)).toEqual([249000, 199000, 89000]);
    expect(desc.total).toBe(6);
    expect((await client.listProducts({ filters: { drewno: ["orzech"] } })).items.map((p) => p.slug)).toEqual(["krzeslo-luk"]);
    const available = await client.listProducts({ filters: { dostepnosc: ["w-magazynie"] }, pageSize: 50 });
    expect(available.items.map((p) => p.slug)).not.toContain("lampa-kula");
    expect(available.total).toBe(5);
    expect((await client.listProducts({ filters: { kolekcja: ["pracownia-las"] } })).items.map((p) => p.slug)).toEqual(["komoda-fala"]);
    expect((await client.listProducts({ sort: "name", pageSize: 2 })).items.map((p) => p.slug)).toEqual(["hoker-wysoki", "komoda-fala"]);
  });

  it("facets: options with counts, category, price ranges, availability", async () => {
    const { client } = fakeClient();
    const facets = await client.getFacets({});
    expect(facets.map((f) => f.code)).toEqual(["drewno", "kolor", "kategoria", "cena", "dostepnosc"]);
    expect(facets[0]!.values).toEqual([{ value: "dab", label: "Dąb", count: 2 }, { value: "orzech", label: "Orzech", count: 1 }]);
    expect(facets[1]).toMatchObject({ type: "swatch", values: [{ value: "bialy", swatch: "#f4f1ea", count: 1 }, { value: "grafit", swatch: "#3b3d40", count: 1 }] });
    const price = facets.find((f) => f.code === "cena")!;
    expect(price.type).toBe("price-range");
    expect(price.values.reduce((s, v) => s + v.count, 0)).toBe(6);
    const cheap = price.values[0]!;
    const filtered = await client.listProducts({ filters: { cena: [cheap.value] }, pageSize: 50 });
    expect(filtered.total).toBe(cheap.count);
    expect(facets.at(-1)).toEqual({ code: "dostepnosc", label: "Dostępność", type: "list", values: [{ value: "w-magazynie", label: "Dostępne od ręki", count: 5 }] });
    // inside a category there is no category facet
    expect((await client.getFacets({ category: "krzesla" })).map((f) => f.code)).toEqual(["drewno", "cena", "dostepnosc"]);
  });

  it("cart: Medusa cart id is Cart.id; lines carry gross unit prices; free shipping threshold from shipping option metadata", async () => {
    const { client, api } = fakeClient();
    const cart = await client.addToCart(undefined, "variant_krzeslo_orzech", 1);
    expect(cart.id).toMatch(/^cart_/);
    expect(cart.lines[0]).toMatchObject({ variantId: "variant_krzeslo_orzech", productId: "prod_krzeslo", slug: "krzeslo-luk", name: "Krzesło Łuk", optionsLabel: "Orzech", unitPrice: { amount: 99000 } });
    expect(cart.freeShippingThreshold).toEqual({ amount: 100000, currency: "PLN" });
    // looked up once per cache lifetime, then reused (also for unsaved empty carts)
    await client.getCart(cart.id);
    expect(api.calls.filter((c) => c.startsWith("GET /store/shipping-options")).length).toBe(1);
    expect((await client.getCart("stale")).freeShippingThreshold).toEqual({ amount: 100000, currency: "PLN" });
    // new carts carry the market country so shipping options and taxes resolve before checkout
    expect(api.carts.get(cart.id)!.shippingAddress).toEqual({ country_code: "pl" });
  });

  it("a stale or completed cart id: getCart gives an empty unsaved cart, addToCart starts a fresh one", async () => {
    const { client, api } = fakeClient();
    const empty = await client.getCart("cart-from-woo-1");
    expect(empty).toMatchObject({ id: "", lines: [], itemCount: 0 });
    expect(api.calls.filter((c) => c.startsWith("POST /store/carts"))).toEqual([]);
    const fresh = await client.addToCart("cart-from-woo-1", "variant_krzeslo_dab", 2);
    expect(fresh.id).not.toBe("cart-from-woo-1");
    expect(fresh.itemCount).toBe(2);

    await client.setShipping(fresh.id, "so_kurier");
    await client.startCheckout(fresh.id, checkoutInput);
    expect((await client.getCart(fresh.id)).lines).toEqual([]);
    const next = await client.addToCart(fresh.id, "variant_krzeslo_dab", 1);
    expect(next.id).not.toBe(fresh.id);
    // real errors are not swallowed
    await expect(client.addToCart(next.id, "variant_komoda_grafit", 1)).rejects.toBeInstanceOf(MedusaApiError);
  });

  it("deposits: backend deposit lines are summed into Cart.deposits, not listed, not discounted", async () => {
    const { client } = fakeClient();
    let cart = await client.addToCart(undefined, "variant_sok", 3);
    expect(cart.lines).toHaveLength(1);
    expect(cart.deposits).toEqual({ amount: 150, currency: "PLN" });
    expect(cart.total.amount).toBe(5970 + 150);
    cart = await client.applyCoupon(cart.id, "witaj10"); // Medusa codes are case-sensitive: retried upper-cased
    expect(cart.couponCodes).toEqual(["WITAJ10"]);
    expect(cart.discount.amount).toBe(597);
    expect(cart.total.amount).toBe(5970 - 597 + 150);
  });

  it("shipping: flat + calculated options, locker needs a pickup point sent as shipping method data", async () => {
    const { client, api } = fakeClient();
    const cart = await client.addToCart(undefined, "variant_krzeslo_dab", 1);
    const methods = await client.getShippingMethods(cart.id);
    expect(methods).toEqual([
      { id: "so_kurier", label: "Kurier InPost", price: { amount: 1999, currency: "PLN" }, requiresPickupPoint: false, etaDays: [1, 2] },
      { id: "so_paczkomat", label: "Paczkomat InPost", price: { amount: 1499, currency: "PLN" }, requiresPickupPoint: true, etaDays: [1, 2] },
      { id: "so_odbior", label: "Odbiór osobisty", price: { amount: 0, currency: "PLN" }, requiresPickupPoint: false },
      { id: "so_dpd", label: "Kurier DPD", price: { amount: 2150, currency: "PLN" }, requiresPickupPoint: false },
    ]);
    expect(api.calls).toContain("POST /store/shipping-options/so_dpd/calculate");
    expect(api.calls.filter((c) => c.startsWith("GET /store/shipping-options")).every((c) => c.includes("fields=%2Bmetadata"))).toBe(true);
    const points = await client.searchPickupPoints({ methodId: "so_paczkomat", text: "Kraków" });
    expect(points.map((p) => p.id)).toEqual(["DEMO01M", "DEMO02M"]);
    expect(await client.searchPickupPoints({ methodId: "so_unknown", text: "Kraków" })).toEqual([]);
    const after = await client.setShipping(cart.id, "so_paczkomat", "DEMO01M");
    expect(after.shipping).toEqual({ amount: 1499, currency: "PLN" });
    expect(api.carts.get(cart.id)!.shipping!.data).toEqual({ pickup_point_id: "DEMO01M" });
  });

  it("free shipping: price rule above the threshold makes flat options free", async () => {
    const { client } = fakeClient();
    const cart = await client.addToCart(undefined, "variant_stol", 1);
    const methods = await client.getShippingMethods(cart.id);
    expect(methods.find((m) => m.id === "so_kurier")!.price.amount).toBe(0);
    const after = await client.setShipping(cart.id, "so_kurier");
    expect(after.shipping).toEqual({ amount: 0, currency: "PLN" });
    expect(after.total.amount).toBe(199000);
  });

  it("checkout: manual provider completes the cart; metadata carries consents, invoice and pickup point", async () => {
    const { client, api } = fakeClient();
    const cart = await client.addToCart(undefined, "variant_krzeslo_dab", 1);
    expect(await client.getPaymentMethods(cart.id)).toEqual([
      { id: "pp_system_default", label: "Przelew tradycyjny", kind: "offline" },
      { id: "pp_przelewy24_przelewy24", label: "Przelewy24", kind: "redirect" },
    ]);
    const res = await client.startCheckout(cart.id, { ...checkoutInput, shippingMethodId: "so_paczkomat", pickupPointId: "DEMO03A" });
    expect(res).toEqual({ kind: "next-step", step: "confirmation", orderId: api.orders[0]!.id });
    expect(api.orders[0]).toMatchObject({
      email: "jan@example.com",
      shippingData: { pickup_point_id: "DEMO03A" },
      metadata: { ecomm_consents: { terms: true, marketing: true }, ecomm_invoice: { nip: "5260250274", company_name: "Pracownia Las sp. z o.o." }, ecomm_pickup_point_id: "DEMO03A" },
    });
    expect(api.carts.get(cart.id)!.shippingAddress).toMatchObject({ address_1: "ul. Prosta 1", postal_code: "00-001", country_code: "pl", company: "Pracownia Las sp. z o.o." });
  });

  it("checkout: redirect provider returns the session's redirect_url and leaves the cart open", async () => {
    const { client, api } = fakeClient();
    const cart = await client.addToCart(undefined, "variant_krzeslo_dab", 1);
    const res = await client.startCheckout(cart.id, { ...checkoutInput, paymentMethodId: "pp_przelewy24_przelewy24" });
    expect(res.kind).toBe("redirect");
    expect(res.kind === "redirect" && res.url).toMatch(/^https:\/\/sandbox\.przelewy24\.pl\/trnRequest\/FAKE-payses_/);
    expect(api.orders).toEqual([]);
    expect(api.calls.some((c) => c.endsWith("/complete"))).toBe(false);
    await expect(client.startCheckout(cart.id, { ...checkoutInput, consents: { terms: false, marketing: false } })).rejects.toThrow(/Terms/);
    await expect(client.startCheckout(cart.id, { ...checkoutInput, shippingMethodId: "so_nope" })).rejects.toThrow(/not available/);
  });

  it("accounts: login hands the JWT to onAuthToken; reads use authToken; register creates identity + customer", async () => {
    const tokens: (string | null)[] = [];
    let session: string | null = null;
    const { client } = fakeClient({ authToken: () => session, onAuthToken: (t) => void tokens.push(t) });
    expect(await client.getCustomer()).toBeNull();
    expect(await client.listOrders()).toEqual([]);
    expect(await client.login("anna@example.com", "zle-haslo")).toBeNull();
    expect(await client.login("anna@example.com", "tajne123")).toEqual({ id: "cus_anna", email: "anna@example.com", firstName: "Anna", lastName: "Nowak" });
    session = tokens.at(-1)!;
    expect(await client.getCustomer()).toMatchObject({ id: "cus_anna" });

    const cart = await client.addToCart(undefined, "variant_krzeslo_dab", 1);
    await client.startCheckout(cart.id, { ...checkoutInput, email: "anna@example.com" });
    const orders = await client.listOrders();
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ number: "1001", status: "pending", total: { amount: 89000 + 1999, currency: "PLN" } });

    const created = await client.register({ email: "nowy@example.com", password: "haslo123", firstName: "Piotr", lastName: "Zieliński" });
    expect(created).toMatchObject({ email: "nowy@example.com", firstName: "Piotr", lastName: "Zieliński" });
    session = tokens.at(-1)!;
    expect(await client.getCustomer()).toMatchObject({ id: created.id });
    await expect(client.register({ email: "nowy@example.com", password: "x", firstName: "A", lastName: "B" })).rejects.toBeInstanceOf(MedusaApiError);
  });

  it("content: Medusa has no CMS - pages null, posts empty", async () => {
    const { client } = fakeClient();
    expect(await client.getPage("regulamin")).toBeNull();
    expect(await client.listPosts(3)).toEqual([]);
  });

  it("caches region and categories for cacheTtlMs", async () => {
    let now = 0;
    const { client, api } = fakeClient({ now: () => now, cacheTtlMs: 1000 });
    await client.listCategories();
    await client.listProducts({});
    await client.listCategories();
    const count = (p: string) => api.calls.filter((c) => c.startsWith(`GET ${p}`)).length;
    expect(count("/store/regions")).toBe(1);
    expect(count("/store/product-categories")).toBe(1);
    now = 5000;
    await client.listCategories();
    expect(count("/store/product-categories")).toBe(2);
  });

  it("is deterministic: identical inputs give identical outputs", async () => {
    const run = async () => {
      const { client } = fakeClient();
      return JSON.stringify([await client.listProducts({ pageSize: 50 }), await client.getFacets({}), await client.getProduct("komoda-fala"), await client.addToCart(undefined, "variant_sok", 2)]);
    };
    expect(await run()).toBe(await run());
  });
});

describe("priceBuckets", () => {
  it("makes up to 5 round half-open ranges", () => {
    expect(priceBuckets([])).toEqual([]);
    expect(priceBuckets([1000, 1000])).toEqual([]);
    expect(priceBuckets([1990, 34900, 89000, 249000])).toEqual([[0, 50000], [50000, 100000], [100000, 150000], [150000, 200000], [200000, 250000]]);
    expect(priceBuckets([1500, 4200])).toEqual([[1000, 2000], [2000, 3000], [3000, 4000], [4000, 5000]]);
  });
});
