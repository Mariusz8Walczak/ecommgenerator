/**
 * "Customers also bought" job (PRD-013 FR-013-03/04, NFR-013-04, ADR-011): reads the orders of the last N days with a
 * bulk operation (no per-page cost limits, 10k orders well under a minute), counts product pairs, keeps pairs bought
 * together in >= minSupport orders, ranks by lift (ties by handle) and writes the top K product references to the
 * PUBLIC_READ metafield ecomm.also_bought. Writes only what changed; clears products that no longer qualify.
 *
 * Privacy: the bulk query selects order id + test flag + line item product only (no customer, address, email,
 * price); order ids are used to group line items in memory and never written or logged.
 * Test orders count only on development stores (where seed-demo-orders creates them).
 *
 * Scopes: read_orders (+ read_all_orders for a window > 60 days), read_products, write_products (metafields).
 * Config: config/recommendations.json. Run: npm run recs:also-bought [-- --dry-run]. Schedule it (CI cron, daily).
 */
import { pathToFileURL } from "node:url";
import { AdminApiError, AdminClient, assertNoUserErrors, type UserError } from "./lib/admin.ts";
import { basketsFromJsonl, computeAlsoBought, loadRecommendationsConfig, type RecommendationsConfig } from "./lib/co-purchase.ts";
import { flag, loadEnv } from "./lib/env.ts";
import { deleteMetafields, setMetafields } from "./lib/products.ts";

export const ALSO_BOUGHT_KEY = "also_bought";
const DAY_MS = 24 * 60 * 60 * 1000;

export const SHOP_PLAN = /* GraphQL */ `query EcommShopPlan {
  shop { plan { partnerDevelopment publicDisplayName } }
}`;

export const BULK_RUN = /* GraphQL */ `mutation EcommAlsoBoughtBulkRun($query: String!) {
  bulkOperationRunQuery(query: $query) {
    bulkOperation { id status }
    userErrors { field message code }
  }
}`;

export const BULK_STATUS = /* GraphQL */ `query EcommBulkOperation($id: ID!) {
  bulkOperation(id: $id) { id status errorCode objectCount url }
}`;

export const ALSO_BOUGHT_CURRENT = /* GraphQL */ `query EcommAlsoBoughtCurrent($after: String) {
  products(first: 250, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes { id handle alsoBought: metafield(namespace: "ecomm", key: "also_bought") { value } }
  }
}`;

/** The bulk query: only what the aggregate needs (FR-013-04). */
export function ordersBulkQuery(sinceIsoDate: string): string {
  return `{ orders(query: "processed_at:>=${sinceIsoDate}") { edges { node { id test lineItems { edges { node { product { id handle } } } } } } } }`;
}

export interface AlsoBoughtJobOptions {
  config?: RecommendationsConfig;
  now?: () => number;
  dryRun?: boolean;
  /** Downloads the bulk result (a signed URL, no auth header). Default: fetch. */
  download?: (url: string) => Promise<string>;
  sleep?: (ms: number) => Promise<void>;
  pollMs?: number;
  /** Max wait for the bulk operation. Default 10 min. */
  timeoutMs?: number;
  log?: (msg: string) => void;
}

/** Aggregates only - safe to print and to keep in CI logs. */
export interface AlsoBoughtJobResult {
  windowDays: number;
  orders: number;
  includesTestOrders: boolean;
  minSupport: number;
  pairs: number;
  productsWithData: number;
  written: number;
  cleared: number;
  unchanged: number;
}

export async function runComputeAlsoBought(client: AdminClient, opts: AlsoBoughtJobOptions = {}): Promise<AlsoBoughtJobResult> {
  const cfg = opts.config ?? loadRecommendationsConfig();
  const now = (opts.now ?? Date.now)();
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const download = opts.download ?? (async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) throw new AdminApiError(`Bulk result download failed: HTTP ${res.status}`);
    return res.text();
  });
  const plan = await client.request<{ shop: { plan: { partnerDevelopment: boolean } } }>(SHOP_PLAN);
  const includeTest = plan.shop.plan.partnerDevelopment;
  const since = new Date(now - cfg.windowDays * DAY_MS).toISOString().slice(0, 10);

  const run = await client.request<{ bulkOperationRunQuery: { bulkOperation: { id: string; status: string } | null; userErrors: UserError[] } }>(BULK_RUN, { query: ordersBulkQuery(since) });
  assertNoUserErrors("bulkOperationRunQuery", run.bulkOperationRunQuery.userErrors);
  const opId = run.bulkOperationRunQuery.bulkOperation?.id;
  if (!opId) throw new AdminApiError("bulkOperationRunQuery returned no operation");
  let url: string | null = null;
  const deadline = now + (opts.timeoutMs ?? 10 * 60 * 1000);
  for (let waited = 0; ; waited += opts.pollMs ?? 2000) {
    const s = await client.request<{ bulkOperation: { status: string; errorCode: string | null; objectCount: string; url: string | null } | null }>(BULK_STATUS, { id: opId });
    const op = s.bulkOperation;
    if (!op) throw new AdminApiError(`Bulk operation ${opId} not found`);
    if (op.status === "COMPLETED") {
      url = op.url;
      opts.log?.(`bulk operation completed (${op.objectCount} objects)`);
      break;
    }
    if (!["CREATED", "RUNNING"].includes(op.status)) throw new AdminApiError(`Bulk operation ${op.status}${op.errorCode ? ` (${op.errorCode})` : ""}${op.errorCode === "ACCESS_DENIED" ? " - the app needs read_orders (and read_all_orders for windows over 60 days)" : ""}`);
    if (now + waited > deadline) throw new AdminApiError("Bulk operation timed out");
    await sleep(opts.pollMs ?? 2000);
  }
  // url is null when the query matched nothing
  const baskets = url ? basketsFromJsonl(await download(url), includeTest) : [];
  const agg = computeAlsoBought(baskets, cfg);

  const toSet: { ownerId: string; key: string; type: string; value: string }[] = [];
  const toClear: { ownerId: string; key: string }[] = [];
  let unchanged = 0;
  let after: string | null = null;
  do {
    const page: { products: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: { id: string; handle: string; alsoBought: { value: string } | null }[] } } = await client.request(ALSO_BOUGHT_CURRENT, { after });
    for (const p of page.products.nodes) {
      const want = agg.products.get(p.id);
      const value = want ? JSON.stringify(want) : null;
      if (value === (p.alsoBought?.value ?? null)) unchanged++;
      else if (value) toSet.push({ ownerId: p.id, key: ALSO_BOUGHT_KEY, type: "list.product_reference", value });
      else toClear.push({ ownerId: p.id, key: ALSO_BOUGHT_KEY });
    }
    after = page.products.pageInfo.hasNextPage ? page.products.pageInfo.endCursor : null;
  } while (after);
  if (!opts.dryRun) {
    if (toSet.length) await setMetafields(client, toSet);
    if (toClear.length) await deleteMetafields(client, toClear);
  }
  return {
    windowDays: cfg.windowDays,
    orders: agg.orders,
    includesTestOrders: includeTest,
    minSupport: agg.minSupport,
    pairs: agg.pairs,
    productsWithData: agg.products.size,
    written: toSet.length,
    cleared: toClear.length,
    unchanged,
  };
}

async function main(): Promise<void> {
  loadEnv();
  const dryRun = flag(process.argv.slice(2), "dry-run");
  const client = AdminClient.fromEnv(process.env, { log: (m) => console.log(m) });
  const r = await runComputeAlsoBought(client, { dryRun, log: (m) => console.log(m) });
  console.log(`\ncompute-also-bought ${dryRun ? "(dry run) " : ""}done: ${JSON.stringify(r)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
