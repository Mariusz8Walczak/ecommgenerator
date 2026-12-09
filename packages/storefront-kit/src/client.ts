import type {
  Cart,
  Category,
  CheckoutStart,
  ContentPage,
  Customer,
  Facet,
  OrderSummary,
  PaymentMethod,
  Post,
  Product,
  ProductPage,
  ProductQuery,
  ProductSummary,
  PickupPoint,
  PickupPointQuery,
  ShippingMethod,
} from "./types.js";
import type { RecommendationQuery, Recommendations } from "./recommendations.js";

/** Features that differ between platforms. UI hides what the platform lacks (FR-011-03). */
export interface Capabilities {
  wishlist: boolean;
  compare: boolean;
  reviews: boolean;
  coupons: boolean;
  customerAccounts: boolean;
  b2bPrices: boolean;
  /** "hosted" = checkout on the platform (e.g. Shopify), "headless" = our own checkout. */
  checkout: "headless" | "hosted";
  /**
   * false = shelf prices are net and tax is added in checkout (US market): the UI shows "tax calculated at checkout".
   * Unset or true = prices include tax (EU/PL gross prices).
   */
  pricesIncludeTax?: boolean;
  /** true = the client implements getRecommendations (PRD-013). Unset/false: recommendation widgets are hidden. */
  recommendations?: boolean;
}

/**
 * The only way templates talk to a commerce backend (PRD-011, interface v1).
 * Implementations live in packages/commerce-clients/<platform>.
 */
export interface CommerceClient {
  readonly platform: string;
  readonly capabilities: Capabilities;

  listCategories(): Promise<Category[]>;
  getCategory(slug: string): Promise<Category | null>;
  listProducts(query: ProductQuery): Promise<ProductPage>;
  getProductsByIds(ids: string[]): Promise<ProductSummary[]>;
  getProduct(slug: string): Promise<Product | null>;
  getFacets(query: ProductQuery): Promise<Facet[]>;

  getCart(cartId?: string): Promise<Cart>;
  addToCart(cartId: string | undefined, variantId: string, quantity: number): Promise<Cart>;
  updateLine(cartId: string, lineId: string, quantity: number): Promise<Cart>;
  removeLine(cartId: string, lineId: string): Promise<Cart>;
  applyCoupon(cartId: string, code: string): Promise<Cart>;

  getShippingMethods(cartId: string): Promise<ShippingMethod[]>;
  setShipping(cartId: string, methodId: string, pickupPointId?: string): Promise<Cart>;
  /** Points for a method with `requiresPickupPoint`; [] when the method has none or nothing matches. */
  searchPickupPoints(query: PickupPointQuery): Promise<PickupPoint[]>;
  getPaymentMethods(cartId: string): Promise<PaymentMethod[]>;
  startCheckout(cartId: string, input: CheckoutInput): Promise<CheckoutStart>;

  login(email: string, password: string): Promise<Customer | null>;
  register(input: { email: string; password: string; firstName: string; lastName: string }): Promise<Customer>;
  getCustomer(): Promise<Customer | null>;
  listOrders(): Promise<OrderSummary[]>;

  getPage(slug: string): Promise<ContentPage | null>;
  listPosts(limit?: number): Promise<Post[]>;

  /**
   * Optional (PRD-013 FR-013-01): present when `capabilities.recommendations` is true. Unknown product / empty cart
   * -> `{ items: [], source }`, never an exception for missing data. `source` decides the widget label (ADR-011).
   */
  getRecommendations?(query: RecommendationQuery): Promise<Recommendations>;
  /**
   * Optional: several lines in one call (e.g. "Frequently bought together", FR-013-06). Same semantics as
   * addToCart for each line; shells fall back to sequential addToCart when a client lacks it.
   */
  addLinesToCart?(cartId: string | undefined, lines: { variantId: string; quantity: number }[]): Promise<Cart>;
}

export interface CheckoutInput {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  address: { street: string; postcode: string; city: string; country: string };
  shippingMethodId: string;
  pickupPointId?: string;
  paymentMethodId: string;
  consents: { terms: boolean; marketing: boolean };
  invoice?: { nip: string; companyName: string };
}
