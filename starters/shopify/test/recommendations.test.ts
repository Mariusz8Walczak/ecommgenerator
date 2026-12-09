// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AdminClient, type FetchLike } from "../src/lib/admin.ts";
import { basketsFromJsonl, computeAlsoBought, DEFAULT_RECOMMENDATIONS_CONFIG, parseRecommendationsConfig, type ProductRef } from "../src/lib/co-purchase.ts";
import { operationName } from "../src/lib/ops.ts";
import { ordersBulkQuery, runComputeAlsoBought } from "../src/compute-also-bought.ts";
import { NotADevelopmentStoreError, seedDemoOrders, validateDemoOrders, type DemoCompatibilityFile } from "../src/seed-demo-orders.ts";
import { DEMO_PRODUCTS } from "../src/seed-demo.ts";

const STARTER = join(import.meta.dirname, "..");
const demoOrders = validateDemoOrders(JSON.parse(readFileSync(join(STARTER, "content/demo-orders.json"), "utf8")));
const demoCompat = JSON.parse(readFileSync(join(STARTER, "content/demo-compatibility.json"), "utf8")) as DemoCompatibilityFile;
const T0 = Date.UTC(2026, 11, 9, 3, 0, 0);

const P = (n: number, handle: string): ProductRef => ({ id: `gid://shopify/Product/${n}`, handle });

/** Small Admin API fake for the recommendation scripts: products, orders, metafields, bulk operations. */
class FakeAdmin {
  partnerDevelopment = true;
  products = new Map<string, { id: string; handle: string; variants: { id: string; sku: string }[]; meta: Map<string, string> }>();
  orders: { id: string; test: boolean; sourceIdentifier: string; email: string | null; productIds: string[] }[] = [];
  bulkQueries: string[] = [];
  calls: string[] = [];
  private polls = 0;

  constructor() {
    let n = 100;
    for (const set of Object.values(DEMO_PRODUCTS)) {
      for (const d of set) {
        const id = `gid://shopify/Product/${++n}`;
        this.products.set(d.handle, { id, handle: d.handle, variants: d.variants.map((v, i) => ({ id: `gid://shopify/ProductVariant/${n * 10 + i}`, sku: v.sku })), meta: new Map() });
      }
    }
  }

  private byId(id: string) {
    return [...this.products.values()].find((p) => p.id === id);
  }

  jsonl(): string {
    return this.orders
      .flatMap((o) => [JSON.stringify({ id: o.id, test: o.test }), ...o.productIds.map((pid) => JSON.stringify({ product: { id: pid, handle: this.byId(pid)!.handle }, __parentId: o.id }))])
      .join("\n");
  }

  private handle(op: string, v: Record<string, any>): unknown {
    switch (op) {
      case "EcommShopPlan":
        return { shop: { plan: { partnerDevelopment: this.partnerDevelopment, publicDisplayName: this.partnerDevelopment ? "Development" : "Basic" } } };
      case "EcommAlsoBoughtBulkRun":
        this.bulkQueries.push(v["query"]);
        this.polls = 0;
        return { bulkOperationRunQuery: { bulkOperation: { id: "gid://shopify/BulkOperation/1", status: "CREATED" }, userErrors: [] } };
      case "EcommBulkOperation":
        this.polls++;
        if (this.polls < 2) return { bulkOperation: { id: v["id"], status: "RUNNING", errorCode: null, objectCount: "0", url: null } };
        return { bulkOperation: { id: v["id"], status: "COMPLETED", errorCode: null, objectCount: String(this.orders.length), url: this.orders.length ? "https://storage.example/bulk.jsonl" : null } };
      case "EcommAlsoBoughtCurrent":
        return { products: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [...this.products.values()].map((p) => ({ id: p.id, handle: p.handle, alsoBought: p.meta.has("also_bought") ? { value: p.meta.get("also_bought") } : null })) } };
      case "EcommMetafieldsSet":
        for (const m of v["metafields"]) this.byId(m.ownerId)!.meta.set(m.key, m.value);
        return { metafieldsSet: { metafields: [], userErrors: [] } };
      case "EcommMetafieldsDelete":
        for (const m of v["metafields"]) this.byId(m.ownerId)!.meta.delete(m.key);
        return { metafieldsDelete: { deletedMetafields: [], userErrors: [] } };
      case "EcommDemoVariants": {
        const p = this.products.get(v["handle"]);
        return { productByIdentifier: p ? { id: p.id, handle: p.handle, variants: { nodes: p.variants } } : null };
      }
      case "EcommDemoOrdersExisting":
        return { orders: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: this.orders.map((o) => ({ sourceIdentifier: o.sourceIdentifier })) } };
      case "EcommDemoOrderCreate": {
        const o = v["order"];
        expect(v["options"]).toEqual({ sendReceipt: false, sendFulfillmentReceipt: false, inventoryBehaviour: "BYPASS" });
        expect(o).toMatchObject({ test: true, financialStatus: "PAID", tags: ["ecomm-demo"] });
        const productIds = o.lineItems.map((l: { variantId: string }) => [...this.products.values()].find((p) => p.variants.some((x) => x.id === l.variantId))!.id);
        this.orders.push({ id: `gid://shopify/Order/${this.orders.length + 1}`, test: o.test, sourceIdentifier: o.sourceIdentifier, email: o.customer?.toUpsert?.email ?? null, productIds });
        return { orderCreate: { order: { id: this.orders.at(-1)!.id }, userErrors: [] } };
      }
      default:
        throw new Error(`fake: unexpected operation ${op}`);
    }
  }

  fetch: FetchLike = async (_url, init) => {
    const body = JSON.parse(init.body) as { query: string; variables: Record<string, unknown> };
    const op = operationName(body.query);
    this.calls.push(op);
    const data = this.handle(op, body.variables);
    const text = JSON.stringify({ data });
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(text), text: async () => text };
  };

  client(): AdminClient {
    return new AdminClient({ storeDomain: "fake-store", accessToken: "shpat_fake", fetch: this.fetch, sleep: async () => {} });
  }
}

describe("co-purchase aggregation (FR-013-03)", () => {
  const A = P(1, "a-headphones");
  const B = P(2, "b-charger");
  const C = P(3, "c-hub");
  const D = P(4, "d-cable");
  const times = (n: number, basket: ProductRef[]) => Array.from({ length: n }, () => basket);

  it("keeps pairs with >= minSupport orders, ranks by lift, ties by handle, cuts to topK", () => {
    const baskets = [...times(6, [A, B]), ...times(5, [A, C]), ...times(5, [B, C]), ...times(4, [A, D]), ...times(10, [C])];
    const r = computeAlsoBought(baskets, DEFAULT_RECOMMENDATIONS_CONFIG);
    expect(r.orders).toBe(30);
    expect(r.minSupport).toBe(5);
    expect(r.pairs).toBe(3); // A-D (4 orders) is below the threshold
    // A: n(AB)/n(B) = 6/11 > n(AC)/n(C) = 5/20
    expect(r.products.get(A.id)).toEqual([B.id, C.id]);
    expect(r.products.get(D.id)).toBeUndefined();
    const tie = computeAlsoBought([...times(5, [A, C]), ...times(5, [A, B])], DEFAULT_RECOMMENDATIONS_CONFIG);
    expect(tie.products.get(A.id)).toEqual([B.id, C.id]); // equal lift -> handle order
    expect(computeAlsoBought(baskets, { ...DEFAULT_RECOMMENDATIONS_CONFIG, topK: 1 }).products.get(A.id)).toEqual([B.id]);
    expect(computeAlsoBought(baskets, { ...DEFAULT_RECOMMENDATIONS_CONFIG, minSupportShare: 0.2 }).minSupport).toBe(6);
  });

  it("dedupes products within an order, skips test orders unless asked, parses bulk JSONL", () => {
    const jsonl = [
      '{"id":"gid://shopify/Order/1","test":false}',
      '{"product":{"id":"gid://shopify/Product/1","handle":"a"},"__parentId":"gid://shopify/Order/1"}',
      '{"product":{"id":"gid://shopify/Product/1","handle":"a"},"__parentId":"gid://shopify/Order/1"}',
      '{"product":null,"__parentId":"gid://shopify/Order/1"}',
      '{"id":"gid://shopify/Order/2","test":true}',
      '{"product":{"id":"gid://shopify/Product/2","handle":"b"},"__parentId":"gid://shopify/Order/2"}',
    ].join("\n");
    expect(basketsFromJsonl(jsonl, false)).toEqual([[{ id: "gid://shopify/Product/1", handle: "a" }, { id: "gid://shopify/Product/1", handle: "a" }]]);
    expect(basketsFromJsonl(jsonl, true)).toHaveLength(2);
    expect(computeAlsoBought(basketsFromJsonl(jsonl, false), DEFAULT_RECOMMENDATIONS_CONFIG).orders).toBe(1);
  });

  it("validates config/recommendations.json", () => {
    expect(parseRecommendationsConfig(JSON.parse(readFileSync(join(STARTER, "config/recommendations.json"), "utf8")))).toEqual(DEFAULT_RECOMMENDATIONS_CONFIG);
    expect(() => parseRecommendationsConfig({ minSupport: 0 })).toThrow(/positive integers/);
  });
});

describe("seed-demo-orders + compute-also-bought (FR-013-04, FR-013-09)", () => {
  it("refuses on a store that is not a development store, before writing anything", async () => {
    const fake = new FakeAdmin();
    fake.partnerDevelopment = false;
    await expect(seedDemoOrders(fake.client(), { set: "electronics", orders: demoOrders, compatibility: demoCompat })).rejects.toThrow(NotADevelopmentStoreError);
    expect(fake.calls).toEqual(["EcommShopPlan"]);
  });

  it("demo content: handles/SKUs exist in seed-demo, emails are synthetic, every set yields co-purchase data", () => {
    for (const [set, v] of Object.entries(demoOrders.sets)) {
      const products = DEMO_PRODUCTS[set as keyof typeof DEMO_PRODUCTS];
      expect(products, set).toBeDefined();
      for (const b of v!.baskets) {
        for (const l of b.lines) {
          const p = products.find((x) => x.handle === l.handle);
          expect(p, `${set}: ${l.handle}`).toBeDefined();
          if (l.sku) expect(p!.variants.map((x) => x.sku)).toContain(l.sku);
        }
      }
      const baskets = v!.baskets.flatMap((b) => Array.from({ length: b.repeat }, () => b.lines.map((l) => ({ id: l.handle, handle: l.handle }))));
      expect(computeAlsoBought(baskets, DEFAULT_RECOMMENDATIONS_CONFIG).products.size, set).toBeGreaterThan(0);
    }
    expect(() => validateDemoOrders({ version: 1, sets: { x: { baskets: [{ repeat: 1, lines: [{ handle: "a" }], customerEmail: "real.person@gmail.com" }] } } })).toThrow(/example\.com/);
  });

  it("end to end on a dev store: idempotent seeding (paced), job writes only product references, second run is a no-op", async () => {
    const fake = new FakeAdmin();
    const sleeps: number[] = [];
    const seed = () => seedDemoOrders(fake.client(), { set: "electronics", orders: demoOrders, compatibility: demoCompat, now: () => T0, sleep: async (ms) => void sleeps.push(ms) });
    const first = await seed();
    expect(first).toEqual({ planned: 18, created: 18, existing: 0, compatibilityWritten: 3 });
    expect(sleeps).toHaveLength(17);
    expect(sleeps.every((ms) => ms >= 12_000)).toBe(true); // dev stores: <= 5 orders / minute
    expect(await seed()).toMatchObject({ created: 0, existing: 18 });
    expect(JSON.parse(fake.products.get("aurora-anc-headphones")!.meta.get("compatibility")!)).toMatchObject({ chargerIncluded: false, usbPd: true });

    const job = () => runComputeAlsoBought(fake.client(), { config: DEFAULT_RECOMMENDATIONS_CONFIG, now: () => T0, download: async () => fake.jsonl(), sleep: async () => {} });
    const r = await job();
    expect(r).toEqual({ windowDays: 180, orders: 18, includesTestOrders: true, minSupport: 5, pairs: 3, productsWithData: 3, written: 3, cleared: 0, unchanged: fake.products.size - 3 });
    const id = (h: string) => fake.products.get(h)!.id;
    // headphones: charger (6 of 11 charger orders) ranks above hub (5 of 10)
    expect(JSON.parse(fake.products.get("aurora-anc-headphones")!.meta.get("also_bought")!)).toEqual([id("pulse-65w-usb-c-charger"), id("bridge-7-in-1-usb-c-hub")]);

    // FR-013-04: the query selects no customer data; outputs hold only product GIDs and aggregates
    expect(fake.bulkQueries[0]).toBe(ordersBulkQuery("2026-06-12"));
    expect(fake.bulkQueries[0]).not.toMatch(/customer|email|address|phone|name|price/i);
    for (const p of fake.products.values()) {
      const v = p.meta.get("also_bought");
      if (v) for (const x of JSON.parse(v) as string[]) expect(x).toMatch(/^gid:\/\/shopify\/Product\/\d+$/);
    }
    expect(JSON.stringify(r)).not.toMatch(/gid:|@/);

    expect(await job()).toMatchObject({ written: 0, cleared: 0 });
    fake.orders = [];
    expect(await job()).toMatchObject({ orders: 0, written: 0, cleared: 3 });
  });

  it("test orders do not count on a production store", async () => {
    const fake = new FakeAdmin();
    await seedDemoOrders(fake.client(), { set: "electronics", orders: demoOrders, now: () => T0, sleep: async () => {} });
    fake.partnerDevelopment = false;
    const r = await runComputeAlsoBought(fake.client(), { config: DEFAULT_RECOMMENDATIONS_CONFIG, now: () => T0, download: async () => fake.jsonl(), sleep: async () => {}, dryRun: true });
    expect(r).toMatchObject({ includesTestOrders: false, orders: 0, productsWithData: 0 });
  });
});
