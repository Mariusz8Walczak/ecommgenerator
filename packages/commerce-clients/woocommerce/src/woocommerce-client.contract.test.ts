import { describeCommerceClientContract } from "@ecomm/storefront-kit/contract";
import { describe, expect, it } from "vitest";
import { createFakeStoreApi, FAKE_BASE_URL } from "../test/fake-store-api.js";
import { WooCommerceClient } from "./client.js";

function fakeClient() {
  const api = createFakeStoreApi();
  const client = new WooCommerceClient({ baseUrl: FAKE_BASE_URL, fetch: api.fetch, locale: "pl-PL", extensions: { pickupPointMethodIds: ["easypack_parcel_machines"] } });
  return { api, client };
}

describeCommerceClientContract("WooCommerceClient (fake Store API)", async () => ({
  client: fakeClient().client,
  knownProductSlug: "krzeslo-luk",
  knownCategorySlug: "krzesla",
  knownVariantId: "14",
  validCouponCode: "witaj10",
}));

describe("WooCommerceClient (fake Store API) - platform specifics", () => {
  it("maps a variable product: options from pa_ attributes, variant prices from variations", async () => {
    const { client, api } = fakeClient();
    const p = (await client.getProduct("krzeslo-luk"))!;
    expect(p.options).toEqual([
      { code: "drewno", label: "Drewno", display: "button", values: [{ value: "dab", label: "Dąb" }, { value: "orzech", label: "Orzech" }] },
    ]);
    expect(p.variants.map((v) => [v.id, v.options, v.price.amount, v.inStock])).toEqual([
      ["14", { drewno: "dab" }, 89000, true],
      ["15", { drewno: "orzech" }, 99000, true],
    ]);
    expect(api.calls).toContain("GET /wp-json/wc/store/v1/products?type=variation&parent=13&per_page=100&page=1");
  });

  it("reads Omnibus lowest price and deposits from extensions.ecomm", async () => {
    const { client } = fakeClient();
    const table = (await client.getProduct("stol-pien-okragly"))!;
    expect(table.variants[0]).toMatchObject({ id: "12", price: { amount: 199000 }, compareAtPrice: { amount: 249000 }, lowestPrice30d: { amount: 229000, currency: "PLN" } });
    expect(table.badges).toContain("sale");
    const [summary] = await client.getProductsByIds(["12"]);
    expect(summary).toMatchObject({ quickAddVariantId: "12", lowestPrice30d: { amount: 229000 } });

    const juice = (await client.getProduct("sok-jablkowy-750"))!;
    expect(juice.variants[0]!.deposit).toEqual({ amount: 100, currency: "PLN" });
    const cart = await client.addToCart(undefined, "16", 3);
    expect(cart.deposits).toEqual({ amount: 300, currency: "PLN" });
    // deposits are a fee already inside total_price - counted once
    expect(cart.total.amount).toBe(cart.subtotal.amount + 300 + (cart.shipping?.amount ?? 0));
  });

  it("swatch attribute, out-of-stock variation, brand subtitle and rating", async () => {
    const { client } = fakeClient();
    const p = (await client.getProduct("komoda-fala"))!;
    expect(p.options[0]).toMatchObject({ code: "kolor", display: "swatch" });
    expect(p.variants.find((v) => v.options["kolor"] === "grafit")!.inStock).toBe(false);
    expect(p.attributes).toEqual([{ code: "marka", label: "Marka", value: "pracownia-las", valueLabel: "Pracownia Las" }]);
    const [s] = await client.getProductsByIds(["21"]);
    expect(s).toMatchObject({ subtitle: "Pracownia Las", rating: { average: 4.5, count: 2 }, swatches: [{ value: "bialy" }, { value: "grafit" }] });
    expect(s!.quickAddVariantId).toBeUndefined();
  });

  it("filters by attribute and availability, facets count per term", async () => {
    const { client } = fakeClient();
    expect((await client.listProducts({ filters: { drewno: ["orzech"] } })).items.map((p) => p.slug)).toEqual(["krzeslo-luk"]);
    const available = await client.listProducts({ filters: { dostepnosc: ["w-magazynie"] }, pageSize: 50 });
    expect(available.items.map((p) => p.slug)).not.toContain("lampa-kula");
    const facets = await client.getFacets({});
    expect(facets.find((f) => f.code === "drewno")!.values).toEqual([
      { value: "dab", label: "Dąb", count: 2 },
      { value: "orzech", label: "Orzech", count: 1 },
    ]);
    expect(facets.find((f) => f.code === "kolor")).toMatchObject({ type: "swatch", values: [{ value: "bialy", swatch: "#f4f1ea" }, { value: "grafit", swatch: "#3b3d40" }] });
    expect(facets.at(-1)).toEqual({ code: "dostepnosc", label: "Dostępność", type: "list", values: [{ value: "w-magazynie", label: "Dostępne od ręki", count: 4 }] });
  });

  it("cart uses the Cart-Token header as cart id and keeps it across calls", async () => {
    const { client, api } = fakeClient();
    const cart = await client.addToCart(undefined, "15", 1);
    expect(cart.id).toBe("fake-cart-token-1");
    expect(cart.lines[0]).toMatchObject({ variantId: "15", slug: "krzeslo-luk", optionsLabel: "Orzech", unitPrice: { amount: 99000 } });
    await client.getCart(cart.id);
    expect(api.calls.filter((c) => c.startsWith("POST")).map((c) => c.split(" ")[1])).toEqual(["/wp-json/wc/store/v1/cart/add-item"]);
  });

  it("a stale cart token (e.g. cookie from another backend) starts a fresh cart instead of failing", async () => {
    const { client } = fakeClient();
    const cart = await client.addToCart("cart-from-mock-1", "15", 2);
    expect(cart.id).not.toBe("cart-from-mock-1");
    expect(cart.itemCount).toBe(2);
  });

  it("parcel locker rate requires a pickup point and sends it through /cart/extensions", async () => {
    const { client, api } = fakeClient();
    const cart = await client.addToCart(undefined, "14", 1);
    const methods = await client.getShippingMethods(cart.id);
    expect(methods.map((m) => [m.id, m.requiresPickupPoint, m.price.amount])).toEqual([
      ["flat_rate:1", false, 1999 + 460],
      ["easypack_parcel_machines:4", true, 1219 + 280],
      ["local_pickup:2", false, 0],
    ]);
    const after = await client.setShipping(cart.id, "easypack_parcel_machines:4", "WAW01M");
    expect(after.shipping).toEqual({ amount: 1499, currency: "PLN" });
    expect(api.calls).toContain("POST /wp-json/wc/store/v1/cart/extensions");
  });

  it("checkout: offline payment -> confirmation step, gateway -> redirect; extensions carry consents and invoice", async () => {
    const { client, api } = fakeClient();
    const input = {
      email: "jan@example.com", firstName: "Jan", lastName: "Kowalski", phone: "+48500100200",
      address: { street: "ul. Prosta 1", postcode: "00-001", city: "Warszawa", country: "PL" },
      shippingMethodId: "local_pickup:2", paymentMethodId: "bacs", consents: { terms: true, marketing: true },
      invoice: { nip: "5260250274", companyName: "Pracownia Las sp. z o.o." },
    };
    let cart = await client.addToCart(undefined, "14", 1);
    expect(await client.startCheckout(cart.id, input)).toEqual({ kind: "next-step", step: "confirmation", orderId: "101" });
    expect(api.orders[0]!.extensions).toEqual({ ecomm: { consents: { terms: true, marketing: true }, invoice: { nip: "5260250274", company_name: "Pracownia Las sp. z o.o." } } });
    cart = await client.addToCart(undefined, "14", 1);
    expect(await client.startCheckout(cart.id, { ...input, paymentMethodId: "przelewy24" })).toEqual({ kind: "redirect", url: "https://sandbox.przelewy24.pl/trnRequest/FAKE-102" });
    await expect(client.startCheckout(cart.id, { ...input, consents: { terms: false, marketing: false } })).rejects.toThrow(/Terms/);
  });

  it("payment methods get Polish labels and kinds", async () => {
    const { client } = fakeClient();
    const cart = await client.addToCart(undefined, "14", 1);
    expect(await client.getPaymentMethods(cart.id)).toEqual([
      { id: "bacs", label: "Przelew tradycyjny", kind: "offline" },
      { id: "przelewy24", label: "przelewy24", kind: "redirect" },
    ]);
  });

  it("content: WP pages and posts as plain text; accounts degrade without auth", async () => {
    const { client } = fakeClient();
    expect(await client.getPage("regulamin")).toEqual({ slug: "regulamin", title: "Regulamin", body: "§1 Postanowienia ogólne.\n\nSklep prowadzi Pracownia Las." });
    const posts = await client.listPosts(2);
    expect(posts[0]).toEqual({
      slug: "jak-dbac-o-dab", title: "Jak dbać o dąb – poradnik", excerpt: "Olejowosk raz w roku […]", publishedAt: "2026-11-20T09:00:00",
      image: { src: "https://sklep.example.test/wp-content/uploads/2026/11/dab.jpg", alt: "Blat dębowy", width: 1600, height: 900 },
    });
    expect(await client.login("a@b.pl", "x")).toBeNull();
    expect(await client.getCustomer()).toBeNull();
    const authed = new WooCommerceClient({ baseUrl: FAKE_BASE_URL, fetch: createFakeStoreApi().fetch, authHeaders: () => ({ Authorization: "Basic eA==" }) });
    expect(await authed.getCustomer()).toBeNull(); // 401 -> null, never throws
    expect(await client.listOrders()).toEqual([]);
  });

  it("is deterministic: identical inputs give identical outputs", async () => {
    const run = async () => {
      const { client } = fakeClient();
      return JSON.stringify([await client.listProducts({ pageSize: 50 }), await client.getProduct("komoda-fala"), await client.addToCart(undefined, "16", 2)]);
    };
    expect(await run()).toBe(await run());
  });
});
