/**
 * Every GraphQL operation ShopifyCommerceClient sends (Storefront API, version SHOPIFY_API_VERSION).
 * Named operations: the fake (test/fake-storefront-api.ts) executes exactly these documents against a schema
 * subset, so a typo in a field name fails tests offline.
 *
 * All operations run in a market context: `@inContext(country: $country, language: $language)`.
 */
import { PRODUCT_METAFIELD_IDS, VARIANT_METAFIELD_IDS } from "./metafields.js";

/** Pinned Storefront API version (latest stable on 2026-12-09, supported until 2027-10; see README). */
export const SHOPIFY_API_VERSION = "2026-10";

/** Max `first` of a Storefront API connection. */
export const PAGE_MAX = 250;

const CTX = "$country: CountryCode, $language: LanguageCode";
const IN_CTX = "@inContext(country: $country, language: $language)";

const MONEY = "amount currencyCode";
const IMAGE = "url altText width height";
const METAFIELD = "namespace key type value";

const VARIANT_CARD = `
  id
  availableForSale
  price { ${MONEY} }
  compareAtPrice { ${MONEY} }
  unitPrice { ${MONEY} }
  unitPriceMeasurement { referenceValue referenceUnit }
  metafields(identifiers: ${VARIANT_METAFIELD_IDS}) { ${METAFIELD} }`;

const PRODUCT_CARD = `
  id
  handle
  title
  availableForSale
  featuredImage { ${IMAGE} }
  images(first: 2) { nodes { ${IMAGE} } }
  priceRange { minVariantPrice { ${MONEY} } }
  options(first: 3) { name optionValues { name swatch { color } } }
  variants(first: 10) { pageInfo { hasNextPage } nodes { ${VARIANT_CARD} } }
  metafields(identifiers: ${PRODUCT_METAFIELD_IDS}) { ${METAFIELD} }`;

const PRODUCT_FULL = `
  id
  handle
  title
  vendor
  productType
  descriptionHtml
  availableForSale
  images(first: 20) { nodes { ${IMAGE} } }
  collections(first: 20) { nodes { id } }
  options(first: 10) { name optionValues { name swatch { color } } }
  variants(first: ${PAGE_MAX}) {
    nodes {
      ${VARIANT_CARD}
      sku
      selectedOptions { name value }
    }
  }
  metafields(identifiers: ${PRODUCT_METAFIELD_IDS}) { ${METAFIELD} }`;

const FILTERS = `id label type presentation values { id label count input swatch { color } }`;

/** Product connection shared by catalogue, collection and search: cursors always, cards only when `$full`. */
const CONNECTION = `
  pageInfo { hasNextPage endCursor }
  edges { cursor node { ... on Product { id ...@include(if: $full) { ${PRODUCT_CARD} } } } }`;

export const Q_COLLECTIONS = `query Collections(${CTX}) ${IN_CTX} {
  collections(first: ${PAGE_MAX}) { nodes { id handle title description image { ${IMAGE} } } }
}`;

export const Q_COLLECTION = `query CollectionByHandle($handle: String!, ${CTX}) ${IN_CTX} {
  collection(handle: $handle) { id handle title description image { ${IMAGE} } }
}`;

export const Q_CATALOG_PRODUCTS = `query CatalogProducts($first: Int!, $after: String, $sortKey: ProductSortKeys, $reverse: Boolean, $query: String, $full: Boolean!, $withFilters: Boolean!, ${CTX}) ${IN_CTX} {
  products(first: $first, after: $after, sortKey: $sortKey, reverse: $reverse, query: $query) {
    filters @include(if: $withFilters) { ${FILTERS} }
    ${CONNECTION}
  }
}`;

export const Q_COLLECTION_PRODUCTS = `query CollectionProducts($handle: String!, $first: Int!, $after: String, $sortKey: ProductCollectionSortKeys, $reverse: Boolean, $filters: [ProductFilter!], $full: Boolean!, $withFilters: Boolean!, ${CTX}) ${IN_CTX} {
  collection(handle: $handle) {
    id
    products(first: $first, after: $after, sortKey: $sortKey, reverse: $reverse, filters: $filters) {
      filters @include(if: $withFilters) { ${FILTERS} }
      ${CONNECTION}
    }
  }
}`;

export const Q_SEARCH_PRODUCTS = `query SearchProducts($query: String!, $first: Int!, $after: String, $sortKey: SearchSortKeys, $reverse: Boolean, $productFilters: [ProductFilter!], $full: Boolean!, $withFilters: Boolean!, ${CTX}) ${IN_CTX} {
  search(query: $query, types: [PRODUCT], first: $first, after: $after, sortKey: $sortKey, reverse: $reverse, productFilters: $productFilters) {
    totalCount
    productFilters @include(if: $withFilters) { ${FILTERS} }
    ${CONNECTION}
  }
}`;

export const Q_PRODUCT = `query ProductByHandle($handle: String!, ${CTX}) ${IN_CTX} {
  product(handle: $handle) { ${PRODUCT_FULL} }
}`;

export const Q_PRODUCTS_BY_IDS = `query ProductsByIds($ids: [ID!]!, ${CTX}) ${IN_CTX} {
  nodes(ids: $ids) { ... on Product { ${PRODUCT_CARD} } }
}`;

const CART = `
  id
  checkoutUrl
  totalQuantity
  cost { subtotalAmount { ${MONEY} } totalAmount { ${MONEY} } }
  discountCodes { code applicable }
  buyerIdentity { email countryCode }
  lines(first: ${PAGE_MAX}) {
    nodes {
      id
      quantity
      cost { amountPerQuantity { ${MONEY} } subtotalAmount { ${MONEY} } totalAmount { ${MONEY} } }
      merchandise {
        ... on ProductVariant {
          id
          title
          selectedOptions { name value }
          image { ${IMAGE} }
          product { id handle title featuredImage { ${IMAGE} } }
        }
      }
    }
  }`;

const USER_ERRORS = "userErrors { field message code }";

export const Q_CART = `query Cart($id: ID!, ${CTX}) ${IN_CTX} {
  cart(id: $id) { ${CART} }
}`;

export const M_CART_CREATE = `mutation CartCreate($input: CartInput!, ${CTX}) ${IN_CTX} {
  cartCreate(input: $input) { cart { ${CART} } ${USER_ERRORS} }
}`;

export const M_CART_LINES_ADD = `mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!, ${CTX}) ${IN_CTX} {
  cartLinesAdd(cartId: $cartId, lines: $lines) { cart { ${CART} } ${USER_ERRORS} }
}`;

export const M_CART_LINES_UPDATE = `mutation CartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!, ${CTX}) ${IN_CTX} {
  cartLinesUpdate(cartId: $cartId, lines: $lines) { cart { ${CART} } ${USER_ERRORS} }
}`;

export const M_CART_LINES_REMOVE = `mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!, ${CTX}) ${IN_CTX} {
  cartLinesRemove(cartId: $cartId, lineIds: $lineIds) { cart { ${CART} } ${USER_ERRORS} }
}`;

export const M_CART_DISCOUNT_CODES_UPDATE = `mutation CartDiscountCodesUpdate($cartId: ID!, $discountCodes: [String!]!, ${CTX}) ${IN_CTX} {
  cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $discountCodes) { cart { ${CART} } ${USER_ERRORS} }
}`;

export const M_CART_BUYER_IDENTITY_UPDATE = `mutation CartBuyerIdentityUpdate($cartId: ID!, $buyerIdentity: CartBuyerIdentityInput!, ${CTX}) ${IN_CTX} {
  cartBuyerIdentityUpdate(cartId: $cartId, buyerIdentity: $buyerIdentity) { cart { ${CART} } ${USER_ERRORS} }
}`;

export const Q_PAGE = `query PageByHandle($handle: String!, ${CTX}) ${IN_CTX} {
  page(handle: $handle) { handle title body }
}`;

export const Q_ARTICLES = `query Articles($first: Int!, ${CTX}) ${IN_CTX} {
  articles(first: $first, sortKey: PUBLISHED_AT, reverse: true) {
    nodes { handle title excerpt contentHtml publishedAt image { ${IMAGE} } }
  }
}`;

// ---------------------------------------------------------------------------
// recommendations (PRD-013)
// ---------------------------------------------------------------------------

/**
 * `productRecommendations(productId, intent: RELATED | COMPLEMENTARY): [Product!]` - up to 10 products; null when the
 * product is unknown or not published to the @inContext market, [] when it has none. COMPLEMENTARY needs the
 * merchant's Search & Discovery configuration.
 */
export const Q_PRODUCT_RECOMMENDATIONS = `query ProductRecommendations($productId: ID!, $intent: ProductRecommendationIntent, ${CTX}) ${IN_CTX} {
  productRecommendations(productId: $productId, intent: $intent) { ${PRODUCT_CARD} }
}`;

/** Compatibility candidates: one collection's product cards (with metafields, incl. ecomm.compatibility). */
export const Q_RECOMMENDATION_CANDIDATES = `query RecommendationCandidates($handle: String!, $first: Int!, ${CTX}) ${IN_CTX} {
  collection(handle: $handle) { products(first: $first) { nodes { ${PRODUCT_CARD} } } }
}`;
