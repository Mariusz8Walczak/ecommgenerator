// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { parseYaml } from "@ecomm/manifest";
import { checkProducts, FACTORY_ROOT, loadRegistry, type ComplianceProduct } from "@ecomm/registry";
import { electronicsCatalogEn, groceryCatalogEn, jewelleryCatalogEn } from "../../storefront-kit/src/mock/index.js";
import { generateShop } from "./index.js";

const raw = (name: string) => parseYaml(readFileSync(join(FACTORY_ROOT, "fixtures/manifests", name), "utf8")) as Record<string, unknown>;

describe("compliance outputs of a generated shop (PRD-014)", () => {
  const result = generateShop(raw("showcase-electronics.yaml"));
  const files = new Map(result.files.map((f) => [f.path, f]));
  const text = (p: string) => files.get(p)!.content.toString("utf8");

  it("lock: profiles and categories selected from market.countries + catalog.niche (FR-014-02)", () => {
    expect(result.lock.compliance).toEqual({ profiles: [{ id: "eu", countries: ["DE"] }, { id: "us", countries: ["US"] }], categories: ["all", "electronics"] });
  });

  it("brief has a Compliance section with the reasons; matrix lists market x category x rule x component (FR-014-10)", () => {
    const brief = text("docs/00-brief.md");
    expect(brief).toContain("## Zgodność z przepisami (Compliance)");
    expect(brief).toContain("market.countries ∋ DE");
    expect(brief).toContain("catalog.niche = consumer-electronics");
    const matrix = text("docs/compliance/matrix.md");
    expect(files.get("docs/compliance/matrix.md")!.owner).toBe("generated");
    expect(matrix).toContain("## Rynek: USA (`us`)");
    expect(matrix).toContain("## Rynek: Unia Europejska (`eu`)");
    for (const id of ["eu.gpsr.manufacturer", "eu.energy-label.label", "us.fcc.authorization", "us.prop65.warning", "us.privacy.choices-link"]) expect(matrix).toContain(`\`${id}\``);
    expect(matrix).toContain("`ecomm.compliance.manufacturer.name`");
    expect(matrix).toContain("⚠ komponent do zrobienia");
    expect(matrix).not.toContain("us.ftc-jewelry");
    expect(matrix).not.toContain("❓ Do ustalenia: kraje bez profilu");
  });

  it("storefront gets the per-market profile table; primary market US is active", () => {
    const cfg = text("storefront/app/lib/compliance.config.ts");
    expect(files.get("storefront/app/lib/compliance.config.ts")!.owner).toBe("generated");
    expect(cfg).toContain('"DE": "eu"');
    expect(cfg).toContain('"US": "us"');
    expect(cfg).toContain('complianceProfiles["us"]');
    expect(cfg).toContain('"component": "FccInfo"');
    expect(cfg).not.toContain("JewelryDisclosure");
    expect(cfg).not.toContain("WithdrawalFunction");
  });

  it("backend gets the import gate config with product rules only", () => {
    const cfg = JSON.parse(text("backend/config/compliance.json")) as { categories: string[]; profiles: { id: string; rules: { id: string }[] }[] };
    expect(cfg.categories).toEqual(["all", "electronics"]);
    expect(cfg.profiles.map((p) => p.id)).toEqual(["eu", "us"]);
    expect(cfg.profiles.flatMap((p) => p.rules.map((r) => r.id))).not.toContain("us.privacy.gpc");
    expect(files.get("backend/src/lib/compliance.ts")?.owner).toBe("generated");
  });

  it("PL shop on another platform: EU profile, food category, matrix without a backend gate", () => {
    const juice = generateShop(raw("juice-press.yaml"));
    expect(juice.lock.compliance).toEqual({ profiles: [{ id: "eu", countries: ["PL"] }], categories: ["all", "food"] });
    expect(juice.files.some((f) => f.path === "backend/config/compliance.json")).toBe(false);
    expect(juice.files.find((f) => f.path === "docs/compliance/matrix.md")!.content.toString("utf8")).toContain("eu.food-info.mandatory");
  });

  it("deterministic: two generations give identical compliance files", () => {
    const again = generateShop(raw("showcase-electronics.yaml"));
    for (const p of ["docs/compliance/matrix.md", "storefront/app/lib/compliance.config.ts", "backend/config/compliance.json", "docs/00-brief.md"]) {
      expect(again.files.find((f) => f.path === p)!.sha256, p).toBe(files.get(p)!.sha256);
    }
  });
});

/** Shape of starters/shopify/src/lib/compliance.ts (loaded at runtime: the starter is a standalone .ts package). */
type GateConfig = { categories: string[]; profiles: unknown[] };
interface Gate {
  checkProduct(id: string, data: Record<string, unknown> | undefined, config: GateConfig): unknown[];
  complianceGate(
    drafts: { handle: string }[],
    data: Record<string, unknown>,
    config: GateConfig | null,
  ): { accepted: { handle: string }[]; rejected: { handle: string; issues: { rule: string }[] }[]; report: Record<string, unknown> };
}

describe("starter parity", () => {
  it("factory storefront starter's compliance.config.ts mirrors every registry profile", async () => {
    const reg = loadRegistry();
    const src = readFileSync(join(FACTORY_ROOT, "starters/storefront/app/lib/compliance.config.ts"), "utf8");
    const body = src.slice(src.indexOf("= {") + 2, src.indexOf("};\n\n/** Selling country") + 1);
    const profiles = JSON.parse(body) as Record<string, { rules: { id: string; component: string; severity: string; legalRef: string; scope: string }[] }>;
    for (const p of reg.compliance.profiles) {
      expect(profiles[p.id]!.rules, p.id).toEqual(p.rules.filter((r) => r.implementation !== "planned").map((r) => ({ id: r.id, scope: r.scope, component: r.component, severity: r.severity, legalRef: r.legalRef })));
    }
  });

  it("Shopify import gate (starters/shopify) gives the same issues as the factory checker", async () => {
    const gate = (await import(pathToFileURL(join(FACTORY_ROOT, "starters/shopify/src/lib/compliance.ts")).href)) as Gate;
    const reg = loadRegistry();
    for (const [file, products] of [["showcase-electronics.yaml", electronicsCatalogEn.products], ["showcase-jewelry.yaml", jewelleryCatalogEn.products], ["showcase-grocery.yaml", groceryCatalogEn.products]] as const) {
      const shop = generateShop(raw(file));
      const config = JSON.parse(shop.files.find((f) => f.path === "backend/config/compliance.json")!.content.toString("utf8")) as GateConfig;
      const profiles = shop.ctx.compliance.profiles.map((p) => reg.compliance.profiles.find((x) => x.id === p.id)!);
      // Every product once complete and once stripped of its legal data.
      const cases = products.flatMap((p) => [
        { id: p.slug, type: p.compliance?.productType, compliance: p.compliance as Record<string, unknown> | undefined, food_info: p.foodInfo as unknown as Record<string, unknown> | undefined },
        { id: `${p.slug}-empty`, type: p.compliance?.productType, compliance: undefined, food_info: undefined },
      ]);
      for (const c of cases) {
        const product: ComplianceProduct = { id: c.id, metafields: { compliance: c.compliance, food_info: c.food_info } };
        if (c.type) product.type = c.type;
        const data = { ...(c.type ? { type: c.type } : {}), ...(c.compliance ? { compliance: c.compliance } : {}), ...(c.food_info ? { food_info: c.food_info } : {}) };
        const factory = checkProducts([product], profiles, config.categories);
        expect(gate.checkProduct(c.id, data, config), `${file} ${c.id}`).toEqual(factory);
      }
    }
  });

  it("import gate rejects block gaps and keeps warn gaps in the report (FR-014-04)", async () => {
    const gate = (await import(pathToFileURL(join(FACTORY_ROOT, "starters/shopify/src/lib/compliance.ts")).href)) as Gate;
    const shop = generateShop(raw("showcase-electronics.yaml"));
    const config = JSON.parse(shop.files.find((f) => f.path === "backend/config/compliance.json")!.content.toString("utf8")) as GateConfig;
    const e01 = electronicsCatalogEn.products.find((p) => p.id === "e01")!;
    const { manufacturer: _m, euResponsiblePerson: _r, ...noMaker } = e01.compliance!;
    const { charger: _c, ...noCharger } = e01.compliance!;
    const draft = (handle: string) => ({ handle, title: handle, status: "ACTIVE" as const, options: [], variants: [{ sku: `${handle}-1`, price: 100, compareAtPrice: null, options: {} }], collections: [] });
    const res = gate.complianceGate([draft("ok"), draft("no-maker"), draft("no-charger")], {
      ok: { type: "headphones", compliance: e01.compliance as unknown as Record<string, unknown> },
      "no-maker": { type: "headphones", compliance: noMaker as Record<string, unknown> },
      "no-charger-1": { type: "headphones", compliance: noCharger as Record<string, unknown> },
    }, config);
    expect(res.accepted.map((d) => d.handle)).toEqual(["ok", "no-charger"]);
    expect(res.rejected.map((r) => [r.handle, r.issues.map((i) => i.rule)])).toEqual([["no-maker", ["eu.gpsr.manufacturer"]]]);
    expect((res.report["warnings"] as { rule: string; product: string }[]).map((w) => [w.product, w.rule])).toEqual([["no-charger", "eu.common-charger.pictogram"]]);
    expect(gate.complianceGate([draft("x")], {}, null).accepted).toHaveLength(1);
  });
});
