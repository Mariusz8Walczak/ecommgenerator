/** Shapes of the Storefront API responses for the operations in queries.ts (only the selected fields). */

/** Decimal as a string, e.g. "199.0" (Storefront API `Decimal` scalar). */
export type Decimal = string;

export interface SfMoney {
  amount: Decimal;
  currencyCode: string;
}

export interface SfImage {
  url: string;
  altText: string | null;
  width: number | null;
  height: number | null;
}

export interface SfMetafield {
  namespace: string;
  key: string;
  type: string;
  value: string;
}

export interface SfOption {
  name: string;
  optionValues: { name: string; swatch: { color: string | null } | null }[];
}

export interface SfVariantCard {
  id: string;
  availableForSale: boolean;
  price: SfMoney;
  compareAtPrice: SfMoney | null;
  unitPrice: SfMoney | null;
  unitPriceMeasurement: { referenceValue: number; referenceUnit: string | null } | null;
  metafields: (SfMetafield | null)[];
}

export interface SfVariant extends SfVariantCard {
  sku: string | null;
  selectedOptions: { name: string; value: string }[];
}

export interface SfProductCard {
  id: string;
  handle: string;
  title: string;
  availableForSale: boolean;
  featuredImage: SfImage | null;
  images: { nodes: SfImage[] };
  priceRange: { minVariantPrice: SfMoney };
  options: SfOption[];
  variants: { pageInfo: { hasNextPage: boolean }; nodes: SfVariantCard[] };
  metafields: (SfMetafield | null)[];
}

export interface SfProduct {
  id: string;
  handle: string;
  title: string;
  vendor: string;
  productType: string;
  descriptionHtml: string;
  availableForSale: boolean;
  images: { nodes: SfImage[] };
  collections: { nodes: { id: string }[] };
  options: SfOption[];
  variants: { nodes: SfVariant[] };
  metafields: (SfMetafield | null)[];
}

export interface SfCollection {
  id: string;
  handle: string;
  title: string;
  description: string;
  image: SfImage | null;
}

export interface SfFilterValue {
  id: string;
  label: string;
  count: number;
  /** JSON-serialized ProductFilter (`JSON` scalar - a string on the wire, tolerated as an object). */
  input: string | Record<string, unknown>;
  swatch: { color: string | null } | null;
}

export interface SfFilter {
  id: string;
  label: string;
  type: "LIST" | "PRICE_RANGE" | "BOOLEAN" | string;
  presentation: string | null;
  values: SfFilterValue[];
}

/** Edge node: `{id}` always, card fields only when the operation ran with `$full: true`. */
export type SfProductNode = { id?: string } & Partial<SfProductCard>;

export interface SfProductConnection {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  edges: { cursor: string; node: SfProductNode }[];
  filters?: SfFilter[];
  /** search() only */
  productFilters?: SfFilter[];
  totalCount?: number;
}

export interface SfCartLine {
  id: string;
  quantity: number;
  cost: { amountPerQuantity: SfMoney; subtotalAmount: SfMoney; totalAmount: SfMoney };
  merchandise: {
    id?: string;
    title?: string;
    selectedOptions?: { name: string; value: string }[];
    image?: SfImage | null;
    product?: { id: string; handle: string; title: string; featuredImage: SfImage | null };
  };
}

export interface SfCart {
  id: string;
  checkoutUrl: string;
  totalQuantity: number;
  cost: { subtotalAmount: SfMoney; totalAmount: SfMoney };
  discountCodes: { code: string; applicable: boolean }[];
  buyerIdentity: { email: string | null; countryCode: string | null };
  lines: { nodes: SfCartLine[] };
}

export interface SfUserError {
  field: string[] | null;
  message: string;
  code: string | null;
}

export interface SfCartPayload {
  cart: SfCart | null;
  userErrors: SfUserError[];
}

export interface SfPage {
  handle: string;
  title: string;
  body: string;
}

export interface SfArticle {
  handle: string;
  title: string;
  excerpt: string | null;
  contentHtml: string;
  publishedAt: string;
  image: SfImage | null;
}

/** ProductFilter input (subset we build or pass through from FilterValue.input). */
export type SfProductFilter = Record<string, unknown>;

export interface GraphQLResponse<T> {
  data?: T | null;
  /** GraphQL errors; auth failures (401) send a plain string instead. */
  errors?: { message: string; extensions?: { code?: string } }[] | string;
}
