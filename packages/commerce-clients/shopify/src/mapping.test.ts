import { describe, expect, it } from "vitest";
import { languageCode } from "./client.js";
import { decimalToMinor, htmlToText, metaMinorFor, minorToDecimal, slugify, toCart, toFacets, toProductFilters, toUnitPrice } from "./mapping.js";
import type { SfCart, SfFilter } from "./storefront-api-types.js";

describe("Shopify mapping", () => {
  it("decimalToMinor: string math, Shopify decimal formats, half away from zero", () => {
    expect(decimalToMinor("2490.0")).toBe(249000);
    expect(decimalToMinor("7.9")).toBe(790);
    expect(decimalToMinor("10.53")).toBe(1053);
    expect(decimalToMinor("19.99")).toBe(1999);
    expect(decimalToMinor("0.1")).toBe(10);
    expect(decimalToMinor("1.005")).toBe(101);
    expect(decimalToMinor("-0.5")).toBe(-50);
    expect(decimalToMinor("100")).toBe(10000);
    expect(decimalToMinor(".5")).toBe(50);
    expect(decimalToMinor(null)).toBe(0);
    expect(() => decimalToMinor("1e3")).toThrow();
    expect(minorToDecimal(19990)).toBe("199.90");
  });

  it("money metafields: bare integer in the price currency, or a per-currency JSON map", () => {
    const def = { namespace: "ecomm", key: "lowest_price_30d" };
    const mf = (value: string) => [{ namespace: "ecomm", key: "lowest_price_30d", type: "json", value }];
    expect(metaMinorFor(mf("259000"), def, "PLN")).toBe(259000);
    expect(metaMinorFor(mf('{"EUR":12900,"usd":"13900"}'), def, "EUR")).toBe(12900);
    expect(metaMinorFor(mf('{"EUR":12900,"usd":"13900"}'), def, "USD")).toBe(13900);
    expect(metaMinorFor(mf('{"EUR":12900}'), def, "PLN")).toBeUndefined();
    expect(metaMinorFor(mf('{"EUR":129.5}'), def, "EUR")).toBeUndefined();
    expect(metaMinorFor(mf("nonsense"), def, "EUR")).toBeUndefined();
    expect(metaMinorFor([null], def, "EUR")).toBeUndefined();
  });

  it("slugify handles Polish letters", () => {
    expect(slugify("Kolor drewna")).toBe("kolor-drewna");
    expect(slugify("Łóżko Żółć")).toBe("lozko-zolc");
  });

  it("htmlToText keeps paragraphs and decodes entities", () => {
    expect(htmlToText("<p>A&nbsp;&amp; B</p><ul><li>x</li><li>y</li></ul>")).toBe("A & B\n\n• x\n\n• y");
    expect(htmlToText("<p>a<br>b &#8211; &#x2014;</p>")).toBe("a\nb – —");
  });

  it("unit price labels", () => {
    const base = { id: "v", availableForSale: true, price: { amount: "1", currencyCode: "PLN" }, compareAtPrice: null, metafields: [] };
    expect(toUnitPrice({ ...base, unitPrice: { amount: "12.5", currencyCode: "PLN" }, unitPriceMeasurement: { referenceValue: 100, referenceUnit: "G" } })).toEqual({ price: { amount: 1250, currency: "PLN" }, unit: "100 g" });
    expect(toUnitPrice({ ...base, unitPrice: null, unitPriceMeasurement: null })).toBeUndefined();
  });

  it("language code from locale", () => {
    expect(languageCode("pl-PL")).toBe("PL");
    expect(languageCode("PL")).toBe("PL");
    expect(languageCode("pt-BR")).toBe("PT_BR");
  });

  it("cart: discount = subtotal - totalAmount; tax added on top is not shown as negative discount", () => {
    const money = (amount: string) => ({ amount, currencyCode: "PLN" });
    const line = (q: number, unit: string) => ({
      id: "l1", quantity: q, cost: { amountPerQuantity: money(unit), subtotalAmount: money("0"), totalAmount: money("0") },
      merchandise: { id: "v1", title: "Default Title", selectedOptions: [{ name: "Title", value: "Default Title" }], image: null, product: { id: "p1", handle: "x", title: "X", featuredImage: null } },
    });
    const cart = (total: string): SfCart => ({
      id: "c", checkoutUrl: "https://x.myshopify.com/cart/c/1", totalQuantity: 2, cost: { subtotalAmount: money("20.0"), totalAmount: money(total) },
      discountCodes: [{ code: "A", applicable: true }, { code: "B", applicable: false }], buyerIdentity: { email: null, countryCode: "PL" }, lines: { nodes: [line(2, "10.0")] },
    });
    expect(toCart(cart("18.0"))).toMatchObject({ subtotal: { amount: 2000 }, discount: { amount: 200 }, total: { amount: 1800 }, couponCodes: ["A"], itemCount: 2, checkoutUrl: "https://x.myshopify.com/cart/c/1" });
    expect(toCart(cart("24.6"))).toMatchObject({ discount: { amount: 0 }, total: { amount: 2000 } });
    expect(toCart(cart("18.0")).lines[0]).toMatchObject({ optionsLabel: "", total: { amount: 2000 } });
  });

  it("facets: codes from filter ids, dedupe, JSON input both as string and object", () => {
    const filters: SfFilter[] = [
      { id: "filter.p.m.custom.material", label: "Materiał", type: "LIST", presentation: null, values: [{ id: "filter.p.m.custom.material.dab", label: "Dąb", count: 3, input: { productMetafield: { namespace: "custom", key: "material", value: "Dąb" } }, swatch: null }] },
      { id: "filter.v.m.custom.material", label: "Materiał wariantu", type: "LIST", presentation: null, values: [{ id: "x", label: "Len", count: 1, input: '{"variantMetafield":{"namespace":"custom","key":"material","value":"Len"}}', swatch: null }] },
      { id: "filter.v.price", label: "Cena", type: "PRICE_RANGE", presentation: null, values: [{ id: "filter.v.price", label: "Cena", count: 0, input: '{"price":{"min":0,"max":10}}', swatch: null }] },
      { id: "filter.p.tag", label: "Tag", type: "LIST", presentation: null, values: [] },
    ];
    const resolved = toFacets(filters);
    expect(resolved.map((r) => r.facet.code)).toEqual(["material", "material-2"]);
    expect(toProductFilters({ material: ["dab"], "material-2": ["len", "nie-ma"] }, resolved)).toEqual([
      { productMetafield: { namespace: "custom", key: "material", value: "Dąb" } },
      { variantMetafield: { namespace: "custom", key: "material", value: "Len" } },
    ]);
  });
});
