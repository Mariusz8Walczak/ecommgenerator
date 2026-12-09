/**
 * WooCommerce Store API v1 (/wp-json/wc/store/v1) response shapes - only the fields this client reads.
 * Source of truth: woocommerce/woocommerce trunk
 *   docs/apis/store-api/resources-endpoints/{products,product-categories,product-attributes,
 *     product-attribute-terms,product-collection-data,cart,cart-items,cart-coupons,checkout}.md
 *   plugins/woocommerce/src/StoreApi/Schemas/V1/ProductSchema.php (attributes, variations, extensions)
 * Prices are strings in the currency's minor unit (`currency_minor_unit` decimals).
 */

export interface StoreCurrency {
  currency_code: string;
  currency_symbol: string;
  currency_minor_unit: number;
  currency_decimal_separator: string;
  currency_thousand_separator: string;
  currency_prefix: string;
  currency_suffix: string;
}

export interface StoreProductPrices extends StoreCurrency {
  price: string;
  regular_price: string;
  sale_price: string;
  price_range: { min_amount: string; max_amount: string } | null;
}

export interface StoreImage {
  id: number;
  src: string;
  thumbnail: string;
  srcset: string;
  sizes: string;
  name: string;
  alt: string;
}

export interface StoreTermRef {
  id: number;
  name: string;
  slug: string;
  link: string;
}

export interface StoreProductAttribute {
  /** 0 for custom (non-taxonomy) attributes. */
  id: number;
  /** Label, e.g. "Kolor". */
  name: string;
  /** e.g. "pa_kolor"; null for custom attributes. */
  taxonomy: string | null;
  has_variations: boolean;
  /** `default` is omitted when the product has no default attributes (observed on WC 11.3). */
  terms: { id: number; name: string; slug: string; default?: boolean }[];
}

export interface StoreProductVariationRef {
  id: number;
  /** `name` is the attribute label (wc_attribute_label), `value` the term slug or null for "Any". */
  attributes: { name: string; value: string | null }[];
}

export interface StoreProduct {
  id: number;
  name: string;
  slug: string;
  parent: number;
  type: string;
  variation: string;
  permalink: string;
  sku: string;
  short_description: string;
  description: string;
  on_sale: boolean;
  prices: StoreProductPrices;
  average_rating: string;
  review_count: number;
  images: StoreImage[];
  categories: StoreTermRef[];
  tags: StoreTermRef[];
  brands?: StoreTermRef[];
  attributes: StoreProductAttribute[];
  variations: StoreProductVariationRef[];
  has_options: boolean;
  is_purchasable: boolean;
  is_in_stock: boolean;
  is_on_backorder: boolean;
  low_stock_remaining: number | null;
  sold_individually: boolean;
  extensions: Record<string, unknown>;
}

export interface StoreCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  parent: number;
  count: number;
  image: StoreImage | null;
  review_count: number;
  permalink: string;
}

export interface StoreAttribute {
  id: number;
  name: string;
  taxonomy: string;
  type: string;
  order: string;
  has_archives: boolean;
}

export interface StoreAttributeTerm {
  id: number;
  name: string;
  slug: string;
  description: string;
  parent: number;
  count: number;
}

export interface StoreCollectionData {
  price_range: (StoreCurrency & { min_price: string; max_price: string }) | null;
  attribute_counts: { term: number; count: number }[] | null;
  rating_counts: { rating: number; count: number }[] | null;
  /** WC 11.3 returns `count` as a numeric string here. */
  stock_status_counts: { status: string; count: number | string }[] | null;
  taxonomy_counts: { term: number; count: number }[] | null;
}

export interface StoreCartItem {
  key: string;
  id: number;
  type?: string;
  quantity: number;
  name: string;
  sku: string;
  permalink: string;
  images: StoreImage[];
  /** `attribute` and `value` are labels (e.g. "Drewno", "Dąb"); `raw_attribute` is e.g. "attribute_pa_drewno". */
  variation: { raw_attribute?: string; attribute: string; value: string }[];
  item_data: { name?: string; key?: string; value: string; display?: string }[];
  prices: StoreProductPrices & { raw_prices?: Record<string, unknown> };
  totals: StoreCurrency & {
    line_subtotal: string;
    line_subtotal_tax: string;
    line_total: string;
    line_total_tax: string;
  };
  extensions: Record<string, unknown>;
}

export interface StoreShippingRate extends StoreCurrency {
  rate_id: string;
  name: string;
  description: string;
  delivery_time: string;
  price: string;
  taxes: string;
  instance_id: number;
  method_id: string;
  meta_data: { key: string; value: string }[];
  selected: boolean;
}

export interface StoreShippingPackage {
  package_id: number;
  name: string;
  destination: { address_1: string; address_2: string; city: string; state: string; postcode: string; country: string };
  items: { key: string; name: string; quantity: number }[];
  shipping_rates: StoreShippingRate[];
}

export interface StoreCart {
  items: StoreCartItem[];
  coupons: { code: string; discount_type: string; totals: StoreCurrency & { total_discount: string; total_discount_tax: string } }[];
  fees: { key: string; name: string; totals: StoreCurrency & { total: string; total_tax: string } }[];
  totals: StoreCurrency & {
    total_items: string;
    total_items_tax: string;
    total_fees: string;
    total_fees_tax: string;
    total_discount: string;
    total_discount_tax: string;
    total_shipping: string | null;
    total_shipping_tax: string | null;
    total_price: string;
    total_tax: string;
    tax_lines: { name: string; price: string; rate: string }[];
  };
  needs_payment: boolean;
  needs_shipping: boolean;
  has_calculated_shipping: boolean;
  shipping_rates: StoreShippingPackage[];
  items_count: number;
  errors: unknown[];
  /** Ids of enabled gateways, e.g. ["bacs", "cod"]. */
  payment_methods: string[];
  extensions: Record<string, unknown>;
}

export interface StoreAddress {
  first_name: string;
  last_name: string;
  company: string;
  address_1: string;
  address_2: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
  phone: string;
}

export interface StoreCheckoutRequest {
  billing_address: StoreAddress & { email: string };
  shipping_address: StoreAddress;
  customer_note?: string;
  payment_method: string;
  payment_data?: { key: string; value: string }[];
  create_account?: boolean;
  customer_password?: string;
  expected_total?: string;
  extensions?: Record<string, Record<string, unknown>>;
}

export interface StoreCheckoutResponse {
  order_id: number;
  status: string;
  order_key: string;
  order_number?: string;
  customer_id: number;
  payment_method: string;
  payment_result: { payment_status: string; payment_details: { key: string; value: string }[]; redirect_url: string } | null;
}

export interface StoreError {
  code: string;
  message: string;
  data?: { status: number; cart?: StoreCart; [k: string]: unknown };
}

/** WP REST /wp/v2/pages and /wp/v2/posts (subset). */
export interface WpPost {
  id: number;
  slug: string;
  date: string;
  title: { rendered: string };
  content: { rendered: string };
  excerpt: { rendered: string };
  featured_media: number;
  _embedded?: {
    "wp:featuredmedia"?: { source_url: string; alt_text: string; media_details?: { width?: number; height?: number } }[];
  };
}

/** WP REST /wp/v2/users/me?context=edit (subset). */
export interface WpUserMe {
  id: number;
  email?: string;
  first_name?: string;
  last_name?: string;
  name: string;
}
