import { describe, expect, it } from "vitest";
import { attributeCode, htmlToText, toCart, toImage, toMoney, toPaymentMethod, toShippingMethod, toSummary } from "./mapping.js";
import type { StoreCart, StoreProduct, StoreShippingRate } from "./store-api-types.js";

const PLN = { currency_code: "PLN", currency_minor_unit: 2 };

describe("toMoney", () => {
  it("keeps 2-decimal minor units as is", () => {
    expect(toMoney("199000", PLN)).toEqual({ amount: 199000, currency: "PLN" });
  });
  it("rescales other minor units to storefront-kit's 2 decimals", () => {
    expect(toMoney("1025", { currency_code: "JPY", currency_minor_unit: 0 })).toEqual({ amount: 102500, currency: "JPY" });
    expect(toMoney("12345", { currency_code: "KWD", currency_minor_unit: 3 })).toEqual({ amount: 1235, currency: "KWD" });
  });
  it("treats empty, null and garbage as zero", () => {
    expect(toMoney("", PLN).amount).toBe(0);
    expect(toMoney(null, PLN).amount).toBe(0);
    expect(toMoney("abc", PLN).amount).toBe(0);
  });
});

describe("attributes", () => {
  it("global attributes drop the pa_ prefix, custom ones are slugified labels", () => {
    expect(attributeCode({ taxonomy: "pa_drewno", name: "Drewno" })).toBe("drewno");
    expect(attributeCode({ taxonomy: null, name: "Wykończenie blatu" })).toBe("wykonczenie-blatu");
  });
});

describe("htmlToText", () => {
  it("turns paragraphs into blank-line separated text and decodes entities", () => {
    expect(htmlToText("<p>Stół &ndash; dąb</p>\n<p>Linia&nbsp;2<br/>linia 3 &#8222;cytat&#8221;</p>")).toBe("Stół – dąb\n\nLinia 2\nlinia 3 „cytat”");
    expect(htmlToText("")).toBe("");
  });
});

describe("toImage", () => {
  it("takes width from the srcset entry of src", () => {
    const img = { id: 1, src: "https://x/a.jpg", thumbnail: "", srcset: "https://x/a.jpg 800w, https://x/a-300x300.jpg 300w", sizes: "", name: "a.jpg", alt: "" };
    expect(toImage(img, "Stół")).toEqual({ src: "https://x/a.jpg", alt: "Stół", width: 800, height: 800 });
  });
});

const baseProduct: StoreProduct = {
  id: 12, name: "Stół &amp; ława", slug: "stol", parent: 0, type: "simple", variation: "", permalink: "", sku: "S", short_description: "", description: "",
  on_sale: true,
  prices: { ...PLN, currency_symbol: "zł", currency_decimal_separator: ",", currency_thousand_separator: " ", currency_prefix: "", currency_suffix: " zł", price: "199000", regular_price: "249000", sale_price: "199000", price_range: null },
  average_rating: "0", review_count: 0, images: [], categories: [], tags: [], attributes: [], variations: [], has_options: false, is_purchasable: true,
  is_in_stock: true, is_on_backorder: false, low_stock_remaining: null, sold_individually: false,
  extensions: { ecomm: { lowest_price_30d: "229000", deposit: null } },
};

describe("toSummary", () => {
  it("maps sale price, Omnibus lowest price and quick add for simple products", () => {
    expect(toSummary(baseProduct)).toEqual({
      id: "12", slug: "stol", name: "Stół & ława", images: [], price: { amount: 199000, currency: "PLN" },
      compareAtPrice: { amount: 249000, currency: "PLN" }, lowestPrice30d: { amount: 229000, currency: "PLN" },
      badges: ["sale"], swatches: [], inStock: true, quickAddVariantId: "12",
    });
  });
  it("no lowest price when the extension is null; no quick add for out-of-stock", () => {
    const s = toSummary({ ...baseProduct, on_sale: false, is_in_stock: false, extensions: { ecomm: { lowest_price_30d: null, deposit: null } } });
    expect(s.lowestPrice30d).toBeUndefined();
    expect(s.compareAtPrice).toBeUndefined();
    expect(s.quickAddVariantId).toBeUndefined();
  });
  it("ignores a missing extensions namespace", () => {
    expect(toSummary({ ...baseProduct, extensions: {} }).lowestPrice30d).toBeUndefined();
  });
});

const cur = { ...PLN, currency_symbol: "zł", currency_decimal_separator: ",", currency_thousand_separator: " ", currency_prefix: "", currency_suffix: " zł" };

describe("toCart", () => {
  it("shows gross amounts, takes deposits from extensions and total from total_price (live WC 11.3 sample)", () => {
    // Recorded from WooCommerce 11.3.1: 3x juice (deposit 1 zł) + chair, coupon witaj10, courier.
    const cart = {
      items: [
        { key: "k1", id: 16, quantity: 3, name: "Sok jabłkowy 750 ml", sku: "", permalink: "http://localhost:8088/product/sok-jablkowy-750/", images: [], variation: [], item_data: [],
          prices: { ...cur, price: "1900", regular_price: "1900", sale_price: "1900", price_range: null },
          totals: { ...cur, line_subtotal: "5278", line_subtotal_tax: "422", line_total: "4750", line_total_tax: "380" }, extensions: {} },
        { key: "k2", id: 14, quantity: 1, name: "Krzesło Łuk - Dąb", sku: "", permalink: "http://localhost:8088/product/krzeslo-luk/?attribute_pa_drewno=dab", images: [],
          variation: [{ raw_attribute: "attribute_pa_drewno", attribute: "Drewno", value: "Dąb" }], item_data: [],
          prices: { ...cur, price: "89000", regular_price: "89000", sale_price: "89000", price_range: null },
          totals: { ...cur, line_subtotal: "72358", line_subtotal_tax: "16642", line_total: "65122", line_total_tax: "14978" }, extensions: {} },
      ],
      coupons: [{ code: "witaj10", discount_type: "percent", totals: { ...cur, total_discount: "7764", total_discount_tax: "1706" } }],
      fees: [{ key: "kaucja-za-opakowania", name: "Kaucja za opakowania", totals: { ...cur, total: "300", total_tax: "0" } }],
      totals: { ...cur, total_items: "77636", total_items_tax: "17064", total_fees: "300", total_fees_tax: "0", total_discount: "7764", total_discount_tax: "1706", total_shipping: "1999", total_shipping_tax: "460", total_price: "87989", total_tax: "15818", tax_lines: [] },
      needs_payment: true, needs_shipping: true, has_calculated_shipping: true,
      shipping_rates: [{ package_id: 0, name: "Przesyłka", destination: { address_1: "", address_2: "", city: "", state: "", postcode: "", country: "PL" }, items: [], shipping_rates: [{ rate_id: "flat_rate:1", selected: true } as StoreShippingRate] }],
      items_count: 4, errors: [], payment_methods: ["bacs"], extensions: { ecomm: { deposits_total: "300" } },
    } as StoreCart;
    const c = toCart(cart, "tok");
    expect(c.lines.map((l) => [l.slug, l.optionsLabel, l.unitPrice.amount, l.total.amount])).toEqual([
      ["sok-jablkowy-750", "", 1900, 5700],
      ["krzeslo-luk", "Dąb", 89000, 89000],
    ]);
    expect([c.subtotal.amount, c.discount.amount, c.shipping?.amount, c.deposits?.amount, c.total.amount]).toEqual([94700, 9470, 2459, 300, 87989]);
    expect(c.total.amount).toBe(c.subtotal.amount - c.discount.amount + c.shipping!.amount + c.deposits!.amount);
    expect(c).toMatchObject({ id: "tok", itemCount: 4, couponCodes: ["witaj10"] });
  });
});

describe("shipping and payment", () => {
  const rate = { ...cur, rate_id: "easypack_parcel_machines:4", name: "Paczkomat", description: "", delivery_time: "", price: "1219", taxes: "280", instance_id: 4, method_id: "easypack_parcel_machines", meta_data: [], selected: false };
  it("gross price; pickup point from config or the extension", () => {
    expect(toShippingMethod(rate, {})).toEqual({ id: "easypack_parcel_machines:4", label: "Paczkomat", price: { amount: 1499, currency: "PLN" }, requiresPickupPoint: false });
    expect(toShippingMethod(rate, { shipping_rates: { "easypack_parcel_machines:4": { requires_pickup_point: true, eta_days: [1, 2] } } })).toMatchObject({ requiresPickupPoint: true, etaDays: [1, 2] });
  });
  it("known gateways get a kind, unknown default to redirect", () => {
    expect(toPaymentMethod("cod", {})).toEqual({ id: "cod", label: "Płatność przy odbiorze", kind: "on-delivery" });
    expect(toPaymentMethod("ecomm_p24", {})).toEqual({ id: "ecomm_p24", label: "Przelewy24", kind: "redirect" });
    expect(toPaymentMethod("ecomm_payu", {})).toEqual({ id: "ecomm_payu", label: "PayU", kind: "redirect" });
    expect(toPaymentMethod("payu", {}).kind).toBe("redirect");
    expect(toPaymentMethod("payu", { payment_methods: { payu: { label: "PayU" } } }).label).toBe("PayU");
  });
});
