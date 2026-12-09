/**
 * Shared contract tests for every CommerceClient implementation (PRD-011 FR-011-02).
 *
 * Usage (in a *.test.ts file of the platform client):
 *
 *   describeCommerceClientContract("WooCommerceClient", async () => ({
 *     client, knownProductSlug: "stol-debowy", knownCategorySlug: "stoly", knownVariantId: "101",
 *   }));
 *
 * The suite asserts interface semantics, not catalogue content: any fixture that has at least one
 * category, one product reachable by slug and one in-stock variant must pass. Checkout cases branch on
 * `capabilities.checkout`: "headless" clients are tested for shipping/payment/pickup points and order placement,
 * "hosted" clients (Shopify) for a https redirect to the platform checkout built from the cart. Runs without network:
 * platform clients are wired to recorded/fake API responses.
 *
 * Named *.spec.ts on purpose: the generator does not vendor test files into shop repos (generator-core
 * fsutil TEST_FILE), and shops have no vitest. Vitest itself only collects *.test.ts, so this module is
 * never run on its own - only through describeCommerceClientContract() calls.
 */
import { describe, expect, it } from "vitest";
import type { CheckoutInput, CommerceClient } from "../client.js";
import type { Cart, Money, ProductSummary } from "../types.js";
import { RECOMMENDATION_INTENTS } from "../recommendations.js";

export interface CommerceClientContractFixture {
  client: CommerceClient;
  /** Slug of a published product. */
  knownProductSlug: string;
  /** Slug of a category that has at least one product. */
  knownCategorySlug: string;
  /** Id of an in-stock, purchasable variant (simple product id on platforms without variants). */
  knownVariantId: string;
  /** Optional coupon code that gives a non-zero discount on a cart with `knownVariantId`. */
  validCouponCode?: string;
}

export type CommerceClientContractFactory = () => Promise<CommerceClientContractFixture>;

const UNKNOWN = "__contract-unknown-slug__";

/** What a storefront knows before a hosted checkout: contact data only (no shipping/payment ids). */
const HOSTED_INPUT: CheckoutInput = {
  email: "jan.kowalski@example.com",
  firstName: "Jan",
  lastName: "Kowalski",
  phone: "+48500100200",
  address: { street: "", postcode: "", city: "", country: "PL" },
  shippingMethodId: "",
  paymentMethodId: "",
  consents: { terms: true, marketing: false },
};

function expectMoney(m: Money | undefined, label: string): asserts m is Money {
  expect(m, `${label} is Money`).toBeDefined();
  expect(Number.isInteger(m!.amount), `${label}.amount is an integer in minor units (got ${m!.amount})`).toBe(true);
  expect(m!.currency, `${label}.currency is an ISO 4217 code`).toMatch(/^[A-Z]{3}$/);
}

/** total = subtotal - discount + shipping + deposits, all in one currency. */
function expectCartMath(cart: Cart): void {
  expectMoney(cart.subtotal, "cart.subtotal");
  expectMoney(cart.discount, "cart.discount");
  expectMoney(cart.total, "cart.total");
  const currency = cart.total.currency;
  for (const m of [cart.subtotal, cart.discount, cart.shipping, cart.deposits]) if (m) expect(m.currency).toBe(currency);
  for (const l of cart.lines) {
    expectMoney(l.unitPrice, `line ${l.id} unitPrice`);
    expectMoney(l.total, `line ${l.id} total`);
    expect(l.total.amount, `line ${l.id} total = unitPrice x quantity`).toBe(l.unitPrice.amount * l.quantity);
  }
  expect(cart.subtotal.amount, "subtotal = sum of line totals").toBe(cart.lines.reduce((s, l) => s + l.total.amount, 0));
  expect(cart.itemCount, "itemCount = sum of quantities").toBe(cart.lines.reduce((s, l) => s + l.quantity, 0));
  expect(cart.discount.amount).toBeGreaterThanOrEqual(0);
  expect(cart.total.amount, "total = subtotal - discount + shipping + deposits").toBe(
    cart.subtotal.amount - cart.discount.amount + (cart.shipping?.amount ?? 0) + (cart.deposits?.amount ?? 0),
  );
}

function expectSummary(s: ProductSummary): void {
  expect(s.id).not.toBe("");
  expect(s.slug).not.toBe("");
  expect(s.name).not.toBe("");
  expectMoney(s.price, `summary ${s.slug} price`);
  if (s.compareAtPrice) expectMoney(s.compareAtPrice, `summary ${s.slug} compareAtPrice`);
  if (s.lowestPrice30d) expectMoney(s.lowestPrice30d, `summary ${s.slug} lowestPrice30d`);
  expect(Array.isArray(s.images)).toBe(true);
  expect(Array.isArray(s.badges)).toBe(true);
  expect(Array.isArray(s.swatches)).toBe(true);
  expect(typeof s.inStock).toBe("boolean");
}

export function describeCommerceClientContract(name: string, factory: CommerceClientContractFactory): void {
  describe(`CommerceClient contract: ${name}`, () => {
    it("declares platform and a complete capabilities object", async () => {
      const { client } = await factory();
      expect(typeof client.platform).toBe("string");
      expect(client.platform).not.toBe("");
      const c = client.capabilities;
      for (const key of ["wishlist", "compare", "reviews", "coupons", "customerAccounts", "b2bPrices"] as const) {
        expect(typeof c[key], `capabilities.${key}`).toBe("boolean");
      }
      expect(["headless", "hosted"]).toContain(c.checkout);
    });

    it("lists categories with unique ids and slugs; unknown slug gives null", async () => {
      const { client, knownCategorySlug } = await factory();
      const cats = await client.listCategories();
      expect(cats.length).toBeGreaterThan(0);
      expect(new Set(cats.map((c) => c.slug)).size).toBe(cats.length);
      expect(new Set(cats.map((c) => c.id)).size).toBe(cats.length);
      for (const c of cats) {
        expect(c.name).not.toBe("");
        expect(Number.isInteger(c.productCount)).toBe(true);
        if (c.parentId !== undefined) expect(cats.some((p) => p.id === c.parentId), `parent of ${c.slug} is listed`).toBe(true);
      }
      expect((await client.getCategory(knownCategorySlug))?.slug).toBe(knownCategorySlug);
      expect(await client.getCategory(UNKNOWN)).toBeNull();
    });

    it("paginates listProducts with consistent totals", async () => {
      const { client } = await factory();
      const pageSize = 2;
      const first = await client.listProducts({ pageSize });
      expect(first.page).toBe(1);
      expect(first.pageSize).toBe(pageSize);
      expect(first.items.length).toBeLessThanOrEqual(pageSize);
      expect(first.total).toBeGreaterThan(0);
      expect(first.pageCount).toBe(Math.max(1, Math.ceil(first.total / pageSize)));
      const seen = new Set<string>();
      for (let page = 1; page <= first.pageCount; page++) {
        const p = page === 1 ? first : await client.listProducts({ pageSize, page });
        expect(p.total).toBe(first.total);
        if (page < first.pageCount) expect(p.items.length).toBe(pageSize);
        for (const s of p.items) {
          expectSummary(s);
          expect(seen.has(s.id), `product ${s.id} appears on one page only`).toBe(false);
          seen.add(s.id);
        }
      }
      expect(seen.size).toBe(first.total);
    });

    it("filters listProducts by category and search without throwing", async () => {
      const { client, knownCategorySlug } = await factory();
      const all = await client.listProducts({ pageSize: 100 });
      const inCat = await client.listProducts({ category: knownCategorySlug, pageSize: 100 });
      expect(inCat.total).toBeGreaterThan(0);
      expect(inCat.total).toBeLessThanOrEqual(all.total);
      const none = await client.listProducts({ search: "zzzz-no-such-product-zzzz" });
      expect(none.total).toBe(0);
      expect(none.items).toEqual([]);
      expect(none.pageCount).toBe(1);
      const sorted = await client.listProducts({ sort: "price-asc", pageSize: 100 });
      const prices = sorted.items.map((p) => p.price.amount);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
    });

    it("getProduct by slug returns variants priced in minor units; unknown slug gives null", async () => {
      const { client, knownProductSlug } = await factory();
      const p = await client.getProduct(knownProductSlug);
      expect(p).not.toBeNull();
      expect(p!.slug).toBe(knownProductSlug);
      expect(p!.variants.length).toBeGreaterThan(0);
      expect(new Set(p!.variants.map((v) => v.id)).size).toBe(p!.variants.length);
      const optionCodes = new Set(p!.options.map((o) => o.code));
      for (const v of p!.variants) {
        expectMoney(v.price, `variant ${v.id} price`);
        expect(v.price.amount).toBeGreaterThanOrEqual(0);
        if (v.compareAtPrice) expectMoney(v.compareAtPrice, `variant ${v.id} compareAtPrice`);
        if (v.lowestPrice30d) expectMoney(v.lowestPrice30d, `variant ${v.id} lowestPrice30d`);
        if (v.deposit) expectMoney(v.deposit, `variant ${v.id} deposit`);
        expect(typeof v.inStock).toBe("boolean");
        for (const [code, value] of Object.entries(v.options)) {
          expect(optionCodes.has(code), `variant option ${code} is declared on the product`).toBe(true);
          const opt = p!.options.find((o) => o.code === code)!;
          expect(opt.values.some((x) => x.value === value), `value ${code}=${value} is declared`).toBe(true);
        }
      }
      expect(await client.getProduct(UNKNOWN)).toBeNull();
    });

    it("getProductsByIds preserves requested order and drops unknown ids", async () => {
      const { client } = await factory();
      const page = await client.listProducts({ pageSize: 100 });
      expect(page.items.length).toBeGreaterThan(1);
      const [a, b] = [page.items[0]!.id, page.items[page.items.length - 1]!.id];
      const got = await client.getProductsByIds([b, "999999999", a]);
      expect(got.map((s) => s.id)).toEqual([b, a]);
      got.forEach(expectSummary);
      expect(await client.getProductsByIds([])).toEqual([]);
    });

    it("getFacets returns well-formed facets", async () => {
      const { client, knownCategorySlug } = await factory();
      for (const q of [{}, { category: knownCategorySlug }]) {
        const facets = await client.getFacets(q);
        expect(new Set(facets.map((f) => f.code)).size).toBe(facets.length);
        for (const f of facets) {
          expect(["list", "swatch", "price-range"]).toContain(f.type);
          for (const v of f.values) {
            expect(Number.isInteger(v.count)).toBe(true);
            expect(v.count).toBeGreaterThanOrEqual(0);
          }
        }
      }
    });

    it("cart: add, persist, update, merge, remove with consistent totals", async () => {
      const { client, knownVariantId } = await factory();
      const empty = await client.getCart();
      expect(empty.id).not.toBe("");
      expect(empty.lines).toEqual([]);
      expect(empty.itemCount).toBe(0);
      expectCartMath(empty);

      let cart = await client.addToCart(undefined, knownVariantId, 2);
      const cartId = cart.id;
      expect(cartId).not.toBe("");
      expect(cart.lines).toHaveLength(1);
      expect(cart.lines[0]!.variantId).toBe(knownVariantId);
      expect(cart.lines[0]!.quantity).toBe(2);
      expectCartMath(cart);

      const reloaded = await client.getCart(cartId);
      expect(reloaded.id).toBe(cartId);
      expect(reloaded.lines.map((l) => [l.id, l.quantity])).toEqual(cart.lines.map((l) => [l.id, l.quantity]));

      cart = await client.updateLine(cartId, cart.lines[0]!.id, 3);
      expect(cart.lines[0]!.quantity).toBe(3);
      expectCartMath(cart);

      cart = await client.addToCart(cartId, knownVariantId, 1);
      expect(cart.lines, "same variant merges into one line").toHaveLength(1);
      expect(cart.lines[0]!.quantity).toBe(4);
      expectCartMath(cart);

      cart = await client.removeLine(cartId, cart.lines[0]!.id);
      expect(cart.lines).toEqual([]);
      expect(cart.subtotal.amount).toBe(0);
      expectCartMath(cart);
    });

    it("cart: unknown cart id does not throw", async () => {
      const { client } = await factory();
      const cart = await client.getCart("__contract-unknown-cart__");
      expect(cart.lines).toEqual([]);
    });

    it("cart: coupons apply a discount, unknown codes are ignored", async () => {
      const { client, knownVariantId, validCouponCode } = await factory();
      let cart = await client.addToCart(undefined, knownVariantId, 1);
      cart = await client.applyCoupon(cart.id, "NO-SUCH-COUPON-XYZ");
      expect(cart.couponCodes).toEqual([]);
      expect(cart.discount.amount).toBe(0);
      expectCartMath(cart);
      if (!client.capabilities.coupons || !validCouponCode) return;
      cart = await client.applyCoupon(cart.id, validCouponCode);
      expect(cart.couponCodes.map((c) => c.toLowerCase())).toContain(validCouponCode.toLowerCase());
      expect(cart.discount.amount).toBeGreaterThan(0);
      expectCartMath(cart);
    });

    it("shipping and payment methods; setShipping adds shipping to the total", async () => {
      const { client, knownVariantId } = await factory();
      const cart = await client.addToCart(undefined, knownVariantId, 1);
      if (client.capabilities.checkout === "hosted") {
        // Hosted checkout: shipping and payment are chosen on the platform's checkout page; lists may be empty.
        expect(await client.getShippingMethods(cart.id)).toBeInstanceOf(Array);
        expect(await client.getPaymentMethods(cart.id)).toBeInstanceOf(Array);
        return;
      }
      const methods = await client.getShippingMethods(cart.id);
      expect(methods.length).toBeGreaterThan(0);
      expect(new Set(methods.map((m) => m.id)).size).toBe(methods.length);
      for (const m of methods) {
        expectMoney(m.price, `shipping ${m.id}`);
        expect(typeof m.requiresPickupPoint).toBe("boolean");
      }
      const method = methods.find((m) => !m.requiresPickupPoint) ?? methods[0]!;
      const withShipping = await client.setShipping(cart.id, method.id, undefined);
      expectMoney(withShipping.shipping, "cart.shipping after setShipping");
      expectCartMath(withShipping);

      const payments = await client.getPaymentMethods(cart.id);
      expect(payments.length).toBeGreaterThan(0);
      for (const p of payments) expect(["redirect", "offline", "on-delivery"]).toContain(p.kind);
    });

    it("startCheckout returns a redirect or the next step with an order id", async () => {
      const { client, knownVariantId } = await factory();
      const cart = await client.addToCart(undefined, knownVariantId, 1);
      if (client.capabilities.checkout === "hosted") {
        // Hosted: no shipping/payment ids - the input only prefills the platform checkout.
        const res = await client.startCheckout(cart.id, { ...HOSTED_INPUT });
        expect(res.kind, "hosted checkout redirects to the platform").toBe("redirect");
        if (res.kind === "redirect") expect(res.url).toMatch(/^https:\/\//);
        if (cart.checkoutUrl !== undefined) expect(cart.checkoutUrl, "cart.checkoutUrl is https").toMatch(/^https:\/\//);
        const empty = await client.getCart("__contract-unknown-cart__");
        await expect(client.startCheckout(empty.id, { ...HOSTED_INPUT }), "empty cart cannot be checked out").rejects.toThrow();
        return;
      }
      expect(cart.checkoutUrl, "headless carts have no platform checkoutUrl").toBeUndefined();
      const shipping = (await client.getShippingMethods(cart.id)).find((m) => !m.requiresPickupPoint)!;
      const payment = (await client.getPaymentMethods(cart.id))[0]!;
      await client.setShipping(cart.id, shipping.id);
      const res = await client.startCheckout(cart.id, {
        email: "jan.kowalski@example.com",
        firstName: "Jan",
        lastName: "Kowalski",
        phone: "+48500100200",
        address: { street: "ul. Prosta 1", postcode: "00-001", city: "Warszawa", country: "PL" },
        shippingMethodId: shipping.id,
        paymentMethodId: payment.id,
        consents: { terms: true, marketing: false },
      });
      if (res.kind === "redirect") expect(res.url).toMatch(/^https?:\/\//);
      else expect(res.orderId).not.toBe("");
    });

    it("pickup points: well-formed results for locker methods, none for others, checkout needs a point", async () => {
      const { client, knownVariantId } = await factory();
      const cart = await client.addToCart(undefined, knownVariantId, 1);
      if (client.capabilities.checkout === "hosted") {
        // Hosted: lockers are picked inside the platform checkout (e.g. a Shopify checkout app).
        expect(await client.searchPickupPoints({ methodId: "any", text: "Kraków" })).toBeInstanceOf(Array);
        return;
      }
      const methods = await client.getShippingMethods(cart.id);
      const plain = methods.find((m) => !m.requiresPickupPoint);
      if (plain) expect(await client.searchPickupPoints({ methodId: plain.id, text: "Kraków" })).toEqual([]);
      const locker = methods.find((m) => m.requiresPickupPoint);
      if (!locker) return;
      expect(await client.searchPickupPoints({ methodId: locker.id, text: "" })).toEqual([]);
      const points = await client.searchPickupPoints({ methodId: locker.id, text: "Kraków" });
      expect(points.length).toBeGreaterThan(0);
      expect(points.length).toBeLessThanOrEqual(25);
      for (const p of points) {
        expect(p.id).toMatch(/^[A-Z0-9-]{3,20}$/);
        for (const k of ["name", "street", "postcode", "city"] as const) expect(typeof p[k], k).toBe("string");
        expect(typeof p.open247).toBe("boolean");
      }
      const payment = (await client.getPaymentMethods(cart.id))[0]!;
      const input = {
        email: "jan.kowalski@example.com", firstName: "Jan", lastName: "Kowalski", phone: "+48500100200",
        address: { street: "ul. Prosta 1", postcode: "30-001", city: "Kraków", country: "PL" },
        shippingMethodId: locker.id, paymentMethodId: payment.id, consents: { terms: true, marketing: false },
      };
      await expect(client.startCheckout(cart.id, input)).rejects.toThrow();
      const res = await client.startCheckout(cart.id, { ...input, pickupPointId: points[0]!.id });
      if (res.kind === "redirect") expect(res.url).toMatch(/^https?:\/\//);
      else expect(res.orderId).not.toBe("");
    });

    it("recommendations (PRD-013): capability gates the method; honest source, filtered, bounded results", async () => {
      const { client, knownProductSlug, knownVariantId } = await factory();
      if (!client.capabilities.recommendations) {
        // Optional capability: without it the UI hides the widgets; a client may still expose a harmless method.
        if (client.getRecommendations) {
          const r = await client.getRecommendations({ intent: "related", productId: "__contract-unknown-product__" });
          expect(r.items).toEqual([]);
        }
        return;
      }
      expect(typeof client.getRecommendations, "recommendations: true requires getRecommendations").toBe("function");
      const get = client.getRecommendations!.bind(client);
      const product = (await client.getProduct(knownProductSlug))!;
      for (const intent of RECOMMENDATION_INTENTS) {
        const r = await get({ intent, productId: product.id, limit: 3 });
        expect(r.source, `source of ${intent} follows the intent (FR-013-02)`).toBe(intent);
        expect(r.items.length).toBeLessThanOrEqual(3);
        expect(new Set(r.items.map((s) => s.id)).size).toBe(r.items.length);
        for (const s of r.items) {
          expectSummary(s);
          expect(s.id, "never recommends the product itself").not.toBe(product.id);
          expect(s.inStock, "never recommends unavailable products").toBe(true);
        }
        const unknown = await get({ intent, productId: "__contract-unknown-product__" });
        expect(unknown).toEqual({ items: [], source: intent });
      }
      const cart = await client.addToCart(undefined, knownVariantId, 1);
      const inCart = new Set(cart.lines.map((l) => l.productId));
      for (const intent of ["related", "complementary", "alsoBought"] as const) {
        const fromCart = await get({ intent, cartId: cart.id });
        for (const s of fromCart.items) expect(inCart.has(s.id), `${intent}: cart contents are excluded`).toBe(false);
        const onPdp = await get({ intent, productId: product.id, cartId: cart.id });
        for (const s of onPdp.items) expect(inCart.has(s.id), `${intent}: cart contents are excluded on the product page`).toBe(false);
      }
      expect((await get({ intent: "related", cartId: "__contract-unknown-cart__" })).items).toEqual([]);
    });

    it("addLinesToCart (optional) adds several lines in one call", async () => {
      const { client, knownVariantId } = await factory();
      if (!client.addLinesToCart) return;
      const cart = await client.addLinesToCart(undefined, [{ variantId: knownVariantId, quantity: 2 }]);
      expect(cart.lines.map((l) => [l.variantId, l.quantity])).toEqual([[knownVariantId, 2]]);
      const again = await client.addLinesToCart(cart.id, [{ variantId: knownVariantId, quantity: 1 }]);
      expect(again.id).toBe(cart.id);
      expect(again.lines[0]!.quantity).toBe(3);
      expectCartMath(again);
    });

    it("customer and content reads never throw", async () => {
      const { client } = await factory();
      await expect(client.getCustomer()).resolves.toSatisfy((c: unknown) => c === null || typeof c === "object");
      await expect(client.listOrders()).resolves.toBeInstanceOf(Array);
      expect(await client.getPage(UNKNOWN)).toBeNull();
      const posts = await client.listPosts(2);
      expect(posts.length).toBeLessThanOrEqual(2);
      for (const p of posts) {
        expect(p.slug).not.toBe("");
        expect(p.title).not.toBe("");
      }
    });
  });
}
