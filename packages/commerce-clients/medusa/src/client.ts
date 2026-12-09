/**
 * CommerceClient for Medusa v2 via the Store API (PRD-008 FR-008-04, PRD-011).
 *
 * - Every request: header `x-publishable-api-key` (scopes the sales channel); customer JWT as `Authorization: Bearer`.
 * - Catalogue: GET /store/product-categories, /store/products (fields, region_id + country_code -> gross calculated_price)
 * - Cart: Cart.id = Medusa cart id; /store/carts, /line-items, /promotions, /shipping-methods
 * - Checkout: POST /store/carts/{id} (address, email, metadata) -> shipping method -> payment collection + session
 *   -> redirect (session.data.redirect_url) or POST /store/carts/{id}/complete
 * - Account: /auth/customer/emailpass(+/register), /store/customers(/me), /store/orders
 * - Content: Medusa has no CMS - getPage() null, listPosts() [] (README "Luki").
 * Amounts: decimal major units -> integer grosze (mapping.ts decimalToMinor, no float math).
 */
import type {
  Capabilities,
  Cart,
  Category,
  CheckoutInput,
  CheckoutStart,
  CommerceClient,
  ContentPage,
  Customer,
  Facet,
  FacetValue,
  OrderSummary,
  PaymentMethod,
  PickupPoint,
  PickupPointQuery,
  Post,
  Product,
  ProductPage,
  ProductQuery,
  ProductSummary,
  ShippingMethod,
} from "@ecomm/storefront-kit";
import { formatMoney } from "@ecomm/storefront-kit";
import {
  DEFAULT_MAPPING,
  attributesOf,
  emptyCart,
  listingPrice,
  meta,
  metaMinor,
  optionCode,
  optionValueCode,
  toCart,
  toCategory,
  toOrderSummary,
  toPaymentMethod,
  toPickupPoint,
  toProduct,
  toShippingMethod,
  toSummary,
  variantInStock,
  type MappingConfig,
  type OptionDisplay,
} from "./mapping.js";
import type {
  MedusaCart,
  MedusaCategory,
  MedusaCompleteCartResponse,
  MedusaCustomer,
  MedusaError,
  MedusaOrder,
  MedusaPaymentCollection,
  MedusaPaymentProvider,
  MedusaPickupPoint,
  MedusaProduct,
  MedusaRegion,
  MedusaShippingOption,
} from "./store-api-types.js";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface MedusaCommerceClientOptions {
  /** Medusa backend URL, e.g. "http://localhost:9000" (no /store suffix). */
  baseUrl: string;
  /** Publishable API key (pk_...) created by provisioning; selects the sales channel. */
  publishableKey: string;
  /** Region to price in. Default: the region that contains `countryCode`. */
  regionId?: string;
  /** ISO 3166-1 alpha-2 of the shop's market; used for tax-inclusive prices and new carts. Default "pl". */
  countryCode?: string;
  /** BCP 47 locale for built-in labels. Default "pl-PL". */
  locale?: string;
  /** Injectable fetch (tests, SSR caching). Default: globalThis.fetch. */
  fetch?: FetchLike;
  extensions?: {
    /** Option code (slugified option title) -> display. Default: kolor/color/colour = swatch, rest = button. */
    optionDisplay?: Record<string, OptionDisplay>;
    /** Shipping option provider ids that need a pickup point when the option metadata says nothing. */
    pickupPointProviderIds?: string[];
    /** Payment provider id -> {label, kind}. */
    paymentMethods?: Record<string, { label?: string; kind?: PaymentMethod["kind"] }>;
  };
  /** Code of the availability facet (same as mock/Woo). Default "dostepnosc". */
  availabilityFacetCode?: string;
  /**
   * Customer JWT of the current request (from the storefront session). The client is a server singleton, so it
   * never keeps a token itself: login()/register() hand the new token to `onAuthToken`.
   */
  authToken?: () => string | null | undefined | Promise<string | null | undefined>;
  onAuthToken?: (token: string | null) => void | Promise<void>;
  /** Override capability flags, e.g. `{ b2bPrices: true }` when customer-group price lists are set up. */
  capabilities?: Partial<Capabilities>;
  /** Lifetime of the region/category cache. Default 5 min; 0 disables. */
  cacheTtlMs?: number;
  /** Clock for the cache (tests). */
  now?: () => number;
  /** Max products scanned for facets, price sorting and option filters (Store API has no facet endpoint). Default 1000. */
  maxScan?: number;
  /** Optional URL the payment provider returns to; sent as payment session data `return_url`. */
  paymentReturnUrl?: string;
}

export class MedusaApiError extends Error {
  constructor(
    readonly status: number,
    readonly type: string,
    message: string,
  ) {
    super(message);
    this.name = "MedusaApiError";
  }
}

const PAGE_MAX = 100;

/** `*variants.calculated_price` must come first (docs: storefront-development/products/price). */
const LIST_FIELDS = [
  "*variants.calculated_price",
  "id",
  "title",
  "handle",
  "subtitle",
  "thumbnail",
  "material",
  "created_at",
  "metadata",
  "*images",
  "*options",
  "*options.values",
  "*variants",
  "*variants.options",
  "+variants.inventory_quantity",
  "*categories",
  "*collection",
  "*type",
].join(",");
const PRODUCT_FIELDS = `${LIST_FIELDS},description`;

/** ProductQuery.sort -> Store API `order` (price sorts are local: Store API cannot order by calculated price). */
const ORDER: Record<NonNullable<ProductQuery["sort"]>, string | null> = {
  featured: null,
  newest: "-created_at",
  name: "title",
  "price-asc": null,
  "price-desc": null,
};

const CATEGORY_FACET = "kategoria";
const PRICE_FACET = "cena";

interface CacheEntry<T> {
  at: number;
  value: Promise<T>;
}

interface Scanned {
  raw: MedusaProduct;
  summary: ProductSummary;
  price: number;
  /** option code -> value codes present on purchasable or any variants */
  options: Map<string, Set<string>>;
  optionLabels: Map<string, { label: string; values: Map<string, string> }>;
  categories: string[];
}

export class MedusaCommerceClient implements CommerceClient {
  readonly platform = "medusa";
  readonly capabilities: Capabilities;

  private readonly baseUrl: string;
  private readonly publishableKey: string;
  private readonly fetchImpl: FetchLike;
  private readonly cfg: MappingConfig;
  private readonly countryCode: string;
  private readonly regionIdOption: string | undefined;
  private readonly availabilityCode: string;
  private readonly authToken: MedusaCommerceClientOptions["authToken"];
  private readonly onAuthToken: MedusaCommerceClientOptions["onAuthToken"];
  private readonly ttl: number;
  private readonly now: () => number;
  private readonly maxScan: number;
  private readonly paymentReturnUrl: string | undefined;
  private readonly cache = new Map<string, CacheEntry<unknown>>();

  constructor(options: MedusaCommerceClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    if (!options.publishableKey) throw new Error("MedusaCommerceClient: publishableKey is required (x-publishable-api-key)");
    this.publishableKey = options.publishableKey;
    const f = options.fetch ?? globalThis.fetch;
    if (!f) throw new Error("MedusaCommerceClient: no fetch implementation available");
    this.fetchImpl = (input, init) => f(input, init);
    const e = options.extensions ?? {};
    this.cfg = {
      ...DEFAULT_MAPPING,
      locale: options.locale ?? DEFAULT_MAPPING.locale,
      optionDisplay: { ...DEFAULT_MAPPING.optionDisplay, ...e.optionDisplay },
      pickupPointProviderIds: e.pickupPointProviderIds ?? DEFAULT_MAPPING.pickupPointProviderIds,
      paymentMethods: { ...e.paymentMethods },
    };
    this.countryCode = (options.countryCode ?? "pl").toLowerCase();
    this.regionIdOption = options.regionId;
    this.availabilityCode = options.availabilityFacetCode ?? "dostepnosc";
    this.authToken = options.authToken;
    this.onAuthToken = options.onAuthToken;
    this.ttl = options.cacheTtlMs ?? 5 * 60_000;
    this.now = options.now ?? (() => Date.now());
    this.maxScan = options.maxScan ?? 1000;
    this.paymentReturnUrl = options.paymentReturnUrl;
    this.capabilities = {
      wishlist: false,
      compare: false,
      reviews: false,
      coupons: true,
      customerAccounts: true,
      b2bPrices: false,
      checkout: "headless",
      ...options.capabilities,
    };
  }

  private get pl(): boolean {
    return this.cfg.locale.startsWith("pl");
  }

  // ---------------------------------------------------------------------------
  // HTTP
  // ---------------------------------------------------------------------------

  private async request<T>(
    path: string,
    init: { method?: "GET" | "POST" | "DELETE"; query?: URLSearchParams; body?: unknown; token?: string | null; anonymous?: boolean } = {},
  ): Promise<T> {
    const qs = init.query?.toString();
    const url = `${this.baseUrl}${path}${qs ? `?${qs}` : ""}`;
    const headers: Record<string, string> = { Accept: "application/json", "x-publishable-api-key": this.publishableKey };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    const token = init.token !== undefined ? init.token : init.anonymous ? null : await this.currentToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await this.fetchImpl(url, {
      method: init.method ?? "GET",
      headers,
      credentials: "omit",
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!res.ok) {
      const err = (body ?? {}) as MedusaError;
      throw new MedusaApiError(res.status, err.type ?? err.code ?? "http_error", err.message ?? `HTTP ${res.status} for ${path}`);
    }
    return body as T;
  }

  private async currentToken(): Promise<string | null> {
    if (!this.authToken) return null;
    try {
      return (await this.authToken()) ?? null;
    } catch {
      return null;
    }
  }

  private cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(key) as CacheEntry<T> | undefined;
    if (hit && this.ttl > 0 && this.now() - hit.at < this.ttl) return hit.value;
    const value = load();
    this.cache.set(key, { at: this.now(), value });
    value.catch(() => this.cache.delete(key));
    return value;
  }

  // ---------------------------------------------------------------------------
  // region
  // ---------------------------------------------------------------------------

  private region(): Promise<MedusaRegion> {
    return this.cached("region", async () => {
      if (this.regionIdOption) {
        const { region } = await this.request<{ region: MedusaRegion }>(`/store/regions/${encodeURIComponent(this.regionIdOption)}`, { anonymous: true });
        return region;
      }
      const { regions } = await this.request<{ regions: MedusaRegion[] }>("/store/regions", { query: new URLSearchParams({ limit: String(PAGE_MAX) }), anonymous: true });
      const match = regions.find((r) => (r.countries ?? []).some((c) => c.iso_2.toLowerCase() === this.countryCode)) ?? regions[0];
      if (!match) throw new MedusaApiError(500, "no_region", "Medusa has no region - run provisioning (regions are created from manifest.market)");
      return match;
    });
  }

  private async priceParams(q = new URLSearchParams()): Promise<URLSearchParams> {
    const r = await this.region();
    q.set("region_id", r.id);
    q.set("country_code", this.countryCode);
    return q;
  }

  /**
   * Free-shipping threshold (minor units): region metadata `ecomm_free_shipping_threshold`, else the lowest
   * `ecomm_free_shipping_from` of the cart's shipping options (set by provisioning next to the item_total price
   * rule). The option lookup is one request per cache lifetime; without a cart only a cached value is used.
   */
  private async freeShippingThreshold(cartId?: string): Promise<number | undefined> {
    const fromRegion = metaMinor((await this.region()).metadata ?? null, "ecomm_free_shipping_threshold");
    if (fromRegion !== undefined) return fromRegion;
    const hit = this.cache.get("free-shipping") as CacheEntry<number | undefined> | undefined;
    if (!cartId) return hit && this.ttl > 0 && this.now() - hit.at < this.ttl ? hit.value : undefined;
    return this.cached("free-shipping", async () => {
      const { shipping_options } = await this.request<{ shipping_options: MedusaShippingOption[] }>("/store/shipping-options", {
        query: new URLSearchParams({ cart_id: cartId, fields: "+metadata" }),
      });
      const values = shipping_options.map((o) => metaMinor(o.metadata, "ecomm_free_shipping_from")).filter((v): v is number => v !== undefined && v > 0);
      return values.length ? Math.min(...values) : undefined;
    }).catch(() => undefined);
  }

  // ---------------------------------------------------------------------------
  // catalogue
  // ---------------------------------------------------------------------------

  private rawCategories(): Promise<MedusaCategory[]> {
    return this.cached("categories", async () => {
      const all: MedusaCategory[] = [];
      for (let offset = 0; ; offset += PAGE_MAX) {
        const body = await this.request<{ product_categories: MedusaCategory[]; count: number }>("/store/product-categories", {
          query: new URLSearchParams({ fields: "id,name,handle,description,rank,parent_category_id,metadata", limit: String(PAGE_MAX), offset: String(offset) }),
          anonymous: true,
        });
        all.push(...body.product_categories);
        if (body.product_categories.length < PAGE_MAX || all.length >= body.count) break;
      }
      return all.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0) || a.handle.localeCompare(b.handle));
    });
  }

  /** Product count per category id (direct membership), from one id-only scan of the catalogue. */
  private categoryCounts(): Promise<Map<string, number>> {
    return this.cached("category-counts", async () => {
      const counts = new Map<string, number>();
      for (let offset = 0; offset < this.maxScan; offset += PAGE_MAX) {
        const body = await this.request<{ products: Pick<MedusaProduct, "id" | "categories">[]; count: number }>("/store/products", {
          query: new URLSearchParams({ fields: "id,*categories", limit: String(PAGE_MAX), offset: String(offset) }),
          anonymous: true,
        });
        for (const p of body.products) for (const c of p.categories ?? []) counts.set(c.id, (counts.get(c.id) ?? 0) + 1);
        if (body.products.length < PAGE_MAX || offset + PAGE_MAX >= body.count) break;
      }
      return counts;
    });
  }

  async listCategories(): Promise<Category[]> {
    const [cats, counts] = await Promise.all([this.rawCategories(), this.categoryCounts()]);
    const ids = new Set(cats.map((c) => c.id));
    // a parent outside the sales channel's visible tree would break the "parent is listed" invariant
    return cats.map((c) => toCategory(c.parent_category_id && !ids.has(c.parent_category_id) ? { ...c, parent_category_id: null } : c, counts.get(c.id) ?? 0));
  }

  async getCategory(slug: string): Promise<Category | null> {
    return (await this.listCategories()).find((c) => c.slug === slug) ?? null;
  }

  /** Category slug -> its id plus all descendant ids (listing a parent shows its subcategories' products). */
  private async categoryIds(slug: string): Promise<string[] | null> {
    const cats = await this.rawCategories();
    const root = cats.find((c) => c.handle === slug);
    if (!root) return null;
    const out = [root.id];
    for (let i = 0; i < out.length; i++) for (const c of cats) if (c.parent_category_id === out[i] && !out.includes(c.id)) out.push(c.id);
    return out;
  }

  /** Filters the Store API can apply itself: category (with descendants) and full-text `q`. null = no match possible. */
  private async baseFilter(query: ProductQuery): Promise<URLSearchParams | null> {
    const q = new URLSearchParams();
    if (query.category) {
      const ids = await this.categoryIds(query.category);
      if (!ids) return null;
      for (const id of ids) q.append("category_id[]", id);
    }
    if (query.search?.trim()) q.set("q", query.search.trim());
    return q;
  }

  private async currency(): Promise<string> {
    return (await this.region()).currency_code;
  }

  async listProducts(query: ProductQuery): Promise<ProductPage> {
    const pageSize = Math.min(PAGE_MAX, Math.max(1, query.pageSize ?? 12));
    const page = Math.max(1, query.page ?? 1);
    const sort = query.sort ?? "featured";
    const empty: ProductPage = { items: [], total: 0, page, pageSize, pageCount: 1 };
    const base = await this.baseFilter(query);
    if (!base) return empty;
    const hasFilters = Object.values(query.filters ?? {}).some((v) => v.length > 0);

    if (!hasFilters && sort !== "price-asc" && sort !== "price-desc") {
      const q = await this.priceParams(base);
      q.set("fields", LIST_FIELDS);
      q.set("limit", String(pageSize));
      q.set("offset", String((page - 1) * pageSize));
      const order = ORDER[sort];
      if (order) q.set("order", order);
      const body = await this.request<{ products: MedusaProduct[]; count: number }>("/store/products", { query: q });
      const currency = await this.currency();
      return {
        items: body.products.map((p) => toSummary(p, currency, this.cfg)),
        total: body.count,
        page,
        pageSize,
        pageCount: Math.max(1, Math.ceil(body.count / pageSize)),
      };
    }

    // Local path: Store API cannot filter by option values / stock or order by calculated price.
    let list = this.applyFilters(await this.scan(base, ORDER[sort]), query.filters ?? {});
    if (sort === "price-asc") list = [...list].sort((a, b) => a.price - b.price || a.raw.id.localeCompare(b.raw.id));
    if (sort === "price-desc") list = [...list].sort((a, b) => b.price - a.price || a.raw.id.localeCompare(b.raw.id));
    const start = (page - 1) * pageSize;
    return {
      items: list.slice(start, start + pageSize).map((s) => s.summary),
      total: list.length,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(list.length / pageSize)),
    };
  }

  /** All products matching the server-side filter (up to maxScan), with what local filters and facets need. */
  private async scan(base: URLSearchParams, order: string | null = null): Promise<Scanned[]> {
    const currency = await this.currency();
    const out: Scanned[] = [];
    for (let offset = 0; offset < this.maxScan; offset += PAGE_MAX) {
      const q = await this.priceParams(new URLSearchParams(base));
      q.set("fields", LIST_FIELDS);
      q.set("limit", String(PAGE_MAX));
      q.set("offset", String(offset));
      if (order) q.set("order", order);
      const body = await this.request<{ products: MedusaProduct[]; count: number }>("/store/products", { query: q });
      for (const p of body.products) out.push(this.scanned(p, currency));
      if (body.products.length < PAGE_MAX || offset + PAGE_MAX >= body.count) break;
    }
    return out;
  }

  private scanned(p: MedusaProduct, currency: string): Scanned {
    const options = new Map<string, Set<string>>();
    const optionLabels = new Map<string, { label: string; values: Map<string, string> }>();
    const codeById = new Map<string, string>();
    for (const o of p.options ?? []) {
      if (o.title === "Default option") continue;
      const code = optionCode(o);
      codeById.set(o.id, code);
      optionLabels.set(code, { label: o.title, values: new Map((o.values ?? []).map((v) => [optionValueCode(v.value), v.value])) });
    }
    for (const v of p.variants ?? []) {
      for (const ov of v.options ?? []) {
        const code = ov.option_id ? codeById.get(ov.option_id) : undefined;
        if (!code) continue;
        const set = options.get(code) ?? new Set<string>();
        set.add(optionValueCode(ov.value));
        options.set(code, set);
      }
    }
    return {
      raw: p,
      summary: toSummary(p, currency, this.cfg),
      price: listingPrice(p, currency),
      options,
      optionLabels,
      categories: (p.categories ?? []).map((c) => c.handle),
    };
  }

  private matches(s: Scanned, code: string, values: string[]): boolean {
    if (code === this.availabilityCode) return (s.raw.variants ?? []).some(variantInStock);
    if (code === CATEGORY_FACET) return s.categories.some((c) => values.includes(c));
    if (code === PRICE_FACET) {
      return values.some((v) => {
        const [from, to] = v.split("-").map(Number);
        return from !== undefined && to !== undefined && s.price >= from && s.price < to;
      });
    }
    const attr = attributesOf(s.raw).find((a) => a.code === code);
    if (attr) return values.includes(attr.value);
    const have = s.options.get(code);
    return !!have && values.some((v) => have.has(v));
  }

  private applyFilters(list: Scanned[], filters: Record<string, string[]>, ignore?: string): Scanned[] {
    let out = list;
    for (const [code, values] of Object.entries(filters).sort(([a], [b]) => a.localeCompare(b))) {
      if (code === ignore || values.length === 0) continue;
      out = out.filter((s) => this.matches(s, code, values));
    }
    return out;
  }

  async getProductsByIds(ids: string[]): Promise<ProductSummary[]> {
    const unique = [...new Set(ids.filter((id) => id.trim() !== ""))];
    if (unique.length === 0) return [];
    const currency = await this.currency();
    const found = new Map<string, ProductSummary>();
    for (let i = 0; i < unique.length; i += PAGE_MAX) {
      const chunk = unique.slice(i, i + PAGE_MAX);
      const q = await this.priceParams();
      for (const id of chunk) q.append("id[]", id);
      q.set("fields", LIST_FIELDS);
      q.set("limit", String(chunk.length));
      const body = await this.request<{ products: MedusaProduct[] }>("/store/products", { query: q });
      for (const p of body.products) found.set(p.id, toSummary(p, currency, this.cfg));
    }
    return ids.map((id) => found.get(id)).filter((s): s is ProductSummary => !!s);
  }

  async getProduct(slug: string): Promise<Product | null> {
    if (!slug) return null;
    const q = await this.priceParams(new URLSearchParams({ handle: slug }));
    q.set("fields", PRODUCT_FIELDS);
    q.set("limit", "1");
    const { products } = await this.request<{ products: MedusaProduct[] }>("/store/products", { query: q });
    const p = products.find((x) => x.handle === slug);
    if (!p) return null;
    return toProduct(p, await this.relatedIds(p), await this.currency(), this.cfg);
  }

  /** Medusa has no related products: other products of the first category (max 8). */
  private async relatedIds(p: MedusaProduct): Promise<string[]> {
    const cat = p.categories?.[0];
    if (!cat) return [];
    try {
      const q = new URLSearchParams({ fields: "id", limit: "9" });
      q.append("category_id[]", cat.id);
      const { products } = await this.request<{ products: { id: string }[] }>("/store/products", { query: q });
      return products.map((x) => x.id).filter((id) => id !== p.id).slice(0, 8);
    } catch {
      return [];
    }
  }

  /**
   * No facet endpoint in the Store API: facets are computed from a scan of the products matching
   * category + search (up to maxScan). Each facet counts with every other selected filter applied.
   */
  async getFacets(query: ProductQuery): Promise<Facet[]> {
    const base = await this.baseFilter(query);
    if (!base) return [];
    const all = await this.scan(base);
    const filters = query.filters ?? {};
    const facets: Facet[] = [];

    const optionDefs = new Map<string, { label: string; values: Map<string, string> }>();
    for (const s of all) {
      for (const [code, def] of s.optionLabels) {
        const d = optionDefs.get(code) ?? { label: def.label, values: new Map<string, string>() };
        for (const [v, l] of def.values) if (!d.values.has(v)) d.values.set(v, l);
        optionDefs.set(code, d);
      }
    }
    for (const [code, def] of optionDefs) {
      const scoped = this.applyFilters(all, filters, code);
      const swatch = (this.cfg.optionDisplay[code] ?? "button") === "swatch";
      const values: FacetValue[] = [...def.values]
        .map(([value, label]) => {
          const v: FacetValue = { value, label, count: scoped.filter((s) => s.options.get(code)?.has(value)).length };
          if (swatch) {
            const sw = all.map((s) => meta(s.raw.metadata, "ecomm_swatches") as Record<string, Record<string, string>> | undefined).find((m) => m?.[code]?.[value])?.[code]?.[value];
            if (sw) v.swatch = sw;
          }
          return v;
        })
        .filter((v) => v.count > 0);
      if (values.length > 0) facets.push({ code, label: def.label, type: swatch ? "swatch" : "list", values });
    }

    if (!query.category) {
      const cats = await this.rawCategories();
      const scoped = this.applyFilters(all, filters, CATEGORY_FACET);
      const values = cats
        .map((c) => ({ value: c.handle, label: c.name, count: scoped.filter((s) => s.categories.includes(c.handle)).length }))
        .filter((v) => v.count > 0);
      if (values.length > 1) facets.push({ code: CATEGORY_FACET, label: this.pl ? "Kategoria" : "Category", type: "list", values });
    }

    const priced = this.applyFilters(all, filters, PRICE_FACET);
    const buckets = priceBuckets(priced.map((s) => s.price));
    if (buckets.length > 1) {
      const currency = (await this.currency()).toUpperCase();
      const fmt = (amount: number) => formatMoney({ amount, currency }, this.cfg.locale);
      facets.push({
        code: PRICE_FACET,
        label: this.pl ? "Cena" : "Price",
        type: "price-range",
        values: buckets
          .map(([from, to]) => ({ value: `${from}-${to}`, label: `${fmt(from)} – ${fmt(to)}`, count: priced.filter((s) => s.price >= from && s.price < to).length }))
          .filter((v) => v.count > 0),
      });
    }

    const inStock = this.applyFilters(all, filters, this.availabilityCode).filter((s) => (s.raw.variants ?? []).some(variantInStock)).length;
    facets.push({
      code: this.availabilityCode,
      label: this.pl ? "Dostępność" : "Availability",
      type: "list",
      values: [{ value: "w-magazynie", label: this.pl ? "Dostępne od ręki" : "In stock", count: inStock }],
    });
    return facets;
  }

  // ---------------------------------------------------------------------------
  // cart (Cart.id = Medusa cart id)
  // ---------------------------------------------------------------------------

  /** Cart or null when unknown (404) or already completed (an order exists). */
  private async rawCart(cartId: string | undefined): Promise<MedusaCart | null> {
    if (!cartId) return null;
    try {
      const { cart } = await this.request<{ cart: MedusaCart }>(`/store/carts/${encodeURIComponent(cartId)}`);
      return cart.completed_at ? null : cart;
    } catch (e) {
      if (e instanceof MedusaApiError && (e.status === 404 || e.status === 400)) return null;
      throw e;
    }
  }

  private async cartOut(c: MedusaCart): Promise<Cart> {
    return toCart(c, this.cfg, await this.freeShippingThreshold(c.id));
  }

  /** New cart in the shop's region with the market country as shipping country (shipping options and taxes need it). */
  private async createCart(items?: { variant_id: string; quantity: number }[]): Promise<MedusaCart> {
    const region = await this.region();
    const body: Record<string, unknown> = { region_id: region.id, shipping_address: { country_code: this.countryCode } };
    if (items) body["items"] = items;
    const { cart } = await this.request<{ cart: MedusaCart }>("/store/carts", { method: "POST", body });
    return cart;
  }

  async getCart(cartId?: string): Promise<Cart> {
    if (!cartId) return this.cartOut(await this.createCart());
    const c = await this.rawCart(cartId);
    // Unknown/completed id (stale cookie): an empty cart, nothing persisted until the first add.
    if (!c) return emptyCart(await this.currency(), await this.freeShippingThreshold());
    return this.cartOut(c);
  }

  async addToCart(cartId: string | undefined, variantId: string, quantity: number): Promise<Cart> {
    const item = { variant_id: variantId, quantity };
    if (cartId) {
      try {
        const { cart } = await this.request<{ cart: MedusaCart }>(`/store/carts/${encodeURIComponent(cartId)}/line-items`, { method: "POST", body: item });
        return this.cartOut(cart);
      } catch (e) {
        // stale (404) or completed cart: start a fresh one; any other error (stock, unknown variant) is real
        if (!(e instanceof MedusaApiError) || (e.status !== 404 && (await this.rawCart(cartId)) !== null)) throw e;
      }
    }
    return this.cartOut(await this.createCart([item]));
  }

  async updateLine(cartId: string, lineId: string, quantity: number): Promise<Cart> {
    const { cart } = await this.request<{ cart: MedusaCart }>(`/store/carts/${encodeURIComponent(cartId)}/line-items/${encodeURIComponent(lineId)}`, {
      method: "POST",
      body: { quantity: Math.max(1, quantity) },
    });
    return this.cartOut(cart);
  }

  async removeLine(cartId: string, lineId: string): Promise<Cart> {
    const { parent } = await this.request<{ id: string; deleted: boolean; parent: MedusaCart }>(
      `/store/carts/${encodeURIComponent(cartId)}/line-items/${encodeURIComponent(lineId)}`,
      { method: "DELETE" },
    );
    return this.cartOut(parent);
  }

  /**
   * Medusa promotion codes are case-sensitive and an unknown code is 400 `invalid_data` ("The promotion code X is
   * invalid", verified on 2.23.2). Customers type codes in any case: try as typed, then upper-cased (codes are
   * conventionally upper case). Still invalid -> cart unchanged, code not listed (same as mock/Woo).
   */
  async applyCoupon(cartId: string, code: string): Promise<Cart> {
    const typed = code.trim();
    for (const candidate of [...new Set([typed, typed.toUpperCase()])]) {
      try {
        const { cart } = await this.request<{ cart: MedusaCart }>(`/store/carts/${encodeURIComponent(cartId)}/promotions`, {
          method: "POST",
          body: { promo_codes: [candidate] },
        });
        return this.cartOut(cart);
      } catch (e) {
        if (!(e instanceof MedusaApiError && e.status >= 400 && e.status < 500)) throw e;
      }
    }
    return this.getCart(cartId);
  }

  private async shippingOptions(cart: MedusaCart): Promise<{ option: MedusaShippingOption; method: ShippingMethod }[]> {
    const { shipping_options } = await this.request<{ shipping_options: MedusaShippingOption[] }>("/store/shipping-options", {
      query: new URLSearchParams({ cart_id: cart.id, fields: "+metadata" }),
    });
    const out: { option: MedusaShippingOption; method: ShippingMethod }[] = [];
    for (const option of shipping_options) {
      if (out.some((x) => x.option.id === option.id)) continue;
      let calculated: number | string | null | undefined;
      if (option.price_type === "calculated") {
        try {
          const { shipping_option } = await this.request<{ shipping_option: MedusaShippingOption }>(`/store/shipping-options/${encodeURIComponent(option.id)}/calculate`, {
            method: "POST",
            body: { cart_id: cart.id },
          });
          calculated = shipping_option.amount ?? shipping_option.calculated_price?.calculated_amount;
        } catch {
          continue; // provider cannot price this cart (e.g. no address yet): not offered
        }
      }
      out.push({ option, method: toShippingMethod(option, cart.currency_code, this.cfg, calculated) });
    }
    return out;
  }

  async getShippingMethods(cartId: string): Promise<ShippingMethod[]> {
    const cart = await this.rawCart(cartId);
    if (!cart) return [];
    return (await this.shippingOptions(cart)).map((x) => x.method);
  }

  async setShipping(cartId: string, methodId: string, pickupPointId?: string): Promise<Cart> {
    const body: Record<string, unknown> = { option_id: methodId };
    // `data` goes to the fulfillment provider (validateFulfillmentData) and is stored on the shipping method.
    if (pickupPointId) body["data"] = { pickup_point_id: pickupPointId };
    const { cart } = await this.request<{ cart: MedusaCart }>(`/store/carts/${encodeURIComponent(cartId)}/shipping-methods`, { method: "POST", body });
    return this.cartOut(cart);
  }

  /** GET /store/ecomm/pickup-points (backend extension, README). 400/404 (no module, plain option) -> []. */
  async searchPickupPoints(query: PickupPointQuery): Promise<PickupPoint[]> {
    const text = query.text.trim();
    if (!text) return [];
    try {
      const body = await this.request<{ pickup_points?: MedusaPickupPoint[] } | MedusaPickupPoint[]>("/store/ecomm/pickup-points", {
        query: new URLSearchParams({ shipping_option_id: query.methodId, q: text }),
        anonymous: true,
      });
      const list = Array.isArray(body) ? body : (body?.pickup_points ?? []);
      return list.slice(0, 25).map(toPickupPoint);
    } catch (e) {
      if (e instanceof MedusaApiError && (e.status === 404 || e.status === 400)) return [];
      throw e;
    }
  }

  async getPaymentMethods(cartId: string): Promise<PaymentMethod[]> {
    const cart = await this.rawCart(cartId);
    const regionId = cart?.region_id ?? (await this.region()).id;
    const { payment_providers } = await this.request<{ payment_providers: MedusaPaymentProvider[] }>("/store/payment-providers", {
      query: new URLSearchParams({ region_id: regionId }),
    });
    return payment_providers.filter((p) => p.is_enabled !== false).map((p) => toPaymentMethod(p.id, this.cfg));
  }

  async startCheckout(cartId: string, input: CheckoutInput): Promise<CheckoutStart> {
    if (!input.consents.terms) throw new Error("Terms not accepted");
    const current = await this.rawCart(cartId);
    if (!current) throw new MedusaApiError(404, "not_found", `Cart ${cartId} not found or already completed`);
    if ((current.items ?? []).length === 0) throw new MedusaApiError(400, "invalid_data", "Cart is empty");

    const address = {
      first_name: input.firstName,
      last_name: input.lastName,
      company: input.invoice?.companyName ?? "",
      address_1: input.address.street,
      city: input.address.city,
      postal_code: input.address.postcode,
      country_code: input.address.country.toLowerCase(),
      phone: input.phone,
    };
    const metadata: Record<string, unknown> = { ...(current.metadata ?? {}), ecomm_consents: input.consents };
    if (input.invoice) metadata["ecomm_invoice"] = { nip: input.invoice.nip, company_name: input.invoice.companyName };
    if (input.pickupPointId) metadata["ecomm_pickup_point_id"] = input.pickupPointId;
    // Address first: shipping options and taxes depend on it.
    const { cart: addressed } = await this.request<{ cart: MedusaCart }>(`/store/carts/${encodeURIComponent(cartId)}`, {
      method: "POST",
      body: { email: input.email, shipping_address: address, billing_address: address, metadata },
    });

    const options = await this.shippingOptions(addressed);
    const chosen = options.find((o) => o.method.id === input.shippingMethodId);
    if (!chosen) throw new MedusaApiError(400, "invalid_data", `Shipping option ${input.shippingMethodId} is not available for this cart`);
    if (chosen.method.requiresPickupPoint && !input.pickupPointId) {
      throw new MedusaApiError(400, "pickup_point_required", `Shipping option ${chosen.method.label} needs a pickup point`);
    }
    await this.setShipping(cartId, chosen.method.id, input.pickupPointId);

    const session = await this.paymentSession(cartId, input.paymentMethodId);
    const url = redirectUrlOf(session?.data);
    // Redirect providers: the order is created when the provider's webhook authorises the payment
    // (Medusa processPaymentWorkflow completes the cart) - nothing to complete here.
    if (url) return { kind: "redirect", url };

    const done = await this.request<MedusaCompleteCartResponse>(`/store/carts/${encodeURIComponent(cartId)}/complete`, { method: "POST" });
    if (done.type === "order") return { kind: "next-step", step: "confirmation", orderId: done.order.id };
    throw new MedusaApiError(402, done.error.type ?? "payment_error", done.error.message);
  }

  /** Payment collection of the cart (created on first use) + a session for the chosen provider. */
  private async paymentSession(cartId: string, providerId: string) {
    const cart = await this.rawCart(cartId);
    let collectionId = cart?.payment_collection?.id;
    if (!collectionId) {
      const { payment_collection } = await this.request<{ payment_collection: MedusaPaymentCollection }>("/store/payment-collections", {
        method: "POST",
        body: { cart_id: cartId },
      });
      collectionId = payment_collection.id;
    }
    const body: Record<string, unknown> = { provider_id: providerId };
    if (this.paymentReturnUrl) body["data"] = { return_url: this.paymentReturnUrl, cart_id: cartId };
    const { payment_collection } = await this.request<{ payment_collection: MedusaPaymentCollection }>(
      `/store/payment-collections/${encodeURIComponent(collectionId)}/payment-sessions`,
      { method: "POST", body },
    );
    return (payment_collection.payment_sessions ?? []).find((s) => s.provider_id === providerId);
  }

  // ---------------------------------------------------------------------------
  // customer (JWT from /auth/customer/emailpass; storage is the storefront session's job)
  // ---------------------------------------------------------------------------

  private async me(token: string): Promise<Customer | null> {
    try {
      const { customer } = await this.request<{ customer: MedusaCustomer }>("/store/customers/me", { token });
      return { id: customer.id, email: customer.email, firstName: customer.first_name ?? "", lastName: customer.last_name ?? "" };
    } catch {
      return null;
    }
  }

  /** Logs in and returns the customer and the JWT (for SSR sessions); null on wrong credentials. */
  async loginWithToken(email: string, password: string): Promise<{ customer: Customer; token: string } | null> {
    let token: string | undefined;
    try {
      ({ token } = await this.request<{ token?: string }>("/auth/customer/emailpass", { method: "POST", body: { email, password }, token: null }));
    } catch (e) {
      if (e instanceof MedusaApiError && (e.status === 401 || e.status === 400)) return null;
      throw e;
    }
    if (!token) return null;
    const customer = await this.me(token);
    return customer ? { customer, token } : null;
  }

  async login(email: string, password: string): Promise<Customer | null> {
    const res = await this.loginWithToken(email, password);
    if (res) await this.onAuthToken?.(res.token);
    return res?.customer ?? null;
  }

  async register(input: { email: string; password: string; firstName: string; lastName: string }): Promise<Customer> {
    // 1) auth identity -> registration token, 2) customer actor with that token, 3) login for a session token
    const { token: regToken } = await this.request<{ token: string }>("/auth/customer/emailpass/register", {
      method: "POST",
      body: { email: input.email, password: input.password },
      token: null,
    });
    const { customer } = await this.request<{ customer: MedusaCustomer }>("/store/customers", {
      method: "POST",
      body: { email: input.email, first_name: input.firstName, last_name: input.lastName },
      token: regToken,
    });
    const session = await this.loginWithToken(input.email, input.password);
    if (session) await this.onAuthToken?.(session.token);
    return { id: customer.id, email: customer.email, firstName: customer.first_name ?? "", lastName: customer.last_name ?? "" };
  }

  async getCustomer(): Promise<Customer | null> {
    const token = await this.currentToken();
    return token ? this.me(token) : null;
  }

  async listOrders(): Promise<OrderSummary[]> {
    const token = await this.currentToken();
    if (!token) return [];
    try {
      const { orders } = await this.request<{ orders: MedusaOrder[] }>("/store/orders", {
        query: new URLSearchParams({ fields: "id,display_id,status,total,currency_code,created_at", order: "-created_at", limit: "50" }),
        token,
      });
      return orders.map(toOrderSummary);
    } catch {
      return [];
    }
  }

  // ---------------------------------------------------------------------------
  // content - Medusa has no CMS (README "Luki")
  // ---------------------------------------------------------------------------

  async getPage(_slug: string): Promise<ContentPage | null> {
    return null;
  }

  async listPosts(_limit = 3): Promise<Post[]> {
    return [];
  }
}

/** Redirect URL a payment provider puts into the session data (README "Kontrakt rozszerzeń"). */
export function redirectUrlOf(data: Record<string, unknown> | null | undefined): string | undefined {
  for (const key of ["redirect_url", "redirectUrl", "url"]) {
    const v = data?.[key];
    if (typeof v === "string" && /^https?:\/\//.test(v)) return v;
  }
  return undefined;
}

const NICE_STEPS = [1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000, 200_000, 500_000, 1_000_000, 2_000_000, 5_000_000];

/** Up to 5 half-open price ranges [from, to) in minor units with round boundaries; [] when prices do not differ. */
export function priceBuckets(prices: number[]): [number, number][] {
  if (prices.length === 0) return [];
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) return [];
  const step = NICE_STEPS.find((s) => Math.floor(max / s) - Math.floor(min / s) + 1 <= 5) ?? NICE_STEPS[NICE_STEPS.length - 1]!;
  const out: [number, number][] = [];
  for (let from = Math.floor(min / step) * step; from <= max; from += step) out.push([from, from + step]);
  return out;
}
