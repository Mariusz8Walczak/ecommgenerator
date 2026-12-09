// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkProducts,
  checkRegistry,
  COMPLIANCE_METAFIELD_KEYS,
  FACTORY_ROOT,
  legalRefsFor,
  loadRegistry,
  parseLegalRefs,
  valuesAt,
  type ComplianceProduct,
  type ComplianceProfile,
  type ComplianceRule,
} from "./index.js";

const reg = loadRegistry();
const refs = parseLegalRefs(readFileSync(join(FACTORY_ROOT, "docs/reference/compliance-us-eu.md"), "utf8"));
const profile = (id: string) => reg.compliance.profiles.find((p) => p.id === id)!;
const productRules = reg.compliance.profiles.flatMap((p) => p.rules.filter((r) => r.scope === "product").map((r) => ({ profile: p, rule: r })));

/** Sets a value at a rule path; `[]` segments become a one-element list. */
function setAt(root: Record<string, unknown>, path: string, value: unknown): void {
  const segs = path.split(".");
  let cur: Record<string, unknown> = root;
  segs.forEach((seg, i) => {
    const last = i === segs.length - 1;
    if (seg.endsWith("[]")) {
      const key = seg.slice(0, -2);
      const list = Array.isArray(cur[key]) ? (cur[key] as Record<string, unknown>[]) : [{}];
      cur[key] = list;
      if (last) return;
      cur = list[0]!;
      return;
    }
    if (last) {
      if (cur[seg] === undefined || typeof cur[seg] !== "object") cur[seg] = value;
      return;
    }
    if (cur[seg] === undefined || typeof cur[seg] !== "object" || Array.isArray(cur[seg])) cur[seg] = {};
    cur = cur[seg] as Record<string, unknown>;
  });
}

function deleteAt(root: Record<string, unknown>, path: string): void {
  const segs = path.split(".");
  let cur: unknown = root;
  for (const [i, seg] of segs.entries()) {
    const key = seg.endsWith("[]") ? seg.slice(0, -2) : seg;
    const obj = cur as Record<string, unknown>;
    if (i === segs.length - 1) {
      delete obj[key];
      return;
    }
    cur = seg.endsWith("[]") ? (obj[key] as unknown[])[0] : obj[key];
  }
}

/** A product that satisfies one rule: every field filled, the rule's condition made true. */
function completeProduct(rule: ComplianceRule & { category: string }): ComplianceProduct {
  const metafields: Record<string, unknown> = {};
  for (const f of rule.fields) setAt(metafields, f, "x");
  if (rule.when) {
    const v = rule.when.op === "eq" ? rule.when.value : rule.when.op === "in" ? (rule.when.value as unknown[])[0] : rule.when.op === "notIn" ? "ZZ" : "x";
    const parent = rule.when.field.split(".").slice(0, -1).join(".");
    if (parent) setAt(metafields, parent, {});
    const segs = rule.when.field.split(".");
    let cur = metafields;
    for (const s of segs.slice(0, -1)) cur = cur[s] as Record<string, unknown>;
    cur[segs[segs.length - 1]!] = v;
  }
  const p: ComplianceProduct = { id: "p1", category: rule.category, metafields };
  if (rule.productTypes) p.type = rule.productTypes[0]!;
  return p;
}

const only = (p: ComplianceProfile, rule: ComplianceRule & { category: string }): ComplianceProfile => ({ ...p, rules: [rule] });

describe("compliance registry (FR-014-01)", () => {
  it("loads the us and eu profiles with product and shop rules for electronics, jewelry and food", () => {
    expect(reg.compliance.profiles.map((p) => p.id)).toEqual(["eu", "us"]);
    expect(reg.compliance.categories.map((c) => c.id)).toEqual(["all", "electronics", "jewelry", "food"]);
    expect(profile("us").countries).toEqual(["US"]);
    expect(profile("eu").countries).toContain("DE");
    expect(profile("eu").countries).toHaveLength(27);
    expect(new Set(profile("us").rules.map((r) => r.category))).toEqual(new Set(["all", "electronics", "jewelry", "food"]));
    expect(profile("eu").rules.map((r) => r.id)).toContain("eu.gpsr.manufacturer");
    expect(checkRegistry(reg, legalRefsFor(join(FACTORY_ROOT, "registry")))).toEqual([]);
  });

  it("every rule has a legalRef that exists in docs/reference/compliance-us-eu.md, a severity and a component", () => {
    for (const p of reg.compliance.profiles) {
      for (const r of p.rules) {
        expect(refs.has(r.legalRef), `${r.id} -> ${r.legalRef}`).toBe(true);
        expect(["block", "warn"]).toContain(r.severity);
        expect(r.id.startsWith(`${p.id}.`)).toBe(true);
        for (const f of r.fields) expect(COMPLIANCE_METAFIELD_KEYS as readonly string[]).toContain(f.split(".")[0]);
      }
    }
  });

  it("rejects an unknown legalRef, a foreign metafield key and a rule id outside its profile", () => {
    const broken = structuredClone(reg);
    const us = broken.compliance.profiles.find((p) => p.id === "us")!;
    us.rules.push({ ...us.rules.find((r) => r.scope === "product")!, id: "eu.fake.rule", legalRef: "us.nope", fields: ["custom.x"] });
    const problems = checkRegistry(broken, refs);
    expect(problems.some((p) => p.includes('legalRef "us.nope"'))).toBe(true);
    expect(problems.some((p) => p.includes('klucz metapola "custom"'))).toBe(true);
    expect(problems.some((p) => p.includes('id musi zaczynać się od "us."'))).toBe(true);
  });

  it("parses legal reference ids from the markdown tables only", () => {
    expect(parseLegalRefs("| `eu.gpsr` | x |\n| `not a ref` | y |\ntext `us.fcc`")).toEqual(new Set(["eu.gpsr"]));
  });
});

describe("product data check: one test per rule (NFR-014-03)", () => {
  it.each(productRules.map(({ profile: p, rule }) => [rule.id, p, rule] as const))("%s: complete data passes, every missing field is reported", (_id, p, rule) => {
    const ok = completeProduct(rule);
    expect(checkProducts([ok], [only(p, rule)], [rule.category])).toEqual([]);
    for (const f of rule.fields) {
      const broken = structuredClone(ok);
      deleteAt(broken.metafields, f);
      const issues = checkProducts([broken], [only(p, rule)], [rule.category]);
      expect(issues, f).toHaveLength(1);
      expect(issues[0]).toMatchObject({ product: "p1", profile: p.id, rule: rule.id, severity: rule.severity, legalRef: rule.legalRef });
      expect(issues[0]!.missing).toContain(f);
    }
  });
});

describe("product data check: semantics", () => {
  const us = profile("us");
  const eu = profile("eu");

  it("acceptance: a product without manufacturer passes for US and is blocked for the EU (eu.gpsr.manufacturer)", () => {
    const hub: ComplianceProduct = {
      id: "hub",
      type: "hub",
      metafields: { compliance: { fcc: { type: "sdoc", value: "x" }, prop65: { required: false }, warrantyUrl: "https://example.com/w", safetyWarnings: ["x"], ceDeclarationUrl: "https://example.com/doc", weee: true } },
    };
    expect(checkProducts([hub], [us], ["all", "electronics"]).filter((i) => i.severity === "block")).toEqual([]);
    const euIssues = checkProducts([hub], [eu], ["all", "electronics"]);
    expect(euIssues.filter((i) => i.severity === "block").map((i) => i.rule)).toEqual(["eu.gpsr.manufacturer"]);
  });

  it("rules with product types apply only to those types; exceptions skip a type", () => {
    const energy = eu.rules.find((r) => r.id === "eu.energy-label.label")!;
    expect(checkProducts([{ id: "cable", type: "cable", metafields: {} }], [only(eu, energy)], ["electronics"])).toEqual([]);
    expect(checkProducts([{ id: "m", type: "monitor", metafields: {} }], [only(eu, energy)], ["electronics"])).toHaveLength(1);
    const fcc = us.rules.find((r) => r.id === "us.fcc.authorization")!;
    expect(checkProducts([{ id: "cable", type: "cable", metafields: {} }], [only(us, fcc)], ["electronics"])).toEqual([]);
  });

  it("conditional rules: Prop 65 text only when a warning is required; EU responsible person only for non-EU makers", () => {
    const warning = us.rules.find((r) => r.id === "us.prop65.warning")!;
    expect(checkProducts([{ id: "a", metafields: { compliance: { prop65: { required: false } } } }], [only(us, warning)], ["electronics"])).toEqual([]);
    expect(checkProducts([{ id: "a", metafields: { compliance: { prop65: { required: true } } } }], [only(us, warning)], ["electronics"])).toHaveLength(1);
    const rp = eu.rules.find((r) => r.id === "eu.gpsr.responsible-person")!;
    const maker = (country: string) => ({ compliance: { manufacturer: { name: "M", postalAddress: "A", email: "e", country } } });
    expect(checkProducts([{ id: "de", metafields: maker("DE") }], [only(eu, rp)], ["electronics"])).toEqual([]);
    expect(checkProducts([{ id: "us", metafields: maker("US") }], [only(eu, rp)], ["electronics"])).toHaveLength(1);
  });

  it("allowEmpty: an empty allergen list means 'no major allergens'; a missing list is a gap", () => {
    const allergens = us.rules.find((r) => r.id === "us.food-allergens.major")!;
    expect(checkProducts([{ id: "a", metafields: { food_info: { allergens: [] } } }], [only(us, allergens)], ["food"])).toEqual([]);
    expect(checkProducts([{ id: "a", metafields: { food_info: {} } }], [only(us, allergens)], ["food"])).toHaveLength(1);
  });

  it("list fields check every element (jewelry stones need origin and treatment)", () => {
    const stones = us.rules.find((r) => r.id === "us.ftc-jewelry.stones")!;
    const jewelry = (s: unknown[]) => ({ compliance: { jewelry: { stones: s } } });
    expect(checkProducts([{ id: "band", metafields: jewelry([]) }], [only(us, stones)], ["jewelry"])).toEqual([]);
    const issues = checkProducts([{ id: "ring", metafields: jewelry([{ type: "Diamond", origin: "lab-grown", treatment: "none" }, { type: "Sapphire" }]) }], [only(us, stones)], ["jewelry"]);
    expect(issues[0]!.missing).toEqual(["compliance.jewelry.stones[].origin", "compliance.jewelry.stones[].treatment"]);
    expect(valuesAt({ a: { b: [{ c: 1 }, {}] } }, "a.b[].c")).toEqual([1, undefined]);
  });

  it("rules of other categories do not apply; a product's own category wins over the shop's", () => {
    const food = { id: "f", metafields: {} };
    expect(checkProducts([food], [us], ["all", "electronics"]).some((i) => i.rule.startsWith("us.food"))).toBe(false);
    expect(checkProducts([{ ...food, category: "food" }], [us], ["all", "electronics"]).some((i) => i.rule === "us.food-allergens.major")).toBe(true);
  });

  it("shop rules never produce product issues", () => {
    const issues = checkProducts([{ id: "x", metafields: {} }], reg.compliance.profiles, ["all"]);
    expect(issues).toEqual([]);
  });
});
