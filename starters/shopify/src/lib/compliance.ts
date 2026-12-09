/**
 * Compliance gate for the product import (PRD-014 FR-014-04, ADR-010). Rules come from config/compliance.json,
 * which the generator writes from the factory registry (registry/compliance) for this shop's markets and niche.
 * Product legal data comes from a sidecar JSON file (default data/compliance.json, keyed by handle or SKU):
 *
 *   { "aurora-anc-headphones": { "type": "headphones", "compliance": { ... }, "food_info": { ... } } }
 *
 * A product that misses a `block` field for any active market is not imported; `warn` gaps only go to the report.
 * Same algorithm as checkProducts() in the factory's @ecomm/registry (a factory test keeps them in parity).
 * Pure functions + one writer; zero dependencies (Node type stripping).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { AdminClient } from "./admin.ts";
import type { MetafieldDefinitionSpec } from "./metafields.ts";
import { type ProductDraft, setMetafields } from "./products.ts";

export interface ComplianceCondition {
  field: string;
  op: "eq" | "in" | "notIn" | "present";
  value?: unknown;
}

export interface ComplianceRuleConfig {
  id: string;
  category: string;
  severity: "block" | "warn";
  legalRef: string;
  component: string;
  fields: string[];
  allowEmpty?: string[];
  productTypes?: string[];
  exceptProductTypes?: string[];
  when?: ComplianceCondition;
}

export interface ComplianceConfig {
  registryVersion: string;
  categories: string[];
  profiles: { id: string; label: string; countries: string[]; rules: ComplianceRuleConfig[] }[];
}

/** Legal data of one product: catalogue type + metafield values (namespace "ecomm"). */
export interface ProductLegalData {
  type?: string;
  category?: string;
  compliance?: Record<string, unknown>;
  food_info?: Record<string, unknown>;
}

export interface ComplianceIssue {
  product: string;
  profile: string;
  rule: string;
  severity: "block" | "warn";
  legalRef: string;
  missing: string[];
}

/**
 * Metafield definitions the storefront reads for compliance (mirror of SHOPIFY_METAFIELDS.compliance in the
 * Shopify client). ecomm.food_info is already in METAFIELD_DEFINITIONS.
 */
export const COMPLIANCE_METAFIELD_DEFINITIONS: readonly MetafieldDefinitionSpec[] = [
  {
    ownerType: "PRODUCT",
    key: "compliance",
    type: "json",
    name: "Zgodność z przepisami",
    description: "JSON w kształcie ProductCompliance (storefront-kit): producent (GPSR), FCC, Prop 65, gwarancja, etykiety energetyczne, ładowarka, bateria, biżuteria (FTC), żywność.",
    storefront: "PUBLIC_READ",
  },
];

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

function conditionHolds(cond: ComplianceCondition | undefined, data: Record<string, unknown>): boolean {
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

/** Issues of one product against every profile of the config (profile order, then rule order). */
export function checkProduct(id: string, data: ProductLegalData | undefined, config: ComplianceConfig): ComplianceIssue[] {
  const metafields: Record<string, unknown> = { compliance: data?.compliance, food_info: data?.food_info };
  const cats = data?.category ? [data.category] : config.categories;
  const issues: ComplianceIssue[] = [];
  for (const profile of config.profiles) {
    for (const rule of profile.rules) {
      if (!cats.includes(rule.category)) continue;
      if (rule.productTypes && !(data?.type && rule.productTypes.includes(data.type))) continue;
      if (rule.exceptProductTypes && data?.type && rule.exceptProductTypes.includes(data.type)) continue;
      if (!conditionHolds(rule.when, metafields)) continue;
      const allow = new Set(rule.allowEmpty ?? []);
      const missing = rule.fields.filter((f) => {
        const values = valuesAt(metafields, f);
        // An empty list fans out to no elements: "every element has X" holds (the list itself is checked by its own path).
        return values.some((v) => !isPresent(v, allow.has(f)));
      });
      if (missing.length) issues.push({ product: id, profile: profile.id, rule: rule.id, severity: rule.severity, legalRef: rule.legalRef, missing });
    }
  }
  return issues;
}

export function loadComplianceConfig(file: string): ComplianceConfig | null {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as ComplianceConfig) : null;
}

export function loadLegalData(file: string): Record<string, ProductLegalData> {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, ProductLegalData>) : {};
}

/** Legal data of a draft: by handle, else by the SKU of its first variant. */
export function legalDataFor(d: ProductDraft, data: Record<string, ProductLegalData>): ProductLegalData | undefined {
  return data[d.handle] ?? (d.variants[0] ? data[d.variants[0].sku] : undefined);
}

export interface GateResult {
  accepted: ProductDraft[];
  rejected: { handle: string; issues: ComplianceIssue[] }[];
  issues: ComplianceIssue[];
  report: Record<string, unknown>;
}

/** Splits drafts into importable and rejected (any `block` issue). Without a config the gate lets everything pass. */
export function complianceGate(drafts: readonly ProductDraft[], data: Record<string, ProductLegalData>, config: ComplianceConfig | null): GateResult {
  if (!config) {
    return { accepted: [...drafts], rejected: [], issues: [], report: { compliance: "disabled: config/compliance.json not found", accepted: drafts.map((d) => d.handle), rejected: [], warnings: [] } };
  }
  const accepted: ProductDraft[] = [];
  const rejected: GateResult["rejected"] = [];
  const issues: ComplianceIssue[] = [];
  for (const d of drafts) {
    const own = checkProduct(d.handle, legalDataFor(d, data), config);
    issues.push(...own);
    if (own.some((i) => i.severity === "block")) rejected.push({ handle: d.handle, issues: own.filter((i) => i.severity === "block") });
    else accepted.push(d);
  }
  const report = {
    registryVersion: config.registryVersion,
    profiles: config.profiles.map((p) => p.id),
    categories: config.categories,
    accepted: accepted.map((d) => d.handle),
    rejected,
    warnings: issues.filter((i) => i.severity === "warn"),
  };
  return { accepted, rejected, issues, report };
}

export function writeImportReport(file: string, report: Record<string, unknown>): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
}

/** Writes ecomm.compliance / ecomm.food_info of an imported product (skipped in dry run or without data). */
export async function writeLegalMetafields(client: AdminClient, productId: string | undefined, data: ProductLegalData | undefined, dryRun = false): Promise<void> {
  if (!productId || !data || dryRun) return;
  const metafields: { ownerId: string; key: string; type: string; value: string }[] = [];
  if (data.compliance) metafields.push({ ownerId: productId, key: "compliance", type: "json", value: JSON.stringify(data.type && !data.compliance["productType"] ? { ...data.compliance, productType: data.type } : data.compliance) });
  if (data.food_info) metafields.push({ ownerId: productId, key: "food_info", type: "json", value: JSON.stringify(data.food_info) });
  if (metafields.length) await setMetafields(client, metafields);
}
