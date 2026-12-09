/**
 * In-memory, deterministic fake of the Medusa v2 Store API (+ /auth/customer/emailpass and our
 * /store/ecomm/pickup-points extension). Test-only.
 *
 * Shapes follow medusajs/medusa (develop) route query-configs and the JS SDK, see src/store-api-types.ts:
 * `{ products, count, offset, limit }`, `{ cart }`, DELETE line item -> `{ id, object, deleted, parent }`,
 * complete -> `{ type: "order", order }`, errors -> `{ type, message }`. Amounts are decimal MAJOR units
 * (19.9 = 19,90 zł), currency codes lowercase, prices tax-inclusive (PL region, VAT in tax_lines).
 * The fake plays "our backend" too: it adds deposit line items (metadata.ecomm_kind = "deposit") and validates
 * pickup points for the locker option (shipping method data.pickup_point_id).
 * No clock, no randomness: ids and tokens come from counters.
 */
import type {
  MedusaCalculatedPrice,
  MedusaCart,
  MedusaCategory,
  MedusaLineItem,
  MedusaProduct,
  MedusaRegion,
  MedusaShippingOption,
  MedusaVariant,
} from "../src/store-api-types.js";

export const FAKE_BASE_URL = "https://medusa.example.test";
export const FAKE_PUBLISHABLE_KEY = "pk_fake_0123456789";

const REGION: MedusaRegion = {
  id: "reg_pl",
  name: "Polska",
  currency_code: "pln",
  countries: [{ iso_2: "pl", name: "POLAND", display_name: "Poland" }],
  metadata: null,
};
const REGION_EU: MedusaRegion = { id: "reg_eu", name: "Europa", currency_code: "eur", countries: [{ iso_2: "de" }, { iso_2: "cz" }], metadata: null };

const CATEGORIES: MedusaCategory[] = [
  { id: "pcat_stoly", name: "Stoły", handle: "stoly", description: "Stoły z litego drewna.", rank: 0, parent_category_id: null, metadata: null },
  { id: "pcat_krzesla", name: "Krzesła", handle: "krzesla", description: "", rank: 1, parent_category_id: null, metadata: null },
  { id: "pcat_hokery", name: "Hokery", handle: "hokery", description: null, rank: 0, parent_category_id: "pcat_krzesla", metadata: null },
  { id: "pcat_komody", name: "Komody", handle: "komody", description: "<p>Komody &amp; szafki.</p>", rank: 2, parent_category_id: null, metadata: null },
  { id: "pcat_napoje", name: "Napoje", handle: "napoje", description: "", rank: 3, parent_category_id: null, metadata: null },
  { id: "pcat_oswietlenie", name: "Oświetlenie", handle: "oswietlenie", description: "", rank: 4, parent_category_id: null, metadata: null },
];

interface VariantDef {
  id: string;
  title: string;
  sku: string;
  /** option title -> value */
  options: Record<string, string>;
  /** gross PLN, decimal major units */
  price: number;
  /** price before a sale price list */
  original?: number;
  stock?: number | "unmanaged";
  metadata?: Record<string, unknown>;
}

interface ProductDef {
  id: string;
  handle: string;
  title: string;
  subtitle?: string;
  description?: string;
  category: string;
  createdAt: string;
  options: { title: string; values: string[] }[];
  variants: VariantDef[];
  metadata?: Record<string, unknown>;
  collection?: { id: string; title: string; handle: string };
  image?: string;
}

const PRODUCTS: ProductDef[] = [
  {
    id: "prod_stol", handle: "stol-debowy", title: "Stół dębowy", subtitle: "Lity dąb, olej", description: "<p>Blat z litego dębu.</p><p>Olejowany.</p>",
    category: "pcat_stoly", createdAt: "2026-11-01T10:00:00.000Z", options: [{ title: "Default option", values: ["Default option value"] }],
    variants: [{ id: "variant_stol", title: "Default variant", sku: "STOL-1", options: { "Default option": "Default option value" }, price: 1990, original: 2490, stock: 5, metadata: { ecomm_lowest_price_30d: "229000" } }],
    image: "stol",
  },
  {
    id: "prod_krzeslo", handle: "krzeslo-luk", title: "Krzesło Łuk", category: "pcat_krzesla", createdAt: "2026-11-02T10:00:00.000Z",
    options: [{ title: "Drewno", values: ["Dąb", "Orzech"] }],
    variants: [
      { id: "variant_krzeslo_dab", title: "Dąb", sku: "LUK-DAB", options: { Drewno: "Dąb" }, price: 890, stock: 10 },
      { id: "variant_krzeslo_orzech", title: "Orzech", sku: "LUK-ORZ", options: { Drewno: "Orzech" }, price: 990, stock: 10 },
    ],
    image: "krzeslo",
  },
  {
    id: "prod_hoker", handle: "hoker-wysoki", title: "Hoker wysoki", category: "pcat_hokery", createdAt: "2026-11-03T10:00:00.000Z",
    options: [{ title: "Drewno", values: ["Dąb"] }],
    variants: [{ id: "variant_hoker", title: "Dąb", sku: "HOK-DAB", options: { Drewno: "Dąb" }, price: 459.99, stock: 3 }],
  },
  {
    id: "prod_komoda", handle: "komoda-fala", title: "Komoda Fala", category: "pcat_komody", createdAt: "2026-11-04T10:00:00.000Z",
    collection: { id: "pcol_las", title: "Pracownia Las", handle: "pracownia-las" },
    options: [{ title: "Kolor", values: ["Biały", "Grafit"] }],
    variants: [
      { id: "variant_komoda_bialy", title: "Biały", sku: "FALA-B", options: { Kolor: "Biały" }, price: 2490, stock: 2 },
      { id: "variant_komoda_grafit", title: "Grafit", sku: "FALA-G", options: { Kolor: "Grafit" }, price: 2590, stock: 0 },
    ],
    // admin UI stores metadata values as strings
    metadata: { ecomm_swatches: '{"kolor":{"bialy":"#f4f1ea","grafit":"#3b3d40"}}', ecomm_badges: "bestseller" },
  },
  {
    id: "prod_sok", handle: "sok-jablkowy-750", title: "Sok jabłkowy 750 ml", category: "pcat_napoje", createdAt: "2026-11-05T10:00:00.000Z",
    options: [{ title: "Default option", values: ["Default option value"] }],
    variants: [{ id: "variant_sok", title: "Default variant", sku: "SOK-750", options: { "Default option": "Default option value" }, price: 19.9, stock: "unmanaged", metadata: { ecomm_deposit: 50, ecomm_unit_price: { price: "2653", unit: "1 l" } } }],
  },
  {
    id: "prod_lampa", handle: "lampa-kula", title: "Lampa Kula", category: "pcat_oswietlenie", createdAt: "2026-11-06T10:00:00.000Z",
    options: [{ title: "Default option", values: ["Default option value"] }],
    variants: [{ id: "variant_lampa", title: "Default variant", sku: "KULA", options: { "Default option": "Default option value" }, price: 349, stock: 0 }],
  },
];

const VAT: Record<string, number> = { pcat_napoje: 8 };
const vatOf = (p: ProductDef) => VAT[p.category] ?? 23;

const SHIPPING_OPTIONS: (MedusaShippingOption & { amount: number | null })[] = [
  // metadata as written by starters/medusa provisioning (store-config.ts shippingMetadata); free shipping = price rule item_total >= 1000 zł
  { id: "so_kurier", name: "Kurier InPost", price_type: "flat", amount: 19.99, provider_id: "manual_manual", metadata: { ecomm_method_type: "flat_rate", ecomm_eta_days: "1-2", ecomm_free_shipping_from: 100000 } },
  { id: "so_paczkomat", name: "Paczkomat InPost", price_type: "flat", amount: 14.99, provider_id: "manual_manual", metadata: { ecomm_method_type: "flat_rate", ecomm_requires_pickup_point: true, ecomm_pickup_point_provider: "inpost", ecomm_eta_days: [1, 2], ecomm_free_shipping_from: 100000 } },
  { id: "so_odbior", name: "Odbiór osobisty", price_type: "flat", amount: 0, provider_id: "manual_manual", metadata: null },
  { id: "so_dpd", name: "Kurier DPD", price_type: "calculated", amount: null, provider_id: "dpd_dpd", metadata: null },
];

const PROMOTIONS: Record<string, { id: string; percent: number }> = { WITAJ10: { id: "promo_witaj10", percent: 10 } };

/** Fictional lockers (codes start with DEMO), in the normalised shape of our pickup-points route. */
const PICKUP_POINTS = [
  { id: "DEMO01M", name: "Paczkomat DEMO01M", street: "ul. Floriańska 12", postcode: "31-021", city: "Kraków", description: "przy wejściu do pasażu", open_247: true },
  { id: "DEMO02M", name: "Paczkomat DEMO02M", street: "ul. Kalwaryjska 40", postcode: "30-504", city: "Kraków", description: null, open_247: true },
  { id: "DEMO03A", name: "Paczkomat DEMO03A", street: "ul. Marszałkowska 100", postcode: "00-026", city: "Warszawa", description: "przy stacji metra", open_247: false },
];
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").toLowerCase();

const PAYMENT_PROVIDERS = ["pp_system_default", "pp_przelewy24_przelewy24"];

// ---------------------------------------------------------------------------
// helpers (all money math in grosze, emitted as decimals like Medusa)
// ---------------------------------------------------------------------------

const toMinor = (n: number) => Math.round(n * 100);
const toMajor = (minor: number) => minor / 100;

function calculatedPrice(v: VariantDef, withTax: boolean): MedusaCalculatedPrice {
  const original = v.original ?? v.price;
  const cp: MedusaCalculatedPrice = {
    id: `price_${v.id}`,
    currency_code: "pln",
    calculated_amount: v.price,
    original_amount: original,
    is_calculated_price_tax_inclusive: true,
    is_original_price_tax_inclusive: true,
    calculated_price: { price_list_type: v.original ? "sale" : null, price_list_id: v.original ? "plist_sale" : null },
  };
  if (withTax) {
    cp.calculated_amount_with_tax = v.price;
    cp.original_amount_with_tax = original;
  }
  return cp;
}

function productJson(p: ProductDef, pricing: { region: boolean; tax: boolean }): MedusaProduct {
  const options = p.options.map((o, i) => ({
    id: `opt_${p.id}_${i}`,
    title: o.title,
    values: o.values.map((value, j) => ({ id: `optval_${p.id}_${i}_${j}`, value, option_id: `opt_${p.id}_${i}` })),
  }));
  const variants: MedusaVariant[] = p.variants.map((v) => ({
    id: v.id,
    title: v.title,
    sku: v.sku,
    manage_inventory: v.stock !== "unmanaged",
    allow_backorder: false,
    inventory_quantity: v.stock === "unmanaged" ? null : (v.stock ?? 0),
    options: Object.entries(v.options).map(([title, value]) => {
      const o = options.find((x) => x.title === title)!;
      return { id: o.values.find((x) => x.value === value)!.id, value, option_id: o.id };
    }),
    calculated_price: pricing.region ? calculatedPrice(v, pricing.tax) : null,
    metadata: v.metadata ?? null,
  }));
  const cat = CATEGORIES.find((c) => c.id === p.category)!;
  const img = p.image ? `${FAKE_BASE_URL}/static/${p.image}.jpg` : null;
  return {
    id: p.id,
    title: p.title,
    handle: p.handle,
    subtitle: p.subtitle ?? null,
    description: p.description ?? null,
    thumbnail: img,
    material: null,
    created_at: p.createdAt,
    images: img ? [{ id: `img_${p.id}`, url: img, rank: 0, metadata: null }] : [],
    options,
    variants,
    categories: [{ id: cat.id, handle: cat.handle, name: cat.name }],
    collection: p.collection ?? null,
    type: null,
    tags: [],
    metadata: p.metadata ?? null,
  };
}

function variantById(id: string): { product: ProductDef; variant: VariantDef } | undefined {
  for (const product of PRODUCTS) {
    const variant = product.variants.find((v) => v.id === id);
    if (variant) return { product, variant };
  }
  return undefined;
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly type: string,
    message: string,
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// state
// ---------------------------------------------------------------------------

interface ItemState {
  id: string;
  variantId: string;
  quantity: number;
}

interface CartState {
  id: string;
  email: string | null;
  items: ItemState[];
  promoCodes: string[];
  shipping?: { optionId: string; amount: number; data: Record<string, unknown> | null };
  shippingAddress: Record<string, unknown> | null;
  billingAddress: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  paymentCollectionId?: string;
  sessions: { id: string; provider_id: string; data: Record<string, unknown> }[];
  completedAt: string | null;
  customerId: string | null;
}

interface CustomerState {
  id: string;
  email: string;
  password: string;
  first_name: string;
  last_name: string;
}

export interface FakeMedusa {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  calls: string[];
  carts: Map<string, CartState>;
  orders: { id: string; display_id: number; cartId: string; email: string | null; metadata: Record<string, unknown> | null; shippingData: Record<string, unknown> | null; total: number; customerId: string | null }[];
  customers: CustomerState[];
}

export function createFakeMedusa(): FakeMedusa {
  const carts = new Map<string, CartState>();
  const orders: FakeMedusa["orders"] = [];
  const customers: CustomerState[] = [{ id: "cus_anna", email: "anna@example.com", password: "tajne123", first_name: "Anna", last_name: "Nowak" }];
  /** auth identities: email -> password (customers without an identity cannot log in) */
  const identities = new Map<string, string>([["anna@example.com", "tajne123"]]);
  /** token -> customer id (null = registration token without actor) / email */
  const tokens = new Map<string, { customerId: string | null; email: string }>();
  const calls: string[] = [];
  let seq = 0;
  const next = (prefix: string) => `${prefix}_${String(++seq).padStart(4, "0")}`;

  function cartJson(c: CartState): MedusaCart {
    const items: MedusaLineItem[] = [];
    let itemsMinor = 0;
    let depositsMinor = 0;
    for (const it of c.items) {
      const { product, variant } = variantById(it.variantId)!;
      const unit = toMinor(variant.price);
      itemsMinor += unit * it.quantity;
      items.push({
        id: it.id,
        title: variant.title === "Default variant" ? product.title : `${product.title} - ${variant.title}`,
        thumbnail: product.image ? `${FAKE_BASE_URL}/static/${product.image}.jpg` : null,
        quantity: it.quantity,
        unit_price: variant.price,
        is_tax_inclusive: true,
        variant_id: variant.id,
        product_id: product.id,
        product_title: product.title,
        product_handle: product.handle,
        variant_title: variant.title,
        variant_sku: variant.sku,
        tax_lines: [{ rate: vatOf(product), code: "VAT" }],
        adjustments: [],
        metadata: {},
      });
      const deposit = variant.metadata?.["ecomm_deposit"];
      if (typeof deposit === "number" && deposit > 0) depositsMinor += deposit * it.quantity;
    }
    // "our backend" (starters/medusa deposit-sync): ONE line "Kaucja za opakowania", qty 1, unit = sum, 0% VAT
    if (depositsMinor > 0) {
      items.push({
        id: `${c.id}_deposit`, title: "Kaucja za opakowania", thumbnail: null, quantity: 1, unit_price: toMajor(depositsMinor), is_tax_inclusive: true,
        variant_id: null, product_id: null, product_title: null, product_handle: null, variant_title: null, tax_lines: [{ rate: 0, code: "ecomm-deposit" }], adjustments: [],
        metadata: { ecomm_kind: "deposit" },
      });
    }
    let discountMinor = 0;
    const promotions = c.promoCodes.map((code) => ({ id: PROMOTIONS[code]!.id, code, is_automatic: false }));
    for (const code of c.promoCodes) {
      const percent = PROMOTIONS[code]!.percent;
      for (const it of items) {
        if (!it.variant_id) continue; // deposits are not discountable
        const amount = (toMinor(Number(it.unit_price)) * it.quantity * percent) / 100; // may be fractional - BigNumber keeps it
        discountMinor += amount;
        it.adjustments!.push({ id: `${it.id}_adj_${code}`, code, amount: amount / 100 });
      }
    }
    const shippingMinor = c.shipping ? toMinor(c.shipping.amount) : 0;
    const totalMinor = itemsMinor + depositsMinor - discountMinor + shippingMinor;
    const cart: MedusaCart = {
      id: c.id,
      region_id: REGION.id,
      currency_code: "pln",
      email: c.email,
      completed_at: c.completedAt,
      items,
      total: toMajor(totalMinor),
      subtotal: toMajor(itemsMinor + depositsMinor + shippingMinor),
      item_total: toMajor(itemsMinor + depositsMinor - discountMinor),
      discount_total: toMajor(discountMinor),
      shipping_total: toMajor(shippingMinor),
      original_shipping_total: toMajor(shippingMinor),
      promotions,
      shipping_methods: c.shipping
        ? [{ id: `casm_${c.id}`, shipping_option_id: c.shipping.optionId, amount: c.shipping.amount, is_tax_inclusive: true, tax_lines: [{ rate: 23 }], data: c.shipping.data }]
        : [],
      shipping_address: c.shippingAddress,
      billing_address: c.billingAddress,
      payment_collection: c.paymentCollectionId
        ? { id: c.paymentCollectionId, currency_code: "pln", amount: toMajor(totalMinor), payment_sessions: c.sessions.map((s) => ({ ...s, status: "pending", amount: toMajor(totalMinor), currency_code: "pln" })) }
        : null,
      region: { id: REGION.id, name: REGION.name, currency_code: "pln" },
      metadata: c.metadata,
    };
    return cart;
  }

  function cartOr404(id: string): CartState {
    const c = carts.get(id);
    if (!c) throw new HttpError(404, "not_found", `Cart id not found: ${id}`);
    return c;
  }

  function openCart(id: string): CartState {
    const c = cartOr404(id);
    if (c.completedAt) throw new HttpError(400, "invalid_data", `Cart ${id} is already completed`);
    return c;
  }

  function addItem(c: CartState, variantId: string, quantity: number): void {
    const found = variantById(variantId);
    if (!found) throw new HttpError(404, "not_found", `Variants with IDs ${variantId} do not exist`);
    const existing = c.items.find((i) => i.variantId === variantId);
    const want = (existing?.quantity ?? 0) + quantity;
    const stock = found.variant.stock;
    if (stock !== "unmanaged" && want > (stock ?? 0)) throw new HttpError(400, "not_allowed", `Variant ${variantId} does not have the required inventory`);
    if (existing) existing.quantity = want;
    else c.items.push({ id: next("cali"), variantId, quantity });
  }

  function customerOf(headers: Headers, required = true): CustomerState | null {
    const auth = headers.get("Authorization") ?? "";
    const t = tokens.get(auth.replace(/^Bearer /, ""));
    const customer = t?.customerId ? customers.find((c) => c.id === t.customerId) : undefined;
    if (!customer && required) throw new HttpError(401, "unauthorized", "Unauthorized");
    return customer ?? null;
  }

  function shippingOptionsFor(c: CartState): MedusaShippingOption[] {
    // service zone geo zone: Poland only
    if ((c.shippingAddress?.["country_code"] ?? "pl") !== "pl") return [];
    const itemTotal = c.items.reduce((s, it) => s + toMinor(variantById(it.variantId)!.variant.price) * it.quantity, 0);
    return SHIPPING_OPTIONS.map(({ amount, ...o }) => {
      const free = typeof o.metadata?.["ecomm_free_shipping_from"] === "number" && itemTotal >= (o.metadata["ecomm_free_shipping_from"] as number);
      return { ...o, ...(amount !== null ? { amount: free ? 0 : amount } : {}) };
    });
  }

  function route(method: string, url: URL, headers: Headers, body: Record<string, unknown>): unknown {
    const path = url.pathname;
    const q = url.searchParams;
    let m: RegExpExecArray | null;

    if (path.startsWith("/store")) {
      if (headers.get("x-publishable-api-key") !== FAKE_PUBLISHABLE_KEY) {
        throw new HttpError(400, "not_allowed", "Publishable API key required in the request header: x-publishable-api-key. You can manage your keys in settings in the dashboard.");
      }
    }

    // ---- regions
    if (method === "GET" && path === "/store/regions") return { regions: [REGION_EU, REGION], count: 2, offset: 0, limit: Number(q.get("limit") ?? 20) };
    if (method === "GET" && (m = /^\/store\/regions\/([^/]+)$/.exec(path))) {
      const r = [REGION, REGION_EU].find((x) => x.id === m![1]);
      if (!r) throw new HttpError(404, "not_found", `Region with id: ${m[1]} was not found`);
      return { region: r };
    }

    // ---- catalogue
    if (method === "GET" && path === "/store/product-categories") {
      const limit = Number(q.get("limit") ?? 50);
      const offset = Number(q.get("offset") ?? 0);
      return { product_categories: CATEGORIES.slice(offset, offset + limit), count: CATEGORIES.length, offset, limit };
    }
    if (method === "GET" && path === "/store/products") {
      const fields = q.get("fields") ?? "";
      const regionId = q.get("region_id");
      if (fields.includes("calculated_price") && !regionId) throw new HttpError(400, "invalid_data", "Missing required pricing context to calculate prices - region_id");
      if (regionId && regionId !== REGION.id && regionId !== REGION_EU.id) throw new HttpError(400, "invalid_data", `Region with id ${regionId} not found when populating the pricing context`);
      let list = [...PRODUCTS];
      const ids = q.getAll("id[]");
      if (ids.length) list = list.filter((p) => ids.includes(p.id));
      const handle = q.get("handle");
      if (handle) list = list.filter((p) => p.handle === handle);
      const cats = q.getAll("category_id[]");
      if (cats.length) list = list.filter((p) => cats.includes(p.category));
      const text = q.get("q")?.toLowerCase();
      if (text) list = list.filter((p) => [p.title, p.subtitle ?? "", p.description ?? "", p.handle].some((s) => s.toLowerCase().includes(text)));
      const order = q.get("order");
      if (order === "title") list.sort((a, b) => a.title.localeCompare(b.title));
      else if (order === "-created_at") list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      else if (order) throw new HttpError(400, "invalid_data", `Order field ${order} is not valid`);
      const limit = Number(q.get("limit") ?? 50);
      const offset = Number(q.get("offset") ?? 0);
      const pricing = { region: fields.includes("calculated_price") && regionId === REGION.id, tax: !!q.get("country_code") };
      return { products: list.slice(offset, offset + limit).map((p) => productJson(p, pricing)), count: list.length, offset, limit };
    }

    // ---- carts
    if (method === "POST" && path === "/store/carts") {
      if (body["region_id"] && body["region_id"] !== REGION.id) throw new HttpError(400, "invalid_data", "Region not found");
      const c: CartState = {
        id: next("cart"), email: null, items: [], promoCodes: [], shippingAddress: (body["shipping_address"] as Record<string, unknown>) ?? null,
        billingAddress: null, metadata: null, sessions: [], completedAt: null, customerId: customerOf(headers, false)?.id ?? null,
      };
      for (const it of (body["items"] as { variant_id: string; quantity: number }[] | undefined) ?? []) addItem(c, it.variant_id, it.quantity);
      carts.set(c.id, c);
      return { cart: cartJson(c) };
    }
    if ((m = /^\/store\/carts\/([^/]+)$/.exec(path))) {
      if (method === "GET") return { cart: cartJson(cartOr404(m[1]!)) };
      if (method === "POST") {
        const c = openCart(m[1]!);
        if ("email" in body) c.email = body["email"] as string;
        if (body["shipping_address"]) c.shippingAddress = body["shipping_address"] as Record<string, unknown>;
        if (body["billing_address"]) c.billingAddress = body["billing_address"] as Record<string, unknown>;
        if ("metadata" in body) c.metadata = body["metadata"] as Record<string, unknown>;
        return { cart: cartJson(c) };
      }
    }
    if (method === "POST" && (m = /^\/store\/carts\/([^/]+)\/line-items$/.exec(path))) {
      const c = openCart(m[1]!);
      addItem(c, body["variant_id"] as string, Number(body["quantity"]));
      return { cart: cartJson(c) };
    }
    if ((m = /^\/store\/carts\/([^/]+)\/line-items\/([^/]+)$/.exec(path))) {
      const c = openCart(m[1]!);
      const it = c.items.find((i) => i.id === m![2]);
      if (!it) throw new HttpError(404, "not_found", `Line item ${m[2]} not found`);
      if (method === "DELETE") {
        c.items = c.items.filter((i) => i !== it);
        return { id: it.id, object: "line-item", deleted: true, parent: cartJson(c) };
      }
      if (method === "POST") {
        const qty = Number(body["quantity"]);
        if (qty === 0) c.items = c.items.filter((i) => i !== it);
        else it.quantity = qty;
        return { cart: cartJson(c) };
      }
    }
    if (method === "POST" && (m = /^\/store\/carts\/([^/]+)\/promotions$/.exec(path))) {
      const c = openCart(m[1]!);
      for (const raw of body["promo_codes"] as string[]) {
        const code = Object.keys(PROMOTIONS).find((k) => k === raw); // case-sensitive, like Medusa 2.23
        if (!code) throw new HttpError(400, "invalid_data", `The promotion code ${raw} is invalid`);
        if (!c.promoCodes.includes(code)) c.promoCodes.push(code);
      }
      return { cart: cartJson(c) };
    }
    if (method === "POST" && (m = /^\/store\/carts\/([^/]+)\/shipping-methods$/.exec(path))) {
      const c = openCart(m[1]!);
      const option = shippingOptionsFor(c).find((o) => o.id === body["option_id"]);
      if (!option) throw new HttpError(400, "invalid_data", `Shipping Options are invalid for cart.`);
      const data = (body["data"] as Record<string, unknown> | undefined) ?? null;
      if (option.metadata?.["ecomm_requires_pickup_point"] === true && !data?.["pickup_point_id"]) {
        throw new HttpError(400, "invalid_data", "Pickup point is required for this shipping option");
      }
      const amount = option.price_type === "calculated" ? 21.5 : Number(option.amount);
      c.shipping = { optionId: option.id, amount, data };
      return { cart: cartJson(c) };
    }
    if (method === "POST" && (m = /^\/store\/carts\/([^/]+)\/complete$/.exec(path))) {
      const c = cartOr404(m[1]!);
      if (c.completedAt) throw new HttpError(400, "invalid_data", "Cart is already completed");
      if (!c.email) throw new HttpError(400, "invalid_data", "Email is required to complete the cart");
      if (!c.shipping) throw new HttpError(400, "invalid_data", "No shipping method selected but the cart contains items that require shipping.");
      const session = c.sessions[0];
      if (!session) throw new HttpError(400, "invalid_data", "Payment sessions are required to complete cart");
      if (session.provider_id !== "pp_system_default") {
        return { type: "cart", cart: cartJson(c), error: { message: "Payment authorization failed", name: "Error", type: "payment_authorization_error" } };
      }
      const json = cartJson(c);
      c.completedAt = `2026-12-09T12:00:${String(orders.length).padStart(2, "0")}.000Z`;
      const order = { id: next("order"), display_id: 1001 + orders.length, cartId: c.id, email: c.email, metadata: c.metadata, shippingData: c.shipping.data, total: Number(json.total), customerId: c.customerId };
      orders.push(order);
      return { type: "order", order: { id: order.id, display_id: order.display_id, status: "pending", total: order.total, currency_code: "pln", created_at: c.completedAt } };
    }

    // ---- shipping options
    if (method === "GET" && path === "/store/shipping-options") {
      const cartId = q.get("cart_id");
      if (!cartId) throw new HttpError(400, "invalid_data", "cart_id is required");
      // metadata is NOT a default field of this route (verified on 2.23.2): only with fields=+metadata
      const withMeta = (q.get("fields") ?? "").split(",").includes("+metadata");
      return { shipping_options: shippingOptionsFor(cartOr404(cartId)).map(({ metadata, ...o }) => (withMeta ? { ...o, metadata } : o)) };
    }
    if (method === "POST" && (m = /^\/store\/shipping-options\/([^/]+)\/calculate$/.exec(path))) {
      const c = cartOr404(body["cart_id"] as string);
      const option = shippingOptionsFor(c).find((o) => o.id === m![1]);
      if (!option || option.price_type !== "calculated") throw new HttpError(400, "invalid_data", "Shipping option is not calculated");
      return { shipping_option: { ...option, amount: 21.5, calculated_price: { calculated_amount: 21.5, is_calculated_price_tax_inclusive: true } } };
    }

    // ---- payment
    if (method === "GET" && path === "/store/payment-providers") {
      if (q.get("region_id") !== REGION.id) throw new HttpError(400, "invalid_data", "region_id is required");
      return { payment_providers: PAYMENT_PROVIDERS.map((id) => ({ id, is_enabled: true })), count: PAYMENT_PROVIDERS.length, offset: 0, limit: 20 };
    }
    if (method === "POST" && path === "/store/payment-collections") {
      const c = openCart(body["cart_id"] as string);
      if (c.paymentCollectionId) throw new HttpError(409, "conflict", "Cart already has a payment collection");
      c.paymentCollectionId = next("pay_col");
      return { payment_collection: cartJson(c).payment_collection };
    }
    if (method === "POST" && (m = /^\/store\/payment-collections\/([^/]+)\/payment-sessions$/.exec(path))) {
      const c = [...carts.values()].find((x) => x.paymentCollectionId === m![1]);
      if (!c) throw new HttpError(404, "not_found", "Payment collection not found");
      const provider = body["provider_id"] as string;
      if (!PAYMENT_PROVIDERS.includes(provider)) throw new HttpError(400, "invalid_data", `Payment provider ${provider} is not enabled`);
      const id = next("payses");
      const data: Record<string, unknown> = provider === "pp_przelewy24_przelewy24" ? { redirect_url: `https://sandbox.przelewy24.pl/trnRequest/FAKE-${id}`, session_id: id } : {};
      // initiating a session replaces the existing ones (Medusa deletes other sessions of the collection)
      c.sessions = [{ id, provider_id: provider, data }];
      return { payment_collection: cartJson(c).payment_collection };
    }

    // ---- our extension: pickup points
    if (method === "GET" && path === "/store/ecomm/pickup-points") {
      const option = SHIPPING_OPTIONS.find((o) => o.id === q.get("shipping_option_id"));
      if (!option) throw new HttpError(404, "not_found", "Shipping option not found");
      if (option.metadata?.["ecomm_requires_pickup_point"] !== true) return { pickup_points: [] };
      const words = fold(q.get("q") ?? "").split(/\s+/).filter(Boolean);
      const hits = PICKUP_POINTS.filter((p) => words.length > 0 && words.every((w) => fold(`${p.id} ${p.city} ${p.postcode} ${p.street}`).includes(w)));
      return { pickup_points: hits };
    }

    // ---- auth + customers
    if (method === "POST" && path === "/auth/customer/emailpass") {
      const email = String(body["email"] ?? "");
      if (identities.get(email) !== body["password"]) throw new HttpError(401, "unauthorized", "Invalid email or password");
      const token = next("jwt");
      tokens.set(token, { customerId: customers.find((c) => c.email === email)?.id ?? null, email });
      return { token };
    }
    if (method === "POST" && path === "/auth/customer/emailpass/register") {
      const email = String(body["email"] ?? "");
      if (identities.has(email)) throw new HttpError(401, "unauthorized", "Identity with email already exists");
      identities.set(email, String(body["password"] ?? ""));
      const token = next("regjwt");
      tokens.set(token, { customerId: null, email });
      return { token };
    }
    if (method === "POST" && path === "/store/customers") {
      const t = tokens.get((headers.get("Authorization") ?? "").replace(/^Bearer /, ""));
      if (!t || t.customerId) throw new HttpError(401, "unauthorized", "Unauthorized");
      const customer: CustomerState = { id: next("cus"), email: String(body["email"]), password: identities.get(t.email) ?? "", first_name: String(body["first_name"] ?? ""), last_name: String(body["last_name"] ?? "") };
      customers.push(customer);
      return { customer: { id: customer.id, email: customer.email, first_name: customer.first_name, last_name: customer.last_name, has_account: true } };
    }
    if (method === "GET" && path === "/store/customers/me") {
      const c = customerOf(headers)!;
      return { customer: { id: c.id, email: c.email, first_name: c.first_name, last_name: c.last_name, has_account: true } };
    }
    if (method === "GET" && path === "/store/orders") {
      const c = customerOf(headers)!;
      const mine = orders.filter((o) => o.customerId === c.id || o.email === c.email).reverse();
      return {
        orders: mine.map((o) => ({ id: o.id, display_id: o.display_id, status: "pending", total: o.total, currency_code: "pln", created_at: carts.get(o.cartId)!.completedAt })),
        count: mine.length, offset: 0, limit: 50,
      };
    }

    throw new HttpError(404, "not_found", `Cannot ${method} ${path}`);
  }

  const fetchImpl = async (input: string, init?: RequestInit): Promise<Response> => {
    const url = new URL(input);
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push(`${method} ${url.pathname}${url.search}`);
    const headers = new Headers(init?.headers);
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    try {
      const out = route(method, url, headers, body);
      return new Response(JSON.stringify(out), { status: 200, headers: { "Content-Type": "application/json" } });
    } catch (e) {
      if (e instanceof HttpError) return new Response(JSON.stringify({ type: e.type, message: e.message }), { status: e.status, headers: { "Content-Type": "application/json" } });
      throw e;
    }
  };

  return { fetch: fetchImpl, calls, carts, orders, customers };
}
