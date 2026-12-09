/**
 * Recommendations for ShopifyCommerceClient (PRD-013, ADR-011). Source of each intent:
 *
 * | intent        | Storefront API / data                                                    | source        |
 * |---------------|--------------------------------------------------------------------------|---------------|
 * | related       | productRecommendations(productId, intent: RELATED)                       | related       |
 * | complementary | metafield ecomm.pairs_with (manual) else productRecommendations(COMPLEMENTARY) | complementary |
 * | alsoBought    | metafield ecomm.also_bought (written by backend compute-also-bought job)  | alsoBought    |
 * | compatible    | ecomm.compatibility of the product + rules (config/compatibility.json)   | compatible    |
 * | buyAgain      | needs Customer Account API (customerAccounts: false) -> always empty      | buyAgain      |
 *
 * Filters (FR-013-05): the seed products, cart contents and products not available for sale are dropped. Market
 * availability comes from `@inContext(country)`: productRecommendations / nodes return null for products not
 * published to the market, and availableForSale is market-specific.
 * Cache (NFR-013-02): the unfiltered per-seed list is cached for `ttlMs` (default 10 min) under
 * market + intent + product; cart filtering runs after the cache.
 */
import {
  applicableRules,
  compatibleIds,
  emptyRecommendations,
  filterRecommendations,
  mergeRanked,
  parseCompatibilityAttributes,
  recommendationLimit,
  type CompatibilityCandidate,
  type CompatibilityConfig,
  type RecommendationQuery,
  type Recommendations,
} from "@ecomm/storefront-kit";
import { metafield, toSummary } from "./mapping.js";
import { SHOPIFY_METAFIELDS } from "./metafields.js";
import { PAGE_MAX, Q_PRODUCT_RECOMMENDATIONS, Q_PRODUCTS_BY_IDS, Q_RECOMMENDATION_CANDIDATES } from "./queries.js";
import type { SfCart, SfMetafield, SfProductCard } from "./storefront-api-types.js";

export const RECOMMENDATIONS_TTL_MS = 10 * 60 * 1000;
/** Seeds used for a cart widget (first lines win) - bounds the number of API calls per page. */
const MAX_SEEDS = 3;
/** Candidates scanned per compatibility rule. */
const MAX_CANDIDATES = 100;
const PRODUCT_GID = /^gid:\/\/shopify\/Product\/\d+$/;

export interface RecommenderDeps {
  request<T>(query: string, variables?: Record<string, unknown>): Promise<T>;
  /** Market key for cache entries (country). */
  market: string;
  ttlMs: number;
  now: () => number;
  compatibility: CompatibilityConfig;
  /** Raw cart (null when unknown/finished) - for seeds and exclusions. */
  rawCart(cartId: string): Promise<SfCart | null>;
}

interface Entry {
  at: number;
  value: Promise<unknown>;
}

/** Product ids from a list.product_reference metafield value (JSON array of GIDs). */
export function referenceIds(list: (SfMetafield | null)[] | undefined, def: { namespace: string; key: string }): string[] {
  const raw = metafield(list, def);
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && PRODUCT_GID.test(x)) : [];
  } catch {
    return [];
  }
}

export class ShopifyRecommender {
  private readonly cache = new Map<string, Entry>();

  constructor(private readonly deps: RecommenderDeps) {}

  private remember<T>(key: string, load: () => Promise<T>): Promise<T> {
    const { ttlMs, now } = this.deps;
    if (ttlMs > 0) {
      const hit = this.cache.get(key);
      if (hit && now() - hit.at < ttlMs) return hit.value as Promise<T>;
      // drop expired entries so a long-running SSR process does not grow without bound
      for (const [k, e] of this.cache) if (now() - e.at >= ttlMs) this.cache.delete(k);
    }
    const value = load();
    if (ttlMs > 0) {
      this.cache.set(key, { at: now(), value });
      value.catch(() => this.cache.delete(key));
    }
    return value;
  }

  private static cards(list: (Partial<SfProductCard> | null)[] | null | undefined): SfProductCard[] {
    return (list ?? []).filter((c): c is SfProductCard => !!c?.id && !!c.handle);
  }

  /** Cards in the order of `ids`; unknown ids and products outside the market (null nodes) are dropped. */
  private async byIds(ids: string[]): Promise<SfProductCard[]> {
    const valid = [...new Set(ids.filter((id) => PRODUCT_GID.test(id)))];
    const found = new Map<string, SfProductCard>();
    for (let i = 0; i < valid.length; i += PAGE_MAX) {
      const d = await this.deps.request<{ nodes: (Partial<SfProductCard> | null)[] }>(Q_PRODUCTS_BY_IDS, { ids: valid.slice(i, i + PAGE_MAX) });
      for (const c of ShopifyRecommender.cards(d.nodes)) found.set(c.id, c);
    }
    return valid.map((id) => found.get(id)).filter((c): c is SfProductCard => c !== undefined);
  }

  private seedCard(id: string): Promise<SfProductCard | null> {
    return this.remember(`seed:${this.deps.market}:${id}`, async () => (await this.byIds([id]))[0] ?? null);
  }

  private async native(seed: string, intent: "RELATED" | "COMPLEMENTARY"): Promise<SfProductCard[]> {
    const d = await this.deps.request<{ productRecommendations: (Partial<SfProductCard> | null)[] | null }>(Q_PRODUCT_RECOMMENDATIONS, { productId: seed, intent });
    return ShopifyRecommender.cards(d.productRecommendations);
  }

  /** Ranked candidate cards for one seed product (unfiltered, cached per market + intent + product). */
  private ranked(intent: RecommendationQuery["intent"], seed: string): Promise<SfProductCard[]> {
    return this.remember(`rec:${this.deps.market}:${intent}:${seed}`, async () => {
      switch (intent) {
        case "related":
          return this.native(seed, "RELATED");
        case "complementary": {
          const card = await this.seedCard(seed);
          if (!card) return [];
          const manual = referenceIds(card.metafields, SHOPIFY_METAFIELDS.pairsWith);
          return manual.length ? this.byIds(manual) : this.native(seed, "COMPLEMENTARY");
        }
        case "alsoBought":
          return this.byIds(referenceIds((await this.seedCard(seed))?.metafields, SHOPIFY_METAFIELDS.alsoBought));
        case "compatible":
          return this.compatible(seed);
        default:
          return [];
      }
    });
  }

  private async compatible(seed: string): Promise<SfProductCard[]> {
    const device = parseCompatibilityAttributes(metafield((await this.seedCard(seed))?.metafields, SHOPIFY_METAFIELDS.compatibility));
    if (!device) return [];
    const lists: string[][] = [];
    const byId = new Map<string, SfProductCard>();
    for (const rule of applicableRules(this.deps.compatibility, device)) {
      if (!rule.candidates.collection) continue;
      const d = await this.deps.request<{ collection: { products: { nodes: SfProductCard[] } } | null }>(Q_RECOMMENDATION_CANDIDATES, { handle: rule.candidates.collection, first: MAX_CANDIDATES });
      const candidates: CompatibilityCandidate[] = [];
      for (const c of ShopifyRecommender.cards(d.collection?.products.nodes)) {
        const attributes = parseCompatibilityAttributes(metafield(c.metafields, SHOPIFY_METAFIELDS.compatibility));
        if (!attributes || c.id === seed) continue;
        byId.set(c.id, c);
        candidates.push({ id: c.id, slug: c.handle, attributes });
      }
      lists.push(compatibleIds(rule, device, candidates));
    }
    return mergeRanked(lists).map((id) => byId.get(id)!);
  }

  async get(q: RecommendationQuery): Promise<Recommendations> {
    const empty = emptyRecommendations(q.intent);
    const limit = recommendationLimit(q.limit);
    const cart = q.cartId ? await this.deps.rawCart(q.cartId) : null;
    const cartLines = (cart?.lines.nodes ?? []).map((l) => ({ id: l.id, productId: l.merchandise.product?.id })).filter((l): l is { id: string; productId: string } => !!l.productId);
    const seeds = q.productId
      ? [q.productId].filter((id) => PRODUCT_GID.test(id))
      : [...new Set(cartLines.filter((l) => !q.cartLineIds || q.cartLineIds.includes(l.id)).map((l) => l.productId))].slice(0, MAX_SEEDS);
    if (seeds.length === 0 || q.intent === "buyAgain") return empty;
    const perSeed = await Promise.all(seeds.map((s) => this.ranked(q.intent, s)));
    const byId = new Map<string, SfProductCard>();
    for (const list of perSeed) for (const c of list) if (!byId.has(c.id)) byId.set(c.id, c);
    const ordered = mergeRanked(perSeed.map((l) => l.map((c) => c.id))).map((id) => toSummary(byId.get(id)!));
    const exclude = [...seeds, ...cartLines.map((l) => l.productId)];
    return { items: filterRecommendations(ordered, exclude, limit), source: empty.source };
  }
}
