import { describe, expect, it } from "vitest";
import { createFurnitureMockClient, furnitureCatalog } from "./index.js";

describe("MockCommerceClient (furniture)", () => {
  it("is deterministic: same fixtures give identical data", async () => {
    const a = JSON.stringify(await createFurnitureMockClient().listProducts({}));
    const b = JSON.stringify(await createFurnitureMockClient().listProducts({}));
    expect(a).toBe(b);
  });

  it("filters by category and option, with facet counts", async () => {
    const c = createFurnitureMockClient();
    const page = await c.listProducts({ category: "stoly", filters: { drewno: ["orzech"] } });
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((p) => p.slug.includes("stol"))).toBe(true);
    const facets = await c.getFacets({ category: "stoly" });
    expect(facets.map((f) => f.code)).toContain("drewno");
  });

  it("sorts by price ascending", async () => {
    const page = await createFurnitureMockClient().listProducts({ sort: "price-asc", pageSize: 50 });
    const prices = page.items.map((p) => p.price.amount);
    expect(prices).toEqual([...prices].sort((x, y) => x - y));
  });

  it("cart: add, update, coupon, free shipping", async () => {
    const c = createFurnitureMockClient();
    const table = furnitureCatalog.products[0]!;
    let cart = await c.addToCart(undefined, table.variants[0]!.id, 1);
    expect(cart.itemCount).toBe(1);
    cart = await c.updateLine(cart.id, cart.lines[0]!.id, 2);
    expect(cart.subtotal.amount).toBe(table.variants[0]!.price.amount * 2);
    cart = await c.applyCoupon(cart.id, "witaj10");
    expect(cart.discount.amount).toBe(Math.round(cart.subtotal.amount * 0.1));
    cart = await c.setShipping(cart.id, "courier");
    expect(cart.shipping?.amount).toBe(0);
  });

  it("every category has products and every product has a unique slug", () => {
    const slugs = new Set(furnitureCatalog.products.map((p) => p.slug));
    expect(slugs.size).toBe(furnitureCatalog.products.length);
    expect(furnitureCatalog.categories.every((c) => c.productCount > 0)).toBe(true);
  });
});

describe("MockCommerceClient (juice)", () => {
  it("adds glass bottle deposits to the cart total and offers only chilled shipping", async () => {
    const { createMockClient, juiceCatalog } = await import("./index.js");
    const c = createMockClient("juice");
    const apple = juiceCatalog.products.find((p) => p.id === "j01")!;
    const bottle = apple.variants.find((v) => v.options["pojemnosc"] === "750ml")!;
    const cart = await c.addToCart(undefined, bottle.id, 2);
    expect(cart.deposits?.amount).toBe(200);
    expect(cart.total.amount).toBe(bottle.price.amount * 2 + 200);
    const methods = await c.getShippingMethods(cart.id);
    expect(methods.some((m) => m.requiresPickupPoint)).toBe(false);
  });

  it("every juice with ingredients exposes mandatory food information", async () => {
    const { juiceCatalog } = await import("./index.js");
    for (const p of juiceCatalog.products.filter((x) => x.foodInfo)) {
      expect(p.foodInfo!.nutrition.length).toBeGreaterThanOrEqual(7);
      expect(p.foodInfo!.producer).not.toBe("");
    }
  });
});
