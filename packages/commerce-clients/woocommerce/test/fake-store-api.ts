/**
 * In-memory, deterministic fake of the WooCommerce Store API v1 + WP REST content routes. Test-only.
 *
 * Response shapes follow the official docs (woocommerce/woocommerce trunk docs/apis/store-api/**) and were
 * aligned with a live WooCommerce 11.3.1 / WP 7.1.5 (pl_PL, PLN, prices incl. VAT) running the
 * ecomm-headless mu-plugin: e.g. attribute terms without `default`, cart item `variation` with labels
 * + `raw_attribute`, `stock_status_counts[].count` as string, 409 + data.cart for stale cart keys,
 * unknown Cart-Token -> 200 with a fresh cart and a new token, deposits as a fee "Kaucja za opakowania".
 * No clock, no randomness: ids and tokens come from counters.
 */
import type {
  StoreCart,
  StoreCartItem,
  StoreCategory,
  StoreCurrency,
  StoreImage,
  StoreProduct,
  StoreProductAttribute,
  StoreShippingRate,
  WpPost,
} from "../src/store-api-types.js";

export const FAKE_BASE_URL = "https://sklep.example.test";
const STORE = "/wp-json/wc/store/v1";

const PLN: StoreCurrency = {
  currency_code: "PLN",
  currency_symbol: "zł",
  currency_minor_unit: 2,
  currency_decimal_separator: ",",
  currency_thousand_separator: " ",
  currency_prefix: "",
  currency_suffix: " zł",
};

// ---------------------------------------------------------------------------
// catalogue
// ---------------------------------------------------------------------------

interface AttrDef {
  id: number;
  name: string;
  taxonomy: string;
  terms: { id: number; name: string; slug: string; description: string }[];
}

const ATTRS: AttrDef[] = [
  { id: 1, name: "Drewno", taxonomy: "pa_drewno", terms: [{ id: 19, name: "Dąb", slug: "dab", description: "" }, { id: 20, name: "Orzech", slug: "orzech", description: "" }] },
  { id: 2, name: "Kolor", taxonomy: "pa_kolor", terms: [{ id: 22, name: "Biały", slug: "bialy", description: "#f4f1ea" }, { id: 23, name: "Grafit", slug: "grafit", description: "#3b3d40" }] },
  { id: 3, name: "Marka", taxonomy: "pa_marka", terms: [{ id: 26, name: "Pracownia Las", slug: "pracownia-las", description: "" }] },
];

const CATEGORIES: StoreCategory[] = [
  { id: 17, name: "Krzesła", slug: "krzesla", description: "", parent: 0, count: 1, image: null, review_count: 0, permalink: `${FAKE_BASE_URL}/product-category/krzesla/` },
  { id: 19, name: "Komody", slug: "komody", description: "<p>Komody z litego drewna.</p>", parent: 0, count: 1, image: null, review_count: 2, permalink: `${FAKE_BASE_URL}/product-category/komody/` },
  { id: 18, name: "Napoje", slug: "napoje", description: "", parent: 0, count: 1, image: null, review_count: 0, permalink: `${FAKE_BASE_URL}/product-category/napoje/` },
  { id: 20, name: "Oświetlenie", slug: "oswietlenie", description: "", parent: 0, count: 1, image: null, review_count: 0, permalink: `${FAKE_BASE_URL}/product-category/oswietlenie/` },
  { id: 16, name: "Stoły", slug: "stoly", description: "", parent: 0, count: 1, image: null, review_count: 0, permalink: `${FAKE_BASE_URL}/product-category/stoly/` },
];

interface ProductDef {
  id: number;
  slug: string;
  name: string;
  type: "simple" | "variable" | "variation";
  parent?: number;
  categoryId?: number;
  /** Gross minor units; for variable products computed from variations. */
  price?: number;
  regular?: number;
  inStock?: boolean;
  taxRate: number;
  /** taxonomy -> term slugs (product level); for variations: the pinned value. */
  attrs?: Record<string, string[]>;
  variationAttrs?: string[];
  ecomm?: { lowest_price_30d: string | null; deposit: string | null };
  reviews?: { average: string; count: number };
  image?: string;
}

const PRODUCTS: ProductDef[] = [
  {
    id: 12, slug: "stol-pien-okragly", name: "Stół Pień okrągły", type: "simple", categoryId: 16, price: 199000, regular: 249000, taxRate: 0.23,
    attrs: { pa_drewno: ["dab"] }, ecomm: { lowest_price_30d: "229000", deposit: null }, image: "stol-pien",
  },
  { id: 13, slug: "krzeslo-luk", name: "Krzesło Łuk", type: "variable", categoryId: 17, taxRate: 0.23, attrs: { pa_drewno: ["dab", "orzech"] }, variationAttrs: ["pa_drewno"], ecomm: { lowest_price_30d: null, deposit: null }, image: "krzeslo-luk" },
  { id: 14, slug: "krzeslo-luk-dab", name: "Krzesło Łuk - Dąb", type: "variation", parent: 13, price: 89000, taxRate: 0.23, attrs: { pa_drewno: ["dab"] }, ecomm: { lowest_price_30d: null, deposit: null } },
  { id: 15, slug: "krzeslo-luk-orzech", name: "Krzesło Łuk - Orzech", type: "variation", parent: 13, price: 99000, taxRate: 0.23, attrs: { pa_drewno: ["orzech"] }, ecomm: { lowest_price_30d: null, deposit: null } },
  { id: 16, slug: "sok-jablkowy-750", name: "Sok jabłkowy 750 ml", type: "simple", categoryId: 18, price: 1900, taxRate: 0.08, ecomm: { lowest_price_30d: null, deposit: "100" } },
  {
    id: 21, slug: "komoda-fala", name: "Komoda Fala", type: "variable", categoryId: 19, taxRate: 0.23, attrs: { pa_kolor: ["bialy", "grafit"], pa_marka: ["pracownia-las"] },
    variationAttrs: ["pa_kolor"], ecomm: { lowest_price_30d: null, deposit: null }, reviews: { average: "4.50", count: 2 }, image: "komoda-fala",
  },
  { id: 24, slug: "komoda-fala-bialy", name: "Komoda Fala - Biały", type: "variation", parent: 21, price: 249000, taxRate: 0.23, attrs: { pa_kolor: ["bialy"] }, ecomm: { lowest_price_30d: null, deposit: null } },
  { id: 25, slug: "komoda-fala-grafit", name: "Komoda Fala - Grafit", type: "variation", parent: 21, price: 259000, inStock: false, taxRate: 0.23, attrs: { pa_kolor: ["grafit"] }, ecomm: { lowest_price_30d: null, deposit: null } },
  { id: 27, slug: "lampa-kula", name: "Lampa Kula", type: "simple", categoryId: 20, price: 34900, inStock: false, taxRate: 0.23, ecomm: { lowest_price_30d: null, deposit: null } },
];

const byId = new Map(PRODUCTS.map((p) => [p.id, p]));
const childrenOf = (id: number) => PRODUCTS.filter((p) => p.parent === id);
const attrDef = (taxonomy: string) => ATTRS.find((a) => a.taxonomy === taxonomy)!;

function isInStock(p: ProductDef): boolean {
  return p.type === "variable" ? childrenOf(p.id).some(isInStock) : p.inStock !== false;
}

function image(name: string, id: number): StoreImage {
  const src = `${FAKE_BASE_URL}/wp-content/uploads/2026/12/${name}.jpg`;
  return {
    id,
    src,
    thumbnail: `${FAKE_BASE_URL}/wp-content/uploads/2026/12/${name}-324x324.jpg`,
    srcset: `${src} 1000w, ${FAKE_BASE_URL}/wp-content/uploads/2026/12/${name}-324x324.jpg 324w`,
    sizes: "(max-width: 1000px) 100vw, 1000px",
    name: `${name}.jpg`,
    alt: "",
  };
}

function priceOf(p: ProductDef): { price: number; regular: number; range: { min_amount: string; max_amount: string } | null } {
  if (p.type === "variable") {
    const prices = childrenOf(p.id).map((c) => c.price!);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return { price: min, regular: min, range: { min_amount: String(min), max_amount: String(max) } };
  }
  return { price: p.price!, regular: p.regular ?? p.price!, range: null };
}

function productAttributes(p: ProductDef): StoreProductAttribute[] {
  if (p.type === "variation") return []; // live WC 11.3: variations return an empty attributes array
  return Object.entries(p.attrs ?? {}).map(([taxonomy, slugs]) => {
    const def = attrDef(taxonomy);
    return {
      id: def.id,
      name: def.name,
      taxonomy,
      has_variations: (p.variationAttrs ?? []).includes(taxonomy),
      terms: def.terms.filter((t) => slugs.includes(t.slug)).map((t) => ({ id: t.id, name: t.name, slug: t.slug })),
    };
  });
}

function productJson(p: ProductDef): StoreProduct & Record<string, unknown> {
  const { price, regular, range } = priceOf(p);
  const onSale = regular > price;
  const parent = p.parent ? byId.get(p.parent)! : undefined;
  const cat = CATEGORIES.find((c) => c.id === (p.categoryId ?? parent?.categoryId));
  const inStock = isInStock(p);
  const permalink =
    p.type === "variation"
      ? `${FAKE_BASE_URL}/product/${parent!.slug}/?${Object.entries(p.attrs ?? {}).map(([t, [v]]) => `attribute_${t}=${v}`).join("&")}`
      : `${FAKE_BASE_URL}/product/${p.slug}/`;
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    parent: p.parent ?? 0,
    type: p.type,
    variation: p.type === "variation" ? Object.entries(p.attrs ?? {}).map(([t, [v]]) => `${attrDef(t).name}: ${attrDef(t).terms.find((x) => x.slug === v)!.name}`).join(", ") : "",
    permalink,
    sku: `SKU-${p.id}`,
    global_unique_id: "",
    short_description: p.type === "variation" ? "" : `<p>${p.name} &ndash; ręcznie wykonany w Polsce.</p>\n`,
    description: p.type === "variation" ? "" : `<p>${p.name} z naszej pracowni.</p>\n<p>Wykończenie olejowoskiem.</p>\n`,
    on_sale: onSale,
    prices: { ...PLN, price: String(price), regular_price: String(regular), sale_price: String(price), price_range: range },
    price_html: "",
    average_rating: p.reviews?.average ?? "0",
    review_count: p.reviews?.count ?? 0,
    images: p.image ? [image(p.image, 100 + p.id)] : [],
    categories: cat ? [{ id: cat.id, name: cat.name, slug: cat.slug, link: cat.permalink }] : [],
    tags: [],
    brands: [],
    attributes: productAttributes(p),
    variations:
      p.type === "variable"
        ? childrenOf(p.id).map((c) => ({
            id: c.id,
            attributes: (p.variationAttrs ?? []).map((t) => ({ name: attrDef(t).name, value: c.attrs?.[t]?.[0] ?? null })),
          }))
        : [],
    grouped_products: [],
    has_options: p.type === "variable",
    is_purchasable: true,
    is_in_stock: inStock,
    is_on_backorder: false,
    low_stock_remaining: null,
    stock_availability: { text: inStock ? "" : "Brak w magazynie", class: inStock ? "in-stock" : "out-of-stock" },
    sold_individually: false,
    weight: "",
    dimensions: { length: "", width: "", height: "" },
    formatted_weight: "",
    formatted_dimensions: "N/D",
    add_to_cart: { text: "Dodaj do koszyka", description: "", url: "", single_text: "Dodaj do koszyka", minimum: 1, maximum: 9999, multiple_of: 1 },
    is_password_protected: false,
    extensions: { ecomm: { ...(p.ecomm ?? { lowest_price_30d: null, deposit: null }) } },
  };
}

// ---------------------------------------------------------------------------
// cart
// ---------------------------------------------------------------------------

const COUPONS: Record<string, { type: "percent"; amount: number }> = { witaj10: { type: "percent", amount: 10 } };
const SHIPPING_TAX = 0.23;
const FREE_SHIPPING_FROM = 300000;

interface CartState {
  token: string;
  items: { key: string; productId: number; quantity: number }[];
  coupons: string[];
  selectedRate?: string;
  pickupPointId?: string;
  customer?: { billing: Record<string, string>; shipping: Record<string, string> };
}

function net(gross: number, rate: number) {
  const n = Math.round(gross / (1 + rate));
  return { net: n, tax: gross - n };
}

const money = (v: number) => String(v);

export interface FakeStoreApi {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  /** Every request as "METHOD path?query" - lets tests assert which endpoints were used. */
  calls: string[];
  orders: { id: number; paymentMethod: string; extensions: unknown; total: string }[];
}

/** Rate that needs a parcel locker (the mu-plugin reports it in extensions.ecomm.shipping_rates). */
export const LOCKER_RATE = "easypack_parcel_machines:4";
const FAKE_POINTS = [
  { id: "KRA010", name: "Paczkomat KRA010", street: "ul. Testowa 1", postcode: "30-001", city: "Kraków", description: "przy sklepie", open_247: true },
  { id: "KRA020", name: "Paczkomat KRA020", street: "ul. Próbna 2", postcode: "30-002", city: "Kraków", description: null, open_247: false },
];

export function createFakeStoreApi(): FakeStoreApi {
  const carts = new Map<string, CartState>();
  let cartSeq = 0;
  let orderSeq = 100;
  const calls: string[] = [];
  const orders: FakeStoreApi["orders"] = [];

  const newCart = (): CartState => {
    cartSeq += 1;
    const c: CartState = { token: `fake-cart-token-${cartSeq}`, items: [], coupons: [] };
    carts.set(c.token, c);
    return c;
  };

  const rates = (c: CartState, itemsGross: number): StoreShippingRate[] => {
    if (c.items.length === 0) return [];
    const list = [
      { rate_id: "flat_rate:1", name: "Kurier", method_id: "flat_rate", instance_id: 1, price: 1999 },
      { rate_id: "easypack_parcel_machines:4", name: "Paczkomat InPost", method_id: "easypack_parcel_machines", instance_id: 4, price: 1219 },
      { rate_id: "local_pickup:2", name: "Odbiór osobisty", method_id: "local_pickup", instance_id: 2, price: 0 },
      ...(itemsGross >= FREE_SHIPPING_FROM ? [{ rate_id: "free_shipping:3", name: "Darmowa dostawa", method_id: "free_shipping", instance_id: 3, price: 0 }] : []),
    ];
    const selected = list.some((r) => r.rate_id === c.selectedRate) ? c.selectedRate : list[0]!.rate_id;
    return list.map((r) => ({
      ...PLN,
      rate_id: r.rate_id,
      name: r.name,
      description: "",
      delivery_time: "",
      price: money(r.price),
      taxes: money(Math.round(r.price * SHIPPING_TAX)),
      instance_id: r.instance_id,
      method_id: r.method_id,
      meta_data: [{ key: "Elementy", value: c.items.map((i) => `${byId.get(i.productId)!.name} &times; ${i.quantity}`).join(", ") }],
      selected: r.rate_id === selected,
    }));
  };

  const cartJson = (c: CartState): StoreCart & Record<string, unknown> => {
    const pct = c.coupons.reduce((s, code) => s + COUPONS[code]!.amount, 0) / 100;
    let itemsNet = 0, itemsTax = 0, discNet = 0, discTax = 0, deposits = 0, itemsGross = 0;
    const items: StoreCartItem[] = c.items.map((i) => {
      const p = byId.get(i.productId)!;
      const parent = p.parent ? byId.get(p.parent)! : undefined;
      const unit = priceOf(p).price;
      const gross = unit * i.quantity;
      const sub = net(gross, p.taxRate);
      const discGross = Math.round(gross * pct);
      const disc = net(discGross, p.taxRate);
      itemsGross += gross;
      itemsNet += sub.net;
      itemsTax += sub.tax;
      discNet += disc.net;
      discTax += disc.tax;
      deposits += Number(p.ecomm?.deposit ?? 0) * i.quantity;
      const json = productJson(p);
      return {
        key: i.key,
        id: p.id,
        type: p.type,
        quantity: i.quantity,
        quantity_limits: { minimum: 1, maximum: 9999, multiple_of: 1, editable: true },
        name: p.name,
        short_description: json.short_description,
        description: json.description,
        sku: json.sku,
        low_stock_remaining: null,
        backorders_allowed: false,
        show_backorder_badge: false,
        sold_individually: false,
        permalink: json.permalink,
        images: (parent?.image ?? p.image) ? [image((parent?.image ?? p.image)!, 100 + (parent?.id ?? p.id))] : [],
        variation: Object.entries(p.type === "variation" ? (p.attrs ?? {}) : {}).map(([t, [v]]) => ({
          raw_attribute: `attribute_${t}`,
          attribute: attrDef(t).name,
          value: attrDef(t).terms.find((x) => x.slug === v)!.name,
        })),
        item_data: [],
        prices: { ...PLN, price: money(unit), regular_price: money(priceOf(p).regular), sale_price: money(unit), price_range: null, raw_prices: { precision: 6, price: money(unit * 10000), regular_price: money(priceOf(p).regular * 10000), sale_price: money(unit * 10000) } },
        totals: { ...PLN, line_subtotal: money(sub.net), line_subtotal_tax: money(sub.tax), line_total: money(sub.net - disc.net), line_total_tax: money(sub.tax - disc.tax) },
        catalog_visibility: "visible",
        extensions: {},
      } as StoreCartItem;
    });
    const shippingRates = rates(c, itemsGross);
    const sel = shippingRates.find((r) => r.selected);
    const shipNet = sel ? Number(sel.price) : 0;
    const shipTax = sel ? Number(sel.taxes) : 0;
    const total = itemsNet + itemsTax - discNet - discTax + deposits + shipNet + shipTax;
    const address = { first_name: "", last_name: "", company: "", address_1: "", address_2: "", city: "", state: "", postcode: "", country: "PL", phone: "" };
    return {
      items,
      coupons: c.coupons.map((code) => ({ code, discount_type: COUPONS[code]!.type, totals: { ...PLN, total_discount: money(discNet), total_discount_tax: money(discTax) } })),
      fees: deposits > 0 ? [{ key: "kaucja-za-opakowania", name: "Kaucja za opakowania", totals: { ...PLN, total: money(deposits), total_tax: "0" } }] : [],
      totals: {
        ...PLN,
        total_items: money(itemsNet),
        total_items_tax: money(itemsTax),
        total_fees: money(deposits),
        total_fees_tax: "0",
        total_discount: money(discNet),
        total_discount_tax: money(discTax),
        total_shipping: c.items.length ? money(shipNet) : null,
        total_shipping_tax: c.items.length ? money(shipTax) : null,
        total_price: money(total),
        total_tax: money(itemsTax - discTax + shipTax),
        tax_lines: [],
      },
      shipping_address: { ...address, ...c.customer?.shipping },
      billing_address: { ...address, email: "", ...c.customer?.billing },
      needs_payment: c.items.length > 0,
      needs_shipping: c.items.length > 0,
      payment_requirements: ["products"],
      has_calculated_shipping: c.items.length > 0,
      shipping_rates: c.items.length
        ? [{ package_id: 0, name: "Przesyłka", destination: { address_1: "", address_2: "", city: "", state: "", postcode: "", country: "PL" }, items: items.map((i) => ({ key: i.key, name: i.name, quantity: i.quantity })), shipping_rates: shippingRates }]
        : [],
      items_count: c.items.reduce((n, i) => n + i.quantity, 0),
      items_weight: 0,
      cross_sells: [],
      errors: [],
      payment_methods: ["bacs", "przelewy24"],
      extensions: { ecomm: { deposits_total: money(deposits), shipping_rates: { [LOCKER_RATE]: { requires_pickup_point: true } }, pickup_point_id: c.pickupPointId || null } },
    };
  };

  // ---------------------------------------------------------------------------
  // routing
  // ---------------------------------------------------------------------------

  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=UTF-8", ...headers } });
  const error = (code: string, message: string, status: number, extra: Record<string, unknown> = {}) => json({ code, message, data: { status, ...extra } }, status);

  const listProducts = (q: URLSearchParams, ignoreTaxonomy?: string): ProductDef[] => {
    const type = q.get("type");
    let list = PRODUCTS.filter((p) => (type ? p.type === type : p.type !== "variation"));
    const parents = q.get("parent");
    if (parents) list = list.filter((p) => parents.split(",").map(Number).includes(p.parent ?? -1));
    const slug = q.get("slug");
    if (slug) list = list.filter((p) => slug.split(",").includes(p.slug));
    const include = q.get("include");
    if (include) list = list.filter((p) => include.split(",").map(Number).includes(p.id));
    const category = q.get("category");
    if (category) {
      const wanted = category.split(",");
      list = list.filter((p) => {
        const c = CATEGORIES.find((x) => x.id === p.categoryId);
        return !!c && (wanted.includes(c.slug) || wanted.includes(String(c.id)));
      });
    }
    const search = q.get("search")?.toLowerCase();
    if (search) list = list.filter((p) => p.name.toLowerCase().includes(search));
    const related = q.get("related");
    if (related) {
      const r = byId.get(Number(related));
      list = list.filter((p) => p.id !== r?.id).slice(0, 2);
    }
    const stock = [...q.entries()].filter(([k]) => k.startsWith("stock_status")).map(([, v]) => v);
    if (stock.length) list = list.filter((p) => stock.includes(isInStock(p) ? "instock" : "outofstock"));
    for (let i = 0; q.has(`attributes[${i}][attribute]`); i++) {
      const taxonomy = q.get(`attributes[${i}][attribute]`)!;
      if (taxonomy === ignoreTaxonomy) continue;
      const slugs = (q.get(`attributes[${i}][slug]`) ?? "").split(",");
      list = list.filter((p) => (p.attrs?.[taxonomy] ?? []).some((s) => slugs.includes(s)));
    }
    return list;
  };

  const sortProducts = (list: ProductDef[], q: URLSearchParams): ProductDef[] => {
    const orderby = q.get("orderby") ?? "date";
    const dir = (q.get("order") ?? (orderby === "date" ? "desc" : "asc")) === "desc" ? -1 : 1;
    const out = [...list];
    if (orderby === "include" && q.get("include")) {
      const ids = q.get("include")!.split(",").map(Number);
      return out.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    }
    const key: Record<string, (p: ProductDef) => number | string> = {
      price: (p) => priceOf(p).price,
      title: (p) => p.name,
      date: (p) => p.id,
      id: (p) => p.id,
      menu_order: (p) => PRODUCTS.indexOf(p),
    };
    const f = key[orderby] ?? key["date"]!;
    return out.sort((a, b) => {
      const x = f(a), y = f(b);
      const c = typeof x === "string" ? x.localeCompare(y as string, "pl") : (x as number) - (y as number);
      return c * dir || a.id - b.id;
    });
  };

  const paged = <T>(all: T[], q: URLSearchParams, map: (x: T) => unknown): Response => {
    const perPage = Number(q.get("per_page") ?? 10);
    const page = Number(q.get("page") ?? 1);
    const pages = Math.ceil(all.length / perPage);
    if (page > 1 && page > pages) return error("rest_post_invalid_page_number", "Numer strony jest większy niż liczba stron.", 400);
    return json(all.slice((page - 1) * perPage, page * perPage).map(map), 200, { "X-WP-Total": String(all.length), "X-WP-TotalPages": String(pages) });
  };

  const handle = async (method: string, path: string, q: URLSearchParams, headers: Headers, body: Record<string, unknown>): Promise<Response> => {
    // ---- WP REST content
    if (path === "/wp-json/wp/v2/pages") {
      const pages: WpPost[] = [
        { id: 10, slug: "regulamin", date: "2026-12-01T10:00:00", title: { rendered: "Regulamin" }, content: { rendered: "<p>§1 Postanowienia ogólne.</p>\n<p>Sklep prowadzi Pracownia&nbsp;Las.</p>\n" }, excerpt: { rendered: "" }, featured_media: 0 },
        { id: 11, slug: "polityka-prywatnosci", date: "2026-12-01T10:00:00", title: { rendered: "Polityka prywatności" }, content: { rendered: "<p>Administratorem danych jest Pracownia Las.</p>\n" }, excerpt: { rendered: "" }, featured_media: 0 },
      ];
      return json(pages.filter((p) => !q.get("slug") || p.slug === q.get("slug")));
    }
    if (path === "/wp-json/wp/v2/posts") {
      const posts: WpPost[] = [
        {
          id: 31, slug: "jak-dbac-o-dab", date: "2026-11-20T09:00:00", title: { rendered: "Jak dbać o dąb &#8211; poradnik" },
          content: { rendered: "<p>...</p>" }, excerpt: { rendered: "<p>Olejowosk raz w roku [&hellip;]</p>\n" }, featured_media: 40,
          _embedded: { "wp:featuredmedia": [{ source_url: `${FAKE_BASE_URL}/wp-content/uploads/2026/11/dab.jpg`, alt_text: "Blat dębowy", media_details: { width: 1600, height: 900 } }] },
        },
        { id: 30, slug: "nowa-kolekcja", date: "2026-11-01T09:00:00", title: { rendered: "Nowa kolekcja" }, content: { rendered: "" }, excerpt: { rendered: "<p>Komody Fala.</p>" }, featured_media: 0 },
        { id: 29, slug: "otwarcie-pracowni", date: "2026-10-01T09:00:00", title: { rendered: "Otwarcie pracowni" }, content: { rendered: "" }, excerpt: { rendered: "" }, featured_media: 0 },
      ];
      return json(posts.slice(0, Number(q.get("per_page") ?? 10)));
    }
    if (path === "/wp-json/ecomm/v1/pickup-points") {
      const text = (q.get("q") ?? "").toLowerCase();
      if (q.get("method") !== LOCKER_RATE) return error("ecomm_no_pickup_points", "Ta metoda nie wymaga punktu.", 400);
      return json(text ? FAKE_POINTS.filter((p) => `${p.id} ${p.city} ${p.postcode}`.toLowerCase().includes(text)) : []);
    }
    if (path === "/wp-json/wp/v2/users/me") return error("rest_not_logged_in", "Nie jesteś zalogowany.", 401);
    if (!path.startsWith(STORE)) return error("rest_no_route", "No route was found matching the URL and request method.", 404);
    const route = path.slice(STORE.length);

    // ---- catalogue
    if (method === "GET" && route === "/products") {
      const list = sortProducts(listProducts(q), q);
      return paged(list, q, productJson);
    }
    if (method === "GET" && route === "/products/categories") return paged(CATEGORIES, q, (c) => c);
    if (method === "GET" && route === "/products/attributes") return json(ATTRS.map((a) => ({ id: a.id, name: a.name, taxonomy: a.taxonomy, type: "select", order: "menu_order", has_archives: false, count: a.terms.length })));
    const terms = route.match(/^\/products\/attributes\/(\d+)\/terms$/);
    if (method === "GET" && terms) {
      const a = ATTRS.find((x) => x.id === Number(terms[1]));
      if (!a) return error("woocommerce_rest_taxonomy_invalid", "Atrybut nie istnieje.", 404);
      return json(a.terms.map((t) => ({ ...t, parent: 0, count: PRODUCTS.filter((p) => p.type !== "variation" && p.attrs?.[a.taxonomy]?.includes(t.slug)).length })));
    }
    if (method === "GET" && route === "/products/collection-data") {
      const attributeCounts: { term: number; count: number }[] = [];
      for (let i = 0; q.has(`calculate_attribute_counts[${i}][taxonomy]`); i++) {
        const taxonomy = q.get(`calculate_attribute_counts[${i}][taxonomy]`)!;
        const or = q.get(`calculate_attribute_counts[${i}][query_type]`) === "or";
        const scoped = listProducts(q, or ? taxonomy : undefined);
        for (const t of attrDef(taxonomy).terms) {
          const count = scoped.filter((p) => p.attrs?.[taxonomy]?.includes(t.slug)).length;
          if (count > 0) attributeCounts.push({ term: t.id, count });
        }
      }
      const all = listProducts(q);
      return json({
        price_range: null,
        attribute_counts: attributeCounts.length || q.has("calculate_attribute_counts[0][taxonomy]") ? attributeCounts : null,
        rating_counts: null,
        stock_status_counts:
          q.get("calculate_stock_status_counts") === "true"
            ? [
                { status: "instock", count: String(all.filter(isInStock).length) },
                { status: "outofstock", count: String(all.filter((p) => !isInStock(p)).length) },
                { status: "onbackorder", count: "0" },
              ]
            : null,
        taxonomy_counts: null,
      });
    }

    // ---- cart: unknown token -> fresh cart (as observed on WC 11.3)
    if (route.startsWith("/cart") || route === "/checkout") {
      const token = headers.get("Cart-Token");
      const c = (token && carts.get(token)) || newCart();
      const ok = () => json(cartJson(c), 200, { "Cart-Token": c.token });
      const conflict = (code: string, message: string) => json({ code, message, data: { status: 409, cart: cartJson(c) } }, 409, { "Cart-Token": c.token });
      // Live WC 11.3: a POST with a missing OR unknown Cart-Token falls back to the nonce check -> 401.
      if (method === "POST" && (!token || !carts.has(token))) return error("woocommerce_rest_missing_nonce", "Brak nagłówka Nonce lub Cart-Token.", 401);

      if (method === "GET" && route === "/cart") return ok();
      if (method === "POST" && route === "/cart/add-item") {
        const p = byId.get(Number(body["id"]));
        const qty = Number(body["quantity"] ?? 1);
        if (!p) return error("woocommerce_rest_cart_invalid_product", "Tego produktu nie można dodać do koszyka.", 400);
        if (p.type === "variable") return error("woocommerce_rest_missing_variation_data", "Brakujące dane wariantu: Drewno", 400);
        if (!isInStock(p)) return error("woocommerce_rest_product_out_of_stock", `Nie możesz dodać „${p.name}" do koszyka, ponieważ produkt jest niedostępny.`, 400);
        const existing = c.items.find((i) => i.productId === p.id);
        if (existing) existing.quantity += qty;
        else c.items.push({ key: `fake-key-${p.id}-${c.token.split("-").pop()}`, productId: p.id, quantity: qty });
        return ok();
      }
      if (method === "POST" && (route === "/cart/update-item" || route === "/cart/remove-item")) {
        const item = c.items.find((i) => i.key === body["key"]);
        if (!item) return conflict("woocommerce_rest_cart_invalid_key", "Produkt w koszyku już nie istnieje lub jest nieprawidłowy.");
        if (route === "/cart/remove-item") c.items = c.items.filter((i) => i !== item);
        else item.quantity = Number(body["quantity"]);
        return ok();
      }
      if (method === "POST" && route === "/cart/apply-coupon") {
        const code = String(body["code"] ?? "").toLowerCase();
        if (!COUPONS[code]) return error("woocommerce_rest_cart_coupon_error", `Kupon „${code}" nie może zostać wykorzystany, ponieważ nie istnieje.`, 400);
        if (c.coupons.includes(code)) return error("woocommerce_rest_cart_coupon_error", `Kupon „${code}" został już wykorzystany.`, 400);
        c.coupons.push(code);
        return ok();
      }
      if (method === "POST" && route === "/cart/select-shipping-rate") {
        const pkg = cartJson(c).shipping_rates.find((p) => p.package_id === Number(body["package_id"]));
        if (!pkg?.shipping_rates.some((r) => r.rate_id === body["rate_id"])) return error("woocommerce_rest_cart_invalid_rate", "Nieprawidłowa metoda wysyłki.", 400);
        c.selectedRate = String(body["rate_id"]);
        return ok();
      }
      if (method === "POST" && route === "/cart/update-customer") {
        c.customer = { billing: (body["billing_address"] ?? {}) as Record<string, string>, shipping: (body["shipping_address"] ?? {}) as Record<string, string> };
        return ok();
      }
      if (method === "POST" && route === "/cart/extensions") {
        if (body["namespace"] !== "ecomm") return error("woocommerce_rest_cart_extensions_error", "Nieznana przestrzeń nazw.", 400);
        c.pickupPointId = String((body["data"] as Record<string, unknown>)?.["pickup_point_id"] ?? "");
        return ok();
      }
      if (method === "POST" && route === "/checkout") {
        if (c.items.length === 0) return conflict("woocommerce_rest_cart_empty", "Nie możesz złożyć zamówienia, koszyk jest pusty.");
        const point = String(((body["extensions"] as Record<string, Record<string, unknown>> | undefined)?.["ecomm"]?.["pickup_point_id"]) ?? c.pickupPointId ?? "");
        if (rates(c, 0).find((r) => r.selected)?.rate_id === LOCKER_RATE && !FAKE_POINTS.some((p) => p.id === point)) {
          return error("ecomm_pickup_point_required", "Wybierz paczkomat.", 400);
        }
        const pm = String(body["payment_method"] ?? "");
        if (!["bacs", "przelewy24"].includes(pm)) return error("woocommerce_rest_checkout_invalid_payment_method", "Wybrana metoda płatności jest nieprawidłowa.", 400);
        orderSeq += 1;
        const total = cartJson(c).totals.total_price;
        orders.push({ id: orderSeq, paymentMethod: pm, extensions: body["extensions"], total });
        const key = `wc_order_fake${orderSeq}`;
        const redirect = pm === "bacs" ? `${FAKE_BASE_URL}/checkout/order-received/${orderSeq}/?key=${key}` : `https://sandbox.przelewy24.pl/trnRequest/FAKE-${orderSeq}`;
        carts.delete(c.token);
        return json({
          order_id: orderSeq,
          status: pm === "bacs" ? "on-hold" : "pending",
          order_key: key,
          order_number: String(orderSeq),
          customer_note: "",
          customer_id: 0,
          billing_address: body["billing_address"],
          shipping_address: body["shipping_address"],
          payment_method: pm,
          payment_result: { payment_status: "success", payment_details: [{ key: "result", value: "success" }, { key: "redirect", value: redirect }], redirect_url: redirect },
          extensions: {},
        });
      }
    }
    return error("rest_no_route", "No route was found matching the URL and request method.", 404);
  };

  return {
    calls,
    orders,
    fetch: async (input: string, init?: RequestInit) => {
      const url = new URL(input);
      const method = (init?.method ?? "GET").toUpperCase();
      calls.push(`${method} ${url.pathname}${url.search}`);
      const headers = new Headers(init?.headers);
      const body = typeof init?.body === "string" && init.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};
      if (url.origin !== FAKE_BASE_URL) return new Response("unknown host", { status: 502 });
      return handle(method, url.pathname.replace(/\/+$/, ""), url.searchParams, headers, body);
    },
  };
}
