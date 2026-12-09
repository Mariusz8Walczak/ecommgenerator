/**
 * Product recommendations (PRD-013, ADR-011) - platform-neutral types and pure helpers.
 *
 * Every result carries a `source`; the storefront derives the widget heading ONLY from the source (FR-013-02),
 * so a list that does not come from real co-purchases can never be labelled "Customers also bought".
 * Clients that have no recommendations leave `capabilities.recommendations` unset and the UI hides the widgets.
 */
import type { ProductSummary } from "./types.js";

/** What the caller asks for (FR-013-01; `compatible` = FR-013-07 accessories rule). */
export type RecommendationIntent = "alsoBought" | "complementary" | "related" | "buyAgain" | "compatible";

/**
 * Where the items really come from - the only input of the widget label (ADR-011 table):
 * alsoBought = own co-purchase aggregate (ecomm.also_bought) | complementary = platform COMPLEMENTARY or a manual
 * pairing | related = platform RELATED / similarity rule | buyAgain = the customer's orders | compatible = data rule
 * on product attributes | recentlyViewed = browser history.
 */
export type RecommendationSource = "alsoBought" | "complementary" | "related" | "buyAgain" | "compatible" | "recentlyViewed";

export const RECOMMENDATION_INTENTS: readonly RecommendationIntent[] = ["alsoBought", "complementary", "related", "buyAgain", "compatible"];

export interface RecommendationQuery {
  intent: RecommendationIntent;
  /** Product page: the product the recommendations are for. */
  productId?: string;
  /**
   * Cart whose contents are excluded from the results (FR-013-05). Without `productId` the cart lines are the
   * seeds (cart page widget); `cartLineIds` narrows the seeds to some lines.
   */
  cartId?: string;
  cartLineIds?: string[];
  /** Max items (default DEFAULT_RECOMMENDATION_LIMIT, capped at MAX_RECOMMENDATION_LIMIT). */
  limit?: number;
}

export interface Recommendations {
  items: ProductSummary[];
  source: RecommendationSource;
}

export const DEFAULT_RECOMMENDATION_LIMIT = 8;
export const MAX_RECOMMENDATION_LIMIT = 20;

export function recommendationLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return DEFAULT_RECOMMENDATION_LIMIT;
  return Math.min(MAX_RECOMMENDATION_LIMIT, Math.max(1, Math.floor(limit)));
}

/** Source of a result for an intent (1:1 today; kept as a function so a client cannot invent a label). */
export function sourceForIntent(intent: RecommendationIntent): RecommendationSource {
  return intent;
}

export function emptyRecommendations(intent: RecommendationIntent): Recommendations {
  return { items: [], source: sourceForIntent(intent) };
}

/**
 * FR-013-05: drops unavailable products, the seed products, products already in the cart and duplicates, then cuts
 * to `limit`. Market availability is the client's job (Shopify: `@inContext` + availableForSale).
 */
export function filterRecommendations(items: ProductSummary[], exclude: Iterable<string>, limit: number): ProductSummary[] {
  const skip = new Set(exclude);
  const out: ProductSummary[] = [];
  for (const s of items) {
    if (!s.inStock || skip.has(s.id)) continue;
    skip.add(s.id);
    out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}

/** Round-robin merge of ranked id lists (one per seed product), first occurrence wins. Deterministic. */
export function mergeRanked(lists: readonly (readonly string[])[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) {
    for (const l of lists) {
      const id = l[i];
      if (id !== undefined && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// compatibility rules (FR-013-07): data, not code - shops keep them in config/compatibility.json
// ---------------------------------------------------------------------------

export type CompatibilityValue = string | number | boolean | null | string[];
/** Product attributes the rules read (Shopify: metafield ecomm.compatibility, JSON object). */
export type CompatibilityAttributes = Record<string, CompatibilityValue>;

export interface CompatibilityCondition {
  /** Attribute of the candidate (e.g. a charger). */
  field: string;
  op: "eq" | "ne" | "gte" | "lte" | "includes";
  /** Compare with a constant... */
  value?: CompatibilityValue;
  /** ...or with this attribute of the device. */
  deviceField?: string;
  /** Condition applies only when the device matches this (e.g. `{ "usbPd": true }`). */
  if?: CompatibilityAttributes;
}

export interface CompatibilityRule {
  id: string;
  /** Device precondition (e.g. `{ "chargerIncluded": false }`). */
  when: CompatibilityAttributes;
  /** Where candidates come from: a category/collection handle and an attribute filter. */
  candidates: { collection?: string; where?: CompatibilityAttributes };
  match: CompatibilityCondition[];
  /** Order of results; ties by slug. Default: slug. */
  sort?: { field: string; order: "asc" | "desc" };
}

export interface CompatibilityConfig {
  version: 1;
  rules: CompatibilityRule[];
}

/** FR-013-07 example: a device sold without a charger -> USB-C chargers with enough power, and USB PD when the device uses it. */
export const DEFAULT_COMPATIBILITY_CONFIG: CompatibilityConfig = {
  version: 1,
  rules: [
    {
      id: "usb-c-charger-for-device-without-charger",
      when: { chargerIncluded: false },
      candidates: { collection: "chargers", where: { type: "charger", connector: "usb-c" } },
      match: [
        { field: "maxW", op: "gte", deviceField: "minW" },
        { field: "usbPd", op: "eq", value: true, if: { usbPd: true } },
      ],
      sort: { field: "maxW", order: "asc" },
    },
  ],
};

function same(a: CompatibilityValue | undefined, b: CompatibilityValue | undefined): boolean {
  if (Array.isArray(a)) return typeof b === "string" ? a.includes(b) : JSON.stringify(a) === JSON.stringify(b);
  return a === b;
}

/** Every key of `pattern` equals the attribute (an array attribute matches when it contains the value). */
export function matchesAttributes(attrs: CompatibilityAttributes, pattern: CompatibilityAttributes | undefined): boolean {
  return Object.entries(pattern ?? {}).every(([k, v]) => same(attrs[k], v));
}

function test(cond: CompatibilityCondition, device: CompatibilityAttributes, cand: CompatibilityAttributes): boolean {
  if (cond.if && !matchesAttributes(device, cond.if)) return true;
  const left = cand[cond.field];
  const right = cond.deviceField !== undefined ? device[cond.deviceField] : cond.value;
  if (left === undefined || right === undefined) return false;
  switch (cond.op) {
    case "eq":
      return same(left, right);
    case "ne":
      return !same(left, right);
    case "gte":
      return typeof left === "number" && typeof right === "number" && left >= right;
    case "lte":
      return typeof left === "number" && typeof right === "number" && left <= right;
    case "includes":
      return Array.isArray(left) && typeof right === "string" && left.includes(right);
  }
}

export interface CompatibilityCandidate {
  id: string;
  slug: string;
  attributes: CompatibilityAttributes;
}

/** Rules whose `when` matches the device. */
export function applicableRules(config: CompatibilityConfig, device: CompatibilityAttributes): CompatibilityRule[] {
  return config.rules.filter((r) => matchesAttributes(device, r.when));
}

/** Ids of the candidates the rule accepts for the device, ordered by `rule.sort`, ties by slug. Pure. */
export function compatibleIds(rule: CompatibilityRule, device: CompatibilityAttributes, candidates: readonly CompatibilityCandidate[]): string[] {
  const ok = candidates.filter((c) => matchesAttributes(c.attributes, rule.candidates.where) && rule.match.every((m) => test(m, device, c.attributes)));
  const key = rule.sort;
  return [...ok]
    .sort((a, b) => {
      if (key) {
        const x = a.attributes[key.field];
        const y = b.attributes[key.field];
        if (typeof x === "number" && typeof y === "number" && x !== y) return key.order === "asc" ? x - y : y - x;
      }
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    })
    .map((c) => c.id);
}

/** Parses a compatibility JSON value (metafield / fixture); anything that is not a plain object -> null. */
export function parseCompatibilityAttributes(raw: unknown): CompatibilityAttributes | null {
  let v = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out: CompatibilityAttributes = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (x === null || typeof x === "string" || typeof x === "number" || typeof x === "boolean") out[k] = x;
    else if (Array.isArray(x) && x.every((i) => typeof i === "string")) out[k] = x as string[];
  }
  return out;
}

/** Validates a config file (config/compatibility.json); throws with the reason. */
export function parseCompatibilityConfig(raw: unknown): CompatibilityConfig {
  const c = raw as Partial<CompatibilityConfig> | null;
  if (!c || c.version !== 1 || !Array.isArray(c.rules)) throw new Error("compatibility config: expected { version: 1, rules: [...] }");
  for (const r of c.rules) {
    if (!r || typeof r.id !== "string" || typeof r.when !== "object" || !r.candidates || !Array.isArray(r.match)) throw new Error(`compatibility config: malformed rule ${JSON.stringify(r?.id)}`);
    for (const m of r.match) {
      if (!["eq", "ne", "gte", "lte", "includes"].includes(m.op)) throw new Error(`compatibility config: rule ${r.id}: unknown op ${String(m.op)}`);
      if ((m.value === undefined) === (m.deviceField === undefined)) throw new Error(`compatibility config: rule ${r.id}: condition on ${m.field} needs exactly one of value / deviceField`);
    }
  }
  return c as CompatibilityConfig;
}
