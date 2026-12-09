// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseCsv } from "../src/lib/csv.ts";
import { rowsToDrafts, slugify, toHtml } from "../src/lib/importer.ts";
import { toDecimal, toMinor } from "../src/lib/money.ts";
import { DAY_MS, lowestPriceBeforeCurrent, planVariantPrice, prune, serializeHistory } from "../src/lib/omnibus.ts";

const t0 = Date.UTC(2026, 10, 1);
const day = (n: number) => t0 + n * DAY_MS;

describe("Omnibus lowest price (30 days before the current price)", () => {
  it("mirrors the Woo demo: 2490 -> 2290 -> 2490 -> sale 1990 gives 2290", () => {
    expect(lowestPriceBeforeCurrent([{ at: day(0), amount: 249000 }, { at: day(1), amount: 229000 }, { at: day(2), amount: 249000 }, { at: day(3), amount: 199000 }])).toBe(229000);
  });
  it("ignores prices that ended before the window, counts ones still in effect inside it", () => {
    expect(lowestPriceBeforeCurrent([{ at: day(0), amount: 100000 }, { at: day(10), amount: 150000 }, { at: day(50), amount: 120000 }])).toBe(150000);
    expect(lowestPriceBeforeCurrent([{ at: day(0), amount: 90000 }, { at: day(45), amount: 120000 }])).toBe(90000);
  });
  it("is null for a new product", () => {
    expect(lowestPriceBeforeCurrent([{ at: day(0), amount: 1000 }])).toBeNull();
  });
  it("prune keeps the current price and anything in effect within 90 days", () => {
    const h = [{ at: day(0), amount: 1 }, { at: day(10), amount: 2 }, { at: day(200), amount: 3 }];
    expect(prune(h, day(205)).map((p) => p.amount)).toEqual([2, 3]);
    expect(prune(h, day(400)).map((p) => p.amount)).toEqual([3]);
  });
  it("planVariantPrice: records a change, sets lowest, is stable on repeat", () => {
    const first = planVariantPrice({ price: 45900, historyRaw: null, lowestRaw: null }, day(0), "PLN");
    expect(first).toMatchObject({ recorded: true, lowest: null });
    const cut = planVariantPrice({ price: 39900, historyRaw: first.history, lowestRaw: null }, day(10), "PLN");
    expect(cut).toMatchObject({ recorded: true, lowest: { op: "set", value: '{"PLN":45900}', amount: 45900 } });
    const again = planVariantPrice({ price: 39900, historyRaw: cut.history, lowestRaw: '{"PLN":45900}' }, day(11), "PLN");
    expect(again).toEqual({ history: null, lowest: null, recorded: false });
  });
  it("removes a stale lowest_price_30d when there is no earlier price", () => {
    const h = serializeHistory([{ at: day(0), amount: 100 }], "PLN");
    expect(planVariantPrice({ price: 100, historyRaw: h, lowestRaw: "90" }, day(1), "PLN").lowest).toEqual({ op: "delete" });
    // other market currencies are kept; a bare integer is migrated to the JSON map
    expect(planVariantPrice({ price: 100, historyRaw: h, lowestRaw: '{"EUR":2000,"PLN":90}' }, day(1), "PLN").lowest).toEqual({ op: "set", value: '{"EUR":2000}', amount: 0 });
    const cut = serializeHistory([{ at: day(0), amount: 200 }, { at: day(5), amount: 100 }], "PLN");
    expect(planVariantPrice({ price: 100, historyRaw: cut, lowestRaw: "200" }, day(6), "PLN").lowest).toEqual({ op: "set", value: '{"PLN":200}', amount: 200 });
  });
});

describe("money", () => {
  it("converts between Shopify decimals and minor units", () => {
    expect(toMinor("19.99")).toBe(1999);
    expect(toMinor("19,9")).toBe(1990);
    expect(toMinor(0.105)).toBe(11);
    expect(toDecimal(199000)).toBe("1990.00");
    expect(toDecimal(5)).toBe("0.05");
  });
});

describe("CSV mapping (same format as the WooCommerce importer)", () => {
  const mapping = {
    delimiter: ";",
    columns: { sku: "SKU", parent_sku: "Parent", name: "Name", slug: "Slug", regular_price: "Price", sale_price: "Sale", images: "Images", image_alt: "Alt", categories: "Cat", stock: "Stock" },
    attributes: [{ column: "Size", name: "Size", variation: true }, { column: "Brand", name: "Brand", variation: false }],
  };
  it("parses quotes, CRLF and BOM", () => {
    expect(parseCsv('﻿a;b\r\n"x;1";"say ""hi"""\r\n', ";")).toEqual([{ a: "x;1", b: 'say "hi"' }]);
  });
  it("builds variable products, sale prices, collections and skips images without alt", () => {
    const rows = parseCsv(
      [
        "SKU;Parent;Name;Slug;Price;Sale;Images;Alt;Cat;Stock;Size;Brand",
        "T1;;Tee Łódź;;;;https://x/a.jpg|https://x/b.jpg|/local.jpg;Front view;Men > Tops;;;Acme",
        "T1-S;T1;Tee;;10.00;8.00;;;;4;S;",
        "T1-M;T1;Tee;;10.00;;;;;;M;",
        "SIMPLE;;Mug;mug-1;5.00;;;;;;;",
        "ORPHAN;NOPE;Orphan;;1;;;;;;;",
      ].join("\n"),
    );
    const { drafts, warnings } = rowsToDrafts(rows, { ...mapping, decimalComma: false });
    const tee = drafts[0]!;
    expect(tee.handle).toBe("tee-lodz");
    expect(tee.options).toEqual([{ name: "Size", values: ["S", "M"] }]);
    expect(tee.variants.map((v) => [v.sku, v.price, v.compareAtPrice, v.stock])).toEqual([["T1-S", 800, 1000, 4], ["T1-M", 1000, null, null]]);
    expect(tee.images).toEqual([{ url: "https://x/a.jpg", alt: "Front view" }]);
    expect(tee.collections).toEqual([{ handle: "men-tops", title: "Tops" }]);
    expect(tee.tags).toEqual(["Brand: Acme"]);
    expect(drafts[1]).toMatchObject({ handle: "mug-1", options: [], variants: [{ sku: "SIMPLE", price: 500 }] });
    expect(warnings.join("\n")).toMatch(/b\.jpg has no alt text/);
    expect(warnings.join("\n")).toMatch(/local\.jpg is not a public/);
    expect(warnings.join("\n")).toMatch(/unknown parent SKU NOPE/);
  });
  it("slugify and toHtml are deterministic", () => {
    expect(slugify("Zażółć gęślą jaźń!")).toBe("zazolc-gesla-jazn");
    expect(toHtml("a <b\n\nc")).toBe("<p>a &lt;b</p><p>c</p>");
    expect(toHtml("<p>x</p>")).toBe("<p>x</p>");
  });
});
