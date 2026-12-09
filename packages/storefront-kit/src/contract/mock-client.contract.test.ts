import { describeCommerceClientContract } from "./commerce-client.contract.spec.js";
import { createFurnitureMockClient, furnitureCatalog } from "../mock/index.js";

describeCommerceClientContract("MockCommerceClient (furniture)", async () => {
  const product = furnitureCatalog.products.find((p) => p.variants.some((v) => v.inStock))!;
  const category = furnitureCatalog.categories.find((c) => product.categoryIds.includes(c.id))!;
  return {
    client: createFurnitureMockClient(),
    knownProductSlug: product.slug,
    knownCategorySlug: category.slug,
    knownVariantId: product.variants.find((v) => v.inStock)!.id,
    validCouponCode: "WITAJ10",
  };
});
