import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAPPING as DEFAULTS,
  decimalToMinor,
  decimalToScaled,
  grossMinor,
  metaMinor,
  toCart,
  toPaymentMethod,
  toPlainText,
  toShippingMethod,
  toSummary,
  variantPrices,
} from "./mapping.js";
import type { MedusaCart, MedusaProduct } from "./store-api-types.js";

describe("decimalToMinor (Medusa v2 major units -> grosze, no float drift)", () => {
  it("shifts the decimal point on the string form", () => {
    expect(decimalToMinor(19.9)).toBe(1990); // 19.9 * 100 = 1989.9999999999998 in floats
    expect(decimalToMinor(0.29)).toBe(29); // 0.29 * 100 = 28.999999999999996
    expect(decimalToMinor(459.99)).toBe(45999);
    expect(decimalToMinor(1990)).toBe(199000);
    expect(decimalToMinor("12.5")).toBe(1250);
    expect(decimalToMinor(".05")).toBe(5);
    expect(decimalToMinor("0.050")).toBe(5);
  });
  it("rounds half away from zero exactly at the third decimal", () => {
    expect(decimalToMinor(1.005)).toBe(101); // Math.round(1.005 * 100) gives 100
    expect(decimalToMinor(1.0049)).toBe(100);
    expect(decimalToMinor(3.333)).toBe(333);
    expect(decimalToMinor(33.330000000000005)).toBe(3333);
    expect(decimalToMinor(-2.675)).toBe(-268);
  });
  it("handles exponent notation, big amounts and garbage", () => {
    expect(decimalToMinor(1e-7)).toBe(0);
    expect(decimalToMinor(1.5e3)).toBe(150000);
    expect(decimalToMinor("1234567.89")).toBe(123456789);
    for (const v of [null, undefined, "", "abc", Number.NaN, Number.POSITIVE_INFINITY]) expect(decimalToMinor(v as never)).toBe(0);
    expect(decimalToScaled(12.3456789, 6)).toBe(12345679);
  });
});

describe("grossMinor", () => {
  it("keeps tax-inclusive amounts, adds VAT to net amounts with one rounding", () => {
    expect(grossMinor(19.9, true, [{ rate: 23 }])).toBe(1990);
    expect(grossMinor(100, false, [{ rate: 23 }])).toBe(12300);
    expect(grossMinor(16.18, false, [{ rate: 23 }])).toBe(1990); // 16.18 * 1.23 = 19.9014
    expect(grossMinor(10, false, [])).toBe(1000);
    expect(grossMinor(10, undefined, [{ rate: 23 }])).toBe(1000);
  });
});

describe("metadata", () => {
  it("reads minor units from numbers and numeric strings (admin stores strings)", () => {
    expect(metaMinor({ a: "229000" }, "a")).toBe(229000);
    expect(metaMinor({ a: 50 }, "a")).toBe(50);
    expect(metaMinor({ a: "" }, "a")).toBeUndefined();
    expect(metaMinor({ a: "abc" }, "a")).toBeUndefined();
    expect(metaMinor(null, "a")).toBeUndefined();
  });
});

describe("toPlainText", () => {
  it("normalises HTML imports to paragraphs", () => {
    expect(toPlainText("<p>Stół &amp; ława</p><p>Linia 2<br>linia 3</p>")).toBe("Stół & ława\n\nLinia 2\nlinia 3");
    expect(toPlainText("Zwykły tekst")).toBe("Zwykły tekst");
    expect(toPlainText(null)).toBe("");
  });
});

describe("variantPrices", () => {
  it("prefers *_with_tax amounts; compareAt only when the original is higher", () => {
    const v = { id: "v", title: null, sku: null, calculated_price: { currency_code: "pln", calculated_amount: 100, original_amount: 120, calculated_amount_with_tax: 123, original_amount_with_tax: 147.6 } };
    expect(variantPrices(v, "pln")).toEqual({ price: { amount: 12300, currency: "PLN" }, compareAtPrice: { amount: 14760, currency: "PLN" } });
    const plain = { ...v, calculated_price: { currency_code: "pln", calculated_amount: 50, original_amount: 50 } };
    expect(variantPrices(plain, "pln")).toEqual({ price: { amount: 5000, currency: "PLN" } });
    expect(variantPrices({ ...v, calculated_price: null }, "eur")).toEqual({ price: { amount: 0, currency: "EUR" } });
  });
});

const product: MedusaProduct = {
  id: "prod_1", title: "Stół", handle: "stol", subtitle: null, description: null, thumbnail: "https://x/stol.jpg",
  images: [], options: [{ id: "opt_1", title: "Default option", values: [{ id: "ov", value: "Default option value" }] }],
  variants: [{ id: "var_1", title: "Default variant", sku: "S", manage_inventory: true, allow_backorder: false, inventory_quantity: 0, options: [{ id: "ov", value: "Default option value", option_id: "opt_1" }], calculated_price: { currency_code: "pln", calculated_amount: 10, original_amount: 10 }, metadata: { ecomm_lowest_price_30d: 900 } }],
};

describe("toSummary", () => {
  it("thumbnail fallback image, stock from inventory, no Omnibus price without a promotion", () => {
    const s = toSummary(product, "pln");
    expect(s).toEqual({ id: "prod_1", slug: "stol", name: "Stół", images: [{ src: "https://x/stol.jpg", alt: "Stół", width: 1200, height: 1200 }], price: { amount: 1000, currency: "PLN" }, badges: [], swatches: [], inStock: false });
  });
  it("backorders and unmanaged inventory count as in stock; no price = not purchasable", () => {
    const v = product.variants![0]!;
    expect(toSummary({ ...product, variants: [{ ...v, allow_backorder: true }] }, "pln").quickAddVariantId).toBe("var_1");
    expect(toSummary({ ...product, variants: [{ ...v, manage_inventory: false }] }, "pln").inStock).toBe(true);
    expect(toSummary({ ...product, variants: [{ ...v, manage_inventory: false, calculated_price: null }] }, "pln").inStock).toBe(false);
  });
});

const cart: MedusaCart = {
  id: "cart_1", region_id: "reg", currency_code: "pln", total: 109.67, original_shipping_total: 14.99, shipping_total: 14.99,
  items: [
    { id: "li_1", title: "Sok", thumbnail: null, quantity: 3, unit_price: 19.9, is_tax_inclusive: true, variant_id: "v1", product_id: "p1", product_handle: "sok", product_title: "Sok", variant_title: "Default variant", tax_lines: [{ rate: 8 }], adjustments: [{ id: "a", amount: 5.97 }] },
    { id: "li_2", title: "Kubek", thumbnail: "https://x/k.jpg", quantity: 1, unit_price: 40.65, is_tax_inclusive: false, variant_id: "v2", product_id: "p2", product_handle: "kubek", product_title: "Kubek", variant_title: "Biały / L", tax_lines: [{ rate: 23 }] },
    { id: "li_3", title: "Kaucja", thumbnail: null, quantity: 3, unit_price: 0.5, is_tax_inclusive: true, variant_id: null, product_id: null, metadata: { ecomm_kind: "deposit" } },
  ],
  promotions: [{ id: "promo", code: "WITAJ10", is_automatic: false }, { id: "auto", code: null, is_automatic: true }],
  shipping_methods: [{ shipping_option_id: "so", amount: 14.99, is_tax_inclusive: true }],
};

describe("toCart", () => {
  it("gross lines, deposits apart, discount derived from Medusa total so the identity holds", () => {
    const c = toCart(cart);
    expect(c.lines.map((l) => [l.id, l.unitPrice.amount, l.total.amount, l.optionsLabel])).toEqual([
      ["li_1", 1990, 5970, ""],
      ["li_2", 5000, 5000, "Biały, L"], // 40.65 net + 23% = 49.9995 -> 50.00
    ]);
    expect(c.subtotal.amount).toBe(10970);
    expect(c.deposits).toEqual({ amount: 150, currency: "PLN" });
    expect(c.shipping).toEqual({ amount: 1499, currency: "PLN" });
    expect(c.total.amount).toBe(10967);
    expect(c.discount.amount).toBe(10970 + 1499 + 150 - 10967);
    expect(c.couponCodes).toEqual(["WITAJ10"]);
    expect(c.itemCount).toBe(4);
  });
  it("no promotions: discount 0 and the total is the plain sum (no rounding residue)", () => {
    const c = toCart({ ...cart, promotions: [], items: cart.items!.map((i) => ({ ...i, adjustments: [] })), total: 126.18 });
    expect(c.discount.amount).toBe(0);
    expect(c.total.amount).toBe(10970 + 1499 + 150);
  });
  it("no shipping method -> no shipping amount", () => {
    expect(toCart({ ...cart, shipping_methods: [] }).shipping).toBeUndefined();
  });
});

describe("shipping and payment", () => {
  it("pickup point flag from metadata (string or boolean, ecomm_ prefix or not) or provider id", () => {
    const base = { id: "so", name: "Paczkomat", price_type: "flat" as const, amount: 12.3 };
    expect(toShippingMethod({ ...base, metadata: { ecomm_requires_pickup_point: "true" } }, "pln").requiresPickupPoint).toBe(true);
    expect(toShippingMethod({ ...base, metadata: { requires_pickup_point: true } }, "pln").requiresPickupPoint).toBe(true);
    expect(toShippingMethod({ ...base, provider_id: "inpost_inpost" }, "pln", { ...DEFAULTS, pickupPointProviderIds: ["inpost_inpost"] }).requiresPickupPoint).toBe(true);
    expect(toShippingMethod({ ...base, metadata: null }, "pln")).toEqual({ id: "so", label: "Paczkomat", price: { amount: 1230, currency: "PLN" }, requiresPickupPoint: false });
  });
  it("payment provider ids get labels and kinds; overrides win", () => {
    expect(toPaymentMethod("pp_system_default")).toEqual({ id: "pp_system_default", label: "Przelew tradycyjny", kind: "offline" });
    expect(toPaymentMethod("pp_payu_payu")).toEqual({ id: "pp_payu_payu", label: "PayU", kind: "redirect" });
    expect(toPaymentMethod("pp_custom_x")).toEqual({ id: "pp_custom_x", label: "pp_custom_x", kind: "redirect" });
    expect(toPaymentMethod("pp_system_default", { ...DEFAULTS, paymentMethods: { pp_system_default: { label: "Płatność przy odbiorze", kind: "on-delivery" } } })).toEqual({ id: "pp_system_default", label: "Płatność przy odbiorze", kind: "on-delivery" });
  });
});
