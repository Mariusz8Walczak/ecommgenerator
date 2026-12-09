export { WooCommerceClient, WooCommerceApiError, type WooCommerceClientOptions, type FetchLike } from "./client.js";
export {
  toMoney,
  toSummary,
  toProduct,
  toCart,
  toCategory,
  toShippingMethod,
  toPaymentMethod,
  htmlToText,
  DEFAULT_MAPPING,
  type MappingConfig,
  type EcommProductExtension,
  type EcommCartExtension,
  type EcommCartItemExtension,
} from "./mapping.js";
export type * from "./store-api-types.js";
