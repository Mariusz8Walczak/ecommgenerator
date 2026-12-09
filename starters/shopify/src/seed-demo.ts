/**
 * Optional demo data for the showcase shops, idempotent by handle via productSet: three fictional-brand products
 * per niche (one on sale with an Omnibus price history, one with variants, one simple). The niche comes from
 * config/store.json "demo" (written by the generator from the manifest). Run: npm run seed:demo (after provision).
 */
import { pathToFileURL } from "node:url";
import { AdminClient } from "./lib/admin.ts";
import { loadStoreConfig } from "./lib/config.ts";
import { loadEnv } from "./lib/env.ts";
import { DAY_MS, planVariantPrice, serializeHistory } from "./lib/omnibus.ts";
import { Counts, type ProductDraft, setMetafields, syncProduct, type SyncContext } from "./lib/products.ts";
import { getShopInfo, primaryLocation, publicationIdsFromEnv, resolvePublicationIds } from "./provision.ts";

export type DemoSet = "electronics" | "jewelry" | "grocery";

const simple = (sku: string, price: number, compareAtPrice: number | null = null) => [{ sku, price, compareAtPrice, options: {}, stock: 25 }];

export const DEMO_PRODUCTS: Readonly<Record<DemoSet, readonly ProductDraft[]>> = {
  electronics: [
    {
      handle: "pulse-65w-usb-c-charger",
      title: "Pulse 65W USB-C Charger",
      vendor: "Northvolt Labs (demo)",
      descriptionHtml: "<p>Compact GaN charger, USB Power Delivery 3.1, one USB-C port. Cable not included.</p>",
      status: "ACTIVE",
      tags: ["demo"],
      options: [],
      variants: simple("DEMO-CHARGER-65", 3900, 4900),
      collections: [{ handle: "chargers", title: "Chargers" }],
    },
    {
      handle: "aurora-anc-headphones",
      title: "Aurora ANC Headphones",
      vendor: "Halcyon Audio (demo)",
      descriptionHtml: "<p>Over-ear wireless headphones with active noise cancelling and 40 h battery life.</p>",
      status: "ACTIVE",
      tags: ["demo"],
      options: [{ name: "Color", values: ["Graphite", "Sand"] }],
      variants: [
        { sku: "DEMO-AURORA-GRAPHITE", price: 19900, compareAtPrice: null, options: { Color: "Graphite" }, stock: 12 },
        { sku: "DEMO-AURORA-SAND", price: 19900, compareAtPrice: null, options: { Color: "Sand" }, stock: 8 },
      ],
      collections: [{ handle: "headphones", title: "Headphones" }],
    },
    {
      handle: "bridge-7-in-1-usb-c-hub",
      title: "Bridge 7-in-1 USB-C Hub",
      vendor: "Northvolt Labs (demo)",
      descriptionHtml: "<p>HDMI 4K60, 2× USB-A, USB-C PD pass-through 100 W, SD/microSD, Gigabit Ethernet.</p>",
      status: "ACTIVE",
      tags: ["demo"],
      options: [],
      variants: simple("DEMO-HUB-7", 5900),
      collections: [{ handle: "hubs", title: "Hubs" }],
    },
  ],
  jewelry: [
    {
      handle: "lumen-pendant-18k",
      title: "Lumen Pendant, 18K Gold",
      vendor: "Maison Aurel (demo)",
      descriptionHtml: "<p>18K yellow gold pendant with a 0.20 ct lab-grown diamond. 18 in chain.</p>",
      status: "ACTIVE",
      tags: ["demo"],
      options: [],
      variants: simple("DEMO-LUMEN-18K", 89000, 99000),
      collections: [{ handle: "necklaces", title: "Necklaces" }],
    },
    {
      handle: "solace-ring-14k",
      title: "Solace Ring, 14K Gold",
      vendor: "Maison Aurel (demo)",
      descriptionHtml: "<p>14K gold band, 2 mm, comfort fit.</p>",
      status: "ACTIVE",
      tags: ["demo"],
      options: [{ name: "Size", values: ["6", "7", "8"] }],
      variants: ["6", "7", "8"].map((s) => ({ sku: `DEMO-SOLACE-${s}`, price: 42000, compareAtPrice: null, options: { Size: s }, stock: 4 })),
      collections: [{ handle: "rings", title: "Rings" }],
    },
    {
      handle: "tide-hoop-earrings",
      title: "Tide Hoop Earrings",
      vendor: "Maison Aurel (demo)",
      descriptionHtml: "<p>Sterling silver hoops, 20 mm.</p>",
      status: "ACTIVE",
      tags: ["demo"],
      options: [],
      variants: simple("DEMO-TIDE-HOOP", 26000),
      collections: [{ handle: "earrings", title: "Earrings" }],
    },
  ],
  grocery: [
    {
      handle: "cold-pressed-olive-oil-500ml",
      title: "Cold-Pressed Olive Oil, 500 ml",
      vendor: "Greenfold Pantry (demo)",
      descriptionHtml: "<p>Extra virgin olive oil from a single estate. Allergens: none of the 9 major US allergens.</p>",
      status: "ACTIVE",
      tags: ["demo"],
      options: [],
      variants: simple("DEMO-OLIVE-500", 1499, 1799),
      collections: [{ handle: "pantry", title: "Pantry" }],
    },
    {
      handle: "heirloom-tomatoes",
      title: "Heirloom Tomatoes",
      vendor: "Greenfold Farms (demo)",
      descriptionHtml: "<p>Mixed heirloom varieties, picked ripe.</p>",
      status: "ACTIVE",
      tags: ["demo"],
      options: [{ name: "Weight", values: ["1 lb", "2 lb"] }],
      variants: [
        { sku: "DEMO-TOMATO-1LB", price: 499, compareAtPrice: null, options: { Weight: "1 lb" }, stock: 40, weightGrams: 454 },
        { sku: "DEMO-TOMATO-2LB", price: 899, compareAtPrice: null, options: { Weight: "2 lb" }, stock: 30, weightGrams: 907 },
      ],
      collections: [{ handle: "produce", title: "Produce" }],
    },
    {
      handle: "sourdough-loaf",
      title: "Sourdough Loaf",
      vendor: "Greenfold Bakery (demo)",
      descriptionHtml: "<p>Naturally leavened, baked daily. Contains: wheat.</p>",
      status: "ACTIVE",
      tags: ["demo"],
      options: [],
      variants: simple("DEMO-SOURDOUGH", 750),
      collections: [{ handle: "bakery", title: "Bakery" }],
    },
  ],
};

/** Price history of the product on sale: regular -> 8% lower -> regular -> sale, so lowest_price_30d = the 8% lower price. */
export function demoHistory(regular: number, sale: number, now: number): { at: number; amount: number }[] {
  return [
    { at: now - 45 * DAY_MS, amount: regular },
    { at: now - 25 * DAY_MS, amount: Math.round(regular * 0.92) },
    { at: now - 15 * DAY_MS, amount: regular },
    { at: now - 2 * DAY_MS, amount: sale },
  ];
}

export async function seedDemo(
  client: AdminClient,
  opts: { currency: string; set?: DemoSet; publicationIds?: string[]; now?: () => number; log?: (m: string) => void },
): Promise<Counts> {
  const info = await getShopInfo(client);
  const counts = new Counts();
  const ctx: SyncContext = { client, publicationIds: resolvePublicationIds(info, opts.publicationIds), locationId: primaryLocation(info), counts, log: opts.log };
  const now = (opts.now ?? Date.now)();
  for (const d of DEMO_PRODUCTS[opts.set ?? "electronics"]) {
    const { product } = await syncProduct(ctx, d);
    const want = d.variants[0]!;
    if (want.compareAtPrice === null || !product) continue;
    const v = product.variants.nodes.find((x) => x.sku === want.sku);
    if (!v) continue;
    if (v.history) {
      counts.add("price history", "unchanged");
      continue;
    }
    const history = serializeHistory(demoHistory(want.compareAtPrice, want.price, now), opts.currency);
    const plan = planVariantPrice({ price: want.price, historyRaw: history, lowestRaw: v.lowest?.value ?? null }, now, opts.currency);
    const metafields = [{ ownerId: v.id, key: "price_history", type: "json", value: plan.history ?? history }];
    if (plan.lowest?.op === "set") metafields.push({ ownerId: v.id, key: "lowest_price_30d", type: "json", value: plan.lowest.value });
    await setMetafields(client, metafields);
    counts.add("price history", "created");
  }
  return counts;
}

async function main(): Promise<void> {
  loadEnv();
  const client = AdminClient.fromEnv(process.env, { log: (m) => console.log(m) });
  const store = loadStoreConfig();
  const counts = await seedDemo(client, { currency: store.currency, set: store.demo, publicationIds: publicationIdsFromEnv(), log: (m) => console.log(m) });
  console.log(`\nseed-demo done (${client.requests} requests):\n${counts.report()}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
