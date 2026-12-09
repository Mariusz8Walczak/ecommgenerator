// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canonicalize, parseYaml, type Manifest } from "@ecomm/manifest";
import { loadRegistry } from "@ecomm/registry";
import { applyRecommendation, DECIDED_BY, evaluate, recommend, UNSUPPORTED_REASON } from "./index.js";

const reg = loadRegistry();
const fixture = (name: string): Manifest => canonicalize(parseYaml(readFileSync(join(import.meta.dirname, "../../../fixtures/manifests", name), "utf8")));
const ruleIds = (rec: ReturnType<typeof recommend>, id: string) => rec.platforms.find((p) => p.id === id)!.matchedRules.map((r) => r.id);

describe("platform + preset recommendation for fixtures", () => {
  it.each([
    ["example-draft.yaml", "woocommerce", "hearth-classic"],
    ["juice-press.yaml", "woocommerce", "press-juice"],
    ["fashion-campaign.yaml", "shopify", "thread-campaign"],
  ])("%s -> %s / %s", (file, platform, preset) => {
    const rec = recommend(fixture(file), reg);
    expect(rec.unsupported).toBeNull();
    expect(rec.platform).toMatchObject({ id: platform, decidedBy: DECIDED_BY });
    expect(rec.preset).toMatchObject({ template: "atelier", id: preset, decidedBy: DECIDED_BY });
    for (const e of [...rec.platforms, ...rec.presets.filter((p) => p.score !== 0)]) expect(e.matchedRules.length).toBeGreaterThan(0);
  });

  it("explains the furniture decision with the migration rule", () => {
    const rec = recommend(fixture("example-draft.yaml"), reg);
    expect(ruleIds(rec, "woocommerce")).toEqual(expect.arrayContaining(["migrate-from-woocommerce", "configurator", "small-catalog-b2c"]));
    expect(ruleIds(rec, "medusa")).toContain("module:payment.przelewy24:custom");
    expect(rec.platform.rationale).toEqual([...rec.platform.rationale].sort());
  });

  it("is deterministic", () => {
    const m = fixture("fashion-campaign.yaml");
    expect(JSON.stringify(recommend(m, reg))).toBe(JSON.stringify(recommend(structuredClone(m), reg)));
  });
});

describe("unsupported niches (decision 2026-12-08)", () => {
  it("rejects alcohol by niche alias", () => {
    const rec = recommend(fixture("alcohol-wine.yaml"), reg);
    expect(rec.unsupported).toEqual({ niche: "alcohol", label: "Alkohol", source: "catalog.niche", reason: UNSUPPORTED_REASON });
    expect(UNSUPPORTED_REASON).toBe("poza zakresem fabryki — wymaga analizy prawnej");
  });

  it.each([
    ["hookah", "tobacco"],
    ["e-cigarettes", "tobacco"],
    ["cbd", "cbd"],
  ])("rejects niche %s as %s", (niche, id) => {
    const m = fixture("juice-press.yaml");
    m.catalog.niche = niche;
    expect(recommend(m, reg).unsupported).toMatchObject({ niche: id, source: "catalog.niche" });
  });

  it("rejects regulated products even with an innocent niche", () => {
    const m = fixture("juice-press.yaml");
    m.legal.regulatedProducts = ["cbd"];
    expect(recommend(m, reg).unsupported).toMatchObject({ niche: "cbd", source: "legal.regulatedProducts" });
  });
});

describe("rules", () => {
  it("stay-on-wordpress excludes everything but WooCommerce", () => {
    const m = fixture("fashion-campaign.yaml");
    m.platform.constraints = ["stay-on-wordpress"];
    const rec = recommend(m, reg);
    expect(rec.platforms.filter((p) => !p.excluded).map((p) => p.id)).toEqual(["woocommerce"]);
    expect(rec.platform.id).toBe("woocommerce");
  });

  it("a module without implementation excludes the platform (FR-002-08)", () => {
    const r = structuredClone(reg);
    r.modules.find((x) => x.id === "shipping.inpost")!.implementations.shopify = { support: "none" };
    const rec = recommend(fixture("fashion-campaign.yaml"), r);
    const shopify = rec.platforms.find((p) => p.id === "shopify")!;
    expect(shopify.excluded).toBe(true);
    expect(shopify.matchedRules.map((x) => x.id)).toContain("module:shipping.inpost:none");
    expect(rec.platform.id).not.toBe("shopify");
  });

  it("breaks ties by id", () => {
    const r = structuredClone(reg);
    r.rules.platform = [];
    r.modules = [];
    const rec = recommend(fixture("juice-press.yaml"), r);
    expect(rec.platforms.map((p) => p.id)).toEqual(["medusa", "shopify", "shopware", "woocommerce"]);
  });

  it("falls back to the default preset when the niche is unknown", () => {
    const m = fixture("juice-press.yaml");
    m.catalog.niche = "unknown";
    expect(recommend(m, reg).preset.id).toBe("hearth-classic");
  });

  it("respects the user's choice and warns when rules exclude it", () => {
    const m = fixture("juice-press.yaml");
    m.platform = { choice: "shopify", constraints: ["stay-on-wordpress"], decidedBy: "user" };
    const rec = recommend(m, reg);
    expect(rec.platform).toMatchObject({ id: "shopify", decidedBy: "user" });
    expect(rec.warnings.join()).toMatch(/wykluczona/);
  });

  it("evaluates the condition DSL", () => {
    const m = { a: { list: ["x", "y"], n: "v" } };
    expect(evaluate({ path: "a.list", op: "containsAny", value: ["z", "y"] }, m)).toBe(true);
    expect(evaluate({ path: "a.list", op: "sizeGte", value: 3 }, m)).toBe(false);
    expect(evaluate({ not: { path: "a.n", op: "in", value: ["v"] } }, m)).toBe(false);
    expect(evaluate({ path: "a.missing", op: "exists" }, m)).toBe(false);
  });
});

describe("applyRecommendation", () => {
  it("writes decisions with decidedBy + rationale and is stable on re-run", () => {
    const m = fixture("juice-press.yaml");
    const decided = applyRecommendation(m, recommend(m, reg));
    expect(decided.platform).toMatchObject({ choice: "woocommerce", decidedBy: DECIDED_BY });
    expect(decided.template).toMatchObject({ choice: "atelier", preset: "press-juice", decidedBy: DECIDED_BY, rationale: ["niche-match"] });
    expect(applyRecommendation(decided, recommend(decided, reg))).toEqual(decided);
  });
});
