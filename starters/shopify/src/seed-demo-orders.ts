/**
 * Synthetic demo orders for a DEVELOPMENT store (PRD-013 FR-013-09, ADR-011), so "Customers also bought" and
 * "Buy again" have data to show. The baskets come from content/demo-orders.json (per demo set, see config/store.json
 * "demo"); content/demo-compatibility.json adds the ecomm.compatibility attributes of the demo products (FR-013-07).
 *
 * Safety: refuses to run unless `shop.plan.partnerDevelopment` is true - never on a live store. Orders are test
 * orders (`test: true`), tagged `ecomm-demo`, paid, no receipts, inventory bypassed; idempotent by
 * `sourceIdentifier` (ecomm-demo:<set>:<basket>:<n>), so a second run creates nothing. The storefront shows the
 * "Demo store - synthetic data" banner (FR-012-08) - these orders are not real social proof.
 * Dev stores accept at most 5 new orders per minute: orders are paced (default 12.5 s apart).
 *
 * Scopes: write_orders, read_products, write_products (compatibility metafields), write_customers (only when a basket
 * names a demo customer). Run: npm run seed:demo-orders [-- --dry-run], then npm run recs:also-bought.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { AdminApiError, AdminClient, assertNoUserErrors, type UserError } from "./lib/admin.ts";
import { loadStoreConfig } from "./lib/config.ts";
import { BACKEND_DIR, flag, loadEnv, option } from "./lib/env.ts";
import { setMetafields } from "./lib/products.ts";
import { SHOP_PLAN } from "./compute-also-bought.ts";

export const DEMO_TAG = "ecomm-demo";
const DAY_MS = 24 * 60 * 60 * 1000;
/** Dev/trial stores: max 5 orderCreate per minute. */
export const DEFAULT_ORDER_INTERVAL_MS = 12_500;

export interface DemoBasketLine {
  handle: string;
  /** Variant by SKU; default: the first variant. */
  sku?: string;
  quantity?: number;
}

export interface DemoBasket {
  /** How many identical orders (support for the pair counts). */
  repeat: number;
  lines: DemoBasketLine[];
  /** Synthetic customer (example.com) for "Buy again"; omitted = guest order. */
  customerEmail?: string;
}

/** content/demo-orders.json */
export interface DemoOrdersFile {
  version: 1;
  sets: Partial<Record<string, { baskets: DemoBasket[] }>>;
}

/** content/demo-compatibility.json: handle -> ecomm.compatibility attributes, per demo set. */
export interface DemoCompatibilityFile {
  version: 1;
  sets: Partial<Record<string, Record<string, Record<string, unknown>>>>;
}

export const DEMO_VARIANTS = /* GraphQL */ `query EcommDemoVariants($handle: String!) {
  productByIdentifier(identifier: { handle: $handle }) { id handle variants(first: 100) { nodes { id sku } } }
}`;

export const DEMO_ORDERS_EXISTING = /* GraphQL */ `query EcommDemoOrdersExisting($after: String) {
  orders(first: 250, after: $after, query: "tag:ecomm-demo") {
    pageInfo { hasNextPage endCursor }
    nodes { sourceIdentifier }
  }
}`;

export const DEMO_ORDER_CREATE = /* GraphQL */ `mutation EcommDemoOrderCreate($order: OrderCreateOrderInput!, $options: OrderCreateOptionsInput) {
  orderCreate(order: $order, options: $options) {
    order { id }
    userErrors { field message code }
  }
}`;

export class NotADevelopmentStoreError extends Error {
  constructor(planName: string) {
    super(`seed-demo-orders refuses to run: this store's plan is "${planName}", not a development store. Synthetic orders would pollute real sales data and fake social proof.`);
    this.name = "NotADevelopmentStoreError";
  }
}

export function validateDemoOrders(raw: unknown): DemoOrdersFile {
  const f = raw as Partial<DemoOrdersFile> | null;
  if (!f || f.version !== 1 || typeof f.sets !== "object" || f.sets === null) throw new Error("content/demo-orders.json: expected { version: 1, sets: { <set>: { baskets: [...] } } }");
  for (const [set, v] of Object.entries(f.sets)) {
    for (const [i, b] of (v?.baskets ?? []).entries()) {
      if (!Number.isInteger(b.repeat) || b.repeat < 1 || b.repeat > 50) throw new Error(`demo-orders ${set}[${i}]: repeat must be 1..50`);
      if (!Array.isArray(b.lines) || b.lines.length === 0 || b.lines.some((l) => typeof l.handle !== "string" || !l.handle)) throw new Error(`demo-orders ${set}[${i}]: lines need a handle`);
      if (b.customerEmail !== undefined && !/^[^\s@]+@example\.(com|org|net)$/.test(b.customerEmail)) throw new Error(`demo-orders ${set}[${i}]: customerEmail must be a synthetic @example.com address`);
    }
  }
  return f as DemoOrdersFile;
}

export interface SeedDemoOrdersOptions {
  set: string;
  orders: DemoOrdersFile;
  compatibility?: DemoCompatibilityFile;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  intervalMs?: number;
  dryRun?: boolean;
  log?: (msg: string) => void;
}

export interface SeedDemoOrdersResult {
  planned: number;
  created: number;
  existing: number;
  compatibilityWritten: number;
}

export async function seedDemoOrders(client: AdminClient, opts: SeedDemoOrdersOptions): Promise<SeedDemoOrdersResult> {
  const plan = await client.request<{ shop: { plan: { partnerDevelopment: boolean; publicDisplayName: string } } }>(SHOP_PLAN);
  if (!plan.shop.plan.partnerDevelopment) throw new NotADevelopmentStoreError(plan.shop.plan.publicDisplayName);
  const baskets = opts.orders.sets[opts.set]?.baskets ?? [];
  const now = (opts.now ?? Date.now)();
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  const products = new Map<string, { id: string; variants: { id: string; sku: string | null }[] }>();
  const resolve = async (handle: string) => {
    if (!products.has(handle)) {
      const d = await client.request<{ productByIdentifier: { id: string; variants: { nodes: { id: string; sku: string | null }[] } } | null }>(DEMO_VARIANTS, { handle });
      if (!d.productByIdentifier) throw new AdminApiError(`Demo product "${handle}" not found - run npm run seed:demo first`);
      products.set(handle, { id: d.productByIdentifier.id, variants: d.productByIdentifier.variants.nodes });
    }
    return products.get(handle)!;
  };

  // compatibility attributes of the demo products (idempotent: metafieldsSet overwrites with the same value)
  const attrs = Object.entries(opts.compatibility?.sets[opts.set] ?? {});
  const metafields = [];
  for (const [handle, value] of attrs) metafields.push({ ownerId: (await resolve(handle)).id, key: "compatibility", type: "json", value: JSON.stringify(value) });
  if (metafields.length && !opts.dryRun) await setMetafields(client, metafields);

  const existing = new Set<string>();
  let after: string | null = null;
  do {
    const page: { orders: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: { sourceIdentifier: string | null }[] } } = await client.request(DEMO_ORDERS_EXISTING, { after });
    for (const o of page.orders.nodes) if (o.sourceIdentifier) existing.add(o.sourceIdentifier);
    after = page.orders.pageInfo.hasNextPage ? page.orders.pageInfo.endCursor : null;
  } while (after);

  const result: SeedDemoOrdersResult = { planned: 0, created: 0, existing: 0, compatibilityWritten: opts.dryRun ? 0 : metafields.length };
  for (const [b, basket] of baskets.entries()) {
    const lineItems = [];
    for (const l of basket.lines) {
      const p = await resolve(l.handle);
      const v = l.sku ? p.variants.find((x) => x.sku === l.sku) : p.variants[0];
      if (!v) throw new AdminApiError(`Demo product "${l.handle}" has no variant${l.sku ? ` with SKU ${l.sku}` : ""}`);
      lineItems.push({ variantId: v.id, quantity: l.quantity ?? 1 });
    }
    for (let r = 0; r < basket.repeat; r++) {
      result.planned++;
      const sourceIdentifier = `${DEMO_TAG}:${opts.set}:${b}:${r}`;
      if (existing.has(sourceIdentifier)) {
        result.existing++;
        continue;
      }
      if (opts.dryRun) continue;
      if (result.created > 0) await sleep(opts.intervalMs ?? DEFAULT_ORDER_INTERVAL_MS);
      // spread over the last 30 days, deterministic per basket/repeat
      const processedAt = new Date(now - (1 + ((b * 7 + r * 3) % 30)) * DAY_MS).toISOString();
      const order: Record<string, unknown> = { lineItems, test: true, financialStatus: "PAID", tags: [DEMO_TAG], sourceIdentifier, sourceName: DEMO_TAG, processedAt };
      if (basket.customerEmail) order["customer"] = { toUpsert: { email: basket.customerEmail } };
      const res = await client.request<{ orderCreate: { order: { id: string } | null; userErrors: UserError[] } }>(DEMO_ORDER_CREATE, {
        order,
        options: { sendReceipt: false, sendFulfillmentReceipt: false, inventoryBehaviour: "BYPASS" },
      });
      assertNoUserErrors("orderCreate", res.orderCreate.userErrors);
      result.created++;
      opts.log?.(`demo order ${sourceIdentifier} created`);
    }
  }
  return result;
}

async function main(): Promise<void> {
  loadEnv();
  const argv = process.argv.slice(2);
  const dryRun = flag(argv, "dry-run");
  const set = option(argv, "set") ?? loadStoreConfig().demo;
  if (!set) throw new Error('No demo set: pass --set electronics|jewelry|grocery or set "demo" in config/store.json');
  const orders = validateDemoOrders(JSON.parse(readFileSync(join(BACKEND_DIR, "content/demo-orders.json"), "utf8")));
  const compatibility = JSON.parse(readFileSync(join(BACKEND_DIR, "content/demo-compatibility.json"), "utf8")) as DemoCompatibilityFile;
  const client = AdminClient.fromEnv(process.env, { log: (m) => console.log(m) });
  const r = await seedDemoOrders(client, { set, orders, compatibility, dryRun, log: (m) => console.log(m) });
  console.log(`\nseed-demo-orders ${dryRun ? "(dry run) " : ""}done: ${JSON.stringify(r)}. Next: npm run recs:also-bought`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
