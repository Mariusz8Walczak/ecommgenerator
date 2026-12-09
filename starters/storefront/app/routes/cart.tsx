import { CartPage } from "@ecomm/template-atelier";
import type { Route } from "./+types/cart";
import { getCartId } from "../lib/commerce.server";
import { cartRecommendations } from "../lib/recommendations.server";
import { t } from "../lib/i18n";
import { shopConfig } from "../lib/shop.config";

export function meta() {
  return [{ title: `${t("cart.title")} — ${shopConfig.name}` }, { name: "robots", content: "noindex" }];
}

/** PRD-013: one widget under the cart (co-purchases, else related), streamed - the page does not wait for it. */
export async function loader({ request }: Route.LoaderArgs) {
  return { recommendations: cartRecommendations(await getCartId(request)) };
}

export default function CartRoute({ loaderData }: Route.ComponentProps) {
  return <CartPage recommendations={loaderData.recommendations} />;
}
