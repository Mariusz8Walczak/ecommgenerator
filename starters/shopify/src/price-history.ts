/**
 * Omnibus job: records the current price of every variant in its ecomm.price_history metafield (only when the
 * price changed since the last run) and recomputes ecomm.lowest_price_30d (lowest price in the 30 days before the
 * current price took effect; storefront shows it next to a reduced price).
 *
 * Shopify has no price-change hook without a public app, so this runs on a schedule - at least daily and right
 * after every price change/import. Run: npm run price-history [-- --dry-run]. See backend/README.md (cron, GitHub Actions).
 */
import { pathToFileURL } from "node:url";
import { AdminClient } from "./lib/admin.ts";
import { loadStoreConfig } from "./lib/config.ts";
import { flag, loadEnv } from "./lib/env.ts";
import { toMinor } from "./lib/money.ts";
import { planVariantPrice } from "./lib/omnibus.ts";
import * as ops from "./lib/ops.ts";
import { deleteMetafields, setMetafields } from "./lib/products.ts";

interface VariantPriceNode {
  id: string;
  sku: string | null;
  price: string;
  product: { handle: string };
  lowest: { value: string } | null;
  history: { value: string } | null;
}

export interface PriceHistoryResult {
  variants: number;
  recorded: number;
  lowestUpdated: number;
  unchanged: number;
}

export async function runPriceHistory(client: AdminClient, opts: { currency: string; now?: () => number; dryRun?: boolean; log?: (m: string) => void }): Promise<PriceHistoryResult> {
  const now = (opts.now ?? Date.now)();
  const result: PriceHistoryResult = { variants: 0, recorded: 0, lowestUpdated: 0, unchanged: 0 };
  let after: string | null = null;
  do {
    const page: { productVariants: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: VariantPriceNode[] } } = await client.request(ops.VARIANT_PRICES, { after });
    const toSet: { ownerId: string; key: string; type: string; value: string }[] = [];
    const toDelete: { ownerId: string; key: string }[] = [];
    for (const v of page.productVariants.nodes) {
      result.variants++;
      const plan = planVariantPrice({ price: toMinor(v.price), historyRaw: v.history?.value ?? null, lowestRaw: v.lowest?.value ?? null }, now, opts.currency);
      if (plan.history !== null) toSet.push({ ownerId: v.id, key: "price_history", type: "json", value: plan.history });
      if (plan.lowest?.op === "set") toSet.push({ ownerId: v.id, key: "lowest_price_30d", type: "json", value: plan.lowest.value });
      if (plan.lowest?.op === "delete") toDelete.push({ ownerId: v.id, key: "lowest_price_30d" });
      if (plan.recorded) result.recorded++;
      if (plan.lowest) result.lowestUpdated++;
      if (plan.history === null && !plan.lowest) result.unchanged++;
      else opts.log?.(`${v.product.handle} ${v.sku ?? v.id}: ${plan.recorded ? `price ${v.price} recorded` : "history pruned"}${plan.lowest ? `, lowest_price_30d ${plan.lowest.op === "set" ? plan.lowest.value : "removed"}` : ""}`);
    }
    if (!opts.dryRun) {
      if (toSet.length) await setMetafields(client, toSet);
      if (toDelete.length) await deleteMetafields(client, toDelete);
    }
    after = page.productVariants.pageInfo.hasNextPage ? page.productVariants.pageInfo.endCursor : null;
  } while (after);
  return result;
}

async function main(): Promise<void> {
  loadEnv();
  const dryRun = flag(process.argv.slice(2), "dry-run");
  const client = AdminClient.fromEnv(process.env, { log: (m) => console.log(m) });
  const r = await runPriceHistory(client, { currency: loadStoreConfig().currency, dryRun, log: (m) => console.log(m) });
  console.log(`\nprice-history ${dryRun ? "(dry run) " : ""}done (${client.requests} requests): variants ${r.variants}, recorded ${r.recorded}, lowest_price_30d updated ${r.lowestUpdated}, unchanged ${r.unchanged}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
