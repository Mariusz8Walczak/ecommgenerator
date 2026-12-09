import type { CommerceClient } from "@ecomm/storefront-kit";
import { createMockClient } from "@ecomm/storefront-kit/mock";
import { WooCommerceClient } from "@ecomm/commerce-client-woocommerce";
import { createCookie } from "react-router";
import { shopConfig } from "./shop.config";

/**
 * The platform client. GENERATED per shop: mock | woocommerce | medusa | shopify | shopware.
 * Server-only - API keys never reach the browser.
 */
const g = globalThis as unknown as { __commerce?: Record<string, CommerceClient> };
const clients = (g.__commerce ??= {});
// Factory preview only: WOO_STORE_API_URL=http://localhost:8088 runs the demo against a real WooCommerce.
const wooUrl = process.env.WOO_STORE_API_URL;
export const commerce: CommerceClient = wooUrl
  ? (clients[`woo:${wooUrl}`] ??= new WooCommerceClient({ baseUrl: wooUrl, locale: shopConfig.locale }))
  : (clients[`${shopConfig.mockCatalog}:${shopConfig.locale}`] ??= createMockClient(shopConfig.mockCatalog, shopConfig.locale));

export const cartCookie = createCookie("cart", { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });

export async function getCartId(request: Request): Promise<string | undefined> {
  const v = (await cartCookie.parse(request.headers.get("Cookie"))) as unknown;
  return typeof v === "string" && v.length > 0 ? v : undefined;
}
