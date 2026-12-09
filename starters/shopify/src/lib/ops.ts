/**
 * Every Admin GraphQL operation the backend scripts send (API version ADMIN_API_VERSION).
 * Operation names are stable: the test fake (test/fake-admin.ts) dispatches on them, and the factory
 * validates these documents against the published Admin API schema when the version is bumped.
 */

export const SHOP = /* GraphQL */ `query EcommShop {
  shop {
    name
    myshopifyDomain
    currencyCode
    taxesIncluded
    weightUnit
    features { marketDrivenShipping }
  }
  currentAppInstallation { publication { id name } }
  publications(first: 25) { nodes { id name } }
}`;

/** Needs read_locations. Without it provision falls back to LOCATION_IDS (no names, no pickup settings). */
export const LOCATIONS = /* GraphQL */ `query EcommLocations {
  locations(first: 10, sortKey: NAME) { nodes { id name isPrimary isActive fulfillsOnlineOrders localPickupSettingsV2 { pickupTime instructions } } }
}`;

/** Location ids of the default delivery profile: readable with read_shipping, no read_locations needed. */
export const LOCATION_IDS = /* GraphQL */ `query EcommLocationIds {
  deliveryProfiles(first: 10) { nodes { default profileLocationGroups { locationGroup { locations(first: 10) { nodes { id } } } } } }
}`;

export const METAFIELD_DEFINITIONS = /* GraphQL */ `query EcommMetafieldDefinitions($ownerType: MetafieldOwnerType!, $namespace: String!) {
  metafieldDefinitions(first: 50, ownerType: $ownerType, namespace: $namespace) {
    nodes { id key namespace type { name } access { storefront } }
  }
}`;

export const METAFIELD_DEFINITION_CREATE = /* GraphQL */ `mutation EcommMetafieldDefinitionCreate($definition: MetafieldDefinitionInput!) {
  metafieldDefinitionCreate(definition: $definition) {
    createdDefinition { id key namespace }
    userErrors { field message code }
  }
}`;

export const METAFIELD_DEFINITION_UPDATE = /* GraphQL */ `mutation EcommMetafieldDefinitionUpdate($definition: MetafieldDefinitionUpdateInput!) {
  metafieldDefinitionUpdate(definition: $definition) {
    updatedDefinition { id key namespace }
    userErrors { field message code }
  }
}`;

export const MARKETS = /* GraphQL */ `query EcommMarkets {
  markets(first: 50) {
    nodes {
      id
      handle
      name
      status
      currencySettings { baseCurrency { currencyCode } localCurrencies }
      conditions { regionsCondition { regions(first: 50) { nodes { ... on MarketRegionCountry { code } } } } }
    }
  }
}`;

export const MARKET_CREATE = /* GraphQL */ `mutation EcommMarketCreate($input: MarketCreateInput!) {
  marketCreate(input: $input) {
    market { id handle }
    userErrors { field message code }
  }
}`;

export const MARKET_UPDATE = /* GraphQL */ `mutation EcommMarketUpdate($id: ID!, $input: MarketUpdateInput!) {
  marketUpdate(id: $id, input: $input) {
    market { id handle }
    userErrors { field message code }
  }
}`;

/** Market-driven shipping (shops with shop.features.marketDrivenShipping, API 2026-07+). */
export const MARKET_SHIPPING = /* GraphQL */ `query EcommMarketShipping($id: ID!) {
  market(id: $id) {
    id
    delivery {
      shipping {
        isEnabled
        optionDefinitions(first: 50) {
          nodes {
            __typename
            ... on DeliveryFlatRateOptionDefinition {
              id
              name
              currency
              isActive
              freeDeliveryMinimumValue { amount currencyCode }
              rateGroups(first: 5) { nodes { id rate { price { amount currencyCode } } } }
            }
          }
        }
      }
    }
  }
}`;

/** Legacy merchant-owned delivery profiles (shops not yet on market-driven shipping). */
export const DELIVERY_PROFILES = /* GraphQL */ `query EcommDeliveryProfiles {
  deliveryProfiles(first: 10, merchantOwnedOnly: true) {
    nodes {
      id
      name
      default
      profileLocationGroups {
        locationGroup { id }
        locationGroupZones(first: 50) {
          nodes {
            zone { id name countries { code { countryCode restOfWorld } } }
            methodDefinitions(first: 50) {
              nodes {
                id
                name
                active
                rateProvider { ... on DeliveryRateDefinition { id price { amount currencyCode } } }
                methodConditions { field operator conditionCriteria { ... on MoneyV2 { amount currencyCode } } }
              }
            }
          }
        }
      }
    }
  }
}`;

export const DELIVERY_PROFILE_UPDATE = /* GraphQL */ `mutation EcommDeliveryProfileUpdate($id: ID!, $profile: DeliveryProfileInput!) {
  deliveryProfileUpdate(id: $id, profile: $profile) {
    profile { id }
    userErrors { field message }
  }
}`;

export const LOCAL_PICKUP_ENABLE = /* GraphQL */ `mutation EcommLocalPickupEnable($settings: DeliveryLocationLocalPickupEnableInput!) {
  locationLocalPickupEnable(localPickupSettings: $settings) {
    localPickupSettings { pickupTime }
    userErrors { field message code }
  }
}`;

export const PAGE_BY_HANDLE = /* GraphQL */ `query EcommPageByHandle($query: String!) {
  pages(first: 5, query: $query) { nodes { id handle title isPublished } }
}`;

export const PAGE_CREATE = /* GraphQL */ `mutation EcommPageCreate($page: PageCreateInput!) {
  pageCreate(page: $page) {
    page { id handle }
    userErrors { field message code }
  }
}`;

export const DISCOUNT_BY_CODE = /* GraphQL */ `query EcommDiscountByCode($code: String!) {
  codeDiscountNodeByCode(code: $code) { id }
}`;

export const DISCOUNT_CODE_BASIC_CREATE = /* GraphQL */ `mutation EcommDiscountCodeBasicCreate($basicCodeDiscount: DiscountCodeBasicInput!) {
  discountCodeBasicCreate(basicCodeDiscount: $basicCodeDiscount) {
    codeDiscountNode { id }
    userErrors { field message code }
  }
}`;

export const STOREFRONT_TOKENS = /* GraphQL */ `query EcommStorefrontTokens {
  shop { storefrontAccessTokens(first: 100) { nodes { id title accessToken } } }
}`;

export const STOREFRONT_TOKEN_CREATE = /* GraphQL */ `mutation EcommStorefrontTokenCreate($input: StorefrontAccessTokenInput!) {
  storefrontAccessTokenCreate(input: $input) {
    storefrontAccessToken { id title accessToken accessScopes { handle } }
    userErrors { field message }
  }
}`;

export const COLLECTION_BY_HANDLE = /* GraphQL */ `query EcommCollectionByHandle($handle: String!, $publicationId: ID!, $withPublication: Boolean!) {
  collectionByIdentifier(identifier: { handle: $handle }) {
    id
    handle
    title
    publishedOnPublication(publicationId: $publicationId) @include(if: $withPublication)
  }
}`;

export const COLLECTION_CREATE = /* GraphQL */ `mutation EcommCollectionCreate($collection: CollectionCreateInput!) {
  collectionCreate(collection: $collection) {
    collection { id handle }
    userErrors { field message }
  }
}`;

export const COLLECTION_ADD_PRODUCTS = /* GraphQL */ `mutation EcommCollectionAddProducts($id: ID!, $productIds: [ID!]!) {
  collectionAddProducts(id: $id, productIds: $productIds) {
    collection { id }
    userErrors { field message }
  }
}`;

export const PUBLISHABLE_PUBLISH = /* GraphQL */ `mutation EcommPublish($id: ID!, $input: [PublicationInput!]!) {
  publishablePublish(id: $id, input: $input) {
    userErrors { field message }
  }
}`;

const PRODUCT_FIELDS = /* GraphQL */ `
    id
    handle
    title
    descriptionHtml
    vendor
    productType
    tags
    status
    options { name position optionValues { name } }
    mediaCount { count }
    collections(first: 50) { nodes { handle } }
    publishedOnPublication(publicationId: $publicationId) @include(if: $withPublication)
    variants(first: 100) {
      nodes {
        id
        sku
        price
        compareAtPrice
        taxable
        inventoryQuantity
        selectedOptions { name value }
        inventoryItem { tracked measurement { weight { unit value } } }
        deposit: metafield(namespace: "ecomm", key: "deposit") { value }
        lowest: metafield(namespace: "ecomm", key: "lowest_price_30d") { value }
        history: metafield(namespace: "ecomm", key: "price_history") { value }
      }
    }`;

export const PRODUCT_BY_HANDLE = /* GraphQL */ `query EcommProductByHandle($handle: String!, $publicationId: ID!, $withPublication: Boolean!) {
  productByIdentifier(identifier: { handle: $handle }) {${PRODUCT_FIELDS}
  }
}`;

export const PRODUCT_SET = /* GraphQL */ `mutation EcommProductSet($input: ProductSetInput!, $identifier: ProductSetIdentifiers, $publicationId: ID!, $withPublication: Boolean!) {
  productSet(input: $input, identifier: $identifier, synchronous: true) {
    product {${PRODUCT_FIELDS}
    }
    userErrors { field message code }
  }
}`;

export const METAFIELDS_SET = /* GraphQL */ `mutation EcommMetafieldsSet($metafields: [MetafieldsSetInput!]!) {
  metafieldsSet(metafields: $metafields) {
    metafields { id key }
    userErrors { field message code }
  }
}`;

export const METAFIELDS_DELETE = /* GraphQL */ `mutation EcommMetafieldsDelete($metafields: [MetafieldIdentifierInput!]!) {
  metafieldsDelete(metafields: $metafields) {
    deletedMetafields { key }
    userErrors { field message }
  }
}`;

/** Omnibus job: every variant with its price and the ecomm price metafields, 100 per page. */
export const VARIANT_PRICES = /* GraphQL */ `query EcommVariantPrices($after: String) {
  productVariants(first: 100, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes {
      id
      sku
      price
      compareAtPrice
      product { handle }
      lowest: metafield(namespace: "ecomm", key: "lowest_price_30d") { value }
      history: metafield(namespace: "ecomm", key: "price_history") { value }
    }
  }
}`;

/** All operations, for the schema validation script and the fake's coverage test. */
export const ALL_OPERATIONS: Record<string, string> = {
  SHOP, LOCATIONS, LOCATION_IDS, METAFIELD_DEFINITIONS, METAFIELD_DEFINITION_CREATE, METAFIELD_DEFINITION_UPDATE, MARKETS, MARKET_CREATE, MARKET_UPDATE,
  MARKET_SHIPPING, DELIVERY_PROFILES, DELIVERY_PROFILE_UPDATE, LOCAL_PICKUP_ENABLE, PAGE_BY_HANDLE, PAGE_CREATE, DISCOUNT_BY_CODE,
  DISCOUNT_CODE_BASIC_CREATE, STOREFRONT_TOKENS, STOREFRONT_TOKEN_CREATE, COLLECTION_BY_HANDLE, COLLECTION_CREATE,
  COLLECTION_ADD_PRODUCTS, PUBLISHABLE_PUBLISH, PRODUCT_BY_HANDLE, PRODUCT_SET, METAFIELDS_SET, METAFIELDS_DELETE, VARIANT_PRICES,
};

export function operationName(doc: string): string {
  const m = /^\s*(?:query|mutation)\s+(\w+)/.exec(doc);
  if (!m) throw new Error("Unnamed GraphQL operation");
  return m[1]!;
}
