import { z } from "zod";

/**
 * Market-aware compliance as data (ADR-010, PRD-014). Profiles live in registry/compliance/<profile>/*.yaml:
 * `profile.yaml` (market meta) + one file per product category with its rules. Pure schemas and functions:
 * no clock, env or network.
 */

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/**
 * Metafield keys (Shopify namespace "ecomm") that compliance rules may read. The first segment of every rule field
 * must be one of these; a factory test keeps the list in sync with SHOPIFY_METAFIELDS of the Shopify client.
 *   compliance -> ecomm.compliance (json, ProductCompliance in storefront-kit)
 *   food_info  -> ecomm.food_info  (json, FoodInfo in storefront-kit)
 */
export const COMPLIANCE_METAFIELD_KEYS = ["compliance", "food_info"] as const;

/**
 * Storefront components a rule can point to. Product components render on the product page from product data,
 * shop components are template-wide (price, footer, consent). templates/atelier maps every name (test-enforced).
 */
export const COMPLIANCE_COMPONENTS = [
  "AllergenStatement",
  "BatteryInfo",
  "CeDeclaration",
  "ChargerPictogram",
  "ConsentBanner",
  "EnergyGuideUS",
  "EnergyLabelEU",
  "FccInfo",
  "FoodInformation",
  "FooterLegalLinks",
  "GpcSignal",
  "JewelryDisclosure",
  "ManufacturerInfo",
  "OmnibusPrice",
  "PerishableNotice",
  "PriceTaxNote",
  "PrivacyChoicesLink",
  "Prop65Warning",
  "ReviewsPolicy",
  "SafetyWarnings",
  "ShippingInfo",
  "WarrantyLink",
  "WeeeNotice",
  "WithdrawalFunction",
] as const;
export type ComplianceComponent = (typeof COMPLIANCE_COMPONENTS)[number];

/** `compliance.manufacturer.name`, `compliance.jewelry.stones[].origin` (`[]` = every element of the list). */
const fieldPath = z.string().regex(/^[a-z_]+(\.[a-zA-Z0-9_]+(\[\])?)+$/, "Pole: <klucz metapola>.<ścieżka>, np. compliance.manufacturer.name");

export const productConditionSchema = z.strictObject({
  field: fieldPath,
  op: z.enum(["eq", "in", "notIn", "present"]),
  value: z.unknown().optional(),
});
export type ProductCondition = z.infer<typeof productConditionSchema>;

export const complianceRuleSchema = z
  .strictObject({
    /** `<profile>.<legal area>.<what>`, e.g. eu.gpsr.manufacturer. */
    id: z.string().regex(/^[a-z]+(\.[a-z0-9]+(-[a-z0-9]+)*)+$/),
    label: z.string().min(1),
    /** Entry id in docs/reference/compliance-us-eu.md (first column). */
    legalRef: z.string().regex(/^[a-z]+\.[a-z0-9-]+$/),
    /** product = checked per product against its data; shop = template-wide behaviour (no product data). */
    scope: z.enum(["product", "shop"]),
    severity: z.enum(["block", "warn"]),
    component: z.enum(COMPLIANCE_COMPONENTS),
    /** Required product data (metafield key + JSON path). Empty for shop rules. */
    fields: z.array(fieldPath),
    /** Fields whose value may be an empty list (e.g. "no major allergens"). */
    allowEmpty: z.array(fieldPath).optional(),
    /** Product types (catalogue `type`) the rule applies to; absent = every product of the category. */
    productTypes: z.array(id).optional(),
    exceptProductTypes: z.array(id).optional(),
    /** Extra condition on the product's own data, e.g. EU responsible person only for non-EU manufacturers. */
    when: productConditionSchema.optional(),
    since: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    /** planned = the template has no implementation yet (shown as a gap in the compliance matrix). */
    implementation: z.enum(["available", "planned"]).default("available"),
    note: z.string().optional(),
  })
  .superRefine((r, ctx) => {
    if (r.scope === "product" && r.fields.length === 0) ctx.addIssue({ code: "custom", message: "reguła product wymaga pól (fields)" });
    if (r.scope === "shop" && r.fields.length > 0) ctx.addIssue({ code: "custom", message: "reguła shop nie ma pól produktu" });
    for (const f of r.allowEmpty ?? []) if (!r.fields.includes(f)) ctx.addIssue({ code: "custom", message: `allowEmpty: "${f}" spoza fields` });
  });
export type ComplianceRule = z.infer<typeof complianceRuleSchema>;

export const complianceRuleFileSchema = z.strictObject({
  category: id,
  rules: z.array(complianceRuleSchema).min(1),
});

export const complianceProfileMetaSchema = z.strictObject({
  id,
  label: z.string(),
  /** Selling countries (ISO 3166-1 alpha-2) that activate the profile. */
  countries: z.array(z.string().regex(/^[A-Z]{2}$/)).min(1),
  /** How shelf prices are shown on this market (FR-014-06). */
  priceDisplay: z.enum(["gross", "net-plus-tax"]),
  /** Language of mandatory texts (safety warnings) - informational. */
  textLanguage: z.string(),
});

export const complianceCategoriesSchema = z.strictObject({
  categories: z
    .array(
      z.strictObject({
        id,
        label: z.string(),
        /** Niche ids (registry/niches.yaml) that put a shop in this category. "all" has none and always applies. */
        niches: z.array(id),
      }),
    )
    .min(1),
});

export interface ComplianceProfile extends z.infer<typeof complianceProfileMetaSchema> {
  /** Rules in category order (categories.yaml), then id. Each carries its category. */
  rules: (ComplianceRule & { category: string })[];
}

export interface ComplianceRegistry {
  categories: z.infer<typeof complianceCategoriesSchema>["categories"];
  profiles: ComplianceProfile[];
}

// ---------------------------------------------------------------------------
// legal references
// ---------------------------------------------------------------------------

/** Ids from the first column of docs/reference/compliance-us-eu.md (`| \`eu.gpsr\` | ...`). */
export function parseLegalRefs(markdown: string): Set<string> {
  const out = new Set<string>();
  for (const line of markdown.split(/\r?\n/)) {
    const m = /^\|\s*`([a-z]+\.[a-z0-9-]+)`\s*\|/.exec(line);
    if (m) out.add(m[1]!);
  }
  return out;
}

/** Cross-reference checks of the compliance part of the registry (FR-014-01). */
export function checkCompliance(c: ComplianceRegistry, nicheIds: Set<string>, legalRefs: Set<string> | undefined): string[] {
  const problems: string[] = [];
  const catIds = new Set(c.categories.map((x) => x.id));
  if (!catIds.has("all")) problems.push('compliance/categories.yaml: brak kategorii "all"');
  for (const cat of c.categories) for (const n of cat.niches) if (!nicheIds.has(n)) problems.push(`compliance/categories.yaml: ${cat.id}: nisza "${n}" spoza registry/niches.yaml`);
  const seenProfiles = new Set<string>();
  const seenRules = new Set<string>();
  const countryOwner = new Map<string, string>();
  for (const p of c.profiles) {
    if (seenProfiles.has(p.id)) problems.push(`compliance: zduplikowany profil "${p.id}"`);
    seenProfiles.add(p.id);
    for (const country of p.countries) {
      const other = countryOwner.get(country);
      if (other) problems.push(`compliance/${p.id}: kraj ${country} należy już do profilu "${other}"`);
      countryOwner.set(country, p.id);
    }
    for (const r of p.rules) {
      const where = `compliance/${p.id}/${r.category}: ${r.id}`;
      if (seenRules.has(r.id)) problems.push(`${where}: zduplikowane id reguły`);
      seenRules.add(r.id);
      if (r.id.split(".")[0] !== p.id) problems.push(`${where}: id musi zaczynać się od "${p.id}."`);
      if (!catIds.has(r.category)) problems.push(`${where}: kategoria "${r.category}" spoza compliance/categories.yaml`);
      if (legalRefs && !legalRefs.has(r.legalRef)) problems.push(`${where}: legalRef "${r.legalRef}" nie istnieje w docs/reference/compliance-us-eu.md`);
      for (const f of [...r.fields, ...(r.when ? [r.when.field] : [])]) {
        const key = f.split(".")[0]!;
        if (!(COMPLIANCE_METAFIELD_KEYS as readonly string[]).includes(key)) problems.push(`${where}: pole "${f}" — klucz metapola "${key}" spoza ${COMPLIANCE_METAFIELD_KEYS.join(", ")}`);
      }
      if (r.scope === "product" && r.category === "all") problems.push(`${where}: reguła product musi mieć kategorię produktu (nie "all")`);
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------
// product data check (FR-014-03, NFR-014-03)
// ---------------------------------------------------------------------------

/** A product to check: its catalogue type and its metafield values (namespace "ecomm", JSON already parsed). */
export interface ComplianceProduct {
  /** Handle, SKU or id - used in reports. */
  id: string;
  title?: string;
  /** Catalogue product type matched against rule productTypes (e.g. headphones, monitor, ring). */
  type?: string;
  /** Compliance category (electronics, jewelry, food); absent = the shop's categories apply. */
  category?: string;
  metafields: Record<string, unknown>;
}

export interface ComplianceIssue {
  product: string;
  profile: string;
  rule: string;
  severity: "block" | "warn";
  legalRef: string;
  missing: string[];
}

/** Values found at a path; `[]` fans out over list elements. A missing intermediate yields `undefined`. */
export function valuesAt(root: unknown, path: string): unknown[] {
  let cur: unknown[] = [root];
  for (const seg of path.split(".")) {
    const each = seg.endsWith("[]");
    const key = each ? seg.slice(0, -2) : seg;
    const next: unknown[] = [];
    for (const v of cur) {
      const child = v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>)[key] : undefined;
      if (each) {
        if (Array.isArray(child)) next.push(...child);
        else next.push(undefined);
      } else next.push(child);
    }
    cur = next;
  }
  return cur;
}

function isPresent(v: unknown, allowEmpty: boolean): boolean {
  if (v === undefined || v === null) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (typeof v === "number") return Number.isFinite(v);
  if (Array.isArray(v)) return allowEmpty || v.length > 0;
  return true;
}

function conditionHolds(cond: ProductCondition | undefined, data: Record<string, unknown>): boolean {
  if (!cond) return true;
  const values = valuesAt(data, cond.field);
  const v = values[0];
  const list = Array.isArray(cond.value) ? (cond.value as unknown[]) : [];
  switch (cond.op) {
    case "present":
      return values.some((x) => isPresent(x, false));
    case "eq":
      return v === cond.value;
    case "in":
      return list.includes(v);
    case "notIn":
      return v !== undefined && v !== null && !list.includes(v);
  }
}

/** Whether a product rule applies to a product of `category` with catalogue `type`. */
export function ruleApplies(rule: ComplianceRule & { category: string }, product: ComplianceProduct, categories: readonly string[]): boolean {
  if (rule.scope !== "product") return false;
  const cats = product.category ? [product.category] : categories;
  if (!cats.includes(rule.category)) return false;
  if (rule.productTypes && !(product.type && rule.productTypes.includes(product.type))) return false;
  if (rule.exceptProductTypes && product.type && rule.exceptProductTypes.includes(product.type)) return false;
  return conditionHolds(rule.when, product.metafields);
}

/** Missing fields of one product for one rule ([] = satisfied). */
export function missingFields(rule: ComplianceRule, product: ComplianceProduct): string[] {
  const allow = new Set(rule.allowEmpty ?? []);
  return rule.fields.filter((f) => {
    const values = valuesAt(product.metafields, f);
    // An empty list fans out to no elements: "every element has X" holds (the list itself is checked by its own path).
    return values.some((v) => !isPresent(v, allow.has(f)));
  });
}

/**
 * Checks products against the product rules of the given profiles and shop categories. Issues are ordered by
 * product (input order), profile (input order), then rule order of the profile - deterministic.
 */
export function checkProducts(products: readonly ComplianceProduct[], profiles: readonly ComplianceProfile[], categories: readonly string[]): ComplianceIssue[] {
  const issues: ComplianceIssue[] = [];
  for (const product of products) {
    for (const profile of profiles) {
      for (const rule of profile.rules) {
        if (!ruleApplies(rule, product, categories)) continue;
        const missing = missingFields(rule, product);
        if (missing.length) issues.push({ product: product.id, profile: profile.id, rule: rule.id, severity: rule.severity, legalRef: rule.legalRef, missing });
      }
    }
  }
  return issues;
}
