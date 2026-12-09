/**
 * In-memory Shopify Storefront API (GraphQL) for offline tests.
 *
 * Unlike a canned-response fake, this one EXECUTES the documents the client sends (graphql-js) against a schema
 * subset copied from the Storefront API reference (2026-10: objects Product, ProductVariant, Collection, Filter,
 * FilterValue, Cart, CartLine(Cost), CartCost, CartDiscountCode, CartUserError, Page, Article; inputs ProductFilter,
 * CartInput, CartLineInput, CartLineUpdateInput, CartBuyerIdentityInput; enums ProductSortKeys,
 * ProductCollectionSortKeys, SearchSortKeys, ArticleSortKeys, ProductRecommendationIntent; query productRecommendations). A misspelt field, a wrong argument type, a missing
 * variable or an undeclared enum value fails the same way it would against Shopify (GraphQL `errors`).
 *
 * Behaviour mirrored from Shopify: auth headers (401 with a string `errors` body), cursor pagination with
 * `first` <= 250 required, opaque cursors, facets (`filters` / `productFilters`) with JSON `input`, OR within a
 * filter group / AND across groups, money as decimal strings ("2490.0", "7.9"), cart line merging per merchandise,
 * discount codes listed with `applicable`, unknown/converted carts -> null, userErrors with `field` paths.
 */
import { buildSchema, graphql, type GraphQLSchema } from "graphql";

export const FAKE_STORE_DOMAIN = "ecomm-fake.myshopify.com";
export const FAKE_API_VERSION = "2026-10";
export const FAKE_TOKEN = "shpat_fake_private_token";
export const FAKE_PUBLIC_TOKEN = "fake_public_token";

const SDL = /* GraphQL */ `
directive @inContext(country: CountryCode, language: LanguageCode) on QUERY | MUTATION

scalar URL
scalar HTML
scalar Decimal
scalar DateTime
scalar JSON
scalar Color

enum CountryCode { PL DE CZ SK LT US GB FR }
enum LanguageCode { PL EN DE CS }
enum CurrencyCode { PLN EUR USD GBP CZK }
enum ProductSortKeys { BEST_SELLING CREATED_AT ID PRICE PRODUCT_TYPE RELEVANCE TITLE UPDATED_AT VENDOR }
enum ProductCollectionSortKeys { BEST_SELLING COLLECTION_DEFAULT CREATED ID MANUAL PRICE RELEVANCE TITLE }
enum SearchSortKeys { PRICE RELEVANCE }
enum SearchType { ARTICLE PAGE PRODUCT }
enum SearchUnavailableProductsType { HIDE LAST SHOW }
enum ArticleSortKeys { AUTHOR BLOG_TITLE CREATED_AT ID PUBLISHED_AT RELEVANCE TITLE UPDATED_AT }
enum FilterType { BOOLEAN LIST PRICE_RANGE }
enum FilterPresentation { IMAGE SWATCH TEXT }
enum UnitPriceMeasurementMeasuredUnit { CL CM G KG L M M2 M3 MG ML MM ITEM }
enum ProductRecommendationIntent { COMPLEMENTARY RELATED }
enum CartErrorCode { INVALID INVALID_MERCHANDISE_LINE LESS_THAN MERCHANDISE_NOT_ENOUGH_STOCK MERCHANDISE_OUT_OF_STOCK INVALID_DISCOUNT_CODE }

interface Node { id: ID! }

type PageInfo { hasNextPage: Boolean! hasPreviousPage: Boolean! startCursor: String endCursor: String }
type MoneyV2 { amount: Decimal! currencyCode: CurrencyCode! }
type Image { id: ID url: URL! altText: String width: Int height: Int }
type ImageConnection { nodes: [Image!]! pageInfo: PageInfo! }
type Metafield { id: ID! namespace: String! key: String! type: String! value: String! }
input HasMetafieldsIdentifier { namespace: String! key: String! }

type ProductOptionValueSwatch { color: Color }
type ProductOptionValue { id: ID! name: String! swatch: ProductOptionValueSwatch }
type ProductOption { id: ID! name: String! optionValues: [ProductOptionValue!]! }
type SelectedOption { name: String! value: String! }
type UnitPriceMeasurement { quantityValue: Float! referenceValue: Int! referenceUnit: UnitPriceMeasurementMeasuredUnit quantityUnit: UnitPriceMeasurementMeasuredUnit }
type ProductPriceRange { minVariantPrice: MoneyV2! maxVariantPrice: MoneyV2! }

type ProductVariant implements Node {
  id: ID!
  title: String!
  sku: String
  availableForSale: Boolean!
  price: MoneyV2!
  compareAtPrice: MoneyV2
  unitPrice: MoneyV2
  unitPriceMeasurement: UnitPriceMeasurement
  selectedOptions: [SelectedOption!]!
  image: Image
  product: Product!
  metafields(identifiers: [HasMetafieldsIdentifier!]!): [Metafield]!
}
type ProductVariantConnection { nodes: [ProductVariant!]! pageInfo: PageInfo! }

type Product implements Node {
  id: ID!
  handle: String!
  title: String!
  vendor: String!
  productType: String!
  tags: [String!]!
  description: String!
  descriptionHtml: HTML!
  availableForSale: Boolean!
  createdAt: DateTime!
  featuredImage: Image
  images(first: Int, after: String): ImageConnection!
  priceRange: ProductPriceRange!
  compareAtPriceRange: ProductPriceRange!
  options(first: Int): [ProductOption!]!
  variants(first: Int, after: String): ProductVariantConnection!
  collections(first: Int, after: String): CollectionConnection!
  metafields(identifiers: [HasMetafieldsIdentifier!]!): [Metafield]!
}
type ProductEdge { cursor: String! node: Product! }

input PriceRangeFilter { min: Float max: Float }
input VariantOptionFilter { name: String! value: String! }
input MetafieldFilter { namespace: String! key: String! value: String! }
input ProductFilter {
  available: Boolean
  price: PriceRangeFilter
  productMetafield: MetafieldFilter
  productType: String
  productVendor: String
  tag: String
  variantMetafield: MetafieldFilter
  variantOption: VariantOptionFilter
}
type Swatch { color: Color }
type FilterValue { id: String! label: String! count: Int! input: JSON! swatch: Swatch }
type Filter { id: String! label: String! type: FilterType! presentation: FilterPresentation values: [FilterValue!]! }

type ProductConnection { edges: [ProductEdge!]! nodes: [Product!]! pageInfo: PageInfo! filters: [Filter!]! }

type Collection implements Node {
  id: ID!
  handle: String!
  title: String!
  description: String!
  image: Image
  products(first: Int, after: String, last: Int, before: String, sortKey: ProductCollectionSortKeys = COLLECTION_DEFAULT, reverse: Boolean = false, filters: [ProductFilter!]): ProductConnection!
}
type CollectionConnection { nodes: [Collection!]! pageInfo: PageInfo! }

type Page implements Node { id: ID! handle: String! title: String! body: HTML! bodySummary: String! }
type Article implements Node { id: ID! handle: String! title: String! excerpt: String excerptHtml: HTML contentHtml: HTML! publishedAt: DateTime! image: Image }
type ArticleConnection { nodes: [Article!]! pageInfo: PageInfo! }

union SearchResultItem = Article | Page | Product
type SearchResultItemEdge { cursor: String! node: SearchResultItem! }
type SearchResultItemConnection { edges: [SearchResultItemEdge!]! nodes: [SearchResultItem!]! pageInfo: PageInfo! productFilters: [Filter!]! totalCount: Int! }

union Merchandise = ProductVariant
type CartLineCost { amountPerQuantity: MoneyV2! compareAtAmountPerQuantity: MoneyV2 subtotalAmount: MoneyV2! totalAmount: MoneyV2! }
interface BaseCartLine { id: ID! quantity: Int! cost: CartLineCost! merchandise: Merchandise! }
type CartLine implements BaseCartLine & Node { id: ID! quantity: Int! cost: CartLineCost! merchandise: Merchandise! }
type BaseCartLineConnection { nodes: [BaseCartLine!]! pageInfo: PageInfo! }
type CartCost { checkoutChargeAmount: MoneyV2! subtotalAmount: MoneyV2! subtotalAmountEstimated: Boolean! totalAmount: MoneyV2! totalAmountEstimated: Boolean! }
type CartDiscountCode { code: String! applicable: Boolean! }
type CartBuyerIdentity { email: String phone: String countryCode: CountryCode }
type Cart implements Node {
  id: ID!
  checkoutUrl: URL!
  totalQuantity: Int!
  cost: CartCost!
  discountCodes: [CartDiscountCode!]!
  buyerIdentity: CartBuyerIdentity!
  lines(first: Int, after: String): BaseCartLineConnection!
}

input CartLineInput { merchandiseId: ID! quantity: Int }
input CartLineUpdateInput { id: ID! quantity: Int merchandiseId: ID }
input CartBuyerIdentityInput { email: String phone: String countryCode: CountryCode }
input CartInput { lines: [CartLineInput!] buyerIdentity: CartBuyerIdentityInput discountCodes: [String!] note: String }
type CartUserError { field: [String!] message: String! code: CartErrorCode }
type CartWarning { message: String! target: ID! }
type CartCreatePayload { cart: Cart userErrors: [CartUserError!]! warnings: [CartWarning!]! }
type CartLinesAddPayload { cart: Cart userErrors: [CartUserError!]! warnings: [CartWarning!]! }
type CartLinesUpdatePayload { cart: Cart userErrors: [CartUserError!]! warnings: [CartWarning!]! }
type CartLinesRemovePayload { cart: Cart userErrors: [CartUserError!]! warnings: [CartWarning!]! }
type CartDiscountCodesUpdatePayload { cart: Cart userErrors: [CartUserError!]! warnings: [CartWarning!]! }
type CartBuyerIdentityUpdatePayload { cart: Cart userErrors: [CartUserError!]! warnings: [CartWarning!]! }

type Query {
  collections(first: Int, after: String): CollectionConnection!
  collection(handle: String, id: ID): Collection
  products(first: Int, after: String, last: Int, before: String, sortKey: ProductSortKeys = ID, reverse: Boolean = false, query: String): ProductConnection!
  search(query: String!, first: Int, after: String, last: Int, before: String, sortKey: SearchSortKeys = RELEVANCE, reverse: Boolean = false, types: [SearchType!], productFilters: [ProductFilter!], unavailableProducts: SearchUnavailableProductsType): SearchResultItemConnection!
  product(handle: String, id: ID): Product
  productRecommendations(intent: ProductRecommendationIntent = RELATED, productHandle: String, productId: ID): [Product!]
  nodes(ids: [ID!]!): [Node]!
  cart(id: ID!): Cart
  page(handle: String, id: ID): Page
  articles(first: Int, after: String, sortKey: ArticleSortKeys = ID, reverse: Boolean = false, query: String): ArticleConnection!
}

type Mutation {
  cartCreate(input: CartInput): CartCreatePayload
  cartLinesAdd(cartId: ID!, lines: [CartLineInput!]!): CartLinesAddPayload
  cartLinesUpdate(cartId: ID!, lines: [CartLineUpdateInput!]!): CartLinesUpdatePayload
  cartLinesRemove(cartId: ID!, lineIds: [ID!]!): CartLinesRemovePayload
  cartDiscountCodesUpdate(cartId: ID!, discountCodes: [String!]!): CartDiscountCodesUpdatePayload
  cartBuyerIdentityUpdate(cartId: ID!, buyerIdentity: CartBuyerIdentityInput!): CartBuyerIdentityUpdatePayload
}
`;

let schemaCache: GraphQLSchema | undefined;
const schema = () => (schemaCache ??= buildSchema(SDL));

// ---------------------------------------------------------------------------
// fixtures
// ---------------------------------------------------------------------------

interface FxVariant {
  n: number;
  options: [string, string][];
  price: number; // grosze
  compareAt?: number;
  available: boolean;
  sku: string;
  unit?: { price: number; ref: number; unit: string };
  meta?: Record<string, string>; // "ecomm.key" -> value
}

interface FxProduct {
  n: number;
  handle: string;
  title: string;
  vendor: string;
  type: string;
  tags: string[];
  html: string;
  createdAt: string;
  collections: string[];
  options: { name: string; values: { name: string; color?: string }[] }[];
  variants: FxVariant[];
  images: string[];
  meta?: Record<string, string>;
}

const IMG = (name: string) => `https://cdn.shopify.com/s/files/1/0000/0001/files/${name}.jpg`;
const BR = "Pracownia Las";

export const FIXTURE_PRODUCTS: FxProduct[] = [
  {
    n: 1001, handle: "stol-debowy", title: "Stół dębowy Pień", vendor: BR, type: "Stół", tags: ["dab", "jadalnia"], createdAt: "2026-09-01T10:00:00Z",
    html: "<p>Stół z litego dębu, olejowany.</p><p>Wymiary 160 × 90 cm.</p>", collections: ["stoly"],
    options: [{ name: "Title", values: [{ name: "Default Title" }] }],
    variants: [{ n: 2001, options: [["Title", "Default Title"]], price: 249000, compareAt: 299000, available: true, sku: "ST-PIEN", meta: { "ecomm.lowest_price_30d": '{"PLN":259000,"EUR":59900}' } }],
    images: ["stol-1", "stol-2"],
    meta: {
      "ecomm.badges": '["bestseller"]', "ecomm.specs": '[{"label":"Wymiary","value":"160 × 90 cm"}]', "ecomm.summary": "Lity dąb, olejowany.",
      // PRD-013: written by the co-purchase job; 1004 is sold out and must be filtered out
      "ecomm.also_bought": '["gid://shopify/Product/1002","gid://shopify/Product/1004","gid://shopify/Product/1006"]',
    },
  },
  {
    n: 1002, handle: "krzeslo-luk", title: "Krzesło Łuk", vendor: BR, type: "Krzesło", tags: ["jadalnia"], createdAt: "2026-10-01T10:00:00Z",
    html: "<p>Gięte oparcie, siedzisko z&nbsp;tkaniny.</p>", collections: ["krzesla"],
    options: [{ name: "Drewno", values: [{ name: "Dąb" }, { name: "Orzech" }] }],
    variants: [
      { n: 2002, options: [["Drewno", "Dąb"]], price: 89000, available: true, sku: "KR-LUK-DAB" },
      { n: 2003, options: [["Drewno", "Orzech"]], price: 99000, available: true, sku: "KR-LUK-ORZ" },
    ],
    images: ["krzeslo-luk"],
    meta: {
      "ecomm.related": '["gid://shopify/Product/1001","gid://shopify/Product/1006"]',
      "ecomm.pairs_with": '["gid://shopify/Product/1001"]',
      // compatibility attributes for the rule-engine test (a "charger" in fake terms; the rule set is passed by the test)
      "ecomm.compatibility": '{"type":"charger","connector":"usb-c","maxW":65,"usbPd":true}',
    },
  },
  {
    n: 1003, handle: "komoda-fala", title: "Komoda Fala", vendor: "Studio Fala", type: "Komoda", tags: ["sypialnia"], createdAt: "2026-08-15T10:00:00Z",
    html: "<p>Fronty frezowane w fale.</p>", collections: ["komody"],
    options: [{ name: "Kolor", values: [{ name: "Biały", color: "#f4f1ea" }, { name: "Grafit", color: "#3b3d40" }] }],
    variants: [
      { n: 2004, options: [["Kolor", "Biały"]], price: 189000, available: true, sku: "KO-FALA-B", meta: { "ecomm.lead_time_days": "21" } },
      { n: 2005, options: [["Kolor", "Grafit"]], price: 189000, available: false, sku: "KO-FALA-G", meta: { "ecomm.lead_time_days": "21" } },
    ],
    images: ["komoda-fala"],
    meta: {
      "reviews.rating": '{"value":"4.5","scale_min":"1.0","scale_max":"5.0"}', "reviews.rating_count": "2", "ecomm.subtitle": "Studio Fala",
      "ecomm.compatibility": '{"chargerIncluded":false,"minW":30,"usbPd":true}',
    },
  },
  {
    n: 1004, handle: "lampa-kula", title: "Lampa Kula", vendor: BR, type: "Lampa", tags: ["oswietlenie"], createdAt: "2026-07-01T10:00:00Z",
    html: "<p>Szklany klosz.</p>", collections: ["lampy"],
    options: [{ name: "Title", values: [{ name: "Default Title" }] }],
    variants: [{ n: 2006, options: [["Title", "Default Title"]], price: 34999, available: false, sku: "LA-KULA" }],
    images: ["lampa-kula"],
  },
  {
    n: 1005, handle: "sok-jablkowy-750", title: "Sok jabłkowy 750 ml", vendor: "Tłocznia Sad", type: "Napój", tags: ["napoje"], createdAt: "2026-11-01T10:00:00Z",
    html: "<p>Tłoczony, niefiltrowany.</p>", collections: ["napoje"],
    options: [{ name: "Title", values: [{ name: "Default Title" }] }],
    variants: [{ n: 2007, options: [["Title", "Default Title"]], price: 790, available: true, sku: "SOK-750", unit: { price: 1053, ref: 1, unit: "L" }, meta: { "ecomm.deposit": "100" } }],
    images: ["sok"],
    meta: {
      "ecomm.food_info": JSON.stringify({ ingredients: "Jabłka 100%", allergens: [], nutritionBasis: "100 ml", nutrition: [{ label: "Energia", value: "190 kJ / 45 kcal" }], netQuantity: "750 ml", storage: "Po otwarciu w lodówce", producer: "Tłocznia Sad, Grójec" }),
    },
  },
  {
    n: 1006, handle: "krzeslo-proste", title: "Krzesło Proste", vendor: BR, type: "Krzesło", tags: ["jadalnia"], createdAt: "2026-11-20T10:00:00Z",
    html: "<p>Proste, sztaplowane.</p>", collections: ["krzesla"],
    options: [{ name: "Title", values: [{ name: "Default Title" }] }],
    variants: [{ n: 2008, options: [["Title", "Default Title"]], price: 45000, available: true, sku: "KR-PROSTE" }],
    images: ["krzeslo-proste"],
    meta: { "ecomm.badges": '["new","unknown-badge"]', "ecomm.compatibility": '{"type":"charger","connector":"usb-c","maxW":20,"usbPd":true}' },
  },
];

export const FIXTURE_COLLECTIONS = [
  { n: 501, handle: "stoly", title: "Stoły", description: "Stoły z litego drewna." },
  { n: 502, handle: "krzesla", title: "Krzesła", description: "" },
  { n: 503, handle: "komody", title: "Komody", description: "" },
  { n: 504, handle: "lampy", title: "Lampy", description: "" },
  { n: 505, handle: "napoje", title: "Napoje", description: "" },
];

const PAGES = [{ handle: "regulamin", title: "Regulamin", body: "<h2>§1 Postanowienia ogólne</h2><p>Sklep prowadzi Pracownia Las &amp; Spółka.</p>" }];
const ARTICLES = [
  { handle: "jak-dbac-o-dab", title: "Jak dbać o dąb", excerpt: null, contentHtml: "<p>Olejuj raz w roku.</p><p>Więcej…</p>", publishedAt: "2026-11-20T09:00:00Z", image: IMG("dab") },
  { handle: "nowa-kolekcja", title: "Nowa kolekcja", excerpt: "Krzesło Proste już w sklepie.", contentHtml: "<p>…</p>", publishedAt: "2026-11-25T09:00:00Z", image: null },
  { handle: "stara-notka", title: "Stara notka", excerpt: "Archiwum.", contentHtml: "<p>…</p>", publishedAt: "2025-01-01T09:00:00Z", image: null },
];

/**
 * productRecommendations: COMPLEMENTARY is merchant-configured (Search & Discovery) - modelled as a fixed map;
 * RELATED = other products sharing a tag, in fixture order (Shopify mixes sales data and similarity).
 */
const COMPLEMENTARY: Record<number, number[]> = { 1001: [1004, 1002], 1006: [1001] };

/** Discount code -> percent off the order (case-insensitive, like Shopify). */
const DISCOUNTS: Record<string, number> = { witaj10: 10 };

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const CURRENCY = "PLN";
/** Shopify-style decimal: 249000 -> "2490.0", 790 -> "7.9", 1053 -> "10.53". */
export function shopifyDecimal(minor: number): string {
  const int = Math.trunc(minor / 100);
  const cents = Math.abs(minor % 100);
  const sign = minor < 0 && int === 0 ? "-" : "";
  return `${sign}${int}.${cents === 0 ? "0" : String(cents).padStart(2, "0").replace(/0$/, "")}`;
}
const money = (minor: number) => ({ amount: shopifyDecimal(minor), currencyCode: CURRENCY });
const handleize = (s: string) =>
  s.replace(/[łŁ]/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const gid = (type: string, n: number | string) => `gid://shopify/${type}/${n}`;
const image = (name: string, alt: string | null = null) => ({ url: IMG(name), altText: alt, width: 1600, height: 1200 });

class GqlError extends Error {}

function pageInfo(hasNextPage: boolean, endCursor: string | null, startCursor: string | null, hasPreviousPage = false) {
  return { hasNextPage, hasPreviousPage, startCursor, endCursor };
}

function requireFirst(args: { first?: number | null; last?: number | null }): number {
  if (args.last != null) throw new GqlError("fake: `last`/`before` pagination is not used by the client");
  if (args.first == null) throw new GqlError("you must provide one of first or last");
  if (args.first < 0 || args.first > 250) throw new GqlError("first: must be between 0 and 250");
  return args.first;
}

const encodeCursor = (scope: string, id: string) => Buffer.from(JSON.stringify({ s: scope, id }), "utf8").toString("base64");
function sliceAfter<T extends { id: string }>(items: T[], scope: string, args: { first?: number | null; after?: string | null; last?: number | null }) {
  const first = requireFirst(args);
  let start = 0;
  if (args.after) {
    let decoded: { s?: string; id?: string } = {};
    try {
      decoded = JSON.parse(Buffer.from(args.after, "base64").toString("utf8")) as { s?: string; id?: string };
    } catch {
      throw new GqlError("Invalid cursor");
    }
    if (decoded.s !== scope) throw new GqlError("Invalid cursor for this query");
    const idx = items.findIndex((x) => x.id === decoded.id);
    if (idx < 0) throw new GqlError("Invalid cursor");
    start = idx + 1;
  }
  const slice = items.slice(start, start + first);
  const edges = slice.map((x) => ({ cursor: encodeCursor(scope, x.id), node: x }));
  return {
    edges,
    nodes: slice,
    pageInfo: pageInfo(start + first < items.length, edges.at(-1)?.cursor ?? null, edges[0]?.cursor ?? null, start > 0),
  };
}

// ---------------------------------------------------------------------------
// product graph
// ---------------------------------------------------------------------------

type ProductFilterInput = {
  available?: boolean | null;
  price?: { min?: number | null; max?: number | null } | null;
  productMetafield?: { namespace: string; key: string; value: string } | null;
  variantMetafield?: { namespace: string; key: string; value: string } | null;
  productType?: string | null;
  productVendor?: string | null;
  tag?: string | null;
  variantOption?: { name: string; value: string } | null;
};

function metafieldsOf(meta: Record<string, string> | undefined) {
  return ({ identifiers }: { identifiers: { namespace: string; key: string }[] }) => {
    if (identifiers.length > 250) throw new GqlError("identifiers: at most 250");
    return identifiers.map(({ namespace, key }) => {
      const value = meta?.[`${namespace}.${key}`];
      return value === undefined ? null : { id: gid("Metafield", `${namespace}.${key}`), namespace, key, type: "fake", value };
    });
  };
}

function minPrice(p: FxProduct): number {
  return Math.min(...p.variants.map((v) => v.price));
}

function productAvailable(p: FxProduct): boolean {
  return p.variants.some((v) => v.available);
}

function filterKey(f: ProductFilterInput): string {
  if (f.variantOption) return `option:${f.variantOption.name}`;
  if (f.productMetafield) return `pm:${f.productMetafield.namespace}.${f.productMetafield.key}`;
  if (f.variantMetafield) return `vm:${f.variantMetafield.namespace}.${f.variantMetafield.key}`;
  return Object.keys(f).filter((k) => f[k as keyof ProductFilterInput] != null).join(",");
}

function matchesOne(p: FxProduct, f: ProductFilterInput): boolean {
  if (f.available != null && productAvailable(p) !== f.available) return false;
  if (f.price) {
    const min = minPrice(p) / 100;
    if (f.price.min != null && min < f.price.min) return false;
    if (f.price.max != null && min > f.price.max) return false;
  }
  if (f.productType != null && p.type !== f.productType) return false;
  if (f.productVendor != null && p.vendor !== f.productVendor) return false;
  if (f.tag != null && !p.tags.includes(f.tag)) return false;
  if (f.variantOption && !p.variants.some((v) => v.options.some(([n, val]) => n === f.variantOption!.name && val === f.variantOption!.value))) return false;
  if (f.productMetafield && p.meta?.[`${f.productMetafield.namespace}.${f.productMetafield.key}`] !== f.productMetafield.value) return false;
  if (f.variantMetafield && !p.variants.some((v) => v.meta?.[`${f.variantMetafield!.namespace}.${f.variantMetafield!.key}`] === f.variantMetafield!.value)) return false;
  return true;
}

/** Shopify semantics: values of the same filter are OR-ed, different filters AND-ed. */
function applyFilters(products: FxProduct[], filters: ProductFilterInput[] | null | undefined, skipKey?: string): FxProduct[] {
  const groups = new Map<string, ProductFilterInput[]>();
  for (const f of filters ?? []) {
    const k = filterKey(f);
    if (k === skipKey) continue;
    groups.set(k, [...(groups.get(k) ?? []), f]);
  }
  return products.filter((p) => [...groups.values()].every((g) => g.some((f) => matchesOne(p, f))));
}

function facetFilters(base: FxProduct[], applied: ProductFilterInput[] | null | undefined) {
  const out: unknown[] = [];
  const avail = applyFilters(base, applied, "available");
  out.push({
    id: "filter.v.availability", label: "Dostępność", type: "LIST", presentation: "TEXT",
    values: [
      { id: "filter.v.availability.1", label: "Dostępne", count: avail.filter(productAvailable).length, input: JSON.stringify({ available: true }), swatch: null },
      { id: "filter.v.availability.0", label: "Niedostępne", count: avail.filter((p) => !productAvailable(p)).length, input: JSON.stringify({ available: false }), swatch: null },
    ],
  });
  if (base.length) {
    const prices = base.map(minPrice);
    out.push({
      id: "filter.v.price", label: "Cena", type: "PRICE_RANGE", presentation: null,
      values: [{ id: "filter.v.price", label: "Cena", count: 0, input: JSON.stringify({ price: { min: 0, max: Math.max(...prices) / 100 } }), swatch: null }],
    });
  }
  const optionNames = [...new Set(base.flatMap((p) => p.options.map((o) => o.name)).filter((n) => n !== "Title"))];
  for (const name of optionNames) {
    const scoped = applyFilters(base, applied, `option:${name}`);
    const values = new Map<string, string | undefined>();
    for (const p of base) for (const o of p.options) if (o.name === name) for (const v of o.values) if (!values.has(v.name)) values.set(v.name, v.color);
    const swatch = [...values.values()].some(Boolean);
    out.push({
      id: `filter.v.option.${handleize(name)}`, label: name, type: "LIST", presentation: swatch ? "SWATCH" : "TEXT",
      values: [...values].map(([value, color]) => ({
        id: `filter.v.option.${handleize(name)}.${handleize(value)}`,
        label: value,
        count: scoped.filter((p) => p.variants.some((v) => v.options.some(([n, val]) => n === name && val === value))).length,
        input: JSON.stringify({ variantOption: { name, value } }),
        swatch: color ? { color } : null,
      })),
    });
  }
  const vendors = [...new Set(base.map((p) => p.vendor))];
  const vScoped = applyFilters(base, applied, "productVendor");
  out.push({
    id: "filter.p.vendor", label: "Marka", type: "LIST", presentation: "TEXT",
    values: vendors.map((v) => ({ id: `filter.p.vendor.${handleize(v)}`, label: v, count: vScoped.filter((p) => p.vendor === v).length, input: JSON.stringify({ productVendor: v }), swatch: null })),
  });
  return out;
}

type SortFn = (a: FxProduct, b: FxProduct) => number;
const byFixture: SortFn = (a, b) => FIXTURE_PRODUCTS.indexOf(a) - FIXTURE_PRODUCTS.indexOf(b);
const SORTS: Record<string, SortFn> = {
  ID: (a, b) => a.n - b.n,
  BEST_SELLING: byFixture,
  COLLECTION_DEFAULT: byFixture,
  MANUAL: byFixture,
  RELEVANCE: byFixture,
  PRICE: (a, b) => minPrice(a) - minPrice(b) || a.n - b.n,
  TITLE: (a, b) => a.title.localeCompare(b.title, "pl") || a.n - b.n,
  CREATED_AT: (a, b) => a.createdAt.localeCompare(b.createdAt) || a.n - b.n,
  CREATED: (a, b) => a.createdAt.localeCompare(b.createdAt) || a.n - b.n,
  UPDATED_AT: (a, b) => a.n - b.n,
  PRODUCT_TYPE: (a, b) => a.type.localeCompare(b.type, "pl") || a.n - b.n,
  VENDOR: (a, b) => a.vendor.localeCompare(b.vendor, "pl") || a.n - b.n,
};
function sorted(products: FxProduct[], sortKey: string, reverse: boolean): FxProduct[] {
  const out = [...products].sort(SORTS[sortKey] ?? byFixture);
  return reverse ? out.reverse() : out;
}

export interface FakeStorefrontApi {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  /** Operation names in call order, e.g. ["CartCreate", "Cart"]. */
  calls: string[];
  /** Full log: operation, variables and auth headers. */
  requests: { operationName: string; variables: Record<string, unknown>; headers: Record<string, string>; query: string }[];
  carts: Map<string, FakeCart>;
  /** Simulates a finished Shopify checkout: the cart becomes unreachable (cart(id) -> null). */
  completeCheckout(cartId: string): void;
}

interface FakeCart {
  token: string;
  key: string;
  lines: { id: string; variantN: number; quantity: number }[];
  codes: string[];
  buyer: { email: string | null; phone: string | null; countryCode: string | null };
  completed: boolean;
}

export function createFakeStorefrontApi(): FakeStorefrontApi {
  const carts = new Map<string, FakeCart>();
  let cartSeq = 0;
  let lineSeq = 0;
  const calls: string[] = [];
  const requests: FakeStorefrontApi["requests"] = [];

  const variantIndex = new Map<number, { p: FxProduct; v: FxVariant }>();
  for (const p of FIXTURE_PRODUCTS) for (const v of p.variants) variantIndex.set(v.n, { p, v });

  // --- object graph (functions = fields with arguments; graphql-js default resolver calls them) ---
  const collectionObj = (c: (typeof FIXTURE_COLLECTIONS)[number]): Record<string, unknown> => ({
    __typename: "Collection",
    id: gid("Collection", c.n),
    handle: c.handle,
    title: c.title,
    description: c.description,
    image: c.handle === "stoly" ? image("kolekcja-stoly", "Stoły") : null,
    products: (args: { first?: number; after?: string; last?: number; sortKey: string; reverse: boolean; filters?: ProductFilterInput[] | null }) => {
      const base = FIXTURE_PRODUCTS.filter((p) => p.collections.includes(c.handle));
      const list = sorted(applyFilters(base, args.filters), args.sortKey, args.reverse).map(productObj);
      const scope = `col:${c.handle}:${args.sortKey}:${args.reverse}:${JSON.stringify(args.filters ?? [])}`;
      return { ...sliceAfter(list, scope, args), filters: facetFilters(base, args.filters) };
    },
  });

  const variantObj = (p: FxProduct, v: FxVariant): Record<string, unknown> => ({
    __typename: "ProductVariant",
    id: gid("ProductVariant", v.n),
    title: v.options.map(([, val]) => val).join(" / "),
    sku: v.sku,
    availableForSale: v.available,
    price: money(v.price),
    compareAtPrice: v.compareAt ? money(v.compareAt) : null,
    unitPrice: v.unit ? money(v.unit.price) : null,
    unitPriceMeasurement: v.unit ? { quantityValue: 0.75, referenceValue: v.unit.ref, referenceUnit: v.unit.unit, quantityUnit: v.unit.unit } : null,
    selectedOptions: v.options.map(([name, value]) => ({ name, value })),
    image: null,
    product: () => productObj(p),
    metafields: metafieldsOf(v.meta),
  });

  const productObj = (p: FxProduct): Record<string, unknown> & { id: string } => {
    const min = minPrice(p);
    const max = Math.max(...p.variants.map((v) => v.price));
    const imgs = p.images.map((i) => image(i, null));
    return {
      __typename: "Product",
      id: gid("Product", p.n),
      handle: p.handle,
      title: p.title,
      vendor: p.vendor,
      productType: p.type,
      tags: p.tags,
      description: p.html.replace(/<[^>]+>/g, ""),
      descriptionHtml: p.html,
      availableForSale: productAvailable(p),
      createdAt: p.createdAt,
      featuredImage: imgs[0] ?? null,
      images: (args: { first?: number; after?: string }) => {
        const first = requireFirst(args);
        return { nodes: imgs.slice(0, first), pageInfo: pageInfo(imgs.length > first, null, null) };
      },
      priceRange: { minVariantPrice: money(min), maxVariantPrice: money(max) },
      compareAtPriceRange: { minVariantPrice: money(0), maxVariantPrice: money(Math.max(0, ...p.variants.map((v) => v.compareAt ?? 0))) },
      options: (args: { first?: number }) =>
        p.options.slice(0, args.first ?? 250).map((o) => ({
          id: gid("ProductOption", `${p.n}-${handleize(o.name)}`),
          name: o.name,
          optionValues: o.values.map((v) => ({ id: gid("ProductOptionValue", `${p.n}-${handleize(v.name)}`), name: v.name, swatch: v.color ? { color: v.color } : null })),
        })),
      variants: (args: { first?: number; after?: string }) => {
        const first = requireFirst(args);
        const vs = p.variants.map((v) => variantObj(p, v));
        return { nodes: vs.slice(0, first), pageInfo: pageInfo(vs.length > first, null, null) };
      },
      collections: (args: { first?: number }) => {
        const first = requireFirst(args);
        const cs = FIXTURE_COLLECTIONS.filter((c) => p.collections.includes(c.handle)).map(collectionObj);
        return { nodes: cs.slice(0, first), pageInfo: pageInfo(cs.length > first, null, null) };
      },
      metafields: metafieldsOf(p.meta),
    };
  };

  // --- cart ---
  const cartGid = (c: FakeCart) => `gid://shopify/Cart/${c.token}?key=${c.key}`;
  const findCart = (id: string): FakeCart | undefined => {
    const m = /^gid:\/\/shopify\/Cart\/([A-Za-z0-9_-]+)(?:\?key=([A-Za-z0-9_-]+))?$/.exec(id);
    if (!m) throw new GqlError(`Invalid global id '${id}'`);
    const c = carts.get(m[1]!);
    return c && !c.completed && (!m[2] || m[2] === c.key) ? c : undefined;
  };
  const cartObj = (c: FakeCart) => {
    const lines = c.lines.map((l) => {
      const { p, v } = variantIndex.get(l.variantN)!;
      return {
        __typename: "CartLine",
        id: l.id,
        quantity: l.quantity,
        cost: {
          amountPerQuantity: money(v.price),
          compareAtAmountPerQuantity: v.compareAt ? money(v.compareAt) : null,
          subtotalAmount: money(v.price * l.quantity),
          totalAmount: money(v.price * l.quantity),
        },
        merchandise: variantObj(p, v),
      };
    });
    const subtotal = c.lines.reduce((s, l) => s + variantIndex.get(l.variantN)!.v.price * l.quantity, 0);
    const discountCodes = c.codes.map((code) => ({ code, applicable: DISCOUNTS[code.toLowerCase()] !== undefined && subtotal > 0 }));
    const percent = discountCodes.filter((d) => d.applicable).reduce((s, d) => s + DISCOUNTS[d.code.toLowerCase()]!, 0);
    const discount = Math.round((subtotal * percent) / 100);
    return {
      __typename: "Cart",
      id: cartGid(c),
      checkoutUrl: `https://${FAKE_STORE_DOMAIN}/cart/c/${c.token}?key=${c.key}`,
      totalQuantity: c.lines.reduce((s, l) => s + l.quantity, 0),
      cost: {
        subtotalAmount: money(subtotal), subtotalAmountEstimated: false,
        totalAmount: money(subtotal - discount), totalAmountEstimated: true,
        checkoutChargeAmount: money(subtotal - discount),
      },
      discountCodes,
      buyerIdentity: c.buyer,
      lines: (args: { first?: number; after?: string }) => {
        const first = requireFirst(args);
        return { nodes: lines.slice(0, first), pageInfo: pageInfo(lines.length > first, null, null) };
      },
    };
  };
  type UserError = { field: string[] | null; message: string; code: string | null };
  const payload = (c: FakeCart | null, userErrors: UserError[] = []) => ({ cart: c ? cartObj(c) : null, userErrors, warnings: [] });
  const noCart = (): UserError => ({ field: ["cartId"], message: "The specified cart does not exist.", code: "INVALID" });

  const addLines = (c: FakeCart, lines: { merchandiseId: string; quantity?: number | null }[]): UserError[] => {
    const errors: UserError[] = [];
    lines.forEach((l, i) => {
      const n = /^gid:\/\/shopify\/ProductVariant\/(\d+)$/.exec(l.merchandiseId)?.[1];
      const hit = n ? variantIndex.get(Number(n)) : undefined;
      const qty = l.quantity ?? 1;
      if (!hit) errors.push({ field: ["lines", String(i), "merchandiseId"], message: `The merchandise with id ${l.merchandiseId} does not exist.`, code: "INVALID" });
      else if (!hit.v.available) errors.push({ field: ["lines", String(i), "quantity"], message: `The product '${hit.p.title}' is already sold out.`, code: "MERCHANDISE_OUT_OF_STOCK" });
      else if (qty < 1) errors.push({ field: ["lines", String(i), "quantity"], message: "Quantity must be greater than 0", code: "LESS_THAN" });
    });
    if (errors.length) return errors;
    for (const l of lines) {
      const n = Number(/(\d+)$/.exec(l.merchandiseId)![1]);
      const existing = c.lines.find((x) => x.variantN === n);
      if (existing) existing.quantity += l.quantity ?? 1;
      else c.lines.push({ id: gid("CartLine", `fake-line-${++lineSeq}`), variantN: n, quantity: l.quantity ?? 1 });
    }
    return [];
  };

  const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  const root = {
    collections: (args: { first?: number; after?: string }) => {
      const list = FIXTURE_COLLECTIONS.map(collectionObj) as (Record<string, unknown> & { id: string })[];
      const r = sliceAfter(list, "collections", args);
      return { nodes: r.nodes, pageInfo: r.pageInfo };
    },
    collection: (args: { handle?: string; id?: string }) => {
      const c = FIXTURE_COLLECTIONS.find((x) => x.handle === args.handle || gid("Collection", x.n) === args.id);
      return c ? collectionObj(c) : null;
    },
    products: (args: { first?: number; after?: string; last?: number; sortKey: string; reverse: boolean; query?: string | null }) => {
      if (args.query) throw new GqlError("fake: products(query:) is not used by the client");
      const list = sorted(FIXTURE_PRODUCTS, args.sortKey, args.reverse).map(productObj);
      // Root products(): Shopify returns no storefront filters here (filters live on collections and search).
      return { ...sliceAfter(list, `products:${args.sortKey}:${args.reverse}`, args), filters: [] };
    },
    search: (args: { query: string; first?: number; after?: string; last?: number; sortKey: string; reverse: boolean; types?: string[] | null; productFilters?: ProductFilterInput[] | null }) => {
      if (args.types && !(args.types.length === 1 && args.types[0] === "PRODUCT")) throw new GqlError("fake: only types: [PRODUCT] is modelled");
      const terms = args.query.toLowerCase().split(/\s+/).filter(Boolean);
      const hay = (p: FxProduct) => [p.title, p.handle, p.vendor, p.type, ...p.tags, p.html].join(" ").toLowerCase();
      const base = FIXTURE_PRODUCTS.filter((p) => terms.every((t) => hay(p).includes(t)));
      const matching = applyFilters(base, args.productFilters);
      const list = sorted(matching, args.sortKey, args.reverse).map(productObj);
      const scope = `search:${args.query}:${args.sortKey}:${args.reverse}:${JSON.stringify(args.productFilters ?? [])}`;
      return { ...sliceAfter(list, scope, args), productFilters: facetFilters(base, args.productFilters), totalCount: Math.min(1000, matching.length) };
    },
    product: (args: { handle?: string; id?: string }) => {
      const p = FIXTURE_PRODUCTS.find((x) => x.handle === args.handle || gid("Product", x.n) === args.id);
      return p ? productObj(p) : null;
    },
    productRecommendations: (args: { productId?: string | null; productHandle?: string | null; intent: string }) => {
      const p = FIXTURE_PRODUCTS.find((x) => (args.productId != null && gid("Product", x.n) === args.productId) || (args.productHandle != null && x.handle === args.productHandle));
      if (!p) return null; // unknown or not published to the market
      const list = args.intent === "COMPLEMENTARY"
        ? (COMPLEMENTARY[p.n] ?? []).map((n) => FIXTURE_PRODUCTS.find((x) => x.n === n)!)
        : FIXTURE_PRODUCTS.filter((x) => x !== p && x.tags.some((t) => p.tags.includes(t)));
      return list.slice(0, 10).map(productObj);
    },
    nodes: (args: { ids: string[] }) => {
      if (args.ids.length > 250) throw new GqlError("ids: at most 250");
      return args.ids.map((id) => {
        const m = /^gid:\/\/shopify\/(\w+)\/(\d+)$/.exec(id);
        if (!m) throw new GqlError(`Invalid global id '${id}'`);
        if (m[1] === "Product") {
          const p = FIXTURE_PRODUCTS.find((x) => x.n === Number(m[2]));
          return p ? productObj(p) : null;
        }
        return null;
      });
    },
    cart: (args: { id: string }) => {
      const c = findCart(args.id);
      return c ? cartObj(c) : null;
    },
    page: (args: { handle?: string }) => {
      const p = PAGES.find((x) => x.handle === args.handle);
      return p ? { __typename: "Page", id: gid("Page", p.handle), handle: p.handle, title: p.title, body: p.body, bodySummary: "" } : null;
    },
    articles: (args: { first?: number; after?: string; sortKey: string; reverse: boolean }) => {
      const first = requireFirst(args);
      let list = [...ARTICLES];
      if (args.sortKey === "PUBLISHED_AT") list.sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
      if (args.reverse) list = list.reverse();
      return {
        nodes: list.slice(0, first).map((a) => ({ __typename: "Article", id: gid("Article", a.handle), ...a, image: a.image ? { url: a.image, altText: "Blat dębowy", width: 1600, height: 900 } : null })),
        pageInfo: pageInfo(list.length > first, null, null),
      };
    },

    cartCreate: (args: { input?: { lines?: { merchandiseId: string; quantity?: number }[] | null; buyerIdentity?: { email?: string | null; countryCode?: string | null; phone?: string | null } | null; discountCodes?: string[] | null } | null }) => {
      const c: FakeCart = { token: `fake-cart-${++cartSeq}`, key: `k${cartSeq}`, lines: [], codes: [...(args.input?.discountCodes ?? [])], buyer: { email: null, phone: null, countryCode: null }, completed: false };
      const bi = args.input?.buyerIdentity;
      if (bi?.countryCode) c.buyer.countryCode = bi.countryCode;
      if (bi?.email) c.buyer.email = bi.email;
      const errors = addLines(c, args.input?.lines ?? []);
      if (errors.length) return payload(null, errors);
      carts.set(c.token, c);
      return payload(c);
    },
    cartLinesAdd: (args: { cartId: string; lines: { merchandiseId: string; quantity?: number }[] }) => {
      const c = findCart(args.cartId);
      if (!c) return payload(null, [noCart()]);
      if (args.lines.length > 250) throw new GqlError("lines: at most 250");
      const errors = addLines(c, args.lines);
      return errors.length ? payload(null, errors) : payload(c);
    },
    cartLinesUpdate: (args: { cartId: string; lines: { id: string; quantity?: number | null }[] }) => {
      const c = findCart(args.cartId);
      if (!c) return payload(null, [noCart()]);
      for (const [i, u] of args.lines.entries()) {
        const line = c.lines.find((l) => l.id === u.id);
        if (!line) return payload(null, [{ field: ["lines", String(i), "id"], message: `The merchandise line with id ${u.id} does not exist.`, code: "INVALID_MERCHANDISE_LINE" }]);
        if (u.quantity != null) line.quantity = u.quantity;
      }
      c.lines = c.lines.filter((l) => l.quantity > 0);
      return payload(c);
    },
    cartLinesRemove: (args: { cartId: string; lineIds: string[] }) => {
      const c = findCart(args.cartId);
      if (!c) return payload(null, [noCart()]);
      const missing = args.lineIds.findIndex((id) => !c.lines.some((l) => l.id === id));
      if (missing >= 0) return payload(null, [{ field: ["lineIds", String(missing)], message: "The merchandise line does not exist.", code: "INVALID_MERCHANDISE_LINE" }]);
      c.lines = c.lines.filter((l) => !args.lineIds.includes(l.id));
      return payload(c);
    },
    cartDiscountCodesUpdate: (args: { cartId: string; discountCodes: string[] }) => {
      const c = findCart(args.cartId);
      if (!c) return payload(null, [noCart()]);
      c.codes = [...args.discountCodes]; // replaces the whole list (Shopify semantics)
      return payload(c);
    },
    cartBuyerIdentityUpdate: (args: { cartId: string; buyerIdentity: { email?: string | null; phone?: string | null; countryCode?: string | null } }) => {
      const c = findCart(args.cartId);
      if (!c) return payload(null, [noCart()]);
      const b = args.buyerIdentity;
      if (b.email != null && !validEmail(b.email)) return payload(null, [{ field: ["buyerIdentity", "email"], message: "Email is invalid", code: "INVALID" }]);
      if (b.phone != null && !/^\+[1-9]\d{6,14}$/.test(b.phone)) return payload(null, [{ field: ["buyerIdentity", "phone"], message: "Phone is invalid", code: "INVALID" }]);
      if (b.email !== undefined) c.buyer.email = b.email;
      if (b.phone !== undefined) c.buyer.phone = b.phone;
      if (b.countryCode !== undefined) c.buyer.countryCode = b.countryCode;
      return payload(c);
    },
  };

  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  const fetchImpl = async (input: string, init?: RequestInit): Promise<Response> => {
    const url = new URL(input);
    if (url.host !== FAKE_STORE_DOMAIN || url.protocol !== "https:") return json(404, { errors: "Not Found" });
    const m = /^\/api\/(\d{4}-\d{2}|unstable)\/graphql\.json$/.exec(url.pathname);
    if (!m) return json(404, { errors: "Not Found" });
    if (m[1] !== FAKE_API_VERSION) return json(404, { errors: `fake: only API version ${FAKE_API_VERSION} is modelled` });
    if ((init?.method ?? "GET").toUpperCase() !== "POST") return json(405, { errors: "Storefront API accepts POST only" });
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, key) => (headers[key.toLowerCase()] = value));
    const priv = headers["shopify-storefront-private-token"];
    const pub = headers["x-shopify-storefront-access-token"];
    if (priv !== FAKE_TOKEN && pub !== FAKE_PUBLIC_TOKEN) {
      return json(401, { errors: "[API] Invalid API key or access token (unrecognized login or wrong password)" });
    }
    if (headers["content-type"] !== "application/json") return json(400, { errors: "fake: Content-Type must be application/json" });
    const body = JSON.parse(String(init?.body ?? "{}")) as { query?: string; variables?: Record<string, unknown>; operationName?: string };
    if (!body.query) return json(400, { errors: [{ message: "Parameter Missing or Invalid: query" }] });
    const opName = body.operationName ?? "";
    calls.push(opName);
    requests.push({ operationName: opName, variables: body.variables ?? {}, headers, query: body.query });
    if (!/@inContext\(/.test(body.query)) return json(200, { errors: [{ message: `fake: operation ${opName} has no @inContext` }] });
    try {
      const result = await graphql({
        schema: schema(),
        source: body.query,
        rootValue: root,
        variableValues: body.variables ?? {},
        operationName: opName || undefined,
      });
      const out: Record<string, unknown> = { data: result.data ?? null };
      if (result.errors?.length) out["errors"] = result.errors.map((e) => ({ message: e.message, locations: e.locations, path: e.path }));
      return json(200, out);
    } catch (e) {
      return json(200, { errors: [{ message: e instanceof Error ? e.message : String(e) }] });
    }
  };

  return {
    fetch: fetchImpl,
    calls,
    requests,
    carts,
    completeCheckout(cartId: string) {
      const c = findCart(cartId);
      if (c) c.completed = true;
    },
  };
}
