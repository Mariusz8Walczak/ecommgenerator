import type { RecommendationQuery, Recommendations } from "@ecomm/storefront-kit";
import { commerce } from "./commerce.server";

/**
 * Recommendation loads for route loaders (PRD-013). Loaders return these promises WITHOUT awaiting them: React Router
 * streams them, the page (and its LCP) does not wait, and the template's RecommendationSlot renders them lazily
 * (NFR-013-01). A failing backend call resolves to null - recommendations never break a page.
 * The SSR cache (10 min, product + market, NFR-013-02) lives in the platform client.
 */
export function recommend(query: RecommendationQuery): Promise<Recommendations | null> {
  if (!commerce.capabilities.recommendations || !commerce.getRecommendations) return Promise.resolve(null);
  return commerce.getRecommendations(query).catch((e: unknown) => {
    console.error(`recommendations (${query.intent}) failed:`, e instanceof Error ? e.message : e);
    return null;
  });
}

/** The first list with items, in order (e.g. co-purchases, else related). */
export async function firstNonEmpty(...loads: Promise<Recommendations | null>[]): Promise<Recommendations | null> {
  for (const load of loads) {
    const r = await load;
    if (r && r.items.length > 0) return r;
  }
  return null;
}

/** Product page widgets (FR-012-05): compatible accessories, co-purchases, pairs-with, you-may-also-like. */
export function productRecommendations(productId: string, cartId: string | undefined) {
  const base = { productId, ...(cartId ? { cartId } : {}) };
  return {
    compatible: recommend({ ...base, intent: "compatible", limit: 8 }),
    alsoBought: recommend({ ...base, intent: "alsoBought", limit: 8 }),
    complementary: recommend({ ...base, intent: "complementary", limit: 8 }),
    related: recommend({ ...base, intent: "related", limit: 8 }),
  };
}

/** Cart widget (FR-012-05: at least one): what others bought with the cart contents, else similar products. */
export function cartRecommendations(cartId: string | undefined): Promise<Recommendations | null> {
  if (!cartId) return Promise.resolve(null);
  return firstNonEmpty(recommend({ intent: "alsoBought", cartId, limit: 8 }), recommend({ intent: "related", cartId, limit: 8 }));
}
