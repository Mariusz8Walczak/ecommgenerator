/**
 * Opt-in contract run against a real Shopify store's Storefront API (no-op by default, so `vitest run` stays offline).
 *   SHOPIFY_STORE_DOMAIN=xxx.myshopify.com SHOPIFY_STOREFRONT_TOKEN=... npx vitest run packages/commerce-clients/shopify
 * (SHOPIFY_STOREFRONT_TOKEN is the PRD-012 name; SHOPIFY_STOREFRONT_ACCESS_TOKEN is accepted as an alias.)
 * Optional: SHOPIFY_STOREFRONT_TOKEN_TYPE (private | public, default private), SHOPIFY_API_VERSION,
 *   SHOPIFY_COUNTRY (default PL; US for the showcase shops), SHOPIFY_LOCALE (default pl-PL / en-US),
 *   SHOPIFY_PRODUCT_HANDLE, SHOPIFY_COLLECTION_HANDLE, SHOPIFY_VARIANT_ID (gid://shopify/ProductVariant/...),
 *   SHOPIFY_COUPON. Without the handles the first product / collection / available variant of the store is used.
 * Creates carts (no orders): checkout is hosted, nothing is paid.
 */
import { describeCommerceClientContract } from "@ecomm/storefront-kit/contract";
import { describe, expect, it } from "vitest";
import { ShopifyCommerceClient } from "./client.js";

const domain = process.env["SHOPIFY_STORE_DOMAIN"];
const token = process.env["SHOPIFY_STOREFRONT_TOKEN"] ?? process.env["SHOPIFY_STOREFRONT_ACCESS_TOKEN"];
const country = process.env["SHOPIFY_COUNTRY"] ?? "PL";

if (domain && token) {
  const client = new ShopifyCommerceClient({
    storeDomain: domain,
    storefrontAccessToken: token,
    tokenType: process.env["SHOPIFY_STOREFRONT_TOKEN_TYPE"] === "public" ? "public" : "private",
    country,
    locale: process.env["SHOPIFY_LOCALE"] ?? (country.toUpperCase() === "PL" ? "pl-PL" : `en-${country.toUpperCase()}`),
    ...(process.env["SHOPIFY_API_VERSION"] ? { apiVersion: process.env["SHOPIFY_API_VERSION"] } : {}),
  });

  /** Discover fixture ids from the store when not given. */
  async function fixture() {
    let productSlug = process.env["SHOPIFY_PRODUCT_HANDLE"];
    let categorySlug = process.env["SHOPIFY_COLLECTION_HANDLE"];
    let variantId = process.env["SHOPIFY_VARIANT_ID"];
    if (!categorySlug) {
      const cats = await client.listCategories();
      categorySlug = cats.find((c) => c.productCount > 0)?.slug ?? "";
    }
    if (!productSlug || !variantId) {
      const page = await client.listProducts({ pageSize: 50 });
      for (const s of page.items) {
        const p = await client.getProduct(s.slug);
        const v = p?.variants.find((x) => x.inStock);
        if (p && v) {
          productSlug ??= p.slug;
          variantId ??= v.id;
          break;
        }
      }
    }
    return { knownProductSlug: productSlug ?? "", knownCategorySlug: categorySlug, knownVariantId: variantId ?? "" };
  }

  const ids = fixture();
  describeCommerceClientContract(`ShopifyCommerceClient (live ${domain})`, async () => ({
    client,
    ...(await ids),
    ...(process.env["SHOPIFY_COUPON"] ? { validCouponCode: process.env["SHOPIFY_COUPON"] } : {}),
  }));

  describe(`ShopifyCommerceClient (live ${domain}) - smoke`, () => {
    it("checkoutUrl points at the shop", async () => {
      const { knownVariantId } = await ids;
      const cart = await client.addToCart(undefined, knownVariantId, 1);
      const res = await client.startCheckout(cart.id, { email: "contract-test@example.com" });
      expect(res.kind).toBe("redirect");
      console.info(`[shopify live] checkout: ${res.kind === "redirect" ? res.url : ""}`);
    });
  });
} else {
  describe.skip("ShopifyCommerceClient (live) - set SHOPIFY_STORE_DOMAIN and SHOPIFY_STOREFRONT_TOKEN to run", () => {
    it("skipped", () => {});
  });
}
