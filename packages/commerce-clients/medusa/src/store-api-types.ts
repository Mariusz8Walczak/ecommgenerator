/**
 * Medusa v2 Store API (/store/*, /auth/customer/*) response shapes - only the fields this client reads.
 * Source of truth (medusajs/medusa, develop; backend pinned at 2.23.2 in starters/medusa):
 *   packages/core/js-sdk/src/store/index.ts           (routes, methods, bodies)
 *   packages/medusa/src/api/store/<route>/query-config.ts (default + allowed `fields`)
 *   packages/medusa/src/api/store/<route>/validators.ts    (query/body params)
 *   https://docs.medusajs.com/api/store, https://docs.medusajs.com/resources/storefront-development
 *
 * MONEY: amounts are decimal numbers in the currency's MAJOR unit (v2 change: "In Medusa v2, prices are
 * stored in the major unit" - docs.medusajs.com/learn/introduction/from-v1-to-v2), e.g. 19.9 = 19,90 zł.
 * Currency codes are lowercase ("pln"). The client converts to storefront-kit Money (integer grosze).
 */

export type Decimal = number | string;
export type Metadata = Record<string, unknown> | null;

export interface MedusaError {
  type?: string;
  code?: string;
  message?: string;
}

export interface ListMeta {
  count: number;
  offset: number;
  limit: number;
}

// ---------------------------------------------------------------------------
// regions
// ---------------------------------------------------------------------------

export interface MedusaCountry {
  iso_2: string;
  name?: string;
  display_name?: string;
}

export interface MedusaRegion {
  id: string;
  name: string;
  currency_code: string;
  countries?: MedusaCountry[];
  metadata?: Metadata;
}

// ---------------------------------------------------------------------------
// catalogue
// ---------------------------------------------------------------------------

export interface MedusaCategory {
  id: string;
  name: string;
  handle: string;
  description?: string | null;
  rank?: number | null;
  parent_category_id: string | null;
  metadata?: Metadata;
}

export interface MedusaOptionValue {
  id: string;
  value: string;
  option_id?: string | null;
}

export interface MedusaOption {
  id: string;
  title: string;
  values?: MedusaOptionValue[];
}

/** `variants.calculated_price` - needs `region_id` (and `country_code` for the *_with_tax fields). */
export interface MedusaCalculatedPrice {
  id?: string;
  currency_code: string;
  calculated_amount: Decimal | null;
  original_amount: Decimal | null;
  calculated_amount_with_tax?: Decimal | null;
  original_amount_with_tax?: Decimal | null;
  is_calculated_price_tax_inclusive?: boolean;
  is_original_price_tax_inclusive?: boolean;
  calculated_price?: { price_list_type?: string | null; price_list_id?: string | null } | null;
}

export interface MedusaVariant {
  id: string;
  title: string | null;
  sku: string | null;
  manage_inventory?: boolean;
  allow_backorder?: boolean;
  /** Only with `+variants.inventory_quantity` (sales channel of the publishable key). */
  inventory_quantity?: number | null;
  options?: MedusaOptionValue[];
  calculated_price?: MedusaCalculatedPrice | null;
  metadata?: Metadata;
}

export interface MedusaImage {
  id: string;
  url: string;
  rank?: number;
  metadata?: Metadata;
}

export interface MedusaProduct {
  id: string;
  title: string;
  handle: string;
  subtitle: string | null;
  description: string | null;
  thumbnail: string | null;
  material?: string | null;
  created_at?: string;
  images?: MedusaImage[];
  options?: MedusaOption[];
  variants?: MedusaVariant[];
  categories?: Pick<MedusaCategory, "id" | "handle" | "name">[];
  collection?: { id: string; title: string; handle: string } | null;
  type?: { id: string; value: string } | null;
  tags?: { id: string; value: string }[];
  metadata?: Metadata;
}

// ---------------------------------------------------------------------------
// cart
// ---------------------------------------------------------------------------

export interface MedusaTaxLine {
  rate: number;
  code?: string;
}

export interface MedusaLineItem {
  id: string;
  title: string;
  thumbnail: string | null;
  quantity: number;
  unit_price: Decimal;
  is_tax_inclusive?: boolean;
  variant_id: string | null;
  product_id: string | null;
  product_title?: string | null;
  product_handle?: string | null;
  variant_title?: string | null;
  variant_sku?: string | null;
  tax_lines?: MedusaTaxLine[];
  adjustments?: { id: string; code?: string | null; amount: Decimal }[];
  metadata?: Metadata;
}

export interface MedusaShippingMethodLine {
  id?: string;
  shipping_option_id: string | null;
  amount: Decimal;
  is_tax_inclusive?: boolean;
  tax_lines?: MedusaTaxLine[];
  data?: Record<string, unknown> | null;
}

export interface MedusaPaymentSession {
  id: string;
  provider_id: string;
  status?: string;
  amount?: Decimal;
  currency_code?: string;
  data?: Record<string, unknown> | null;
}

export interface MedusaPaymentCollection {
  id: string;
  currency_code?: string;
  amount?: Decimal;
  status?: string;
  payment_sessions?: MedusaPaymentSession[];
}

export interface MedusaAddress {
  first_name?: string | null;
  last_name?: string | null;
  company?: string | null;
  address_1?: string | null;
  address_2?: string | null;
  city?: string | null;
  postal_code?: string | null;
  country_code?: string | null;
  province?: string | null;
  phone?: string | null;
  metadata?: Metadata;
}

export interface MedusaCart {
  id: string;
  region_id: string | null;
  currency_code: string;
  email?: string | null;
  completed_at?: string | null;
  items?: MedusaLineItem[];
  total: Decimal;
  subtotal?: Decimal;
  item_total?: Decimal;
  discount_total?: Decimal;
  shipping_total?: Decimal;
  original_shipping_total?: Decimal;
  tax_total?: Decimal;
  promotions?: { id: string; code: string | null; is_automatic?: boolean }[];
  shipping_methods?: MedusaShippingMethodLine[];
  shipping_address?: MedusaAddress | null;
  billing_address?: MedusaAddress | null;
  payment_collection?: MedusaPaymentCollection | null;
  region?: Pick<MedusaRegion, "id" | "name" | "currency_code"> | null;
  metadata?: Metadata;
}

export type MedusaCompleteCartResponse =
  | { type: "order"; order: MedusaOrder }
  | { type: "cart"; cart: MedusaCart; error: { message: string; name?: string; type?: string } };

// ---------------------------------------------------------------------------
// shipping / payment
// ---------------------------------------------------------------------------

/** GET /store/shipping-options?cart_id= (default fields + `amount` computed for flat options). */
export interface MedusaShippingOption {
  id: string;
  name: string;
  price_type: "flat" | "calculated";
  amount?: Decimal | null;
  provider_id?: string;
  /** Only with `fields=+data`; provider data of the option (e.g. {id: "inpost-locker"}). */
  data?: Record<string, unknown> | null;
  metadata?: Metadata;
  calculated_price?: Pick<MedusaCalculatedPrice, "calculated_amount" | "is_calculated_price_tax_inclusive"> | null;
  type?: { code?: string; label?: string } | null;
}

export interface MedusaPaymentProvider {
  id: string;
  is_enabled?: boolean;
}

// ---------------------------------------------------------------------------
// customer / orders
// ---------------------------------------------------------------------------

export interface MedusaCustomer {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  has_account?: boolean;
}

export interface MedusaOrder {
  id: string;
  display_id?: number | null;
  status: string;
  total: Decimal;
  currency_code: string;
  created_at: string;
}

/** Our extension route GET /store/ecomm/pickup-points (see README "Kontrakt rozszerzeń"). */
export interface MedusaPickupPoint {
  id: string;
  name: string;
  street: string;
  postcode: string;
  city: string;
  description?: string | null;
  open_247?: boolean;
}
