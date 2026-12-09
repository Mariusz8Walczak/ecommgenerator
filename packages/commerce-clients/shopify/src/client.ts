/**
 * CommerceClient for Shopify via the Storefront API (GraphQL) - PRD-009 FR-009-01, PRD-011.
 *
 * - Endpoint: POST https://{storeDomain}/api/{apiVersion}/graphql.json; every operation carries
 *   `@inContext(country, language)` so prices/availability are those of the shop's market.
 * - Auth: private token (server) -> `Shopify-Storefront-Private-Token` (+ `Shopify-Storefront-Buyer-IP`);
 *   public token -> `X-Shopify-Storefront-Access-Token`.
 * - Catalogue: collections = categories; cursor pagination mapped onto page numbers by walking cursors (README).
 * - Cart: Cart API; Cart.id = Shopify cart GID. Checkout is HOSTED: startCheckout() -> redirect to `cart.checkoutUrl`
 *   (shipping, payment, InPost, invoices happen in Shopify checkout and its apps).
 * - Accounts: new Customer Account API is a separate OAuth API - not in v1 (customerAccounts: false).
 * Amounts: decimal strings -> integer grosze (mapping.ts decimalToMinor, no float math).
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
  SortKey,
} from "@ecomm/storefront-kit";
import { DEFAULT_COMPATIBILITY_CONFIG, type CompatibilityConfig, type RecommendationQuery, type Recommendations } from "@ecomm/storefront-kit";
import { RECOMMENDATIONS_TTL_MS, ShopifyRecommender } from "./recommendations.js";
import {
  DEFAULT_MAPPING,
  emptyCart,
  toCart,
  toCategory,
  toContentPage,
  toFacets,
  toPost,
  toProduct,
  toProductFilters,
  toSummary,
  type MappingConfig,
  type ResolvedFacet,
} from "./mapping.js";
import {
  M_CART_BUYER_IDENTITY_UPDATE,
  M_CART_CREATE,
  M_CART_DISCOUNT_CODES_UPDATE,
  M_CART_LINES_ADD,
  M_CART_LINES_REMOVE,
  M_CART_LINES_UPDATE,
  PAGE_MAX,
  Q_ARTICLES,
  Q_CART,
  Q_CATALOG_PRODUCTS,
  Q_COLLECTION,
  Q_COLLECTIONS,
  Q_COLLECTION_PRODUCTS,
  Q_PAGE,
  Q_PRODUCT,
  Q_PRODUCTS_BY_IDS,
  Q_SEARCH_PRODUCTS,
  SHOPIFY_API_VERSION,
} from "./queries.js";
import type {
  GraphQLResponse,
  SfArticle,
  SfCart,
  SfCartPayload,
  SfCollection,
  SfFilter,
  SfPage,
  SfProduct,
  SfProductCard,
  SfProductConnection,
} from "./storefront-api-types.js";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ShopifyCommerceClientOptions {
  /** "xxx.myshopify.com" (protocol and trailing slash are tolerated). */
  storeDomain: string;
  storefrontAccessToken: string;
  /** "private" (default, server-side): Shopify-Storefront-Private-Token; "public": X-Shopify-Storefront-Access-Token. */
  tokenType?: "public" | "private";
  /** Storefront API version. Default SHOPIFY_API_VERSION. */
  apiVersion?: string;
  /** Market country (ISO 3166-1 alpha-2) for @inContext and new carts. Default "PL". */
  country?: string;
  /** BCP 47 locale: language for @inContext and built-in labels. Default "pl-PL". */
  locale?: string;
  /** Injectable fetch (tests, SSR caching). Default: globalThis.fetch. */
  fetch?: FetchLike;
  /** IP of the shopper of the current request; sent as Shopify-Storefront-Buyer-IP with a private token. */
  buyerIp?: () => string | undefined;
  /** Currency of an empty cart that does not exist yet. Default: the market country's currency (PL -> PLN, US -> USD, euro area -> EUR). */
  currency?: string;
  /**
   * Whether catalogue prices include tax. Default: false for US/CA (net prices, tax added in Shopify checkout),
   * true elsewhere (EU gross prices). Exposed as `capabilities.pricesIncludeTax` so the UI can say
   * "Tax calculated at checkout".
   */
  pricesIncludeTax?: boolean;
  /** Override capability flags (e.g. `{ reviews: true }` when a reviews app fills reviews.rating). */
  capabilities?: Partial<Capabilities>;
  /** Max products a listing counts through (cursor walk). Default 1000. */
  maxScan?: number;
  /** Lifetime of the collections / cursor / facet cache. Default 60 s; 0 disables. */
  cacheTtlMs?: number;
  /** Clock for the cache (tests). */
  now?: () => number;
  /** Code of the availability facet. Default "dostepnosc" (same as mock/Woo/Medusa). */
  availabilityFacetCode?: string;
  /** Lifetime of the recommendations SSR cache (NFR-013-02). Default 10 min; 0 disables. */
  recommendationsTtlMs?: number;
  /** Compatibility rules (shop's config/compatibility.json, FR-013-07). Default DEFAULT_COMPATIBILITY_CONFIG. */
  compatibility?: CompatibilityConfig;
}

export class ShopifyApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ShopifyApiError";
  }
}

type Source = { kind: "catalog" } | { kind: "collection"; handle: string } | { kind: "search"; query: string };
type ProductFilter = Record<string, unknown>;

interface ConnectionArgs {
  first: number;
  after: string | null;
  sort: SortKey;
  filters: ProductFilter[];
  full: boolean;
  withFilters: boolean;
}

interface CacheEntry<T> {
  at: number;
  value: Promise<T>;
}

const CART_GID = /^gid:\/\/shopify\/Cart\/[A-Za-z0-9_-]+(\?key=[A-Za-z0-9_-]+)?$/;
const PRODUCT_GID = /^gid:\/\/shopify\/Product\/\d+$/;
const E164 = /^\+[1-9]\d{6,14}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CATALOG_SORT: Record<SortKey, [string, boolean]> = {
  featured: ["BEST_SELLING", false],
  "price-asc": ["PRICE", false],
  "price-desc": ["PRICE", true],
  newest: ["CREATED_AT", true],
  name: ["TITLE", false],
};
const COLLECTION_SORT: Record<SortKey, [string, boolean]> = {
  featured: ["COLLECTION_DEFAULT", false],
  "price-asc": ["PRICE", false],
  "price-desc": ["PRICE", true],
  newest: ["CREATED", true],
  name: ["TITLE", false],
};
/** search() sorts only by RELEVANCE or PRICE. */
const SEARCH_SORT: Record<SortKey, [string, boolean]> = {
  featured: ["RELEVANCE", false],
  "price-asc": ["PRICE", false],
  "price-desc": ["PRICE", true],
  newest: ["RELEVANCE", false],
  name: ["RELEVANCE", false],
};

export const DEFAULT_CAPABILITIES: Capabilities = {
  wishlist: false,
  compare: false,
  reviews: false,
  coupons: true,
  customerAccounts: false,
  b2bPrices: false,
  checkout: "hosted",
  recommendations: true,
};

export class ShopifyCommerceClient implements CommerceClient {
  readonly platform = "shopify";
  readonly capabilities: Capabilities;
  /** Storefront API endpoint this client posts to. */
  readonly endpoint: string;

  private readonly token: string;
  private readonly tokenType: "public" | "private";
  private readonly fetchImpl: FetchLike;
  private readonly buyerIp: (() => string | undefined) | undefined;
  private readonly country: string;
  private readonly language: string;
  private readonly currency: string;
  private readonly cfg: MappingConfig;
  private readonly maxScan: number;
  private readonly ttl: number;
  private readonly now: () => number;
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly options: ShopifyCommerceClientOptions;
  private readonly recommender: ShopifyRecommender;

  constructor(options: ShopifyCommerceClientOptions) {
    this.options = options;
    const domain = (options.storeDomain ?? "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
    if (!domain) throw new Error("ShopifyCommerceClient: storeDomain is required (xxx.myshopify.com)");
    if (!options.storefrontAccessToken) throw new Error("ShopifyCommerceClient: storefrontAccessToken is required");
    this.endpoint = `https://${domain}/api/${options.apiVersion ?? SHOPIFY_API_VERSION}/graphql.json`;
    this.token = options.storefrontAccessToken;
    this.tokenType = options.tokenType ?? "private";
    this.fetchImpl = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
    this.buyerIp = options.buyerIp;
    this.country = (options.country ?? "PL").toUpperCase();
    const locale = options.locale ?? "pl-PL";
    this.language = languageCode(options.locale ? locale : this.country);
    this.currency = (options.currency ?? currencyOf(this.country)).toUpperCase();
    this.cfg = { ...DEFAULT_MAPPING, locale, availabilityFacetCode: options.availabilityFacetCode ?? DEFAULT_MAPPING.availabilityFacetCode };
    this.maxScan = Math.max(1, options.maxScan ?? 1000);
    this.ttl = options.cacheTtlMs ?? 60_000;
    this.now = options.now ?? Date.now;
    this.recommender = new ShopifyRecommender({
      request: (q, v) => this.request(q, v),
      market: this.country,
      ttlMs: options.recommendationsTtlMs ?? RECOMMENDATIONS_TTL_MS,
      now: this.now,
      compatibility: options.compatibility ?? DEFAULT_COMPATIBILITY_CONFIG,
      rawCart: (id) => this.rawCart(id),
    });
    this.capabilities = {
      ...DEFAULT_CAPABILITIES,
      pricesIncludeTax: options.pricesIncludeTax ?? !NET_PRICE_COUNTRIES.has(this.country),
      ...options.capabilities,
      checkout: "hosted",
    };
  }

  /**
   * The same store in another market (Shopify Markets): prices, currency and availability via
   * `@inContext(country:)`. Use one client per market, e.g. for a US/EU market selector:
   * `const eu = us.forMarket({ country: "DE", locale: "en-DE" })`. Carts are market-bound (buyerIdentity.countryCode).
   */
  forMarket(market: { country: string; locale?: string; currency?: string; pricesIncludeTax?: boolean }): ShopifyCommerceClient {
    const { currency: _c, pricesIncludeTax: _t, ...base } = this.options;
    return new ShopifyCommerceClient({ ...base, ...market });
  }

  // ---------------------------------------------------------------------------
  // transport
  // ---------------------------------------------------------------------------

  private async request<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const operationName = /^(?:query|mutation)\s+(\w+)/.exec(query)?.[1];
    const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
    if (this.tokenType === "private") {
      headers["Shopify-Storefront-Private-Token"] = this.token;
      const ip = this.buyerIp?.();
      if (ip) headers["Shopify-Storefront-Buyer-IP"] = ip;
    } else {
      headers["X-Shopify-Storefront-Access-Token"] = this.token;
    }
    const res = await this.fetchImpl(this.endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ query, operationName, variables: { ...variables, country: this.country, language: this.language } }),
    });
    let body: GraphQLResponse<T> | undefined;
    try {
      body = (await res.json()) as GraphQLResponse<T>;
    } catch {
      body = undefined;
    }
    // `errors` is a list of GraphQL errors, but auth failures (401/403) send a plain string
    const errors = Array.isArray(body?.errors) ? body.errors : typeof body?.errors === "string" ? [{ message: body.errors }] : [];
    const message = errors.map((e) => e.message).join("; ");
    const code = (errors[0] as { extensions?: { code?: string } } | undefined)?.extensions?.code;
    if (!res.ok) throw new ShopifyApiError(res.status, code ?? `HTTP_${res.status}`, `Shopify ${operationName}: ${res.status} ${message || res.statusText}`);
    if (errors.length) throw new ShopifyApiError(res.status, code ?? "GRAPHQL", `Shopify ${operationName}: ${message}`);
    if (!body?.data) throw new ShopifyApiError(res.status, "NO_DATA", `Shopify ${operationName}: empty response`);
    return body.data;
  }

  private cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    if (this.ttl <= 0) return load();
    const hit = this.cache.get(key) as CacheEntry<T> | undefined;
    if (hit && this.now() - hit.at < this.ttl) return hit.value;
    const value = load();
    this.cache.set(key, { at: this.now(), value });
    value.catch(() => this.cache.delete(key));
    return value;
  }

  // ---------------------------------------------------------------------------
  // catalogue
  // ---------------------------------------------------------------------------

  private collections(): Promise<SfCollection[]> {
    return this.cached("collections", async () => (await this.request<{ collections: { nodes: SfCollection[] } }>(Q_COLLECTIONS)).collections.nodes);
  }

  async listCategories(): Promise<Category[]> {
    const cols = await this.collections();
    return Promise.all(cols.map(async (c) => toCategory(c, (await this.walk({ kind: "collection", handle: c.handle }, "featured", [])).length)));
  }

  async getCategory(slug: string): Promise<Category | null> {
    let col = (await this.collections()).find((c) => c.handle === slug);
    if (!col) col = (await this.request<{ collection: SfCollection | null }>(Q_COLLECTION, { handle: slug })).collection ?? undefined;
    if (!col) return null;
    return toCategory(col, (await this.walk({ kind: "collection", handle: col.handle }, "featured", [])).length);
  }

  private source(query: ProductQuery): Source {
    if (query.category) return { kind: "collection", handle: query.category };
    const q = query.search?.trim();
    if (q) return { kind: "search", query: q };
    return { kind: "catalog" };
  }

  /** One page of a product connection; null when the collection does not exist. */
  private async connection(src: Source, a: ConnectionArgs): Promise<SfProductConnection | null> {
    const common = { first: a.first, after: a.after, full: a.full, withFilters: a.withFilters };
    if (src.kind === "collection") {
      const [sortKey, reverse] = COLLECTION_SORT[a.sort];
      const d = await this.request<{ collection: { products: SfProductConnection } | null }>(Q_COLLECTION_PRODUCTS, {
        ...common, handle: src.handle, sortKey, reverse, filters: a.filters,
      });
      return d.collection?.products ?? null;
    }
    if (src.kind === "search") {
      const [sortKey, reverse] = SEARCH_SORT[a.sort];
      const d = await this.request<{ search: SfProductConnection }>(Q_SEARCH_PRODUCTS, {
        ...common, query: src.query, sortKey, reverse, productFilters: a.filters,
      });
      return { ...d.search, filters: d.search.productFilters ?? [] };
    }
    const [sortKey, reverse] = CATALOG_SORT[a.sort];
    // The root products() connection has no `filters` argument: catalogue-wide listings are unfiltered (README).
    const d = await this.request<{ products: SfProductConnection }>(Q_CATALOG_PRODUCTS, { ...common, sortKey, reverse, query: null });
    return d.products;
  }

  /**
   * Cursor of every matching product, in order (up to maxScan). The Storefront API has no offset and no total
   * count on product connections, so page N starts after cursor (N-1)*pageSize - 1 and total = cursors.length.
   */
  private walk(src: Source, sort: SortKey, filters: ProductFilter[]): Promise<string[]> {
    return this.cached(`walk:${JSON.stringify([src, sort, filters])}`, async () => {
      const cursors: string[] = [];
      let after: string | null = null;
      while (cursors.length < this.maxScan) {
        const conn = await this.connection(src, { first: Math.min(PAGE_MAX, this.maxScan - cursors.length), after, sort, filters, full: false, withFilters: false });
        if (!conn) break;
        cursors.push(...conn.edges.map((e) => e.cursor));
        if (!conn.pageInfo.hasNextPage || !conn.pageInfo.endCursor) break;
        after = conn.pageInfo.endCursor;
      }
      return cursors;
    });
  }

  /** Facets of a source with nothing selected (value -> ProductFilter input map). Cached. */
  private baseFacets(src: Source): Promise<ResolvedFacet[]> {
    return this.cached(`facets:${JSON.stringify(src)}`, async () => this.facetsFor(src, []));
  }

  private async facetsFor(src: Source, filters: ProductFilter[]): Promise<ResolvedFacet[]> {
    const conn = await this.connection(src, { first: 1, after: null, sort: "featured", filters, full: false, withFilters: true });
    return toFacets((conn?.filters ?? []) as SfFilter[], this.cfg);
  }

  private async productFilters(src: Source, selected: ProductQuery["filters"]): Promise<ProductFilter[]> {
    if (src.kind === "catalog" || !selected || Object.values(selected).every((v) => v.length === 0)) return [];
    return toProductFilters(selected, await this.baseFacets(src));
  }

  async listProducts(query: ProductQuery): Promise<ProductPage> {
    const pageSize = Math.min(PAGE_MAX, Math.max(1, Math.floor(query.pageSize ?? 12)));
    const page = Math.max(1, Math.floor(query.page ?? 1));
    const sort = query.sort ?? "featured";
    const src = this.source(query);
    const filters = await this.productFilters(src, query.filters);
    const fetchPage = async (after: string | null) =>
      ((await this.connection(src, { first: pageSize, after, sort, filters, full: true, withFilters: false }))?.edges ?? []).map((e) => toSummary(e.node as SfProductCard));
    // page 1 needs no cursor: fetch it while counting
    const [cursors, first] = await Promise.all([this.walk(src, sort, filters), page === 1 ? fetchPage(null) : Promise.resolve(null)]);
    const total = cursors.length;
    const start = (page - 1) * pageSize;
    let items: ProductSummary[] = [];
    if (start < total) items = (first ?? (await fetchPage(cursors[start - 1] ?? null))).slice(0, Math.min(pageSize, total - start));
    return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
  }

  async getProductsByIds(ids: string[]): Promise<ProductSummary[]> {
    const valid = [...new Set(ids.filter((id) => PRODUCT_GID.test(id)))];
    if (valid.length === 0) return [];
    const found = new Map<string, ProductSummary>();
    for (let i = 0; i < valid.length; i += PAGE_MAX) {
      const d = await this.request<{ nodes: (Partial<SfProductCard> | null)[] }>(Q_PRODUCTS_BY_IDS, { ids: valid.slice(i, i + PAGE_MAX) });
      for (const n of d.nodes) if (n?.id && n.handle) found.set(n.id, toSummary(n as SfProductCard));
    }
    return ids.map((id) => found.get(id)).filter((s): s is ProductSummary => s !== undefined);
  }

  async getProduct(slug: string): Promise<Product | null> {
    const d = await this.request<{ product: SfProduct | null }>(Q_PRODUCT, { handle: slug });
    return d.product ? toProduct(d.product, this.cfg) : null;
  }

  async getFacets(query: ProductQuery): Promise<Facet[]> {
    const src = this.source(query);
    if (src.kind === "catalog") return (await this.baseFacets(src)).map((f) => f.facet);
    const filters = await this.productFilters(src, query.filters);
    const resolved = filters.length ? await this.facetsFor(src, filters) : await this.baseFacets(src);
    return resolved.map((f) => f.facet);
  }

  // ---------------------------------------------------------------------------
  // cart (Cart.id = Shopify cart GID "gid://shopify/Cart/...?key=...")
  // ---------------------------------------------------------------------------

  /** Cart or null when the id is not a Shopify cart, unknown, or already checked out. */
  private async rawCart(cartId: string | undefined): Promise<SfCart | null> {
    if (!cartId || !CART_GID.test(cartId)) return null;
    try {
      return (await this.request<{ cart: SfCart | null }>(Q_CART, { id: cartId })).cart;
    } catch (e) {
      if (e instanceof ShopifyApiError && e.status === 200 && e.code !== "THROTTLED") return null;
      throw e;
    }
  }

  private async cartMutation(field: string, mutation: string, variables: Record<string, unknown>): Promise<SfCartPayload> {
    const d = await this.request<Record<string, SfCartPayload>>(mutation, variables);
    return d[field] ?? { cart: null, userErrors: [] };
  }

  private static fail(payload: SfCartPayload, what: string): never {
    throw new ShopifyApiError(200, payload.userErrors[0]?.code ?? "USER_ERROR", `Shopify ${what}: ${payload.userErrors.map((e) => e.message).join("; ") || "no cart returned"}`);
  }

  private async createCart(lines: { merchandiseId: string; quantity: number }[]): Promise<SfCart> {
    const p = await this.cartMutation("cartCreate", M_CART_CREATE, { input: { lines, buyerIdentity: { countryCode: this.country } } });
    if (!p.cart || p.userErrors.length) ShopifyCommerceClient.fail(p, "cartCreate");
    return p.cart;
  }

  async getCart(cartId?: string): Promise<Cart> {
    if (!cartId) return toCart(await this.createCart([]));
    const c = await this.rawCart(cartId);
    // Unknown / converted cart (stale cookie, finished checkout): empty, nothing created until the first add.
    return c ? toCart(c) : emptyCart(this.currency);
  }

  async addToCart(cartId: string | undefined, variantId: string, quantity: number): Promise<Cart> {
    return this.addLinesToCart(cartId, [{ variantId, quantity }]);
  }

  /** One cartLinesAdd (or cartCreate) for several lines - "Frequently bought together" (FR-013-06). */
  async addLinesToCart(cartId: string | undefined, items: { variantId: string; quantity: number }[]): Promise<Cart> {
    const lines = items.map((l) => ({ merchandiseId: l.variantId, quantity: Math.max(1, Math.floor(l.quantity)) }));
    if (cartId && CART_GID.test(cartId)) {
      let p: SfCartPayload | null = null;
      try {
        p = await this.cartMutation("cartLinesAdd", M_CART_LINES_ADD, { cartId, lines });
      } catch (e) {
        if (!(e instanceof ShopifyApiError && e.status === 200 && e.code !== "THROTTLED")) throw e;
      }
      if (p?.cart && p.userErrors.length === 0) return toCart(p.cart);
      // a stale cart id: start a fresh cart; any other error (stock, unknown variant) is real
      const stale = !p || (!p.cart && p.userErrors.some((e) => (e.field ?? []).includes("cartId") || /cart.*(not exist|not found)/i.test(e.message)));
      if (!stale) ShopifyCommerceClient.fail(p!, "cartLinesAdd");
    }
    return toCart(await this.createCart(lines));
  }

  async updateLine(cartId: string, lineId: string, quantity: number): Promise<Cart> {
    if (quantity < 1) return this.removeLine(cartId, lineId);
    if (!CART_GID.test(cartId)) return emptyCart(this.currency);
    const p = await this.cartMutation("cartLinesUpdate", M_CART_LINES_UPDATE, { cartId, lines: [{ id: lineId, quantity: Math.floor(quantity) }] });
    if (p.userErrors.length) ShopifyCommerceClient.fail(p, "cartLinesUpdate");
    return p.cart ? toCart(p.cart) : emptyCart(this.currency);
  }

  async removeLine(cartId: string, lineId: string): Promise<Cart> {
    if (!CART_GID.test(cartId)) return emptyCart(this.currency);
    const p = await this.cartMutation("cartLinesRemove", M_CART_LINES_REMOVE, { cartId, lineIds: [lineId] });
    if (p.userErrors.length) ShopifyCommerceClient.fail(p, "cartLinesRemove");
    return p.cart ? toCart(p.cart) : emptyCart(this.currency);
  }

  /**
   * cartDiscountCodesUpdate REPLACES the code list: we send the codes that already apply + the new one.
   * Unknown codes come back with `applicable: false` and are not listed in `couponCodes`.
   */
  async applyCoupon(cartId: string, code: string): Promise<Cart> {
    const current = await this.rawCart(cartId);
    if (!current) return emptyCart(this.currency);
    const wanted = code.trim();
    if (!wanted) return toCart(current);
    const codes = current.discountCodes.filter((d) => d.applicable).map((d) => d.code);
    if (!codes.some((c) => c.toLowerCase() === wanted.toLowerCase())) codes.push(wanted);
    const p = await this.cartMutation("cartDiscountCodesUpdate", M_CART_DISCOUNT_CODES_UPDATE, { cartId, discountCodes: codes });
    return toCart(p.cart && p.userErrors.length === 0 ? p.cart : current);
  }

  // ---------------------------------------------------------------------------
  // checkout (hosted)
  // ---------------------------------------------------------------------------

  /** Shipping rates are chosen in Shopify checkout. */
  async getShippingMethods(_cartId: string): Promise<ShippingMethod[]> {
    return [];
  }

  /** No-op: shipping is chosen in Shopify checkout. Returns the cart unchanged. */
  async setShipping(cartId: string, _methodId: string, _pickupPointId?: string): Promise<Cart> {
    return this.getCart(cartId);
  }

  /** InPost etc. on Shopify are checkout apps - there is nothing to search on our side. */
  async searchPickupPoints(_query: PickupPointQuery): Promise<PickupPoint[]> {
    return [];
  }

  /** Payment methods are configured and shown in Shopify checkout. */
  async getPaymentMethods(_cartId: string): Promise<PaymentMethod[]> {
    return [];
  }

  /**
   * Prefills the buyer (email, country, phone when E.164) with cartBuyerIdentityUpdate - best effort, a rejected
   * value never blocks the redirect - and returns `{ kind: "redirect", url: cart.checkoutUrl }`.
   * Accepts a partial input: hosted checkout collects everything itself.
   */
  async startCheckout(cartId: string, input: Partial<CheckoutInput> = {}): Promise<CheckoutStart> {
    const cart = await this.rawCart(cartId);
    if (!cart || cart.lines.nodes.length === 0) throw new Error(this.cfg.locale.toLowerCase().startsWith("pl") ? "Koszyk jest pusty." : "The cart is empty.");
    const identity: Record<string, string> = { countryCode: (input.address?.country || this.country).toUpperCase() };
    if (input.email && EMAIL.test(input.email)) identity["email"] = input.email.trim();
    if (input.phone && E164.test(input.phone.replace(/[\s-]/g, ""))) identity["phone"] = input.phone.replace(/[\s-]/g, "");
    let url = cart.checkoutUrl;
    const changed = identity["countryCode"] !== cart.buyerIdentity.countryCode || (identity["email"] !== undefined && identity["email"] !== cart.buyerIdentity.email) || identity["phone"] !== undefined;
    if (changed) {
      try {
        const p = await this.cartMutation("cartBuyerIdentityUpdate", M_CART_BUYER_IDENTITY_UPDATE, { cartId, buyerIdentity: identity });
        if (p.cart?.checkoutUrl) url = p.cart.checkoutUrl;
      } catch (e) {
        if (!(e instanceof ShopifyApiError) || e.code === "THROTTLED") throw e;
      }
    }
    return { kind: "redirect", url };
  }

  // ---------------------------------------------------------------------------
  // recommendations (PRD-013) - see recommendations.ts and README "Rekomendacje"
  // ---------------------------------------------------------------------------

  async getRecommendations(query: RecommendationQuery): Promise<Recommendations> {
    return this.recommender.get(query);
  }

  // ---------------------------------------------------------------------------
  // customer (Customer Account API is out of scope for v1 - README "Luki")
  // ---------------------------------------------------------------------------

  async login(_email: string, _password: string): Promise<Customer | null> {
    return null;
  }

  async register(_input: { email: string; password: string; firstName: string; lastName: string }): Promise<Customer> {
    throw new Error("ShopifyCommerceClient: customer accounts are handled by Shopify (Customer Account API) - not supported by this storefront yet.");
  }

  async getCustomer(): Promise<Customer | null> {
    return null;
  }

  async listOrders(): Promise<OrderSummary[]> {
    return [];
  }

  // ---------------------------------------------------------------------------
  // content (Online Store pages and blog articles)
  // ---------------------------------------------------------------------------

  async getPage(slug: string): Promise<ContentPage | null> {
    try {
      const d = await this.request<{ page: SfPage | null }>(Q_PAGE, { handle: slug });
      return d.page ? toContentPage(d.page) : null;
    } catch (e) {
      if (e instanceof ShopifyApiError && e.status === 200) return null;
      throw e;
    }
  }

  async listPosts(limit = 10): Promise<Post[]> {
    try {
      const d = await this.request<{ articles: { nodes: SfArticle[] } }>(Q_ARTICLES, { first: Math.min(PAGE_MAX, Math.max(1, Math.floor(limit))) });
      return d.articles.nodes.map(toPost);
    } catch (e) {
      if (e instanceof ShopifyApiError && e.status === 200) return [];
      throw e;
    }
  }
}

/** Markets whose shelf prices are shown without sales tax (added in checkout). */
const NET_PRICE_COUNTRIES = new Set(["US", "CA"]);
const EURO = new Set(["AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"]);
const CURRENCIES: Record<string, string> = { PL: "PLN", US: "USD", CA: "CAD", GB: "GBP", CZ: "CZK", CH: "CHF", SE: "SEK", DK: "DKK", NO: "NOK", HU: "HUF", RO: "RON", AU: "AUD" };

/** Default currency of a market country (only used for an empty cart before Shopify answers). */
export function currencyOf(country: string): string {
  const c = country.toUpperCase();
  return CURRENCIES[c] ?? (EURO.has(c) ? "EUR" : "USD");
}

/** "pl-PL" -> "PL", "pt-BR" -> "PT_BR", "PL" -> "PL" (Storefront API LanguageCode). */
export function languageCode(localeOrCountry: string): string {
  const [lang = "pl", region] = localeOrCountry.split(/[-_]/);
  const base = lang.toUpperCase();
  return region && ["PT", "ZH"].includes(base) ? `${base}_${region.toUpperCase()}` : base;
}
