/**
 * Co-purchase aggregation for "Customers also bought" (PRD-013 FR-013-03/04, ADR-011). Pure functions, no I/O.
 *
 * Input: baskets = the distinct products of each order (nothing else: no order ids, customers, prices or dates).
 * Output: per product the top K partner products, ranked by lift, ties by handle. Pairs bought together in fewer
 * than `minSupport` orders are dropped (privacy + noise floor). Lift(A,B) = N * n(AB) / (n(A) * n(B)); for a fixed A
 * the ranking only needs n(AB) / n(B), compared with integer cross-multiplication (no float drift, deterministic).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BACKEND_DIR } from "./env.ts";

/** backend/config/recommendations.json (owner: shop team). */
export interface RecommendationsConfig {
  /** Orders processed in the last N days. Default 180 (more than 60 needs the read_all_orders scope). */
  windowDays: number;
  /** Minimum number of orders containing a pair. Default 5. */
  minSupport: number;
  /** Optional share of orders in the window as a floor: effective support = max(minSupport, ceil(share * orders)). Default 0. */
  minSupportShare: number;
  /** Products written per metafield. Default 8. */
  topK: number;
}

export const DEFAULT_RECOMMENDATIONS_CONFIG: RecommendationsConfig = { windowDays: 180, minSupport: 5, minSupportShare: 0, topK: 8 };

/** Distinct products per order considered (bounds the O(n^2) pair count for huge B2B orders). */
export const MAX_PRODUCTS_PER_ORDER = 50;

export function parseRecommendationsConfig(raw: unknown): RecommendationsConfig {
  const c = { ...DEFAULT_RECOMMENDATIONS_CONFIG, ...((raw ?? {}) as Partial<RecommendationsConfig>) };
  const int = (v: unknown, min: number) => typeof v === "number" && Number.isInteger(v) && v >= min;
  if (!int(c.windowDays, 1) || !int(c.minSupport, 1) || !int(c.topK, 1)) throw new Error("config/recommendations.json: windowDays, minSupport and topK must be positive integers");
  if (typeof c.minSupportShare !== "number" || c.minSupportShare < 0 || c.minSupportShare > 1) throw new Error("config/recommendations.json: minSupportShare must be between 0 and 1");
  return { windowDays: c.windowDays, minSupport: c.minSupport, minSupportShare: c.minSupportShare, topK: c.topK };
}

export function loadRecommendationsConfig(dir = BACKEND_DIR): RecommendationsConfig {
  const file = join(dir, "config/recommendations.json");
  return parseRecommendationsConfig(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});
}

export interface ProductRef {
  id: string;
  handle: string;
}

export interface AlsoBoughtResult {
  /** Orders with at least one product. */
  orders: number;
  /** Effective support threshold used. */
  minSupport: number;
  /** Pairs at or above the threshold. */
  pairs: number;
  /** productId -> ranked partner product ids (only products that have any). Sorted by product handle. */
  products: Map<string, string[]>;
}

export function computeAlsoBought(baskets: readonly (readonly ProductRef[])[], cfg: RecommendationsConfig): AlsoBoughtResult {
  const handles = new Map<string, string>();
  const single = new Map<string, number>();
  const pair = new Map<string, Map<string, number>>();
  let orders = 0;
  for (const basket of baskets) {
    const ids = [...new Map(basket.map((p) => [p.id, p])).values()].slice(0, MAX_PRODUCTS_PER_ORDER);
    if (ids.length === 0) continue;
    orders++;
    for (const p of ids) {
      handles.set(p.id, p.handle);
      single.set(p.id, (single.get(p.id) ?? 0) + 1);
    }
    for (const a of ids) {
      for (const b of ids) {
        if (a.id === b.id) continue;
        const row = pair.get(a.id) ?? new Map<string, number>();
        row.set(b.id, (row.get(b.id) ?? 0) + 1);
        pair.set(a.id, row);
      }
    }
  }
  const minSupport = Math.max(cfg.minSupport, Math.ceil(cfg.minSupportShare * orders));
  const handle = (id: string) => handles.get(id) ?? id;
  const products = new Map<string, string[]>();
  let pairs = 0;
  for (const a of [...pair.keys()].sort((x, y) => cmp(handle(x), handle(y)))) {
    const partners = [...pair.get(a)!].filter(([, n]) => n >= minSupport);
    pairs += partners.length;
    if (partners.length === 0) continue;
    // lift(a,b) ∝ n(ab) / n(b): compare n1 * nb2 vs n2 * nb1 (integers)
    partners.sort(([b1, n1], [b2, n2]) => n2 * single.get(b1)! - n1 * single.get(b2)! || cmp(handle(b1), handle(b2)));
    products.set(a, partners.slice(0, cfg.topK).map(([b]) => b));
  }
  return { orders, minSupport, pairs: pairs / 2, products };
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Bulk operation JSONL (groupObjects: false): order lines `{"id":"gid://shopify/Order/1","test":false}` followed by
 * their line items `{"product":{"id":…,"handle":…},"__parentId":"gid://shopify/Order/1"}`. Returns baskets only:
 * the order ids are used for grouping and dropped. Test orders are skipped unless `includeTest`.
 */
export function basketsFromJsonl(jsonl: string, includeTest: boolean): ProductRef[][] {
  const orders = new Map<string, { test: boolean; products: ProductRef[] }>();
  for (const line of jsonl.split("\n")) {
    if (!line.trim()) continue;
    const o = JSON.parse(line) as { id?: string; test?: boolean; __parentId?: string; product?: { id?: string; handle?: string } | null };
    if (o.__parentId) {
      const parent = orders.get(o.__parentId) ?? { test: false, products: [] };
      if (o.product?.id && o.product.handle) parent.products.push({ id: o.product.id, handle: o.product.handle });
      orders.set(o.__parentId, parent);
    } else if (o.id) {
      const known = orders.get(o.id);
      orders.set(o.id, { test: o.test === true, products: known?.products ?? [] });
    }
  }
  return [...orders.values()].filter((o) => includeTest || !o.test).map((o) => o.products);
}
