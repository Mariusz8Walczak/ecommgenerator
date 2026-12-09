import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import type { ReactNode } from "react";
import type { MarketCompliance, Product } from "@ecomm/storefront-kit";
import { electronicsCatalogEn, groceryCatalogEn, jewelleryCatalogEn } from "@ecomm/storefront-kit/mock";
import { COMPLIANCE_COMPONENTS as REGISTRY_COMPONENTS, loadRegistry } from "../../../packages/registry/src/index.js";
import { COMPLIANCE_COMPONENTS, ComplianceSection, Footer, MarketPriceNote, ProductDetailPage, StorefrontProvider, activeComponents, marketingAllowed, type LinkComponent } from "./index.js";

const reg = loadRegistry();
const Link: LinkComponent = ({ to, children, ...rest }) => <a href={to} {...rest}>{children}</a>;

/** Market profile as the generator writes it into storefront/app/lib/compliance.config.ts. */
function market(id: string, categories: string[]): MarketCompliance {
  const p = reg.compliance.profiles.find((x) => x.id === id)!;
  return {
    profile: p.id,
    label: p.label,
    priceDisplay: p.priceDisplay,
    rules: p.rules.filter((r) => categories.includes(r.category) && r.implementation !== "planned").map((r) => ({ id: r.id, scope: r.scope, component: r.component, severity: r.severity, legalRef: r.legalRef })),
  };
}
const US = market("us", ["all", "electronics"]);
const EU = market("eu", ["all", "electronics"]);

function render(node: ReactNode, compliance: MarketCompliance | undefined, opts: { locale?: string; gpc?: boolean } = {}) {
  return renderToString(
    <StorefrontProvider
      locale={opts.locale ?? "en-US"}
      currency="USD"
      capabilities={{ wishlist: false, compare: false, reviews: false, coupons: false, customerAccounts: false, b2bPrices: false, checkout: "hosted", pricesIncludeTax: compliance?.priceDisplay !== "net-plus-tax" }}
      shop={{ name: "Voltaic Supply" }}
      categories={[]}
      cart={null}
      cartBusy={false}
      cartActions={{ add: async () => {}, update: async () => {}, remove: async () => {}, applyCoupon: async () => {} }}
      cartDrawerOpen={false}
      setCartDrawerOpen={() => {}}
      Link={Link}
      compliance={compliance}
      gpc={opts.gpc}
    >
      {node}
    </StorefrontProvider>,
  );
}

const byId = (products: Product[], id: string) => products.find((p) => p.id === id)!;
const headphones = byId(electronicsCatalogEn.products, "e01");
const monitor = byId(electronicsCatalogEn.products, "e11");
const cable = byId(electronicsCatalogEn.products, "e08");
const blocks = (html: string) => [...html.matchAll(/data-compliance="(\w+)"/g)].map((m) => m[1]);

describe("compliance components per active market (FR-014-05)", () => {
  it("every registry component is mapped in the template", () => {
    expect(Object.keys(COMPLIANCE_COMPONENTS).sort()).toEqual([...REGISTRY_COMPONENTS].sort());
    const planned = Object.entries(COMPLIANCE_COMPONENTS).filter(([, v]) => v === "planned").map(([k]) => k);
    for (const p of reg.compliance.profiles) for (const r of p.rules) expect(planned.includes(r.component), r.id).toBe(r.implementation === "planned");
  });

  it("acceptance: switching US -> EU on the headphones swaps FCC/Prop 65/Warranty for Manufacturer/CE/Charger", () => {
    const us = render(<ComplianceSection product={headphones} />, US);
    expect(blocks(us)).toEqual(["FccInfo", "BatteryInfo", "WarrantyLink"]);
    expect(us).toContain("FCC ID: 2A9ZQ-ARC700 (demo)");
    expect(us).toContain("Read the full warranty terms before you buy");
    expect(us).not.toContain("Manufacturer");
    expect(us).toContain('data-market="us"');

    const eu = render(<ComplianceSection product={headphones} />, EU);
    expect(blocks(eu)).toEqual(["BatteryInfo", "CeDeclaration", "ChargerPictogram", "ManufacturerInfo", "SafetyWarnings", "WeeeNotice"]);
    expect(eu).toContain("Arcwave Audio Inc. (fictional)");
    expect(eu).toContain("Responsible person in the EU");
    expect(eu).toContain("Voltaic Supply EU GmbH (fictional)");
    expect(eu).toContain('aria-label="Charger not included"');
    expect(eu).toContain("Charging power: 5–18 W");
    expect(eu).toContain("Supports USB Power Delivery (USB PD)");
    expect(eu).not.toContain("FCC ID");
  });

  it("Prop 65 warning only when the product's assessment requires it, with the WARNING text", () => {
    expect(render(<ComplianceSection product={headphones} />, US)).not.toContain("Proposition 65");
    const html = render(<ComplianceSection product={cable} />, US);
    expect(html).toContain("California Proposition 65");
    expect(html).toContain("<strong>WARNING:</strong>");
    expect(html).toContain("www.P65Warnings.ca.gov");
  });

  it("EU energy label: class arrow next to the price with a text alternative, label and sheet links in the section", () => {
    const price = render(<MarketPriceNote product={monitor} />, EU);
    expect(price).toContain('data-class="F"');
    expect(price).toContain('aria-label="Energy efficiency class F on a scale of A to G — Energy label"');
    expect(price).toContain("Price includes VAT.");
    const section = render(<ComplianceSection product={monitor} />, EU);
    expect(section).toContain("Product information sheet");
    expect(section).toContain("EPREL registration number: 0000011 (demo)");
    expect(render(<MarketPriceNote product={monitor} />, US)).not.toContain("data-class");
  });

  it("price per market (FR-014-06): US net + 'plus applicable tax', EU gross", () => {
    expect(render(<MarketPriceNote product={headphones} />, US)).toContain("Plus applicable sales tax, calculated at checkout.");
    expect(render(<MarketPriceNote product={headphones} />, US)).toContain('data-price-display="net-plus-tax"');
    expect(render(<MarketPriceNote product={headphones} />, EU)).toContain('data-price-display="gross"');
  });

  it("jewelry: FTC disclosures in words (fineness, lab-grown, treatment)", () => {
    const ring = byId(jewelleryCatalogEn.products, "l01");
    const html = render(<ComplianceSection product={ring} />, market("us", ["all", "jewelry"]));
    expect(blocks(html)).toEqual(["JewelryDisclosure"]);
    expect(html).toContain("14K or 18K, stamped");
    expect(html).toContain("Diamond, 1.00 ct round brilliant: laboratory-grown. Treatment: none.");
    const sapphire = render(<ComplianceSection product={byId(jewelleryCatalogEn.products, "l03")} />, market("us", ["all", "jewelry"]));
    expect(sapphire).toContain("Sapphire, 1.2 ct oval: natural. Treatment: heated.");
  });

  it("food: 'Contains:' allergen statement in text and the perishable notice", () => {
    const food = market("us", ["all", "food"]);
    const bread = render(<ComplianceSection product={byId(groceryCatalogEn.products, "g07")} />, food);
    expect(bread).toContain("Contains: wheat, sesame.");
    expect(bread).toContain("Perishable: delivered chilled");
    const honey = render(<ComplianceSection product={byId(groceryCatalogEn.products, "g10")} />, food);
    expect(honey).toContain("Contains none of the 9 major food allergens.");
    expect(honey).not.toContain("Perishable:");
  });

  it("renders nothing without a market profile or without data for any active rule", () => {
    expect(render(<ComplianceSection product={headphones} />, undefined)).toBe("");
    expect(render(<MarketPriceNote product={headphones} />, undefined)).toBe("");
    const bare: Product = { ...headphones, compliance: undefined };
    expect(render(<ComplianceSection product={bare} />, US)).toBe("");
  });

  it("section is a labelled region with headings; the product page includes it", () => {
    const html = render(<ComplianceSection product={headphones} />, EU);
    expect(html).toMatch(/<section[^>]*aria-labelledby="compliance-e01"/);
    expect(html).toContain('<h2 id="compliance-e01"');
    const page = render(<ProductDetailPage product={headphones} category={null} related={[]} />, EU);
    expect(page).toContain('data-market="eu"');
    expect(page).toContain("Price includes VAT.");
  });

  it("Polish shops get Polish texts", () => {
    const html = render(<ComplianceSection product={headphones} />, EU, { locale: "pl-PL" });
    expect(html).toContain("Bezpieczeństwo i informacje prawne");
    expect(html).toContain("Ładowarka nie jest dołączona");
  });
});

describe("US privacy (FR-014-07)", () => {
  it("'Your Privacy Choices' link in the footer only on the US market", () => {
    expect(render(<Footer />, US)).toContain("Your Privacy Choices");
    expect(render(<Footer />, US)).toContain("#your-privacy-choices");
    expect(render(<Footer />, EU)).not.toContain("Your Privacy Choices");
    expect(render(<Footer />, undefined)).not.toContain("Your Privacy Choices");
  });

  it("a Sec-GPC request is announced and blocks marketing tags even after consent", () => {
    expect(render(<Footer />, US, { gpc: true })).toContain("Global Privacy Control signal");
    expect(render(<Footer />, US, { gpc: false })).not.toContain("Global Privacy Control signal");
    expect(marketingAllowed({ marketing: true }, true)).toBe(false);
    expect(marketingAllowed({ marketing: true }, false)).toBe(true);
    expect(marketingAllowed(null, false)).toBe(false);
  });

  it("active components follow the profile rules", () => {
    expect(activeComponents(US)).toContain("PrivacyChoicesLink");
    expect(activeComponents(EU)).not.toContain("PrivacyChoicesLink");
    expect(activeComponents(undefined)).toEqual([]);
  });
});
