// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canonicalize, parseYaml, type Manifest } from "@ecomm/manifest";
import { checkProducts, loadRegistry, type ComplianceProduct } from "@ecomm/registry";
import type { Product } from "../../storefront-kit/src/types.js";
import { electronicsCatalogEn, groceryCatalogEn, jewelleryCatalogEn } from "../../storefront-kit/src/mock/index.js";
import { selectCompliance, selectedProfiles } from "./index.js";

const reg = loadRegistry();
const fixture = (name: string): Manifest => canonicalize(parseYaml(readFileSync(join(import.meta.dirname, "../../../fixtures/manifests", name), "utf8")));

/** Mock product -> what the Shopify import would hold: productType + metafields ecomm.compliance / ecomm.food_info. */
const asCatalog = (products: Product[]): ComplianceProduct[] =>
  products.map((p) => {
    const out: ComplianceProduct = { id: p.slug, metafields: { compliance: p.compliance, food_info: p.foodInfo } };
    if (p.compliance?.productType) out.type = p.compliance.productType;
    return out;
  });

describe("compliance profile selection (FR-014-02)", () => {
  it.each([
    ["showcase-electronics.yaml", ["eu", "us"], ["all", "electronics"]],
    ["showcase-jewelry.yaml", ["us"], ["all", "jewelry"]],
    ["showcase-grocery.yaml", ["us"], ["all", "food"]],
    ["juice-press.yaml", ["eu"], ["all", "food"]],
    ["fashion-campaign.yaml", ["eu"], ["all"]],
  ])("%s -> profiles %j, categories %j, each with a reason", (file, profiles, categories) => {
    const sel = selectCompliance(fixture(file), reg);
    expect(sel.profiles.map((p) => p.id)).toEqual(profiles);
    expect(sel.categories.map((c) => c.id)).toEqual(categories);
    for (const p of sel.profiles) expect(p.reason).toContain("market.countries");
    for (const c of sel.categories.filter((x) => x.id !== "all")) expect(c.reason).toContain("catalog.niche");
    expect(sel.rules.every((r) => categories.includes(r.category))).toBe(true);
  });

  it("electronics: US and EU side by side, EU profile from DE, prices per market", () => {
    const sel = selectCompliance(fixture("showcase-electronics.yaml"), reg);
    expect(sel.profiles.map((p) => [p.id, p.countries, p.priceDisplay])).toEqual([["eu", ["DE"], "gross"], ["us", ["US"], "net-plus-tax"]]);
    expect(sel.rules.map((r) => r.id)).toEqual(expect.arrayContaining(["eu.gpsr.manufacturer", "eu.common-charger.pictogram", "us.fcc.authorization", "us.prop65.assessment", "us.privacy.gpc"]));
    expect(sel.uncoveredCountries).toEqual([]);
  });

  it("countries without a profile are reported, not guessed", () => {
    const m = fixture("showcase-jewelry.yaml");
    const sel = selectCompliance({ ...m, market: { ...m.market, countries: ["CH", "US"] } }, reg);
    expect(sel.profiles.map((p) => p.id)).toEqual(["us"]);
    expect(sel.uncoveredCountries).toEqual(["CH"]);
  });

  it("is deterministic under country order", () => {
    const m = fixture("showcase-electronics.yaml");
    const a = selectCompliance(m, reg);
    const b = selectCompliance({ ...m, market: { ...m.market, countries: [...m.market.countries].reverse() } }, reg);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe("English mock catalogues carry compliant demo data (FR-012-06)", () => {
  it.each([
    ["showcase-electronics.yaml", electronicsCatalogEn.products],
    ["showcase-jewelry.yaml", jewelleryCatalogEn.products],
    ["showcase-grocery.yaml", groceryCatalogEn.products],
  ])("%s: every product passes all rules of its markets (no block, no warn)", (file, products) => {
    const sel = selectCompliance(fixture(file), reg);
    const issues = checkProducts(asCatalog(products), selectedProfiles(sel, reg), sel.categories.map((c) => c.id));
    expect(issues).toEqual([]);
  });

  it("every electronics product has a catalogue type, so type-scoped rules (energy label, charger) apply", () => {
    for (const p of electronicsCatalogEn.products) expect(p.compliance?.productType, p.slug).toBeTruthy();
    const monitor = electronicsCatalogEn.products.find((p) => p.compliance?.productType === "monitor")!;
    expect(monitor.compliance?.energyLabelEu?.class).toBe("F");
  });
});
