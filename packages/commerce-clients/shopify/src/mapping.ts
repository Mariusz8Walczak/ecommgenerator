/**
 * Storefront API payloads -> storefront-kit domain types. Pure functions, no I/O.
 * Money: Storefront API sends `MoneyV2.amount` as a decimal string ("199.0"); `decimalToMinor` shifts the decimal
 * point on the string - never `x * 100` on floats.
 */
import type {
  Cart,
  CartLine,
  Category,
  ContentPage,
  Facet,
  FacetValue,
  FoodInfo,
  Image,
  Money,
  OptionValue,
  Post,
  Product,
  ProductAttribute,
  ProductCompliance,
  ProductBadge,
  ProductOption,
  ProductSpec,
  ProductSummary,
  UnitPrice,
  Variant,
} from "@ecomm/storefront-kit";
import { SHOPIFY_METAFIELDS } from "./metafields.js";
import type {
  SfArticle,
  SfCart,
  SfCollection,
  SfFilter,
  SfImage,
  SfMetafield,
  SfMoney,
  SfOption,
  SfPage,
  SfProduct,
  SfProductCard,
  SfVariantCard,
} from "./storefront-api-types.js";

export interface MappingConfig {
  /** BCP 47 locale for built-in labels ("pl-PL" -> Polish). */
  locale: string;
  /** Code of the availability facet (same as mock/Woo/Medusa). */
  availabilityFacetCode: string;
}

export const DEFAULT_MAPPING: MappingConfig = { locale: "pl-PL", availabilityFacetCode: "dostepnosc" };

const pl = (cfg: MappingConfig) => cfg.locale.toLowerCase().startsWith("pl");

// ---------------------------------------------------------------------------
// money
// ---------------------------------------------------------------------------

/** "199.9" -> 19990, "-0.5" -> -50, "1.005" -> 101 (half away from zero on the 3rd decimal). String-only math. */
export function decimalToMinor(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const s = String(value).trim();
  const m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m) throw new Error(`Not a decimal amount: ${s}`);
  const sign = m[1] === "-" ? -1 : 1;
  const int = m[2] || "0";
  const frac = (m[3] ?? "").padEnd(3, "0");
  let minor = Number(int) * 100 + Number(frac.slice(0, 2));
  if (Number(frac[2]) >= 5) minor += 1;
  return minor === 0 ? 0 : sign * minor;
}

/** Minor units -> decimal string for inputs (price filters): 19990 -> "199.90". */
export function minorToDecimal(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(Math.round(minor));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function toMoney(m: SfMoney): Money {
  return { amount: decimalToMinor(m.amount), currency: m.currencyCode.toUpperCase() };
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const PL_MAP: Record<string, string> = { ł: "l", Ł: "l" };

/** "Kolor drewna" -> "kolor-drewna", "Dąb" -> "dab". */
export function slugify(s: string): string {
  return s
    .replace(/[łŁ]/g, (c) => PL_MAP[c] ?? c)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", ndash: "–", mdash: "—" };

/** HTML (descriptionHtml, page body) -> plain text with "\n\n" between blocks (templates render paragraphs). */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return "";
  return html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|ul|ol|blockquote|section|article)>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
      if (e[0] === "#") return String.fromCodePoint(e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return ENTITIES[e.toLowerCase()] ?? all;
    })
    .split(/\n{2,}/)
    .map((p) => p.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim())
    .filter(Boolean)
    .join("\n\n");
}

export function toImage(img: SfImage | null | undefined, fallbackAlt: string): Image | undefined {
  if (!img?.url) return undefined;
  return { src: img.url, alt: img.altText ?? fallbackAlt, width: img.width ?? 0, height: img.height ?? 0 };
}

/** Value of a metafield from a `metafields(identifiers:)` list (entries are null when unset / not exposed). */
export function metafield(list: (SfMetafield | null)[] | undefined, def: { namespace: string; key: string }): string | undefined {
  const m = list?.find((x) => x && x.namespace === def.namespace && x.key === def.key);
  return m && m.value !== "" ? m.value : undefined;
}

function metaInt(list: (SfMetafield | null)[] | undefined, def: { namespace: string; key: string }): number | undefined {
  const v = metafield(list, def);
  if (v === undefined || !/^-?\d+$/.test(v.trim())) return undefined;
  return Number(v.trim());
}

function metaJson<T>(list: (SfMetafield | null)[] | undefined, def: { namespace: string; key: string }): T | undefined {
  const v = metafield(list, def);
  if (v === undefined) return undefined;
  try {
    return JSON.parse(v) as T;
  } catch {
    return undefined;
  }
}

/**
 * Amount in minor units for `currency`: a bare integer (single-currency shops: read in the price currency) or a
 * JSON map `{"EUR": 12900, "USD": 13900}` (Shopify Markets). Other currencies / malformed values -> undefined.
 */
export function metaMinorFor(list: (SfMetafield | null)[] | undefined, def: { namespace: string; key: string }, currency: string): number | undefined {
  const v = metafield(list, def)?.trim();
  if (v === undefined) return undefined;
  if (/^-?\d+$/.test(v)) return Number(v);
  try {
    const obj = JSON.parse(v) as unknown;
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return undefined;
    const hit = Object.entries(obj as Record<string, unknown>).find(([k]) => k.toUpperCase() === currency.toUpperCase())?.[1];
    const n = typeof hit === "string" && /^-?\d+$/.test(hit.trim()) ? Number(hit) : hit;
    return typeof n === "number" && Number.isInteger(n) ? n : undefined;
  } catch {
    return undefined;
  }
}

const UNIT_LABELS: Record<string, string> = { M2: "m²", M3: "m³", ITEM: "szt.", FLOZ: "fl oz" };

/** Variant.unitPrice + unitPriceMeasurement (Shopify native, PL/EU unit pricing) -> UnitPrice ("kg", "100 g"). */
export function toUnitPrice(v: SfVariantCard): UnitPrice | undefined {
  if (!v.unitPrice || !v.unitPriceMeasurement?.referenceUnit) return undefined;
  const unit = UNIT_LABELS[v.unitPriceMeasurement.referenceUnit] ?? v.unitPriceMeasurement.referenceUnit.toLowerCase();
  const ref = v.unitPriceMeasurement.referenceValue;
  return { price: toMoney(v.unitPrice), unit: ref && ref !== 1 ? `${ref} ${unit}` : unit };
}

// ---------------------------------------------------------------------------
// catalogue
// ---------------------------------------------------------------------------

const BADGES: ProductBadge[] = ["new", "sale", "bestseller", "made-to-order", "seasonal", "chilled"];
/** Option Shopify gives products without variants ("Title" = "Default Title") - hidden. */
const DEFAULT_OPTION = "Title";
const DEFAULT_OPTION_VALUE = "Default Title";
const SWATCH_NAMES = new Set(["kolor", "color", "colour", "barwa"]);

export function toCategory(c: SfCollection, productCount: number): Category {
  const cat: Category = { id: c.id, slug: c.handle, name: c.title, productCount };
  if (c.description) cat.description = c.description;
  const image = toImage(c.image, c.title);
  if (image) cat.image = image;
  return cat;
}

export function toVariantPricing(v: SfVariantCard): Pick<Variant, "price" | "compareAtPrice" | "lowestPrice30d" | "deposit" | "unitPrice" | "leadTimeDays"> {
  const price = toMoney(v.price);
  const out: Pick<Variant, "price" | "compareAtPrice" | "lowestPrice30d" | "deposit" | "unitPrice" | "leadTimeDays"> = { price };
  const compareAt = v.compareAtPrice ? toMoney(v.compareAtPrice) : undefined;
  if (compareAt && compareAt.amount > price.amount) {
    out.compareAtPrice = compareAt;
    // Omnibus: only meaningful next to a promotion.
    const low = metaMinorFor(v.metafields, SHOPIFY_METAFIELDS.lowestPrice30d, price.currency);
    if (low !== undefined) out.lowestPrice30d = { amount: low, currency: price.currency };
  }
  const deposit = metaMinorFor(v.metafields, SHOPIFY_METAFIELDS.deposit, price.currency);
  if (deposit !== undefined && deposit > 0) out.deposit = { amount: deposit, currency: price.currency };
  const unitPrice = toUnitPrice(v);
  if (unitPrice) out.unitPrice = unitPrice;
  const lead = metaInt(v.metafields, SHOPIFY_METAFIELDS.leadTimeDays);
  if (lead !== undefined && lead > 0) out.leadTimeDays = lead;
  return out;
}

function isDefaultOption(options: SfOption[]): boolean {
  return options.length === 1 && options[0]!.name === DEFAULT_OPTION && options[0]!.optionValues.length <= 1 && (options[0]!.optionValues[0]?.name ?? DEFAULT_OPTION_VALUE) === DEFAULT_OPTION_VALUE;
}

export function toOptions(options: SfOption[]): ProductOption[] {
  if (isDefaultOption(options)) return [];
  return options.map((o) => {
    const swatch = o.optionValues.some((v) => v.swatch?.color) || SWATCH_NAMES.has(slugify(o.name));
    return {
      code: slugify(o.name),
      label: o.name,
      display: swatch ? "swatch" : "button",
      values: o.optionValues.map((v) => {
        const out: OptionValue = { value: slugify(v.name), label: v.name };
        if (v.swatch?.color) out.swatch = v.swatch.color;
        return out;
      }),
    };
  });
}

function badgesOf(list: (SfMetafield | null)[] | undefined, onSale: boolean, madeToOrder: boolean): ProductBadge[] {
  const out = new Set<ProductBadge>();
  if (onSale) out.add("sale");
  if (madeToOrder) out.add("made-to-order");
  for (const b of metaJson<unknown[]>(list, SHOPIFY_METAFIELDS.badges) ?? []) if (BADGES.includes(b as ProductBadge)) out.add(b as ProductBadge);
  return BADGES.filter((b) => out.has(b));
}

function ratingOf(list: (SfMetafield | null)[] | undefined): { average: number; count: number } | undefined {
  const r = metaJson<{ value?: string | number }>(list, SHOPIFY_METAFIELDS.rating);
  const count = metaInt(list, SHOPIFY_METAFIELDS.ratingCount);
  const average = Number(r?.value);
  if (!Number.isFinite(average) || !count) return undefined;
  return { average: Math.round(average * 10) / 10, count };
}

function imagesOf(nodes: SfImage[], featured: SfImage | null | undefined, alt: string): Image[] {
  const out: Image[] = [];
  for (const img of featured ? [featured, ...nodes] : nodes) {
    const i = toImage(img, alt);
    if (i && !out.some((x) => x.src === i.src)) out.push(i);
  }
  return out;
}

export function toSummary(p: SfProductCard): ProductSummary {
  const price = toMoney(p.priceRange.minVariantPrice);
  // pricing details come from the cheapest fetched variant (summary loads up to 10)
  const head = [...p.variants.nodes].sort((a, b) => decimalToMinor(a.price.amount) - decimalToMinor(b.price.amount))[0];
  const pricing = head && decimalToMinor(head.price.amount) === price.amount ? toVariantPricing(head) : undefined;
  const swatchOption = toOptions(p.options).find((o) => o.display === "swatch");
  const s: ProductSummary = {
    id: p.id,
    slug: p.handle,
    name: p.title,
    images: imagesOf(p.images.nodes, p.featuredImage, p.title).slice(0, 2),
    price,
    badges: badgesOf(p.metafields, pricing?.compareAtPrice !== undefined, pricing?.leadTimeDays !== undefined),
    swatches: swatchOption?.values ?? [],
    inStock: p.availableForSale,
  };
  if (pricing?.compareAtPrice) s.compareAtPrice = pricing.compareAtPrice;
  if (pricing?.lowestPrice30d) s.lowestPrice30d = pricing.lowestPrice30d;
  if (pricing?.unitPrice) s.unitPrice = pricing.unitPrice;
  const rating = ratingOf(p.metafields);
  if (rating) s.rating = rating;
  if (p.variants.nodes.length === 1 && !p.variants.pageInfo.hasNextPage && p.variants.nodes[0]!.availableForSale) s.quickAddVariantId = p.variants.nodes[0]!.id;
  const subtitle = metafield(p.metafields, SHOPIFY_METAFIELDS.subtitle);
  if (subtitle) s.subtitle = subtitle;
  return s;
}

export function toProduct(p: SfProduct, cfg: MappingConfig = DEFAULT_MAPPING): Product {
  const options = toOptions(p.options);
  const optionNames = new Map(options.map((o) => [o.code, o]));
  const variants: Variant[] = p.variants.nodes.map((v) => {
    const opts: Record<string, string> = {};
    for (const so of v.selectedOptions) {
      const code = slugify(so.name);
      if (optionNames.has(code)) opts[code] = slugify(so.value);
    }
    return { id: v.id, sku: v.sku ?? "", options: opts, inStock: v.availableForSale, ...toVariantPricing(v) };
  });
  const description = htmlToText(p.descriptionHtml);
  const summary = metafield(p.metafields, SHOPIFY_METAFIELDS.summary) ?? firstParagraph(description);
  const specs = (metaJson<unknown[]>(p.metafields, SHOPIFY_METAFIELDS.specs) ?? []).filter(isSpec);
  const attributes: ProductAttribute[] = [];
  if (p.vendor) attributes.push({ code: "marka", label: pl(cfg) ? "Marka" : "Brand", value: slugify(p.vendor), valueLabel: p.vendor });
  if (p.productType) attributes.push({ code: "typ", label: pl(cfg) ? "Typ" : "Type", value: slugify(p.productType), valueLabel: p.productType });
  const product: Product = {
    id: p.id,
    slug: p.handle,
    name: p.title,
    summary,
    description,
    categoryIds: p.collections.nodes.map((c) => c.id),
    images: imagesOf(p.images.nodes, null, p.title),
    options,
    variants,
    badges: badgesOf(p.metafields, variants.some((v) => v.compareAtPrice), variants.some((v) => v.leadTimeDays !== undefined)),
    specs,
    relatedIds: (metaJson<unknown[]>(p.metafields, SHOPIFY_METAFIELDS.related) ?? []).filter((x): x is string => typeof x === "string" && x !== p.id),
  };
  const rating = ratingOf(p.metafields);
  if (rating) product.rating = rating;
  const food = metaJson<FoodInfo>(p.metafields, SHOPIFY_METAFIELDS.foodInfo);
  if (food && typeof food === "object" && typeof food.ingredients === "string") product.foodInfo = food;
  const compliance = toCompliance(metaJson<unknown>(p.metafields, SHOPIFY_METAFIELDS.compliance), p.productType);
  if (compliance) product.compliance = compliance;
  if (attributes.length) product.attributes = attributes;
  return product;
}

/**
 * ecomm.compliance JSON -> ProductCompliance (PRD-014). Only a JSON object is accepted; the catalogue product type
 * falls back to Shopify productType (slugified) so rules matched by type work without repeating it in the metafield.
 */
export function toCompliance(raw: unknown, productType?: string | null): ProductCompliance | undefined {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const c = { ...(raw as ProductCompliance) };
  if (!c.productType && productType) c.productType = slugify(productType);
  return c;
}

function isSpec(x: unknown): x is ProductSpec {
  return typeof x === "object" && x !== null && typeof (x as ProductSpec).label === "string" && typeof (x as ProductSpec).value === "string";
}

function firstParagraph(text: string): string {
  const p = text.split("\n\n")[0] ?? "";
  return p.length > 200 ? `${p.slice(0, 199).trimEnd()}…` : p;
}

// ---------------------------------------------------------------------------
// facets (Storefront API `filters` / `productFilters`)
// ---------------------------------------------------------------------------

/** A facet plus, per facet value, the ProductFilter input Shopify gave for it (to filter by it later). */
export interface ResolvedFacet {
  facet: Facet;
  inputs: Map<string, Record<string, unknown>>;
}

function parseInput(input: string | Record<string, unknown>): Record<string, unknown> | undefined {
  if (typeof input !== "string") return input;
  try {
    return JSON.parse(input) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

/** Stable facet code from the Shopify filter id ("filter.v.option.kolor" -> "kolor"). */
export function facetCode(f: SfFilter, cfg: MappingConfig): string {
  const id = f.id.replace(/^filter\./, "");
  if (id === "v.availability") return cfg.availabilityFacetCode;
  if (id === "p.vendor") return "marka";
  if (id === "p.product_type") return "typ";
  if (id === "p.tag") return "tag";
  const opt = /^v\.option\.(.+)$/.exec(id);
  if (opt) return slugify(opt[1]!);
  const mf = /^[pv]\.m\.[^.]+\.(.+)$/.exec(id);
  if (mf) return slugify(mf[1]!);
  return slugify(id);
}

/**
 * Filters -> facets. Price-range filters are skipped (Shopify gives one min/max range without counts; the template
 * shows buckets - see README "Luki"). Availability keeps only the in-stock value, as on the other platforms.
 */
export function toFacets(filters: SfFilter[], cfg: MappingConfig = DEFAULT_MAPPING): ResolvedFacet[] {
  const out: ResolvedFacet[] = [];
  const codes = new Set<string>();
  for (const f of filters) {
    if (f.type === "PRICE_RANGE") continue;
    let code = facetCode(f, cfg);
    for (let i = 2; codes.has(code); i++) code = `${facetCode(f, cfg)}-${i}`;
    const inputs = new Map<string, Record<string, unknown>>();
    const values: FacetValue[] = [];
    const isAvailability = code === cfg.availabilityFacetCode;
    const swatch = f.presentation === "SWATCH" || f.values.some((v) => v.swatch?.color);
    for (const v of f.values) {
      const input = parseInput(v.input);
      if (!input) continue;
      if (isAvailability && input["available"] !== true) continue;
      let value = isAvailability ? "w-magazynie" : slugify(v.label) || slugify(v.id.split(".").pop() ?? "");
      for (let i = 2; inputs.has(value); i++) value = `${slugify(v.label)}-${i}`;
      inputs.set(value, input);
      const fv: FacetValue = { value, label: isAvailability ? (pl(cfg) ? "Dostępne od ręki" : "In stock") : v.label, count: Math.max(0, Math.trunc(v.count)) };
      if (v.swatch?.color) fv.swatch = v.swatch.color;
      values.push(fv);
    }
    if (values.length === 0) continue;
    codes.add(code);
    out.push({ facet: { code, label: isAvailability ? (pl(cfg) ? "Dostępność" : "Availability") : f.label, type: swatch ? "swatch" : "list", values }, inputs });
  }
  return out;
}

/** Selected facet values -> ProductFilter[] (unknown codes/values are ignored). */
export function toProductFilters(selected: Record<string, string[]> | undefined, facets: ResolvedFacet[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const [code, values] of Object.entries(selected ?? {})) {
    const f = facets.find((x) => x.facet.code === code);
    if (!f) continue;
    for (const v of values) {
      const input = f.inputs.get(v);
      if (input) out.push(input);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// cart
// ---------------------------------------------------------------------------

export function emptyCart(currency: string): Cart {
  const zero = { amount: 0, currency: currency.toUpperCase() };
  return { id: "", lines: [], itemCount: 0, subtotal: zero, discount: { ...zero }, total: { ...zero }, couponCodes: [] };
}

/**
 * - line: unitPrice = cost.amountPerQuantity (before discounts), total = unitPrice x quantity;
 * - subtotal = sum of line totals; discount = subtotal - cost.totalAmount (line + order discounts, never < 0);
 * - total = subtotal - discount. Shipping is chosen in Shopify checkout, so it is never in our cart. Deposits are not
 *   charged by Shopify checkout (README "Luki"), so `deposits` stays unset.
 * - When a market adds tax on top (tax-exclusive prices) totalAmount > subtotal: we show the subtotal and the tax
 *   appears in Shopify checkout.
 */
export function toCart(c: SfCart): Cart {
  const currency = c.cost.totalAmount.currencyCode.toUpperCase();
  const lines: CartLine[] = c.lines.nodes
    .filter((l) => l.merchandise?.id && l.merchandise.product)
    .map((l) => {
      const unitPrice = toMoney(l.cost.amountPerQuantity);
      const m = l.merchandise;
      const product = m.product!;
      const line: CartLine = {
        id: l.id,
        productId: product.id,
        variantId: m.id!,
        slug: product.handle,
        name: product.title,
        optionsLabel: (m.selectedOptions ?? []).filter((o) => !(o.name === DEFAULT_OPTION && o.value === DEFAULT_OPTION_VALUE)).map((o) => o.value).join(" / "),
        quantity: l.quantity,
        unitPrice,
        total: { amount: unitPrice.amount * l.quantity, currency: unitPrice.currency },
      };
      const image = toImage(m.image ?? product.featuredImage, product.title);
      if (image) line.image = image;
      return line;
    });
  const subtotal = lines.reduce((s, l) => s + l.total.amount, 0);
  const shopifyTotal = decimalToMinor(c.cost.totalAmount.amount);
  const discount = Math.max(0, subtotal - shopifyTotal);
  return {
    id: c.id,
    lines,
    itemCount: lines.reduce((s, l) => s + l.quantity, 0),
    subtotal: { amount: subtotal, currency },
    discount: { amount: discount, currency },
    total: { amount: subtotal - discount, currency },
    couponCodes: c.discountCodes.filter((d) => d.applicable).map((d) => d.code),
    checkoutUrl: c.checkoutUrl,
  };
}

// ---------------------------------------------------------------------------
// content
// ---------------------------------------------------------------------------

export function toContentPage(p: SfPage): ContentPage {
  return { slug: p.handle, title: p.title, body: htmlToText(p.body) };
}

export function toPost(a: SfArticle): Post {
  const text = a.excerpt?.trim() || firstParagraph(htmlToText(a.contentHtml));
  const post: Post = { slug: a.handle, title: a.title, excerpt: text, publishedAt: a.publishedAt };
  const image = toImage(a.image, a.title);
  if (image) post.image = image;
  return post;
}
