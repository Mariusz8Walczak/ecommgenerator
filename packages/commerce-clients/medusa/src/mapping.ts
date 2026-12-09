/**
 * Pure mapping from Medusa v2 Store API payloads to storefront-kit domain types.
 * No I/O here - everything is unit-testable with plain JSON.
 *
 * Money: Medusa v2 sends decimal MAJOR units (19.9 = 19,90 zł) as JSON numbers (BigNumber serialised).
 * storefront-kit Money is integer minor units with 2 decimals (formatMoney divides by 100), so every amount
 * goes through `decimalToMinor`, which shifts the decimal point on the string form - never `x * 100` on floats.
 */
import type {
  Cart,
  CartLine,
  Category,
  Image,
  Money,
  OptionValue,
  OrderSummary,
  PaymentMethod,
  PickupPoint,
  Product,
  ProductAttribute,
  ProductBadge,
  ProductOption,
  ProductSpec,
  ProductSummary,
  ShippingMethod,
  UnitPrice,
  Variant,
} from "@ecomm/storefront-kit";
import type {
  Decimal,
  MedusaCart,
  MedusaCategory,
  MedusaImage,
  MedusaLineItem,
  MedusaOption,
  MedusaOrder,
  MedusaPickupPoint,
  MedusaProduct,
  MedusaShippingMethodLine,
  MedusaShippingOption,
  MedusaTaxLine,
  MedusaVariant,
  Metadata,
} from "./store-api-types.js";

export type OptionDisplay = ProductOption["display"];

export interface MappingConfig {
  locale: string;
  /** Option/facet code (slugified option title) -> display. */
  optionDisplay: Record<string, OptionDisplay>;
  /** Shipping option `provider_id`s that need a pickup point when the option's metadata says nothing. */
  pickupPointProviderIds: string[];
  /** Payment provider id -> label/kind override (Store API returns ids only). */
  paymentMethods: Record<string, { label?: string; kind?: PaymentMethod["kind"] }>;
  defaultImageSize: { width: number; height: number };
}

export const DEFAULT_MAPPING: MappingConfig = {
  locale: "pl-PL",
  optionDisplay: { kolor: "swatch", color: "swatch", colour: "swatch" },
  pickupPointProviderIds: [],
  paymentMethods: {},
  defaultImageSize: { width: 1200, height: 1200 },
};

// ---------------------------------------------------------------------------
// money - decimal-safe
// ---------------------------------------------------------------------------

const DECIMAL = /^([+-])?(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i;

/**
 * Decimal (number or string, major units) -> integer scaled by 10^scale, rounded half away from zero.
 * Works on the decimal string (`String(19.9)` = "19.9"), so 19.9 -> 1990 and 1.005 -> 101 exactly.
 * null / undefined / "" / garbage -> 0.
 */
export function decimalToScaled(value: Decimal | null | undefined, scale: number): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number" && !Number.isFinite(value)) return 0;
  const m = DECIMAL.exec(String(value).trim());
  if (!m || (!m[2] && !m[3])) return 0;
  const negative = m[1] === "-";
  const intPart = m[2] ?? "";
  const frac = m[3] ?? "";
  const digits = (intPart + frac).replace(/^0+(?=\d)/, "") || "0";
  // position of the decimal point inside `digits` after scaling
  const lead = (intPart + frac).length - digits.length;
  const point = intPart.length - lead + Number(m[4] ?? 0) + scale;
  let whole: string;
  let rest: string;
  if (point <= 0) {
    whole = "0";
    rest = "0".repeat(-point) + digits;
  } else if (point >= digits.length) {
    whole = digits + "0".repeat(point - digits.length);
    rest = "";
  } else {
    whole = digits.slice(0, point);
    rest = digits.slice(point);
  }
  let n = Number(whole);
  if (rest && rest.charCodeAt(0) >= 53 /* "5" */) n += 1;
  return negative && n !== 0 ? -n : n;
}

/** Major-unit decimal -> grosze. */
export function decimalToMinor(value: Decimal | null | undefined): number {
  return decimalToScaled(value, 2);
}

export function toMoney(amount: Decimal | null | undefined, currencyCode: string): Money {
  return { amount: decimalToMinor(amount), currency: currencyCode.toUpperCase() };
}

/**
 * Gross minor units of a price that may be net: Medusa says per line/method whether `amount` includes tax.
 * Tax-inclusive (PL B2C default) -> as is; otherwise net x (100 + sum of tax rates) / 100, rounded once.
 */
export function grossMinor(amount: Decimal | null | undefined, isTaxInclusive: boolean | undefined, taxLines: MedusaTaxLine[] | undefined): number {
  const rate = (taxLines ?? []).reduce((s, t) => s + (Number(t.rate) || 0), 0);
  if (isTaxInclusive !== false || rate === 0) return decimalToMinor(amount);
  // 6 decimals of the net amount keep the product exact enough before the single rounding step
  const micro = decimalToScaled(amount, 6);
  return Math.round((micro * (100 + rate)) / 100 / 10_000);
}

// ---------------------------------------------------------------------------
// metadata (admin UI stores everything as strings - parse leniently)
// ---------------------------------------------------------------------------

export function meta(m: Metadata | undefined, key: string): unknown {
  const v = m?.[key];
  if (typeof v === "string") {
    const t = v.trim();
    if (/^[[{]/.test(t)) {
      try {
        return JSON.parse(t) as unknown;
      } catch {
        return v;
      }
    }
  }
  return v;
}

/** Integer minor units from metadata (number or numeric string); undefined when absent/invalid. */
export function metaMinor(m: Metadata | undefined, key: string): number | undefined {
  const v = meta(m, key);
  if (v === null || v === undefined || v === "") return undefined;
  if (typeof v !== "number" && typeof v !== "string") return undefined;
  if (!DECIMAL.test(String(v).trim())) return undefined;
  return decimalToScaled(v, 0);
}

export function metaBool(m: Metadata | undefined, key: string): boolean | undefined {
  const v = meta(m, key);
  if (v === true || v === "true" || v === 1 || v === "1") return true;
  if (v === false || v === "false" || v === 0 || v === "0") return false;
  return undefined;
}

function metaStrings(m: Metadata | undefined, key: string): string[] {
  const v = meta(m, key);
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  if (typeof v === "string") return v.split(",").map((s) => s.trim()).filter(Boolean);
  return [];
}

// ---------------------------------------------------------------------------
// text
// ---------------------------------------------------------------------------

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

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…" };

/** Medusa descriptions are plain text, but imports often carry HTML: normalise to paragraphs split by a blank line. */
export function toPlainText(s: string | null | undefined): string {
  if (!s) return "";
  const text = s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|ul|ol|blockquote)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#\d+|[a-z]+);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m)));
  return text
    .split(/\n{2,}/)
    .map((p) => p.replace(/[ \t\r\f\v]+/g, " ").replace(/ *\n */g, "\n").trim())
    .filter(Boolean)
    .join("\n\n");
}

// ---------------------------------------------------------------------------
// catalogue
// ---------------------------------------------------------------------------

export function toCategory(c: MedusaCategory, productCount: number): Category {
  const out: Category = { id: c.id, slug: c.handle, name: c.name, productCount };
  const description = toPlainText(c.description);
  if (description) out.description = description;
  const image = meta(c.metadata, "ecomm_image");
  if (typeof image === "string" && image) out.image = { src: image, alt: c.name, ...DEFAULT_MAPPING.defaultImageSize };
  if (c.parent_category_id) out.parentId = c.parent_category_id;
  return out;
}

export function toImage(img: Pick<MedusaImage, "url" | "metadata">, alt: string, size = DEFAULT_MAPPING.defaultImageSize): Image {
  const w = metaMinor(img.metadata ?? null, "width");
  const h = metaMinor(img.metadata ?? null, "height");
  const altText = meta(img.metadata ?? null, "alt");
  return {
    src: img.url,
    alt: typeof altText === "string" && altText ? altText : alt,
    width: w && w > 0 ? w : size.width,
    height: h && h > 0 ? h : size.height,
  };
}

function imagesOf(p: MedusaProduct, cfg: MappingConfig): Image[] {
  const imgs = [...(p.images ?? [])].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  if (imgs.length === 0 && p.thumbnail) return [toImage({ url: p.thumbnail }, p.title, cfg.defaultImageSize)];
  return imgs.map((i) => toImage(i, p.title, cfg.defaultImageSize));
}

/** Medusa creates "Default option" / "Default option value" for products without options. */
function isDefaultOption(o: MedusaOption): boolean {
  return o.title === "Default option" && (o.values ?? []).every((v) => v.value === "Default option value");
}

export function optionCode(o: Pick<MedusaOption, "title">): string {
  return slugify(o.title) || o.title;
}

export function optionValueCode(value: string): string {
  return slugify(value) || value;
}

type Swatches = Record<string, Record<string, string>>;
const CSS_COLOR = /^(#[0-9a-f]{3,8}|rgb|hsl|oklch)/i;

function toOption(o: MedusaOption, swatches: Swatches, cfg: MappingConfig): ProductOption {
  const code = optionCode(o);
  const display = cfg.optionDisplay[code] ?? "button";
  return {
    code,
    label: o.title,
    display,
    values: (o.values ?? []).map((v) => {
      const value = optionValueCode(v.value);
      const out: OptionValue = { value, label: v.value };
      const sw = swatches[code]?.[value];
      if (display === "swatch" && sw && CSS_COLOR.test(sw)) out.swatch = sw;
      return out;
    }),
  };
}

function swatchesOf(p: MedusaProduct): Swatches {
  const v = meta(p.metadata, "ecomm_swatches");
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Swatches) : {};
}

/** Variant is purchasable now: no inventory management, backorders allowed, or stock > 0. Without a price - never. */
export function variantInStock(v: MedusaVariant): boolean {
  if (!v.calculated_price || v.calculated_price.calculated_amount === null || v.calculated_price.calculated_amount === undefined) return false;
  if (v.manage_inventory === false || v.allow_backorder === true) return true;
  // inventory_quantity is absent when the field was not requested: treat as available (backend validates on add)
  return v.inventory_quantity === undefined || v.inventory_quantity === null ? true : v.inventory_quantity > 0;
}

interface VariantPrices {
  price: Money;
  compareAtPrice?: Money;
}

/** Gross price when the request had region_id + country_code (`*_with_tax`), else the plain calculated amount. */
export function variantPrices(v: MedusaVariant, fallbackCurrency: string): VariantPrices {
  const cp = v.calculated_price;
  const currency = (cp?.currency_code ?? fallbackCurrency).toUpperCase();
  if (!cp) return { price: { amount: 0, currency } };
  const price = decimalToMinor(cp.calculated_amount_with_tax ?? cp.calculated_amount);
  const original = decimalToMinor(cp.original_amount_with_tax ?? cp.original_amount);
  const out: VariantPrices = { price: { amount: price, currency } };
  if (original > price) out.compareAtPrice = { amount: original, currency };
  return out;
}

function unitPriceOf(m: Metadata | undefined, currency: string): UnitPrice | undefined {
  const v = meta(m, "ecomm_unit_price");
  if (!v || typeof v !== "object") return undefined;
  const { price, unit } = v as { price?: unknown; unit?: unknown };
  const amount = metaMinor({ price }, "price");
  return amount !== undefined && typeof unit === "string" ? { price: { amount, currency }, unit } : undefined;
}

export function toVariant(v: MedusaVariant, codeByOptionId: Map<string, string>, fallbackCurrency: string): Variant {
  const { price, compareAtPrice } = variantPrices(v, fallbackCurrency);
  const options: Record<string, string> = {};
  for (const o of v.options ?? []) {
    const code = o.option_id ? codeByOptionId.get(o.option_id) : undefined;
    if (code) options[code] = optionValueCode(o.value);
  }
  const out: Variant = { id: v.id, sku: v.sku ?? "", options, price, inStock: variantInStock(v) };
  if (compareAtPrice) out.compareAtPrice = compareAtPrice;
  const low = metaMinor(v.metadata, "ecomm_lowest_price_30d");
  if (low !== undefined && compareAtPrice) out.lowestPrice30d = { amount: low, currency: price.currency };
  const deposit = metaMinor(v.metadata, "ecomm_deposit");
  if (deposit !== undefined && deposit > 0) out.deposit = { amount: deposit, currency: price.currency };
  const unit = unitPriceOf(v.metadata, price.currency);
  if (unit) out.unitPrice = unit;
  const lead = metaMinor(v.metadata, "ecomm_lead_time_days");
  if (lead !== undefined) out.leadTimeDays = lead;
  return out;
}

const BADGES: ProductBadge[] = ["new", "sale", "bestseller", "made-to-order", "seasonal", "chilled"];

function badgesOf(p: MedusaProduct, variants: Variant[]): ProductBadge[] {
  const out = new Set<ProductBadge>();
  if (variants.some((v) => v.compareAtPrice)) out.add("sale");
  for (const b of metaStrings(p.metadata, "ecomm_badges")) if ((BADGES as string[]).includes(b)) out.add(b as ProductBadge);
  return BADGES.filter((b) => out.has(b));
}

function productOptions(p: MedusaProduct): MedusaOption[] {
  return (p.options ?? []).filter((o) => !isDefaultOption(o));
}

function variantsOf(p: MedusaProduct, currency: string): Variant[] {
  const codeByOptionId = new Map(productOptions(p).map((o) => [o.id, optionCode(o)]));
  return (p.variants ?? []).map((v) => toVariant(v, codeByOptionId, currency));
}

/** Cheapest purchasable variant (falls back to the cheapest of all) - the listing price. */
function headlineVariant(variants: Variant[]): Variant | undefined {
  const pool = variants.some((v) => v.inStock) ? variants.filter((v) => v.inStock) : variants;
  return [...pool].sort((a, b) => a.price.amount - b.price.amount)[0];
}

/** Listing price of a product in minor units (used for price sorting and the price facet). */
export function listingPrice(p: MedusaProduct, currency: string): number {
  return headlineVariant(variantsOf(p, currency))?.price.amount ?? 0;
}

export function attributesOf(p: MedusaProduct, pl = true): ProductAttribute[] {
  const out: ProductAttribute[] = [];
  if (p.collection) out.push({ code: "kolekcja", label: pl ? "Kolekcja" : "Collection", value: p.collection.handle, valueLabel: p.collection.title });
  if (p.type) out.push({ code: "typ", label: pl ? "Typ" : "Type", value: slugify(p.type.value), valueLabel: p.type.value });
  if (p.material) out.push({ code: "material", label: pl ? "Materiał" : "Material", value: slugify(p.material), valueLabel: p.material });
  return out;
}

function subtitleOf(p: MedusaProduct): string | undefined {
  const s = meta(p.metadata, "ecomm_subtitle");
  if (typeof s === "string" && s) return s;
  return p.subtitle || p.collection?.title || undefined;
}

export function toSummary(p: MedusaProduct, currency: string, cfg: MappingConfig = DEFAULT_MAPPING): ProductSummary {
  const variants = variantsOf(p, currency);
  const head = headlineVariant(variants);
  const swatchOpt = productOptions(p).find((o) => (cfg.optionDisplay[optionCode(o)] ?? "button") === "swatch");
  const s: ProductSummary = {
    id: p.id,
    slug: p.handle,
    name: p.title,
    images: imagesOf(p, cfg).slice(0, 2),
    price: head?.price ?? { amount: 0, currency: currency.toUpperCase() },
    badges: badgesOf(p, variants),
    swatches: swatchOpt ? toOption(swatchOpt, swatchesOf(p), cfg).values : [],
    inStock: variants.some((v) => v.inStock),
  };
  if (head?.compareAtPrice) s.compareAtPrice = head.compareAtPrice;
  if (head?.lowestPrice30d) s.lowestPrice30d = head.lowestPrice30d;
  if (head?.unitPrice) s.unitPrice = head.unitPrice;
  if (variants.length === 1 && variants[0]!.inStock) s.quickAddVariantId = variants[0]!.id;
  const subtitle = subtitleOf(p);
  if (subtitle) s.subtitle = subtitle;
  return s;
}

export function toProduct(p: MedusaProduct, relatedIds: string[], currency: string, cfg: MappingConfig = DEFAULT_MAPPING): Product {
  const variants = variantsOf(p, currency);
  const swatches = swatchesOf(p);
  const specsRaw = meta(p.metadata, "ecomm_specs");
  const specs: ProductSpec[] = Array.isArray(specsRaw)
    ? specsRaw.filter((x): x is ProductSpec => !!x && typeof x === "object" && typeof (x as ProductSpec).label === "string" && typeof (x as ProductSpec).value === "string")
    : [];
  const summary = meta(p.metadata, "ecomm_summary");
  const out: Product = {
    id: p.id,
    slug: p.handle,
    name: p.title,
    summary: typeof summary === "string" ? summary : (p.subtitle ?? ""),
    description: toPlainText(p.description),
    categoryIds: (p.categories ?? []).map((c) => c.id),
    images: imagesOf(p, cfg),
    options: productOptions(p).map((o) => toOption(o, swatches, cfg)),
    variants: variants.length > 0 ? variants : [{ id: p.id, sku: "", options: {}, price: { amount: 0, currency: currency.toUpperCase() }, inStock: false }],
    badges: badgesOf(p, variants),
    specs,
    relatedIds,
  };
  const attributes = attributesOf(p, cfg.locale.startsWith("pl"));
  if (attributes.length > 0) out.attributes = attributes;
  return out;
}

// ---------------------------------------------------------------------------
// cart
// ---------------------------------------------------------------------------

/** Line items our backend adds for returnable-container deposits (README "Kontrakt rozszerzeń"). */
export function isDepositLine(it: MedusaLineItem): boolean {
  return meta(it.metadata, "ecomm_kind") === "deposit";
}

function optionsLabel(it: MedusaLineItem): string {
  const t = it.variant_title?.trim() ?? "";
  if (!t || /^default( variant)?$/i.test(t) || t === it.product_title) return "";
  return t.split(" / ").join(", ");
}

export function toCartLine(it: MedusaLineItem, currency: string, cfg: MappingConfig = DEFAULT_MAPPING): CartLine {
  const unit = grossMinor(it.unit_price, it.is_tax_inclusive, it.tax_lines);
  const line: CartLine = {
    id: it.id,
    productId: it.product_id ?? "",
    variantId: it.variant_id ?? "",
    slug: it.product_handle ?? "",
    name: it.product_title ?? it.title,
    optionsLabel: optionsLabel(it),
    quantity: it.quantity,
    unitPrice: { amount: unit, currency },
    total: { amount: unit * it.quantity, currency },
  };
  if (it.thumbnail) line.image = toImage({ url: it.thumbnail }, line.name, cfg.defaultImageSize);
  return line;
}

function shippingMethodGross(m: MedusaShippingMethodLine): number {
  return grossMinor(m.amount, m.is_tax_inclusive, m.tax_lines);
}

/**
 * Medusa cart -> Cart, gross amounts (PL B2C).
 * - lines: unit = gross unit_price (tax added when the line is not tax-inclusive), total = unit x qty;
 * - deposits: lines with metadata.ecomm_kind = "deposit" (not listed as lines);
 * - shipping: `original_shipping_total` (gross before shipping discounts), only once a method is set;
 * - total: Medusa `total` (authoritative); discount = what makes subtotal - discount + shipping + deposits = total,
 *   so promotions on items and on shipping both land in `discount`. Without promotions discount is 0 and
 *   total is the plain sum (absorbs per-line tax rounding of net-priced regions).
 */
export function toCart(c: MedusaCart, cfg: MappingConfig = DEFAULT_MAPPING, freeShippingThreshold?: number): Cart {
  const currency = c.currency_code.toUpperCase();
  const items = c.items ?? [];
  const lines = items.filter((it) => !isDepositLine(it)).map((it) => toCartLine(it, currency, cfg));
  const deposits = items.filter(isDepositLine).reduce((s, it) => s + grossMinor(it.unit_price, it.is_tax_inclusive, it.tax_lines) * it.quantity, 0);
  const subtotal = lines.reduce((s, l) => s + l.total.amount, 0);
  const methods = c.shipping_methods ?? [];
  const shipping =
    methods.length === 0
      ? undefined
      : c.original_shipping_total !== undefined
        ? decimalToMinor(c.original_shipping_total)
        : methods.reduce((s, m) => s + shippingMethodGross(m), 0);
  const promotions = c.promotions ?? [];
  const hasPromotion = promotions.length > 0 || items.some((it) => (it.adjustments ?? []).length > 0);
  const gross = subtotal + (shipping ?? 0) + deposits;
  const discount = hasPromotion ? Math.min(gross, Math.max(0, gross - decimalToMinor(c.total))) : 0;
  const cart: Cart = {
    id: c.id,
    lines,
    itemCount: lines.reduce((s, l) => s + l.quantity, 0),
    subtotal: { amount: subtotal, currency },
    discount: { amount: discount, currency },
    total: { amount: gross - discount, currency },
    couponCodes: promotions.filter((p) => !p.is_automatic && p.code).map((p) => p.code!),
  };
  if (shipping !== undefined) cart.shipping = { amount: shipping, currency };
  if (deposits > 0) cart.deposits = { amount: deposits, currency };
  if (freeShippingThreshold !== undefined) cart.freeShippingThreshold = { amount: freeShippingThreshold, currency };
  return cart;
}

/** Empty, not persisted cart (unknown or completed cart id): nothing is created in the backend for a page view. */
export function emptyCart(currencyCode: string, freeShippingThreshold?: number): Cart {
  const currency = currencyCode.toUpperCase();
  const zero = { amount: 0, currency };
  const cart: Cart = { id: "", lines: [], itemCount: 0, subtotal: zero, discount: { ...zero }, total: { ...zero }, couponCodes: [] };
  if (freeShippingThreshold !== undefined) cart.freeShippingThreshold = { amount: freeShippingThreshold, currency };
  return cart;
}

// ---------------------------------------------------------------------------
// shipping / payment
// ---------------------------------------------------------------------------

function etaDays(m: Metadata | undefined): [number, number] | undefined {
  const v = meta(m, "ecomm_eta_days");
  if (Array.isArray(v) && v.length === 2 && v.every((x) => Number.isInteger(Number(x)))) return [Number(v[0]), Number(v[1])];
  if (typeof v === "string") {
    const r = /^(\d+)\s*-\s*(\d+)$/.exec(v.trim());
    if (r) return [Number(r[1]), Number(r[2])];
  }
  return undefined;
}

export function requiresPickupPoint(o: Pick<MedusaShippingOption, "metadata" | "provider_id">, cfg: MappingConfig = DEFAULT_MAPPING): boolean {
  return (
    metaBool(o.metadata, "ecomm_requires_pickup_point") ??
    metaBool(o.metadata, "requires_pickup_point") ??
    (o.provider_id ? cfg.pickupPointProviderIds.includes(o.provider_id) : false)
  );
}

/** `amount` of a shipping option as listed for a cart; `calculatedAmount` overrides it for price_type "calculated". */
export function toShippingMethod(o: MedusaShippingOption, currency: string, cfg: MappingConfig = DEFAULT_MAPPING, calculatedAmount?: Decimal | null): ShippingMethod {
  const amount = calculatedAmount ?? o.amount ?? o.calculated_price?.calculated_amount ?? 0;
  const m: ShippingMethod = {
    id: o.id,
    label: o.name,
    price: toMoney(amount, currency),
    requiresPickupPoint: requiresPickupPoint(o, cfg),
  };
  const eta = etaDays(o.metadata);
  if (eta) m.etaDays = eta;
  return m;
}

const PAYMENT_DEFAULTS: { test: RegExp; kind: PaymentMethod["kind"]; pl: string; en: string }[] = [
  // Manual provider shipped with Medusa: order is placed, payment captured by hand (bank transfer).
  { test: /^pp_system_default$/, kind: "offline", pl: "Przelew tradycyjny", en: "Bank transfer" },
  { test: /(cod|cash[-_]?on[-_]?delivery)/i, kind: "on-delivery", pl: "Płatność przy odbiorze", en: "Cash on delivery" },
  { test: /(przelewy24|_p24)/i, kind: "redirect", pl: "Przelewy24", en: "Przelewy24" },
  { test: /payu/i, kind: "redirect", pl: "PayU", en: "PayU" },
  { test: /stripe/i, kind: "redirect", pl: "Karta płatnicza", en: "Card" },
];

export function toPaymentMethod(id: string, cfg: MappingConfig = DEFAULT_MAPPING): PaymentMethod {
  const override = cfg.paymentMethods[id];
  const def = PAYMENT_DEFAULTS.find((d) => d.test.test(id));
  const label = override?.label ?? (def ? (cfg.locale.startsWith("pl") ? def.pl : def.en) : id);
  return { id, label, kind: override?.kind ?? def?.kind ?? "redirect" };
}

export function toPickupPoint(p: MedusaPickupPoint): PickupPoint {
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

export function toOrderSummary(o: MedusaOrder): OrderSummary {
  return {
    id: o.id,
    number: o.display_id !== null && o.display_id !== undefined ? String(o.display_id) : o.id,
    placedAt: o.created_at,
    status: o.status,
    total: toMoney(o.total, o.currency_code),
  };
}
