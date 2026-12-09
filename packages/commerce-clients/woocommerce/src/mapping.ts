/**
 * Pure mapping from WooCommerce Store API payloads to storefront-kit domain types.
 * No I/O here - everything is unit-testable with plain JSON.
 */
import type {
  Cart,
  CartLine,
  Category,
  Image,
  Money,
  OptionValue,
  PaymentMethod,
  Product,
  ProductAttribute,
  ProductBadge,
  ProductOption,
  ProductSpec,
  ProductSummary,
  PickupPoint,
  ShippingMethod,
  UnitPrice,
  Variant,
} from "@ecomm/storefront-kit";
import type {
  StoreCart,
  StoreCategory,
  StoreCurrency,
  StoreImage,
  StoreProduct,
  StoreProductAttribute,
  StoreShippingRate,
  WpPost,
} from "./store-api-types.js";

// ---------------------------------------------------------------------------
// extensions.ecomm - data provided by our mu-plugin (see README.md "Kontrakt extensions.ecomm")
// ---------------------------------------------------------------------------

/** `extensions.<namespace>` on a product or variation. Amounts: minor-unit strings like Store API prices. */
export interface EcommProductExtension {
  lowest_price_30d?: string | null;
  deposit?: string | null;
  unit_price?: { price: string; unit: string } | null;
  lead_time_days?: number | null;
  badges?: string[];
  specs?: ProductSpec[];
  subtitle?: string | null;
  /** taxonomy (e.g. "pa_kolor") -> term slug -> CSS colour. */
  swatches?: Record<string, Record<string, string>>;
}

/** `extensions.<namespace>` on a cart item. */
export interface EcommCartItemExtension {
  /** Parent product id for variations (Store API cart items carry only the variation id). */
  product_id?: number;
  product_slug?: string;
  deposit?: string | null;
}

/** `extensions.<namespace>` on the cart. */
export interface EcommCartExtension {
  /** Gross sum of deposits; the mu-plugin also adds it as a cart fee so total_price includes it. */
  deposits_total?: string | null;
  /** Key of the fee that carries deposits (so other fees are not mistaken for deposits). */
  deposits_fee_key?: string | null;
  free_shipping_threshold?: string | null;
  shipping_rates?: Record<string, { requires_pickup_point?: boolean; eta_days?: [number, number] | null }>;
  payment_methods?: Record<string, { label?: string; kind?: PaymentMethod["kind"] }>;
  pickup_point_id?: string | null;
}

export type OptionDisplay = ProductOption["display"];

export interface MappingConfig {
  /** Namespace under `extensions` filled by our mu-plugin. Default "ecomm". */
  namespace: string;
  /** Option/facet code -> display. Codes are taxonomies without the `pa_` prefix. */
  attributeDisplay: Record<string, OptionDisplay>;
  /** Attribute code used as the card subtitle when no brand/subtitle is set. */
  brandAttribute: string;
  /** Rate method ids that need a pickup point (e.g. parcel lockers) when the extension says nothing. */
  pickupPointMethodIds: string[];
  locale: string;
  defaultImageSize: { width: number; height: number };
}

export const DEFAULT_MAPPING: MappingConfig = {
  namespace: "ecomm",
  attributeDisplay: { kolor: "swatch", color: "swatch", colour: "swatch" },
  brandAttribute: "marka",
  pickupPointMethodIds: [],
  locale: "pl-PL",
  defaultImageSize: { width: 1200, height: 1200 },
};

export function ext<T>(extensions: Record<string, unknown> | undefined, namespace: string): T {
  const v = extensions?.[namespace];
  return (v && typeof v === "object" ? v : {}) as T;
}

// ---------------------------------------------------------------------------
// money
// ---------------------------------------------------------------------------

/**
 * Store API amount string -> Money. storefront-kit Money is minor units with 2 decimals
 * (formatMoney divides by 100), so amounts in currencies with another `currency_minor_unit` are rescaled.
 */
export function toMoney(amount: string | number | null | undefined, cur: Pick<StoreCurrency, "currency_code" | "currency_minor_unit">): Money {
  const raw = Number(amount ?? 0);
  const n = Number.isFinite(raw) ? raw : 0;
  const scale = 2 - (cur.currency_minor_unit ?? 2);
  return { amount: Math.round(scale === 0 ? n : n * 10 ** scale), currency: cur.currency_code };
}

function optionalMoney(amount: string | null | undefined, cur: StoreCurrency): Money | undefined {
  if (amount === null || amount === undefined || amount === "") return undefined;
  return toMoney(amount, cur);
}

function sumMoney(cur: StoreCurrency, ...amounts: (string | null | undefined)[]): Money {
  return { amount: amounts.reduce((s, a) => s + toMoney(a, cur).amount, 0), currency: cur.currency_code };
}

// ---------------------------------------------------------------------------
// text
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", times: "×" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** HTML -> plain text with paragraphs separated by a blank line (templates render `body.split("\n\n")`). */
export function htmlToText(html: string): string {
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|ul|ol|blockquote|tr|table)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(text)
    .split(/\n{2,}/)
    .map((p) => p.replace(/[ \t\r\f\v]+/g, " ").replace(/ *\n */g, "\n").trim())
    .filter(Boolean)
    .join("\n\n");
}

export function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// ---------------------------------------------------------------------------
// catalogue
// ---------------------------------------------------------------------------

/** Store API images carry no dimensions; width comes from the srcset entry of `src`, square assumed otherwise. */
export function toImage(img: StoreImage, fallbackAlt: string, size = DEFAULT_MAPPING.defaultImageSize): Image {
  let width = size.width;
  let height = size.height;
  const own = img.srcset
    ?.split(",")
    .map((x) => x.trim().split(/\s+/))
    .find(([url]) => url === img.src);
  const w = own?.[1]?.match(/^(\d+)w$/)?.[1];
  if (w) {
    width = Number(w);
    height = Math.round((width * size.height) / size.width);
  }
  return { src: img.src, alt: img.alt || fallbackAlt, width, height };
}

export function toCategory(c: StoreCategory, size = DEFAULT_MAPPING.defaultImageSize): Category {
  const out: Category = { id: String(c.id), slug: c.slug, name: decodeEntities(c.name), productCount: c.count };
  const description = htmlToText(c.description ?? "");
  if (description) out.description = description;
  if (c.image) out.image = toImage(c.image, c.name, size);
  if (c.parent) out.parentId = String(c.parent);
  return out;
}

/** Facet/option code of an attribute: taxonomy without `pa_`, or the slugified label for custom attributes. */
export function attributeCode(a: Pick<StoreProductAttribute, "taxonomy" | "name">): string {
  return a.taxonomy ? a.taxonomy.replace(/^pa_/, "") : slugify(a.name);
}

export function attributeTaxonomy(code: string): string {
  return code.startsWith("pa_") ? code : `pa_${code}`;
}

const CSS_COLOR = /^(#[0-9a-f]{3,8}|rgb|hsl|oklch)/i;

function toOption(a: StoreProductAttribute, swatches: Record<string, string> | undefined, cfg: MappingConfig): ProductOption {
  const code = attributeCode(a);
  const display = cfg.attributeDisplay[code] ?? "button";
  return {
    code,
    label: decodeEntities(a.name),
    display,
    values: a.terms.map((t) => {
      const v: OptionValue = { value: t.slug || slugify(t.name), label: decodeEntities(t.name) };
      const sw = swatches?.[t.slug];
      if (display === "swatch" && sw && CSS_COLOR.test(sw)) v.swatch = sw;
      return v;
    }),
  };
}

function compareAt(p: Pick<StoreProduct, "on_sale" | "prices">): Money | undefined {
  const price = toMoney(p.prices.price, p.prices);
  const regular = toMoney(p.prices.regular_price, p.prices);
  return p.on_sale && regular.amount > price.amount ? regular : undefined;
}

const BADGES: ProductBadge[] = ["new", "sale", "bestseller", "made-to-order", "seasonal", "chilled"];

function badgesOf(p: StoreProduct, e: EcommProductExtension): ProductBadge[] {
  const out = new Set<ProductBadge>();
  if (p.on_sale) out.add("sale");
  for (const b of e.badges ?? []) if ((BADGES as string[]).includes(b)) out.add(b as ProductBadge);
  return BADGES.filter((b) => out.has(b));
}

function unitPriceOf(e: EcommProductExtension, cur: StoreCurrency): UnitPrice | undefined {
  return e.unit_price ? { price: toMoney(e.unit_price.price, cur), unit: e.unit_price.unit } : undefined;
}

function ratingOf(p: StoreProduct): { average: number; count: number } | undefined {
  return p.review_count > 0 ? { average: Number(p.average_rating) || 0, count: p.review_count } : undefined;
}

function subtitleOf(p: StoreProduct, e: EcommProductExtension, cfg: MappingConfig): string | undefined {
  if (e.subtitle) return e.subtitle;
  if (p.brands?.[0]) return decodeEntities(p.brands[0].name);
  const brand = p.attributes.find((a) => attributeCode(a) === cfg.brandAttribute);
  return brand?.terms[0] ? decodeEntities(brand.terms[0].name) : undefined;
}

/** Listing card from a list response (no variation requests: price is the variable product's min price). */
export function toSummary(p: StoreProduct, cfg: MappingConfig = DEFAULT_MAPPING): ProductSummary {
  const e = ext<EcommProductExtension>(p.extensions, cfg.namespace);
  const swatchAttr = p.attributes.find((a) => a.has_variations && (cfg.attributeDisplay[attributeCode(a)] ?? "button") === "swatch");
  const s: ProductSummary = {
    id: String(p.id),
    slug: p.slug,
    name: decodeEntities(p.name),
    images: p.images.slice(0, 2).map((i) => toImage(i, decodeEntities(p.name), cfg.defaultImageSize)),
    price: toMoney(p.prices.price, p.prices),
    badges: badgesOf(p, e),
    swatches: swatchAttr ? toOption(swatchAttr, swatchAttr.taxonomy ? e.swatches?.[swatchAttr.taxonomy] : undefined, cfg).values : [],
    inStock: p.is_in_stock,
  };
  const cmp = compareAt(p);
  if (cmp) s.compareAtPrice = cmp;
  const low = optionalMoney(e.lowest_price_30d, p.prices);
  if (low) s.lowestPrice30d = low;
  const unit = unitPriceOf(e, p.prices);
  if (unit) s.unitPrice = unit;
  if (p.type === "simple" && p.is_in_stock && p.is_purchasable) s.quickAddVariantId = String(p.id);
  const subtitle = subtitleOf(p, e, cfg);
  if (subtitle) s.subtitle = subtitle;
  const rating = ratingOf(p);
  if (rating) s.rating = rating;
  return s;
}

function toVariant(v: StoreProduct, options: Record<string, string>, parentExt: EcommProductExtension, cfg: MappingConfig): Variant {
  const e = { ...parentExt, ...ext<EcommProductExtension>(v.extensions, cfg.namespace) };
  const out: Variant = { id: String(v.id), sku: v.sku, options, price: toMoney(v.prices.price, v.prices), inStock: v.is_in_stock && v.is_purchasable };
  const cmp = compareAt(v);
  if (cmp) out.compareAtPrice = cmp;
  const low = optionalMoney(e.lowest_price_30d, v.prices);
  if (low) out.lowestPrice30d = low;
  const deposit = optionalMoney(e.deposit, v.prices);
  if (deposit && deposit.amount > 0) out.deposit = deposit;
  const unit = unitPriceOf(e, v.prices);
  if (unit) out.unitPrice = unit;
  if (typeof e.lead_time_days === "number") out.leadTimeDays = e.lead_time_days;
  return out;
}

/**
 * Full product. `variations` are the Store API product objects of type "variation" (GET /products?type=variation&parent=<id>);
 * the parent's `variations[].attributes` (label + term slug) tell which option values each variation pins.
 */
export function toProduct(p: StoreProduct, variations: StoreProduct[], relatedIds: string[], cfg: MappingConfig = DEFAULT_MAPPING): Product {
  const e = ext<EcommProductExtension>(p.extensions, cfg.namespace);
  const name = decodeEntities(p.name);
  const variantAttrs = p.attributes.filter((a) => a.has_variations);
  const options = p.type === "variable" ? variantAttrs.map((a) => toOption(a, a.taxonomy ? e.swatches?.[a.taxonomy] : undefined, cfg)) : [];
  const byLabel = new Map(variantAttrs.map((a) => [decodeEntities(a.name), attributeCode(a)]));
  const variationById = new Map(variations.map((v) => [v.id, v]));

  let variants: Variant[];
  if (p.type === "variable") {
    variants = [];
    for (const ref of p.variations) {
      const v = variationById.get(ref.id);
      if (!v) continue;
      const opts: Record<string, string> = {};
      for (const a of ref.attributes) {
        const code = byLabel.get(decodeEntities(a.name));
        if (code && a.value) opts[code] = a.value;
      }
      variants.push(toVariant(v, opts, e, cfg));
    }
  } else {
    variants = [toVariant(p, {}, {}, cfg)];
  }
  // Variable product without loaded variations is still renderable: one unpurchasable placeholder at min price.
  if (variants.length === 0) variants = [{ ...toVariant(p, {}, e, cfg), inStock: false }];

  const attributes: ProductAttribute[] = p.attributes
    .filter((a) => !a.has_variations || p.type !== "variable")
    .flatMap((a) => a.terms.map((t) => ({ code: attributeCode(a), label: decodeEntities(a.name), value: t.slug || slugify(t.name), valueLabel: decodeEntities(t.name) })));

  const out: Product = {
    id: String(p.id),
    slug: p.slug,
    name,
    summary: htmlToText(p.short_description ?? ""),
    description: htmlToText(p.description ?? ""),
    categoryIds: p.categories.map((c) => String(c.id)),
    images: p.images.map((i) => toImage(i, name, cfg.defaultImageSize)),
    options,
    variants,
    badges: badgesOf(p, e),
    specs: e.specs ?? [],
    relatedIds,
  };
  const rating = ratingOf(p);
  if (rating) out.rating = rating;
  if (attributes.length > 0) out.attributes = attributes;
  return out;
}

// ---------------------------------------------------------------------------
// cart
// ---------------------------------------------------------------------------

function lastPathSegment(url: string): string {
  try {
    return new URL(url).pathname.split("/").filter(Boolean).pop() ?? "";
  } catch {
    return "";
  }
}

/**
 * Store API cart -> Cart. Amounts are shown gross (PL B2C): every cart-level figure is `x + x_tax`.
 * `total` is Store API `total_price` (authoritative); deposits come from extensions.ecomm and are
 * carried as a fee by the mu-plugin, so total = subtotal - discount + shipping + deposits holds.
 */
export function toCart(c: StoreCart, cartToken: string, cfg: MappingConfig = DEFAULT_MAPPING): Cart {
  const cur = c.totals;
  const e = ext<EcommCartExtension>(c.extensions, cfg.namespace);
  const lines: CartLine[] = c.items.map((it) => {
    const ie = ext<EcommCartItemExtension>(it.extensions, cfg.namespace);
    const unitPrice = toMoney(it.prices.price, it.prices);
    const line: CartLine = {
      id: it.key,
      productId: String(ie.product_id ?? it.id),
      variantId: String(it.id),
      slug: ie.product_slug ?? lastPathSegment(it.permalink),
      name: decodeEntities(it.name),
      optionsLabel: it.variation.map((v) => decodeEntities(v.value)).join(", "),
      quantity: it.quantity,
      unitPrice,
      total: sumMoney(it.totals, it.totals.line_subtotal, it.totals.line_subtotal_tax),
    };
    if (it.images[0]) line.image = toImage(it.images[0], line.name, cfg.defaultImageSize);
    return line;
  });
  const selectedRate = c.shipping_rates.flatMap((p) => p.shipping_rates).some((r) => r.selected);
  const cart: Cart = {
    id: cartToken,
    lines,
    itemCount: c.items_count,
    subtotal: sumMoney(cur, cur.total_items, cur.total_items_tax),
    discount: sumMoney(cur, cur.total_discount, cur.total_discount_tax),
    total: toMoney(cur.total_price, cur),
    couponCodes: c.coupons.map((x) => x.code),
  };
  if (c.needs_shipping && selectedRate && cur.total_shipping !== null) cart.shipping = sumMoney(cur, cur.total_shipping, cur.total_shipping_tax);
  const deposits = optionalMoney(e.deposits_total, cur);
  if (deposits && deposits.amount > 0) cart.deposits = deposits;
  const threshold = optionalMoney(e.free_shipping_threshold, cur);
  if (threshold) cart.freeShippingThreshold = threshold;
  return cart;
}

export function toShippingMethod(r: StoreShippingRate, e: EcommCartExtension, cfg: MappingConfig = DEFAULT_MAPPING): ShippingMethod {
  const meta = e.shipping_rates?.[r.rate_id];
  const m: ShippingMethod = {
    id: r.rate_id,
    label: decodeEntities(r.name),
    price: sumMoney(r, r.price, r.taxes),
    requiresPickupPoint: meta?.requires_pickup_point ?? cfg.pickupPointMethodIds.includes(r.method_id),
  };
  if (meta?.eta_days) m.etaDays = meta.eta_days;
  return m;
}

const PAYMENT_DEFAULTS: Record<string, { kind: PaymentMethod["kind"]; pl: string; en: string }> = {
  bacs: { kind: "offline", pl: "Przelew tradycyjny", en: "Bank transfer" },
  cheque: { kind: "offline", pl: "Czek", en: "Cheque" },
  cod: { kind: "on-delivery", pl: "Płatność przy odbiorze", en: "Cash on delivery" },
  // Factory mu-plugin gateway (backend/mu-plugins/ecomm-p24.php): Store API returns a P24 trnRequest redirect.
  ecomm_p24: { kind: "redirect", pl: "Przelewy24", en: "Przelewy24" },
  // Factory mu-plugin gateway (backend/mu-plugins/ecomm-payu.php): Store API returns the PayU redirectUri.
  ecomm_payu: { kind: "redirect", pl: "PayU", en: "PayU" },
};

export function toPaymentMethod(id: string, e: EcommCartExtension, cfg: MappingConfig = DEFAULT_MAPPING): PaymentMethod {
  const meta = e.payment_methods?.[id];
  const def = PAYMENT_DEFAULTS[id];
  const label = meta?.label ?? (def ? (cfg.locale.startsWith("pl") ? def.pl : def.en) : id);
  return { id, label, kind: meta?.kind ?? def?.kind ?? "redirect" };
}

// ---------------------------------------------------------------------------
// content
// ---------------------------------------------------------------------------

export function toPostImage(p: WpPost): Image | undefined {
  const m = p._embedded?.["wp:featuredmedia"]?.[0];
  if (!m?.source_url) return undefined;
  return {
    src: m.source_url,
    alt: m.alt_text || decodeEntities(p.title.rendered),
    width: m.media_details?.width ?? DEFAULT_MAPPING.defaultImageSize.width,
    height: m.media_details?.height ?? DEFAULT_MAPPING.defaultImageSize.height,
  };
}

/** One point from GET /wp-json/ecomm/v1/pickup-points (our mu-plugin's normalised shape). */
export interface WooPickupPoint {
  id: string;
  name: string;
  street: string;
  postcode: string;
  city: string;
  description?: string | null;
  open_247?: boolean;
}

export function toPickupPoint(p: WooPickupPoint): PickupPoint {
  return {
    id: p.id,
    name: p.name,
    street: p.street,
    postcode: p.postcode,
    city: p.city,
    ...(p.description ? { description: p.description } : {}),
    open247: p.open_247 === true,
  };
}
