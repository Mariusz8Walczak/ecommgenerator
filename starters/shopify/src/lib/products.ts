import { type AdminClient, assertNoUserErrors, type UserError } from "./admin.ts";
import { ECOMM_NAMESPACE } from "./metafields.ts";
import { toDecimal, toMinor } from "./money.ts";
import * as ops from "./ops.ts";

/** Product as our scripts want it in Shopify. Money in minor units (grosze). `undefined` = not managed. */
export interface ProductDraft {
  handle: string;
  title: string;
  descriptionHtml?: string;
  vendor?: string;
  productType?: string;
  tags?: string[];
  status: "ACTIVE" | "DRAFT";
  /** Empty for a product without options (Shopify's single "Default Title" variant). */
  options: { name: string; values: string[] }[];
  variants: VariantDraft[];
  collections: { handle: string; title: string }[];
  /** Public image URLs with alt text; sent only when the product has no media yet (Shopify re-hosts files). */
  images?: { url: string; alt: string }[];
}

export interface VariantDraft {
  sku: string;
  price: number;
  compareAtPrice: number | null;
  /** option name -> value; empty for a product without options. */
  options: Record<string, string>;
  taxable?: boolean;
  /** null = inventory not tracked. */
  stock?: number | null;
  weightGrams?: number | null;
  /** Deposit in minor units; null = none (metafield removed). */
  deposit?: number | null;
}

export type SyncStatus = "created" | "updated" | "unchanged";

export interface SyncContext {
  client: AdminClient;
  /** Sales-channel publications the products/collections must be published to (the app's own headless channel). */
  publicationIds: string[];
  /** Location for inventory quantities (primary location). */
  locationId: string | null;
  dryRun?: boolean;
  log?: (msg: string) => void;
  /** Collection handle -> id, filled while syncing. */
  collectionCache?: Map<string, string>;
  counts?: Counts;
}

export class Counts {
  private readonly map = new Map<string, Record<SyncStatus, number>>();
  add(kind: string, status: SyncStatus): void {
    const c = this.map.get(kind) ?? { created: 0, updated: 0, unchanged: 0 };
    c[status]++;
    this.map.set(kind, c);
  }
  get(kind: string): Record<SyncStatus, number> {
    return this.map.get(kind) ?? { created: 0, updated: 0, unchanged: 0 };
  }
  total(): Record<SyncStatus, number> {
    const t = { created: 0, updated: 0, unchanged: 0 };
    for (const c of this.map.values()) for (const k of ["created", "updated", "unchanged"] as const) t[k] += c[k];
    return t;
  }
  report(): string {
    const lines = [...this.map.entries()].map(([k, c]) => `  ${k.padEnd(22)} created ${c.created}, updated ${c.updated}, unchanged ${c.unchanged}`);
    const t = this.total();
    lines.push(`  ${"TOTAL".padEnd(22)} created ${t.created}, updated ${t.updated}, unchanged ${t.unchanged}`);
    return lines.join("\n");
  }
}

export const DEFAULT_OPTION = { name: "Title", value: "Default Title" } as const;

interface MoneyMeta {
  value: string;
}

export interface ShopifyVariant {
  id: string;
  sku: string | null;
  price: string;
  compareAtPrice: string | null;
  taxable: boolean;
  inventoryQuantity: number | null;
  selectedOptions: { name: string; value: string }[];
  inventoryItem: { tracked: boolean; measurement: { weight: { unit: string; value: number } | null } | null };
  deposit: MoneyMeta | null;
  lowest: MoneyMeta | null;
  history: MoneyMeta | null;
}

export interface ShopifyProduct {
  id: string;
  handle: string;
  title: string;
  descriptionHtml: string;
  vendor: string;
  productType: string;
  tags: string[];
  status: string;
  options: { name: string; position: number; optionValues: { name: string }[] }[];
  mediaCount: { count: number } | null;
  collections: { nodes: { handle: string }[] };
  publishedOnPublication?: boolean;
  variants: { nodes: ShopifyVariant[] };
}

function effectiveOptions(d: ProductDraft): { name: string; values: string[] }[] {
  return d.options.length ? d.options : [{ name: DEFAULT_OPTION.name, values: [DEFAULT_OPTION.value] }];
}

function variantOptionValue(d: ProductDraft, v: VariantDraft, optionName: string): string {
  return d.options.length ? (v.options[optionName] ?? "") : DEFAULT_OPTION.value;
}

const GRAMS: Record<string, number> = { GRAMS: 1, KILOGRAMS: 1000, OUNCES: 28.349523125, POUNDS: 453.59237 };

function grams(w: { unit: string; value: number } | null | undefined): number | null {
  if (!w) return null;
  return Math.round(w.value * (GRAMS[w.unit] ?? 1));
}

/** Differences between what we want and what Shopify has (empty = unchanged). Only managed fields are compared. */
export function diffProduct(d: ProductDraft, p: ShopifyProduct | null, publicationIds: string[]): string[] {
  if (!p) return ["new product"];
  const out: string[] = [];
  const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (p.title !== d.title) out.push("title");
  if (d.descriptionHtml !== undefined && p.descriptionHtml !== d.descriptionHtml) out.push("descriptionHtml");
  if (d.vendor !== undefined && p.vendor !== d.vendor) out.push("vendor");
  if (d.productType !== undefined && p.productType !== d.productType) out.push("productType");
  if (d.tags !== undefined && !eq([...p.tags].sort(), [...new Set(d.tags)].sort())) out.push("tags");
  if (p.status !== d.status) out.push("status");
  const wantOptions = effectiveOptions(d).map((o) => ({ name: o.name, values: o.values }));
  const haveOptions = [...p.options].sort((a, b) => a.position - b.position).map((o) => ({ name: o.name, values: o.optionValues.map((v) => v.name) }));
  if (!eq(wantOptions.map((o) => ({ ...o, values: [...o.values].sort() })), haveOptions.map((o) => ({ ...o, values: [...o.values].sort() })))) out.push("options");
  const bySku = new Map(p.variants.nodes.map((v) => [v.sku ?? "", v]));
  if (p.variants.nodes.length !== d.variants.length) out.push("variant count");
  for (const v of d.variants) {
    const cur = bySku.get(v.sku);
    if (!cur) {
      out.push(`variant ${v.sku} missing`);
      continue;
    }
    const tag = `variant ${v.sku}`;
    if (toMinor(cur.price) !== v.price) out.push(`${tag} price`);
    if ((cur.compareAtPrice === null ? null : toMinor(cur.compareAtPrice)) !== v.compareAtPrice) out.push(`${tag} compareAtPrice`);
    for (const o of effectiveOptions(d)) {
      const have = cur.selectedOptions.find((s) => s.name === o.name)?.value;
      if (have !== variantOptionValue(d, v, o.name)) out.push(`${tag} option ${o.name}`);
    }
    if (v.taxable !== undefined && cur.taxable !== v.taxable) out.push(`${tag} taxable`);
    if (v.stock !== undefined) {
      const tracked = v.stock !== null;
      if (cur.inventoryItem.tracked !== tracked) out.push(`${tag} tracked`);
      if (tracked && cur.inventoryQuantity !== v.stock) out.push(`${tag} stock`);
    }
    if (v.weightGrams !== undefined && v.weightGrams !== null && grams(cur.inventoryItem.measurement?.weight) !== v.weightGrams) out.push(`${tag} weight`);
    if (v.deposit !== undefined) {
      const have = cur.deposit ? Number(cur.deposit.value) : null;
      if (have !== v.deposit) out.push(`${tag} deposit`);
    }
  }
  const inCollections = new Set(p.collections.nodes.map((c) => c.handle));
  for (const c of d.collections) if (!inCollections.has(c.handle)) out.push(`collection ${c.handle}`);
  if (publicationIds.length && p.publishedOnPublication === false) out.push("not published");
  return out;
}

/** productSet input: upsert by handle; existing variants keep their ids (matched by SKU). */
export function productSetInput(d: ProductDraft, current: ShopifyProduct | null, locationId: string | null): Record<string, unknown> {
  const options = effectiveOptions(d);
  const bySku = new Map((current?.variants.nodes ?? []).map((v) => [v.sku ?? "", v.id]));
  const input: Record<string, unknown> = {
    handle: d.handle,
    title: d.title,
    status: d.status,
    productOptions: options.map((o, i) => ({ name: o.name, position: i + 1, values: o.values.map((name) => ({ name })) })),
    variants: d.variants.map((v, i) => {
      const variant: Record<string, unknown> = {
        optionValues: options.map((o) => ({ optionName: o.name, name: variantOptionValue(d, v, o.name) })),
        position: i + 1,
        sku: v.sku,
        price: toDecimal(v.price),
        compareAtPrice: v.compareAtPrice === null ? null : toDecimal(v.compareAtPrice),
      };
      const id = bySku.get(v.sku);
      if (id) variant["id"] = id;
      if (v.taxable !== undefined) variant["taxable"] = v.taxable;
      const item: Record<string, unknown> = {};
      if (v.stock !== undefined) item["tracked"] = v.stock !== null;
      if (v.weightGrams !== undefined && v.weightGrams !== null) item["measurement"] = { weight: { value: v.weightGrams / 1000, unit: "KILOGRAMS" } };
      if (Object.keys(item).length) variant["inventoryItem"] = item;
      if (v.stock !== undefined && v.stock !== null && locationId) variant["inventoryQuantities"] = [{ locationId, name: "available", quantity: v.stock }];
      return variant;
    }),
  };
  if (d.descriptionHtml !== undefined) input["descriptionHtml"] = d.descriptionHtml;
  if (d.vendor !== undefined) input["vendor"] = d.vendor;
  if (d.productType !== undefined) input["productType"] = d.productType;
  if (d.tags !== undefined) input["tags"] = [...new Set(d.tags)];
  const hasMedia = (current?.mediaCount?.count ?? 0) > 0;
  if (d.images?.length && !hasMedia) input["files"] = d.images.map((img) => ({ originalSource: img.url, alt: img.alt, contentType: "IMAGE" }));
  return input;
}

function pubVars(ctx: SyncContext): { publicationId: string; withPublication: boolean } {
  return { publicationId: ctx.publicationIds[0] ?? "gid://shopify/Publication/0", withPublication: ctx.publicationIds.length > 0 };
}

export async function getProduct(ctx: SyncContext, handle: string): Promise<ShopifyProduct | null> {
  const data = await ctx.client.request<{ productByIdentifier: ShopifyProduct | null }>(ops.PRODUCT_BY_HANDLE, { handle, ...pubVars(ctx) });
  return data.productByIdentifier;
}

/** Ensures a custom (manual) collection exists by handle and is published; returns its id. */
export async function ensureCollection(ctx: SyncContext, c: { handle: string; title: string }): Promise<string> {
  const cache = (ctx.collectionCache ??= new Map());
  const hit = cache.get(c.handle);
  if (hit) return hit;
  const found = await ctx.client.request<{ collectionByIdentifier: { id: string; publishedOnPublication?: boolean } | null }>(ops.COLLECTION_BY_HANDLE, { handle: c.handle, ...pubVars(ctx) });
  let id = found.collectionByIdentifier?.id;
  let status: SyncStatus = "unchanged";
  if (!id) {
    status = "created";
    if (ctx.dryRun) id = `dry-run:${c.handle}`;
    else {
      const res = await ctx.client.request<{ collectionCreate: { collection: { id: string } | null; userErrors: UserError[] } }>(ops.COLLECTION_CREATE, { collection: { title: c.title, handle: c.handle } });
      assertNoUserErrors("collectionCreate", res.collectionCreate.userErrors);
      id = res.collectionCreate.collection!.id;
    }
  }
  if (!ctx.dryRun && (status === "created" || found.collectionByIdentifier?.publishedOnPublication === false)) {
    if (await publish(ctx, id)) status = status === "created" ? "created" : "updated";
  }
  ctx.counts?.add("collections", status);
  cache.set(c.handle, id);
  return id;
}

async function publish(ctx: SyncContext, id: string): Promise<boolean> {
  if (!ctx.publicationIds.length) return false;
  const res = await ctx.client.request<{ publishablePublish: { userErrors: UserError[] } }>(ops.PUBLISHABLE_PUBLISH, { id, input: ctx.publicationIds.map((publicationId) => ({ publicationId })) });
  assertNoUserErrors("publishablePublish", res.publishablePublish.userErrors);
  return true;
}

/** Writes metafields in batches of 25 (metafieldsSet limit). */
export async function setMetafields(client: AdminClient, metafields: { ownerId: string; key: string; type: string; value: string }[]): Promise<void> {
  for (let i = 0; i < metafields.length; i += 25) {
    const batch = metafields.slice(i, i + 25).map((m) => ({ ...m, namespace: ECOMM_NAMESPACE }));
    const res = await client.request<{ metafieldsSet: { userErrors: UserError[] } }>(ops.METAFIELDS_SET, { metafields: batch });
    assertNoUserErrors("metafieldsSet", res.metafieldsSet.userErrors);
  }
}

export async function deleteMetafields(client: AdminClient, metafields: { ownerId: string; key: string }[]): Promise<void> {
  for (let i = 0; i < metafields.length; i += 25) {
    const batch = metafields.slice(i, i + 25).map((m) => ({ ...m, namespace: ECOMM_NAMESPACE }));
    const res = await client.request<{ metafieldsDelete: { userErrors: UserError[] } }>(ops.METAFIELDS_DELETE, { metafields: batch });
    assertNoUserErrors("metafieldsDelete", res.metafieldsDelete.userErrors);
  }
}

/**
 * Idempotent upsert of one product by handle: productSet only when something differs, then deposit metafields,
 * collection membership (additive - manual merchandising stays) and publication on the storefront channel.
 */
export async function syncProduct(ctx: SyncContext, d: ProductDraft): Promise<{ status: SyncStatus; product: ShopifyProduct | null; changes: string[] }> {
  const current = await getProduct(ctx, d.handle);
  const changes = diffProduct(d, current, ctx.publicationIds);
  const status: SyncStatus = current ? (changes.length ? "updated" : "unchanged") : "created";
  const collectionIds: { handle: string; id: string }[] = [];
  for (const c of d.collections) collectionIds.push({ handle: c.handle, id: await ensureCollection(ctx, c) });
  if (ctx.dryRun || status === "unchanged") {
    ctx.counts?.add("products", status);
    if (ctx.dryRun && status !== "unchanged") ctx.log?.(`would ${status === "created" ? "create" : "update"} ${d.handle}${status === "updated" ? ` (${changes.join(", ")})` : ""}`);
    return { status, product: current, changes };
  }

  let product = current;
  const productFields = changes.filter((c) => !c.startsWith("collection ") && c !== "not published" && !/ deposit$/.test(c));
  if (!current || productFields.length) {
    const res = await ctx.client.request<{ productSet: { product: ShopifyProduct | null; userErrors: UserError[] } }>(ops.PRODUCT_SET, {
      input: productSetInput(d, current, ctx.locationId),
      identifier: { handle: d.handle },
      ...pubVars(ctx),
    });
    assertNoUserErrors(`productSet ${d.handle}`, res.productSet.userErrors);
    product = res.productSet.product!;
  }
  const p = product!;
  const bySku = new Map(p.variants.nodes.map((v) => [v.sku ?? "", v]));
  const toSet: { ownerId: string; key: string; type: string; value: string }[] = [];
  const toDelete: { ownerId: string; key: string }[] = [];
  for (const v of d.variants) {
    if (v.deposit === undefined) continue;
    const cur = bySku.get(v.sku);
    if (!cur) continue;
    const have = cur.deposit ? Number(cur.deposit.value) : null;
    if (v.deposit === null && have !== null) toDelete.push({ ownerId: cur.id, key: "deposit" });
    if (v.deposit !== null && have !== v.deposit) toSet.push({ ownerId: cur.id, key: "deposit", type: "number_integer", value: String(v.deposit) });
  }
  if (toSet.length) await setMetafields(ctx.client, toSet);
  if (toDelete.length) await deleteMetafields(ctx.client, toDelete);
  const inCollections = new Set(p.collections.nodes.map((c) => c.handle));
  for (const c of collectionIds) {
    if (inCollections.has(c.handle)) continue;
    const res = await ctx.client.request<{ collectionAddProducts: { userErrors: UserError[] } }>(ops.COLLECTION_ADD_PRODUCTS, { id: c.id, productIds: [p.id] });
    assertNoUserErrors(`collectionAddProducts ${c.handle}`, res.collectionAddProducts.userErrors);
  }
  if (ctx.publicationIds.length && p.publishedOnPublication !== true) await publish(ctx, p.id);
  ctx.counts?.add("products", status);
  ctx.log?.(`${status.padEnd(9)} ${d.handle}${status === "updated" ? ` (${changes.join(", ")})` : ""}`);
  return { status, product: p, changes };
}
