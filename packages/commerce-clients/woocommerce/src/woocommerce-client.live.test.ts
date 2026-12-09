/**
 * Opt-in contract run against a real WooCommerce Store API (no-op by default, so `vitest run` stays offline).
 *   WOO_STORE_API_URL=http://localhost:8088 npx vitest run packages/commerce-clients/woocommerce
 * Accepts the site URL or the full .../wp-json/wc/store/v1 URL. Optional overrides:
 *   WOO_PRODUCT_SLUG (krzeslo-luk), WOO_CATEGORY_SLUG (krzesla), WOO_VARIANT_ID (14), WOO_COUPON (witaj10).
 * Note: the checkout case places a real (on-hold, bacs) order in that shop.
 */
import { describeCommerceClientContract } from "@ecomm/storefront-kit/contract";
import { describe, it } from "vitest";
import { WooCommerceClient } from "./client.js";

const url = process.env["WOO_STORE_API_URL"];

if (url) {
  const baseUrl = url.replace(/\/wp-json\/wc\/store\/v1\/?$/, "");
  describeCommerceClientContract(`WooCommerceClient (live ${baseUrl})`, async () => ({
    client: new WooCommerceClient({ baseUrl }),
    knownProductSlug: process.env["WOO_PRODUCT_SLUG"] ?? "krzeslo-luk",
    knownCategorySlug: process.env["WOO_CATEGORY_SLUG"] ?? "krzesla",
    knownVariantId: process.env["WOO_VARIANT_ID"] ?? "14",
    validCouponCode: process.env["WOO_COUPON"] ?? "witaj10",
  }));
} else {
  describe.skip("WooCommerceClient (live) - set WOO_STORE_API_URL to run", () => {
    it("skipped", () => {});
  });
}
