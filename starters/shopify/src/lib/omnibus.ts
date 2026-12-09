/**
 * Omnibus (EU 2019/2161, PL "ustawa o informowaniu o cenach"): when a price reduction is announced, the
 * shop shows the lowest price applied in the 30 days before the reduction. Pure logic, unit tested.
 * Same algorithm as the factory's Medusa and WooCommerce backends.
 *
 * History = snapshots of the effective price of a variant in the shop currency, each valid from `at`
 * until the next snapshot. The "current" price is the last snapshot.
 */

export interface PricePoint {
  /** Epoch milliseconds when this price took effect. */
  at: number;
  /** Effective price in minor units (grosze). */
  amount: number;
}

export const DAY_MS = 24 * 60 * 60 * 1000;
export const OMNIBUS_WINDOW_DAYS = 30;
/** History kept in the variant metafield: everything that ended within the last 90 days + the current price. */
export const HISTORY_KEEP_DAYS = 90;

/** Sorted by time, consecutive duplicates merged (a repeated snapshot is not a price change). */
export function normalizeHistory(history: PricePoint[]): PricePoint[] {
  const sorted = [...history].sort((a, b) => a.at - b.at || a.amount - b.amount);
  const out: PricePoint[] = [];
  for (const p of sorted) {
    if (out.length && out[out.length - 1]!.amount === p.amount) continue;
    out.push(p);
  }
  return out;
}

/** Record a new snapshot only when the effective price differs from the last one. */
export function shouldRecord(history: PricePoint[], amount: number): boolean {
  const h = normalizeHistory(history);
  return h.length === 0 || h[h.length - 1]!.amount !== amount;
}

/**
 * Lowest price in effect at any moment of the `windowDays` before the current price took effect.
 * null when there is no earlier price (new product - nothing to disclose).
 */
export function lowestPriceBeforeCurrent(history: PricePoint[], windowDays = OMNIBUS_WINDOW_DAYS): number | null {
  const h = normalizeHistory(history);
  if (h.length < 2) return null;
  const current = h[h.length - 1]!;
  const from = current.at - windowDays * DAY_MS;
  let min: number | null = null;
  for (let i = 0; i < h.length - 1; i++) {
    const validUntil = h[i + 1]!.at;
    if (validUntil <= from) continue; // ended before the window
    min = min === null ? h[i]!.amount : Math.min(min, h[i]!.amount);
  }
  return min;
}

/** Drops snapshots that stopped being in effect more than `keepDays` before `now`; the current price always stays. */
export function prune(history: PricePoint[], now: number, keepDays = HISTORY_KEEP_DAYS): PricePoint[] {
  const h = normalizeHistory(history);
  const cut = now - keepDays * DAY_MS;
  return h.filter((p, i) => i === h.length - 1 || h[i + 1]!.at > cut);
}

/** Stored as JSON in the variant metafield ecomm.price_history (Admin only, not exposed to the storefront). */
export interface StoredHistory {
  v: 1;
  currency: string;
  points: { at: string; amount: number }[];
}

export function parseHistory(raw: string | null | undefined): PricePoint[] {
  if (!raw) return [];
  try {
    const j = JSON.parse(raw) as Partial<StoredHistory>;
    if (!Array.isArray(j.points)) return [];
    return j.points
      .map((p) => ({ at: Date.parse(String(p.at)), amount: Number(p.amount) }))
      .filter((p) => Number.isFinite(p.at) && Number.isInteger(p.amount) && p.amount >= 0);
  } catch {
    return [];
  }
}

export function serializeHistory(points: PricePoint[], currency: string): string {
  const stored: StoredHistory = { v: 1, currency, points: normalizeHistory(points).map((p) => ({ at: new Date(p.at).toISOString(), amount: p.amount })) };
  return JSON.stringify(stored);
}

export interface VariantPriceState {
  price: number;
  historyRaw: string | null;
  lowestRaw: string | null;
}

export interface VariantPricePlan {
  /** New history JSON when it must be written, else null. */
  history: string | null;
  /** "set" with the new metafield JSON, "delete" when the metafield must go, null when unchanged. */
  lowest: { op: "set"; value: string; amount: number } | { op: "delete" } | null;
  recorded: boolean;
}

/** One price-history run for one variant: record the price if it changed, prune, recompute lowest_price_30d. */
export function planVariantPrice(state: VariantPriceState, now: number, currency: string): VariantPricePlan {
  const before = parseHistory(state.historyRaw);
  const recorded = shouldRecord(before, state.price);
  const next = prune(recorded ? [...before, { at: now, amount: state.price }] : before, now);
  const serialized = serializeHistory(next, currency);
  const historyChanged = state.historyRaw === null || !sameJson(state.historyRaw, serialized);
  const lowest = lowestPriceBeforeCurrent(next);
  const map = parseLowest(state.lowestRaw, currency);
  const currentLowest = map[currency] ?? null;
  let lowestOp: VariantPricePlan["lowest"] = null;
  if (lowest !== currentLowest || (state.lowestRaw !== null && !isCanonicalLowest(state.lowestRaw))) {
    const next: Record<string, number> = { ...map };
    if (lowest === null) delete next[currency];
    else next[currency] = lowest;
    lowestOp = Object.keys(next).length ? { op: "set", value: serializeLowest(next), amount: lowest ?? 0 } : state.lowestRaw !== null ? { op: "delete" } : null;
  }
  return { history: historyChanged ? serialized : null, lowest: lowestOp, recorded };
}

/**
 * ecomm.lowest_price_30d (type json, contract SHOPIFY_METAFIELDS.lowestPrice30d of @ecomm/commerce-client-shopify):
 * per-currency minor units, e.g. {"PLN":229000} or {"PLN":259000,"EUR":59900}. A bare integer (older format)
 * is read in the shop currency. The job maintains only the shop-currency entry; other currencies are kept.
 */
export function parseLowest(raw: string | null | undefined, currency: string): Record<string, number> {
  if (raw === null || raw === undefined || raw.trim() === "") return {};
  const t = raw.trim();
  if (/^\d+$/.test(t)) return { [currency]: Number(t) };
  try {
    const j = JSON.parse(t) as unknown;
    if (!j || typeof j !== "object" || Array.isArray(j)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(j as Record<string, unknown>)) {
      if (/^[A-Z]{3}$/.test(k) && typeof v === "number" && Number.isInteger(v) && v >= 0) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function serializeLowest(map: Record<string, number>): string {
  return JSON.stringify(Object.fromEntries(Object.keys(map).sort().map((k) => [k, map[k]!])));
}

function isCanonicalLowest(raw: string): boolean {
  try {
    const j = JSON.parse(raw) as unknown;
    return !!j && typeof j === "object" && !Array.isArray(j) && serializeLowest(j as Record<string, number>) === raw.trim();
  } catch {
    return false;
  }
}

function sameJson(a: string, b: string): boolean {
  try {
    return JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b));
  } catch {
    return false;
  }
}
