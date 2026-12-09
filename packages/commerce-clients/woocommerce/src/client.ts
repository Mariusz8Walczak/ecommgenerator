/**
 * CommerceClient for WooCommerce via the Store API v1 (PRD-006 FR-006-06).
 *
 * - Catalogue: GET /products, /products/categories, /products/attributes(/:id/terms), /products/collection-data
 * - Cart: Cart-Token header = Cart.id (no cookies, no nonce); every /cart response returns the (possibly new) token
 * - Checkout: POST /checkout -> payment_result.redirect_url (gateway redirect) or order id (offline payments)
 * - Content: WP REST /wp/v2/pages?slug= and /wp/v2/posts
 * - Account: Store API has no login/register/orders; see README "Konta klientów".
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
  Post,
  Product,
  ProductPage,
  ProductQuery,
  ProductSummary,
  PickupPoint,
  PickupPointQuery,
  ShippingMethod,
} from "@ecomm/storefront-kit";
import {
  DEFAULT_MAPPING,
  attributeCode,
  attributeTaxonomy,
  decodeEntities,
  ext,
  htmlToText,
  toCart,
  toCategory,
  toPaymentMethod,
  toPostImage,
  toProduct,
  toShippingMethod,
  toSummary,
  type EcommCartExtension,
  toPickupPoint,
  type WooPickupPoint,
  type MappingConfig,
  type OptionDisplay,
} from "./mapping.js";
import type {
  StoreAddress,
  StoreAttribute,
  StoreAttributeTerm,
  StoreCart,
  StoreCategory,
  StoreCheckoutRequest,
  StoreCheckoutResponse,
  StoreCollectionData,
  StoreError,
  StoreProduct,
  WpPost,
  WpUserMe,
} from "./store-api-types.js";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface WooCommerceClientOptions {
  /** WordPress site URL, e.g. "https://sklep.example.pl" (no /wp-json suffix). */
  baseUrl: string;
  /** Injectable fetch (tests, SSR caching). Default: globalThis.fetch. */
  fetch?: FetchLike;
  /** BCP 47 locale of the shop, used for built-in labels. Default "pl-PL". */
  locale?: string;
  /** How Store API `extensions` and attributes map onto storefront-kit types. */
  extensions?: {
    /** Namespace filled by the ecomm-headless mu-plugin. Default "ecomm". */
    namespace?: string;
    /** Option/facet code (taxonomy without `pa_`) -> display. Default: kolor/color/colour = swatch, rest = button. */
    attributeDisplay?: Record<string, OptionDisplay>;
    /** Attribute used as card subtitle when the product has no brand. Default "marka". */
    brandAttribute?: string;
    /** Shipping `method_id`s that need a pickup point (parcel lockers). */
    pickupPointMethodIds?: string[];
  };
  /** Code of the availability facet (same as the mock client). Default "dostepnosc". */
  availabilityFacetCode?: string;
  /**
   * Auth headers for WP REST account reads (Application Password or JWT), e.g. from the session.
   * Without it getCustomer() returns null. Never put admin credentials here.
   */
  authHeaders?: () => Record<string, string> | Promise<Record<string, string>>;
}

export class WooCommerceApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly cart?: StoreCart,
  ) {
    super(message);
    this.name = "WooCommerceApiError";
  }
}

const STORE = "/wp-json/wc/store/v1";
const PER_PAGE_MAX = 100;

interface StoreResponse<T> {
  body: T;
  headers: Headers;
}

export class WooCommerceClient implements CommerceClient {
  readonly platform = "woocommerce";
  readonly capabilities: Capabilities = {
    wishlist: false,
    compare: false,
    reviews: true,
    coupons: true,
    customerAccounts: true,
    b2bPrices: false,
    checkout: "headless",
  };

  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly cfg: MappingConfig;
  private readonly availabilityCode: string;
  private readonly authHeaders: WooCommerceClientOptions["authHeaders"];
  private attributesCache?: Promise<{ attr: StoreAttribute; terms: StoreAttributeTerm[] }[]>;

  constructor(options: WooCommerceClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    const f = options.fetch ?? globalThis.fetch;
    if (!f) throw new Error("WooCommerceClient: no fetch implementation available");
    this.fetchImpl = (input, init) => f(input, init);
    const e = options.extensions ?? {};
    this.cfg = {
      ...DEFAULT_MAPPING,
      locale: options.locale ?? DEFAULT_MAPPING.locale,
      namespace: e.namespace ?? DEFAULT_MAPPING.namespace,
      attributeDisplay: { ...DEFAULT_MAPPING.attributeDisplay, ...e.attributeDisplay },
      brandAttribute: e.brandAttribute ?? DEFAULT_MAPPING.brandAttribute,
      pickupPointMethodIds: e.pickupPointMethodIds ?? DEFAULT_MAPPING.pickupPointMethodIds,
    };
    this.availabilityCode = options.availabilityFacetCode ?? "dostepnosc";
    this.authHeaders = options.authHeaders;
  }

  // ---------------------------------------------------------------------------
  // HTTP
  // ---------------------------------------------------------------------------

  private async request<T>(
    path: string,
    init: { method?: "GET" | "POST"; query?: URLSearchParams; body?: unknown; cartToken?: string; headers?: Record<string, string> } = {},
  ): Promise<StoreResponse<T>> {
    const qs = init.query?.toString();
    const url = `${this.baseUrl}${path}${qs ? `?${qs}` : ""}`;
    const headers: Record<string, string> = { Accept: "application/json", ...init.headers };
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    if (init.cartToken) headers["Cart-Token"] = init.cartToken;
    const res = await this.fetchImpl(url, {
      method: init.method ?? "GET",
      headers,
      // Cart-Token replaces cookies cross-origin (docs: cart-tokens.md "Cross-origin requests").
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
      const err = (body ?? {}) as Partial<StoreError>;
      throw new WooCommerceApiError(res.status, err.code ?? "http_error", err.message ?? `HTTP ${res.status} for ${path}`, err.data?.cart);
    }
    return { body: body as T, headers: res.headers };
  }

  private store<T>(path: string, init?: Parameters<WooCommerceClient["request"]>[1]) {
    return this.request<T>(`${STORE}${path}`, init);
  }

  // ---------------------------------------------------------------------------
  // catalogue
  // ---------------------------------------------------------------------------

  async listCategories(): Promise<Category[]> {
    const all: StoreCategory[] = [];
    for (let page = 1; ; page++) {
      const { body, headers } = await this.store<StoreCategory[]>("/products/categories", {
        query: new URLSearchParams({ per_page: String(PER_PAGE_MAX), page: String(page) }),
      });
      all.push(...body);
      const pages = Number(headers.get("X-WP-TotalPages") ?? 1);
      if (body.length < PER_PAGE_MAX || page >= pages) break;
    }
    return all.map((c) => toCategory(c, this.cfg.defaultImageSize));
  }

  async getCategory(slug: string): Promise<Category | null> {
    // Store API categories have no slug filter; the list is small and cacheable by the SSR layer.
    return (await this.listCategories()).find((c) => c.slug === slug) ?? null;
  }

  /** Product list query params shared by /products and /products/collection-data. */
  private productFilterParams(query: ProductQuery, q = new URLSearchParams()): URLSearchParams {
    if (query.category) q.set("category", query.category);
    if (query.search) q.set("search", query.search);
    let i = 0;
    for (const [code, values] of Object.entries(query.filters ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
      if (values.length === 0) continue;
      if (code === this.availabilityCode) {
        q.set("stock_status[0]", "instock");
        continue;
      }
      q.set(`attributes[${i}][attribute]`, attributeTaxonomy(code));
      q.set(`attributes[${i}][slug]`, [...values].sort().join(","));
      q.set(`attributes[${i}][operator]`, "in");
      i++;
    }
    if (i > 1) q.set("attribute_relation", "and");
    return q;
  }

  async listProducts(query: ProductQuery): Promise<ProductPage> {
    const pageSize = Math.min(PER_PAGE_MAX, Math.max(1, query.pageSize ?? 12));
    const page = Math.max(1, query.page ?? 1);
    const q = this.productFilterParams(query);
    const [orderby, order] = SORT[query.sort ?? "featured"];
    q.set("orderby", orderby);
    q.set("order", order);
    q.set("per_page", String(pageSize));
    q.set("page", String(page));
    let body: StoreProduct[] = [];
    let total = 0;
    try {
      const res = await this.store<StoreProduct[]>("/products", { query: q });
      body = res.body;
      total = Number(res.headers.get("X-WP-Total") ?? body.length);
    } catch (e) {
      // WP answers 400 rest_post_invalid_page_number past the last page - that is an empty page, not an error.
      if (!(e instanceof WooCommerceApiError && e.code === "rest_post_invalid_page_number")) throw e;
    }
    return {
      items: body.map((p) => toSummary(p, this.cfg)),
      total,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async getProductsByIds(ids: string[]): Promise<ProductSummary[]> {
    const numeric = [...new Set(ids.filter((id) => /^\d+$/.test(id)))];
    if (numeric.length === 0) return [];
    const found = new Map<string, ProductSummary>();
    for (let i = 0; i < numeric.length; i += PER_PAGE_MAX) {
      const chunk = numeric.slice(i, i + PER_PAGE_MAX);
      const { body } = await this.store<StoreProduct[]>("/products", {
        query: new URLSearchParams({ include: chunk.join(","), orderby: "include", per_page: String(chunk.length) }),
      });
      for (const p of body) found.set(String(p.id), toSummary(p, this.cfg));
    }
    return ids.map((id) => found.get(id)).filter((s): s is ProductSummary => !!s);
  }

  async getProduct(slug: string): Promise<Product | null> {
    if (!slug) return null;
    const { body } = await this.store<StoreProduct[]>("/products", { query: new URLSearchParams({ slug }) });
    const p = body.find((x) => x.slug === slug);
    if (!p) return null;
    const [variations, related] = await Promise.all([
      p.type === "variable" ? this.loadVariations(p.id) : Promise.resolve([]),
      this.store<StoreProduct[]>("/products", { query: new URLSearchParams({ related: String(p.id), per_page: "8" }) })
        .then((r) => r.body.map((x) => String(x.id)))
        .catch(() => []),
    ]);
    return toProduct(p, variations, related, this.cfg);
  }

  private async loadVariations(parentId: number): Promise<StoreProduct[]> {
    const out: StoreProduct[] = [];
    for (let page = 1; ; page++) {
      const { body, headers } = await this.store<StoreProduct[]>("/products", {
        query: new URLSearchParams({ type: "variation", parent: String(parentId), per_page: String(PER_PAGE_MAX), page: String(page) }),
      });
      out.push(...body);
      if (body.length < PER_PAGE_MAX || page >= Number(headers.get("X-WP-TotalPages") ?? 1)) break;
    }
    return out;
  }

  private attributes() {
    this.attributesCache ??= (async () => {
      const { body: attrs } = await this.store<StoreAttribute[]>("/products/attributes");
      return Promise.all(
        attrs.map(async (attr) => ({
          attr,
          terms: (await this.store<StoreAttributeTerm[]>(`/products/attributes/${attr.id}/terms`, { query: new URLSearchParams({ per_page: "100" }) })).body,
        })),
      );
    })();
    this.attributesCache.catch(() => (this.attributesCache = undefined));
    return this.attributesCache;
  }

  async getFacets(query: ProductQuery): Promise<Facet[]> {
    const attrs = await this.attributes();
    const q = this.productFilterParams(query);
    attrs.forEach(({ attr }, i) => {
      q.set(`calculate_attribute_counts[${i}][taxonomy]`, attr.taxonomy);
      q.set(`calculate_attribute_counts[${i}][query_type]`, "or");
    });
    q.set("calculate_stock_status_counts", "true");
    const { body } = await this.store<StoreCollectionData>("/products/collection-data", { query: q });
    const counts = new Map((body.attribute_counts ?? []).map((c) => [c.term, Number(c.count)]));
    const facets: Facet[] = [];
    for (const { attr, terms } of attrs) {
      const code = attributeCode(attr);
      const swatch = this.cfg.attributeDisplay[code] === "swatch";
      const values = terms
        .map((t) => {
          const v: Facet["values"][number] = { value: t.slug, label: decodeEntities(t.name), count: counts.get(t.id) ?? 0 };
          // Term description may hold a CSS colour for swatch attributes (set in provisioning).
          if (swatch && /^#[0-9a-f]{3,8}$/i.test(t.description.trim())) v.swatch = t.description.trim();
          return v;
        })
        .filter((v) => v.count > 0);
      if (values.length > 0) facets.push({ code, label: decodeEntities(attr.name), type: swatch ? "swatch" : "list", values });
    }
    const inStock = Number(body.stock_status_counts?.find((s) => s.status === "instock")?.count ?? 0);
    const pl = this.cfg.locale.startsWith("pl");
    facets.push({
      code: this.availabilityCode,
      label: pl ? "Dostępność" : "Availability",
      type: "list",
      values: [{ value: "w-magazynie", label: pl ? "Dostępne od ręki" : "In stock", count: inStock }],
    });
    return facets;
  }

  // ---------------------------------------------------------------------------
  // cart (Cart-Token = Cart.id)
  // ---------------------------------------------------------------------------

  private cartFrom(res: StoreResponse<StoreCart>, sentToken?: string): Cart {
    const token = res.headers.get("Cart-Token") ?? sentToken ?? "";
    return toCart(res.body, token, this.cfg);
  }

  private async rawCart(cartId?: string): Promise<StoreResponse<StoreCart>> {
    try {
      return await this.store<StoreCart>("/cart", { cartToken: cartId });
    } catch (e) {
      // A token the server rejects must not break the page: start a fresh cart.
      if (cartId && e instanceof WooCommerceApiError && e.status >= 400 && e.status < 500) return this.store<StoreCart>("/cart");
      throw e;
    }
  }

  async getCart(cartId?: string): Promise<Cart> {
    return this.cartFrom(await this.rawCart(cartId), cartId);
  }

  /** Ensures a token exists before a write (Store API POSTs need a Cart-Token or a Nonce). */
  private async token(cartId: string | undefined): Promise<string> {
    if (cartId) return cartId;
    const res = await this.rawCart();
    const t = res.headers.get("Cart-Token");
    if (!t) throw new WooCommerceApiError(500, "missing_cart_token", "Store API did not return a Cart-Token header (check CORS Access-Control-Expose-Headers)");
    return t;
  }

  /** POST a cart action; on 409 the Store API sends the fresh cart in error.data.cart - use it. */
  private async cartAction(path: string, cartToken: string, body: unknown): Promise<Cart> {
    try {
      return this.cartFrom(await this.store<StoreCart>(path, { method: "POST", cartToken, body }), cartToken);
    } catch (e) {
      if (e instanceof WooCommerceApiError && e.status === 409 && e.cart) return toCart(e.cart, cartToken, this.cfg);
      throw e;
    }
  }

  async addToCart(cartId: string | undefined, variantId: string, quantity: number): Promise<Cart> {
    const token = await this.token(cartId);
    // Variation ids carry their own attribute values; "Any" attributes are not supported (see README).
    const body = { id: Number(variantId), quantity };
    try {
      return await this.cartAction("/cart/add-item", token, body);
    } catch (e) {
      // A stale or foreign token (expired session, cookie from another backend) makes the Store API
      // demand a nonce (401). Start a fresh cart once instead of failing the add.
      if (cartId && e instanceof WooCommerceApiError && e.status === 401) {
        return this.cartAction("/cart/add-item", await this.token(undefined), body);
      }
      throw e;
    }
  }

  async updateLine(cartId: string, lineId: string, quantity: number): Promise<Cart> {
    return this.cartAction("/cart/update-item", cartId, { key: lineId, quantity: Math.max(1, quantity) });
  }

  async removeLine(cartId: string, lineId: string): Promise<Cart> {
    return this.cartAction("/cart/remove-item", cartId, { key: lineId });
  }

  async applyCoupon(cartId: string, code: string): Promise<Cart> {
    try {
      return await this.cartAction("/cart/apply-coupon", cartId, { code: code.trim() });
    } catch (e) {
      // woocommerce_rest_cart_coupon_error (400): unknown/invalid code - same as mock, cart unchanged, code not listed.
      if (e instanceof WooCommerceApiError && e.status === 400) return this.getCart(cartId);
      throw e;
    }
  }

  async getShippingMethods(cartId: string): Promise<ShippingMethod[]> {
    const { body } = await this.rawCart(cartId);
    const e = ext<EcommCartExtension>(body.extensions, this.cfg.namespace);
    const seen = new Set<string>();
    const out: ShippingMethod[] = [];
    for (const pkg of body.shipping_rates) {
      for (const r of pkg.shipping_rates) {
        if (seen.has(r.rate_id)) continue;
        seen.add(r.rate_id);
        out.push(toShippingMethod(r, e, this.cfg));
      }
    }
    return out;
  }

  async setShipping(cartId: string, methodId: string, pickupPointId?: string): Promise<Cart> {
    const { body } = await this.rawCart(cartId);
    const packages = body.shipping_rates.filter((p) => p.shipping_rates.some((r) => r.rate_id === methodId));
    let cart: Cart | undefined;
    for (const pkg of packages) {
      cart = await this.cartAction("/cart/select-shipping-rate", cartId, { package_id: pkg.package_id, rate_id: methodId });
    }
    if (pickupPointId) {
      // POST /cart/extensions runs the callback the mu-plugin registers for namespace "ecomm" (see README).
      try {
        cart = await this.cartAction("/cart/extensions", cartId, { namespace: this.cfg.namespace, data: { pickup_point_id: pickupPointId } });
      } catch {
        /* mu-plugin without the cart-update callback: pickup point is still sent with POST /checkout */
      }
    }
    return cart ?? toCart(body, cartId, this.cfg);
  }

  /**
   * GET /wp-json/ecomm/v1/pickup-points (mu-plugin ecomm-inpost.php, module shipping.inpost).
   * The backend knows which rate needs which carrier and proxies the carrier's points API.
   */
  async searchPickupPoints(query: PickupPointQuery): Promise<PickupPoint[]> {
    const text = query.text.trim();
    if (!text) return [];
    try {
      const { body } = await this.request<WooPickupPoint[]>("/wp-json/ecomm/v1/pickup-points", {
        query: new URLSearchParams({ method: query.methodId, q: text }),
      });
      return Array.isArray(body) ? body.map(toPickupPoint) : [];
    } catch (e) {
      // No mu-plugin (shop without the module) or an unknown rate: nothing to pick from.
      if (e instanceof WooCommerceApiError && (e.status === 404 || e.status === 400)) return [];
      throw e;
    }
  }

  async getPaymentMethods(cartId: string): Promise<PaymentMethod[]> {
    const { body } = await this.rawCart(cartId);
    const e = ext<EcommCartExtension>(body.extensions, this.cfg.namespace);
    return body.payment_methods.map((id) => toPaymentMethod(id, e, this.cfg));
  }

  async startCheckout(cartId: string, input: CheckoutInput): Promise<CheckoutStart> {
    if (!input.consents.terms) throw new Error("Terms not accepted");
    const address: StoreAddress = {
      first_name: input.firstName,
      last_name: input.lastName,
      company: input.invoice?.companyName ?? "",
      address_1: input.address.street,
      address_2: "",
      city: input.address.city,
      state: "",
      postcode: input.address.postcode,
      country: input.address.country,
      phone: input.phone,
    };
    // Rates depend on the destination: send the address first, then pick the rate the customer chose.
    await this.cartAction("/cart/update-customer", cartId, { billing_address: { ...address, email: input.email }, shipping_address: address });
    if (input.shippingMethodId) await this.setShipping(cartId, input.shippingMethodId, input.pickupPointId);

    const ecomm: Record<string, unknown> = { consents: input.consents };
    if (input.pickupPointId) ecomm["pickup_point_id"] = input.pickupPointId;
    if (input.invoice) ecomm["invoice"] = { nip: input.invoice.nip, company_name: input.invoice.companyName };
    const req: StoreCheckoutRequest = {
      billing_address: { ...address, email: input.email },
      shipping_address: address,
      payment_method: input.paymentMethodId,
      extensions: { [this.cfg.namespace]: ecomm },
    };
    const { body } = await this.store<StoreCheckoutResponse>("/checkout", { method: "POST", cartToken: cartId, body: req });
    const result = body.payment_result;
    if (result && (result.payment_status === "failure" || result.payment_status === "error")) {
      throw new WooCommerceApiError(402, `payment_${result.payment_status}`, `Payment ${result.payment_status} for order ${body.order_id}`);
    }
    const orderId = String(body.order_id);
    const url = result?.redirect_url ?? "";
    // Offline gateways redirect to WP's own order-received page - our storefront shows its confirmation instead.
    if (!url || this.isOrderReceivedUrl(url)) return { kind: "next-step", step: "confirmation", orderId };
    return { kind: "redirect", url };
  }

  private isOrderReceivedUrl(url: string): boolean {
    try {
      const u = new URL(url);
      return u.origin === new URL(this.baseUrl).origin && /order-received|zamowienie-otrzymane/.test(u.pathname);
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // customer - Store API has no auth endpoints (README "Konta klientów")
  // ---------------------------------------------------------------------------

  async login(_email: string, _password: string): Promise<Customer | null> {
    // TODO(PRD-006 FR-006-06): needs a token endpoint (JWT plugin or mu-plugin route issuing an Application Password).
    return null;
  }

  async register(_input: { email: string; password: string; firstName: string; lastName: string }): Promise<Customer> {
    // TODO(PRD-006 FR-006-06): Store API cannot create customers outside checkout (`create_account` + `customer_password`).
    throw new WooCommerceApiError(501, "ecomm_register_not_supported", "Registration needs the ecomm-headless account endpoint (not available yet)");
  }

  async getCustomer(): Promise<Customer | null> {
    if (!this.authHeaders) return null;
    try {
      const headers = await this.authHeaders();
      const { body } = await this.request<WpUserMe>("/wp-json/wp/v2/users/me", { query: new URLSearchParams({ context: "edit" }), headers });
      return { id: String(body.id), email: body.email ?? "", firstName: body.first_name ?? "", lastName: body.last_name ?? "" };
    } catch {
      return null;
    }
  }

  async listOrders(): Promise<OrderSummary[]> {
    // TODO(PRD-006 FR-006-06): /wc/v3/orders needs shop-manager rights; requires an authenticated mu-plugin route.
    return [];
  }

  // ---------------------------------------------------------------------------
  // content (WP REST)
  // ---------------------------------------------------------------------------

  async getPage(slug: string): Promise<ContentPage | null> {
    try {
      const { body } = await this.request<WpPost[]>("/wp-json/wp/v2/pages", { query: new URLSearchParams({ slug }) });
      const p = body.find((x) => x.slug === slug);
      return p ? { slug: p.slug, title: decodeEntities(p.title.rendered), body: htmlToText(p.content.rendered) } : null;
    } catch {
      return null;
    }
  }

  async listPosts(limit = 3): Promise<Post[]> {
    try {
      const { body } = await this.request<WpPost[]>("/wp-json/wp/v2/posts", {
        query: new URLSearchParams({ per_page: String(Math.min(PER_PAGE_MAX, Math.max(1, limit))), _embed: "wp:featuredmedia" }),
      });
      return body.slice(0, limit).map((p) => {
        const post: Post = { slug: p.slug, title: decodeEntities(p.title.rendered), excerpt: htmlToText(p.excerpt.rendered), publishedAt: p.date };
        const image = toPostImage(p);
        if (image) post.image = image;
        return post;
      });
    } catch {
      return [];
    }
  }
}

/** ProductQuery.sort -> Store API orderby/order (docs: products.md "orderby"). */
const SORT: Record<NonNullable<ProductQuery["sort"]>, [string, "asc" | "desc"]> = {
  featured: ["menu_order", "asc"],
  "price-asc": ["price", "asc"],
  "price-desc": ["price", "desc"],
  newest: ["date", "desc"],
  name: ["title", "asc"],
};
