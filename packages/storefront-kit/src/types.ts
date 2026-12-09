/**
 * Domain types shared by every storefront template and every platform client.
 * Platform-neutral: clients map WooCommerce / Medusa / Shopify / Shopware payloads into these.
 */

/** Amount in minor units (grosze, cents) to avoid floating point drift. */
export interface Money {
  amount: number;
  currency: string;
}

export interface Image {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description?: string;
  image?: Image;
  parentId?: string;
  productCount: number;
}

export interface OptionValue {
  value: string;
  label: string;
  /** CSS color for color swatches. */
  swatch?: string;
}

export interface ProductOption {
  code: string;
  label: string;
  display: "swatch" | "button" | "select";
  values: OptionValue[];
}

export interface Variant {
  id: string;
  sku: string;
  options: Record<string, string>;
  price: Money;
  compareAtPrice?: Money;
  /** Lowest price in the last 30 days before the current promotion (Omnibus directive). */
  lowestPrice30d?: Money;
  inStock: boolean;
  leadTimeDays?: number;
  /** Returnable container deposit added on top of the price (PL deposit system). */
  deposit?: Money;
  /** Price per unit of measure, required in PL/EU when sold by weight/volume (e.g. 1 kg). */
  unitPrice?: UnitPrice;
}

export interface UnitPrice {
  price: Money;
  unit: string;
}

/** Non-variant filterable attribute (brand, material, collection...). */
export interface ProductAttribute {
  code: string;
  label: string;
  value: string;
  valueLabel: string;
}

/** Mandatory food information (EU 1169/2011) - shown before purchase (C16). */
export interface FoodInfo {
  ingredients: string;
  /** Allergens to emphasise in the ingredient list. */
  allergens: string[];
  nutritionBasis: "100 g" | "100 ml";
  nutrition: { label: string; value: string }[];
  netQuantity: string;
  storage: string;
  producer: string;
}

export type ProductBadge = "new" | "sale" | "bestseller" | "made-to-order" | "seasonal" | "chilled";

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  summary: string;
  description: string;
  categoryIds: string[];
  images: Image[];
  options: ProductOption[];
  variants: Variant[];
  badges: ProductBadge[];
  specs: ProductSpec[];
  rating?: { average: number; count: number };
  relatedIds: string[];
  foodInfo?: FoodInfo;
  attributes?: ProductAttribute[];
  /** Market-specific legal product data (PRD-014); Shopify metafield ecomm.compliance. Sections show per active market. */
  compliance?: ProductCompliance;
}

/** A company named in product safety information (GPSR art. 19). */
export interface ComplianceParty {
  name: string;
  postalAddress: string;
  /** ISO 3166-1 alpha-2 country of the postal address. */
  country: string;
  email: string;
  url?: string;
}

/**
 * Legal product data for US and EU markets (PRD-014, registry/compliance). Every field is optional: which ones a
 * product must have is decided by the active market's rules (`ecomm compliance-check`, import gate).
 */
export interface ProductCompliance {
  /** Catalogue product type matched by rules (headphones, monitor, ring...), e.g. Shopify productType. */
  productType?: string;
  manufacturer?: ComplianceParty;
  /** EU responsible person when the manufacturer is outside the EU (GPSR). */
  euResponsiblePerson?: ComplianceParty;
  /** Safety warnings and information in the market language (GPSR). */
  safetyWarnings?: string[];
  ceDeclarationUrl?: string;
  /** FCC equipment authorization: FCC ID or Supplier's Declaration of Conformity. */
  fcc?: { type: "id" | "sdoc"; value: string };
  /** California Prop 65: `required: false` = assessed, no warning needed. */
  prop65?: { required: boolean; chemicals?: string[]; warningText?: string };
  /** Written warranty terms available before purchase (Magnuson-Moss). */
  warrantyUrl?: string;
  warrantySummary?: string;
  /** EU energy label: class A-G, label image/PDF, product information sheet, EPREL registration. */
  energyLabelEu?: { class: string; scale?: string; labelUrl: string; sheetUrl: string; eprelId?: string };
  /** US EnergyGuide label URL (16 CFR 305). */
  energyGuideUs?: string;
  /** EU common charger (RED 2022/2380): charger in the box, power range, USB PD. */
  charger?: { included: boolean; minW: number; maxW: number; usbPd: boolean };
  battery?: { chemistry: string; wh: number; removable: boolean; shippingClass?: string };
  /** Electrical equipment covered by WEEE take-back (EU). */
  weee?: boolean;
  /** FTC Jewelry Guides disclosures. */
  jewelry?: { metal: string; fineness: string; plating?: string; stones: JewelryStone[] };
  /** Delivery-relevant food data (ingredients/nutrition stay in foodInfo). */
  food?: { perishable: boolean; storage: string; deliveryNote?: string };
}

export interface JewelryStone {
  type: string;
  origin: "natural" | "lab-grown" | "simulant" | "cultured";
  treatment: string;
}

/** A compliance rule of the active market, as the storefront needs it (generated from registry/compliance). */
export interface ComplianceRuleRef {
  id: string;
  scope: "product" | "shop";
  component: string;
  severity: "block" | "warn";
  legalRef: string;
}

/** Compliance profile of the market the shopper is on (FR-014-05): drives sections, price note and privacy UI. */
export interface MarketCompliance {
  profile: string;
  label: string;
  /** gross = prices include VAT (EU); net-plus-tax = net + "plus applicable tax" (US). */
  priceDisplay: "gross" | "net-plus-tax";
  rules: ComplianceRuleRef[];
}

/** Lightweight shape for listings and carousels. */
export interface ProductSummary {
  id: string;
  slug: string;
  name: string;
  images: Image[];
  price: Money;
  compareAtPrice?: Money;
  lowestPrice30d?: Money;
  badges: ProductBadge[];
  swatches: OptionValue[];
  rating?: { average: number; count: number };
  inStock: boolean;
  /** Set when the product has exactly one variant, so listings can offer quick add. */
  quickAddVariantId?: string;
  unitPrice?: UnitPrice;
  /** Short line under the name on cards, e.g. brand or weight. */
  subtitle?: string;
}

export type SortKey = "featured" | "price-asc" | "price-desc" | "newest" | "name";

export interface ProductQuery {
  category?: string;
  search?: string;
  /** facet code -> selected values */
  filters?: Record<string, string[]>;
  sort?: SortKey;
  page?: number;
  pageSize?: number;
}

export interface ProductPage {
  items: ProductSummary[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export interface FacetValue {
  value: string;
  label: string;
  count: number;
  swatch?: string;
}

export interface Facet {
  code: string;
  label: string;
  type: "list" | "swatch" | "price-range";
  values: FacetValue[];
}

export interface CartLine {
  id: string;
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  image?: Image;
  optionsLabel: string;
  quantity: number;
  unitPrice: Money;
  total: Money;
}

export interface Cart {
  id: string;
  lines: CartLine[];
  itemCount: number;
  subtotal: Money;
  discount: Money;
  shipping?: Money;
  /** Sum of returnable container deposits (shown separately, not discounted). */
  deposits?: Money;
  total: Money;
  couponCodes: string[];
  /** Threshold for free shipping, if the shop has one. */
  freeShippingThreshold?: Money;
  /**
   * Platform checkout page for this cart - set only by clients with `capabilities.checkout === "hosted"`
   * (e.g. Shopify `cart.checkoutUrl`). Templates link straight to it; headless clients leave it unset.
   */
  checkoutUrl?: string;
}

export interface ShippingMethod {
  id: string;
  label: string;
  price: Money;
  /** e.g. InPost locker picker needed. */
  requiresPickupPoint: boolean;
  etaDays?: [number, number];
}

/** A parcel locker / pickup point the customer picks in checkout (e.g. InPost Paczkomat). */
export interface PickupPoint {
  /** Carrier's point code, e.g. "KRA010" - what the order stores. */
  id: string;
  /** Display name, e.g. "Paczkomat KRA010". */
  name: string;
  street: string;
  postcode: string;
  city: string;
  /** Where exactly, e.g. "przy sklepie Biedronka". */
  description?: string;
  open247: boolean;
}

export interface PickupPointQuery {
  /** Shipping method the point is for (provider is derived from it). */
  methodId: string;
  /** Free text: city, postcode, street or point code. */
  text: string;
}

export interface PaymentMethod {
  id: string;
  label: string;
  kind: "redirect" | "offline" | "on-delivery";
}

export type CheckoutStart =
  | { kind: "redirect"; url: string }
  | { kind: "next-step"; step: "payment" | "confirmation"; orderId: string };

export interface Customer {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

export interface OrderSummary {
  id: string;
  number: string;
  placedAt: string;
  status: string;
  total: Money;
}

export interface ContentPage {
  slug: string;
  title: string;
  body: string;
}

export interface Post {
  slug: string;
  title: string;
  excerpt: string;
  image?: Image;
  publishedAt: string;
}
