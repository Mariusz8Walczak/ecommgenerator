/**
 * Opt-in contract run against a real Medusa v2 backend (no-op by default, so `vitest run` stays offline).
 *   MEDUSA_STORE_API_URL=http://localhost:9000 MEDUSA_PUBLISHABLE_KEY=pk_... npx vitest run packages/commerce-clients/medusa
 * Optional overrides: MEDUSA_COUNTRY (pl), MEDUSA_REGION_ID, MEDUSA_PRODUCT_SLUG, MEDUSA_CATEGORY_SLUG, MEDUSA_VARIANT_ID,
 * MEDUSA_COUPON. Without slug/variant overrides the fixture is discovered from the catalogue (first in-stock product).
 * Note: the checkout cases place real orders (manual payment provider) in that backend.
 */
import { describeCommerceClientContract } from "@ecomm/storefront-kit/contract";
import { describe, it } from "vitest";
import { MedusaCommerceClient } from "./client.js";

const url = process.env["MEDUSA_STORE_API_URL"];
const key = process.env["MEDUSA_PUBLISHABLE_KEY"];

if (url && key) {
  const env = (k: string) => process.env[k] || undefined;
  const client = () =>
    new MedusaCommerceClient({ baseUrl: url, publishableKey: key, countryCode: env("MEDUSA_COUNTRY") ?? "pl", ...(env("MEDUSA_REGION_ID") ? { regionId: env("MEDUSA_REGION_ID")! } : {}) });
  describeCommerceClientContract(`MedusaCommerceClient (live ${url})`, async () => {
    const c = client();
    let slug = env("MEDUSA_PRODUCT_SLUG");
    let category = env("MEDUSA_CATEGORY_SLUG");
    let variant = env("MEDUSA_VARIANT_ID");
    if (!slug || !category || !variant) {
      const cats = await c.listCategories();
      const withProducts = cats.find((x) => x.productCount > 0);
      const page = await c.listProducts({ pageSize: 100, ...(category ?? withProducts ? { category: category ?? withProducts!.slug } : {}) });
      for (const s of page.items) {
        const p = await c.getProduct(s.slug);
        const v = p?.variants.find((x) => x.inStock);
        if (p && v) {
          slug ??= p.slug;
          variant ??= v.id;
          category ??= cats.find((x) => p.categoryIds.includes(x.id))?.slug;
          break;
        }
      }
    }
    if (!slug || !category || !variant) throw new Error("live Medusa catalogue has no in-stock product in a category - run the demo seed");
    return { client: c, knownProductSlug: slug, knownCategorySlug: category, knownVariantId: variant, ...(env("MEDUSA_COUPON") ? { validCouponCode: env("MEDUSA_COUPON")! } : {}) };
  });
} else {
  describe.skip("MedusaCommerceClient (live) - set MEDUSA_STORE_API_URL and MEDUSA_PUBLISHABLE_KEY to run", () => {
    it("skipped", () => {});
  });
}
